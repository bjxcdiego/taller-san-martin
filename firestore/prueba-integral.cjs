const {chromium}=require('playwright'),fs=require('fs'),path=require('path'),http=require('http'),assert=require('node:assert/strict');
const {initializeTestEnvironment}=require('@firebase/rules-unit-testing');
const {setDoc,doc,getDoc}=require('firebase/firestore');
// Ejecutar desde la raíz contra Firestore Emulator. Nunca usa credenciales reales.
const os=require('node:os');
(async()=>{
const projectId='demo-sanmartin';
const env=await initializeTestEnvironment({projectId,firestore:{host:'127.0.0.1',port:8199,rules:fs.readFileSync('firestore/firestore.rules','utf8')}});
const preparar=fn=>env.withSecurityRulesDisabled(ctx=>fn(ctx.firestore()));
const o={codigo:'OT-002',cliente:'Cliente privado',telefono:'00000000',placa:'P-482ABC',vehiculo:'Toyota Hilux 2018',motivo:'PRIVADO',
estado:'Recibido',ingreso:'2027-01-01',creadoPorUid:'op',responsable:'Prueba',total:350,pagado:0,saldo:350,revision:2,
items:[{id:'serv1',concepto:'Escape',monto:350,cantidad:1,creadoPorUid:'op',perfil:'Prueba',fecha:'2027-01-01'}],
bitacora:[{uid:'op',perfil:'Prueba',fecha:'2027-01-01',hora:'08:00',texto:'PRIVADO'}]};
await preparar(async db=>{
 for(const [id,rol] of [['op','operador'],['jefe','dueno']])await setDoc(doc(db,'usuarios',id),{activo:true,rol,nombre:'Prueba'});
 await setDoc(doc(db,'ordenes','recepcion'),o);
 await setDoc(doc(db,'config','general'),{comisionPct:0});
 await setDoc(doc(db,'config','contadores'),{seqReg:1,seqOt:2});
});
const server=http.createServer((req,res)=>{
 const u=new URL(req.url,'http://localhost');let file=u.pathname.slice(1)||'index.html';
 if(file.endsWith('/'))file+='index.html';
 if(!/^(?:index\.html|manifest\.webmanifest|(?:cdn|css|js|assets|portal|practica|public-portal|firestore)\/[a-z0-9_.\/-]+)$/i.test(file)||file.includes('..')||file.includes('node_modules')){
   res.writeHead(404);res.end();return;
 }
 if(file.startsWith('cdn/'))file='firestore/node_modules/firebase/'+path.basename(file);
 try{
 let datos=fs.readFileSync(file);
 const tipo=path.extname(file);
 if(['.mjs','.js','.html'].includes(tipo)){
  let s=datos.toString();
  if(file==='js/nube.js')s=`import {initializeApp} from '/cdn/firebase-app.js';
  import * as sdk from '/cdn/firebase-firestore.js';
  export * from '/cdn/firebase-firestore.js';
  const uid=new URLSearchParams(location.search).get('uid')||'op';
  export const db=sdk.initializeFirestore(initializeApp({projectId:'demo-sanmartin'}),{experimentalForceLongPolling:true});
  sdk.connectFirestoreEmulator(db,'127.0.0.1',8199,{mockUserToken:{sub:uid}});
  export const configIncompleta=false,login=()=>{},logout=()=>{},onAuthChange=f=>f({uid});`;
  if(file==='public-portal/seguimiento/remoto.mjs')s=s.replace("projectId:'taller-san-martin'","projectId:'demo-sanmartin'").replace("const api=lector(sdk,sdk.initializeFirestore(app,{localCache:sdk.memoryLocalCache()}));","const db=sdk.initializeFirestore(app,{experimentalForceLongPolling:true});sdk.connectFirestoreEmulator(db,'127.0.0.1',8199);const api=lector(sdk,db);");
  if(file==='public-portal/seguimiento/index.html')s=s.replace(' https://www.gstatic.com/firebasejs/10.14.1/','').replace('https://firestore.googleapis.com','http://127.0.0.1:8199');
  s=s.replaceAll('https://www.gstatic.com/firebasejs/10.14.1/','/cdn/');
  datos=Buffer.from(s);
 }
 res.setHeader('Content-Type',({'.js':'text/javascript','.mjs':'text/javascript','.css':'text/css','.html':'text/html','.svg':'image/svg+xml','.png':'image/png','.woff2':'font/woff2','.webmanifest':'application/manifest+json'})[tipo]||'application/octet-stream');res.end(datos)
 }catch{res.writeHead(404);res.end();console.log('Falta',file)}
});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
const base='http://127.0.0.1:'+server.address().port+'/';
const dir=fs.mkdtempSync(path.join(os.tmpdir(),'taller-'));
const ruta=path.join(dir,'prueba.pdf');
let b;
const abrir=async(destino)=>{
 const p=await b.newPage({viewport:{width:390,height:810},serviceWorkers:'block'});
 p.setDefaultTimeout(15000);
 p.on('console',x=>{if(x.type()==='error')console.log('Consola',x.text().slice(0,450))});
 p.on('pageerror',e=>console.log('ERROR',e.stack.slice(0,400)));
 await p.route('**/*',r=>r.request().url().startsWith('http://127.0.0.1:')?r.continue():r.abort());
 await p.goto(base+destino);
 return p;
};
let p,g;
try{
 b=await chromium.launch({executablePath:process.env.CHROMIUM||undefined});
 p=await abrir('?uid=op');
 const click=q=>p.locator(q).first().click();
 await click('[data-tab=ot]:visible');await click('[data-ver=recepcion]');await click('[data-inspeccion]');
 await click('[data-in=otra]');await p.fill('.in-box textarea','Rayón de prueba');await p.setInputFiles('.in-box input[type=file]','assets/icono-192.png');await p.waitForSelector('.in-foto img');await click('[data-in=guardar]');
 await click('[data-in=cerrar]');await click('[data-in=sellar]');await click('[data-in=volver]');
 console.log('Ingreso guardado');
 await click('[data-ot=repuesto]');await p.fill('[name=nombre]','Filtro de aire');await p.fill('[name=precio]','75.50');
 await p.check('[name=compra]');await p.fill('[name=costo]','40');await click('#orden-modal form .btn-primary');
 await click('[data-ot=gasto]');await p.fill('[name=nombre]','Traslado PRIVADO');await p.fill('[name=costo]','10');await click('#orden-modal form .btn-primary');
 await p.waitForSelector('.ot-caja');assert.match(await p.innerText('.ot-caja'),/Q50/);
 assert.match(await p.innerText('.ot-detalle .ot-totales'),/Q425.50/);
 await click('[data-seguir]');await click('[data-iniciar]');await p.waitForSelector('[data-copiar]');
 let clave;
 await preparar(async db=>{clave=(await getDoc(doc(db,'taller21','recepcion'))).data().clave});
 g=await abrir('public-portal/seguimiento/#'+clave);await g.waitForSelector('.progreso');await g.click('details summary');await g.waitForSelector('.ubicacion img');
 assert(await g.locator('.ubicacion img').evaluate(i=>i.naturalWidth>0));assert(!/PRIVADO|P-482|Cliente privado|Q350|Práctica/.test(await g.innerText('body')));
 console.log('Vista pública sin precios ni datos privados y con foto');
 await click('[data-retorno]');await click('[data-avance-cliente]');
 await p.fill('[data-publicar] textarea','Revisamos el escape');await click('[data-publicar] button');await g.getByText('Revisamos el escape').waitFor();
 await click('[data-inspeccion]');await click('[data-in=otra]');await click('[data-in=guardar]');await click('[data-in=volver]');
 await g.waitForSelector('[data-marca="1"]');
 await click('[data-ot=estado]');await p.check('[value="Listo"]');await click('#orden-modal form .btn-primary');await g.getByText('Listo para recoger').first().waitFor();
 await click('[data-seguir]');await click('[data-importes]');await click('[data-agregar-pieza]');await p.fill('[data-pieza] input:first-of-type >> nth=0','Silenciador');await p.fill('[data-pieza] [inputmode=decimal]','200.50');
 await click('[data-borrador]');await click('[data-importes]');
 assert.equal(await g.locator('.recibo').count(),0);
 assert.equal(await p.locator('[data-pieza] [inputmode=decimal]').inputValue(),'200.50');
 await click('[data-publicar-total]');await click('[data-confirmar-total]');await g.waitForSelector('.recibo');
 const recibo=await g.innerText('.recibo');
 assert.match(recibo,/Q149.50/);assert.match(recibo,/Filtro de aire/);assert.match(recibo,/Q276.00/);assert.match(recibo,/Q425.50/);
 assert.doesNotMatch(recibo,/PRIVADO|Q40.00|Q10.00/);
 await p.close();p=null;
 await g.reload();await g.waitForSelector('.recibo');const descarga=g.waitForEvent('download');await g.click('.guardar');await (await descarga).saveAs(ruta);
 await g.setInputFiles('.verifica input',ruta);await g.getByText(/El archivo coincide/).waitFor();
 console.log('PDF descargado y verificado con taller cerrado');
 p=await abrir('?uid=jefe');await click('[data-tab=ot]:visible');await click('[data-mis-fichas]');await p.waitForSelector('[data-privada]');
 await click('[data-privada]');await click('[data-verificar] summary');await p.setInputFiles('[data-verificar] input',ruta);await p.getByText(/El archivo coincide/).waitFor();await click('[data-ver-ingreso]');await p.waitForSelector('[data-fila] img');
 await click('[data-in=volver]');await click('[data-seguir-archivo]');await p.getByText('Administrar enlace').click();p.once('dialog',d=>d.accept());await click('[data-revocar]');
 await g.getByText(/Ficha no disponible/).waitFor();
 console.log('Dueño recuperó evidencia, verificó y desactivó. OK');
} catch(e){for(const page of [p,g])if(page&&!page.isClosed())console.log((await page.innerText('body')).slice(-650));throw e}
finally{await b?.close();server.close();fs.rmSync(dir,{recursive:true,force:true});await env.cleanup()}
})().catch(e=>{console.log(e.stack.slice(0,550));process.exitCode=1})
