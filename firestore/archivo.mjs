// Adaptador modular para Firestore. Nunca se inicializa desde la práctica pública.
// Recibe explícitamente la base y el SDK para poder usar proyectos demo independientes.
import {identificador} from '../portal/sobre.mjs';
import {fechaLimite} from '../js/inspeccion-modelo.js';
import {plazo,paraCliente} from '../js/seguimiento-modelo.js';
const enc=new TextEncoder(),dec=new TextDecoder();
const claveNueva=()=>btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(32))))
  .replaceAll('+','-').replaceAll('/','_').replace(/=+$/,'');
const key=(clave,uso)=>crypto.subtle.importKey('raw',Uint8Array.from(atob(clave.replaceAll('-','+').replaceAll('_','/')),x=>x.charCodeAt(0)),'AES-GCM',false,[uso]);
const contexto=id=>enc.encode('tsm/21/'+id);
export function archivoRemoto(sdk,db,autor){
  const {doc,collection,setDoc,writeBatch,runTransaction,serverTimestamp:hora,Bytes,Timestamp,
    getDocFromServer:leer,onSnapshot,query,orderBy,limit}=sdk;
  const ref=(...ruta)=>doc(db,...ruta);
  const evento=(id,nombre)=>ref('ordenes',id,'archivo21',nombre);
  const registro=(tipo,datos)=>({tipo,datos,autor,fecha:hora()});
  const vista=id=>ref('vistas21',id);
  // Una consulta transaccional obliga a validar la lectura en el servidor.
  const directo=ref=>runTransaction(db,tx=>tx.get(ref));
  async function sellar(clave,id,entrada){
    const iv=crypto.getRandomValues(new Uint8Array(12));
    const bytes=await crypto.subtle.encrypt({name:'AES-GCM',iv,additionalData:contexto(id)},await key(clave,'encrypt'),entrada);
    return {iv:Bytes.fromUint8Array(iv),bytes:Bytes.fromUint8Array(new Uint8Array(bytes))};
  }
  async function abrir(clave,id,d){
    return crypto.subtle.decrypt({name:'AES-GCM',iv:d.iv.toUint8Array(),additionalData:contexto(id)},
      await key(clave,'decrypt'),d.bytes.toUint8Array());
  }
  async function proyectar(clave,id,{c,o,inspeccion,tipo,fotos={}}){
    const datos=paraCliente(c,o,inspeccion,Date.now(),tipo,key=>Object.hasOwn(fotos,key)?fotos[key]:undefined);
    if(datos.situacion!=='Activo')throw Error('Ficha inactiva');
    delete datos.vence; // El receptor usa la fecha del servidor.
    return sellar(clave,id,enc.encode(JSON.stringify(datos)));
  }
  async function crear(fuente){
    const clave=claveNueva(),id=await identificador(clave),orden=fuente.o.id;
    const b=writeBatch(db);
    b.set(evento(orden,'enlace'),registro('enlace',id));
    b.set(ref('llaves21',id),{orden,clave,autor,creado:hora(),baja:null});
    b.set(vista(id),{...await proyectar(clave,id,fuente),version:1,creado:hora()});
    await b.commit();
    return clave;
  }
  async function recuperar(orden){
    const entrada=(await leer(evento(orden,'enlace'))).data();
    if(!entrada)return null;
    const control=(await leer(ref('llaves21',entrada.datos))).data();
    return {...control,creado:control.creado.toMillis(),baja:control.baja?.toMillis()||null};
  }
  async function actualizar(clave,fuente,version){
    const id=await identificador(clave),sobre=await proyectar(clave,id,fuente);
    return runTransaction(db,async tx=>{
      const control=(await tx.get(ref('llaves21',id))).data();
      if(control.orden!==fuente.o.id||control.baja)throw Error('Orden no disponible');
      const o=(await tx.get(ref('ordenes',control.orden))).data();
      const previo=(await tx.get(vista(id))).data();
      if(previo?.version!==version||o.revision!==fuente.o.revision||o.estado!==fuente.o.estado)
        throw Error('La orden cambió en otro dispositivo.');
      tx.set(vista(id),{...sobre,creado:previo.creado,version:version+1});
      return version+1;
    });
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
  async function desactivar(clave){
    const id=await identificador(clave),b=writeBatch(db);
    b.update(ref('llaves21',id),{baja:hora()});b.delete(vista(id));await b.commit();
  }
  function agregar(orden,tipo,datos,uid=crypto.randomUUID()){
    const nombre=tipo==='ingreso'?tipo:tipo+'_'+uid;
    return setDoc(evento(orden,nombre),registro(tipo,JSON.stringify(datos)));
  }
  function historial(orden,recibir,error){
    const consulta=query(collection(db,'ordenes',orden,'archivo21'),orderBy('fecha','desc'),limit(50));
    return onSnapshot(consulta,{includeMetadataChanges:true},snap=>{
      if(!snap.metadata.fromCache&&!snap.metadata.hasPendingWrites)
        recibir(snap.docs.map(x=>({...x.data(),id:x.id})));
    },error);
  }
  async function verificar(orden,firma){
    const r=await leer(evento(orden,'pdf_'+firma));
    return r.exists()?JSON.parse(r.data().datos):null;
  }
  async function foto(clave,bytes,captura){
    if(!bytes.byteLength||bytes.byteLength>262144)throw Error('Comprime la foto antes de guardarla.');
    const hasta=fechaLimite(captura);
    if(!Number.isFinite(captura)||captura>Date.now()||hasta<=Date.now())throw Error('Fecha no válida');
    const enlace=await identificador(clave),id=crypto.randomUUID();
    await setDoc(ref('evidencias21',id),{enlace,creado:hora(),hasta:Timestamp.fromMillis(hasta),
      ...await sellar(clave,enlace+'/'+id,bytes)});
    return id;
  }
  async function leerFoto(clave,id){
    const d=(await directo(ref('evidencias21',id))).data();
    if(d.enlace!==await identificador(clave)||d.hasta.toMillis()<=Date.now())throw Error('Foto no disponible');
    return new Uint8Array(await abrir(clave,d.enlace+'/'+id,d));
  }
  return {crear,recuperar,actualizar,escuchar,desactivar,agregar,historial,verificar,foto,leerFoto};
}
