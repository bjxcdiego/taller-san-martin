import {etapas} from '../js/seguimiento-modelo.js';
import {lados,clases} from '../js/inspeccion-modelo.js';
import {dibujar} from '../js/inspeccion-vistas.js';
import {ilustracion} from '../portal/vehiculos.mjs';
import {paisaje,contacto,fecha} from '../portal/ficha.mjs';
import {icono} from '../portal/iconos.mjs';
import {esc} from '../js/utils.js';
const q=s=>document.querySelector(s);
const ficha=q('article'),estado=q('#resultado');
const momento=(t,largo=false)=>new Date(t).toLocaleString('es-GT',{timeZone:'America/Guatemala',dateStyle:largo?'long':'medium',timeStyle:'short'});
let canal,limite,espera,anterior;
function ocultar(mensaje){
  clearTimeout(limite);clearTimeout(espera);anterior=null;
  ficha.replaceChildren();ficha.hidden=true;q('#folio').textContent='';
  estado.hidden=false;estado.textContent=mensaje;
}
function caducar(vence){
  clearTimeout(limite);
  const falta=vence-Date.now();
  if(falta<=0){ocultar('El enlace de esta ficha venció.');return true}
  limite=setTimeout(()=>caducar(vence),Math.min(falta,2000000000));
  return false;
}
function recepcion(i){
  if(!i)return '';
  return `<section class="recepcion"><h2>Inspección de ingreso</h2><small>${momento(i.fecha)}</small>
    ${i.resultado?'<p>'+esc(i.resultado)+'</p>':''}
    ${i.marcas.map((m,n)=>`<details data-marca="${n}">
      <summary><span class="num">${n+1}</span><span><b>${clases[m.t]}</b> · ${lados[m.v]}
      ${m.anexo?'<small>Anexo · '+momento(m.fecha)+'</small>':''}</span>
      ${m.foto?'<img alt="Ver foto" src="'+esc(m.foto)+'">':''}</summary>
      ${m.detalle?'<p>'+esc(m.detalle)+'</p>':''}
      <div class="ubicacion"></div></details>`).join('')}</section>`;
}
function mostrar(d){
  clearTimeout(espera);
  if(d.situacion!=='Activo'){
    canal.close();return ocultar(d.situacion==='Vencido'?'El enlace de esta ficha venció.':'Este enlace ya no está activo.');
  }
  if(caducar(d.vence))return;
  if(anterior===JSON.stringify(d))return;
  anterior=JSON.stringify(d);
  const abiertos=[...document.querySelectorAll('details[open]')].map(x=>x.dataset.marca);
  const [paso,nombre]=etapas[d.estado],eventos=[...d.eventos].reverse(),ultimo=eventos[0];
  const modelo=d.tipo||'sedan';
  estado.hidden=true;ficha.hidden=false;
  q('#folio').textContent=[fecha(d.fecha,true),d.numero].filter(Boolean).join(' · ');
  ficha.innerHTML=`<div class="portada">
    <div class="escena">${paisaje()}${ilustracion(modelo,d.color)}</div>
    <div class="datos"><div class="etiqueta">Tu vehículo</div><h1>${esc(d.vehiculo)}</h1></div>
    </div>
    <section class="progreso"><div><div aria-live="polite"><span>Seguimiento · ${paso}/4</span><h2>${nombre}</h2></div>
      <button class="guardar" aria-label="Imprimir o guardar en PDF">${icono('down')} PDF</button></div>
      <div class="tramo" aria-hidden="true">${[1,2,3,4].map(n=>'<i class="'+(n<=paso?'lleno':'')+'"></i>').join('')}</div>
      <small>Actualizado · ${momento(ultimo.fecha)}</small></section>
    <div class="columnas"><div class="grupo">
      <section class="historial"><h2>Avances</h2>
      ${eventos.map((e,i)=>`<div class="evento" ${i>1?'hidden':''}><b>${etapas[e.estado][1]}</b><small>${momento(e.fecha)}</small>
      ${e.texto?'<p>'+esc(e.texto)+'</p>':''}</div>`).join('')}
      ${eventos.length>2?'<button class="externos" data-mas>Ver historial completo</button>':''}
      </section>
      ${recepcion(d.inspeccion)}</div>
      <div class="grupo">${contacto(d.numero,true)}
      <section class="vigencia"><h3>Disponible durante 45 días</h3>
        <p>El enlace vence el ${momento(d.vence,true)}. Guarda el PDF para conservar una copia.</p></section></div></div>`;
  for(const det of ficha.querySelectorAll('details')){
    const n=Number(det.dataset.marca),m=d.inspeccion.marcas[n];
    const llenar=()=>{
      const zona=det.querySelector('.ubicacion');
      if(zona.childElementCount)return;
      const svg=dibujar(m.v,modelo,d.color).replaceAll('insp-','marca'+n+'-');
      zona.innerHTML=`<div class="silueta">${svg}<span class="num" style="left:${Number(m.x)}%;top:${Number(m.y)}%">${n+1}</span></div>
        ${m.foto?'<img src="'+esc(m.foto)+'" alt="Detalle del daño '+(n+1)+'">':''}`;
    };
    det.ontoggle=()=>{if(det.open)llenar()};
    if(abiertos.includes(det.dataset.marca)){det.open=true;llenar()}
    det.preparar=llenar;
  }
  const mas=q('[data-mas]');
  if(mas)mas.onclick=()=>{
    const expandir=!!q('.evento[hidden]');
    ficha.querySelectorAll('.evento').forEach((e,n)=>e.hidden=n>1&&!expandir);
    mas.textContent=expandir?'Mostrar menos':'Ver historial completo';
  };
  q('.guardar').onclick=()=>window.print();
  const contactoDemo=q('.contacto');
  const aviso=document.createElement('p');aviso.setAttribute('role','status');contactoDemo.append(aviso);
  contactoDemo.onclick=e=>{
    const boton=e.target.closest('button');
    if(boton)aviso.textContent='Práctica · '+boton.textContent.trim();
  };
}
window.onbeforeprint=()=>{
  for(const det of ficha.querySelectorAll('details')){
    det.antes=det.open;det.preparar();det.open=true;
  }
};
window.onafterprint=()=>{for(const det of ficha.querySelectorAll('details'))det.open=det.antes};
function pedir(){
  clearTimeout(espera);
  canal.postMessage('consultar');
  espera=setTimeout(()=>ocultar('Ficha de práctica sin conexión. Ábrela desde la orden en el mismo navegador.'),6000);
}
function conectar(){
  canal?.close();ocultar('Consultando tu ficha…');
  const clave=location.hash.slice(1);
  if(!/^[\da-f-]{36}$/.test(clave)||!window.BroadcastChannel)return ocultar('Abre la ficha desde la orden de práctica.');
  canal=new BroadcastChannel('tsm-practica-'+clave);
  canal.onmessage=({data})=>{if(data?.situacion)mostrar(data)};
  pedir();
}
window.onhashchange=conectar;
window.onpagehide=()=>{canal?.close();canal=null;ocultar('Ficha de práctica')};
window.onpageshow=e=>{if(e.persisted)conectar()};
document.addEventListener('visibilitychange',()=>{if(!document.hidden&&canal&&anterior)pedir()});
conectar();
