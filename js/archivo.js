import {practica} from './modo.js';
import {esc} from './utils.js';
import {ventana} from './dialogo.js';
import {buscarFichas,resumenFotos} from './archivo-modelo.js';
import {formatoFecha,etiqueta,lineaImporte,dinero,resumenImportes} from './comprobante.js';
import {verificador} from './comprobante-ui.js';
import {abrir as inspeccion,confirmada,datosFoto,limpiarFotos} from './inspeccion.js';
import {plazo} from './seguimiento-modelo.js';

const f=ms=>esc(formatoFecha(ms));
const linea=(n,v)=>'<div class="line"><span>'+esc(n)+'</span><b>'+dinero(v)+'</b></div>';
const cantidades=r=>r.servicios.map(s=>'<b>'+esc(etiqueta(s))+'</b>'+linea(...lineaImporte(s))+
  s.piezas.map(p=>linea(p.nombre,p.monto)).join('')).join('')+resumenImportes(r).map(([n,v])=>linea(n,v)).join('');
const num=(n,s,p)=>n+' '+(n===1?s:p);
const observaciones=i=>esc(i.ingreso.resultado)||num(i.ingreso.marcas.length,'daño','daños');
export function archivo(div,{obtener,abrir,volver,simular},filtro={q:'',tipo:'todas',limite:8}){
  if(!div)return;
  const lista=obtener();
  div.innerHTML=`<div class="ar"><div class="ot-cab"><h3>Archivo del taller</h3><small>${num(lista.length,'ficha','fichas')}</small></div>
   ${lista.length?`<input type="search" aria-label="Buscar en el archivo" placeholder="Placa, cliente, orden o folio" value="${esc(filtro.q)}">
   <div class="ar-op">${[['todas','Todas'],['activas','Activas'],['cerradas','Sin acceso público'],['inspecciones','Con inspección']].map(([v,n])=>
     '<button class="btn-ghost-sm" data-filtro="'+v+'">'+n+'</button>').join('')}</div>`:
   '<p class="muted-sm">Aquí aparecerán las inspecciones confirmadas y las fichas de seguimiento.</p>'}
   <div data-archivo></div></div>`;
  if(!lista.length)return;
  const resultado=div.querySelector('[data-archivo]');
  const entrada=div.querySelector('input');
  const filtros=div.querySelectorAll('[data-filtro]');
  const regresar=()=>volver({...filtro});
  function pintar(){
    filtros.forEach(b=>b.setAttribute('aria-pressed',String(filtro.tipo===b.dataset.filtro)));
    const todas=buscarFichas(lista,filtro.q,filtro.tipo),filas=todas.slice(0,filtro.limite);
    resultado.innerHTML=filas.map(({o,c,i,estado,cuando},j)=>`<div class="ar-card">
      <div class="ot-cab"><b>${esc(o.codigo)}</b><span class="ar-estado" data-vivo="${estado==='Activo'}">${estado}</span></div>
      <strong>${esc(o.vehiculo||'Vehículo')}</strong>
      <small>${esc([o.placa,o.cliente].filter(Boolean).join(' · '))}</small>
      <small>${f(cuando)}${i?' · '+observaciones(i):''}</small>
      <div class="fc-pie"><button class="btn-ghost" data-privada="${j}">Ver archivo</button>
      ${c&&estado==='Activo'?'<button class="btn-ghost" data-ver-seguimiento="'+j+'">Seguimiento</button>':''}</div></div>`).join('')||
      '<p class="muted-sm">Sin coincidencias.</p>';
    if(todas.length>filas.length)resultado.insertAdjacentHTML('beforeend','<button class="btn-ghost full" data-mas-archivo>Ver más</button>');
    resultado.onclick=e=>{
      const b=e.target.closest('button');if(!b)return;
      if(b.hasAttribute('data-mas-archivo')){filtro.limite+=8;pintar();return}
      if(b.hasAttribute('data-privada'))return detalle(filas[b.dataset.privada].o.id,{obtener,abrir,volver:regresar,simular});
      if(b.hasAttribute('data-ver-seguimiento'))abrir(filas[b.dataset.verSeguimiento].o.id,regresar);
    };
  }
  entrada.oninput=()=>{filtro.q=entrada.value;filtro.limite=8;pintar()};
  filtros.forEach(b=>b.onclick=()=>{filtro.tipo=b.dataset.filtro;filtro.limite=8;pintar()});
  pintar();
}
export function detalle(id,acciones){
  const {obtener,abrir,volver,simular}=acciones;
  const registro=obtener().find(x=>x.o.id===id);
  if(!registro)return volver();
  const {o,c,i,estado}=registro;
  const fotos=resumenFotos(i,datosFoto),vigente=estado==='Activo';
  const versiones=[...(c?.versiones||[])].reverse(),pdf=[...(c?.huellas?.values()||[])].reverse();
  const d=ventana('Archivo privado',`<div class="fc-editor ar">
    <div class="ar-card"><div class="ot-cab"><b>${esc(o.codigo)}</b><span class="ar-estado" data-vivo="${vigente}">${estado}</span></div>
      <strong>${esc(o.vehiculo||'Vehículo')}</strong><small>${esc([o.placa,o.cliente].filter(Boolean).join(' · '))}</small>
      ${c?`<small>Enlace creado · ${f(c.creado)}</small><small>${c.baja?'Enlace desactivado':(vigente?'Vence':'Venció')+' · '+f(c.creado+plazo)}</small>`:''}
      ${vigente?'<button class="btn-ghost" data-seguir-archivo>Ver seguimiento</button>':''}
    </div>
    ${i?`<div class="ar-card"><b>Inspección de ingreso</b>
      <small>${f(i.ingreso.fecha)} · ${esc(i.ingreso.autor)}</small>
      <div>${observaciones(i)}${i.anexos.length?' · '+num(i.anexos.length,'anexo','anexos'):''}</div>
      ${fotos.total?`<small>${fotos.vivas?num(fotos.vivas,'foto disponible','fotos disponibles')+' · Hasta el '+f(fotos.hasta):'Fotos eliminadas por antigüedad'}</small>`:''}
      <button class="btn-ghost" data-ver-ingreso>Ver inspección</button></div>`:''}
    ${versiones.length?`<div class="ar-card"><b>Comprobantes</b>${versiones.map(({recibo:r,fecha},j)=>`<details><summary>${dinero(r.total)} · Saldo ${dinero(r.saldo)}</summary><small>Versión ${versiones.length-j} · ${f(fecha)}</small>${cantidades(r)}</details>`).join('')}</div>`:''}
    ${c?`<details><summary>Historial de avances</summary>${[...c.eventos].reverse().map(e=>`<div class="fc-item"><b>${esc(e.estado)}</b>${esc(e.texto)}<small>${f(e.fecha)}</small></div>`).join('')}</details>
    ${pdf.length?`<details><summary>PDF emitidos · ${pdf.length}</summary>${pdf.map(x=>'<div class="fc-item"><b>'+esc(x.folio)+'</b><small>'+f(x.fecha)+' · '+(x.version?'Comprobante '+x.version:'Seguimiento')+'</small></div>').join('')}</details>`:''}
    <div data-verificar></div>`:''}
    <button class="btn-ghost" data-volver-archivo>Volver</button>
    ${practica&&(vigente||fotos.vivas)?`<details><summary>Simular el paso del tiempo</summary>
      ${vigente?'<button class="btn-ghost full" data-dia45>Día 45 · Vencer enlace</button>':''}
      ${fotos.vivas?'<button class="btn-ghost full" data-meses>3 meses · Eliminar fotos</button>':''}
    </details>`:''}
    ${practica?'<small>Práctica · El archivo se descarta al recargar o salir.</small>':''}</div>`);
  const regresar=()=>detalle(id,acciones);
  const boton=(k,fn)=>{const b=d.querySelector('[data-'+k+']');if(b)b.onclick=fn};
  boton('volver-archivo',volver);
  boton('ver-ingreso',()=>inspeccion(o,regresar,true));
  boton('seguir-archivo',()=>abrir(id,regresar));
  if(c)verificador(d.querySelector('[data-verificar]'),c,id);
  boton('dia45',()=>{if(confirm('¿Simular el vencimiento del enlace de práctica?')){simular(id,c.creado+plazo);regresar()}});
  boton('meses',()=>{
    if(!confirm('¿Avanzar hasta el vencimiento de la última foto? Las fotos de esta práctica se descartarán.'))return;
    limpiarFotos(confirmada(o),fotos.hasta);simular(id,fotos.hasta);regresar();
  });
}
