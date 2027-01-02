// Dos transportes separados. La práctica funciona sin iniciar Firebase.
import {S} from './state.js';
import {practica} from './modo.js';
import {esc,toast} from './utils.js';
import {propias} from './orden-modelo.js';
import {ventana} from './dialogo.js';
import {archivo,detalle} from './archivo.js';
import {guardarVersion} from './archivo-modelo.js';
import {confirmada,fotoDePractica,limpiarFotos} from './inspeccion.js';
import {sugerirTipo} from './ficha-modelo.js';
import {etapas,iniciar,estadoEnlace,registrar,paraCliente,plazo} from './seguimiento-modelo.js';

import {comprobante,huella,activos,finalizable,dinero} from './comprobante.js';
import {editar,verificador} from './comprobante-ui.js';
const fichas=new Map();
const nube=practica||typeof window==='undefined'||!window.document?.head?null:await import('../firestore/taller.mjs');
export function conectar(){nube?.conectar(fichas)}
export function salir(){nube?.limpiar()}
export function sincronizar(){nube?.reconciliar()}
export function guardarInspeccion(id,f){return nube.guardar(id,fichas.get(id),f)}
if(nube)window.addEventListener('online',sincronizar);
const orden=id=>S.ordenes.find(o=>o.id===id);
const permitido=o=>o&&S.usuario?.activo&&S.user?.uid===S.usuario.uid&&propias(S.usuario,o);
const ahora=c=>Math.max(c?.simulado||0,Date.now());
const estado=(c,o)=>estadoEnlace(c,o,ahora(c));
const fecha=t=>new Date(t).toLocaleString('es-GT',{dateStyle:'medium',timeStyle:'short',timeZone:'America/Guatemala'});
const ruta=c=>!practica?'https://taller-san-martin.web.app/seguimiento/#'+c.clave:new URL('./practica/seguimiento.html#'+c.clave,document.baseURI).href;
export const existe=id=>fichas.has(id);
export function acceso(o){
  if(!permitido(o)||o.estado==='Cancelada'||(!existe(o.id)&&o.estado==='Entregado'))return '';
  const c=fichas.get(o.id);
  return '<button type="button" class="btn-ghost fc-acceso" data-seguir>'+
    (c?'Ficha · '+(estado(c,o)==='Activo'?'En vivo':estado(c,o)):'Crear ficha de cliente')+'</button>';
}
const proyeccion=(c,o)=>paraCliente(c,o,confirmada(o),ahora(c),sugerirTipo(o.vehiculo),fotoDePractica);
async function emitirPDF(c,id){
  if(nube)return nube.descargar(c);
  const o=orden(id);
  if(!permitido(o)||estado(c,o)!=='Activo'||c.generando)throw Error('Ficha no disponible');
  c.generando=true;
  try{
    const datos=proyeccion(c,o),fecha=Date.now();
    const folio=datos.numero+'-'+crypto.randomUUID().slice(0,8).toUpperCase();
    const {crearPDF}=await import('../practica/pdf.mjs?v=2.1.1');
    const bytes=await crearPDF(datos,{logo:document.querySelector('img.marca-color'),folioPDF:folio,emision:fecha});
    const firma=await huella(bytes);
    const vigente=orden(id);
    if(!permitido(vigente)||estado(c,vigente)!=='Activo'||JSON.stringify(datos)!==JSON.stringify(proyeccion(c,vigente)))throw Error('Ficha actualizada');
    c.huellas.set(firma,{folio,fecha,version:datos.comprobante?c.versiones?.length:0});
    return {bytes,nombre:'San-Martin-'+folio+'.pdf'};
  }finally{c.generando=false}
}
function emitir(id){
  const c=fichas.get(id),o=orden(id);
  if(!c?.canal)return;
  if(!permitido(o)||o.estado==='Cancelada')c.baja=true;
  if(estado(c,o)!=='Activo'){
    c.canal.postMessage({situacion:estado(c,o)});
    if(c.baja){c.canal.close();c.canal=null}
    clearTimeout(c.timer);
    return;
  }
  const datos=proyeccion(c,o);
  guardarVersion(c,datos.comprobante,Date.now());
  c.canal.postMessage(datos);
}
function programar(id,c){
  const falta=c.creado+plazo-ahora(c);
  if(falta<=0)return emitir(id);
  c.timer=setTimeout(()=>programar(id,c),Math.min(2000000000,falta));
}
async function crear(o){
  if(!permitido(o)||existe(o.id))return;
  const c=iniciar(o,crypto.randomUUID(),Date.now());
  if(nube){c.huellas=new Map();return nube.guardarFicha(o.id,c)}
  c.canal=new BroadcastChannel('tsm-practica-'+c.clave);
  c.huellas=new Map();
  c.canal.onmessage=async({data})=>{
    if(data==='consultar')return emitir(o.id);
    const solicitud=data?.solicitud;
    if(typeof solicitud!=='string'||!permitido(orden(o.id)))return;
    if(data.tipo==='verificar'){
      c.canal?.postMessage({solicitud,registro:c.huellas.get(data.huella)});
    }else if(data.tipo==='pdf'){
      try{
        const pdf=await emitirPDF(c,o.id);
        c.canal?.postMessage({solicitud,...pdf});
      }catch{c.canal?.postMessage({solicitud,error:true})}
    }
  };
  fichas.set(o.id,c);
  programar(o.id,c);
}
if(practica&&typeof document!=='undefined'&&document.addEventListener){
  document.addEventListener('orden-guardada',({detail:id})=>{
    const c=fichas.get(id);
    if(!c?.canal)return;
    const o=orden(id);
    if(!permitido(o)||estado(c,o)!=='Activo')return emitir(id);
    if(c.publicado&&!comprobante(c,o))delete c.publicado;
    registrar(c,o,ahora(c));
    emitir(id);
  });
  document.addEventListener('inspeccion-confirmada',e=>emitir(e.detail));
  window.addEventListener('pagehide',e=>{
    if(e.persisted)return;
    for(const [id,c] of fichas){c.baja=true;emitir(id)}
  });
}
function obtener(){
  const lista=[];
  for(const o of S.ordenes){
    if(!permitido(o))continue;
    const c=fichas.get(o.id),i=confirmada(o);
    if(!c&&!i)continue;
    lista.push({o,c,i,estado:c?estado(c,o):'Sin enlace',cuando:c?.creado||i.ingreso.fecha});
  }
  return lista.sort((a,b)=>b.cuando-a.cuando);
}
function simular(id,ms){
  const o=orden(id),c=fichas.get(id);
  if(!permitido(o))return;
  limpiarFotos(confirmada(o),ms);
  if(!c)return;
  c.simulado=Math.max(ahora(c),ms);
  emitir(id);
}
export async function listar(div,volver,filtro){
  if(nube){
    if(!div)return;
    div.textContent='Consultando archivo…';
    const disponible=await nube.disponible();
    if(!div.isConnected)return;
    if(!disponible){div.textContent='Archivo sin conexión. Vuelve a abrir Mis fichas.';return}
  }
  archivo(div,{obtener,abrir,volver,simular},filtro);
}
export function abrir(id,volver){
  const o=orden(id);
  if(!permitido(o))return;
  const c=fichas.get(id),activa=estado(c,o)==='Activo';
  const recibo=c&&comprobante(c,o);
  const titulo=esc(o.codigo)+' · '+esc(o.vehiculo||'Vehículo');
  const d=ventana('Ficha del cliente',`<div class="fc-editor">
    <strong>${titulo}</strong>
    ${!c?`<p>El cliente verá el estado de la orden, la inspección confirmada con sus fotos y los mensajes que publiques aquí.</p>
      <small>Vigencia de 45 días desde la creación. Los importes se mostrarán cuando publiques el comprobante. La bitácora es privada.</small>
      <button class="btn-primary" data-iniciar>Crear seguimiento</button>`:
      activa?`<div class="fc-auto"><div><b>${etapas[o.estado][1]}</b><small class="fc-razon">Vence el ${fecha(c.creado+plazo)}</small></div></div>
        <button class="btn-primary" data-abrir-cliente>Ver como cliente ↗</button>
        ${practica?'<small>Se abre en otra pestaña de este navegador. Mantén abierta la práctica para ver los cambios.</small>':
        '<button class="btn-ghost" data-copiar>Copiar enlace</button>'+(navigator.share?'<button class="btn-ghost" data-compartir>Compartir</button>':'')}
        ${activos(o).length?`<button class="btn-ghost" data-importes>${recibo?'Comprobante · '+dinero(recibo.total):finalizable(o)?'Preparar comprobante':'Servicios y repuestos'}</button>`:'<small>Agrega un servicio a la orden para preparar el comprobante.</small>'}
        <button class="btn-ghost-sm" data-pdf-taller>Descargar PDF</button>
        <form data-publicar><label>Mensaje para el cliente<textarea maxlength="160" required rows="2" placeholder="Escribe un avance"></textarea></label>
        <button class="btn-ghost full">Publicar avance</button></form>`:
        `<p>Enlace ${estado(c,o).toLowerCase()} · La orden sigue disponible en el taller.</p>`}
    ${c?'<button class="btn-ghost" data-archivo-orden>Ver archivo privado</button>':''}
    <div data-verificar></div><button class="btn-ghost" data-retorno>Volver</button>
    ${c?`<details><summary>Historial del cliente</summary>${[...c.eventos].reverse().map(e=>`<div class="fc-item"><b>${etapas[e.estado][1]}</b>${esc(e.texto)}<small>${fecha(e.fecha)}</small></div>`).join('')}</details>`:''}
    ${activa?`<details><summary>Administrar enlace</summary>
      ${practica?'<button class="btn-ghost full" data-expirar>Simular día 45</button>':''}
      <button class="btn-ghost full anular" data-revocar>Desactivar enlace</button></details>`:''}
    ${practica?'<small>Solo práctica · Los datos se descartan al recargar o salir.</small>':''}
    </div>`);
  const q=s=>d.querySelector(s);
  q('[data-retorno]').onclick=volver;
  const refrescar=()=>abrir(id,volver);
  if(!c){
    q('[data-iniciar]').onclick=async e=>{
      if((practica&&!window.BroadcastChannel)||!crypto.randomUUID)return toast('Usa un navegador actualizado para probar el seguimiento.');
      const b=e.currentTarget;b.disabled=true;b.textContent='Preparando ficha…';
      try{await crear(orden(id));if(b.isConnected&&d.open)refrescar()}
      finally{b.disabled=false}
    };
    return;
  }
  q('[data-archivo-orden]').onclick=()=>detalle(id,{obtener,abrir,volver:refrescar,simular});
  verificador(q('[data-verificar]'),c,id);
  if(!activa)return;
  const actual=()=>{const v=orden(id);return permitido(v)&&estado(c,v)==='Activo'?v:null};
  const precio=q('[data-importes]');
  if(precio)precio.onclick=()=>editar(c,o,actual,refrescar,async opciones=>{
    if(nube)return nube.guardarFicha(id,c,opciones);
    if(opciones?.borrador)return true;
    emitir(id);return true;
  });
  if(nube){
    q('[data-copiar]').onclick=async()=>{
      try{await navigator.clipboard.writeText(ruta(c));toast('Enlace copiado')}
      catch{prompt('Copia el enlace de la ficha',ruta(c))}
    };
    const enviar=q('[data-compartir]');
    if(enviar)enviar.onclick=()=>navigator.share({title:'Taller San Martín',url:ruta(c)}).catch(()=>{});
  }
  q('[data-pdf-taller]').onclick=async e=>{
    const b=e.currentTarget;
    b.disabled=true;b.textContent='Preparando PDF…';
    try{
      const {guardarArchivo}=await import('../portal/qr.mjs');
      const {bytes,nombre}=await emitirPDF(c,id);
      if(b.isConnected)guardarArchivo(new Blob([bytes],{type:'application/pdf'}),nombre);
    }catch{toast('No se pudo generar el PDF. Vuelve a intentarlo.')}
    finally{b.disabled=false;b.textContent='Descargar PDF'}
  };
  q('[data-abrir-cliente]').onclick=()=>window.open(ruta(c),'_blank','noopener,noreferrer');
  conectarAvance(d,id,c,refrescar);
  for(const k of (practica?['expirar','revocar']:['revocar']))q('[data-'+k+']').onclick=async()=>{
    if(!confirm(k==='expirar'?'¿Simular el vencimiento? Para reiniciar la práctica, recarga la página.':'¿Desactivar el enlace?'))return;
    if(k==='expirar')simular(id,c.creado+plazo);else{c.baja=true;if(nube)await nube.guardarFicha(id,c);else emitir(id)}
    refrescar();
  };
}

