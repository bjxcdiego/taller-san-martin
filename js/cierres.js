import { cabeceraCaja } from './historial-caja.js';
import { abonosActivos, saldoFiado } from './flujos.js';
import { panelCaja, enlazarCaja } from './arqueo.js';
import { S, resumenHoy } from './state.js';
import { filaMovimiento } from './anulaciones.js';
import { cobrable } from './fiados.js';
import { abrirOrden, solicitarAnulacion, solicitarCobro } from './ordenes.js';
import { q, dmy, esc, hoyISO, r2 } from './utils.js';
import { indicadores, fila, panel } from './vistas.js';

function historial(main, hoy) {
  const cont=main.querySelector('#historial');
  let filtro=main.dataset?.filtroCaja || 'hoy';
  let limite=30;
  function pintar() {
    const registros=filtro==='hoy' ? hoy : filtro==='anulados' ?
      S.registros.filter(r=>r.estado==='Anulado') : S.registros;
    const html=registros.slice(0,limite).map(r=>{
      if(filtro==='hoy' && r.abonos?.length && r.estado!=='Anulado') {
        const abonos=abonosActivos(r).filter(a=>a.fecha===hoyISO());
        const cobrado=r2(abonos.reduce((n,a)=>n+a.monto,0));
        return fila('Abonos · '+r.concepto,q(cobrado),
          ['Trabajo '+q(r.monto),'Saldo '+q(saldoFiado(r)),...abonos.map(a=>a.pago+' '+q(a.monto)),
            'Detalle en Registros'].join(' · '));
      }
      if (r.id) return filaMovimiento(r);
      return fila(r.concepto,q(r.monto),'Trabajo de taller · Los cobros se registran por separado')+
        '<button class="btn-ghost-sm" data-ver-ot="'+esc(r.ordenId)+'">Ver orden</button>';
    }).join('');
    cont.innerHTML=`<div class="pill-row">
      ${[['hoy','Hoy'],['todos','Todos'],['anulados','Anulados']].map(([id,nombre])=>
      `<button class="pill ${filtro===id?'active':''}" data-filtro="${id}">${nombre}</button>`).join('')}</div>
      ${html || '<p class="muted-sm">No hay movimientos en esta vista.</p>'}
      ${registros.length>limite?'<button class="btn-ghost" id="ver-mas">Ver más</button>':''}`;
  }
  cont.onclick=e=>{
    const b=e.target.closest('button');
    if(!b) return;
    if(b.dataset.filtro) {
      filtro=b.dataset.filtro;
      main.dataset.filtroCaja=filtro;
      limite=30;
      pintar();
    } else if(b.id==='ver-mas') {
      limite+=30;
      pintar();
    } else if(b.dataset.anularReg) {
      const r=S.registros.find(x=>x.id===b.dataset.anularReg);
      if(r) solicitarAnulacion(r);
    } else if(b.dataset.verOt) {
      const o=S.ordenes.find(x=>x.id===b.dataset.verOt);
      if(o) abrirOrden(o);
    }
  };
  pintar();
}

export function renderCierres(main) {
  if(main.agenda) return cabeceraCaja(main,renderCierres);
  const { r, registrosHoy, pendientes } = resumenHoy();
  const linea = x => fila(x.concepto, q(saldoFiado(x)),
    [dmy(x.fecha), x.perfil, x.pago, x.estado, x.tipo, x.nota].filter(Boolean).join(' · '));
  cabeceraCaja(main,renderCierres,
    indicadores([['Cobrado hoy',q(r.I)],['Trabajos',r.n],['Gastos',q(r.G)],['Por cobrar',q(r.P)]]) +
    '<div class="caja-grid"><div>'+panel('Recuento de efectivo',panelCaja()) +
    panel('Créditos pendientes', pendientes.map(x=>linea(x) + (x.ordenId ?
      '<button class="btn-ghost" data-cobrar="'+esc(x.ordenId)+'">Ver orden y cobrar</button>' : cobrable(x) ?
      '<button class="btn-ghost" data-fiado="'+esc(x.id)+'">Cobrar crédito</button>' : '')).join('') || 'No hay créditos pendientes.')+
    '</div>'+panel('Movimientos','<div id="historial"></div>')+'</div>');
  main.querySelectorAll('[data-fiado]').forEach(btn=>btn.onclick=()=>{
    const r=S.registros.find(x=>x.id===btn.dataset.fiado);
    if (r) solicitarCobro(r);
  });
  historial(main,registrosHoy);
  main.querySelectorAll('[data-cobrar]').forEach(btn=>btn.onclick=()=>{
    const o = S.ordenes.find(x=>x.id===btn.dataset.cobrar);
    if(o) abrirOrden(o);
  });
  enlazarCaja(main);
}
