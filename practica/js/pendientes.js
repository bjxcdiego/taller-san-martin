import { practica } from './modo.js';
import { conSecuencia } from './secuencia.js';
import { S } from './state.js';
import { doc,db,serverTimestamp } from './firebase.js';
import { q,esc,dmy,r2,toast,hoyISO,horaActual,RET } from './utils.js';
import { Aviso } from './orden-modelo.js';
import { ventana,enviar } from './dialogo.js';
import { fila } from './vistas.js';

// Un registro por clave, sin mezclar las colas de distintas cuentas del dispositivo.
const nombre='taller-san-martin-pendientes';
let conexion;
async function almacen(accion,modo='readonly') {
  if(practica) throw new Aviso('La práctica no usa la cola del taller.');
  if(!globalThis.indexedDB) throw new Aviso('No hay almacenamiento local disponible.');
  if(!conexion) conexion=new Promise((resolve,reject)=>{
    const abrir=indexedDB.open(nombre,1);
    abrir.onupgradeneeded=()=>{
      const tabla=abrir.result.createObjectStore('cola',{keyPath:'id'});
      tabla.createIndex('autor','uid');
    };
    abrir.onsuccess=()=>resolve(abrir.result);
    abrir.onerror=()=>reject(abrir.error);
  }).catch(e=>{conexion=null;throw e;});
  const base=await conexion;
  return new Promise((resolve,reject)=>{
    const tx=base.transaction('cola',modo);
    const req=accion(tx.objectStore('cola'));
    tx.oncomplete=()=>resolve(req.result);
    tx.onabort=()=>reject(tx.error);
  });
}
const listar=uid=>almacen(t=>t.index('autor').getAll(uid));
const registrar=f=>almacen(t=>t.put(f),'readwrite');
const retirar=id=>almacen(t=>t.delete(id),'readwrite');
const enExclusion=(uid,fn)=>navigator.locks?.request?navigator.locks.request(nombre+':'+uid,fn):fn();
const activo=uid=>uid && S.user?.uid===uid && S.usuario?.uid===uid && S.usuario.activo && !S.errorCarga;
export const sinRed=error=>['unavailable','deadline-exceeded','network-request-failed'].includes(error?.code);

export function validarLocal(r,uid) {
  if(!r || r.creadoPorUid!==uid || !['Trabajo','Gasto'].includes(r.tipo) || r.concepto===RET ||
     r.fijoId || (r.ordenId && r.tipo!=='Gasto') || !r.lineas?.length ||
     !(r.monto>0 && r.monto<=100000) || r2(r.lineas.reduce((n,l)=>n+l.monto,0))!==r.monto)
    throw new Aviso('Revisa el registro antes de sincronizar.');
}

export async function confirmarPendiente(p) {
  const {uid,id,registro:r}=p;
  validarLocal(r,uid);
  if(!activo(uid) || !S.conectado) throw new Aviso('Se necesita conexión con la cuenta original.');
  const ref=doc(db,'registros',id);
  return conSecuencia('seqReg',async (tx,siguiente)=>{
    const cuenta=(await tx.get(doc(db,'usuarios',uid))).data();
    if(!activo(uid) || !cuenta?.activo || !['admin','dueno','operador'].includes(cuenta.rol))
      throw new Aviso('Verifica el acceso de tu cuenta.');
    const existente=(await tx.get(ref)).data();
    // Una respuesta perdida, dos pestañas o una recarga deben converger al mismo documento.
    if(existente) {
      if(existente.creadoPorUid!==uid || existente.idOperacion!==id) throw new Aviso('Revisa el número de operación.');
      return 'existente';
    }
    if(!p.baja) {
      for(const l of r.lineas) {
        const s=(await tx.get(doc(db,'catalogo',l.catalogoId))).data();
        if(!s || s.tipo!==(r.tipo==='Trabajo'?'Servicio':'Gasto') || s.activo===false || s.nombre!==l.concepto || !!s.rapido!==l.fija ||
           (s.rapido && r2(s.precioSugerido*l.cantidad)!==l.monto) || (s.pideNota && !r.nota))
          throw new Aviso('Cambió el catálogo o la tarifa. Revisa el importe antes de volver a registrar.');
      }
      if(r.ordenId) {
        const o=(await tx.get(doc(db,'ordenes',r.ordenId))).data();
        if(!o || ['Cancelada','Entregado'].includes(o.estado))
          throw new Aviso('La orden ya está cerrada. Revisa el gasto vinculado.');
      }
    }
    if(!activo(uid)) throw new Aviso('Cambió la cuenta.');
    const correlativo=await siguiente();
    const baja=p.baja?{estado:'Anulado',estadoAnterior:r.estado,anuladoPorUid:uid,anuladoPor:r.perfil,
      motivoAnulacion:p.baja.motivo,fechaAnulacion:p.baja.fecha,horaAnulacion:p.baja.hora,anuladoEn:serverTimestamp()}:{};
    tx.set(ref,{...r,...baja,idOperacion:id,correlativo,creadoEn:serverTimestamp(),guardadoLocal:true});
    return 'creado';
  });
}

