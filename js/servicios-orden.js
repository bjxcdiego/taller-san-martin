import { serviciosActivos, S } from './state.js';
import { esc, r2, q } from './utils.js';
import { Aviso } from './orden-modelo.js';
import { enviar } from './dialogo.js';
import { buscarServicios } from './buscador.js';
import { prepararLote, guardarLote } from './lote-orden.js';

export const selectorOrden=`
  <section class="seleccion-ot" aria-label="Servicios de la orden">
    <div class="lineas-ot"></div>
    <button type="button" class="agregar-ot">＋ Agregar servicio</button>
    <div class="elegir-ot" hidden>
      <label>Buscar servicio<input id="buscar-servicio" type="search" placeholder="Nombre o categoría" autocomplete="off"></label>
      <div class="servicios-ot"></div>
      <button type="button" class="btn-ghost-sm cancelar-busqueda">Cancelar búsqueda</button>
    </div>
    <div class="suma-ot" aria-live="polite" hidden></div>
  </section>`;

function camposServicio(s) {
  const tarjeta=document.createElement('fieldset');
  tarjeta.className='linea-ot';
  tarjeta.innerHTML=`<legend>${esc(s.nombre)}</legend>
    <div class="ot-par">
      <label>Cantidad<input name="cantidad" type="number" inputmode="numeric" min="1" max="99" required value="1"></label>
      <label>${s.rapido?'Precio unitario':'Importe'} (Q)<input name="importe" type="number"
        inputmode="decimal" min="0.01" max="100000" step="0.01" required
        ${s.rapido?'readonly value="'+esc(s.precioSugerido)+'"':'placeholder="0.00"'}></label>
    </div>
    ${s.rapido?'':`<select name="precio" aria-label="Tipo de precio"><option value="total">Precio total</option>
      <option value="unidad">Precio por unidad</option></select>`}
    <label>Nota${s.pideNota?'':' (opcional)'}<input name="nota" maxlength="200" ${s.pideNota?'required placeholder="Describe el trabajo"':''}></label>
    <div class="acciones-linea"><b></b><button class="btn-ghost-sm cambiar" type="button">Cambiar</button>
      <button class="btn-ghost-sm quitar" type="button">Quitar</button></div>`;
  return tarjeta;
}

export function editarServicios(d, vista, alGuardar) {
  const form=d.querySelector('form');
  const cont=form.querySelector('.seleccion-ot');
  const lista=cont.querySelector('.lineas-ot');
  const panel=cont.querySelector('.elegir-ot');
  const buscar=panel.querySelector('input');
  const agregar=cont.querySelector('.agregar-ot');
  const cancelar=panel.querySelector('.cancelar-busqueda');
  const suma=cont.querySelector('.suma-ot');
  const guardar=form.querySelector('.btn-primary');
  const motivo=form.elements.motivo;
  const servicios=serviciosActivos();
  const seleccion=new Map();
  let reemplazar=null, lote=null;

  function leer(tarjeta) {
    const f=tarjeta.elements;
    const servicio=seleccion.get(tarjeta);
    return {servicio,cantidad:Number(f.cantidad.value),importe:Number(f.importe.value),
      unitario:!!servicio.rapido || f.precio.value==='unidad',nota:f.nota.value.trim()};
  }
  function actualizar() {
    const n=seleccion.size;
    let total=0;
    for(const t of lista.children) {
      const l=leer(t);
      const monto=r2(l.importe*(l.unitario?l.cantidad:1));
      t.querySelector('b').textContent=q(monto);
      total=r2(total+monto);
    }
    agregar.textContent=n?'＋ Agregar otro servicio':'＋ Agregar servicio';
    agregar.hidden=!panel.hidden;
    cancelar.hidden=!!vista && !n;
    suma.hidden=!n;
    suma.textContent=(n===1?'1 servicio':n+' servicios')+' · Total '+q(total);
    guardar.hidden=!panel.hidden || (!!vista && !n);
    if(motivo) {
      motivo.required=!n;
      form.querySelector('.etiqueta-motivo').textContent=n?'Observaciones (opcional)':'Motivo de ingreso';
    }
    guardar.textContent=vista?(n>1?'Guardar '+n+' servicios':'Guardar servicio'):'Crear orden';
  }
  function abrir(t=null) {
    reemplazar=t;
    panel.hidden=false;
    buscar.value='';
    if (!buscar.oninput) buscarServicios(panel,servicios,elegir);
    else buscar.oninput();
    actualizar();
    buscar.focus({preventScroll:true});
    panel.scrollIntoView({block:'nearest'});
  }
  function cerrar() {
    panel.hidden=true;
    reemplazar=null;
    actualizar();
  }
  function elegir(id) {
    const s=servicios.find(x=>x.id===id);
    if(!s) return;
    if (reemplazar && seleccion.get(reemplazar)?.id===id) return cancelar.click();
    const t=camposServicio(s);
    if(reemplazar) {
      seleccion.delete(reemplazar);
      reemplazar.replaceWith(t);
    } else lista.append(t);
    seleccion.set(t,s);
    t.querySelector('.quitar').onclick=()=>{
      if(reemplazar===t) cerrar();
      seleccion.delete(t);
      t.remove();
      if(vista && !seleccion.size) abrir();
      else actualizar();
    };
    t.querySelector('.cambiar').onclick=()=>abrir(t);
    cerrar();
    if(!s.rapido) t.elements.importe.focus({preventScroll:true});
    else buscar.blur();
    t.scrollIntoView({block:'nearest'});
  }
  lista.oninput=actualizar;
  agregar.onclick=()=>abrir();
  cancelar.onclick=()=>{
    const destino=reemplazar || agregar;
    cerrar();
    destino.scrollIntoView({block:'nearest'});
  };
  if(vista) abrir();
  else actualizar();

  function progreso() {
    guardar.textContent='Guardando '+lote.confirmadas+' de '+lote.acciones.length+'…';
    [...lista.children].forEach((t,i)=>t.classList.toggle('confirmada',i<lote.confirmadas));
  }
  enviar(d,async datos=>{
    if (!panel.hidden) throw new Aviso('Elige un servicio o cancela la búsqueda.');
    if (!S.conectado) throw new Aviso('Revisa tu conexión antes de guardar.');
    lote ??= prepararLote(vista,datos,Array.from(lista.children,leer));
    const contenido=[...form.children].filter(el=>el!==guardar && !el.matches('[data-ot="volver"]'));
    contenido.forEach(el=>el.inert=true);
    guardar.textContent='Guardando…';
    try {
      return await guardarLote(lote,progreso);
    } catch(error) {
      // Si se desconoce el resultado, conservar los identificadores para el reintento.
      if (!lote.confirmadas && lote.vista===vista && error instanceof Aviso) {
        lote=null;
        contenido.forEach(el=>el.inert=false);
        actualizar();
        throw error;
      }
      guardar.textContent='Reintentar guardado';
      const volver=form.querySelector('[data-ot="volver"]');
      if(volver) volver.hidden=true;
      const inicio=lote.vista ? lote.vista.codigo+' · '+lote.confirmadas+' de '+lote.acciones.length+' servicios confirmados. ':
        'No se pudo confirmar el ingreso. ';
      throw new Aviso(inicio+(error instanceof Aviso?error.message:
        'Revisa tu conexión y reintenta aquí. Si sales, revisa la orden en En taller.'));
    }
  },alGuardar);
}
