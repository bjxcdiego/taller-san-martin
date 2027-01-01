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
  'index.html','portal.css','cliente.mjs','contacto.mjs','descarga.mjs','ficha.mjs',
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
rmSync(destino,{recursive:true,force:true});
for(const [nombre,datos] of archivos){
  const ruta=join(destino,nombre);
  mkdirSync(dirname(ruta),{recursive:true});
  writeFileSync(ruta,datos);
}
console.log(archivos.length+' archivos del portal listos para Hosting.');
