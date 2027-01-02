import { practica } from './modo.js';
import { compatible } from './ficha-modelo.js';
import { abrirFicha, gestionarFichas } from './fichas.js';
import { iconoUI } from './vistas.js';
import { selectorOrden, editarServicios } from './servicios-orden.js';
import { saldoFiado } from './flujos.js';
import { ventana, enviar } from './dialogo.js';
import { S, puedeVerFinanzas, suscribir } from './state.js';
import { anularMovimiento, filaMovimiento } from './anulaciones.js';
import { normPlaca, q, dmy, esc, ESTADOS_OT, r2, toast } from './utils.js';
import { cobrarFiado } from './fiados.js';
import { fila } from './vistas.js';
import { modificarOrden } from './orden-datos.js';
import { saldo, cerrada, propias, sugerencias, buscarOrdenes } from './orden-modelo.js';

// El modo de práctica se selecciona al arrancar la aplicación.
const inspeccion=typeof window!=='undefined' ? await import('./inspeccion.js') : null;
const seguimiento=typeof window!=='undefined' ? await import('./seguimiento.js') : null;
let filtro = 0;
const nombreEstado = estado => estado==='Esp. repuesto'?'Esperando repuesto':esc(estado);
const insignia = estado => `<span class="chip estado-ot" data-estado-ot="${esc(estado)}">${nombreEstado(estado)}</span>`;
const etiqueta = o => esc([o.placa,o.vehiculo].filter(Boolean).join(' · '));
const gastos = o => r2(S.registros.reduce((n,r)=>r.ordenId === o.id && r.tipo === 'Gasto' &&
  r.estado !== 'Anulado' ? n+Number(r.monto) : n,0));
const boton = (id, texto, clase = 'btn-ghost') =>
  `<button type="button" class="${clase}" data-ot="${id}">${texto}</button>`;
const totales = o => o.estado==='Cancelada'
  ? `<p class="texto-anulado">Orden cancelada · Total original ${q(o.total)}</p>`
  : `<div class="ot-totales${[o.total,o.pagado,saldo(o)].some(n=>q(n).length>8)?' importes-largos':''}">
  <div>Total<b>${q(o.total)}</b></div><div>Pagado<b>${q(o.pagado)}</b></div>
  <div class="${o.total>0&&!saldo(o)?'saldado':''}">Saldo<b>${q(saldo(o))}</b></div></div>`;

export function renderOrdenes(main) {
  const vistas = [S.ordenes.filter(o=>!cerrada(o)), S.ordenes.filter(o=>o.estado==='Listo'),
    S.ordenes.filter(cerrada)];
  const busqueda=main.busquedaOT||'';
  const enfocado=main.querySelector('#buscar-ot')===document.activeElement;
  const cursor=enfocado?document.activeElement.selectionStart:null;
  main.innerHTML = `<div class="ot-cab"><h1>En taller</h1><div class="fc-acciones"><button class="btn-ghost" data-mis-fichas>Mis fichas</button>${boton('nueva','+ Nueva orden','btn-primary')}</div></div>
    <div class="barra-ordenes"><label class="busca-servicio buscador-ot">Buscar en todas las órdenes
      <input id="buscar-ot" type="search" placeholder="Placa, cliente, teléfono o vehículo" value="${esc(busqueda)}"></label>
    <div class="pill-row ot-filtros">${['Activas','Listas','Cerradas'].map((s,i)=>
      boton(i,s+' · '+vistas[i].length,'pill'+(filtro===i?' active':''))).join('')}</div></div>
    <div class="ot-grid"></div><button class="btn-ghost ot-mas" hidden data-mas-ordenes>Ver más órdenes</button>`;
  main.querySelector('[data-mis-fichas]').onclick=gestionarFichas;
  const entrada=main.querySelector('#buscar-ot');
  const cont=main.querySelector('.ot-grid');
  const mas=main.querySelector('[data-mas-ordenes]');
  let cantidad=24;
  function listar() {
    const texto=entrada.value?.trim()||'';
    main.busquedaOT=texto;
    const lista=texto?buscarOrdenes(S.ordenes,texto):vistas[filtro];
    main.querySelector('.ot-filtros').hidden=!!texto;
    mas.hidden=lista.length<=cantidad;
    cont.innerHTML=lista.slice(0,cantidad).map(o=>`<article class="card">
      <div class="ot-cab"><b>${esc(o.codigo)}</b>
        ${insignia(o.estado)}</div>
      <div class="vehiculo-ot">${iconoUI('auto')}<div>
        ${o.placa?`<b class="placa-ot">${esc(o.placa)}</b>`:''}
        ${o.vehiculo?`<h2>${esc(o.vehiculo)}</h2>`:''}</div></div>
      <span class="nombre-ot">${iconoUI('persona')}${esc(o.cliente)}</span>
      <p class="muted-sm">${o.ingreso?esc(dmy(o.ingreso))+' · ':''}${esc(o.motivo)}</p>${totales(o)}
      ${inspeccion?.resumen(o)||''}
      <button class="btn-ghost full" data-ver="${esc(o.id)}">Ver orden <span aria-hidden="true">→</span></button>
    </article>`).join('') || '<p class="card">'+(texto?'Sin coincidencias.':'No hay vehículos en esta vista.')+'</p>';
  }
  entrada.oninput=()=>{cantidad=24;listar()};
  mas.onclick=()=>{cantidad+=24;listar()};
  listar();
  if(enfocado) { entrada.focus({preventScroll:true});entrada.setSelectionRange(cursor,cursor); }
  main.querySelector('[data-ot="nueva"]').onclick = ()=>nueva(main);
  main.querySelectorAll('.ot-filtros button').forEach((b,i)=>b.onclick=()=>{filtro=i;main.busquedaOT='';renderOrdenes(main);});
  cont.onclick=e=>{
    const b=e.target.closest('[data-ver]');
    if(!b) return;
    const o=S.ordenes.find(x=>x.id===b.dataset.ver);
    if(o) abrirOrden(o);
  };
}