export const activa=o=>permitido(o)&&estado(fichas.get(o.id),o)==='Activo';
export function avance(id,volver){
  const o=orden(id),c=fichas.get(id);
  if(!activa(o))return volver();
  const d=ventana('Avance al cliente',`<form data-publicar>
    <label>Mensaje visible en la ficha de ${esc(o.codigo)}<textarea maxlength="160" required rows="3"></textarea></label>
    <button class="btn-primary">Publicar en la ficha</button>
    <button class="btn-ghost" type="button" data-volver>Volver a la orden</button>
  </form>`);
  d.querySelector('[data-volver]').onclick=volver;
  conectarAvance(d,id,c,volver);
}
function conectarAvance(d,id,c,refrescar){
  const q=s=>d.querySelector(s);
  q('[data-publicar]').onsubmit=async e=>{
    e.preventDefault();
    const mensaje=q('textarea').value.trim();
    if(!mensaje)return q('textarea').focus();
    if(c!==fichas.get(id)||!activa(orden(id))){
      toast('La ficha cambió. Vuelve a abrirla.');refrescar();return;
    }
    if(registrar(c,orden(id),ahora(c),mensaje)){
      if(nube){
        const b=q('[data-publicar] button');b.disabled=true;
        const ok=await nube.guardarFicha(id,c);
        if(!b.isConnected||!d.open)return;
        if(!ok){refrescar();return}
      }else emitir(id);
      toast('Avance publicado');
    }
    refrescar();
  };
}
