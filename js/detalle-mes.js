import { S, puedeVerFinanzas } from './state.js';
import { ventana } from './dialogo.js';
import { fila, iconoUI } from './vistas.js';
import { q, dmy, esc } from './utils.js';
import { nombreMes } from './periodos.js';
import { libroMes } from './flujos.js';

const titulos={neta:'Ganancia neta',cobrado:'Cobrado',gastos:'Gastos puntuales',costos:'Fijos y sueldos',comisiones:'Comisiones de tarjeta'};
export const importe=n=>(n<0?'−':'')+q(Math.abs(n));
const filasMes=['cobrado','gastos','costos','comisiones'];

export function tarjetasMes(r) {
  return `<div class="totales-mes">${['neta','cobrado','gastos','costos'].map(k=>{
    const monto=importe(r[k]);
    return `<button type="button" data-total="${k}" aria-haspopup="dialog"
      class="total-mes ${monto.length>10?'extenso':''}" aria-label="${titulos[k]} ${monto} · Ver detalle">
      <span class="nombre-total">${iconoUI(k)}${titulos[k]}<i aria-hidden="true">›</i></span>
      <strong style="--digitos:${monto.length}">${monto}</strong></button>`;
  }).join('')}</div>`;
}

// El informe distingue el mes de la factura del día en que salió el dinero.
export function partidasMes(k,mes,registros,fijos) {
  if(k==='costos') return fijos.map(f=>({
    titulo:f.concepto,monto:f.pendiente?null:f.importe,
    detalle:f.pendiente?'Sin definir':f.pagoMes?'Pagado · '+f.pagoMes.pago+' · '+dmy(f.pagoMes.fecha):
      f.importe?'Por pagar':'Sin importe'
  }));
  return libroMes(registros,[],mes)
    .filter(f=>k==='gastos'?f.tipo==='Gasto':f.tipo==='Cobro' && (k!=='comisiones'||f.comision>0))
    .map(f=>({titulo:f.concepto,monto:k==='comisiones'?f.comision:f.monto,
      detalle:[dmy(f.fecha),f.numero&&'#'+f.numero,f.medio,f.perfil].filter(Boolean).join(' · ')}));
}

export function abrirTotal(k,mes,r,fijos,registros=S.registros,desdeNeta=false) {
  if(!puedeVerFinanzas() || !Object.hasOwn(titulos,k)) return;
  const total=`<div class="importe-mes"><span>${nombreMes(mes)}</span><b>${importe(r[k])}</b></div>`;
  const aviso=r.faltanFijos && ['neta','costos'].includes(k)?
    '<p class="provisional">Hay gastos fijos sin definir.</p>':'';
  if(k==='neta') {
    const d=ventana(titulos[k],`<div class="calculo-mes">${total}${aviso}
      ${filasMes.map(c=>`<button data-partida="${c}"><span>${titulos[c]}</span>
        <b>${c!=='cobrado'&&r[c]?'−':''}${q(r[c])}</b><i aria-hidden="true">›</i></button>`).join('')}</div>`);
    d.querySelectorAll('[data-partida]').forEach(b=>b.onclick=()=>abrirTotal(b.dataset.partida,mes,r,fijos,registros,true));
    return;
  }
  const lista=partidasMes(k,mes,registros,fijos);
  const d=ventana(titulos[k],`<div class="calculo-mes">
    ${desdeNeta?'<button class="volver-neto">‹ Ganancia neta</button>':''}
    ${total}${aviso}<div id="partidas"></div>
    <button class="btn-ghost full" id="mas-partidas" hidden>Mostrar más</button></div>`);
  if(desdeNeta) d.querySelector('.volver-neto').onclick=()=>abrirTotal('neta',mes,r,fijos,registros);
  const mas=d.querySelector('#mas-partidas');
  let limite=0;
  function pintar() {
    limite+=30;
    d.querySelector('#partidas').innerHTML=lista.slice(0,limite).map(p=>
      fila(p.titulo,p.monto==null?'—':q(p.monto),p.detalle)).join('') ||
      `<p class="muted-sm">${esc(k==='costos'?'Sin gastos fijos configurados.':'Sin movimientos en este mes.')}</p>`;
    mas.hidden=limite>=lista.length;
  }
  mas.onclick=pintar;
  pintar();
}
