// Página aislada de la sesión, caché y dependencias de la aplicación interna.
import { enlaceCliente } from './ruta.mjs';
import { identificador, abrir, duracion } from './sobre.mjs';
import { descargar } from './descarga.mjs';
import { icono } from './iconos.mjs';
import { contenido, contacto } from './ficha.mjs';
const raiz='https://firestore.googleapis.com/v1/projects/taller-san-martin/databases/(default)/documents/fichasPublicas/';
const estado=document.querySelector('#estado'),articulo=document.querySelector('#ficha');
const pie=document.querySelector('footer'),folio=document.querySelector('#folio');
const boton=estado.querySelector('button');
let intento=0,peticion,temporizador;
function limpiar(){
  intento++;peticion?.abort();clearTimeout(temporizador);
  articulo.replaceChildren();folio.textContent='';pie.hidden=true;pie.textContent='';
}
function aviso(titulo,mensaje='',reintentar=false){
  estado.hidden=false;
  estado.querySelector('h1').textContent=titulo;
  estado.querySelector('p').textContent=mensaje;
  boton.hidden=!reintentar;
}
function inactivo(){
  aviso('Ficha no disponible','El enlace venció, fue desactivado o está incompleto. Pide un nuevo enlace al taller.');
}
async function cargar(){
  limpiar();
  const turno=intento,clave=location.hash.slice(1);
  if(!clave)return inactivo();
  if(!crypto.subtle)return aviso('Navegador incompatible','Abre el enlace en un navegador actualizado.');
  aviso('Consultando tu ficha…');
  let id;
  try{id=await identificador(clave)}catch{if(turno===intento)inactivo();return}
  if(turno!==intento)return;
  const controlador=peticion=new AbortController();
  const limite=setTimeout(()=>controlador.abort(),15000);
  try{
    const respuesta=await fetch(raiz+id,{cache:'no-store',credentials:'omit',referrerPolicy:'no-referrer',signal:controlador.signal});
    if(turno!==intento)return;
    if([400,401,403,404].includes(respuesta.status))return inactivo();
    if(!respuesta.ok)throw Error('Conexión');
    const {fields}=await respuesta.json();
    if(turno!==intento)return;
    const vence=Date.parse(fields.creado.timestampValue)+duracion;
    const ahora=Date.parse(respuesta.headers.get('date'))||Date.now();
    if(!Number.isFinite(vence)||vence<=ahora)return inactivo();
    let datos;
    try{datos=await abrir(clave,{v:Number(fields.v.integerValue),iv:fields.iv.stringValue,texto:fields.texto.stringValue})}
    catch{if(turno===intento)inactivo();return}
    if(turno!==intento)return;
    const vista=contenido(datos,{acciones:false});
    folio.textContent=vista.folio;
    articulo.innerHTML=vista.html;
    const fechaFin=new Date(vence).toLocaleDateString('es-GT',{timeZone:'America/Guatemala',dateStyle:'long'});
    const url=enlaceCliente(clave);
    articulo.insertAdjacentHTML('beforeend',`<button type="button" class="principal guardar" id="descargar">${icono('down')}Descargar PDF</button>
      <p role="status" id="mensaje-pdf" class="guardar"></p>${contacto(datos.numero)}`);
    const guardar=articulo.querySelector('#descargar'),mensaje=articulo.querySelector('#mensaje-pdf');
    guardar.onclick=()=>descargar(guardar,datos,{logo:document.querySelector('header img'),url,vence:fechaFin},texto=>mensaje.textContent=texto);
    pie.textContent='Enlace válido hasta el '+fechaFin+' · Comparte esta ficha solo con personas de confianza.';
    pie.hidden=false;
    estado.hidden=true;
    // setTimeout admite un máximo de unos 24 días.
    temporizador=setTimeout(cargar,Math.min(vence-ahora,2_000_000_000));
  }catch{
    if(turno===intento)aviso('No pudimos abrir tu ficha','Revisa tu conexión e inténtalo de nuevo.',true);
  }finally{clearTimeout(limite)}
}
boton.onclick=cargar;
addEventListener('hashchange',cargar);
addEventListener('pagehide',limpiar);
addEventListener('pageshow',e=>{if(e.persisted)cargar()});
document.addEventListener('visibilitychange',()=>{if(!document.hidden)cargar()});
cargar();
