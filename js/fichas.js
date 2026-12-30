import { esc, toast, dmy } from './utils.js';
import { S } from './state.js';
import { practica } from './modo.js';
import { ventana } from './dialogo.js';
import { iniciarFicha, datosPublicos, sugerirTipo, huellaFuente, clavePlaca } from './ficha-modelo.js';
import { aspecto, buscar, fuente, guardarBorrador, quitarBorrador, borradores } from './ficha-almacen.js';
import { ilustracion, colores, tipos } from '../portal/vehiculos.mjs';
import { contenido } from '../portal/ficha.mjs';

const aviso=practica?'Práctica · Los borradores se descartan al recargar.':'Borradores de esta cuenta en este dispositivo.';
const botones=(izq,der)=>`<div class="fc-pie"><button type="button" class="btn-ghost" data-atras>${izq}</button><button class="btn-primary" data-avanzar>${der}</button></div>`;
const btn=(texto,atributo)=>`<button type="button" class="btn-ghost-sm" ${atributo}>${texto}</button>`;
const sinAlmacen='No se pudo acceder a los borradores. Revisa el almacenamiento del navegador.';

export function gestionarFichas(){
  let lista;
  try {lista=borradores()} catch {return toast(sinAlmacen)}
  const d=ventana('Mis fichas',`<p class="muted-sm">${aviso}</p>
    ${lista.map(({datos:f,vigente},i)=>`<div class="fc-item">
    <b>${esc(f.numero)} · ${esc(f.vehiculo||'Vehículo')}</b>
    <small>${esc(dmy(f.fecha))} · ${vigente?'Borrador':'El original cambió o ya no está disponible'}</small>
    <div>${vigente?btn('Abrir','data-abrir="'+i+'"'):''}${btn('Quitar borrador','data-quitar="'+i+'"')}</div>
    </div>`).join('')||'<p>Aún no hay borradores. Abre «Ficha de servicio» en un trabajo o una orden lista o entregada.</p>'}`);
  d.querySelectorAll('[data-abrir]').forEach(b=>b.onclick=()=>{
    const item=lista[b.dataset.abrir];
    abrirFicha(item.original,item.orden,gestionarFichas);
  });
  d.querySelectorAll('[data-quitar]').forEach(b=>b.onclick=()=>{
    if(!confirm('¿Quitar este borrador del dispositivo? El trabajo original se conserva.'))return;
    const item=lista[b.dataset.quitar];
    try{quitarBorrador(item.id,item.orden);gestionarFichas()}catch{toast(sinAlmacen)}
  });
}

