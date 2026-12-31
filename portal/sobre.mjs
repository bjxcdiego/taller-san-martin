// La clave viaja en el fragmento del enlace. El identificador de lectura se deriva de ella.
// El registro público contiene solo la ficha cifrada, nunca la clave.
export const DIAS=90;
export const duracion=DIAS*86400000;
const codificar=bytes=>btoa(Array.from(bytes,b=>String.fromCharCode(b)).join(''))
  .replaceAll('+','-').replaceAll('/','_').replace(/=+$/,'');
const decodificar=t=>Uint8Array.from(atob(t.replaceAll('-','+').replaceAll('_','/')),c=>c.charCodeAt(0));
const contexto=new TextEncoder().encode('taller-san-martin/ficha/v1');
export async function identificador(clave){
  if(!/^[\w-]{43}$/.test(clave)||codificar(decodificar(clave))!==clave)throw Error('Enlace incompleto');
  return codificar(new Uint8Array(await crypto.subtle.digest('SHA-256',decodificar(clave))));
}
async function llave(clave,uso){
  return crypto.subtle.importKey('raw',decodificar(clave),'AES-GCM',false,[uso]);
}
export async function sellar(ficha){
  const clave=codificar(crypto.getRandomValues(new Uint8Array(32)));
  const iv=crypto.getRandomValues(new Uint8Array(12));
  const bytes=new TextEncoder().encode(JSON.stringify(ficha));
  if(bytes.length>48000)throw Error('Ficha demasiado extensa');
  const cifrado=await crypto.subtle.encrypt({name:'AES-GCM',iv,additionalData:contexto},await llave(clave,'encrypt'),bytes);
  return {id:await identificador(clave),clave,sobre:{v:1,iv:codificar(iv),texto:codificar(new Uint8Array(cifrado))}};
}
export async function abrir(clave,sobre){
  if(sobre.v!==1||sobre.iv?.length!==16||!sobre.texto||sobre.texto.length>65000)throw Error('Ficha incompatible');
  const bytes=await crypto.subtle.decrypt({name:'AES-GCM',iv:decodificar(sobre.iv),additionalData:contexto},
    await llave(clave,'decrypt'),decodificar(sobre.texto));
  const f=JSON.parse(new TextDecoder().decode(bytes));
  if(!f||!Array.isArray(f.trabajos)||!f.trabajos.length)throw Error('Ficha inválida');
  return f;
}
