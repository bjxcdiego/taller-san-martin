import { practica } from './modo.js';
import { clavePlaca, huellaFuente, compatible } from './ficha-modelo.js';
import { S } from './state.js';

const demo=new Map();
const cuenta=()=>S.usuario?.activo&&S.usuario.uid===S.user?.uid?S.user.uid:null;
const clave=()=> 'sanmartin.fichas.v1.'+cuenta();
const llave=(d,orden)=>(orden?'ot:':'reg:')+d.id;
function leer(){
  if(!cuenta())throw Error('Sesión cerrada');
  const raw=practica?demo.get(clave()):localStorage.getItem(clave());
  return raw?JSON.parse(raw):{};
}
function escribir(registros){
  const contenido=JSON.stringify(registros);
  if(practica)demo.set(clave(),contenido);
  else localStorage.setItem(clave(),contenido);
}
export function fuente(id,orden){
  const d=(orden?S.ordenes:S.registros).find(o=>o.id===id);
  return cuenta()&&compatible(d,orden,S.usuario)?d:null;
}
export function borradores(){
  const lista=[];
  for(const [k,b] of Object.entries(leer())){
    const orden=k.startsWith('ot:'), id=k.slice(orden?3:4);
    const original=fuente(id,orden);
    lista.push({id,orden,original,fecha:b.fecha,datos:b.datos,vigente:!!original&&b.base===huellaFuente(original,orden)});
  }
  return lista.sort((a,b)=>b.fecha-a.fecha);
}
export function buscar(d,orden){
  const b=leer()[llave(d,orden)];
  return b?.base===huellaFuente(d,orden)?b.datos:null;
}
export function aspecto(placa){
  const key=clavePlaca(placa);
  if(!key)return {};
  const b=borradores().find(x=>x.vigente&&x.datos.tipo&&clavePlaca(x.original.placa)===key);
  return b?{tipo:b.datos.tipo,color:b.datos.color}:{};
}
export function guardarBorrador(d,orden,datos){
  const todos=leer();
  todos[llave(d,orden)]={base:huellaFuente(d,orden),fecha:Date.now(),datos};
  escribir(todos);
}
export function quitarBorrador(id,orden){
  const todos=leer();
  delete todos[llave({id},orden)];
  escribir(todos);
}