function ingreso(o={},nueva=false) {
  return `<label>Nombre del cliente<input required name="cliente" maxlength="80" value="${esc(o.cliente)}"></label>
    <label>Teléfono<input name="telefono" type="tel" maxlength="24" required value="${esc(o.telefono)}"></label>
    <div class="ot-par"><label>Placa<input name="placa" maxlength="13" value="${esc(o.placa)}"></label>
    <label>Marca, modelo y año<input name="vehiculo" maxlength="80" value="${esc(o.vehiculo)}"></label></div>
    <small>Completa la placa o los datos del vehículo.</small>
    ${nueva?selectorOrden:''}
    <label><span class="etiqueta-motivo">Motivo de ingreso</span><textarea required name="motivo" maxlength="200" rows="2">${esc(o.motivo)}</textarea></label>`;
}

function nueva(main) {
  const d=ventana('Nueva orden',`<form>
    ${S.ordenes.length?`<label>¿Ya vino al taller?<input type="search" autocomplete="off" id="repetir" placeholder="Buscar por placa, teléfono o nombre"></label>
      <div class="visitas" hidden></div>`:''}
    ${ingreso({},true)}
    ${inspeccion?.opcionIngreso()||''}
    <button class="btn-primary full">Crear orden</button></form>`);
  const buscar=d.querySelector('#repetir');
  if(buscar) {
    const lista=d.querySelector('.visitas');
    const f=d.querySelector('form').elements;
    buscar.oninput=()=>{
      const opciones=sugerencias(S.ordenes,buscar.value);
      lista.hidden=buscar.value.trim().length<2;
      lista.innerHTML=opciones.map(o=>`<button type="button" data-usar="${esc(o.id)}">
        <b>${etiqueta(o)}</b><small>${esc([o.cliente,o.telefono,o.estado].filter(Boolean).join(' · '))}</small>
        ${cerrada(o)?'Usar datos':'Abrir orden activa'}</button>`).join('') || 'Sin coincidencias.';
    };
    buscar.onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();lista.querySelector('button')?.focus();}};
    lista.onclick=e=>{
      const b=e.target.closest('[data-usar]');
      if(!b) return;
      const anterior=S.ordenes.find(o=>o.id===b.dataset.usar);
      if(!anterior) return;
      if(!cerrada(anterior)) return abrirOrden(anterior);
      for(const k of ['cliente','telefono','placa','vehiculo']) f[k].value=anterior[k]||'';
      buscar.value='';
      lista.hidden=true;
      f.motivo.focus();
    };
  }
  const conInspeccion=d.querySelector('[data-revisar-ingreso]');
  editarServicios(d,null,o=>{
    filtro=0;
    main.busquedaOT='';
    renderOrdenes(main);
    if(conInspeccion?.checked) return revisar(o);
    abrirOrden(o);
  });
}

