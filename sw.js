// El alcance incluye únicamente la carpeta de esta aplicación en GitHub Pages.
const prefijo='taller-san-martin-'+self.registration.scope+'-';
const version=prefijo+'2.1.0';
const url=r=>new URL(r,self.registration.scope).href;
const locales=[
  "./index.html",
  "./practica/index.html",
  "./css/inspeccion.css?v=2.1.0",
  "./js/comprobante.js?v=2.1.0",
  "./js/comprobante-ui.js?v=2.1.0",
  "./js/archivo.js?v=2.1.0",
  "./js/archivo-modelo.js?v=2.1.0",
  "./js/seguimiento.js?v=2.1.0",
  "./js/seguimiento-modelo.js?v=2.1.0",
  "./js/inspeccion.js?v=2.1.0",
  "./js/inspeccion-modelo.js?v=2.1.0",
  "./js/inspeccion-vistas.js?v=2.1.0",
  "./js/ficha-enlaces.js?v=2.1.0",
  "./portal/ruta.mjs?v=2.1.0",
  "./portal/sobre.mjs?v=2.1.0",
  "./firestore/taller.mjs?v=2.1.0",
  "./firestore/archivo.mjs?v=2.1.0",
  "./portal/lectura.mjs?v=2.1.0",
  "./practica/pdf.mjs?v=2.1.0",
  "./portal/qr.mjs?v=2.1.0",
  "./portal/vendor/qrcode.mjs?v=2.1.0",
  "./portal/descarga.mjs?v=2.1.0",
  "./js/ficha-modelo.js?v=2.1.0",
  "./js/ficha-almacen.js?v=2.1.0",
  "./js/fichas.js?v=2.1.0",
  "./portal/contacto.mjs?v=2.1.0",
  "./portal/ficha.mjs?v=2.1.0",
  "./portal/vehiculos.mjs?v=2.1.0",
  "./portal/iconos.mjs?v=2.1.0",
  "./css/fichas.css?v=2.1.0",
  "./portal/portal.css?v=2.1.0",

  "./app.webmanifest",
  "./assets/logo.svg?v=2.1.0",
  "./assets/logo-neg.svg?v=2.1.0",
  "./assets/logo-mono.svg?v=2.1.0",
  "./assets/emblema.svg",
  "./css/lanzamiento.css?v=2.1.0",
  "./assets/dm-sans.woff2",
  "./assets/aro.svg",
  "./js/tema.js?v=2.1.0",
  "./css/identidad.css?v=2.1.0",
  "./assets/icono-192.png?v=1.0.0",
  "./assets/icono-512.png?v=1.0.0",
  "./css/styles.css?v=2.1.0",
  "./css/taller.css?v=2.1.0",
  "./css/control.css?v=2.1.0",
  "./css/gestion.css?v=2.1.0",
  "./css/economia.css?v=2.1.0",
  "./js/servicios-orden.js?v=2.1.0",
  "./js/lote-orden.js?v=2.1.0",
  "./js/modo.js?v=2.1.0",
  "./js/nube.js?v=2.1.0",
  "./js/practica.js?v=2.1.0",
  "./js/dispositivo.js?v=2.1.0",
  "./js/situacion.js?v=2.1.0",
  "./js/admin.js?v=2.1.0",
  "./js/anual.js?v=2.1.0",
  "./js/anulaciones.js?v=2.1.0",
  "./js/app.js?v=2.1.0",
  "./css/jornadas.css?v=2.1.0",
  "./js/consulta.js?v=2.1.0",
  "./js/jornadas.js?v=2.1.0",
  "./js/historial-caja.js?v=2.1.0",
  "./js/diario.js?v=2.1.0",
  "./js/arqueo.js?v=2.1.0",
  "./js/buscador.js?v=2.1.0",
  "./js/cierres.js?v=2.1.0",
  "./js/copias.js?v=2.1.0",
  "./js/recuperacion.js?v=2.1.0",
  "./js/correcciones.js?v=2.1.0",
  "./js/detalle-mes.js?v=2.1.0",
  "./js/dialogo.js?v=2.1.0",
  "./js/fiados.js?v=2.1.0",
  "./js/finanzas.js?v=2.1.0",
  "./js/firebase.js?v=2.1.0",
  "./js/flujos.js?v=2.1.0",
  "./js/gestion-datos.js?v=2.1.0",
  "./js/ilustraciones.js?v=2.1.0",
  "./js/negocio.js?v=2.1.0",
  "./js/operacion.js?v=2.1.0",
  "./js/orden-datos.js?v=2.1.0",
  "./js/orden-modelo.js?v=2.1.0",
  "./js/ordenes.js?v=2.1.0",
  "./js/pendientes.js?v=2.1.0",
  "./js/periodos.js?v=2.1.0",
  "./js/registros.js?v=2.1.0",
  "./js/secuencia.js?v=2.1.0",
  "./js/state.js?v=2.1.0",
  "./js/tarifas.js?v=2.1.0",
  "./js/tesoreria.js?v=2.1.0",
  "./js/utils.js?v=2.1.0",
  "./js/vistas.js?v=2.1.0"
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
    version:'2.1.0', resumen:'Inspección de ingreso disponible solo en modo de práctica.'
  });
  if(e.data==='activar-version') e.waitUntil(self.skipWaiting());
});
