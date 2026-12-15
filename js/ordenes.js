import { S, serviciosActivos, puedeVerFinanzas } from './state.js';
import { anularMovimiento, filaMovimiento } from './anulaciones.js';
import { q, dmy, esc, ESTADOS_OT, r2, toast } from './utils.js';
import { cobrarFiado } from './fiados.js';
import { fila } from './vistas.js';
import { crearOrden, modificarOrden } from './orden-datos.js';
import { saldo, cerrada, propias, Aviso } from './orden-modelo.js';

let filtro = 0;
const etiqueta = o => esc([o.placa,o.vehiculo].filter(Boolean).join(' · '));
const gastos = o => r2(S.registros.reduce((n,r)=>r.ordenId === o.id && r.tipo === 'Gasto' &&
  r.estado !== 'Anulado' ? n+Number(r.monto) : n,0));
const boton = (id, texto, clase = 'btn-ghost') =>
  `<button type="button" class="${clase}" data-ot="${id}">${texto}</button>`;
const totales = o => o.estado==='Cancelada'
  ? `<p class="texto-anulado">Orden cancelada · Total original ${q(o.total)}</p>`
  : `<div class="ot-totales">
  <div>Total<b>${q(o.total)}</b></div><div>Pagado<b>${q(o.pagado)}</b></div>
  <div>Saldo<b>${q(saldo(o))}</b></div></div>`;

export function renderOrdenes(main) {
  const vistas = [S.ordenes.filter(o=>!cerrada(o)), S.ordenes.filter(o=>o.estado==='Listo'),
    S.ordenes.filter(cerrada)];
  main.innerHTML = `<div class="ot-cab"><h1>En taller</h1>${boton('nueva','+ Nueva orden','btn-primary')}</div>
    <div class="pill-row ot-filtros">${['Activas','Listas','Cerradas'].map((s,i)=>
      boton(i,s+' · '+vistas[i].length,'pill'+(filtro===i?' active':''))).join('')}</div>
    <div class="ot-grid">${vistas[filtro].map(o=>`<article class="card">
      <div class="ot-cab"><b>${esc(o.codigo)}</b>
        <span class="chip ${o.estado==='Listo'?'ot-listo':'chip-soft'}">${esc(o.estado)}</span></div>
      <h2>${etiqueta(o)}</h2><span>${esc(o.cliente)}</span>
      <p class="muted-sm">${esc(o.motivo)}</p>${totales(o)}
      <button class="btn-ghost full" data-ver="${esc(o.id)}">Ver orden</button>
    </article>`).join('') || '<p class="card">No hay vehículos en esta vista.</p>'}</div>`;
  main.querySelector('[data-ot="nueva"]').onclick = ()=>nueva(main);
  main.querySelectorAll('.ot-filtros button').forEach((b,i)=>b.onclick=()=>{filtro=i;renderOrdenes(main);});
  main.querySelectorAll('[data-ver]').forEach(b=>b.onclick=()=>{
    const o = S.ordenes.find(x=>x.id===b.dataset.ver);
    if (o) abrirOrden(o);
  });
}

export function ventana(titulo,contenido) {
  let d = document.getElementById('orden-modal');
  if (!d) {
    d=document.createElement('dialog');
    d.id='orden-modal';
    d.className='ot-modal';
    d.setAttribute('aria-labelledby','ot-titulo');
    document.body.appendChild(d);
    d.onclose=()=>d.remove();
    d.oncancel=e=>{ if(d.getAttribute('aria-busy')==='true') e.preventDefault(); };
  }
  d.innerHTML=`<div class="ot-cab"><h2 id="ot-titulo">${esc(titulo)}</h2>
    <button class="btn-ghost-sm" aria-label="Cerrar">✕</button></div>
    <div role="alert" class="alert-err" hidden></div>${contenido}`;
  d.querySelector('[aria-label="Cerrar"]').onclick=()=>d.close();
  if(!d.open) d.showModal();
  d.scrollTop=0;
  return d;
}

export function enviar(d,operacion,despues=abrirOrden) {
  d.querySelector('form').onsubmit=async e=>{
    e.preventDefault();
    if(d.getAttribute('aria-busy')==='true') return;
    const datos=Object.fromEntries(new FormData(e.target));
    const botones=d.querySelectorAll('button');
    botones.forEach(b=>b.disabled=true);
    d.setAttribute('aria-busy','true');
    try {
      const guardada = await operacion(datos);
      if(d.isConnected) despues(guardada);
    } catch(error) {
      const aviso=d.querySelector('[role="alert"]');
      aviso.hidden=false;
      aviso.textContent=error instanceof Aviso?error.message:
        error.code==='permission-denied'?'Firebase denegó esta operación para tu cuenta.':
        'No se pudo guardar. Revisa la conexión y los permisos de tu cuenta.';
      d.scrollTop=0;
    } finally {
      botones.forEach(b=>b.disabled=false);
      d.removeAttribute('aria-busy');
    }
  };
}

