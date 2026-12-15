import { S, puedeVerFinanzas, movimientos } from './state.js';
import { q, hoyISO, MESES, esc, r2, p2 } from './utils.js';
import { informeMensual, actividadMensual } from './negocio.js';
import { indicadores, fila, panel } from './vistas.js';

function desplazar(mes,n) {
  const [y,m]=mes.split('-').map(Number);
  return new Date(Date.UTC(y,m-1+n,1)).toISOString().slice(0,7);
}

function selector(mes,actual) {
  const [y,m]=mes.split('-').map(Number);
  const anio=Number(actual.slice(0,4));
  const opcion=(v,t,sel,des)=>`<option value="${v}" ${sel?'selected':''} ${des?'disabled':''}>${t}</option>`;
  return `<div class="periodo">
    <button aria-label="Mes anterior" data-mes="-1" ${mes==='2000-01'?'disabled':''}>‹</button>
    <select id="periodo" aria-label="Mes">${MESES.map((t,i)=>opcion(i+1,t,m===i+1,y+'-'+p2(i+1)>actual)).join('')}</select>
    <select id="anio" aria-label="Año">${Array.from({length:anio-1999},(_,i)=>opcion(anio-i,anio-i,anio-i===y)).join('')}</select>
    <button aria-label="Mes siguiente" data-mes="1" ${mes===actual?'disabled':''}>›</button>
  </div>`;
}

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
  const fijos=S.gastosFijos.filter(f=>f.activo!==false && (!f.desde||f.desde.slice(0,7)<=mes) &&
    (!f.hasta||f.hasta.slice(0,7)>=mes));
  main.innerHTML=`<div class="finanzas">
    <div class="fin-cab"><h1>Finanzas</h1><div class="meses">
      ${mes!==actual?'<button class="btn-ghost" id="actual">Este mes</button>':''}${selector(mes,actual)}</div></div>
    ${indicadores([['Ganancia neta',q(r.neta)],['Cobrado',q(r.cobrado)],
      ['Gastos puntuales',q(r.gastos)],['Fijos y sueldos',q(r.costos)]])}
    ${aviso}
    <div class="fin-grid">
    ${panel('Actividad del mes',grafica(a.dias)+comparacion)}
    ${panel('Distribución estimada',fila('Ganancia neta',q(r.neta))+
      fila('Impuestos · '+porcentaje(S.config.impuestosPct),q(r.impuestos))+
      fila('Reserva · '+porcentaje(S.config.reservaPct),q(r.reserva))+
      fila('Reinversión · '+porcentaje(S.config.reinversionPct),q(r.reinversion))+
      fila('Retiros',q(r.retiros))+
      '<div class="disponible">'+fila(r.disponible<0?'Exceso de retiros':'Disponible',q(Math.abs(r.disponible)))+'</div>')}
    ${panel('Trabajos y cobros',fila('Trabajos',r.trabajos)+fila('Generado',q(r.generado))+
      fila('Fiados pendientes · total actual',q(r.pendiente))+fila('Comisión de tarjeta',q(r.comisiones))+
      '<h3>Formas de pago</h3>'+barras(a.pagos,q,'azul'))}
    ${panel('Servicios más frecuentes',barras(a.servicios.slice(0,8),String,'verde'))}
    ${panel('Gastos puntuales',barras(a.gastos,q,'naranja'))}
    ${panel('Gastos fijos y sueldos',fijos.map(f=>fila(f.concepto,q(f.montoMensual))).join('') ||
      '<p class="muted-sm">Sin gastos fijos configurados.</p>')}
    </div></div>`;
  function ir(p) {
    main.mesInforme=p>actual ? actual : p;
    renderFinanzas(main);
  }
  const periodo=main.querySelector('#periodo');
  const anio=main.querySelector('#anio');
  periodo.onchange=anio.onchange=()=>ir(anio.value+'-'+p2(periodo.value));
  main.querySelectorAll('[data-mes]').forEach(b=>b.onclick=()=>ir(desplazar(mes,+b.dataset.mes)));
  if(mes!==actual) main.querySelector('#actual').onclick=()=>ir(actual);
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