function historialPlaca(o) {
  const placa=normPlaca(o.placa);
  if(!placa) return '';
  const visitas=S.ordenes.filter(x=>x.id!==o.id && x.estado!=='Cancelada' && normPlaca(x.placa)===placa);
  const rapidos=S.registros.filter(r=>!r.ordenId && r.tipo==='Trabajo' && r.estado!=='Anulado' && normPlaca(r.placa)===placa);
  const filas=[...visitas.map(x=>({fecha:x.ingreso,html:`<button type="button" data-visita="${esc(x.id)}">
    <b>${esc([x.codigo,dmy(x.ingreso),x.estado].filter(Boolean).join(' · '))}</b>
    <small>${esc(x.motivo)} · ${q(x.total)}</small></button>`})),
    ...rapidos.map(r=>({fecha:r.fecha,html:fila(r.concepto,q(r.monto),dmy(r.fecha))}))];
  if(!filas.length) return '';
  return `<details class="visitas"><summary>Historial de esta placa (${filas.length})</summary>
    ${filas.sort((a,b)=>String(b.fecha).localeCompare(String(a.fecha))).map(x=>x.html).join('')}</details>`;
}

export function solicitarCobro(r) {
  const saldo=saldoFiado(r);
  const d=ventana('Cobrar crédito',`${fila(r.concepto,q(saldo),[r.nota,dmy(r.fecha),r.perfil].filter(Boolean).join(' · '))}
    <form><label>Recibido hoy (Q)<input type="number" name="monto" min=".01" step=".01" max="${saldo}"
      inputmode="decimal" required value="${saldo}"></label><strong role="status"></strong>
    <fieldset class="opciones"><legend>Forma de pago</legend>
      ${['Efectivo','Transferencia','Tarjeta'].map(p=>`<label><input type="radio" required name="pago" value="${p}">${p}</label>`).join('')}
    </fieldset><button class="btn-primary">Confirmar cobro</button></form>`);
  const campo=d.querySelector('[name="monto"]');
  campo.oninput=()=>{
    const resta=r2(saldo-campo.valueAsNumber);
    d.querySelector('[role="status"]').textContent=campo.validity.valid?
      (resta?'Quedará pendiente '+q(resta):'Pago completo'):'Revisa el importe.';
  };
  campo.oninput();
  campo.select();
  enviar(d,datos=>cobrarFiado(r,datos.pago,datos.monto),()=>{d.close();toast('Cobro registrado en caja.');});
}

