// Publica solo archivos del cliente. La vista previa extrae datos de Git sin ejecutar el código de otra rama.
import {execFileSync} from 'node:child_process';
import {mkdirSync, readFileSync, rmSync, writeFileSync} from 'node:fs';
import {dirname, join} from 'node:path';
import {fileURLToPath} from 'node:url';

const raiz=fileURLToPath(new URL('../',import.meta.url));
const destino=join(raiz,'public-portal');
const revision=process.argv[2]||'';
if(revision&&!/^[a-f0-9]{40}$/.test(revision))throw Error('Indica un commit completo de 40 caracteres.');
const recursos=[
  'index.html','lectura.mjs','portal.css','cliente.mjs','contacto.mjs','descarga.mjs','ficha.mjs',
  'iconos.mjs','qr.mjs','ruta.mjs','sobre.mjs','vehiculos.mjs','vendor/LICENCIAS.txt',
  'vendor/pdf-lib.mjs','vendor/qrcode.mjs','assets/logo.svg','assets/dm-sans.woff2',
  'assets/DM-Sans-LICENSE.txt'
];
const archivos=recursos.map(nombre=>{
  const fuente=nombre.startsWith('assets/')?nombre:'portal/'+nombre;
  const datos=revision?execFileSync('git',['show',revision+':'+fuente],{cwd:raiz,maxBuffer:8*1024*1024}):readFileSync(join(raiz,fuente));
  if(!datos.length)throw Error('Archivo vacío '+fuente);
  return [nombre,datos];
});
// Comparte únicamente la interfaz y los modelos del cliente, nunca el SDK privado del taller.
for(const [nombre,fuente] of Object.entries({
  'index.html':'portal/seguimiento.html','remoto.mjs':'portal/remoto.mjs',
  'cliente.mjs':'practica/cliente.mjs','seguimiento.css':'practica/seguimiento.css',
  'comprobante.mjs':'js/comprobante.js','seguimiento-modelo.mjs':'js/seguimiento-modelo.js',
  'inspeccion-modelo.mjs':'js/inspeccion-modelo.js','inspeccion-vistas.mjs':'js/inspeccion-vistas.js'
})){
  const fuenteTexto=revision?execFileSync('git',['show',revision+':'+fuente],{cwd:raiz,encoding:'utf8'}):readFileSync(join(raiz,fuente),'utf8');
  const contenido=fuenteTexto.replaceAll('../portal/','../').replaceAll('../js/','./')
    .replace(/from '(\.\/[a-z-]+)\.js'/g,"from '$1.mjs'")
    .replace("import {esc} from './utils.mjs';","import {esc} from '../ficha.mjs';");
  archivos.push(['seguimiento/'+nombre,contenido]);
}
rmSync(destino,{recursive:true,force:true});
for(const [nombre,datos] of archivos){
  const ruta=join(destino,nombre);
  mkdirSync(dirname(ruta),{recursive:true});
  writeFileSync(ruta,datos);
}
console.log(archivos.length+' archivos del portal listos para Hosting.');
