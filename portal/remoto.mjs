import {initializeApp} from 'https://www.gstatic.com/firebasejs/10.14.1/firebase-app.js';
import * as sdk from 'https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js';
import {lector} from '../lectura.mjs';
import {huella} from './comprobante.mjs';
const app=initializeApp({projectId:'taller-san-martin'},'ficha-cliente');
const api=lector(sdk,sdk.initializeFirestore(app,{localCache:sdk.memoryLocalCache()}));
export function conectarPortal(mostrar,ocultar){
  const clave=location.hash.slice(1),urls=new Map();
  let vigente=true,detener,turno=0,actual;
  function limpiar(){
    for(const url of urls.values())URL.revokeObjectURL(url);
    urls.clear();actual=null;turno++;
  }
  function error(e){
    if(!vigente)return;
    limpiar();
    ocultar(e?.message==='Enlace incompleto'?'Enlace incompleto. Solicita el enlace original al taller.':!e||e.code==='permission-denied'?'Ficha no disponible. El enlace venció o fue desactivado.':'No se pudo consultar la ficha. Verifica tu conexión y vuelve a intentarlo.');
  }
  async function actualizar(d){
    if(!vigente)return;
    if(!d)return error();
    const n=++turno;
    const conservar=new Set();
    for(const m of d.inspeccion?.marcas||[]){
      if(!m.foto)continue;
      const id=m.foto;
      try{
        if(!urls.has(id)){
          const bytes=await api.leerFoto(clave,id);
          if(n!==turno||!vigente)return;
          urls.set(id,URL.createObjectURL(new Blob([bytes],{type:'image/webp'})));
        }
        conservar.add(id);m.foto=urls.get(id);
      }catch{delete m.foto}
    }
    if(n!==turno||!vigente)return;
    for(const [id,url] of urls)if(!conservar.has(id)){URL.revokeObjectURL(url);urls.delete(id)}
    actual=d;mostrar(d);
  }
  api.escuchar(clave,actualizar,error).then(fn=>{if(vigente)detener=fn;else fn()}).catch(error);
  return {
    cerrar(){vigente=false;detener?.();limpiar()},
    async pedir(tipo,firma){
      const d=actual;
      if(!vigente||!d||Date.now()>=d.vence)throw Error('Enlace inactivo');
      if(tipo==='verificar'){
        const encontrado=d.firmas.find(([h])=>h===firma);
        return {registro:encontrado?{folio:encontrado[1],fecha:encontrado[2]}:null};
      }
      const bytes=await api.descargarPDF(clave,d.pdf.version);
      if(!vigente||d!==actual||await huella(bytes)!==d.pdf.firma)throw Error('La ficha cambió');
      return {bytes,nombre:'San-Martin-'+d.pdf.folio+'.pdf'};
    }
  };
}