function nueva(main) {
  const d=ventana('Nueva orden',`<form>
    <label>Nombre del cliente<input required name="cliente" maxlength="80"></label>
    <label>Teléfono<input name="telefono" type="tel" maxlength="24" required></label>
    <div class="ot-par"><label>Placa<input name="placa" maxlength="12" placeholder="P 123ABC"></label>
    <label>Marca, modelo y año<input name="vehiculo" maxlength="80" placeholder="Honda Civic 2015"></label></div>
    <small>Completa la placa o los datos del vehículo.</small>
    <label>Motivo de ingreso<textarea required name="motivo" maxlength="200" rows="2"></textarea></label>
    <button class="btn-primary full">Crear orden</button></form>`);
  enviar(d,crearOrden,o=>{
    filtro=0;
    renderOrdenes(main);
    abrirOrden(o);
  });
}

export function solicitarCobro(r) {
  const d=ventana('Cobrar fiado',`${fila(r.concepto,q(r.monto),[r.nota,dmy(r.fecha),r.perfil].filter(Boolean).join(' · '))}
    <form><fieldset class="opciones"><legend>Forma de pago</legend>
      ${['Efectivo','Transferencia','Tarjeta'].map(p=>`<label><input type="radio" required name="pago" value="${p}">${p}</label>`).join('')}
    </fieldset><button class="btn-primary">Confirmar cobro de ${q(r.monto)}</button></form>`);
  enviar(d,datos=>cobrarFiado(r,datos.pago),()=>{d.close();toast('Cobro registrado en caja.');});
}

export function solicitarAnulacion(r,orden=null) {
  const aviso = r.ordenId && r.tipo==='Trabajo'
    ? 'El abono se descontará de caja y el saldo del vehículo aumentará en ' + q(r.monto) + '.'
    : 'Este movimiento dejará de contar en los totales. El original quedará en el historial.';
  const d=ventana('Anular movimiento', `${fila(r.concepto,q(r.monto),[dmy(r.fecha),r.hora,r.perfil,r.pago].join(' · '))}
    <p>${esc(aviso)}</p>
    <form><label>Motivo de anulación<input name="motivo" required maxlength="200" placeholder="Por ejemplo, registro de prueba"></label>
      <button class="btn-primary full confirmar-anulacion">Confirmar anulación</button>
      ${boton('volver','Volver sin anular')}</form>`);
  d.querySelector('[data-ot="volver"]').onclick=()=>orden?abrirOrden(orden):d.close();
  enviar(d, datos=>anularMovimiento(r,datos.motivo), actual=>{
    if (orden && actual) abrirOrden(actual);
    else d.close();
    toast('Movimiento anulado. Se conservó en el historial.');
  });
}

