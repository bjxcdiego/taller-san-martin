import { consultar, estadoDia, fechaDia, enlazarFecha } from './historial-caja.js';
import { moverDia } from './jornadas.js';
import { verCaja, verRegistros } from './consulta.js';
import { fila, indicadores, panel, iconoUI } from './vistas.js';
import { detalleFlujo } from './tesoreria.js';
import { importe } from './detalle-mes.js';
import { q, r2, esc, hoyISO, dmy } from './utils.js';
import { abrirOrden } from './ordenes.js';

function semana(datos,dia) {
  const tope=Math.max(1,...datos.flatMap(x=>[x.cobrado,x.gasto]));
  const barras=datos.map(x=>{
    const d=x.fecha;
    return `<button data-columna="${d}" aria-pressed="${d===dia}" aria-label="${dmy(d)} · Cobros ${q(x.cobrado)} · Gastos ${q(x.gasto)}">
      <span><i style="height:${100*x.cobrado/tope}%"></i><i style="height:${100*x.gasto/tope}%"></i></span>
      ${+d.slice(-2)} ${['ene','feb','mar','abr','may','jun','jul','ago','sep','oct','nov','dic'][+d.slice(5,7)-1]}</button>`;
  }).join('');
  return '<div class="leyenda"><span>Cobros</span><span>Gastos puntuales</span></div><div class="jc-semana">'+barras+'</div>';
}
const desglose=(grupo,formato=q)=>[...grupo].sort((a,b)=>b[1]-a[1]).map(([k,n])=>fila(k,formato(n))).join('')||'<p class="muted-sm">Sin movimientos.</p>';

export function diario(main,cabecera,render) {
  const d=main.diaInforme,fin=main.semanaDia||d;
  const datos=consultar(moverDia(d,-7),fin);
  const x=datos.find(v=>v.fecha===d),previo=datos[0];
  const delta=r2(x.cobrado-previo.cobrado);
  const pagos=[...x.pagos].map(([p,n])=>`<div class="barra verde"><span>${esc(p)}</span><b>${q(n)}</b>
    <div><i style="width:${100*n/(x.cobrado||1)}%"></i></div></div>`).join('');
  const ordenes=x.ordenes.map((o,i)=>`<button class="btn-ghost-sm" data-orden-dia="${i}">${esc(o.codigo)} · ${esc(o.placa||o.vehiculo)}</button>`).join('');
  main.innerHTML=`<div class="finanzas jc-diario">${cabecera}
    <div class="jc-barra">${fechaDia(d)}<div class="jc-atajos"><button class="btn-ghost-sm" data-ir-dia="ayer">Ayer</button>
      <button class="btn-ghost-sm" data-ir-dia="hoy">Hoy</button></div></div>
    ${indicadores([['Cobrado',q(x.cobrado)],['Gastos puntuales',q(x.gasto)],['Cobros − gastos',importe(r2(x.cobrado-x.gasto))],['Trabajos',x.trabajos]])}
    <div class="jc-grid jc-par">
      ${panel('Cierre de caja',estadoDia(x)+
        '<div class="jc-acciones"><button class="btn-ghost" data-ver-caja>'+iconoUI('costos')+' Ver caja</button>'+
        '<button class="btn-ghost" data-mov>'+iconoUI('lista')+' Ver registros</button></div>'+
        '<button data-flujo class="jc-texto">Movimientos de fondos y cobros ›</button>')}
      ${panel('Formas de cobro',(pagos||'<p class="muted-sm">Sin cobros.</p>')+
        fila('Comisión de tarjeta',q(x.comision)))}
      ${panel('Actividad de 7 días',semana(datos.slice(-7),d)+(previo.actividad?
        fila('Cobros frente al '+dmy(previo.fecha),(delta>0?'+':'')+importe(delta)):'<p class="muted-sm">Sin actividad una semana antes.</p>'))}
      ${panel('Trabajos y cobros',fila('Valor de trabajos',q(x.generado))+fila('Abonos y cobros diferidos',q(x.abonos))+
        fila('Total cobrado',q(x.cobrado))+'<div class="jc-atajos">'+ordenes+'</div>')}
      ${panel('Servicios realizados',desglose(x.servicios,String))}
      ${panel('Gastos puntuales',desglose(x.gastos))}
    </div></div>`;
  function mover(fecha,conservar=false) {
    main.diaInforme=fecha;
    main.mesInforme=fecha.slice(0,7);
    main.semanaDia=conservar?fin:fecha;
    render(main);
  }
  enlazarFecha(main,d,mover);
  main.querySelectorAll('[data-ir-dia]').forEach(b=>b.onclick=()=>mover(moverDia(hoyISO(),b.dataset.irDia==='ayer'?-1:0)));
  main.querySelectorAll('[data-columna]').forEach(b=>b.onclick=()=>mover(b.dataset.columna,true));
  main.querySelectorAll('[data-orden-dia]').forEach(b=>b.onclick=()=>abrirOrden(x.ordenes[+b.dataset.ordenDia]));
  main.querySelector('[data-mov]').onclick=()=>verRegistros(main,d);
  main.querySelector('[data-ver-caja]').onclick=()=>verCaja(main,d);
  main.querySelector('[data-flujo]').onclick=()=>detalleFlujo(d.slice(0,7),d);
}
