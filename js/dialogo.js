import { esc } from './utils.js';
import { Aviso } from './orden-modelo.js';

export function ventana(titulo,contenido) {
  let d = document.getElementById('orden-modal');
  if (!d) {
    d=document.createElement('dialog');
    d.id='orden-modal';
    d.className='ot-modal';
    d.setAttribute('aria-labelledby','ot-titulo');
    document.body.appendChild(d);
    d.onclose=()=>d.remove();
    d.oncancel=e=>{ if(d.getAttribute('aria-busy')==='true') e.preventDefault(); };
  }
  d.innerHTML=`<div class="ot-cab"><h2 id="ot-titulo">${esc(titulo)}</h2>
    <button class="btn-ghost-sm" aria-label="Cerrar">✕</button></div>
    <div role="alert" class="alert-err" hidden></div>${contenido}`;
  d.querySelector('[aria-label="Cerrar"]').onclick=()=>d.close();
  if(!d.open) d.showModal();
  d.scrollTop=0;
  return d;
}

export function enviar(d,operacion,despues) {
  d.querySelector('form').onsubmit=async e=>{
    e.preventDefault();
    if(d.getAttribute('aria-busy')==='true') return;
    const datos=Object.fromEntries(new FormData(e.target));
    const botones=d.querySelectorAll('button');
    botones.forEach(b=>b.disabled=true);
    d.setAttribute('aria-busy','true');
    try {
      const guardada = await operacion(datos);
      if(d.isConnected) despues(guardada);
    } catch(error) {
      const aviso=d.querySelector('[role="alert"]');
      aviso.hidden=false;
      aviso.textContent=error instanceof Aviso?error.message:
        error.code==='permission-denied'?'Firebase denegó el cambio. Revisa los permisos de esta cuenta.':
        'No se pudo guardar. Revisa la conexión y los permisos de tu cuenta.';
      d.scrollTop=0;
    } finally {
      botones.forEach(b=>b.disabled=false);
      d.removeAttribute('aria-busy');
    }
  };
}
