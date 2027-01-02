import {identificador} from './sobre.mjs';
const dec=new TextDecoder(),enc=new TextEncoder();
const plazo=45*86400000;
const key=(clave,uso)=>crypto.subtle.importKey('raw',Uint8Array.from(atob(clave.replaceAll('-','+').replaceAll('_','/')),x=>x.charCodeAt(0)),'AES-GCM',false,[uso]);
const contexto=id=>enc.encode('tsm/21/'+id);
export function lector(sdk,db){
  const {doc,runTransaction,onSnapshot}=sdk;
  const ref=(...ruta)=>doc(db,...ruta);
  const vista=id=>ref('vistas21',id);
  const pdf=id=>ref('comprobantes21',id);
  const directo=ref=>runTransaction(db,tx=>tx.get(ref));
  async function abrir(clave,id,d){
    return crypto.subtle.decrypt({name:'AES-GCM',iv:d.iv.toUint8Array(),additionalData:contexto(id)},
      await key(clave,'decrypt'),d.bytes.toUint8Array());
  }
  async function escuchar(clave,recibir,error){
    const id=await identificador(clave);
    const inicial=await directo(vista(id));
    if(!inicial.exists()||inicial.data().creado.toMillis()+plazo<=Date.now()){recibir(null);return ()=>{}}
    let turno=0,timer,fin=false;
    function invalidar(){
      if(fin)return;
      fin=true;turno++;clearTimeout(timer);detener();recibir(null);
    }
    function programar(vence){
      clearTimeout(timer);
      const falta=vence-Date.now();
      if(falta<=0)return invalidar();
      timer=setTimeout(()=>programar(vence),Math.min(2000000000,falta));
    }
    const detener=onSnapshot(vista(id),{includeMetadataChanges:true},async snap=>{
      if(fin||snap.metadata.fromCache||snap.metadata.hasPendingWrites)return;
      if(!snap.exists())return invalidar();
      const n=++turno,d=snap.data(),vence=d.creado.toMillis()+plazo;
      programar(vence);
      if(fin)return;
      try{
        const datos=JSON.parse(dec.decode(await abrir(clave,id,d)));
        if(n===turno)recibir({...datos,vence,version:d.version});
      }catch(e){if(n===turno){invalidar();error(e)}}
    },e=>{invalidar();error(e)});
    return ()=>{fin=true;turno++;clearTimeout(timer);detener()};
  }
  async function leerFoto(clave,id){
    const d=(await directo(ref('evidencias21',id))).data();
    if(d.enlace!==await identificador(clave)||d.hasta.toMillis()<=Date.now())throw Error('Foto no disponible');
    return new Uint8Array(await abrir(clave,d.enlace+'/'+id,d));
  }
  async function binario(clave,referencia,datos){
    const d=(await directo(referencia)).data();
    if(!d||d.hasta?.toMillis()<=Date.now())throw Error('Archivo no disponible');
    return new Uint8Array(await abrir(clave,datos,d));
  }
  async function descargarPDF(clave,version){
    const id=await identificador(clave);
    return binario(clave,pdf(id),id+'/pdf/'+version);
  }
  return {escuchar,leerFoto,descargarPDF};
}