export function abrirOrden(o) {
  const editable=!cerrada(o);
  const cobrable=saldo(o)>0 && o.estado!=='Cancelada';
  const items=o.items||[];
  const vinculados=S.registros.filter(r=>r.ordenId===o.id);
  const puedeCancelar = o.estado!=='Cancelada' && (puedeVerFinanzas() || (editable && propias(S.usuario,o)));
  const d=ventana(o.codigo,`<h3>${etiqueta(o)}</h3>
    <div>${esc(o.cliente)} · ${esc(o.telefono)}</div>
    <p>${esc(o.motivo)}</p>
    <div class="ot-cab"><b>${esc(o.estado)}</b>${editable?boton('estado','Cambiar estado'):''}</div>
    ${totales(o)}
    ${cobrable?boton('cobro','Registrar cobro','btn-primary full'):''}
    <div class="ot-cab"><h3>Servicios</h3>${editable?boton('servicio','+ Agregar'):''}</div>
    ${items.map(x=>`<div class="line ${x.anulado?'texto-anulado':''}"><span>${esc(x.concepto)} × ${esc(x.cantidad)}
      ${x.anulado?`<small>Anulado · ${esc([x.anuladoPor,dmy(x.fechaAnulacion),x.horaAnulacion,x.motivoAnulacion].filter(Boolean).join(' · '))}</small>`:''}
      <small>${esc([x.perfil,x.nota].filter(Boolean).join(' · '))}</small></span>
      <b>${q(x.monto)}</b>${editable && !x.anulado && propias(S.usuario,x)?
        `<button class="btn-ghost-sm" data-anular="${esc(x.id)}">Anular</button>`:''}</div>`).join('') ||
      '<p class="muted-sm">Puedes agregar los servicios a medida que avance el diagnóstico.</p>'}
    ${vinculados.length?`<h3>Movimientos de caja</h3>${vinculados.map(r=>filaMovimiento(r)).join('')}`:''}
    ${fila('Gastos vinculados',q(gastos(o)))}
    ${puedeVerFinanzas() && o.estado!=='Cancelada' ? fila('Margen directo',q(o.total-gastos(o)),'Total de servicios menos gastos vinculados.') : ''}
    ${puedeCancelar ? (o.pagado>0?
      '<p class="muted-sm">Para cancelar la orden, primero hay que anular sus cobros. Revisa los movimientos de caja.</p>':
      boton('cancelar','Cancelar orden','btn-ghost anular')):''}
    <div class="ot-cab"><h3>Bitácora</h3>${editable?boton('nota','+ Avance'):''}</div>
    ${[...(o.bitacora || [])].reverse().map(x=>fila(x.texto,x.hora,dmy(x.fecha)+' · '+x.perfil)).join('')}`);
  d.querySelectorAll('[data-ot]').forEach(b=>b.onclick=()=>cambiar(o,b.dataset.ot));
  d.querySelectorAll('[data-anular-reg]').forEach(b=>b.onclick=()=>{
    const r=vinculados.find(x=>x.id===b.dataset.anularReg);
    if (r) solicitarAnulacion(r,o);
  });
  d.querySelectorAll('[data-anular]').forEach(b=>b.onclick=()=>cambiar(o,'anular',b.dataset.anular));
}