let canal,temporizador;
const enCurso=new Set();
const avisar=()=>canal?.postMessage('actualizar');
function mostrar() {
  const b=document.getElementById('pendientes-locales');
  if(!b) return;
  const n=S.pendientes.length;
  b.hidden=!n;
  b.textContent=(enCurso.has(S.user?.uid)?'Sincronizando · ':S.pendientes.some(x=>x.error)?'Revisar · ':'')+
    n+(n===1?' pendiente':' pendientes')+' en este dispositivo ›';
  b.onclick=abrirLista;
  const lista=document.querySelector?.('#orden-modal[open] .lista-pendientes');
  if(lista && lista.dataset.firma!==firma()) {
    if(n) abrirLista();
    else lista.closest('dialog').close();
  }
}
async function actualizar(uid) {
  const lista=await listar(uid);
  if(activo(uid)) {
    S.pendientes=lista.sort((a,b)=>a.creado-b.creado);
    mostrar();
  }
  return lista;
}
export async function encolar(registro,id,intento=false) {
  const uid=registro.creadoPorUid;
  if(!activo(uid)) throw new Aviso('Verifica tu cuenta.');
  validarLocal(registro,uid);
  const p={id,uid,registro,creado:Date.now(),intento};
  try { await almacen(t=>t.add(p),'readwrite'); }
  catch { throw new Aviso('No se pudo guardar en el dispositivo. Conservamos el formulario.'); }
  if(activo(uid)) {
    S.pendientes=[...S.pendientes.filter(x=>x.id!==id),p];
    mostrar();
    avisar();
    if(S.conectado) programar(1000);
  }
}
function programar(ms) {
  clearTimeout(temporizador);
  temporizador=setTimeout(()=>sincronizar(),ms);
}
export async function sincronizar(forzar=false) {
  const uid=S.user?.uid;
  if(!activo(uid) || !S.cargado || !S.conectado || enCurso.has(uid)) return;
  enCurso.add(uid);
  let hechos=0,reintentar=false,revisar=false;
  try {
    await enExclusion(uid,async()=>{
      const lista=await actualizar(uid);
      for(const p of lista) {
        if(!activo(uid)||!S.conectado) break;
        if(p.error && !forzar && !p.temporal) continue;
        await registrar({...p,intento:true});
        try {
          const resultado=await confirmarPendiente(p);
          await retirar(p.id);
          hechos++;
          if(p.baja && resultado==='existente') revisar=true;
        } catch(e) {
          const temporal=sinRed(e)||!S.conectado;
          const error=temporal?'Esperando conexión.':e instanceof Aviso?e.message:
            'No se confirmó el envío. Revisa la cuenta o vuelve a intentar.';
          await registrar({...p,intento:true,error,temporal});
          if(temporal) { reintentar=true;break; }
        }
      }
    });
    await actualizar(uid);
    if(hechos || forzar) avisar();
    if(revisar && activo(uid)) toast('El registro ya estaba sincronizado. Revisa su estado en Registros.',true);
    else if(hechos && activo(uid)) toast(hechos===1?'Registro sincronizado.':hechos+' registros sincronizados.');
  } catch {
    if(activo(uid)) toast('No se pudo consultar la cola del dispositivo.',true);
  } finally {
    enCurso.delete(uid);
    if(activo(uid)) {
      mostrar();
      if(S.conectado && (reintentar||S.pendientes.some(p=>!p.error))) programar(20000);
    }
  }
}
export async function iniciarCola() {
  const uid=S.user?.uid;
  if(!activo(uid)) return;
  if(!canal && globalThis.BroadcastChannel) {
    canal=new BroadcastChannel(nombre);
    canal.onmessage=()=>{
      const actual=S.user?.uid;
      if(activo(actual)) actualizar(actual).catch(()=>{});
    };
  }
  try {
    await actualizar(uid);
    if(activo(uid) && S.pendientes.length) sincronizar();
  } catch {
    if(activo(uid)) toast('Este navegador no permite consultar registros locales.',true);
  }
}
export async function comprobarCola(fecha) {
  if(practica||!globalThis.indexedDB) return;
  const uid=S.user?.uid;
  let pendientes;
  try { pendientes=await actualizar(uid); }
  catch { throw new Aviso('No se pudo comprobar si hay registros pendientes en el dispositivo.'); }
  if(!activo(uid)||pendientes.some(p=>!fecha||p.registro.fecha===fecha))
    throw new Aviso('Sincroniza primero los registros pendientes en este dispositivo.');
}

