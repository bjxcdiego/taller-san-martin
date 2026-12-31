import * as fb from './firebase.js';
import { S } from './state.js';
import { practica } from './modo.js';
import { compatible, huellaFuente, datosPublicos } from './ficha-modelo.js';
import { sellar, abrir, duracion } from '../portal/sobre.mjs';

const {db,doc,collection,runTransaction,serverTimestamp}=fb;
const coleccion='fichasControl',publicas='fichasPublicas';
const demo=new Map();
const urlPortal='https://bjxcdiego.github.io/taller-san-martin/portal/';
const comoFecha=v=>v?.toMillis?.()??v;
export const vencimiento=c=>comoFecha(c.creado)+duracion;
export const enlace=c=>urlPortal+'#'+c.clave;
export const fin=c=>new Date(vencimiento(c)).toLocaleDateString('es-GT',{timeZone:'America/Guatemala',dateStyle:'medium'});
const referencia=(tipo,id)=>doc(db,tipo,id);

export async function publicar(d,orden,f,base){
  const usuario=S.usuario,uid=S.user?.uid;
  if(!uid||usuario?.uid!==uid||!compatible(d,orden,usuario))throw Error('Sin acceso');
  const {id,clave,sobre}=await sellar(datosPublicos(f,d));
  const origen=orden?'ordenes':'registros';
  const control={creadoPorUid:uid,origen,fuente:d.id,clave,creado:serverTimestamp(),baja:null,por:''};
  if(practica){
    demo.set(id,{control,sobre});
    return {...control,id};
  }
  // Solo se entrega un enlace después de confirmar ambas escrituras en el servidor.
  await runTransaction(db,async tx=>{
    const actual={...(await tx.get(referencia(origen,d.id))).data(),id:d.id};
    if(uid!==S.user?.uid||!compatible(actual,orden,S.usuario)||huellaFuente(actual,orden)!==base)throw Error('Fuente modificada');
    tx.set(referencia(coleccion,id),control);
    tx.set(referencia(publicas,id),{...sobre,creado:serverTimestamp()});
  });
  return {...control,id,creado:Date.now()};
}
export const tamPagina=12;
export async function enlaces(cursor=null){
  const usuario=S.usuario,uid=S.user?.uid;
  if(!uid||uid!==usuario?.uid||!usuario.activo)throw Error('Sesión cerrada');
  if(practica){
    const ids=[...demo.keys()].reverse();
    const inicio=cursor?ids.indexOf(cursor)+1:0;
    const items=ids.slice(inicio,inicio+tamPagina).map(id=>({...demo.get(id).control,id}));
    return {items,siguiente:inicio+items.length<ids.length?items.at(-1).id:null};
  }
  const filtros=[];
  if(!['dueno','admin'].includes(usuario.rol))filtros.push(fb.where('creadoPorUid','==',uid));
  filtros.push(fb.orderBy('creado','desc'));
  // El documento completo conserva el desempate por ID si dos fechas coinciden.
  if(cursor)filtros.push(fb.startAfter(cursor));
  const consulta=fb.query(collection(db,coleccion),...filtros,fb.limit(tamPagina+1));
  const snap=await fb.getDocsFromServer(consulta);
  if(S.user?.uid!==uid||S.usuario!==usuario||!usuario.activo)throw Error('Sesión cerrada');
  const docs=snap.docs.slice(0,tamPagina);
  return {items:docs.map(d=>({...d.data(),id:d.id})),siguiente:snap.size>tamPagina?docs.at(-1):null};
}
export async function revocar(c){
  if(practica){
    const b=demo.get(c.id);
    if(b){b.control={...b.control,baja:Date.now(),clave:''};delete b.sobre}
    return;
  }
  const ref=referencia(coleccion,c.id);
  await runTransaction(db,async tx=>{
    const b=await tx.get(ref);
    if(b.data()?.baja)return;
    tx.update(ref,{baja:serverTimestamp(),por:S.user.uid,clave:''});
    tx.delete(referencia(publicas,c.id));
  });
}
export async function verEjemplo(c){
  const v=practica&&demo.get(c.id);
  if(!v?.sobre||v.control.baja||vencimiento(c)<=Date.now())throw Error('Enlace inactivo');
  return abrir(c.clave,v.sobre);
}