function cambiar(o,tipo,id) {
  const servicios=serviciosActivos();
  const titulos={estado:'Cambiar estado', nota:'Agregar avance', servicio:'Agregar servicio',
    cobro:'Registrar cobro', anular:'Anular servicio',cancelar:'Cancelar orden'};
  const opciones = ESTADOS_OT.filter(s=>s!==o.estado && s!=='Cancelada');
  const campos={
    cancelar:`<p>Se conservarán la orden y la bitácora. La orden dejará de sumar a trabajos y fiados.</p>
      ${gastos(o)>0?`<p class="alert-err">Los gastos vinculados (${q(gastos(o))}) seguirán registrados. Si también eran de prueba, anúlalos por separado.</p>`:''}
      <label>Motivo de cancelación<input name="motivo" required maxlength="200"></label>`,
    nota:'<label>Avance<textarea name="nota" required maxlength="200"></textarea></label>',
    estado:`<fieldset class="opciones"><legend>Estado actual · ${esc(o.estado)}</legend>
      ${opciones.map(s=>`<label><input type="radio" required name="estado" value="${esc(s)}">
        ${s==='Esp. repuesto'?'Esperando repuesto':esc(s)}</label>`).join('')}</fieldset>
      <p id="entrega" hidden>El vehículo quedará entregado. El saldo de ${q(saldo(o))} pasará a fiados.</p>`,
    anular:`<p>${esc(o.items?.find(x=>x.id===id)?.concepto)}</p>
      <label>Motivo<input name="motivo" required maxlength="200"></label>`,
    cobro:`<p>Saldo pendiente <b>${q(saldo(o))}</b></p>
      <label>Abono o pago total (Q)<input name="importe" type="number" inputmode="decimal"
        value="${saldo(o)}" min="0.01" max="${Math.min(saldo(o),100000)}" step=".01" required></label>
      <label>Forma de pago<select name="pago"><option>Efectivo</option><option>Transferencia</option>
      <option>Tarjeta</option></select></label><label>Nota opcional<input name="nota" maxlength="200"></label>
      <small>Este cobro se guarda en caja. El estado del vehículo se conserva.</small>`,
    servicio:`<label>Buscar servicio<input id="buscar-servicio" type="search" placeholder="Nombre o categoría" autocomplete="off"></label>
      <div class="servicios-ot"></div>
      <div id="elegido" hidden><strong></strong>${boton('otro','Cambiar','btn-ghost-sm')}</div>
      <input name="catalogoId" type="hidden">
      <div id="editar-servicio" hidden>
      <div class="ot-par"><label>Cantidad<input name="cantidad" type="number" min="1" max="99" required value="1"></label>
      <label>Importe (Q)<input name="importe" type="number" inputmode="decimal" min=".01" step=".01" required></label></div>
      <label><select aria-label="Tipo de precio" name="precio"><option value="total">Precio total</option>
      <option value="unidad">Precio por unidad</option></select></label>
      <b id="total-servicio"></b><label>Nota<input name="nota" maxlength="200"></label></div>`
  };
  const d=ventana(titulos[tipo]+' · '+o.codigo,`<form>${campos[tipo]}
    <button class="btn-primary full">${tipo==='cobro'?'Guardar cobro en caja':tipo==='cancelar'?'Confirmar cancelación':tipo==='anular'?'Confirmar anulación':'Guardar'}</button>
    ${boton('volver','Volver a la orden')}</form>`);
  const f=d.querySelector('form').elements;
  d.querySelector('[data-ot="volver"]').onclick=()=>abrirOrden(o);
  if(tipo==='estado') d.querySelector('fieldset').onchange=()=>{
    d.querySelector('#entrega').hidden=f.estado.value!=='Entregado'||!saldo(o);
  };
  const servicio=()=>servicios.find(s=>s.id===f.catalogoId.value);
  if(tipo==='servicio') {
    const calcular=()=>{
      const total=Number(f.importe.value)*(f.precio.value==='unidad'?Number(f.cantidad.value):1);
      d.querySelector('#total-servicio').textContent='Total '+q(r2(total));
    };
    const buscar=d.querySelector('#buscar-servicio');
    const lista=d.querySelector('.servicios-ot');
    const elegido=d.querySelector('#elegido');
    const guardar=d.querySelector('form .btn-primary');
    const normal=v=>v.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().trim();
    function filtrar() {
      const grupos=new Map();
      for(const s of servicios) {
        if(!normal(s.nombre+' '+s.categoria).includes(normal(buscar.value))) continue;
        const cat=s.categoria || 'Otros';
        if(!grupos.has(cat)) grupos.set(cat,[]);
        grupos.get(cat).push(s);
      }
      lista.innerHTML=[...grupos].map(([grupo,items])=>`<h4>${esc(grupo)}</h4>
        ${items.map(s=>`<button type="button" data-elegir="${esc(s.id)}">${esc(s.nombre)}
          <b>${s.rapido?q(s.precioSugerido):'›'}</b></button>`).join('')}`).join('') ||
        '<p class="muted-sm">Sin coincidencias.</p>';
      lista.scrollTop=0;
    }
    function seleccionar(id) {
      f.catalogoId.value=id;
      const item=servicio();
      lista.hidden=buscar.closest('label').hidden=!!item;
      elegido.hidden=d.querySelector('#editar-servicio').hidden=guardar.hidden=guardar.disabled=!item;
      if(!item) {
        buscar.value='';
        filtrar();
        buscar.focus();
        return;
      }
      elegido.querySelector('strong').textContent=item.nombre;
      const s=servicio();
      f.importe.readOnly=f.precio.disabled=!!s?.rapido;
      f.importe.value=s?.rapido?s.precioSugerido:'';
      f.precio.value=s?.rapido?'unidad':'total';
      f.nota.required=!!s?.pideNota;
      f.nota.placeholder=s?.pideNota?'Obligatoria':'Opcional';
      calcular();
      if(!s.rapido) f.importe.focus();
    }
    buscar.oninput=filtrar;
    buscar.onkeydown=e=>{if(e.key==='Enter') {e.preventDefault();lista.querySelector('button')?.focus();}};
    lista.onclick=e=>{
      const b=e.target.closest('[data-elegir]');
      if(b) seleccionar(b.dataset.elegir);
    };
    d.querySelector('[data-ot="otro"]').onclick=()=>seleccionar('');
    seleccionar('');
    f.cantidad.oninput=f.importe.oninput=f.precio.onchange=calcular;
  }
  enviar(d,datos=>modificarOrden(o,tipo==='cancelar' ? {tipo:'estado',estado:'Cancelada',motivo:datos.motivo} : {...datos,tipo,id,unitario:datos.precio==='unidad',
    precioVisto:tipo==='servicio'?servicio()?.precioSugerido:undefined}),actualizada=>{
      if(S.tab==='ot') filtro=cerrada(actualizada)?2:0;
      if(S.tab==='ot') renderOrdenes(document.getElementById('main-view'));
      abrirOrden(actualizada);
    });
}
