// API de Hosting. GitHub proporciona una credencial temporal solo para este paso.
import {readFileSync, readdirSync, lstatSync} from 'node:fs';
import {gzipSync} from 'node:zlib';
import {createHash} from 'node:crypto';
import {setTimeout as esperar} from 'node:timers/promises';

const {HOSTING_TOKEN:token,REVISION:revision='',GITHUB_SHA:commit,GITHUB_RUN_ID:run}=process.env;
const {hosting}=JSON.parse(readFileSync('firebase.json','utf8'));
const site='taller-san-martin', base='sites/'+site;
const api='https://firebasehosting.googleapis.com/v1beta1/';
if(!token||hosting.site!==site||hosting.public!=='public-portal'||(revision&&!/^[a-f0-9]{40}$/.test(revision)))
  throw Error('Configuración inesperada de publicación.');

async function enviar(method,ruta,datos){
  const binario=Buffer.isBuffer(datos);
  const destino=binario?ruta:api+ruta;
  if(binario&&new URL(destino).origin!=='https://upload-firebasehosting.googleapis.com')
    throw Error('Destino de carga no autorizado.');
  const headers={Authorization:'Bearer '+token,'Content-Type':binario?'application/octet-stream':'application/json'};
  for(let intento=0;intento<4;intento++){
    const resp=await fetch(destino,{method,headers,body:binario?datos:JSON.stringify(datos),redirect:'error',signal:AbortSignal.timeout(30000)});
    if(resp.ok)return binario?null:resp.json();
    if(intento<3&&[429,500,502,503,504].includes(resp.status)&&(binario||method==='GET')){
      await esperar(1000*2**intento);
      continue;
    }
    const info=await resp.json().catch(()=>({}));
    const error=new Error(method+' '+(binario?'carga':ruta)+' HTTP '+resp.status+' '+(info.error?.message||'').slice(0,500));
    error.status=resp.status;
    throw error;
  }
}
const files={},contenido=new Map();
for(const path of readdirSync(hosting.public,{recursive:true})){
  const ruta=hosting.public+'/'+path,stat=lstatSync(ruta);
  if(stat.isDirectory())continue;
  if(!stat.isFile()||!/^([\w-]+\/)*[\w-]+\.(html|mjs|css|txt|svg|woff2)$/.test(path))throw Error('Recurso inesperado: '+path);
  const bytes=gzipSync(readFileSync(ruta),{level:9});
  const hash=createHash('sha256').update(bytes).digest('hex');
  files['/'+path]=hash;
  contenido.set(hash,bytes);
}
if(!files['/index.html']||!files['/cliente.mjs']||!files['/assets/logo.svg'])throw Error('Falta contenido del portal.');
const headers=hosting.headers.map(x=>({glob:x.source,headers:Object.fromEntries(x.headers.map(h=>[h.key,h.value]))}));
try{
  const existente=await enviar('GET','projects/'+site+'/'+base);
  if(!existente.name?.endsWith('/'+base))throw Error('Sitio no reconocido.');
}catch(error){
  if(error.status!==404||revision)throw error;
  await enviar('POST','projects/'+site+'/sites?siteId='+site,{});
}
let canal=base,url='https://'+site+'.web.app/';
if(revision){
  const previo=await enviar('POST',base+'/channels?channelId=prueba-'+run+'-'+process.env.GITHUB_RUN_ATTEMPT,{ttl:'259200s'});
  canal=previo.name;
  url=previo.url;
}
const version=await enviar('POST',base+'/versions',{config:{headers}});
if(!version.name.startsWith(base+'/versions/'))throw Error('Versión de otro sitio.');
const carga=await enviar('POST',version.name+':populateFiles',{files});
const pendientes=carga.uploadRequiredHashes||[];
console.log('Hosting: '+Object.keys(files).length+' archivos, '+pendientes.length+' por subir.');
for(let i=0;i<pendientes.length;i+=4){
  await Promise.all(pendientes.slice(i,i+4).map(hash=>{
    if(!contenido.has(hash))throw Error('Archivo solicitado desconocido.');
    return enviar('POST',carga.uploadUrl+'/'+hash,contenido.get(hash));
  }));
}
const fin=await enviar('PATCH',version.name+'?update_mask=status',{status:'FINALIZED'});
if(fin.status!=='FINALIZED')throw Error('No se cerró la versión.');
const release=await enviar('POST',canal+'/releases?versionName='+version.name,{message:'Portal '+(revision||commit)});
console.log('Hosting URL: '+url+' · '+release.name);
