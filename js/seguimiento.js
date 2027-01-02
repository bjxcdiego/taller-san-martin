// Piloto local. El canal existe únicamente mientras la pestaña de práctica está abierta.
import {S} from './state.js';
import {practica} from './modo.js';
import {esc,toast} from './utils.js';
import {propias} from './orden-modelo.js';
import {ventana} from './dialogo.js';
import {confirmada,fotoDePractica} from './inspeccion.js';
import {sugerirTipo} from './ficha-modelo.js';
import {etapas,iniciar,estadoEnlace,registrar,paraCliente,plazo} from './seguimiento-modelo.js';

const fichas=new Map();
const orden=id=>S.ordenes.find(o=>o.id===id);
const permitido=o=>practica&&o&&S.usuario?.activo&&S.user?.uid===S.usuario.uid&&propias(S.usuario,o);
const ahora=c=>c?.simulado?c.creado+plazo:Date.now();
const estado=(c,o)=>estadoEnlace(c,o,ahora(c));
const fecha=t=>new Date(t).toLocaleString('es-GT',{dateStyle:'medium',timeStyle:'short',timeZone:'America/Guatemala'});
const ruta=c=>new URL('./practica/seguimiento.html#'+c.clave,document.baseURI).href;
export const existe=id=>fichas.has(id);
export function acceso(o){
  if(!permitido(o)||o.estado==='Cancelada'||(!existe(o.id)&&['Listo','Entregado'].includes(o.estado)))return '';
  const c=fichas.get(o.id);
  return '<button type="button" class="btn-ghost fc-acceso" data-seguir>'+
    (c?'Ficha del cliente · '+(estado(c,o)==='Activo'?'En vivo':estado(c,o)):'Crear ficha de seguimiento')+'</button>';
}
function emitir(id){
  const c=fichas.get(id),o=orden(id);
  if(!c?.canal)return;
  if(!permitido(o)||o.estado==='Cancelada')c.baja=true;
  if(estado(c,o)!=='Activo'){
    c.canal.postMessage({situacion:estado(c,o)});
    c.canal.close();c.canal=null;clearTimeout(c.timer);
    return;
  }
  c.canal.postMessage(paraCliente(c,o,confirmada(o),ahora(c),sugerirTipo(o.vehiculo),fotoDePractica));
}
function programar(id,c){
  const falta=c.creado+plazo-Date.now();
  if(falta<=0)return emitir(id);
  c.timer=setTimeout(()=>programar(id,c),Math.min(2000000000,falta));
}
function crear(o){
  if(!permitido(o)||existe(o.id))return;
  const c=iniciar(o,crypto.randomUUID(),Date.now());
  c.canal=new BroadcastChannel('tsm-practica-'+c.clave);
  c.canal.onmessage=e=>{if(e.data==='consultar')emitir(o.id)};
  fichas.set(o.id,c);
  programar(o.id,c);
}
if(practica&&typeof document!=='undefined'&&document.addEventListener){
  document.addEventListener('orden-guardada',({detail:id})=>{
    const c=fichas.get(id);
    if(!c?.canal)return;
    const o=orden(id);
    if(!permitido(o)||estado(c,o)!=='Activo'||registrar(c,o,ahora(c))||c.vehiculo!==o.vehiculo){
      c.vehiculo=o?.vehiculo;
      emitir(id);
    }
  });
  document.addEventListener('inspeccion-confirmada',e=>emitir(e.detail));
  window.addEventListener('pagehide',e=>{
    if(e.persisted)return;
    for(const [id,c] of fichas){c.baja=true;emitir(id)}
  });
}
export function listar(div,volver){
  if(!div)return;
  const lista=[...fichas].reverse().filter(([id])=>permitido(orden(id)));
  if(!lista.length)return;
  div.innerHTML='<h3>Seguimiento</h3>'+lista.map(([id,c],i)=>{
    const o=orden(id);
    return `<div class="fc-item"><b>${esc(o.codigo)} · ${esc(o.vehiculo)}</b>
      <small>${estado(c,o)} · ${fecha(c.creado+plazo)}</small>
      <button class="btn-ghost-sm" data-ver-seguimiento="${i}">Consultar ficha</button></div>`;
  }).join('');
  div.querySelectorAll('button').forEach((b,i)=>b.onclick=()=>abrir(lista[i][0],volver));
}
export function abrir(id,volver){
  const o=orden(id);
  if(!permitido(o))return;
  const c=fichas.get(id),activa=estado(c,o)==='Activo';
  const titulo=esc(o.codigo)+' · '+esc(o.vehiculo||'Vehículo');
  const d=ventana('Ficha del cliente',`<div class="fc-editor">
    <strong>${titulo}</strong>
    ${!c?`<p>El cliente verá el estado de la orden, la inspección confirmada con sus fotos y los mensajes que publiques aquí.</p>
      <small>Vigencia de 45 días desde la creación. Los cobros y la bitácora son privados.</small>
      <button class="btn-primary" data-iniciar>Crear seguimiento</button>`:
      activa?`<div class="fc-auto"><div><b>${etapas[o.estado][1]}</b><small class="fc-razon">Vence el ${fecha(c.creado+plazo)}</small></div></div>
        <button class="btn-primary" data-abrir-cliente>Ver como cliente ↗</button>
        <small>Se abre en otra pestaña de este navegador. Mantén abierta la práctica para ver los cambios.</small>
        <form data-publicar><label>Mensaje para el cliente<textarea maxlength="160" required rows="2" placeholder="Escribe un avance"></textarea></label>
        <button class="btn-ghost full">Publicar avance</button></form>`:
        `<p>Enlace ${estado(c,o).toLowerCase()} · La orden sigue disponible en el taller.</p>`}
    <button class="btn-ghost" data-retorno>Volver</button>
    ${c?`<details><summary>Historial del cliente</summary>${[...c.eventos].reverse().map(e=>`<div class="fc-item"><b>${etapas[e.estado][1]}</b>${esc(e.texto)}<small>${fecha(e.fecha)}</small></div>`).join('')}</details>`:''}
    ${activa?`<details><summary>Administrar enlace</summary>
      <button class="btn-ghost full" data-expirar>Simular día 45</button>
      <button class="btn-ghost full anular" data-revocar>Desactivar enlace</button></details>`:''}
    <small>Solo práctica · Los datos se descartan al recargar o salir.</small>
    </div>`);
  const q=s=>d.querySelector(s);
  q('[data-retorno]').onclick=volver;
  const refrescar=()=>abrir(id,volver);
  if(!c){
    q('[data-iniciar]').onclick=()=>{
      if(!window.BroadcastChannel||!crypto.randomUUID)return toast('Usa un navegador actualizado para probar el seguimiento.');
      crear(orden(id));refrescar();
    };
    return;
  }
  if(!activa)return;
  q('[data-abrir-cliente]').onclick=()=>window.open(ruta(c),'_blank','noopener,noreferrer');
  q('[data-publicar]').onsubmit=e=>{
    e.preventDefault();
    const mensaje=q('textarea').value.trim();
    if(!mensaje)return q('textarea').focus();
    if(permitido(orden(id))&&registrar(c,orden(id),ahora(c),mensaje)){
      emitir(id);toast('Avance publicado');
    }
    refrescar();
  };
  for(const k of ['expirar','revocar'])q('[data-'+k+']').onclick=()=>{
    if(!confirm(k==='expirar'?'¿Simular el vencimiento? Para reiniciar la práctica, recarga la página.':'¿Desactivar el enlace de práctica?'))return;
    if(k==='expirar')c.simulado=true;else c.baja=true;
    emitir(id);refrescar();
  };
}
