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
export async function enlaces(){
  const uid=S.user?.uid;
  if(!uid||uid!==S.usuario?.uid||!S.usuario.activo)throw Error('Sesión cerrada');
  if(practica)return [...demo].map(([id,v])=>({...v.control,id})).reverse();
  let consulta=collection(db,coleccion);
  if(!['dueno','admin'].includes(S.usuario.rol))consulta=fb.query(consulta,fb.where('creadoPorUid','==',uid));
  const snap=await fb.getDocsFromServer(consulta);
  if(S.user?.uid!==uid)throw Error('Sesión cerrada');
  return snap.docs.map(d=>({...d.data(),id:d.id})).sort((a,b)=>vencimiento(b)-vencimiento(a));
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
