import { esc,q } from './utils.js';

const limpiar=t=>t.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().trim();
export function opcionesServicio(servicios,consulta) {
  const grupos=new Map();
  const palabras=limpiar(consulta).split(/\s+/);
  for(const s of servicios) {
    const texto=limpiar(s.nombre+' '+(s.categoria||''));
    if(s.activo===false || !palabras.every(p=>texto.includes(p))) continue;
    const cat=s.categoria || 'Otros';
    if(!grupos.has(cat)) grupos.set(cat,[]);
    grupos.get(cat).push(s);
  }
  return [...grupos].map(([grupo,items])=>`<h4>${esc(grupo)}</h4>
    ${items.map(s=>`<button type="button" data-elegir="${esc(s.id)}"><span>${esc(s.nombre)}</span>
      <b>${s.rapido?q(s.precioSugerido):'Variable'}</b><i aria-hidden="true">›</i></button>`).join('')}`).join('') ||
    '<p class="muted-sm">Sin coincidencias.</p>';
}

export function buscarServicios(d,servicios,seleccionar) {
  const buscar=d.querySelector('#buscar-servicio');
  const lista=d.querySelector('.servicios-ot');
  buscar.oninput=()=>{
    lista.innerHTML=opcionesServicio(servicios,buscar.value);
    lista.scrollTop=0;
  };
  buscar.onkeydown=e=>{if(e.key==='Enter') {e.preventDefault();lista.querySelector('button')?.focus();}};
  lista.onclick=e=>{
    const b=e.target.closest('[data-elegir]');
    if(b) seleccionar(b.dataset.elegir);
  };
  buscar.oninput();
  buscar.focus();
}
