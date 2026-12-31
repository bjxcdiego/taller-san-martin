// Solo emulador local. Ejecutar con Node 24 y emulador en 127.0.0.1:8199.
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { readFileSync } from 'node:fs';
import { initializeTestEnvironment, assertFails } from '@firebase/rules-unit-testing';
import { doc, getDocFromServer as leer, collection, getDocsFromServer, setDoc, updateDoc, deleteDoc,
  serverTimestamp, Timestamp, writeBatch, setLogLevel } from 'firebase/firestore';
import { abrir, sellar, duracion } from '../portal/sobre.mjs';
import { iniciarFicha, huellaFuente } from '../js/ficha-modelo.js';

setLogLevel('error');
const projectId='demo-sanmartin';
const env=await initializeTestEnvironment({projectId,firestore:{host:'127.0.0.1',port:8199,
  rules:readFileSync(new URL('firestore.rules',import.meta.url),'utf8')}});
const db=uid=>env.authenticatedContext(uid).firestore();
const op=db('op'),otro=db('otro'),dueno=db('jefe'),desactivado=db('baja'),anon=env.unauthenticatedContext().firestore();
globalThis.basePrueba=op;
registerHooks({load(url,ctx,next){
  if(!url.endsWith('/js/firebase.js'))return next(url,ctx);
  return {shortCircuit:true,format:'module',source:`export * from "${import.meta.resolve('firebase/firestore')}";export const db=globalThis.basePrueba;`};
}});
const { S }=await import('../js/state.js');
const { publicar, revocar, enlaces }=await import('../js/ficha-enlaces.js');
const { iniciarBorradores,prepararBorradores,guardarBorrador,buscar,quitarBorrador }=await import('../js/ficha-almacen.js');
const id='trabajo1',r={id,tipo:'Trabajo',creadoPorUid:'op',estado:'Pagado',concepto:'Escape',monto:250,
  modelo:'Hilux',fecha:'2026-12-30',nota:'INTERNA',cliente:'INTERNO',placa:'P123ABC'};