function firma() {
  return JSON.stringify([S.conectado,S.pendientes.map(p=>[p.id,p.error,!!p.baja,p.intento])]);
}
function abrirLista() {
  const lista=S.pendientes,uid=S.user?.uid;
  const d=ventana('Pendientes de envío',`<p class="lista-pendientes">Aparecerán en Caja y Finanzas al sincronizar.</p>
    ${lista.map((p,i)=>{
      const r=p.registro;
      return `<div class="en-cola">${fila(r.concepto,q(r.monto),[dmy(r.fecha),r.hora,r.pago,r.nota].filter(Boolean).join(' · '))}
        ${p.baja?'<small>Anulación pendiente</small>':''}
        ${p.error?`<p class="provisional">${esc(p.error)}</p>`:''}
        ${!p.baja && (!p.intento || (p.error && !p.temporal))?`<button class="btn-ghost-sm anular" data-quitar-local="${i}">Anular</button>`:''}</div>`;
    }).join('')}
    ${S.conectado?'<button class="btn-primary full" id="reintentar-cola">Sincronizar ahora</button>':'<small>Con conexión, abre la app con esta cuenta para enviarlos.</small>'}`);
  d.querySelector('.lista-pendientes').dataset.firma=firma();
  const reintentar=d.querySelector('#reintentar-cola');
  if(reintentar) reintentar.onclick=()=>{d.close();sincronizar(true);};
  d.querySelectorAll('[data-quitar-local]').forEach(b=>b.onclick=()=>{
    const p=lista[b.dataset.quitarLocal];
    ventana('Anular pendiente',`<form>${fila(p.registro.concepto,q(p.registro.monto))}
      <label>Motivo<input required maxlength="200" name="motivo"></label>
      <button class="btn-primary confirmar-anulacion">Confirmar anulación</button></form>`);
    enviar(d,async datos=>{
      const motivo=datos.motivo.trim();
      if(!motivo) throw new Aviso('Escribe el motivo.');
      await enExclusion(uid,async()=>{
        const actual=(await listar(uid)).find(x=>x.id===p.id);
        if(!activo(uid)||!actual||actual.baja||actual.intento!==p.intento||actual.error!==p.error)
          throw new Aviso('El registro cambió. Revisa Registros y los envíos pendientes.');
        await registrar({...actual,baja:{motivo,fecha:hoyISO(),hora:horaActual()},error:''});
      });
      await actualizar(uid);
      avisar();
    },()=>{d.close();toast('Anulación guardada en el dispositivo.');sincronizar();});
  });
}
