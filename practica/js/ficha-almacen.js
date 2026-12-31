import { practica } from './modo.js';
import { db, collection, doc, onSnapshot, writeBatch, runTransaction, serverTimestamp } from './firebase.js';
import { clavePlaca, huellaFuente, compatible } from './ficha-modelo.js';
import { S } from './state.js';

const cuenta=()=>S.usuario?.activo&&S.usuario.uid===S.user?.uid?S.user.uid:null;
const origen=orden=>orden?'ordenes':'registros';
const llave=(id,orden)=>origen(orden)+'_'+id;
const lista=new Map();
let titular,detener,listo=false,espera,resolver,ordenados;
export function iniciarBorradores(){
  detener?.();detener=null;resolver?.();espera=resolver=null;
  lista.clear();ordenados=null;titular=cuenta();listo=practica;
}
// La caja y los registros pueden usarse sin leer borradores. El primer acceso
// a las fichas activa un único oyente, que se retira al cambiar de cuenta.
export function prepararBorradores(){
  if(listo||!titular||titular!==cuenta())return;
  if(espera)return espera;
  const uid=titular;
  const pendiente=espera=new Promise(ok=>{resolver=ok});
  const terminar=()=>{resolver?.();resolver=null};
  const error=()=>{
    if(espera!==pendiente)return;
    lista.clear();ordenados=null;listo=false;espera=null;terminar();
  };
  try{
    detener=onSnapshot(collection(db,'usuarios',uid,'borradoresFicha'),snap=>{
      if(espera!==pendiente||uid!==cuenta())return;
      for(const {type,doc} of snap.docChanges()){
        lista.delete(doc.id);
        if(type==='removed')continue;
        const b=doc.data();
        try{
          const f=JSON.parse(b.datos);
          if(!Array.isArray(f.trabajos)||!Array.isArray(f.repuestos)||!Array.isArray(f.recomendaciones))continue;
          lista.set(doc.id,{...b,datos:f,fecha:b.actualizado?.toMillis()??Date.now(),pendiente:doc.metadata.hasPendingWrites});
        }catch{ /* Un borrador ilegible no debe bloquear los demás. */ }
      }
      ordenados=null;listo=true;terminar();
    },error);
  }catch{error()}
  return pendiente;
}
function comprobar(){
  if(!cuenta()||cuenta()!==titular||!listo)throw Error('Borradores no disponibles');
}
const indices=new WeakMap();
export function fuente(id,orden){
  const datos=orden?S.ordenes:S.registros;
  if(!indices.has(datos))indices.set(datos,new Map(datos.map(d=>[d.id,d])));
  const d=indices.get(datos).get(id);
  return cuenta()&&compatible(d,orden,S.usuario)?d:null;
}
function recientes(){
  comprobar();
  return ordenados??=[...lista.values()].sort((a,b)=>b.fecha-a.fecha);
}
export function borradores(inicio,limite){
  const todos=recientes();
  const items=todos.slice(inicio,inicio+limite).map(b=>{
    const orden=b.origen==='ordenes',id=b.fuente,original=fuente(id,orden);
    return {id,orden,original,fecha:b.fecha,datos:b.datos,version:b.version,pendiente:b.pendiente,
      vigente:!!original&&b.base===huellaFuente(original,orden)};
  });
  return {items,total:todos.length};
}
export function buscar(d,orden){
  comprobar();
  const b=lista.get(llave(d.id,orden));
  return {version:b?.version||0,datos:b?.base===huellaFuente(d,orden)?b.datos:null};
}
export function aspecto(placa){
  const key=clavePlaca(placa);
  if(!key)return {};
  for(const b of recientes()){
    if(!b.datos.tipo)continue;
    const orden=b.origen==='ordenes',d=fuente(b.fuente,orden);
    if(d&&clavePlaca(d.placa)===key&&b.base===huellaFuente(d,orden))
      return {tipo:b.datos.tipo,color:b.datos.color};
  }
  return {};
}
export async function guardarBorrador(d,orden,datos,previa){
  comprobar();
  const id=llave(d.id,orden);
  if((lista.get(id)?.version||0)!==previa)throw Error('Cambió el borrador');
  const b={origen:origen(orden),fuente:d.id,base:huellaFuente(d,orden),version:previa+1};
  if(practica){ordenados=null;lista.set(id,{...b,fecha:Date.now(),datos});return true}
  const batch=writeBatch(db);
  batch.set(doc(db,'usuarios',titular,'borradoresFicha',id),{...b,datos:JSON.stringify(datos),actualizado:serverTimestamp()});
  const escritura=batch.commit().then(()=>true);
  // La cola persistente de Firestore conserva la escritura si se pierde la conexión.
  return Promise.race([escritura,new Promise(resolve=>setTimeout(()=>resolve(false),4000))]);
}
export async function quitarBorrador({id,orden,version}){
  comprobar();
  const k=llave(id,orden);
  if(practica){ordenados=null;lista.delete(k);return}
  const ref=doc(db,'usuarios',titular,'borradoresFicha',k);
  await runTransaction(db,async tx=>{
    const b=await tx.get(ref);
    if(b.data()?.version!==version)throw Error('Cambió el borrador');
    tx.delete(ref);
  });
}
