// El alcance incluye únicamente la carpeta de esta aplicación en GitHub Pages.
const prefijo='taller-san-martin-'+self.registration.scope+'-';
const version=prefijo+'1.1.1';
const url=r=>new URL(r,self.registration.scope).href;
const locales=[
  "./index.html",
  "./app.webmanifest",
  "./assets/logo.svg?v=1.1.1",
  "./assets/logo-neg.svg?v=1.1.1",
  "./assets/logo-mono.svg?v=1.1.1",
  "./assets/emblema.svg",
  "./css/lanzamiento.css?v=1.1.1",
  "./assets/dm-sans.woff2",
  "./assets/aro.svg",
  "./js/tema.js?v=1.1.1",
  "./css/identidad.css?v=1.1.1",
  "./assets/icono-192.png?v=1.0.0",
  "./assets/icono-512.png?v=1.0.0",
  "./css/styles.css?v=1.1.1",
  "./css/taller.css?v=1.1.1",
  "./css/control.css?v=1.1.1",
  "./css/gestion.css?v=1.1.1",
  "./css/economia.css?v=1.1.1",
  "./js/servicios-orden.js?v=1.1.1",
  "./js/lote-orden.js?v=1.1.1",
  "./js/modo.js?v=1.1.1",
  "./js/nube.js?v=1.1.1",
  "./js/practica.js?v=1.1.1",
  "./js/dispositivo.js?v=1.1.1",
  "./js/situacion.js?v=1.1.1",
  "./js/admin.js?v=1.1.1",
  "./js/anual.js?v=1.1.1",
  "./js/anulaciones.js?v=1.1.1",
  "./js/app.js?v=1.1.1",
  "./js/arqueo.js?v=1.1.1",
  "./js/buscador.js?v=1.1.1",
  "./js/cierres.js?v=1.1.1",
  "./js/copias.js?v=1.1.1",
  "./js/recuperacion.js?v=1.1.1",
  "./js/correcciones.js?v=1.1.1",
  "./js/detalle-mes.js?v=1.1.1",
  "./js/dialogo.js?v=1.1.1",
  "./js/fiados.js?v=1.1.1",
  "./js/finanzas.js?v=1.1.1",
  "./js/firebase.js?v=1.1.1",
  "./js/flujos.js?v=1.1.1",
  "./js/gestion-datos.js?v=1.1.1",
  "./js/ilustraciones.js?v=1.1.1",
  "./js/negocio.js?v=1.1.1",
  "./js/operacion.js?v=1.1.1",
  "./js/orden-datos.js?v=1.1.1",
  "./js/orden-modelo.js?v=1.1.1",
  "./js/ordenes.js?v=1.1.1",
  "./js/pendientes.js?v=1.1.1",
  "./js/periodos.js?v=1.1.1",
  "./js/registros.js?v=1.1.1",
  "./js/secuencia.js?v=1.1.1",
  "./js/state.js?v=1.1.1",
  "./js/tarifas.js?v=1.1.1",
  "./js/tesoreria.js?v=1.1.1",
  "./js/utils.js?v=1.1.1",
  "./js/vistas.js?v=1.1.1"
].map(url);
const externos=['app','auth','firestore'].map(m=>'https://www.gstatic.com/firebasejs/10.14.1/firebase-'+m+'.js');
const permitidos=new Set([...locales,...externos]);

self.addEventListener('install',e=>e.waitUntil((async()=>{
  const cache=await caches.open(version);
  await cache.addAll(locales.map(u=>new Request(u,{cache:'reload'})));
  await Promise.allSettled(externos.map(u=>cache.add(new Request(u,{mode:'cors',credentials:'omit'}))));
})()));

self.addEventListener('activate',e=>e.waitUntil((async()=>{
  const claves=await caches.keys();
  await Promise.all(claves.filter(k=>k.startsWith(prefijo)&&k!==version).map(k=>caches.delete(k)));
  await self.clients.claim();
})()));

async function navegar(req) {
  try {
    const res=await fetch(req,{cache:'no-cache'});
    if(res.ok) return res;
    if(res.status<500) return res;
  } catch {}
  return (await (await caches.open(version)).match(url('./index.html'))) || Response.error();
}
async function recurso(req) {
  const cache=await caches.open(version);
  const local=await cache.match(req);
  if(local) return local;
  const res=await fetch(req);
  if(res.ok && !res.redirected) await cache.put(req,res.clone()).catch(()=>{});
  return res;
}
self.addEventListener('fetch',e=>{
  const r=e.request;
  if(r.method!=='GET') return;
  if(r.mode==='navigate') {
    const pagina=new URL(r.url);
    pagina.search='';
    pagina.hash='';
    if([url('./'),url('./index.html')].includes(pagina.href)) e.respondWith(navegar(r));
  } else if(permitidos.has(r.url)) {
    e.respondWith(recurso(r));
  }
});

// La persona que usa la app decide cuándo se puede recargar su pestaña.
self.addEventListener('message',e=>{
  if(e.data==='consultar-version') e.ports[0]?.postMessage({
    version:'1.1.1', resumen:'Crédito y descripción antes de los datos del vehículo.'
  });
  if(e.data==='activar-version') e.waitUntil(self.skipWaiting());
});