export function solicitarAnulacion(r,orden=null) {
  const aviso = r.abonos?.some(a=>!a.baja)
    ? 'Se anularán el trabajo y todos sus cobros. Para quitar solo un abono, entra en Registros y abre el detalle del crédito.'
    : r.ordenId && r.tipo==='Trabajo'
    ? 'El abono se descontará de caja y el saldo del vehículo aumentará en ' + q(r.monto) + '.'
    : r.cargoId?'Se anulará el gasto del taller. El cargo al cliente se conserva.': 'Este movimiento dejará de contar en los totales. El original quedará en el historial.';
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

function revisar(o) {
  inspeccion?.abrir(o,()=>abrirOrden(S.ordenes.find(x=>x.id===o.id)||o));
}

function adicional(o,tipo){
  const pieza=tipo==='repuesto';
  const importe=(nombre,label)=>`<label>${label} (Q)<input name="${nombre}" inputmode="decimal" type="number" min=".01" max="100000" step=".01" required></label>`;
  const costo=importe('costo','Costo para el taller')+`<label>Forma de pago<select name="pago"><option>Efectivo</option><option>Transferencia</option></select></label>`;
  const precio=importe('precio','Precio al cliente');
  const d=ventana((pieza?'Repuesto':'Gasto')+' · '+o.codigo,`<form class="ot-extra">
    <label>${pieza?'Repuesto':'Descripción del gasto'}<input name="nombre" maxlength="75" required></label>
    ${pieza?precio:costo}
    <label class="casilla"><input type="checkbox" name="${pieza?'compra':'cargar'}" value="si">
      ${pieza?'Registrar también la compra en caja':'Sumar un cargo a la cuenta del cliente'}</label>
    <div class="ot-opcional" hidden>${pieza?costo:precio}</div>
    <div class="ot-previo" role="status"></div>
    <button class="btn-primary">${pieza?'Agregar repuesto':'Guardar gasto'}</button>
    ${boton('volver','Volver a la orden')}</form>`);
  const form=d.querySelector('form'),f=form.elements,opcion=form.querySelector('.ot-opcional');
  const actualizar=()=>{
    const activo=form.querySelector('[type=checkbox]').checked;
    opcion.hidden=!activo;
    opcion.querySelectorAll('input,select').forEach(el=>el.disabled=!activo);
    const cargo=!f.precio.disabled;
    const total=r2(o.total+(cargo&&f.precio.validity.valid?Number(f.precio.value):0));
    const conGasto=!f.costo.disabled;
    form.querySelector('[role=status]').innerHTML=`<div>Total de la orden <b>${q(total)}</b></div>
      ${conGasto&&f.costo.validity.valid?`<div>Gasto del taller <b>${q(f.costo.valueAsNumber)}</b></div>`:''}
      <small>${cargo?'Se incluirá en el comprobante al publicarlo.':'Solo para el taller. El cliente no verá este gasto.'}</small>`;
  };
  form.oninput=actualizar;actualizar();
  d.querySelector('[data-ot="volver"]').onclick=()=>abrirOrden(S.ordenes.find(x=>x.id===o.id)||o);
  enviar(d,async datos=>{
    const actual=await modificarOrden(o,{...datos,tipo});
    // La confirmación de Firestore puede llegar antes que la notificación de caja.
    const id=actual.bitacora.at(-1).gastoId;
    const reflejado=()=>!id||S.registros.some(r=>r.id===id);
    if(!reflejado())await new Promise(resolve=>{
      const fin=()=>{clearTimeout(timer);cancelar();resolve()};
      const timer=setTimeout(fin,1800);
      const cancelar=suscribir(origen=>{if(origen==='registros'&&reflejado())fin()});
    });
    return actual;
  },actual=>{
    abrirOrden(actual);
    toast(!pieza&&!form.querySelector('[type=checkbox]').checked?'Gasto vinculado a la orden.':seguimiento?.existe(o.id)&&o.estado==='Listo'?'Revisa y publica el comprobante actualizado.':'Orden actualizada.');
  });
}

function lineaOrden(x,editable){
  const retirar=editable&&!x.anulado&&propias(S.usuario,x);
  const nombre=esc(x.concepto)+(x.cantidad>1?' × '+esc(x.cantidad):'');
  return `<div class="ot-renglon ${x.anulado?'texto-anulado':''}">
    <div><b>${nombre}</b><strong>${q(x.monto)}</strong></div>
    <div><small>${esc([x.claseCargo,x.nota,x.perfil].filter(Boolean).join(' · '))}</small>
      ${retirar?`<button class="ot-link" data-anular="${esc(x.id)}" aria-label="Anular ${esc(x.concepto)}">Anular</button>`:''}</div>
    ${x.anulado?`<small>Anulado · ${esc([x.anuladoPor,dmy(x.fechaAnulacion),x.horaAnulacion,x.motivoAnulacion].filter(Boolean).join(' · '))}</small>`:''}
  </div>`;
}
function bitacora(o,editable){
  const entradas=[...(o.bitacora||[])].reverse(),activa=seguimiento?.activa(o);
  const linea=x=>`<div class="ot-evento"><div>${esc(x.texto)}</div><small>${esc([dmy(x.fecha),x.hora,x.perfil].filter(Boolean).join(' · '))}</small></div>`;
  return `<section class="ot-diario"><h3>Bitácora <small>Privada</small></h3>
    ${editable||activa?`<div class="ot-pareja">${editable?boton('nota','+ Nota interna'):''}
      ${activa?'<button class="btn-ghost" data-avance-cliente>Avance al cliente</button>':''}</div>`:''}
    ${entradas.slice(0,2).map(linea).join('')}
    ${entradas.length>2?`<details><summary>Ver historial completo (${entradas.length})</summary>${entradas.slice(2).map(linea).join('')}</details>`:''}</section>`;
}

export function abrirOrden(o) {
  const editable=!cerrada(o);
  const cobrable=saldo(o)>0 && o.estado!=='Cancelada';
  const items=o.items||[];
  const vinculados=S.registros.filter(r=>r.ordenId===o.id);
  const puedeCancelar = o.estado!=='Cancelada' && (puedeVerFinanzas() || (editable && propias(S.usuario,o)));
  const verGastos=gastos(o);
  const pendiente=o.bitacora?.at(-1)?.gastoId;
  const esperando=pendiente&&!vinculados.some(r=>r.id===pendiente);
  const d=ventana(o.codigo,`<div class="ot-detalle">
    <div class="ot-datos"><h3>${etiqueta(o)}</h3>
      <div>${esc(o.cliente)} · ${esc(o.telefono)}</div>
      <p>${esc(o.motivo)}</p>
    </div>
    ${historialPlaca(o)}
    <div class="ot-situacion">${insignia(o.estado)}${editable?boton('estado','Cambiar estado','ot-link'):''}</div>
    <div class="ot-pareja">${inspeccion?.acceso(o)||''}${seguimiento?.acceso(o)||''}</div>
    ${totales(o)}
    ${cobrable?boton('cobro','Registrar cobro','btn-primary full'):''}
    <section class="ot-trabajos"><h3>Servicios y repuestos</h3>
    ${editable?`<div class="ot-agregar">${boton('servicio','+ Servicio')}${boton('repuesto','+ Repuesto')}${boton('gasto','+ Gasto')}</div>`:''}
    ${items.map(x=>lineaOrden(x,editable)).join('')||'<p class="muted-sm">Aún no hay cargos en esta orden.</p>'}
    </section>
    ${compatible(o,true,S.usuario)&&!seguimiento?.existe(o.id)?`<button type="button" class="btn-ghost fc-acceso" data-ficha>${iconoUI('detalle')}<span>Preparar ficha de servicio</span></button>`:''}
    <section class="ot-caja">
      <div><span>Gastos vinculados</span><b>${esperando?'Sincronizando…':q(verGastos)}</b></div>
      ${puedeVerFinanzas()&&o.estado!=='Cancelada'?`<div><span>Margen directo</span><b>${esperando?'—':q(r2(o.total-verGastos))}</b></div>`:''}
      ${vinculados.length?`<details><summary>Movimientos de caja (${vinculados.length})</summary>${vinculados.map(r=>filaMovimiento(r)).join('')}</details>`:''}
    </section>
    ${bitacora(o,editable)}
    ${puedeCancelar||editable&&propias(S.usuario,o)?`<details class="ot-otras"><summary>Opciones de la orden</summary>
      ${editable&&propias(S.usuario,o)?boton('datos','Corregir ingreso','btn-ghost full'):''}
      ${puedeCancelar?(o.pagado>0?'<p class="muted-sm">Para cancelar la orden, anula primero sus cobros en Movimientos de caja.</p>':boton('cancelar','Cancelar orden','btn-ghost anular full')):''}
    </details>`:''}</div>`);
  if(esperando){
    const detalle=d.querySelector('.ot-detalle');
    const cancelar=suscribir(origen=>{
      if(!detalle.isConnected||!d.open){cancelar();return}
      if(origen==='registros'&&S.registros.some(r=>r.id===pendiente)){
        cancelar();abrirOrden(S.ordenes.find(x=>x.id===o.id)||o);
      }
    });
    d.addEventListener('close',cancelar,{once:true});
  }
  const avance=d.querySelector('[data-avance-cliente]');
  if(avance)avance.onclick=()=>seguimiento.avance(o.id,()=>abrirOrden(S.ordenes.find(x=>x.id===o.id)||o));
  const seguir=d.querySelector('[data-seguir]');
  if(seguir)seguir.onclick=()=>seguimiento.abrir(o.id,()=>abrirOrden(S.ordenes.find(x=>x.id===o.id)||o));
  const entrada=d.querySelector('[data-inspeccion]');
  if(entrada)entrada.onclick=()=>revisar(o);
  const ficha=d.querySelector('[data-ficha]');
  if(ficha)ficha.onclick=()=>abrirFicha(o,true,()=>{
    const actual=S.ordenes.find(x=>x.id===o.id);
    if(actual)abrirOrden(actual);else d.close();
  });
  d.querySelectorAll('[data-visita]').forEach(b=>b.onclick=()=>{
    const visita=S.ordenes.find(x=>x.id===b.dataset.visita);
    if(visita) abrirOrden(visita);
  });
  d.querySelectorAll('[data-ot]').forEach(b=>b.onclick=()=>cambiar(o,b.dataset.ot));
  d.querySelectorAll('[data-anular-reg]').forEach(b=>b.onclick=()=>{
    const r=vinculados.find(x=>x.id===b.dataset.anularReg);
    if (r) solicitarAnulacion(r,o);
  });
  d.querySelectorAll('[data-anular]').forEach(b=>b.onclick=()=>cambiar(o,'anular',b.dataset.anular));
}

function cambiar(o,tipo,id) {
  if(tipo==='repuesto'||tipo==='gasto')return adicional(o,tipo);
  if(tipo==='servicio') {
    const d=ventana('Agregar servicios · '+o.codigo,`<form>${selectorOrden}
      <button class="btn-primary full">Guardar servicio</button>
      ${boton('volver','Volver a la orden')}</form>`);
    d.querySelector('[data-ot="volver"]').onclick=()=>abrirOrden(o);
    editarServicios(d,o,actualizada=>{filtro=0;abrirOrden(actualizada);});
    return;
  }
  const titulos={datos:'Corregir ingreso',estado:'Cambiar estado', nota:'Nota interna',
    cobro:'Registrar cobro', anular:'Anular cargo',cancelar:'Cancelar orden'};
  const opciones = ESTADOS_OT.filter(s=>s!==o.estado && s!=='Cancelada');
  const campos={
    datos:ingreso(o)+'<label>Motivo de la corrección<input name="razon" maxlength="200" required></label>',
    cancelar:`<p>Se conservarán la orden y la bitácora. La orden dejará de sumar a trabajos y créditos.</p>
      ${gastos(o)>0?`<p class="alert-err">Los gastos vinculados (${q(gastos(o))}) seguirán registrados. Si también eran de prueba, anúlalos por separado.</p>`:''}
      <label>Motivo de cancelación<input name="motivo" required maxlength="200"></label>`,
    nota:'<label>Solo para el taller<textarea name="nota" required maxlength="200"></textarea></label>',
    estado:`<fieldset class="opciones"><legend>Estado actual · ${nombreEstado(o.estado)}</legend>
      ${opciones.map(s=>`<label><input type="radio" required name="estado" value="${esc(s)}">
        ${nombreEstado(s)}</label>`).join('')}</fieldset>
      <p id="entrega" hidden>El vehículo quedará entregado. El saldo de ${q(saldo(o))} quedará como crédito pendiente.</p>`,
    anular:`${S.registros.some(r=>r.ordenId===o.id&&r.cargoId===id&&r.estado!=='Anulado')?'<p>El gasto en caja se conserva. Si también fue un error, anúlalo en Movimientos de caja.</p>':''}<p>${esc(o.items?.find(x=>x.id===id)?.concepto)}</p>
      <label>Motivo<input name="motivo" required maxlength="200"></label>`,
    cobro:`<p>Saldo pendiente <b>${q(saldo(o))}</b></p>
      <label>Abono o pago total (Q)<input name="importe" type="number" inputmode="decimal"
        value="${saldo(o)}" min="0.01" max="${Math.min(saldo(o),100000)}" step=".01" required></label>
      <label>Forma de pago<select name="pago"><option>Efectivo</option><option>Transferencia</option>
      <option>Tarjeta</option></select></label><label>Nota opcional<input name="nota" maxlength="200"></label>
      <small>Este cobro se guarda en caja. El estado del vehículo se conserva.</small>`
  };
  const d=ventana(titulos[tipo]+' · '+o.codigo,`<form>${campos[tipo]}
    <button class="btn-primary full">${tipo==='cobro'?'Guardar cobro en caja':tipo==='cancelar'?'Confirmar cancelación':tipo==='anular'?'Confirmar anulación':'Guardar'}</button>
    ${boton('volver','Volver a la orden')}</form>`);
  const f=d.querySelector('form').elements;
  d.querySelector('[data-ot="volver"]').onclick=()=>abrirOrden(o);
  if(tipo==='estado') d.querySelector('fieldset').onchange=()=>{
    d.querySelector('#entrega').hidden=f.estado.value!=='Entregado'||!saldo(o);
  };
  enviar(d,datos=>modificarOrden(o,tipo==='cancelar' ? {tipo:'estado',estado:'Cancelada',motivo:datos.motivo} : {...datos,tipo,id}),actualizada=>{
      if(S.tab==='ot') filtro=cerrada(actualizada)?2:0;
      if(S.tab==='ot') renderOrdenes(document.getElementById('main-view'));
      abrirOrden(actualizada);
    });
}
