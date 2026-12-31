import { q, r2, p2, MESES, descargarCSV } from './utils.js';
import { mesActual } from './periodos.js';
import { indicadores } from './vistas.js';
import { informeMensual } from './negocio.js';

const columnas=[['trabajos','Trabajos'],['cobrado','Cobrado'],['gastos','Gastos puntuales'],
  ['comisiones','Comisiones'],['costos','Fijos y sueldos'],['neta','Ganancia neta'],['retiros','Retiros']];

export function resumenAnual(datos,fijos,config,anio,hasta=mesActual()) {
  const meses=MESES.map((nombre,i)=>({nombre,mes:anio+'-'+p2(i+1)})).filter(x=>x.mes<=hasta)
    .map(x=>({...x,...informeMensual(datos,fijos,config,x.mes)}));
  const total=Object.fromEntries(columnas.map(([k])=>[k,r2(meses.reduce((n,x)=>n+x[k],0))]));
  return {meses,total};
}

export function tendencia(meses,campo) {
  const valores=meses.map(m=>m[campo]);
  const max=Math.max(0,...valores),min=Math.min(0,...valores);
  const alto=max-min||1;
  const cero=-100*min/alto;
  return `<div class="serie" style="--eje:${cero}%">${meses.map(m=>{
    const n=m[campo];
    const base=n<0?cero+100*n/alto:cero;
    return `<button data-informe="${m.mes}" aria-label="${m.nombre} · ${q(n)}" title="${m.nombre} · ${q(n)}">
      <span><i class="${n<0?'negativo':''}" style="bottom:${base}%;height:${100*Math.abs(n)/alto}%"></i></span>
      ${m.nombre.slice(0,3)}</button>`;
  }).join('')}</div>`;
}

export function mostrarAnual(main,datos,fijos,config,anio,cabecera,abrir) {
  const {meses,total}=resumenAnual(datos,fijos,config,anio);
  const celdas=x=>columnas.map(([k,t])=>`<td data-campo="${t}" class="${k==='neta'?(x.neta<0?'perdida':'ganancia'):''}">${k==='trabajos'?x[k]:q(x[k])}</td>`).join('');
  const actual=Number(mesActual().slice(0,4));
  const visibles=meses.filter(x=>x.trabajos||x.cobrado||x.gastos||x.costos||x.retiros||x.comisiones);
  const incompletos=visibles.filter(x=>x.faltanFijos);
  main.innerHTML=`<div class="finanzas">${cabecera}
    <div class="fin-cab cab-costos"><div class="periodo">
      <button data-anio="-1" aria-label="Año anterior" ${anio<=2000?'disabled':''}>‹</button>
      <select id="anio" aria-label="Año">${Array.from({length:actual-1999},(_,i)=>
      `<option ${anio===actual-i?'selected':''}>${actual-i}</option>`).join('')}</select>
      <button data-anio="1" aria-label="Año siguiente" ${anio===actual?'disabled':''}>›</button></div>
      <button class="btn-ghost" id="exportar-anual">Exportar CSV</button></div>
    ${indicadores([['Ganancia neta',q(total.neta)],['Cobrado',q(total.cobrado)],
       ['Gastos y comisiones',q(r2(total.gastos+total.costos+total.comisiones))],['Trabajos',total.trabajos]])}
    ${incompletos.length?`<p class="provisional">Fijos pendientes de completar · ${incompletos.map(x=>x.nombre).join(', ')}</p>`:''}
    ${visibles.length?`<section class="card tendencia">
      <div class="fin-cab"><h2>Evolución mensual</h2>
        <div class="gestion-tabs"><button class="pill active" aria-pressed="true" data-serie="cobrado">Cobros</button>
        <button class="pill" aria-pressed="false" data-serie="neta">Ganancia neta</button></div></div>
      <div id="tendencia">${tendencia(meses,'cobrado')}</div>
      <div id="lectura-anual" aria-live="polite"></div></section>`:''}
    <section class="card anual"><h2>Resultados de ${anio}</h2>
      ${visibles.length?'<p class="muted-sm">Meses con actividad · Selecciona un mes para ver el detalle.</p>':
        '<p class="muted-sm">Sin actividad en este año.</p>'}
      <table ${visibles.length?'':'hidden'}>
      <thead><tr><th>Mes</th>${columnas.map(([,t])=>`<th>${t}</th>`).join('')}</tr></thead>
      <tbody>${visibles.slice().reverse().map(x=>`<tr><th scope="row"><button data-informe="${x.mes}">${x.nombre} ›</button></th>${celdas(x)}</tr>`).join('')}</tbody>
      <tfoot><tr><th scope="row">Total</th>${celdas(total)}</tr></tfoot>
    </table></section></div>`;
  const ir=n=>abrir(n+'-01',true);
  main.querySelector('#anio').onchange=e=>ir(e.target.value);
  main.querySelectorAll('[data-anio]').forEach(b=>b.onclick=()=>ir(anio+Number(b.dataset.anio)));
  main.querySelectorAll('.anual [data-informe]').forEach(b=>b.onclick=()=>abrir(b.dataset.informe,false));
  if(visibles.length) {
    const serie=main.querySelector('#tendencia'),lectura=main.querySelector('#lectura-anual');
    const opciones=main.querySelectorAll('[data-serie]');
    let mes=visibles.at(-1);
    function marcar(x) {
      mes=x;
      serie.querySelectorAll('[data-informe]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.informe===mes.mes)));
      lectura.innerHTML=`<button class="btn-ghost-sm">${mes.nombre} ›</button>
        <span>Cobros <b>${q(mes.cobrado)}</b></span><span>Ganancia neta <b>${q(mes.neta)}</b></span>`;
      lectura.querySelector('button').onclick=()=>abrir(mes.mes,false);
    }
    serie.onclick=e=>{
      const b=e.target.closest('button[data-informe]');
      if(b) marcar(meses.find(x=>x.mes===b.dataset.informe));
    };
    opciones.forEach(b=>b.onclick=()=>{
      opciones.forEach(o=>{o.classList.toggle('active',b===o);o.setAttribute('aria-pressed',String(o===b));});
      serie.innerHTML=tendencia(meses,b.dataset.serie);
      marcar(mes);
    });
    marcar(mes);
  }
  main.querySelector('#exportar-anual').onclick=()=>descargarCSV('Resultados-'+anio,
    ['Mes',...columnas.map(([,t])=>t),'Fijos pendientes'],
    [...meses.map(x=>[x.mes,...columnas.map(([k])=>x[k]),incompletos.includes(x)?'Sí':'']),
      ['Total',...columnas.map(([k])=>total[k]),'']]);
}
