import { practica } from './modo.js';
const porId=id=>document.getElementById(id);

function instalacion() {
  const boton=porId('instalar'),guia=porId('pasos-instalar');
  const instalada=matchMedia('(display-mode: standalone)');
  let oferta;
  function mostrar() {
    boton.hidden=instalada.matches||!!navigator.standalone;
    guia.hidden=true;
  }
  mostrar();
  instalada.addEventListener('change',mostrar);
  window.addEventListener('beforeinstallprompt',e=>{
    e.preventDefault();
    oferta=e;
    mostrar();
  });
  window.addEventListener('appinstalled',()=>{boton.hidden=guia.hidden=true;oferta=null;});
  boton.onclick=async()=>{
    if(oferta) {
      const solicitud=oferta;
      oferta=null;
      try { await solicitud.prompt(); await solicitud.userChoice; return; } catch {}
    }
    guia.textContent='Abre el menú del navegador y busca «Instalar aplicación» o «Añadir a pantalla de inicio».';
    guia.hidden=false;
  };
}

function actualizaciones() {
  if(!('serviceWorker' in navigator)) return;
  const sw=navigator.serviceWorker;
  const aviso=porId('nueva-version');
  let solicitado=false;
  porId('posponer').onclick=()=>{aviso.hidden=true;};
  sw.addEventListener('controllerchange',()=>{if(solicitado) location.reload();});
  async function registrar() {
    try {
      const registro=await sw.register('./sw.js');
      function disponible() {
        const nueva=registro.waiting;
        if(!sw.controller || !nueva) return;
        aviso.hidden=false;
        const canal=new MessageChannel();
        canal.port1.onmessage=({data})=>{
          if(nueva===registro.waiting && data?.version && data.resumen)
            porId('resumen-version').textContent='Versión '+data.version+' · '+data.resumen;
          canal.port1.close();
        };
        nueva.postMessage('consultar-version',[canal.port2]);
      }
      disponible();
      function verInstalacion() {
        const instalando=registro.installing;
        instalando?.addEventListener('statechange',()=>{if(instalando.state==='installed') disponible();});
      }
      verInstalacion();
      registro.addEventListener('updatefound',verInstalacion);
      porId('actualizar-app').onclick=()=>{
        if(!confirm('Se recargará la página. Termina de guardar tus cambios antes de continuar. ¿Actualizar ahora?')) return;
        if(!registro.waiting) return location.reload();
        solicitado=true;
        registro.waiting.postMessage('activar-version');
      };
      let ultima=Date.now();
      document.addEventListener('visibilitychange',()=>{
        if(!document.hidden && navigator.onLine && Date.now()-ultima>3600000) {
          ultima=Date.now();
          registro.update().then(disponible).catch(()=>{});
        }
      });
    } catch {console.warn('Inicio sin conexión no disponible.');}
  }
  if(document.readyState==='complete') registrar();
  else window.addEventListener('load',registrar,{once:true});
}

if(practica) {
  document.documentElement.classList.add('es-practica');
  document.title='Práctica · Taller San Martín';
  porId('practicando').hidden=false;
  document.querySelector('#cuenta .resumen-cambios').textContent='Los enlaces son simulados. Al recargar o salir se descartan los ejemplos y borradores.';
  porId('instalar').hidden=porId('abrir-practica').hidden=porId('btn-logout-desk').hidden=true;
  porId('salir-practica').onclick=()=>location.replace('./');
  porId('cuenta-salir').textContent='Salir de la práctica';
} else {
  porId('abrir-practica').onclick=()=>{
    if(confirm('Se abrirá una práctica con datos ficticios. Guarda antes cualquier formulario abierto. Los ejemplos se descartan al salir o recargar. ¿Entrar?'))
      location.assign('./?practica=1');
  };
  instalacion();
  actualizaciones();
}
