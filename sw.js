// El alcance incluye únicamente la carpeta de esta aplicación en GitHub Pages.
const prefijo='taller-san-martin-'+self.registration.scope+'-';
const version=prefijo+'2.1.0-b2';
const url=r=>new URL(r,self.registration.scope).href;
const locales=[
  "./index.html",
  "./practica/index.html",
  "./css/inspeccion.css?v=2.1.0-b2",
  "./js/inspeccion.js?v=2.1.0-b2",
  "./js/inspeccion-modelo.js?v=2.1.0-b2",
  "./js/inspeccion-vistas.js?v=2.1.0-b2",
  "./js/ficha-enlaces.js?v=2.1.0-b2",
  "./portal/ruta.mjs?v=2.1.0-b2",
  "./portal/sobre.mjs?v=2.1.0-b2",
  "./portal/qr.mjs?v=2.1.0-b2",
  "./portal/vendor/qrcode.mjs?v=2.1.0-b2",
  "./portal/descarga.mjs?v=2.1.0-b2",
  "./js/ficha-modelo.js?v=2.1.0-b2",
  "./js/ficha-almacen.js?v=2.1.0-b2",
  "./js/fichas.js?v=2.1.0-b2",
  "./portal/contacto.mjs?v=2.1.0-b2",
  "./portal/ficha.mjs?v=2.1.0-b2",
  "./portal/vehiculos.mjs?v=2.1.0-b2",
  "./portal/iconos.mjs?v=2.1.0-b2",
  "./css/fichas.css?v=2.1.0-b2",
  "./portal/portal.css?v=2.1.0-b2",

  "./app.webmanifest",
  "./assets/logo.svg?v=2.1.0-b2",
  "./assets/logo-neg.svg?v=2.1.0-b2",
  "./assets/logo-mono.svg?v=2.1.0-b2",
  "./assets/emblema.svg",
  "./css/lanzamiento.css?v=2.1.0-b2",
  "./assets/dm-sans.woff2",
  "./assets/aro.svg",
  "./js/tema.js?v=2.1.0-b2",
  "./css/identidad.css?v=2.1.0-b2",
  "./assets/icono-192.png?v=1.0.0",
  "./assets/icono-512.png?v=1.0.0",
  "./css/styles.css?v=2.1.0-b2",
  "./css/taller.css?v=2.1.0-b2",
  "./css/control.css?v=2.1.0-b2",
  "./css/gestion.css?v=2.1.0-b2",
  "./css/economia.css?v=2.1.0-b2",
  "./js/servicios-orden.js?v=2.1.0-b2",
  "./js/lote-orden.js?v=2.1.0-b2",
  "./js/modo.js?v=2.1.0-b2",
  "./js/nube.js?v=2.1.0-b2",
  "./js/practica.js?v=2.1.0-b2",
  "./js/dispositivo.js?v=2.1.0-b2",
  "./js/situacion.js?v=2.1.0-b2",
  "./js/admin.js?v=2.1.0-b2",
  "./js/anual.js?v=2.1.0-b2",
  "./js/anulaciones.js?v=2.1.0-b2",
  "./js/app.js?v=2.1.0-b2",
  "./css/jornadas.css?v=2.1.0-b2",
  "./js/consulta.js?v=2.1.0-b2",
  "./js/jornadas.js?v=2.1.0-b2",
  "./js/historial-caja.js?v=2.1.0-b2",
  "./js/diario.js?v=2.1.0-b2",
  "./js/arqueo.js?v=2.1.0-b2",
  "./js/buscador.js?v=2.1.0-b2",
  "./js/cierres.js?v=2.1.0-b2",
  "./js/copias.js?v=2.1.0-b2",
  "./js/recuperacion.js?v=2.1.0-b2",
  "./js/correcciones.js?v=2.1.0-b2",
  "./js/detalle-mes.js?v=2.1.0-b2",
  "./js/dialogo.js?v=2.1.0-b2",
  "./js/fiados.js?v=2.1.0-b2",
  "./js/finanzas.js?v=2.1.0-b2",
  "./js/firebase.js?v=2.1.0-b2",
  "./js/flujos.js?v=2.1.0-b2",
  "./js/gestion-datos.js?v=2.1.0-b2",
  "./js/ilustraciones.js?v=2.1.0-b2",
  "./js/negocio.js?v=2.1.0-b2",
  "./js/operacion.js?v=2.1.0-b2",
  "./js/orden-datos.js?v=2.1.0-b2",
  "./js/orden-modelo.js?v=2.1.0-b2",
  "./js/ordenes.js?v=2.1.0-b2",
  "./js/pendientes.js?v=2.1.0-b2",
  "./js/periodos.js?v=2.1.0-b2",
  "./js/registros.js?v=2.1.0-b2",
  "./js/secuencia.js?v=2.1.0-b2",
  "./js/state.js?v=2.1.0-b2",
  "./js/tarifas.js?v=2.1.0-b2",
  "./js/tesoreria.js?v=2.1.0-b2",
  "./js/utils.js?v=2.1.0-b2",
  "./js/vistas.js?v=2.1.0-b2"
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

async function navegar(req,alternativa) {
  try {
    const res=await fetch(req,{cache:'no-cache'});
    if(res.ok) return res;
    if(res.status<500) return res;
  } catch {}
  return (await (await caches.open(version)).match(url(alternativa))) || Response.error();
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
    if([url('./'),url('./index.html')].includes(pagina.href)) e.respondWith(navegar(r,'./index.html'));
    else if([url('./practica/'),url('./practica/index.html')].includes(pagina.href))
      e.respondWith(navegar(r,'./practica/index.html'));
  } else if(permitidos.has(r.url)) {
    e.respondWith(recurso(r));
  }
});

// La persona que usa la app decide cuándo se puede recargar su pestaña.
self.addEventListener('message',e=>{
  if(e.data==='consultar-version') e.ports[0]?.postMessage({
    version:'2.1.0-b2', resumen:'Inspección de ingreso disponible solo en modo de práctica.'
  });
  if(e.data==='activar-version') e.waitUntil(self.skipWaiting());
});
