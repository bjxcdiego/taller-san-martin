import { S, puedeVerFinanzas, movimientos } from './state.js';
import { q, hoyISO, MESES, esc, r2 } from './utils.js';
import { informeMensual, actividadMensual } from './negocio.js';
import { indicadores, fila, panel } from './vistas.js';

import { mostrarAnual } from './anual.js';
import { costosMes, ajustesMes, desplazar, selector, enlazarPeriodo } from './periodos.js';

function barras(datos,formato,color) {
  if(!datos.length) return '<p class="muted-sm">Sin movimientos este mes.</p>';
  const max=Math.max(...datos.map(x=>x[1]),1);
  return datos.map(([texto,n])=>`<div class="barra ${color}">
    <span>${esc(texto)}</span><b>${formato(n)}</b>
    <div><i style="width:${100*n/max}%"></i></div></div>`).join('');
}

function grafica(dias) {
  const semanas=[];
  for(let i=0;i<dias.length;i+=7) {
    const grupo=dias.slice(i,i+7);
    const total=k=>r2(grupo.reduce((s,d)=>s+d[k],0));
    semanas.push({nombre:(i+1)+'–'+grupo.at(-1).dia,cobros:total('cobros'),gastos:total('gastos')});
  }
  const max=Math.max(...semanas.flatMap(s=>[s.cobros,s.gastos]));
  if(!max) return '<p class="muted-sm">Sin cobros ni gastos puntuales este mes.</p>';
  return `<div class="leyenda"><span>Cobros</span><span>Gastos puntuales</span></div>
    <div class="columnas">${semanas.map((s,i)=>`<button data-semana="${i}" aria-pressed="false"
      aria-label="Días ${s.nombre}, cobros ${q(s.cobros)}, gastos ${q(s.gastos)}">
      <span><i style="height:${100*s.cobros/max}%"></i><i style="height:${100*s.gastos/max}%"></i></span>
      ${s.nombre}</button>`).join('')}</div>
    <div id="lectura" aria-live="polite"></div>
    <details class="por-dia"><summary>Detalle por día</summary>
      <table><thead><tr><th>Día</th><th>Cobros</th><th>Gastos</th></tr></thead>
      <tbody>${dias.filter(d=>d.cobros||d.gastos).map(d=>`<tr><td>${d.dia}</td>
      <td>${q(d.cobros)}</td><td>${q(d.gastos)}</td></tr>`).join('')}</tbody></table></details>`;
}