function pieza(p={}){
  return `<div class="fc-pieza"><label>Repuesto<input required maxlength="90" value="${esc(p.nombre)}"></label>
  <label>Cant.<input type="number" inputmode="numeric" min="1" max="999" required value="${esc(p.cantidad??1)}"></label>
  <button type="button" class="btn-ghost-sm" aria-label="Quitar repuesto">×</button></div>`;
}
function detalle(t,i){
  return `<div class="fc-linea"><label><input type="checkbox" ${t.visible===false?'':'checked'}> Incluir trabajo ${i+1}</label>
    <input aria-label="Trabajo ${i+1}" value="${esc(t.titulo)}" required maxlength="160">
    <input aria-label="Detalle ${i+1}" maxlength="240" value="${esc(t.detalle)}" placeholder="Detalle para el cliente (opcional)"></div>`;
}
export function abrirFicha(original,orden=false,volver){
  const d=fuente(original.id,orden);
  if(!d)return toast('Este trabajo ya no está disponible.');
  const base=huellaFuente(d,orden),uid=S.user.uid;
  const vigente=()=>{
    const hoy=fuente(d.id,orden);
    return uid===S.user?.uid&&hoy&&huellaFuente(hoy,orden)===base;
  };
  let anterior={},f,fallo=false;
  try{anterior=aspecto(d.placa);f=buscar(d,orden)}catch{fallo=true}
  const sugerencia=anterior.tipo?'Recordado por placa':'Sugerencia por modelo';
  f??=iniciarFicha(d,orden,anterior);
  function editar(){
    const placa=clavePlaca(d.placa),p=f.proximo||{};
    const dlg=ventana('Ficha de servicio',`<form class="fc-editor">
      <div class="fc-ref">${esc(f.numero)} · ${esc(dmy(f.fecha))}</div>
      <label>Vehículo<input name="vehiculo" maxlength="80" placeholder="Marca, modelo y año (opcional)" value="${esc(f.vehiculo)}"></label>
      <div class="fc-auto">
        <div class="fc-dibujo"></div>
        <div><label>Carrocería<select name="tipo"><option value="">Sin ilustración</option>
        ${Object.entries(tipos).map(([id,n])=>`<option value="${id}" ${id===f.tipo?'selected':''}>${n}</option>`).join('')}</select></label>
        <small class="fc-razon"></small></div>
      </div>
      <fieldset class="fc-pintura"><legend>Color <span></span></legend>
        <div>${Object.entries(colores).map(([id,hex])=>`<label title="${id}"><input type="radio" name="color" aria-label="${id}" value="${id}" ${id===f.color?'checked':''}><span style="background:${hex}"></span></label>`).join('')}</div>
      </fieldset>
      ${/^P\d{3}[A-Z]{3}$/.test(placa)?`<label class="fc-marca"><input type="checkbox" name="placa" ${f.mostrarPlaca?'checked':''}>Mostrar placa parcial · P••• ${placa.slice(-3)}</label>`:''}
      <label>Kilometraje actual (opcional)<input type="number" name="km" inputmode="numeric" min="0" max="9999999" value="${f.kilometraje??''}"></label>
      <div><h3>Trabajos realizados</h3><small>Revisa los textos que verá el cliente. Los importes y las notas internas se omiten.</small></div>
      ${f.trabajos.map(detalle).join('')}
      <details ${f.repuestos.length?'open':''}><summary>Repuestos utilizados</summary>
        <div class="fc-partes">${f.repuestos.map(pieza).join('')}</div>
        ${btn('+ Agregar repuesto','data-agregar')}</details>
      <details ${f.recomendaciones.length||p.kilometraje||p.fecha||p.titulo?'open':''}><summary>Recomendaciones y próxima visita</summary>
        <label>Recomendaciones<textarea name="notas" rows="2" maxlength="600">${esc(f.recomendaciones.join('\n'))}</textarea></label>
        <label>Próximo servicio<input name="proximo" maxlength="90" placeholder="Nombre del servicio (opcional)" value="${esc(p.titulo)}"></label>
        <div class="fc-fechas"><label>Al llegar a (km)<input type="number" name="distancia" inputmode="numeric" min="1" max="9999999" value="${p.kilometraje??''}"></label>
        <label>Fecha sugerida<input type="date" name="fecha" min="${esc(f.fecha)}" value="${esc(p.fecha)}"></label></div>
        <small>Puedes indicar kilómetros, fecha o ambos.</small></details>
      <p class="fc-ayuda">${fallo?sinAlmacen:aviso}</p>
      ${botones('Volver','Vista previa')}</form>`);
    const form=dlg.querySelector('form'),campos=form.elements;
    const alerta=dlg.querySelector('[role=alert]');
    function error(m){alerta.textContent=m;alerta.hidden=false;dlg.scrollTop=0}
    let manual=!!anterior.tipo||f.tipo!==sugerirTipo(f.vehiculo);
    function dibujar(razon){
      const t=campos.tipo.value,c=campos.color.value;
      form.querySelector('.fc-dibujo').innerHTML=t?ilustracion(t,c):'<small>Sin imagen</small>';
      form.querySelector('.fc-pintura').hidden=!t;
      form.querySelector('legend span').textContent=c;
      if(razon!==undefined)form.querySelector('.fc-razon').textContent=t?razon:'Elige el tipo si lo deseas.';
    }
    dibujar(manual&&!anterior.tipo?'Elección manual':sugerencia);
    campos.vehiculo.oninput=()=>{
      if(!manual){campos.tipo.value=sugerirTipo(campos.vehiculo.value);dibujar('Sugerencia por modelo')}
    };
    campos.tipo.onchange=()=>{manual=true;dibujar('Elección manual')};
    campos.color.forEach(r=>r.onchange=()=>dibujar());
    const partes=form.querySelector('.fc-partes');
    partes.onclick=e=>e.target.closest('button')?.closest('.fc-pieza').remove();
    form.querySelector('[data-agregar]').onclick=()=>{
      partes.insertAdjacentHTML('beforeend',pieza());partes.lastElementChild.querySelector('input').focus();
    };
    form.addEventListener('invalid',e=>{const a=e.target.closest('details');if(a)a.open=true},true);
    const lineas=[...form.querySelectorAll('.fc-linea')];
    for(const l of lineas){
      const [check,titulo,info]=l.querySelectorAll('input');
      check.onchange=()=>{titulo.disabled=info.disabled=!check.checked};
      check.onchange();
    }
    form.querySelector('[data-atras]').onclick=()=>volver?volver():dlg.close();
    form.onsubmit=e=>{
      e.preventDefault();
      if(!vigente())return error('Cambió el trabajo original. Cierra la ficha y vuelve a abrirla.');
      const numero=campo=>campo.value===''?null:campo.valueAsNumber;
      const kilometraje=numero(campos.km),distancia=numero(campos.distancia);
      if(distancia&&distancia<=kilometraje)return error('El próximo kilometraje debe ser mayor al actual.');
      if(campos.proximo.value.trim()&&!distancia&&!campos.fecha.value)return error('Indica fecha o kilometraje del próximo servicio.');
      const trabajos=lineas.map(l=>{
        const [a,b,c]=l.querySelectorAll('input');
        return {visible:a.checked,titulo:b.value.trim(),detalle:c.value.trim()};
      });
      if(!trabajos.some(t=>t.visible)||trabajos.some(t=>t.visible&&!t.titulo))return error('Incluye al menos un trabajo y revisa sus títulos.');
      const repuestos=[...partes.children].map(el=>{
        const [n,c]=el.querySelectorAll('input');
        return {nombre:n.value.trim(),cantidad:numero(c)};
      });
      if(repuestos.some(r=>!r.nombre))return error('Escribe el nombre de cada repuesto o quita la fila.');
      f={...f,vehiculo:campos.vehiculo.value.trim(),tipo:campos.tipo.value,color:campos.color.value,
        mostrarPlaca:!!campos.placa?.checked,kilometraje,trabajos,repuestos,
        recomendaciones:campos.notas.value.split('\n').map(t=>t.trim()).filter(Boolean),
        proximo:{titulo:campos.proximo.value.trim(),kilometraje:distancia,fecha:campos.fecha.value}};
      vista();
    };
  }
  function vista(){
    const publico=datosPublicos(f,d),vista=contenido(publico);
    const dlg=ventana('Vista previa',`<div class="fc-preview"><iframe title="Ficha para el cliente" sandbox="allow-same-origin"></iframe>
      <small>Solo vista previa · Sin enlace público</small>${botones('Editar','Guardar borrador')}</div>`);
    const marco=dlg.querySelector('iframe');
    marco.srcdoc=`<!doctype html><html lang="es"><head><meta charset="utf-8"><link rel="stylesheet" href="./portal/portal.css?v=2.0.0-b2">
      <style>body{color-scheme:light}.guardar,.externos button{pointer-events:none}button{opacity:.86}main{padding:12px}</style></head>
      <body><main><header><img alt="Taller San Martín" src="./assets/logo.svg?v=2.0.0-b2">
      <div><b>Ficha de servicio</b><span>${esc(vista.folio)}</span></div></header><article>${vista.html}</article></main></body></html>`;
    dlg.querySelector('[data-atras]').onclick=editar;
    dlg.querySelector('[data-avanzar]').onclick=()=>{
      const a=dlg.querySelector('[role=alert]');
      if(!vigente()){a.hidden=false;a.textContent='La orden o el registro cambió. Vuelve a abrir la ficha.';return}
      try{guardarBorrador(d,orden,f)}catch{a.hidden=false;a.textContent=sinAlmacen;return}
      if(volver)volver();else dlg.close();
      toast('Borrador guardado en Mis fichas');
    };
  }
  editar();
}
