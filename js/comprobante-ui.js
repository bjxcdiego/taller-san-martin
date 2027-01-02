import {esc,toast} from './utils.js';
import {ventana} from './dialogo.js';
import {activos,base,preparar,calcular,dinero,finalizable,publicarImportes,resumenImportes,etiqueta,lineaImporte,esCargo,leerHuella,resultadoPDF} from './comprobante.js';

import {practica} from './modo.js';

export function verificador(div,c,id){
  div.innerHTML='<details><summary>Verificar un PDF</summary><label style="display:grid">PDF de esta ficha<input type="file" accept="application/pdf,.pdf"></label><p role="status"></p></details>';
  const salida=div.querySelector('p');
  div.querySelector('input').onchange=async e=>{
    const file=e.target.files[0];if(!file)return;
    salida.textContent='Verificando…';
    try{
      const firma=await leerHuella(file);
      const registro=practica?c.huellas.get(firma):await (await import('../firestore/taller.mjs')).verificarPDF(id,firma);
      salida.textContent=resultadoPDF(registro);
    }catch(err){salida.textContent=err.code?'No se pudo consultar el archivo. Comprueba tu conexión.':err.message}
  };
}
export function editar(c,o,actual,volver,publicar){
  const origen=base(o),items=activos(o),filas=preparar(o,c.borrador);
  const lista=finalizable(o);
  const d=ventana('Desglose',`<div class="fc-editor">
    <strong>${esc(o.codigo)} · ${esc(o.vehiculo)}</strong>
    <small>Los cargos de la orden ya están sumados. Desglosa solo los repuestos incluidos en un servicio.</small>
    <div data-filas></div><div data-suma aria-live="polite"></div>
    ${lista?'<button class="btn-primary" data-publicar-total>Revisar y publicar</button>':'<small>Podrás publicar los importes cuando la orden esté lista.</small>'}
    <button class="btn-ghost" data-borrador>Guardar borrador</button>
    <button class="btn-ghost-sm" data-regresar>Volver</button></div>`);
  const q=s=>d.querySelector(s),grupo=q('[data-filas]'),suma=q('[data-suma]');
  const revisar=q('[data-publicar-total]'),guardar=q('[data-borrador]');
  const linea=(nombre,v)=>'<div class="line"><span>'+esc(nombre)+'</span><b>'+dinero(v)+'</b></div>';
  const totales=r=>resumenImportes(r).map(([n,v])=>linea(n,v)).join('');
  function validar(){
    grupo.querySelectorAll('[data-mano]').forEach(b=>b.textContent='—');
    try{
      const orden=actual();
      if(!orden||base(orden)!==origen)throw Error('La orden cambió. Vuelve a abrir la ficha.');
      const r=calcular(orden,filas);
      grupo.querySelectorAll('[data-mano]').forEach((b,i)=>b.textContent=dinero(r.servicios[Number(b.dataset.mano)].trabajo));
      suma.innerHTML=totales(r);
      guardar.disabled=false;if(revisar)revisar.disabled=!finalizable(orden);
      return r;
    }catch(e){
      suma.innerHTML='<p class="alert-err">'+esc(e.message)+'</p>';
      guardar.disabled=true;if(revisar)revisar.disabled=true;
    }
  }
  function pintar(){
    grupo.innerHTML=filas.map((f,i)=>`<div class="fc-linea" style="margin-bottom:10px;grid-template-columns:minmax(0,1fr)">
      <label style="display:grid">${esCargo(items[i])?items[i].claseCargo:'Servicio'} · ${dinero(Math.round(items[i].monto*100))}${items[i].cantidad>1?' · × '+items[i].cantidad:''}
      <input data-nombre maxlength="100" value="${esc(f.nombre)}"></label>
      ${esCargo(items[i])?'':`${f.piezas.map(p=>`<div data-pieza style="display:grid;grid-template-columns:minmax(0,1fr) minmax(74px,30%) auto;gap:6px;align-items:end">
        <label style="display:grid">Repuesto<input maxlength="75" value="${esc(p.nombre)}"></label>
        <label style="display:grid">Total (Q)<input inputmode="decimal" value="${esc(p.importe)}"></label>
        <button class="btn-ghost-sm anular" aria-label="Quitar repuesto">×</button></div>`).join('')}
      <button class="btn-ghost-sm" data-agregar-pieza>+ Repuesto incluido</button>
      <div class="line">Mano de obra <b data-mano="${i}"></b></div>`}</div>`).join('');
    [...grupo.children].forEach((div,i)=>{
      const f=filas[i];
      div.querySelector('[data-nombre]').oninput=e=>{f.nombre=e.target.value;validar()};
      div.querySelectorAll('[data-pieza]').forEach((row,j)=>{
        const [n,v]=row.querySelectorAll('input');
        row.oninput=()=>{f.piezas[j]={nombre:n.value,importe:v.value};validar()};
        row.querySelector('button').onclick=()=>{f.piezas.splice(j,1);pintar()};
      });
      if(esCargo(items[i]))return;
      div.querySelector('[data-agregar-pieza]').onclick=()=>{
        f.piezas.push({nombre:'',importe:''});pintar();
        [...grupo.children[i].querySelectorAll('[data-pieza]')].at(-1).querySelector('input').focus();
      };
    });
    validar();
  }
  pintar();
  q('[data-regresar]').onclick=volver;
  guardar.onclick=async()=>{
    if(!validar())return;
    guardar.disabled=true;
    c.borrador=structuredClone(filas);
    const ok=await publicar({borrador:true});
    if(guardar.isConnected&&guardar.closest('dialog')?.open)volver();
    if(ok)toast('Borrador privado guardado');
  };
  if(revisar)revisar.onclick=()=>{
    const r=validar();if(!r)return;
    c.borrador=structuredClone(filas);
    const dlg=ventana('Confirmar comprobante',`<div class="fc-editor"><strong>${esc(o.codigo)} · ${esc(o.vehiculo)}</strong>
       ${r.servicios.map(s=>'<div class="fc-linea"><b>'+esc(etiqueta(s))+'</b>'+linea(...lineaImporte(s))+s.piezas.map(p=>linea(p.nombre,p.monto)).join('')+'</div>').join('')}
       <div>${totales(r)}</div><small>El cliente verá estos importes en su misma ficha. La caja se mantiene igual.</small>
       <button class="btn-primary" data-confirmar-total>Publicar comprobante</button>
       <button class="btn-ghost" data-ajustar>Editar</button></div>`);
    dlg.querySelector('[data-ajustar]').onclick=()=>editar(c,o,actual,volver,publicar);
    dlg.querySelector('[data-confirmar-total]').onclick=async e=>{
      const vigente=actual();
      if(!vigente||!finalizable(vigente)||base(vigente)!==origen||vigente.pagado!==o.pagado){
        volver();toast('La orden cambió. Revisa los importes.');return;
      }
      const boton=e.currentTarget;boton.disabled=true;boton.textContent='Publicando…';
      publicarImportes(c,vigente,filas,Date.now());
      const ok=await publicar();if(boton.isConnected&&dlg.open)volver();if(ok)toast('Comprobante publicado');
    };
  };
}