export function renderFinanzas(main) {
  if (!puedeVerFinanzas()) return main.replaceChildren();
  const actual=hoyISO().slice(0,7);
  const mes=main.mesInforme || actual;
  const anterior=desplazar(mes,-1);
  const datos=movimientos();
  const cabecera=`<div class="fin-cab"><h1>Finanzas</h1><div class="gestion-tabs">
    <button data-modo-fin="mes" class="pill ${!main.anual?'active':''}">Mensual</button>
    <button data-modo-fin="anual" class="pill ${main.anual?'active':''}">Anual</button></div></div>`;
  function abrir(p,anual) {
    main.anual=anual;
    main.mesInforme=p>actual?actual:p;
    renderFinanzas(main);
    window.scrollTo({top:0,behavior:'instant'});
  }
  const enlazar=()=>main.querySelectorAll('[data-modo-fin]').forEach(b=>b.onclick=()=>abrir(mes,b.dataset.modoFin==='anual'));
  if (main.anual) {
    mostrarAnual(main,datos,S.gastosFijos,S.config,+mes.slice(0,4),cabecera,abrir);
    enlazar();
    return;
  }
  const cfg=ajustesMes(S.config,mes);
  const informe=p=>informeMensual(datos,S.gastosFijos,S.config,p);
  const r=informe(mes);
  const previo=informe(anterior);
  const a=actividadMensual(S.registros,S.ordenes,mes);
  const delta=r2(r.cobrado-previo.cobrado);
  const porcentaje=n=>Number((100*n).toFixed(2))+'%';
  const aviso=r.faltanFijos?'<p class="provisional">Resultado provisional · Faltan gastos fijos o sueldos.</p>':'';
  const etiqueta=MESES[+anterior.slice(-2)-1].toLowerCase();
  const comparacion=`<div class="comparacion">Cobrado frente a ${etiqueta}${mes===actual?' completo':''}
    <b>${delta>0?'+':delta<0?'−':''}${q(Math.abs(delta))}</b></div>`;
  const fijos=costosMes(S.gastosFijos,mes);
  const objetivo=r2(r.costos*cfg.metaReservaMeses);
  const cubierto=r2(r.cobrado-r.gastos-r.comisiones);
  const faltante=Math.max(0,r2(r.costos-cubierto));
  const avance=r.costos?Math.max(0,Math.min(100,Math.floor(100*cubierto/r.costos))):0;
  const metaDiaria=cfg.diasTrabajoMes>0?r2(r.costos/cfg.diasTrabajoMes):0;
  const cobertura=r.costos>0?`<div class="cobertura"><div class="barra verde">
    <span>Fijos cubiertos</span><b>${avance}%</b>
    <div><i style="width:${avance}%"></i></div></div>
    ${faltante?fila('Falta cubrir',q(faltante)):''}
    ${fila('Fijos por día · '+cfg.diasTrabajoMes+' días',q(metaDiaria))}
    ${fila('Meta de reserva · '+cfg.metaReservaMeses+' meses',q(objetivo))}</div>`:'';
  main.innerHTML=`<div class="finanzas">
    ${cabecera}<div class="meses cab-costos">
      ${mes!==actual?'<button class="btn-ghost" id="actual">Este mes</button>':''}${selector(mes,actual)}</div>
    ${indicadores([['Ganancia neta',q(r.neta)],['Cobrado',q(r.cobrado)],
      ['Gastos puntuales',q(r.gastos)],['Fijos y sueldos',q(r.costos)]])}
    ${aviso}
    <div class="fin-grid">
    ${panel('Actividad del mes',grafica(a.dias)+comparacion)}
    ${panel('Distribución estimada',fila('Ganancia neta',q(r.neta))+
      fila('Impuestos · '+porcentaje(cfg.impuestosPct),q(r.impuestos))+
      fila('Reserva · '+porcentaje(cfg.reservaPct),q(r.reserva))+
      fila('Reinversión · '+porcentaje(cfg.reinversionPct),q(r.reinversion))+
      fila('Retiros',q(r.retiros))+
      '<div class="disponible">'+fila(r.disponible<0?'Exceso de retiros':'Disponible',q(Math.abs(r.disponible)))+'</div>')}
    ${panel('Trabajos y cobros',fila('Trabajos',r.trabajos)+fila('Generado',q(r.generado))+
      fila('Fiados pendientes · total actual',q(r.pendiente))+fila('Comisión de tarjeta',q(r.comisiones))+
      '<h3>Formas de pago</h3>'+barras(a.pagos,q,'azul'))}
    ${panel('Servicios más frecuentes',barras(a.servicios.slice(0,8),String,'verde'))}
    ${panel('Gastos puntuales',barras(a.gastos,q,'naranja'))}
    ${panel('Gastos fijos y sueldos',fijos.map(f=>fila(f.concepto,f.pendiente?'Sin definir':q(f.importe),f.real!==null?'Real del mes':'')).join('')+cobertura ||
      '<p class="muted-sm">Sin gastos fijos configurados.</p>')}
    </div></div>`;
  enlazar();
  enlazarPeriodo(main,mes,p=>abrir(p,false));
  const botones=[...main.querySelectorAll('[data-semana]')];
  function elegir(b) {
    botones.forEach(x=>x.setAttribute('aria-pressed',String(x===b)));
    const semana=Number(b.dataset.semana);
    const dias=a.dias.slice(semana*7,semana*7+7);
    const total=k=>q(r2(dias.reduce((t,d)=>t+d[k],0)));
    main.querySelector('#lectura').innerHTML='<span>Días '+dias[0].dia+'–'+dias.at(-1).dia+'</span>'+
      '<span>Cobros <b>'+total('cobros')+'</b></span><span>Gastos <b>'+total('gastos')+'</b></span>';
  }
  botones.forEach(b=>b.onclick=()=>elegir(b));
  if(botones.length) elegir(botones[Math.floor(a.dias.findLastIndex(d=>d.cobros||d.gastos)/7)]);
}
