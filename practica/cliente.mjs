import {dinero,etiqueta,lineaImporte,resumenImportes,leerHuella,resultadoPDF} from '../js/comprobante.js';
import {guardarArchivo} from '../portal/qr.mjs';
import {etapas} from '../js/seguimiento-modelo.js';
import {lados,clases} from '../js/inspeccion-modelo.js';
import {dibujar} from '../js/inspeccion-vistas.js';
import {ilustracion} from '../portal/vehiculos.mjs';
import {paisaje,contacto,fecha} from '../portal/ficha.mjs';
import {icono} from '../portal/iconos.mjs';
import {esc} from '../js/utils.js';
const q=s=>document.querySelector(s);
const ficha=q('article'),estado=q('#resultado');
const momento=(t,largo=false)=>new Date(t).toLocaleString('es-GT',{timeZone:'America/Guatemala',dateStyle:largo?'long':'medium',timeStyle:'short'});
const real=document.documentElement.hasAttribute('data-remoto');
let remoto,conexion=0;
let canal,limite,espera,anterior;
const pendientes=new Map();
function pedirAlTaller(tipo,huella){
  if(real)return remoto.pedir(tipo,huella);
  const solicitud=crypto.randomUUID();
  return new Promise((resolve,reject)=>{
    if(!canal)return reject();
    const reloj=setTimeout(()=>{pendientes.delete(solicitud);reject()},30000);
    pendientes.set(solicitud,d=>{
      clearTimeout(reloj);pendientes.delete(solicitud);
      if(d.error)reject();else resolve(d);
    });
    canal.postMessage({solicitud,tipo,huella});
  });
}
function verificar(div){
  div.innerHTML='<label class="verifica">Verificar PDF<input type="file" accept="application/pdf,.pdf"></label><p role="status"></p>';
  const salida=div.querySelector('p');
  div.querySelector('input').onchange=async e=>{
    const input=e.target,file=input.files[0];if(!file)return;
    input.disabled=true;salida.textContent='Verificando…';
    try{
      const huella=await leerHuella(file);
      const {registro}=await pedirAlTaller('verificar',huella);
      salida.textContent=resultadoPDF(registro);
    }catch(err){salida.textContent=err?.message||'Comprueba que la práctica del taller siga abierta.'}
    finally{input.value='';input.disabled=false}
  };
}
function recibo(r){
  if(!r)return '';
  const linea=(n,v,clase='')=>'<div class="importe '+clase+'"><span>'+esc(n)+'</span><b>'+dinero(v)+'</b></div>';
  return `<section class="recibo"><h2>Comprobante de servicio</h2>
    <small>Publicado · ${momento(r.fecha)}</small>
    ${r.servicios.map(s=>`<div class="servicio"><h3>${esc(etiqueta(s))}</h3>
      ${linea(...lineaImporte(s))}
      ${s.piezas.map(p=>linea(p.nombre,p.monto)).join('')}</div>`).join('')}
    <div class="sumas">${resumenImportes(r).map(([n,v],i)=>linea(n,v,['','','total','','saldo'][i])).join('')}</div>
  </section>`;
}
function ocultar(mensaje){
  clearTimeout(limite);clearTimeout(espera);anterior=null;
  ficha.replaceChildren();ficha.hidden=true;q('#folio').textContent='';
  estado.hidden=false;estado.textContent=mensaje;
}
function caducar(vence){
  clearTimeout(limite);
  const falta=vence-Date.now();
  if(falta<=0){ocultar('El enlace de esta ficha venció.');return true}
  limite=setTimeout(()=>{if(caducar(vence)&&canal)pedir()},Math.min(falta,2000000000));
  return false;
}
function recepcion(i){
  if(!i)return '';
  return `<section class="recepcion"><h2>Inspección de ingreso</h2><small>${momento(i.fecha)}</small>
    ${i.resultado?'<p>'+esc(i.resultado)+'</p>':''}
    ${i.marcas.map((m,n)=>`<details data-marca="${n}">
      <summary><span class="num">${n+1}</span><span><b>${clases[m.t]}</b> · ${lados[m.v]}
      ${m.anexo?'<small>Anexo · '+momento(m.fecha)+'</small>':''}</span>
      ${m.foto?'<img alt="Ver foto" src="'+esc(m.foto)+'">':''}</summary>
      ${m.detalle?'<p>'+esc(m.detalle)+'</p>':''}
      <div class="ubicacion"></div></details>`).join('')}</section>`;
}
function mostrar(d){
  clearTimeout(espera);
  if(d.situacion!=='Activo'){
    const vencio=d.situacion==='Vencido';
    ocultar(vencio?'El enlace de esta ficha venció.':'Este enlace ya no está activo.');
    if(vencio){
      const div=document.createElement('div');estado.append(div);verificar(div);
    }else{canal?.close();canal=null}
    return;
  }
  if(caducar(d.vence))return;
  if(anterior===JSON.stringify(d))return;
  anterior=JSON.stringify(d);
  const abiertos=[...document.querySelectorAll('details[open]')].map(x=>x.dataset.marca);
  const [paso,nombre]=etapas[d.estado],eventos=[...d.eventos].reverse(),ultimo=eventos[0];
  const modelo=d.tipo||'sedan';
  estado.hidden=true;ficha.hidden=false;
  q('#folio').textContent=[fecha(d.fecha,true),d.numero].filter(Boolean).join(' · ');
  ficha.innerHTML=`<div class="portada">
    <div class="escena">${paisaje()}${ilustracion(modelo,d.color)}</div>
    <div class="datos"><div class="etiqueta">Tu vehículo</div><h1>${esc(d.vehiculo)}</h1></div>
    </div>
    <section class="progreso"><div><div aria-live="polite"><span>Seguimiento · ${paso}/4</span><h2>${nombre}</h2></div>
      <button class="guardar" aria-label="Descargar PDF">${icono('down')} PDF</button></div>
      <div class="tramo" aria-hidden="true">${[1,2,3,4].map(n=>'<i class="'+(n<=paso?'lleno':'')+'"></i>').join('')}</div>
      <div class="piepdf"><small>Actualizado · ${momento(ultimo.fecha)}</small><div data-validar></div></div>
      <p role="status" id="estado-pdf"></p></section>
    <div class="columnas"><div class="grupo">
      ${recibo(d.comprobante)}<section class="historial"><h2>Avances</h2>
      ${eventos.map((e,i)=>`<div class="evento" ${i>1?'hidden':''}><b>${etapas[e.estado][1]}</b><small>${momento(e.fecha)}</small>
      ${e.texto?'<p>'+esc(e.texto)+'</p>':''}</div>`).join('')}
      ${eventos.length>2?'<button class="externos" data-mas>Ver historial completo</button>':''}
      </section>
      ${recepcion(d.inspeccion)}</div>
      <div class="grupo">${contacto(d.numero,!real)}
      <section class="vigencia"><h3>Disponible durante 45 días</h3>
        <p>El enlace vence el ${momento(d.vence,true).replace(/\.$/,'')}. Guarda el PDF para conservar una copia.</p></section></div></div>`;
  for(const det of ficha.querySelectorAll('details')){
    const n=Number(det.dataset.marca),m=d.inspeccion.marcas[n];
    const llenar=()=>{
      const zona=det.querySelector('.ubicacion');
      if(zona.childElementCount)return;
      const svg=dibujar(m.v,modelo,d.color).replaceAll('insp-','marca'+n+'-');
      zona.innerHTML=`<div class="silueta">${svg}<span class="num" style="left:${Number(m.x)}%;top:${Number(m.y)}%">${n+1}</span></div>
        ${m.foto?'<img src="'+esc(m.foto)+'" alt="Detalle del daño '+(n+1)+'">':''}`;
    };
    det.ontoggle=()=>{if(det.open)llenar()};
    if(abiertos.includes(det.dataset.marca)){det.open=true;llenar()}
    det.preparar=llenar;
  }
  const mas=q('[data-mas]');
  if(mas)mas.onclick=()=>{
    const expandir=!!q('.evento[hidden]');
    ficha.querySelectorAll('.evento').forEach((e,n)=>e.hidden=n>1&&!expandir);
    mas.textContent=expandir?'Mostrar menos':'Ver historial completo';
  };
  verificar(q('[data-validar]'));
  q('.guardar').onclick=async e=>{
    const b=e.currentTarget,etiqueta=b.innerHTML,aviso=q('#estado-pdf');
    aviso.textContent='Preparando PDF…';b.disabled=true;
    try{
      const {bytes,nombre}=await pedirAlTaller('pdf');
      if(!b.isConnected||Date.now()>=d.vence)return;
      guardarArchivo(new Blob([bytes],{type:'application/pdf'}),nombre);
      aviso.textContent='PDF generado · '+nombre;
    }catch{aviso.textContent=real?'No se pudo descargar. Actualiza la ficha e inténtalo de nuevo.':'No se pudo generar la copia. Mantén abierta la práctica e inténtalo de nuevo.'}
    finally{b.disabled=false;b.innerHTML=etiqueta}
  };
  if(real)return;
  const contactoDemo=q('.contacto');
  const aviso=document.createElement('p');aviso.setAttribute('role','status');contactoDemo.append(aviso);
  contactoDemo.onclick=e=>{
    const boton=e.target.closest('button');
    if(boton)aviso.textContent='Práctica · '+boton.textContent.trim();
  };
}
window.onbeforeprint=()=>{
  for(const det of ficha.querySelectorAll('details')){
    det.antes=det.open;det.preparar();det.open=true;
  }
};
window.onafterprint=()=>{for(const det of ficha.querySelectorAll('details'))det.open=det.antes};
function pedir(){
  clearTimeout(espera);
  canal.postMessage('consultar');
  espera=setTimeout(()=>ocultar('Ficha de práctica sin conexión. Ábrela desde la orden en el mismo navegador.'),6000);
}
async function conectar(){
  if(real){
    const turno=++conexion;remoto?.cerrar();ocultar('Consultando tu ficha…');
    try{
      const {conectarPortal}=await import('./remoto.mjs');
      if(turno===conexion)remoto=conectarPortal(mostrar,ocultar);
    }catch{ocultar('Revisa tu conexión y vuelve a abrir el enlace.')}
    return;
  }
  canal?.close();ocultar('Consultando tu ficha…');
  const clave=location.hash.slice(1);
  if(!/^[\da-f-]{36}$/.test(clave)||!window.BroadcastChannel)return ocultar('Abre la ficha desde la orden de práctica.');
  canal=new BroadcastChannel('tsm-practica-'+clave);
  canal.onmessage=({data})=>{
    if(data?.situacion)mostrar(data);
    else if(data?.solicitud)pendientes.get(data.solicitud)?.(data);
  };
  pedir();
}
window.onhashchange=conectar;
window.onpagehide=()=>{conexion++;remoto?.cerrar();canal?.close();canal=null;ocultar(real?'Consultando tu ficha…':'Ficha de práctica')};
window.onpageshow=e=>{if(e.persisted)conectar()};
document.addEventListener('visibilitychange',()=>{if(!real&&!document.hidden&&canal&&anterior)pedir()});
conectar();
