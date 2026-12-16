// Al recargar o salir se descarta esta sesión. No se persiste información de práctica.
import { hoyISO, uid } from './utils.js';
export const db={},configIncompleta=false;
export const doc=(base,...partes)=>partes.length?partes.join('/'):{id:uid(),ruta:base};
export const collection=(_,ruta)=>ruta;
export const serverTimestamp=()=>Date.now();
const almacen=new Map(),suscripciones=new Map();
const ruta=ref=>typeof ref==='string'?ref:ref.ruta+'/'+ref.id;
const sesion='practica-local';
const copia=valor=>structuredClone(valor);
function leer(ref) {
  const clave=ruta(ref);
  if(!clave.includes('/')) {
    const docs=[...almacen.keys()].filter(k=>k.startsWith(clave+'/')).map(leer);
    return {empty:!docs.length,docs};
  }
  const datos=almacen.get(clave);
  return {exists:()=>datos!==undefined,id:clave.split('/').pop(),data:()=>copia(datos)};
}
export const getDoc=async ref=>leer(ref);
export const getDocs=getDoc;
export function onSnapshot(ref,fn) {
  suscripciones.set(ruta(ref),fn);
  fn(leer(ref));
  return ()=>suscripciones.delete(ruta(ref));
}
let anterior=Promise.resolve();
export function runTransaction(_,accion) {
  const tarea=anterior.then(async()=>{
    const cambios=new Map();
    function set(ref,datos,opciones) {
      const k=ruta(ref);
      cambios.set(k,copia(opciones?.merge?{...(cambios.get(k)||almacen.get(k)),...datos}:datos));
    }
    const resultado=await accion({get:getDoc,set,update:(r,d)=>set(r,d,{merge:true})});
    const rutas=new Set();
    for(const [k,d] of cambios) {
      almacen.set(k,d);
      rutas.add(k);
      rutas.add(k.split('/')[0]);
    }
    for(const k of rutas) suscripciones.get(k)?.(leer(k));
    return resultado;
  });
  anterior=tarea.catch(()=>{});
  return tarea;
}
export const updateDoc=(ref,datos)=>runTransaction(db,tx=>tx.update(ref,datos));
export async function onAuthChange(callback) {
  const {CATALOGO_INICIAL,CONFIG_DEFECTO}=await import('./state.js');
  const fecha=hoyISO();
  almacen.set('usuarios/'+sesion,{activo:true,nombre:'Práctica',rol:'dueno'});
  almacen.set('config/general',{...CONFIG_DEFECTO,comisionPct:.03});
  almacen.set('config/contadores',{seqReg:3,seqOt:0});
  for(const {id,...item} of CATALOGO_INICIAL) almacen.set('catalogo/'+id,copia(item));
  almacen.set('gastos_fijos/ejemplo',{activo:true,concepto:'Luz de ejemplo',categoria:'Servicios',montoMensual:125,desde:fecha.slice(0,7)+'-01'});
  [['Revisión de frenos',400,'Efectivo'],['Cambio de aceite',180,'Pendiente'],['Materiales',65,'Efectivo']].forEach(([concepto,monto,pago],i)=>{
    const estado=i===2?'—':i===1?'Por cobrar':'Pagado';
    almacen.set('registros/ejemplo'+i,{fecha,hora:'08:0'+i,concepto,monto,pago,estado,tipo:i===2?'Gasto':'Trabajo',
      fechaPago:i===0?fecha:'',comision:0,correlativo:i+1,creadoPorUid:sesion,perfil:'Práctica',nota:'Ejemplo'});
  });
  await callback({uid:sesion});
}
export function logout(){location.replace('./');}
export function login(){throw Error('La práctica no usa cuentas.');}
