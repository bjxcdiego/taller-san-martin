import { controlCaja, enlazarControl } from './historial-caja.js';
import { diario } from './diario.js';
import { verDia, volverConsulta, hoyMes } from './consulta.js';
import { finMes } from './jornadas.js';
import { situacion, enlazarSituacion } from './situacion.js';
import { panelFondos, enlazarFondos } from './tesoreria.js';
import { estimacion, produccion, desglosar } from './flujos.js';
import { S, puedeVerFinanzas, movimientos } from './state.js';
import { q, hoyISO, MESES, esc, r2 } from './utils.js';
import { informeMensual, actividadMensual } from './negocio.js';
import { tarjetasMes, abrirTotal, importe } from './detalle-mes.js';
import { fila, panel } from './vistas.js';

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
  const paso=Math.max(.01,10**Math.floor(Math.log10(max/4)));
  const tope=Math.ceil(max/(4*paso))*4*paso;
  const marcas=[4,3,2,1,0].map(i=>`<span>${q(r2(tope*i/4))}</span>`).join('');
  return `<div class="leyenda"><span>Cobros</span><span>Gastos puntuales</span></div>
    <div class="semanas"><div class="escala" aria-hidden="true">${marcas}</div>
    <div class="columnas">${semanas.map((s,i)=>`<button data-semana="${i}" aria-pressed="false"
      aria-label="Días ${s.nombre}, cobros ${q(s.cobros)}, gastos ${q(s.gastos)}">
      <span><i style="height:${100*s.cobros/tope}%" ${s.cobros?'':'hidden'}></i><i style="height:${100*s.gastos/tope}%" ${s.gastos?'':'hidden'}></i></span>
      ${s.nombre}</button>`).join('')}</div></div>
    <div id="lectura" aria-live="polite"></div>
    <details class="por-dia"><summary>Detalle por día</summary>
      <table><thead><tr><th>Día</th><th>Cobros</th><th>Gastos</th></tr></thead>
      <tbody>${dias.filter(d=>d.cobros||d.gastos).map(d=>`<tr><td><button class="dia-flujo" aria-label="Movimientos del día ${d.dia}" data-dia="${d.dia}">${d.dia} ›</button></td>
      <td>${q(d.cobros)}</td><td>${q(d.gastos)}</td></tr>`).join('')}</tbody></table></details>`;
}

// Solo se dibuja un reparto si la suma de partidas representa la ganancia completa.
export function distribucion(r,cfg) {
  const pct=n=>Number((100*n).toFixed(2))+'%';
  const partes=[
    ['Disponible',r.disponible,'var(--grafico)'],
    ['Reserva',r.reserva,'var(--azul)',pct(cfg.reservaPct)],
    ['Reinversión',r.reinversion,'var(--coral)',pct(cfg.reinversionPct)],
    ['Impuestos',r.impuestos,'var(--violeta)',pct(cfg.impuestosPct)],
    ['Retiros',r.retiros,'var(--text-muted)']
  ];
  const total=partes.reduce((n,p)=>n+Math.round(p[1]*100),0);
  if(!total||r.disponible<0||total!==Math.round(r.neta*100)) {
    return fila('Ganancia neta',importe(r.neta))+partes.slice(1).map(([t,n,,p])=>fila(t+(p?' · '+p:''),q(n))).join('')+
      `<div class="disponible${r.disponible<0?' deficit':''}">${fila(r.disponible<0?'Exceso de retiros':'Disponible',q(Math.abs(r.disponible)))}</div>`;
  }
  let acumulado=0;
  const colores=partes.filter(p=>p[1]>0).map(([,n,color])=>{
    const inicio=acumulado;
    acumulado+=Math.round(100*n);
    return `${color} ${100*inicio/total}% ${100*acumulado/total}%`;
  });
  return `<div class="reparto">
    <div class="aro" aria-hidden="true" style="background:conic-gradient(${colores.join(',')})">
      <div><span>Disponible</span><strong style="--digitos:${q(r.disponible).length}">${q(r.disponible)}</strong></div>
    </div>
    <div class="partidas">${partes.map(([t,n,color,p],i)=>`<button type="button" aria-pressed="${!i}" data-parte="${t}" style="--punto:${color}">
      <span>${t}${p?` <small>${p}</small>`:''}</span><b>${q(n)}</b></button>`).join('')}</div>
    </div>`;
}

