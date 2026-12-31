import {db,doc,collection,getDoc,getDocsFromServer,query,where,orderBy,limit,onAuthChange,auth} from './firebase.js';
import {S} from './state.js';
import {publicar,revocar,enlace} from './ficha-enlaces.js';
import {huellaFuente,compatible} from './ficha-modelo.js';
import {abrir,identificador} from '../portal/sobre.mjs';
import {lienzoQR} from '../portal/qr.mjs';

const $=id=>document.getElementById(id);
const aviso=s=>$('estado').textContent=s;
const ejemplo={numero:'PRUEBA V2',vehiculo:'Toyota Hilux',tipo:'pickup',color:'rojo',
  trabajos:[{titulo:'Revisión de frenos',detalle:'Servicio de ejemplo para comprobar el enlace.'}],
  repuestos:[],recomendaciones:['Ficha de prueba del taller. Sin validez comercial.']};
const fecha=()=>new Intl.DateTimeFormat('sv-SE',{timeZone:'America/Guatemala'}).format();
let turno=0;
function limpiar(){
  for(const id of ['previo','resultado','login','retry'])$(id).hidden=true;
  $('abrir').removeAttribute('href');$('qr').replaceChildren();
  for(const id of ['crear','baja','copiar']){$(id).onclick=null;$(id).disabled=false}
  S.user=S.usuario=null;
}
onAuthChange(async user=>{
  const n=++turno;
  limpiar();
  if(!user){
    aviso('Inicia sesión con tu cuenta de administrador en la aplicación del taller y vuelve a esta pestaña.');
    $('login').hidden=$('retry').hidden=false;
    return;
  }
  const vigente=()=>n===turno&&auth.currentUser?.uid===user.uid;
  const fallo=()=>{if(vigente()){limpiar();aviso('No se pudo confirmar la operación. Revisa tu conexión y vuelve a intentarlo.');$('retry').hidden=false}};
  function mostrar(c){
    $('previo').hidden=true;
    const url=enlace(c);
    $('abrir').href=url;
    $('qr').replaceChildren(lienzoQR(url));
    $('resultado').hidden=false;
    aviso('Prueba el PDF y el QR. Al terminar, desactiva el enlace y vuelve a abrirlo para comprobar el bloqueo.');
    $('copiar').onclick=async()=>{
      try{await navigator.clipboard.writeText(url);if(vigente())aviso('Enlace copiado. Compártelo solo contigo durante la prueba.')}
      catch{if(vigente())aviso('Abre la ficha y copia el enlace desde la barra del navegador.')}
    };
    $('baja').onclick=async()=>{
      if(!vigente()||!confirm('¿Desactivar este enlace de prueba? Los PDF descargados se conservarán.'))return;
      $('baja').disabled=true;
      try{await revocar(c);if(vigente()){limpiar();aviso('Enlace desactivado. Al volver a abrirlo debe aparecer «Ficha no disponible».')}}
      catch{fallo()}
    };
  }
  try{
    const perfil=(await getDoc(doc(db,'usuarios',user.uid))).data();
    if(!vigente())return;
    if(!perfil?.activo||perfil.rol!=='admin'){aviso('Esta prueba está reservada al administrador del taller.');return}
    S.user=user;S.usuario={uid:user.uid,rol:'admin',activo:true};
    const anteriores=await getDocsFromServer(query(collection(db,'fichasControl'),where('creadoPorUid','==',user.uid),orderBy('creado','desc'),limit(12)));
    for(const d of anteriores.docs){
      const c={...d.data(),id:d.id};
      if(c.baja||!c.clave||await identificador(c.clave)!==c.id)continue;
      const f=await getDoc(doc(db,'fichasPublicas',c.id)).catch(()=>null);
      if(!f?.exists())continue;
      const datos=await abrir(c.clave,f.data());
      if(!vigente())return;
      if(datos.numero===ejemplo.numero&&datos.vehiculo===ejemplo.vehiculo&&datos.trabajos[0].detalle===ejemplo.trabajos[0].detalle)return mostrar(c);
    }
    if(!vigente())return;
    aviso('Toyota Hilux · Revisión de frenos');
    $('previo').hidden=false;
    $('crear').onclick=async()=>{
      if(!vigente())return;
      $('crear').disabled=true;
      aviso('Preparando el enlace…');
      try{
        for(const orden of [false,true]){
          const fuente=orden?'ordenes':'registros';
          const filtro=orden?where('estado','in',['Listo','Entregado']):where('tipo','==','Trabajo');
          const snap=await getDocsFromServer(query(collection(db,fuente),filtro,limit(24)));
          if(!vigente())return;
          const d=snap.docs.map(x=>({...x.data(),id:x.id})).find(x=>compatible(x,orden,S.usuario)&&(!orden||x.total>0));
          if(!d)continue;
          const c=await publicar(d,orden,{...ejemplo,fecha:fecha()},huellaFuente(d,orden));
          if(vigente())mostrar(c);
          return;
        }
        limpiar();aviso('No se encontró un trabajo apto para la prueba. No se creó ningún enlace.');
      }catch{fallo()}
    };
  }catch{fallo()}
});
