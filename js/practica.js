// Al recargar o salir se descarta esta sesión. No se persiste información de práctica.
import { moverDia } from './jornadas.js';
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
    if(typeof document!=='undefined'&&document.dispatchEvent){
      for(const k of cambios.keys())if(k.startsWith('ordenes/'))
        document.dispatchEvent(new CustomEvent('orden-guardada',{detail:k.slice(8)}));
    }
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
  for(const {id,...item} of CATALOGO_INICIAL) almacen.set('catalogo/'+id,copia(item));
  almacen.set('gastos_fijos/ejemplo',{activo:true,concepto:'Luz de ejemplo',categoria:'Servicios',montoMensual:125,desde:fecha.slice(0,7)+'-01'});
  [['Revisión de frenos',400,'Efectivo'],['Cambio de aceite',180,'Pendiente'],['Materiales',65,'Efectivo']].forEach(([concepto,monto,pago],i)=>{
    const estado=i===2?'—':i===1?'Por cobrar':'Pagado';
    almacen.set('registros/ejemplo'+i,{fecha,hora:'08:0'+i,concepto,monto,pago,estado,tipo:i===2?'Gasto':'Trabajo',
      fechaPago:i===0?fecha:'',comision:0,correlativo:i+1,creadoPorUid:sesion,perfil:'Práctica',nota:'Ejemplo'});
  });
  // Solo práctica: cuatro fechas anteriores para recorrer el historial sin tocar la caja real.
  const ejemplos=[['auto',550],['diferencia',600],['cuadrada',250],['falta',275]];
  ejemplos.forEach(([estado,ingresos],i)=>{
    const d=moverDia(fecha,-1-i),esperado=100+ingresos;
    almacen.set('registros/dia'+i,{fecha:d,hora:'10:20',tipo:'Trabajo',monto:ingresos,
      pago:'Efectivo',fechaPago:d,estado:'Pagado',concepto:'Reparación de escape',
      creadoPorUid:sesion,perfil:'Práctica',correlativo:4+i,nota:'Ejemplo de historial',cantidad:1});
    if(estado==='falta') return;
    const auto=estado==='auto',diferencia=estado==='diferencia'?-25:0;
    almacen.set('cierres/'+d,{fecha:d,hora:auto?'23:00':'18:00',perfil:auto?'Automático':'Práctica',
      creadoPorUid:auto?'sistema-cierre':sesion,fondo:100,ingresos,gastos:0,retiros:0,traslados:0,
      esperado,contado:auto?null:esperado+diferencia,diferencia:auto?null:diferencia,
      ...(auto?{automatico:true}:{}),revision:1,anulado:false,historial:[]});
  });
  const autor={perfil:'Práctica',uid:sesion,fecha,hora:'09:00'};
  almacen.set('ordenes/ejemploFicha',{codigo:'OT-001',cliente:'Cliente de ejemplo',telefono:'00000000',
    placa:'P-123ABC',vehiculo:'Toyota Hilux 2020',motivo:'Ruido en el escape',
    estado:'Listo',ingreso:fecha,fechaTrabajo:fecha,creadoPorUid:sesion,responsable:autor.perfil,
    total:350,pagado:0,saldo:350,revision:4,
    items:['Cambio de silenciador','Revisión de uniones'].map((concepto,i)=>({
      id:'demo'+i,concepto,cantidad:1,monto:i?50:300,nota:'Ejemplo interno',creadoPorUid:sesion,perfil:autor.perfil,fecha})),
    bitacora:[{...autor,texto:'Orden de práctica para preparar una ficha'}]});
  almacen.set('ordenes/recepcion',{codigo:'OT-002',cliente:'Ana Pérez',telefono:'00000000',
    placa:'P-482ABC',vehiculo:'Toyota Hilux 2018',motivo:'Revisar frenos delanteros',
    estado:'Recibido',ingreso:fecha,creadoPorUid:sesion,responsable:autor.perfil,
    total:0,pagado:0,saldo:0,revision:1,items:[],
    bitacora:[{...autor,texto:'Ingreso · Revisar frenos delanteros'}]});
  const ejemplo=almacen.get('registros/ejemplo0');
  Object.assign(ejemplo,{modelo:'Honda CR-V 2018',placa:'P-456DEF'});
  almacen.set('config/contadores',{seqReg:3+ejemplos.length,seqOt:2});
  const historial=new URLSearchParams(location.search).get('historial')==='1';
  if(historial)simularHistorial(fecha);
  await callback({uid:sesion});
  if(historial)await simularFichas();
}
export function logout(){location.replace('./');}
export function login(){throw Error('La práctica no usa cuentas.');}

// Escenario opcional de volumen. Se crea solo en memoria, sin servicios externos.
function simularHistorial(hoy){
  const modelos=['Toyota Corolla','Honda CR-V','Toyota Hilux','Kia Picanto','Honda XR150'];
  const trabajos=['Servicio de frenos','Revisión de escape','Cambio de aceite','Rotación de llantas'];
  for(let i=0;i<4993;i++){
    const fecha=moverDia(hoy,-5-Math.floor(i/12)),hora=String(7+i%12).padStart(2,'0')+':15';
    const concepto=trabajos[i%4],monto=50+25*(i%6),modelo=modelos[i%5],placa='P-'+(100+i%900)+'TSM';
    const r={fecha,fechaPago:fecha,hora,tipo:'Trabajo',estado:'Pagado',monto,concepto,modelo,placa,
      cantidad:1,pago:'Efectivo',creadoPorUid:sesion,perfil:'Práctica',correlativo:5000-i};
    if(i>=30&&i<78){
      const codigo='OT-'+String(79-i).padStart(3,'0');
      almacen.set('ordenes/'+codigo,{codigo,cliente:'Ejemplo '+codigo,telefono:'00000000',placa,
        vehiculo:modelo,motivo:concepto,estado:'Entregado',ingreso:fecha,fechaTrabajo:fecha,entrega:fecha,
        creadoPorUid:sesion,responsable:r.perfil,total:monto,pagado:monto,saldo:0,revision:1,
        items:[{id:'pieza',concepto,cantidad:1,monto,perfil:r.perfil,fecha,creadoPorUid:sesion}],bitacora:[]});
      r.ordenId=codigo;
    }
    almacen.set('registros/historial'+i,r);
  }
  almacen.set('config/contadores',{seqReg:5000,seqOt:49});
}
async function simularFichas(){
  const {S}=await import('./state.js');
  const {iniciarFicha,huellaFuente}=await import('./ficha-modelo.js');
  const {guardarBorrador}=await import('./ficha-almacen.js');
  const {publicar}=await import('./ficha-enlaces.js');
  const ejemplos=S.registros.filter(r=>/^historial(\d|[12]\d)$/.test(r.id)).reverse();
  for(const r of ejemplos){
    const f=iniciarFicha(r,false);
    await guardarBorrador(r,false,f,0);
    await publicar(r,false,f,huellaFuente(r,false));
  }
}
