// Conexión del taller. Se importa únicamente en la versión conectada.
import * as sdk from 'https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js';
import {db} from '../js/firebase.js';
import {archivoRemoto,claveNueva} from './archivo.mjs';
import {S} from '../js/state.js';
import {toast} from '../js/utils.js';
import {sugerirTipo} from '../js/ficha-modelo.js';
import {confirmada,restaurar,restaurarFoto,datosFoto,fotoDePractica,limpiarSesion} from '../js/inspeccion.js';
import {visibles} from '../js/inspeccion-modelo.js';
import {registrar,estadoEnlace,paraCliente,plazo} from '../js/seguimiento-modelo.js';
import {comprobante,huella} from '../js/comprobante.js';
import {guardarVersion} from '../js/archivo-modelo.js';

const registros=new Map(),ocupados=new Set();
let sesion,api,detener,fichas,listo=false;
const esperando=new Set();
function notificar(ok){
  for(const resolver of esperando)resolver(ok);
  esperando.clear();
}
export function disponible(){
  if(listo&&activo())return Promise.resolve(true);
  return new Promise(resolve=>{
    const terminar=ok=>{clearTimeout(timer);esperando.delete(terminar);resolve(ok)};
    const timer=setTimeout(()=>terminar(false),6000);
    esperando.add(terminar);
  });
}
export async function verificarPDF(id,firma){
  valido();
  const actual=api;
  const registro=await actual.verificar(id,firma);
  if(actual!==api||!activo())throw Error('La sesión cambió.');
  return registro;
}
const orden=id=>S.ordenes.find(o=>o.id===id);
const activo=()=>sesion&&S.user?.uid===sesion&&S.usuario?.activo&&S.usuario.uid===sesion;
function cargar(d){
  const {c,fotos}=JSON.parse(d.datos);
  if(c){
    c.clave=d.clave;c.huellas=new Map(c.huellas);
    fichas.set(d.id,c);
  }
  if(d.ingreso)restaurar(d.id,{ingreso:JSON.parse(d.ingreso),anexos:d.anexos.map(a=>JSON.parse(a))},fotos);
  registros.set(d.id,{...d,fotos});
}
export function limpiar(){
  detener?.();detener=null;sesion=null;api=null;listo=false;
  ocupados.clear();registros.clear();fichas?.clear();limpiarSesion();
}
export function conectar(mapa){
  if(activo()&&detener)return;
  limpiar();
  if(!S.usuario?.activo||!S.user?.uid)return;
  sesion=S.user.uid;fichas=mapa;
  const actual=api=archivoRemoto(sdk,db,sesion);
  detener=actual.observar(S.usuario.rol==='operador',docs=>{
    if(actual!==api||!activo())return;
    for(const d of docs)if((registros.get(d.id)?.version||0)<d.version)cargar(d);
    listo=true;notificar(true);reconciliar();
  },()=>{if(actual===api){limpiar();toast('Archivo sin conexión. Vuelve a abrir el taller.')}});
}
export async function fotosDe(id){
  const d=registros.get(id),o=orden(id),actual=api;
  if(!d||!activo()||!o)return;
  for(const [k,v] of Object.entries(d.fotos)){
    if(Date.now()>=v.hasta||fotoDePractica(k))continue;
    const bytes=await actual.leerFoto(d.clave,k);
    if(!activo()||actual!==api)return;
    restaurarFoto(k,bytes,v.hasta);
  }
}
function valido(){
  if(!listo||!activo()||!navigator.onLine)throw Error('Revisa la conexión antes de guardar la ficha.');
}
export async function guardar(id,c,f,opciones={}){
  valido();
  const actual=api,o=orden(id),d=registros.get(id),previa=d?.version||0;
  if(!o||ocupados.has(id)||c&&fichas.has(id)&&c!==fichas.get(id))throw Error('La ficha cambió. Vuelve a abrirla.');
  ocupados.add(id);
  try{
    const clave=d?.clave||claveNueva(),fotos={...d?.fotos},nuevas=[];
    const copia=c?structuredClone(c):null;
    if(opciones.borrador&&(!d||d.revision!==o.revision||!d.compartida))
      throw Error('La orden cambió. Vuelve a abrir la ficha.');
    const publicar=!opciones.borrador&&copia&&estadoEnlace(copia,o,Date.now())==='Activo';
    const baja=!!(d?.compartida&&copia?.baja&&!JSON.parse(d.datos).c.baja);
    if(f){
      for(const m of visibles(f)){
        if(!m.foto||fotos[m.foto])continue;
        const info=datosFoto(m.foto);
        if(!info?.blob)throw Error('Vuelve a adjuntar la fotografía.');
        const foto=m.foto;
        nuevas.push({foto,captura:info.captura,bytes:new Uint8Array(await info.blob.arrayBuffer())});
        fotos[m.foto]={hasta:info.hasta};
      }
    }
    let publicacion;
    if(publicar){
      if(copia.publicado&&!comprobante(copia,o))delete copia.publicado;
      registrar(copia,o,Date.now());
      await fotosDe(id);
      const tipo=sugerirTipo(o.vehiculo)||'sedan';
      const fecha=Date.now(),folio=o.codigo+'-'+crypto.randomUUID().slice(0,8).toUpperCase();
      const datos=paraCliente(copia,o,f,fecha,tipo,k=>fotos[k]?.hasta>fecha?k:undefined);
      const impreso=paraCliente(copia,o,f,fecha,tipo,k=>fotos[k]?.hasta>=copia.creado+plazo?fotoDePractica(k):undefined);
      guardarVersion(copia,datos.comprobante,fecha);
      const {crearPDF}=await import('../practica/pdf.mjs?v=2.1.1');
      const bytes=await crearPDF(impreso,{logo:document.querySelector('img.marca-color'),folioPDF:folio,emision:fecha,real:true});
      const firma=await huella(bytes);
      copia.huellas.set(firma,{folio,fecha,version:datos.comprobante?copia.versiones.length:0});
      datos.pdf={firma,folio,version:previa+1};
      datos.firmas=[...copia.huellas].map(([sha,x])=>[sha,x.folio,x.fecha]);
      copia.pdf=datos.pdf;
      publicacion={datos,bytes,folio,fecha,firma};
    }
    const privada={c:copia?{...copia,clave:undefined,huellas:[...copia.huellas]}:null,
      fotos,publicaciones:(d?JSON.parse(d.datos).publicaciones:0)+(publicacion?1:0)};
    valido();
    if(actual!==api||registros.get(id)!==d||orden(id).revision!==o.revision)throw Error('Cambió la orden. Vuelve a abrirla.');
    const version=await actual.persistir({orden:o,previa,clave,privada,ingreso:f?.ingreso,anexos:f?.anexos||[],nuevas,publicacion,baja});
    if(actual!==api||!activo())return;
    if((registros.get(id)?.version||0)<=version)cargar({id,clave,version,revision:o.revision,
      compartida:!!(publicacion||d?.compartida),datos:JSON.stringify(privada),
      ingreso:f?.ingreso?JSON.stringify(f.ingreso):'',anexos:(f?.anexos||[]).map(a=>JSON.stringify(a))});
  }finally{
    ocupados.delete(id);
    // Si se añadió otro cargo mientras se generaba el PDF, sincronizar la revisión más reciente.
    if(actual===api&&o&&orden(id)?.revision>o.revision)setTimeout(reconciliar,0);
  }
}
export async function guardarFicha(id,c,opciones){
  const o=orden(id);
  try{await guardar(id,c,confirmada(o),opciones);return true}
  catch(e){
    const d=registros.get(id);
    if(d&&activo()&&!ocupados.has(id))cargar(d);
    toast(e.code?'No se pudo publicar. Revisa la conexión y vuelve a abrir la ficha.':e.message);
    return false;
  }
}
export function reconciliar(){
  if(!listo||!activo()||!navigator.onLine)return;
  for(const [id,d] of registros){
    const o=orden(id),c=fichas.get(id);
    if(!o||!c||c.baja||ocupados.has(id)||d.revision>=o.revision||Date.now()>=c.creado+plazo)continue;
    if(o.estado==='Cancelada')c.baja=true;
    guardarFicha(id,c);
  }
}
export async function descargar(c){
  valido();
  const bytes=await api.descargarPDF(c.clave,c.pdf.version);
  if(!activo()||await huella(bytes)!==c.pdf.firma)throw Error('Verificación fallida');
  return {bytes,nombre:'San-Martin-'+c.pdf.folio+'.pdf'};
}
