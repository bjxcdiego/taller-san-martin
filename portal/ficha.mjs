import { enlacesTaller } from './contacto.mjs';
import { ilustracion } from './vehiculos.mjs';
import { icono } from './iconos.mjs';

// Solo se reciben campos de una ficha para el cliente. Los textos se escapan antes de insertarlos.
const entidades={'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'};
const txt=v=>String(v??'').trim().replace(/[&<>"']/g,c=>entidades[c]);
const lista=v=>Array.isArray(v)?v:[];
const km=n=>Number.isSafeInteger(n)&&n>=0?n.toLocaleString('es-GT')+' km':'';
export function fecha(d,corta=false){
  if(!/^\d{4}-\d\d-\d\d$/.test(d))return '';
  const f=new Date(d+'T12:00:00Z');
  if(!Number.isFinite(+f)||f.toISOString().slice(0,10)!==d)return '';
  const mes=f.toLocaleString('es-GT',{timeZone:'UTC',month:corta?'short':'long'}).replace('.','');
  return [f.getUTCDate(),mes,f.getUTCFullYear()].join(corta?' ':' de ');
}
function seguimiento(proximo){
  const distancia=km(proximo?.kilometraje),dia=fecha(proximo?.fecha);
  if(!distancia&&!dia)return '';
  return `<section class="cita"><h2>${icono('calendar')}${txt(proximo.titulo)||'Próximo servicio'}</h2>
    <strong>${distancia||dia}</strong>${distancia&&dia?'<p>O el '+dia+', lo que ocurra primero.</p>':''}</section>`;
}
function detalle(datos){
  const trabajos=lista(datos.trabajos).filter(x=>txt(x?.titulo));
  const partes=lista(datos.repuestos).filter(x=>txt(x?.nombre));
  const notas=lista(datos.recomendaciones).filter(n=>typeof n==='string'&&txt(n));
  return `<section class="trabajos"><h2>Trabajos realizados</h2>
    ${trabajos.map(x=>`<div class="linea"><span class="hecho">${icono('check')}</span><div><b>${txt(x.titulo)}</b>${txt(x.detalle)?'<p>'+txt(x.detalle)+'</p>':''}</div></div>`).join('')}
    ${partes.length?`<div class="piezas"><h3>${icono('pieza')}Repuestos utilizados</h3>
      ${partes.map(x=>`<div class="pieza"><span>${txt(x.nombre)}${txt(x.referencia)?' <small>· '+txt(x.referencia)+'</small>':''}</span>
      ${Number.isSafeInteger(x.cantidad)&&x.cantidad>0?'<b>× '+x.cantidad+'</b>':''}</div>`).join('')}</div>`:''}
    </section>
    ${seguimiento(datos.proximo)}
    ${notas.length?`<section class="notas"><h2>${icono('nota')}Recomendaciones</h2>${notas.map(n=>'<p>'+txt(n)+'</p>').join('')}</section>`:''}`;
}
export function paisaje(){
  return `<svg class="paisaje" aria-hidden="true" viewBox="0 0 660 300" preserveAspectRatio="none">
    <defs><linearGradient id="sol" x2="0" y2="1"><stop stop-color="#ff9f4c"/><stop offset="1" stop-color="#ff5d00"/></linearGradient></defs>
    <circle cx="473" cy="128" r="94" fill="url(#sol)"/>
    <circle cx="473" cy="128" r="108" fill="none" stroke="#ffffff50"/>
    <path d="M0 194L90 143L117 150L172 126L242 142L305 96L321 88L349 109L367 117L387 136L403 142L428 164L516 141L547 127L570 123L612 95L660 113V300H0Z" fill="#37647a"/>
    <path d="M0 176L68 157L112 172L268 93L283 86L312 56L341 55L367 79L448 138L474 169L533 165L615 122L660 135V300H0Z" fill="#21536a"/>
    <path d="M341 55L326 58L352 103L347 101L392 146L383 133L433 153L368 80Z" fill="#427188"/>
    <path d="M0 202L85 180L126 185L227 142L275 161L352 146L438 185L522 162L578 135L660 109V300H0Z" fill="#113f56"/>
    <path d="M0 210L252 185L397 201L660 169V300H0Z" fill="#0a3349"/>
    <path d="M0 238L660 220V300H0Z" fill="#1b465a"/>
    <path d="M0 245L660 231M0 248L660 234" stroke="#d3eaf533"/>
    <path d="M17 282L168 278M347 274L511 270M603 268L660 266" stroke="#afccda77" stroke-width="4"/>
  </svg>`;
}
export function contacto(numero,simular=false){
  const enlaces=enlacesTaller(numero);
  function acceso(id,icon,nombre){
    const interior=icono(icon)+nombre;
    if(simular)return `<button type="button" data-accion="${id}">${interior}</button>`;
    return `<a href="${txt(enlaces[id])}" data-accion="${id}" target="_blank" rel="noopener noreferrer" referrerpolicy="no-referrer">${interior}</a>`;
  }
  return `<section class="contacto externos" aria-label="Contacto y ubicación">
    <h2>Contacto y ubicación</h2>
    ${acceso('whatsapp','whats','Escribir por WhatsApp')}
    <div class="rutas">${acceso('maps','maps','Google Maps')}${acceso('waze','waze','Waze')}</div>
    ${enlaces.resena?acceso('resena','google','Dejar una reseña en Google'):''}
  </section>`;
}
export function contenido(datos,{acciones=true}={}){
  const placa=/^[A-Z]{3}$/.test(datos.placaFinal)?'P••• '+datos.placaFinal:'';
  const modelo=Number.isInteger(datos.modelo)?datos.modelo:'';
  const identidad=[modelo,placa].filter(Boolean).join(' <span>·</span> ');
  const numero=txt(datos.numero),dia=fecha(datos.fecha,true);
  const titulo=txt(datos.vehiculo)||'Vehículo';
  return {
    folio:[dia,numero?'N.º '+numero:''].filter(Boolean).join(' · '),
    html:`<div class="portada">
      <div class="escena">${paisaje()}${datos.mostrarIlustracion===false?"":ilustracion(datos.tipo,datos.color)}</div>
      <div class="datos"><div class="etiqueta">Vehículo atendido</div><h1>${titulo}</h1>
      ${identidad?'<div class="modelo">'+identidad+'</div>':''}
      ${km(datos.kilometraje)?'<div class="km">'+icono('odo')+km(datos.kilometraje)+'</div>':''}</div>
    </div>
    <div class="columnas"><div class="grupo">${detalle(datos)}
      ${acciones?`<button class="principal guardar" data-accion="pdf">${icono('down')}Guardar en PDF</button>` : ''}
      </div>${acciones?`<div class="grupo externos">${contacto(datos.numero,true)}</div>`:''}</div>`
  };
}

export {txt as esc};
