import { S, puedeVerFinanzas } from './state.js';
import { q, dmy, esc, hoyISO, r2 } from './utils.js';
import { selector, enlazarPeriodo } from './periodos.js';
import { efectivoDia, resumen, enlazarCaja } from './arqueo.js';
import { moverDia, finMes, lunes, estados, jornadas, requiere, coincide, balanceCierres } from './jornadas.js';
import { verDia, verRegistros, verCaja, volverConsulta, hoyMes } from './consulta.js';
import { fila, iconoUI, panel } from './vistas.js';
import { importe } from './detalle-mes.js';

export const consultar=(desde,hasta)=>jornadas(S,desde,hasta,hoyISO(),efectivoDia);
export const mesCaja=mes=>consultar(mes+'-01',hoyMes(mes)||finMes(mes));
const simbolos={cuadrada:'✓',diferencia:'!',auto:'◷',cambio:'↻',falta:'–',baja:'×',curso:'•',antiguo:'≡'};
const marca=k=>k==='vacio'?'':`<i aria-hidden="true" class="jc-signo jc-${k}">${simbolos[k]}</i>`;
const descripcion=x=>x.estado==='diferencia'?(x.cierre.diferencia<0?'Faltan ':'Sobran ')+q(Math.abs(x.cierre.diferencia)):estados[x.estado];
const sinDatos='<p class="muted-sm jc-espacio">Sin resultados para este período.</p>';
const movil=()=>matchMedia('(max-width: 799px)').matches;
const tituloDia=d=>new Intl.DateTimeFormat('es-GT',{weekday:'short',day:'numeric',month:'short',year:'numeric',timeZone:'UTC'}).format(new Date(d+'T00:00:00Z'));
export function fechaDia(d) {
  return `<div class="jc-fecha"><button class="btn-ghost-sm" data-paso="-1" aria-label="Día anterior" ${d<='2000-01-01'?'disabled':''}>‹</button>
    <label>${tituloDia(d)} ${iconoUI('costos')}<input type="date" min="2000-01-01" max="${hoyISO()}" aria-label="Elegir fecha" value="${d}"></label>
    <button class="btn-ghost-sm" data-paso="1" aria-label="Día siguiente" ${d>=hoyISO()?'disabled':''}>›</button></div>`;
}
export function enlazarFecha(main,d,abrir) {
  const input=main.querySelector('.jc-fecha input');
  if(!input) return;
  input.addEventListener('click',()=>{
    try { input.showPicker?.(); } catch { /* Conservar el selector nativo si el navegador lo restringe. */ }
  });
  input.onchange=()=>{if(input.value&&input.validity.valid) abrir(input.value);};
  main.querySelectorAll('[data-paso]').forEach(b=>b.onclick=()=>abrir(moverDia(d,+b.dataset.paso)));
}
export function estadoDia(x) {
  const c=x.cierre;
  const dato=c&&!c.anulado?[c.automatico?'Automático':c.perfil,c.hora,
    c.contado!=null&&!c.automatico?'Contado '+q(c.contado):'Esperado '+q(c.esperado)].filter(Boolean).join(' · '):'';
  return `<div class="jc-estado jc-${x.estado}"><strong>${marca(x.estado)}${descripcion(x)}</strong>
    ${dato?'<span>'+esc(dato)+'</span>':''}</div>`;
}
function ficha(x) {
  const {fecha:d,cierre:c,caja}=x;
  const actual=c&&!c.anulado;
  const antiguas=x.cierres.filter(v=>v!==c).map(v=>fila('Cierre anterior',v.contado==null?'Sin recuento':q(v.contado),[v.perfil,v.hora,v.anulado?'Anulado':''].filter(Boolean).join(' · '))).join('');
  const fuente=actual?c:caja;
  const total=r2(caja.ingresos-caja.gastos-caja.retiros+caja.traslados);
  const campos=actual||x.actividad?
    (actual?fila(c.automatico?'Fondo sugerido':'Fondo inicial',q(c.fondo)):'')+
    fila('Cobros en efectivo',q(fuente.ingresos))+fila('Gastos en efectivo',importe(-fuente.gastos))+
    fila('Retiros en efectivo',importe(-fuente.retiros))+
    (fuente.traslados?fila('Aportes y traslados',importe(fuente.traslados)):'')+
    '<div class="disponible">'+fila(actual?'Efectivo esperado':'Movimiento neto en efectivo',importe(actual?c.esperado:total))+'</div>':'';
  return `<section class="card jc-ficha">
    <button data-calendario class="btn-ghost-sm jc-movil">‹ Volver al historial</button>
    ${fechaDia(d)}${estadoDia(x)}${campos}
    ${x.cambio?'<p class="provisional">Cambió el efectivo después del corte. Ahora se esperan '+importe(r2(c.fondo+total))+'.</p>':''}
    ${actual&&!c.automatico&&c.contado!=null?fila('Efectivo contado',q(c.contado)):''}
    ${c?.automatico&&puedeVerFinanzas()&&d<hoyISO()?'<button class="btn-primary full" data-recuento="'+d+'">Registrar recuento</button>':''}
    ${d===hoyISO()?'<button class="btn-ghost full" data-vista-caja="hoy">Abrir caja de hoy</button>':''}
    <button class="btn-ghost full" data-mov>${iconoUI('lista')} Ver movimientos del día</button>
    ${puedeVerFinanzas()?'<button class="btn-ghost full" data-fin>'+iconoUI('actividad')+' Resumen financiero</button>':''}
    ${c?resumen(c,true):''}${antiguas}</section>`;
}
const tipos=Object.keys(estados).filter(k=>k!=='vacio');
export function controlCaja(mes) {
  const dias=mesCaja(mes),b=balanceCierres(dias);
  const items=tipos.map(k=>{
    const n=dias.filter(x=>x.estado===k).length;
    return n?`<button class="jc-fila" data-control="${k}">${marca(k)}<span>${estados[k]}</span><b>${n} día${n===1?'':'s'} ›</b></button>`:'';
  }).join('');
  const n=dias.filter(requiere).length;
  return panel('Control de caja',(n?`<button class="pill jc-pendiente" data-control="revisar">${n} por revisar ›</button>`:'')+
    (items||sinDatos)+fila('Faltantes',q(b.faltantes))+fila('Sobrantes',q(b.sobrantes))+fila('Diferencia neta',importe(b.neto))+
    '<button class="btn-ghost full" data-control="">Ver historial de caja</button>');
}
export function enlazarControl(main,mes) {
  main.querySelectorAll('[data-control]').forEach(b=>b.onclick=()=>verCaja(main,hoyMes(mes)||finMes(mes),b.dataset.control,true));
}
function calendario(a,dias,lista,hoy) {
  const inicio=a.mes+'-01',fin=finMes(a.mes);
  const celda=x=>{
    const sel=x.fecha===a.fecha,fuera=!coincide(x,a.filtro);
    return `<button data-fecha="${x.fecha}" class="jc-dia ${fuera?'jc-tenue':''}" aria-pressed="${sel}" aria-label="${tituloDia(x.fecha)} · ${descripcion(x)}" ${x.fecha===hoy?'aria-current="date"':''}>${+x.fecha.slice(-2)}${marca(x.estado)}</button>`;
  };
  const opcion=(k,n)=>`<option value="${k}" ${a.filtro===k?'selected':''}>${n}</option>`;
  const botones=tipos.filter(k=>dias.some(x=>x.estado===k)).map(k=>`<button data-estado-caja="${k}" aria-pressed="${k===a.filtro}">${marca(k)}${estados[k]}</button>`).join('');
  return `<section class="card jc-mes">
    <div class="jc-barra">${selector(a.mes,hoy.slice(0,7))}
      <div class="gestion-tabs">${['Calendario','Lista'].map((t,i)=>`<button class="pill ${!!i===a.lista?'active':''}" aria-pressed="${!!i===a.lista}" data-lista="${i}">${t}</button>`).join('')}</div></div>
    <div class="jc-barra"><div class="jc-atajos"><button class="btn-ghost-sm" data-ayer>Ayer</button>
    <button class="btn-ghost-sm" data-semana-caja>7 días</button><button class="btn-ghost-sm" id="actual">Este mes</button></div>
    <select aria-label="Filtrar por estado" id="jc-filtro">${opcion('','Todos')+opcion('revisar','Por revisar')+tipos.map(k=>opcion(k,estados[k])).join('')}</select></div>
    ${a.semana?'<p class="muted-sm">Últimos 7 días · '+dmy(moverDia(hoy,-6))+' – '+dmy(hoy)+'</p>':''}
    ${a.lista?`<div class="jc-lista">${lista.map(x=>`<button class="jc-fila" data-fecha="${x.fecha}" aria-pressed="${x.fecha===a.fecha}">${marca(x.estado)}<span>${tituloDia(x.fecha)}<small>${descripcion(x)}</small></span>
       <b>${x.cierre&&!x.cierre.anulado&&!x.cierre.automatico&&x.cierre.contado!=null?q(x.cierre.contado):'—'} ›</b></button>`).join('')||sinDatos}</div>`:
    `<div class="jc-cal">${['Lu','Ma','Mi','Ju','Vi','Sá','Do'].map(n=>'<span>'+n+'</span>').join('')}
      ${'<i></i>'.repeat(lunes(inicio))}${dias.map(celda).join('')}
      ${Array.from({length:+fin.slice(-2)-dias.length},(_,i)=>'<span class="jc-dia jc-tenue">'+(dias.length+i+1)+'</span>').join('')}</div>
      <div class="jc-clave">${botones}</div>`}
    </section>`;
}
export function cabeceraCaja(main,redibujar,contenido='') {
  const hoy=hoyISO(),a=main.agenda,mes=a?.mes||hoy.slice(0,7);
  const dias=a?.semana?consultar(moverDia(hoy,-6),hoy):mesCaja(mes);
  const pendientes=dias.filter(requiere).length;
  const lista=dias.filter(x=>x.estado!=='vacio'&&coincide(x,a?.filtro)).reverse();
  const seleccion=dias.find(v=>v.fecha===a?.fecha);
  // Si el recuento se acaba de resolver, mantener su ficha hasta salir del detalle.
  const x=seleccion&&(a.detalle||(coincide(seleccion,a.filtro)&&(!a.lista||seleccion.estado!=='vacio')))?
    seleccion:lista[0];
  if(a&&x) a.fecha=x.fecha;
  const barra=`<div class="fin-cab jc-cab"><h1>Caja</h1>
    <div class="gestion-tabs"><button data-vista-caja="hoy" class="pill ${a?'':'active'}" aria-pressed="${!a}">Hoy</button>
    <button data-vista-caja="hist" class="pill ${a?'active':''}" aria-pressed="${!!a}">Historial de caja</button></div>
    ${pendientes?'<button class="pill jc-pendiente" data-revisar>'+pendientes+' por revisar ›</button>':''}</div>`;
  main.innerHTML=barra+(a?`<div class="jc-grid ${a.detalle&&x?'jc-abierto':''}">${calendario(a,dias,lista,hoy)}${x?ficha(x):'<div class="card jc-ficha">'+sinDatos+'</div>'}</div>`:contenido);
  function abrir(datos,arriba=false) {
    const pos=main.querySelector('.jc-lista')?.scrollTop||0;
    main.agenda=datos;
    redibujar(main);
    const cont=main.querySelector('.jc-lista');
    if(cont && datos?.lista && a?.lista && datos.filtro===a.filtro && datos.mes===mes) cont.scrollTop=pos;
    if(arriba) window.scrollTo(0,0);
  }
  const base={mes:hoy.slice(0,7),fecha:hoy.endsWith('-01')?hoy:moverDia(hoy,-1),lista:false,filtro:''};
  main.querySelectorAll('[data-vista-caja]').forEach(b=>b.onclick=()=>{
    delete main.retorno;
    abrir(b.dataset.vistaCaja==='hoy'?null:base,true);
  });
  const revisar=main.querySelector('[data-revisar]');
  if(revisar) revisar.onclick=()=>abrir({...base,...a,lista:true,filtro:'revisar',detalle:false},true);
  if(!a) return;
  volverConsulta(main);
  const cambiar=m=>abrir({...a,mes:m,fecha:'',detalle:false,semana:false});
  enlazarPeriodo(main,mes,cambiar);
  main.querySelector('#actual').onclick=()=>abrir({...base,fecha:hoy});
  const elegir=d=>abrir({...a,posicion:a.detalle?a.posicion:window.scrollY,fecha:d,mes:a.semana&&d>=moverDia(hoy,-6)?mes:d.slice(0,7),detalle:true,
    semana:a.semana&&d>=moverDia(hoy,-6),filtro:dias.some(v=>v.fecha===d&&coincide(v,a.filtro))?a.filtro:''},movil());
  main.querySelectorAll('[data-fecha]').forEach(b=>b.onclick=()=>elegir(b.dataset.fecha));
  main.querySelector('[data-ayer]').onclick=()=>abrir({...base,mes:moverDia(hoy,-1).slice(0,7),detalle:true},true);
  main.querySelector('[data-semana-caja]').onclick=()=>abrir({...base,semana:true,lista:true});
  main.querySelectorAll('[data-lista]').forEach(b=>b.onclick=()=>abrir({...a,lista:b.dataset.lista==='1',semana:false,detalle:false}));
  const filtrar=filtro=>abrir({...a,filtro,detalle:false});
  main.querySelector('#jc-filtro').onchange=e=>filtrar(e.target.value);
  main.querySelectorAll('[data-estado-caja]').forEach(b=>b.onclick=()=>filtrar(b.dataset.estadoCaja===a.filtro?'':b.dataset.estadoCaja));
  if(!x) return;
  main.querySelector('[data-calendario]').onclick=()=>{
    abrir({...a,detalle:false});
    window.scrollTo(0,a.posicion||0);
  };
  enlazarFecha(main,x.fecha,elegir);
  main.querySelector('[data-mov]').onclick=()=>verRegistros(main,x.fecha);
  if(puedeVerFinanzas()) main.querySelector('[data-fin]').onclick=()=>verDia(main,x.fecha);
  enlazarCaja(main);
}
