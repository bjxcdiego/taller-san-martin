import {lector} from '../portal/lectura.mjs';
// Adaptador modular para Firestore. Nunca se inicializa desde la práctica pública.
// Recibe explícitamente la base y el SDK para poder usar proyectos demo independientes.
import {identificador} from '../portal/sobre.mjs';
import {fechaLimite} from '../js/inspeccion-modelo.js';
import {plazo,paraCliente} from '../js/seguimiento-modelo.js';
const enc=new TextEncoder(),dec=new TextDecoder();
export const claveNueva=()=>btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(32))))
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
    if(!r.exists())return null;
    const eventoPDF=r.data();
    return {...JSON.parse(eventoPDF.datos),fecha:eventoPDF.fecha.toMillis()};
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
  // El taller guarda una sola revisión privada y publica el PDF y la vista en la misma transacción.
  const privado=orden=>ref('taller21',orden);
  const pdf=id=>ref('comprobantes21',id);
  function observar(operador,recibir,error){
    const grupo=collection(db,'taller21');
    const q=operador?sdk.query(grupo,sdk.where('propietario','==',autor)):grupo;
    return onSnapshot(q,{includeMetadataChanges:true},snap=>{
      if(!snap.metadata.fromCache&&!snap.metadata.hasPendingWrites)
        recibir(snap.docs.map(d=>({id:d.id,...d.data()})));
    },error);
  }
  async function persistir({orden,previa=0,clave,privada,ingreso,anexos,nuevas=[],publicacion,baja=false}){
    const id=await identificador(clave),fotos=[];
    for(const {foto,captura,bytes} of nuevas){
      const hasta=fechaLimite(captura);
      if(!bytes.byteLength||bytes.byteLength>262144||!Number.isFinite(captura)||captura>Date.now()||hasta<=Date.now())
        throw Error('Revisa la fecha o el tamaño de la foto.');
      fotos.push([ref('evidencias21',foto),{enlace:id,creado:hora(),hasta:Timestamp.fromMillis(hasta),
        ...await sellar(clave,id+'/'+foto,bytes)}]);
    }
    let paquete,sobre;
    const version=previa+1;
    if(publicacion){
      if(publicacion.bytes.length>900000)throw Error('El PDF es demasiado grande.');
      paquete=await sellar(clave,id+'/pdf/'+version,publicacion.bytes);
      sobre=await sellar(clave,id,enc.encode(JSON.stringify(publicacion.datos)));
    }
    const principal=privado(orden.id),control=ref('llaves21',id);
    return runTransaction(db,async tx=>{
      const actual=(await tx.get(ref('ordenes',orden.id))).data();
      const anterior=(await tx.get(principal)).data();
      if((anterior?.version||0)!==previa||actual.revision!==orden.revision||actual.estado!==orden.estado)
        throw Error('La orden cambió en otro dispositivo. Vuelve a abrirla.');
      const alta=publicacion&&!anterior?.compartida;
      const registroPrivado={propietario:actual.creadoPorUid,version,revision:orden.revision,enlace:id,clave,
        compartida:!!(publicacion||anterior?.compartida),actualizado:hora(),datos:JSON.stringify(privada),
        ingreso:ingreso?JSON.stringify(ingreso):'',anexos:anexos.map(a=>JSON.stringify(a))};
      tx.set(principal,registroPrivado);
      if(!anterior)tx.set(ref('reservas21',id),{orden:orden.id});
      if(ingreso&&!anterior?.ingreso)tx.set(evento(orden.id,'ingreso'),registro('ingreso',registroPrivado.ingreso));
      if(anexos.length>(anterior?.anexos.length||0))
        tx.set(evento(orden.id,'anexo_'+anexos.length),registro('anexo',registroPrivado.anexos.at(-1)));
      for(const [ruta,datos] of fotos)tx.set(ruta,datos);
      if(baja){
        tx.update(control,{baja:hora()});tx.delete(vista(id));tx.delete(pdf(id));
      }else if(publicacion){
        const {firma,datos,folio,fecha}=publicacion;
        if(alta){
          tx.set(evento(orden.id,'enlace'),registro('enlace',id));
          tx.set(control,{orden:orden.id,clave,autor,creado:hora(),baja:null});
        }
        const siguiente=alta?1:JSON.parse(anterior.datos).publicaciones+1;
        if(privada.publicaciones!==siguiente)throw Error('Versión incorrecta');
        if(alta){
          tx.set(vista(id),{...sobre,version:1,creado:hora()});
          tx.set(pdf(id),{...paquete,version,creado:hora()});
        }else{
          tx.update(vista(id),{...sobre,version:siguiente});
          tx.update(pdf(id),{...paquete,version});
        }
        tx.set(evento(orden.id,'pdf_'+firma),registro('pdf',JSON.stringify({folio,fecha,version})));
      }
      return version;
    });
  }
  return {...lector(sdk,db),persistir,observar,crear,recuperar,actualizar,desactivar,agregar,historial,verificar,foto};
}