export function renderFinanzas(main) {
  if (!puedeVerFinanzas()) return main.replaceChildren();
  const actual=hoyISO().slice(0,7);
  const mes=main.mesInforme || actual;
  const anterior=desplazar(mes,-1);
  const cabecera=`<div class="fin-cab fin-titulo"><h1>Finanzas</h1><div class="gestion-tabs" role="group" aria-label="Vista de finanzas">
    <button data-modo-fin="dia" aria-pressed="${!!main.diaInforme}" class="pill ${main.diaInforme?'active':''}">Diario</button>
    <button data-modo-fin="mes" aria-pressed="${!main.diaInforme&&!main.anual&&!main.fondos}" class="pill ${!main.diaInforme&&!main.anual&&!main.fondos?'active':''}">Mensual</button>
    <button data-modo-fin="anual" aria-pressed="${!!main.anual}" class="pill ${main.anual?'active':''}">Anual</button>
    <button data-modo-fin="fondos" aria-pressed="${!!main.fondos}" class="pill ${main.fondos?'active':''}">Fondos</button></div></div>`;
  function abrir(p,anual,fondos=false) {
    delete main.diaInforme;
    delete main.semanaDia;
    main.fondos=fondos;
    main.anual=anual;
    main.mesInforme=p>actual?actual:p;
    renderFinanzas(main);
    window.scrollTo({top:0,behavior:'instant'});
  }
  const enlazar=()=>{
    volverConsulta(main);
    main.querySelectorAll('[data-modo-fin]').forEach(b=>b.onclick=()=>{
      if(b.dataset.modoFin==='dia') {
        if(main.diaInforme) return;
        main.diaInforme=hoyMes(mes)||finMes(mes);
        main.semanaDia=main.diaInforme;
        main.anual=main.fondos=false;
        renderFinanzas(main);
      } else abrir(mes,b.dataset.modoFin==='anual',b.dataset.modoFin==='fondos');
    });
  };
  if(main.diaInforme) {
    diario(main,cabecera,renderFinanzas);
    enlazar();
    return;
  }
  const datos=movimientos();
  if (main.anual) {
    mostrarAnual(main,datos,S.gastosFijos,S.config,+mes.slice(0,4),cabecera,abrir);
    enlazar();
    return;
  }
  const cfg=ajustesMes(S.config,mes);
  const informe=p=>informeMensual(datos,S.gastosFijos,S.config,p);
  const r=informe(mes);
  const objetivo=r2(r.costos*cfg.metaReservaMeses);
  const meses=`<div class="meses cab-costos">
    ${mes!==actual?'<button class="btn-ghost" id="actual">Este mes</button>':''}${selector(mes,actual)}</div>`;
  if(main.fondos) {
    main.innerHTML=`<div class="finanzas">${cabecera}${meses}
      <div class="fin-grid">${panelFondos(mes,objetivo)}</div></div>`;
    enlazar();
    enlazarPeriodo(main,mes,p=>abrir(p,false,true));
    enlazarFondos(main,mes);
    return;
  }
  const a=actividadMensual(S.registros,S.ordenes,mes);
  const {importes,margenes}=produccion(S.registros,S.ordenes,mes);
  const proy=estimacion(r,mes,hoyISO(),cfg.diasTrabajoMes);
  const porcentaje=n=>Number((100*n).toFixed(2))+'%';
  const aviso=r.faltanFijos?'<p class="provisional">Resultado provisional · Faltan gastos fijos o sueldos.</p>':'';
  const etiqueta=MESES[+anterior.slice(-2)-1].toLowerCase();
  const corte=Math.min(+hoyISO().slice(-2),new Date(Date.UTC(+anterior.slice(0,4),+anterior.slice(-2),0)).getUTCDate());
  const parcial=mes===actual && +hoyISO().slice(-2)<a.dias.length;
  const cobradoHasta=p=>r2([...desglosar(datos)].filter(x=>x.estado==='Pagado' && x.tipo==='Trabajo' &&
    x.fechaPago?.slice(0,7)===p && +x.fechaPago.slice(-2)<=corte).reduce((s,x)=>s+Number(x.monto),0));
  const antes=parcial?cobradoHasta(anterior):informe(anterior).cobrado;
  const delta=r2((parcial?cobradoHasta(mes):r.cobrado)-antes);
  const comparacion=`<div class="comparacion"><span>Cobros frente a ${etiqueta}${parcial?' · días 1–'+corte:''}</span>
    ${antes?`<b class="${delta<0?'menor':'mayor'}">${delta>0?'+':delta<0?'−':''}${q(Math.abs(delta))} · ${porcentaje(delta/antes)}</b>`:'<small>Sin cobros previos</small>'}</div>`;
  const fijos=costosMes(S.gastosFijos,mes);
  const cubierto=r2(r.cobrado-r.gastos-r.comisiones);
  const faltante=Math.max(0,r2(r.costos-cubierto));
  const avance=r.costos?Math.max(0,Math.min(100,Math.floor(100*cubierto/r.costos))):0;
  const cobertura=r.costos>0?`<div class="cobertura"><div class="barra verde">
    <span>Fijos cubiertos</span><b>${avance}%</b>
    <div><i style="width:${avance}%"></i></div></div>
    ${faltante?fila('Falta cubrir',q(faltante)):''}
    ${proy.equilibrio!==null?fila('Punto de equilibrio',q(proy.equilibrio))+
      fila('Meta diaria · '+cfg.diasTrabajoMes+' días',q(proy.meta)):''}</div>`:'';
  const proyeccion=parcial && (r.cobrado||r.gastos)?`<div class="proyeccion">
      <strong>Proyección al cierre</strong>${fila('Cobros',q(proy.cobrado))}${fila('Ganancia neta',importe(proy.neta))}</div>`:'';
  const pendientes=fijos.filter(f=>f.importe && !f.pagoMes);
  const ranking=`<div class="gestion-tabs">
    <button class="pill active" data-ranking="cantidad" aria-pressed="true">Cantidad</button>
    <button class="pill" data-ranking="importe" aria-pressed="false">Importe generado</button></div>
    <div id="ranking">${barras(a.servicios.slice(0,8),String,'verde')}</div>
    ${margenes.length?`<details><summary>Margen por orden con gastos</summary>
      ${margenes.map(o=>fila(o.codigo,importe(o.margen),q(o.importe)+' de trabajo − '+q(o.costo)+' en gastos vinculados')).join('')}</details>`:''}`;
  main.innerHTML=`<div class="finanzas">
    ${cabecera}${meses}
    ${tarjetasMes(r)}
    ${aviso}
    ${situacion(r,fijos,mes)}
    <div class="fin-grid paneles-mes">
    ${panel('Actividad del mes',grafica(a.dias)+comparacion)}
    ${panel('Distribución estimada',distribucion(r,cfg))}
    
    ${controlCaja(mes)}
    ${panel('Avance del mes',(cobertura+proyeccion)||'<p class="muted-sm">Sin datos suficientes.</p>')}
    ${panel('Trabajos y cobros',fila('Trabajos',r.trabajos)+fila('Generado',q(r.generado))+
      fila('Créditos pendientes · hoy',q(r.pendiente))+fila('Comisión de tarjeta',q(r.comisiones))+
      '<h3>Formas de pago</h3>'+barras(a.pagos,q,'azul'))}
    ${panel('Servicios destacados',ranking)}

    ${panel('Gastos fijos y sueldos',(fijos.map(f=>fila(f.concepto,f.pendiente?'Sin definir':q(f.importe),
      f.pagoMes?'Pagado · '+f.pagoMes.pago:f.importe?'Por pagar':'')).join('') ||
      '<p class="muted-sm">Sin gastos fijos configurados.</p>')+
      (pendientes.length?fila('Total por pagar',q(r2(pendientes.reduce((s,f)=>s+f.importe,0)))):'')+
      '<h3>Gastos puntuales</h3>'+barras(a.gastos,q,'naranja'))}
    </div></div>`;
  enlazar();
  enlazarPeriodo(main,mes,p=>abrir(p,false));
  main.querySelectorAll('[data-total]').forEach(b=>b.onclick=()=>abrirTotal(b.dataset.total,mes,r,fijos));
  enlazarSituacion(main,r,mes);
  enlazarControl(main,mes);
  const partes=main.querySelectorAll('[data-parte]');
  partes.forEach(b=>b.onclick=()=>{
    partes.forEach(x=>x.setAttribute('aria-pressed',String(x===b)));
    const valor=main.querySelector('.aro strong');
    main.querySelector('.aro span').textContent=b.dataset.parte;
    valor.textContent=b.querySelector('b').textContent;
    valor.style.setProperty('--digitos',valor.textContent.length);
  });
  const modos=main.querySelectorAll('[data-ranking]');
  modos.forEach(b=>b.onclick=()=>{
    modos.forEach(btn=>{btn.classList.toggle('active',btn===b);btn.setAttribute('aria-pressed',String(btn===b));});
    main.querySelector('#ranking').innerHTML=b.dataset.ranking==='cantidad'?
      barras(a.servicios.slice(0,8),String,'verde'):barras(importes.slice(0,8),q,'azul');
  });
  main.querySelectorAll('[data-dia]').forEach(b=>b.onclick=()=>verDia(main,mes+'-'+b.dataset.dia.padStart(2,'0')));
  const botones=[...main.querySelectorAll('[data-semana]')];
  function elegir(b) {
    botones.forEach(x=>x.setAttribute('aria-pressed',String(x===b)));
    const semana=Number(b.dataset.semana);
    main.semanaVista={mes,semana};
    const dias=a.dias.slice(semana*7,semana*7+7);
    const total=k=>q(r2(dias.reduce((t,d)=>t+d[k],0)));
    main.querySelector('#lectura').innerHTML='<span>Días '+dias[0].dia+'–'+dias.at(-1).dia+'</span>'+
      '<span>Cobros <b>'+total('cobros')+'</b></span><span>Gastos <b>'+total('gastos')+'</b></span>';
  }
  botones.forEach(b=>b.onclick=()=>elegir(b));
  if(botones.length) {
    const semana=main.semanaVista?.mes===mes?main.semanaVista.semana:Math.floor(a.dias.findLastIndex(d=>d.cobros||d.gastos)/7);
    elegir(botones[semana]);
  }
}
