import { compatible } from './ficha-modelo.js';
import { abrirFicha, gestionarFichas } from './fichas.js';
import { volverConsulta } from './consulta.js';
import { moverDia, lunes } from './jornadas.js';
import { tituloTrabajo, iconoUI } from './vistas.js';
import { corregible, editar, detalleCambios, quitarAbono } from './correcciones.js';
import { saldoFiado, abonosActivos } from './flujos.js';
import { S, puedeVerFinanzas } from './state.js';
import { desplazar } from './periodos.js';
import { hoyISO, q, dmy, esc, descargarCSV, tsToTexto } from './utils.js';
import { anulable } from './anulaciones.js';
import { cobrable } from './fiados.js';
import { abrirOrden, solicitarAnulacion, solicitarCobro } from './ordenes.js';

const normalizar = v=>String(v ?? '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f\s-]/g,'');
const autor = r=>r.perfil || r.creadoPorNombre || '';
const estado = r=>r.estado==='—' || !r.estado ? 'Registrado' : r.estado;
const auditoria = r=>[r.anuladoPor,r.fechaAnulacion ? dmy(r.fechaAnulacion) : tsToTexto(r.anuladoEn),
  r.horaAnulacion,r.motivoAnulacion].filter(Boolean).join(' · ');
const opciones = (lista,valor,titulo)=>`<option value="">${titulo}</option>`+
  lista.map(v=>`<option ${v===valor?'selected':''}>${esc(v)}</option>`).join('');
const unir = (...campos)=>esc(campos.filter(Boolean).join(' · '));

const busquedas=new WeakMap();
export function filtrarRegistros(datos,f,ordenes=new Map()) {
  const busqueda=normalizar(f.buscar);
  return datos.filter(r=>{
    if(f.estado==='Vigentes' && r.estado==='Anulado') return false;
    const coincideFecha=(!f.desde||r.fecha>=f.desde)&&(!f.hasta||r.fecha<=f.hasta);
    const pagoDia=f.jornada && r.tipo==='Trabajo' && r.estado!=='Anulado' &&
      (r.fechaPago===f.desde||abonosActivos(r).some(a=>a.fecha===f.desde));
    if ((!coincideFecha&&!pagoDia) ||
        (f.tipo && r.tipo!==f.tipo) || (f.perfil && autor(r)!==f.perfil) ||
        (f.pago && r.pago!==f.pago && !abonosActivos(r).some(a=>a.pago===f.pago)) || (f.estado && f.estado!=='Vigentes' && estado(r)!==f.estado)) return false;
    if (!busqueda) return true;
    const ot=ordenes.get(r.ordenId);
    const previa=busquedas.get(r);
    if(previa&&previa.ot===ot)return previa.texto.includes(busqueda);
    const texto=[r.concepto,r.nota,r.placa,r.modelo,r.categoria,r.correlativo,r.monto,q(r.monto),...abonosActivos(r).map(a=>a.monto),...(r.lineas||[]).map(l=>l.concepto),autor(r),r.id,r.motivoAnulacion,r.recuperacion?.numero,r.recuperacion?.motivo,
      ot?.codigo,ot?.cliente,ot?.placa,ot?.vehiculo].map(normalizar).filter(Boolean).join('\n');
    busquedas.set(r,{ot,texto});
    return texto.includes(busqueda);
  });
}

function exportar(datos,ordenes) {
  if (!puedeVerFinanzas()) return;
  descargarCSV('Registros-taller',
    ['Número','Fecha','Hora','Perfil','Tipo','Concepto','Cantidad','Monto Q','Pago','Estado',
      'Pagado el','Hora de pago','Cobrado por','Placa','Modelo','Descripción','Registrado','Anulación',
      'Categoría','Orden','Comisión Q','ID','Saldo Q','Abonos','Correcciones','Recuperación'],
    datos.map(r=>[r.correlativo,r.fecha,r.hora,autor(r),r.tipo,r.concepto,r.cantidad,r.monto,r.pago,
      estado(r),r.fechaPago,r.horaPago,r.cobradoPor,r.placa || ordenes.get(r.ordenId)?.placa,r.modelo,r.nota,
      tsToTexto(r.creadoEn),auditoria(r),r.categoria,ordenes.get(r.ordenId)?.codigo,r.comision,r.id,saldoFiado(r),
      (r.abonos||[]).map(a=>[a.fecha,a.hora,a.perfil,a.pago,a.monto,a.baja?'Anulado '+a.baja.motivo:''].join(' ')).join(' | '),
      (r.correcciones||[]).map(e=>[e.fecha,e.hora,e.perfil,e.motivo].join(' ')).join(' | '),origen(r)]));
}

function origen(r) {
  const x=r.recuperacion;
  return x?['Recuperado de #'+x.numero,dmy(x.fecha),x.hora,x.perfil,x.motivo].join(' · '):'';
}

function ficha(r,ot,dia) {
  const abonos=dia&&r.estado!=='Anulado'?abonosActivos(r).filter(a=>a.fecha===dia):[];
  const cobro=abonos.length?abonos.reduce((s,a)=>s+a.monto,0):
    dia&&dia!==r.fecha&&dia===r.fechaPago&&r.estado==='Pagado'?r.monto:0;
  const [titulo,nota]=tituloTrabajo(r);
  const anulado=r.estado==='Anulado';
  const boton=(accion,nombre,clase='')=>`<button type="button" class="btn-ghost-sm ${clase}" data-accion="${accion}">${nombre}</button>`;
  const detalle=r.lineas?.length>1 ? `<details><summary>${r.lineas.length} conceptos</summary>
    ${r.lineas.map(l=>`<div>${esc(l.concepto)} × ${esc(l.cantidad)} · ${q(l.monto)}</div>`).join('')}</details>` : '';
  return `<article class="registro ${anulado?'baja':''}" data-reg="${esc(r.id)}" data-estado="${esc(estado(r))}" data-tipo="${esc(r.tipo)}">
    <div class="reg-fecha">${esc(dmy(r.fecha))}<small>${unir(r.hora,r.correlativo?'#'+r.correlativo:'')}</small></div>
    <div class="reg-concepto">${iconoUI(r.tipo==='Trabajo'?'cobrado':'gastos')}<strong>${esc(titulo)}${r.cantidad>1 && !detalle?' × '+esc(r.cantidad):''}</strong>
      <small>${unir(r.tipo,autor(r),r.placa||ot?.placa,r.modelo||ot?.vehiculo)}</small>
      ${cobro?`<small class="jc-abono">Cobrado el ${esc(dmy(dia))} · ${q(cobro)}</small>`:''}
      ${nota?`<div>${esc(nota)}</div>`:''}${detalle}${detalleCambios(r)}
      ${r.recuperacion?`<small>${esc(origen(r))}</small>`:''}
      ${r.fijoId && puedeVerFinanzas()?`<small>Administrar · Gastos y sueldos · ${esc(r.mesCosto)}</small>`:''}
      ${r.cobradoPor?`<small>Cobrado · ${unir(dmy(r.fechaPago),r.horaPago,r.cobradoPor)}</small>`:''}
    </div>
    <div class="reg-estado"><span class="chip ${anulado?'':'chip-soft'}">${esc(estado(r))}</span>
      <small>${esc(r.pago)}</small></div>
    <b class="reg-monto">${q(r.monto)}</b>
    <div class="reg-acciones">${compatible(r,false,S.usuario)?boton('ficha','Ficha de servicio'):''}${ot?boton('ot',esc(ot.codigo)):''}
      ${corregible(r)?boton('editar','Editar'):''}${cobrable(r)?boton('cobrar','Cobrar'):''}${anulable(r)?boton('anular','Anular','anular'):''}</div>
    ${anulado?`<div class="texto-anulado">${esc(auditoria(r) || 'Anulado')}</div>`:''}
  </article>`;
}

export function rangosRapidos(hoy=hoyISO()) {
  const actual=hoy.slice(0,7);
  const inicio=actual+'-01';
  const ayer=new Date(Date.parse(inicio+'T00:00:00Z')-86400000).toISOString().slice(0,10);
  const previo=moverDia(hoy,-1),lunesActual=moverDia(hoy,-lunes(hoy));
  return [['Todo','',''],['Hoy',hoy,hoy],['Ayer',previo,previo],['Esta semana',lunesActual,hoy],
    ['Semana anterior',moverDia(lunesActual,-7),moverDia(lunesActual,-1)],['Este mes',inicio,hoy],['Mes anterior',desplazar(actual,-1)+'-01',ayer]];
}

const porOrden=new WeakMap(),porPerfil=new WeakMap();
export function renderRegistros(main) {
  const rangos=rangosRapidos();
  const f=main.filtrosRegistro ??= {limite:40};
  if(f.atajo!=null) [,f.desde,f.hasta]=rangos[f.atajo];
  if(!porOrden.has(S.ordenes))porOrden.set(S.ordenes,new Map(S.ordenes.map(o=>[o.id,o])));
  if(!porPerfil.has(S.registros))porPerfil.set(S.registros,[...new Set(S.registros.map(autor).filter(Boolean))].sort());
  const ordenes=porOrden.get(S.ordenes),perfiles=porPerfil.get(S.registros);
  const foco=main.contains(document.activeElement) ? document.activeElement.name : '';
  const cursor=foco==='buscar' ? document.activeElement.selectionStart : null;
  main.innerHTML=`<div class="ot-cab"><h1>Registros</h1><div class="fc-acciones"><button class="btn-ghost" data-mis-fichas>Mis fichas</button>
    ${puedeVerFinanzas()?`<button id="csv" class="btn-ghost">${iconoUI('exportar')}Exportar CSV</button>`:''}</div></div>
    <section class="card registros">
    ${f.jornada?'<p class="jc-abono">Registros y cobros del '+esc(dmy(f.desde))+' · Importes originales</p>':''}
    <div class="atajos-reg" role="group" aria-label="Fecha de registro">
      ${rangos.map(([t],i)=>`<button class="pill" data-rango="${i}">${t}</button>`).join('')}
    </div>
    <form id="filtros" class="filtros">
      <label class="buscar">Buscar<input type="search" name="buscar" value="${esc(f.buscar)}" placeholder="Placa, cliente, descripción o importe"></label>
      <label>Estado<select name="estado">${opciones(['Vigentes','Pagado','Por cobrar','Registrado','Anulado'],f.estado,'Todos')}</select></label>
      <label>Tipo<select name="tipo">${opciones(['Trabajo','Gasto','Retiro'],f.tipo,'Todos')}</select></label>
      <details ${f.abierto?'open':''}><summary>Más filtros</summary><div>
      <label>Desde<input type="date" name="desde" value="${esc(f.desde)}"></label>
      <label>Hasta<input type="date" name="hasta" value="${esc(f.hasta)}"></label>
      <label>Perfil<select name="perfil">${opciones(perfiles,f.perfil,'Todos')}</select></label>
      <label>Pago<select name="pago">${opciones(['Efectivo','Tarjeta','Transferencia','Mixto','Pendiente'],f.pago,'Todos')}</select></label>
      </div></details>
    </form>
    <div class="reg-cuenta"><span role="status"></span><button class="btn-ghost-sm">Limpiar filtros</button></div>
    <div id="lista-reg"></div><button class="btn-ghost" id="siguiente">Ver más</button></section>`;
  main.querySelector('[data-mis-fichas]').onclick=gestionarFichas;
  const form=main.querySelector('#filtros');
  const lista=main.querySelector('#lista-reg');
  const siguiente=main.querySelector('#siguiente');
  const csv=main.querySelector('#csv');
  const limpiar=main.querySelector('.reg-cuenta button');
  const extra=form.querySelector('details');
  const atajos=main.querySelectorAll('[data-rango]');
  atajos.forEach(b=>b.onclick=()=>{
    delete f.jornada;
    form.parentElement.querySelector('.jc-abono')?.remove();
    f.atajo=Number(b.dataset.rango);
    const [,desde,hasta]=rangos[f.atajo];
    form.elements.desde.value=f.desde=desde;
    form.elements.hasta.value=f.hasta=hasta;
    f.limite=40;
    pintar();
  });
  let datos;
  function pintar() {
    atajos.forEach(b=>{
      const [,desde,hasta]=rangos[Number(b.dataset.rango)];
      const activo=desde===(f.desde||'') && hasta===(f.hasta||'');
      b.classList.toggle('active',activo);
      b.setAttribute('aria-pressed',String(activo));
    });
    const invalido=f.desde && f.hasta && f.desde>f.hasta;
    datos=invalido?[]:filtrarRegistros(S.registros,f,ordenes);
    main.querySelector('.reg-cuenta span').textContent=invalido?'Revisa el rango de fechas.':
      datos.length+' de '+S.registros.length+' registros'+
      ((f.desde||f.hasta)?' · '+(f.desde?dmy(f.desde):'Inicio')+' – '+(f.hasta?dmy(f.hasta):'Hoy'):'');
    lista.innerHTML=datos.slice(0,f.limite).map(r=>ficha(r,ordenes.get(r.ordenId),f.jornada?f.desde:'')).join('') ||
      '<p class="muted-sm">'+(S.registros.length?'Sin resultados.':'Aún no hay movimientos registrados.')+'</p>';
    siguiente.hidden=datos.length<=f.limite;
    limpiar.hidden=!['buscar','tipo','estado','desde','hasta','perfil','pago'].some(k=>f[k]);
    if(csv) csv.disabled=!datos.length;
  }
  form.onsubmit=e=>e.preventDefault();
  extra.ontoggle=()=>{f.abierto=extra.open;};
  form.oninput=e=>{if(['desde','hasta'].includes(e.target.name)){delete f.atajo;delete f.jornada;form.parentElement.querySelector('.jc-abono')?.remove();}f[e.target.name]=e.target.value;f.limite=40;pintar();};
  limpiar.onclick=()=>{delete main.filtrosRegistro;renderRegistros(main);};
  siguiente.onclick=()=>{f.limite+=40;pintar();};
  if(csv) csv.onclick=()=>exportar(datos,ordenes);
  lista.onclick=e=>{
    const b=e.target.closest('[data-accion]');
    if (!b) return;
    const r=datos.find(x=>x.id===b.closest('[data-reg]').dataset.reg);
    if (!r) return;
    if(b.dataset.accion==='ficha') abrirFicha(r);
    if(b.dataset.accion==='editar') editar(r);
    if(b.dataset.accion==='abono') quitarAbono(r,b.dataset.abono);
    if(b.dataset.accion==='anular') solicitarAnulacion(r);
    if(b.dataset.accion==='cobrar') solicitarCobro(r);
    if(b.dataset.accion==='ot') abrirOrden(ordenes.get(r.ordenId));
  };
  pintar();
  volverConsulta(main);
  if(foco) form.elements[foco]?.focus({preventScroll:true});
  if(cursor!==null) form.elements.buscar.setSelectionRange(cursor,cursor);
}