const f=iniciarFicha(r,false);
const control=(base,id)=>doc(base,'fichasControl',id);
const publica=(base,id)=>doc(base,'fichasPublicas',id);
const b=base=>doc(base,'usuarios/op/borradoresFicha/registros_trabajo1');
const preparar=async accion=>env.withSecurityRulesDisabled(ctx=>accion(ctx.firestore()));
const esperar=async condicion=>{
  for(let i=0;i<80;i++){try{if(condicion())return}catch{}await new Promise(resolve=>setTimeout(resolve,30))}
  throw Error('No se recibió el borrador');
};
let denegadas=0;
async function denegar(p){await assertFails(p);denegadas++}
try{
  await env.clearFirestore();
  await preparar(async base=>{
    for(const uid of ['op','otro','jefe','baja'])
      await setDoc(doc(base,'usuarios',uid),{activo:uid!=='baja',rol:uid==='jefe'?'dueno':'operador'});
    await setDoc(doc(base,'registros',id),r);
    await setDoc(doc(base,'ordenes','lista'),{estado:'Listo',creadoPorUid:'op',total:250,items:[{concepto:'Escape'}]});
  });
  S.user={uid:'op'};S.usuario={uid:'op',activo:true,rol:'operador'};S.registros=[r];
  iniciarBorradores();
  assert.throws(()=>buscar(r,false),/disponibles/);
  await prepararBorradores();
  await esperar(()=>buscar(r,false).version===0);
  assert.ok(await guardarBorrador(r,false,f,0));
  await esperar(()=>buscar(r,false).version===1);
  assert.deepEqual(buscar(r,false).datos,f);
  await denegar(leer(b(otro)));await denegar(leer(b(dueno)));await denegar(leer(b(anon)));
  await denegar(updateDoc(b(op),{version:1,actualizado:serverTimestamp()}));
  await guardarBorrador(r,false,f,1);
  await quitarBorrador({id,orden:false,version:2});
  assert.equal((await leer(b(op))).exists(),false);
  const c=await publicar(r,false,f,huellaFuente(r,false));
  const sobre=(await leer(publica(anon,c.id))).data();
  assert.deepEqual(Object.keys(sobre).sort(),['creado','iv','texto','v']);
  assert.equal((await abrir(c.clave,sobre)).vehiculo,'Hilux');
  assert.equal((await enlaces()).items[0].id,c.id);
  assert.ok((await leer(control(dueno,c.id))).exists());
  await denegar(leer(control(otro,c.id)));await denegar(leer(control(anon,c.id)));
  await denegar(leer(control(desactivado,c.id)));await denegar(leer(doc(anon,'registros',id)));
  await denegar(getDocsFromServer(collection(anon,'fichasPublicas')));
  await denegar(getDocsFromServer(collection(op,'fichasPublicas')));
  await denegar(getDocsFromServer(collection(op,'fichasControl')));
  await denegar(deleteDoc(publica(op,c.id)));await denegar(updateDoc(publica(op,c.id),{texto:'x'}));
  await denegar(updateDoc(control(op,c.id),{baja:serverTimestamp(),clave:'',por:'op'}));
  await denegar(setDoc(publica(op,'z'.repeat(43)),{...sobre,creado:serverTimestamp()}));
  async function par(base,autor,fuente,extra={},origen='registros'){
    const {id,clave,sobre}=await sellar({trabajos:[{titulo:'Prueba'}]});
    const lote=writeBatch(base);
    lote.set(control(base,id),{creadoPorUid:autor,clave,origen,fuente,creado:serverTimestamp(),baja:null,por:''});
    lote.set(publica(base,id),{...sobre,creado:serverTimestamp(),...extra});
    await lote.commit();return id;
  }
  await denegar(par(op,'op',id,{nota:'INTERNA'}));await denegar(par(otro,'otro',id));
  await denegar(par(op,'otro',id));await denegar(par(anon,'op',id));await denegar(par(desactivado,'baja',id));
  const ot=await par(dueno,'jefe','lista',{},'ordenes');
  assert.ok((await leer(publica(anon,ot))).exists());
  await preparar(base=>updateDoc(doc(base,'ordenes','lista'),{estado:'Cancelada'}));
  await denegar(leer(publica(anon,ot)));await denegar(par(op,'op','lista',{},'ordenes'));
  const caducado=await par(op,'op',id);
  await preparar(async base=>{
    const creado=Timestamp.fromMillis(Date.now()-duracion-10000);
    await updateDoc(publica(base,caducado),{creado});await updateDoc(control(base,caducado),{creado});
  });
  await denegar(leer(publica(anon,caducado)));
  await revocar(c);
  await denegar(leer(publica(anon,c.id)));
  assert.equal((await leer(control(op,c.id))).data().clave,'');
  await denegar(updateDoc(control(op,c.id),{baja:null,clave:c.clave,por:''}));
  const otroId=await par(op,'op',id);
  await preparar(base=>updateDoc(doc(base,'registros',id),{estado:'Anulado'}));
  await denegar(leer(publica(anon,otroId)));await denegar(par(op,'op',id));
  const baja=writeBatch(dueno);
  baja.update(control(dueno,otroId),{clave:'',baja:serverTimestamp(),por:'jefe'});
  baja.delete(publica(dueno,otroId));await baja.commit();
  // Fechas idénticas en varios límites de página. El operador solo ve sus controles.
  const ids=[];
  await preparar(async base=>{
    const lote=writeBatch(base),fecha=Timestamp.fromMillis(Date.now()+120000);
    for(let i=0;i<40;i++){
      const codigo=('demo'+i).padEnd(43,'x'),ajeno=i%5===0;
      if(!ajeno)ids.push(codigo);
      lote.set(control(base,codigo),{creadoPorUid:ajeno?'otro':'op',creado:fecha,baja:fecha,clave:'',por:'op',origen:'registros',fuente:id});
    }
    await lote.commit();
  });
  const vistos=[];
  let cursor=null;
  do{
    const pagina=await enlaces(cursor);
    assert.ok(pagina.items.length<=12);
    assert.ok(pagina.items.every(c=>c.creadoPorUid==='op'));
    vistos.push(...pagina.items.map(c=>c.id));cursor=pagina.siguiente;
    assert.ok(vistos.length<100);
  }while(cursor);
  assert.equal(new Set(vistos).size,vistos.length);
  assert.deepEqual(vistos.slice(0,ids.length),ids.sort().reverse());
  console.log('Paginación por usuario y desempate de 32 controles correctos');
  console.log('OK · Publicación, lectura individual, borradores, baja y caducidad. Accesos bloqueados:',denegadas);
}finally{
  S.user=null;iniciarBorradores();await env.cleanup();
}
