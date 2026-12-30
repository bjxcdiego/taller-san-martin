import { colores, tipos, ilustracion } from './vehiculos.mjs';
import { ejemplos } from './ejemplos.mjs';
import { contenido } from './ficha.mjs';

const el=id=>document.getElementById(id);
const selector=el('selector'), aviso=el('aviso'), ejemplo=el('ejemplo');
let datos;
function mostrar(){
  const vista=contenido(datos);
  el('folio').textContent=vista.folio;
  el('ficha').innerHTML=vista.html;
  el('personalizar').style.setProperty('--pintura',colores[datos.color]);
}
function elegir(){
  datos={...ejemplos[ejemplo.selectedIndex]};
  mostrar();
}
ejemplos.forEach((d,i)=>ejemplo.add(new Option(d.ejemplo,i)));
ejemplo.onchange=elegir;

function opciones(id,items,swatch){
  for(const [key,value] of Object.entries(items)){
    const label=document.createElement('label'),input=document.createElement('input');
    input.type='radio'; input.name=id; input.value=key;
    input.setAttribute('aria-label',swatch?key:value);
    const cara=document.createElement('span');
    if(swatch)cara.style.background=value;
    else cara.textContent=value;
    label.append(input,cara);
    el(id).append(label);
  }
}
opciones('tipos',tipos,false);
opciones('colores',colores,true);
function actual(){
  return {tipo:el('tipos').querySelector(':checked').value,color:el('colores').querySelector(':checked').value};
}
function miniatura(){
  const {tipo,color}=actual();
  selector.querySelector('.miniatura').innerHTML=ilustracion(tipo,color);
  el('tono').textContent=color;
}
function cargar(d){
  for(const [id,key] of [['tipos','tipo'],['colores','color']])
    el(id).querySelector('input[value="'+d[key]+'"]').checked=true;
  miniatura();
}
selector.onchange=miniatura;
el('personalizar').onclick=()=>{cargar(datos);selector.showModal()};
selector.querySelector('.cerrar').onclick=()=>selector.close();
el('restablecer').onclick=()=>cargar(ejemplos[ejemplo.selectedIndex]);
el('aplicar').onclick=()=>{datos={...datos,...actual()};mostrar();selector.close()};

const destinos={
  whatsapp:['WhatsApp','Abriría el chat del taller con una consulta sobre la ficha. Tú decides si envías el mensaje.'],
  maps:['Google Maps','Abriría la ruta al taller en Google Maps.'],
  waze:['Waze','Abriría la navegación hasta la entrada del taller.'],
  facebook:['Facebook','Abriría la página oficial del taller.'],
  resena:['Reseña en Google','Abriría el formulario de reseñas del taller en Google.'],
  recomendar:['Recomendación en Facebook','Abriría las recomendaciones del taller en Facebook si están habilitadas.']
};
el('ficha').onclick=e=>{
  const id=e.target.closest('[data-accion]')?.dataset.accion;
  if(!id)return;
  if(id==='pdf'){window.print();return}
  const [titulo,descripcion]=destinos[id];
  el('titulo-aviso').textContent=titulo;
  aviso.querySelector('p').textContent=descripcion+' Esta prueba no abre cuentas reales.';
  aviso.showModal();
};
elegir();
