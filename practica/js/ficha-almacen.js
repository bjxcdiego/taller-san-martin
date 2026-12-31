import { practica } from './modo.js';
import { db, collection, doc, onSnapshot, writeBatch, runTransaction, serverTimestamp } from './firebase.js';
import { clavePlaca, huellaFuente, compatible } from './ficha-modelo.js';
import { S } from './state.js';

const cuenta=()=>S.usuario?.activo&&S.usuario.uid===S.user?.uid?S.user.uid:null;
const origen=orden=>orden?'ordenes':'registros';
const llave=(id,orden)=>origen(orden)+'_'+id;
const lista=new Map();
let titular,detener,listo=false;
export function iniciarBorradores(){
  detener?.();lista.clear();titular=cuenta();listo=practica;
  const uid=titular;
  if(!uid||practica)return;
  detener=onSnapshot(collection(db,'usuarios',uid,'borradoresFicha'),snap=>{
    if(uid!==cuenta()||titular!==uid)return;
    lista.clear();
    for(const doc of snap.docs){
      const b=doc.data();
      try{
        const f=JSON.parse(b.datos);
        if(!Array.isArray(f.trabajos)||!Array.isArray(f.repuestos)||!Array.isArray(f.recomendaciones))continue;
        lista.set(doc.id,{...b,datos:f,fecha:b.actualizado?.toMillis()??Date.now(),pendiente:doc.metadata.hasPendingWrites});
      }catch{ /* Un borrador ilegible no debe bloquear los demás. */ }
    }
    listo=true;
  },()=>{if(titular===uid){lista.clear();listo=false}});
}
function comprobar(){
  if(!cuenta()||cuenta()!==titular||!listo)throw Error('Borradores no disponibles');
}
export function fuente(id,orden){
  const d=(orden?S.ordenes:S.registros).find(o=>o.id===id);
  return cuenta()&&compatible(d,orden,S.usuario)?d:null;
}
export function borradores(){
  comprobar();
  return [...lista.values()].map(b=>{
    const orden=b.origen==='ordenes',id=b.fuente,original=fuente(id,orden);
    return {id,orden,original,fecha:b.fecha,datos:b.datos,version:b.version,pendiente:b.pendiente,
      vigente:!!original&&b.base===huellaFuente(original,orden)};
  }).sort((a,b)=>b.fecha-a.fecha);
}
export function buscar(d,orden){
  comprobar();
  const b=lista.get(llave(d.id,orden));
  return {version:b?.version||0,datos:b?.base===huellaFuente(d,orden)?b.datos:null};
}
export function aspecto(placa){
  const key=clavePlaca(placa);
  if(!key)return {};
  const b=borradores().find(x=>x.vigente&&x.datos.tipo&&clavePlaca(x.original.placa)===key);
  return b?{tipo:b.datos.tipo,color:b.datos.color}:{};
}
export async function guardarBorrador(d,orden,datos,previa){
  comprobar();
  const id=llave(d.id,orden);
  if((lista.get(id)?.version||0)!==previa)throw Error('Cambió el borrador');
  const b={origen:origen(orden),fuente:d.id,base:huellaFuente(d,orden),version:previa+1};
  if(practica){lista.set(id,{...b,fecha:Date.now(),datos});return true}
  const batch=writeBatch(db);
  batch.set(doc(db,'usuarios',titular,'borradoresFicha',id),{...b,datos:JSON.stringify(datos),actualizado:serverTimestamp()});
  const escritura=batch.commit().then(()=>true);
  // La cola persistente de Firestore conserva la escritura si se pierde la conexión.
  return Promise.race([escritura,new Promise(resolve=>setTimeout(()=>resolve(false),4000))]);
}
export async function quitarBorrador({id,orden,version}){
  comprobar();
  const k=llave(id,orden);
  if(practica){lista.delete(k);return}
  const ref=doc(db,'usuarios',titular,'borradoresFicha',k);
  await runTransaction(db,async tx=>{
    const b=await tx.get(ref);
    if(b.data()?.version!==version)throw Error('Cambió el borrador');
    tx.delete(ref);
  });
}
