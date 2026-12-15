import { S, resumenHoy } from './state.js';
import { filaMovimiento } from './anulaciones.js';
import { abrirOrden, solicitarAnulacion } from './ordenes.js';
import { q, dmy, esc } from './utils.js';
import { indicadores, fila, panel } from './vistas.js';

function historial(main, hoy) {
  const cont=main.querySelector('#historial');
  let filtro=main.dataset?.filtroCaja || 'hoy';
  let limite=30;
  function pintar() {
    const registros=filtro==='hoy' ? hoy : filtro==='anulados' ?
      S.registros.filter(r=>r.estado==='Anulado') : S.registros;
    const html=registros.slice(0,limite).map(r=>{
      if (r.id) return filaMovimiento(r);
      return fila(r.concepto,q(r.monto),'Trabajo de taller · Los cobros se registran por separado')+
        '<button class="btn-ghost-sm" data-ver-ot="'+esc(r.ordenId)+'">Ver orden</button>';
    }).join('');
    cont.innerHTML=`<div class="pill-row">
      ${[['hoy','Hoy'],['todos','Historial'],['anulados','Anulados']].map(([id,nombre])=>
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
  const { r, registrosHoy, pendientes } = resumenHoy();
  const fondo = Number(S.config.fondoCajaSugerido);
  const esperado = fondo + r.efI - r.efG - r.efR;
  const linea = x => fila(x.concepto, q(x.monto),
    [dmy(x.fecha), x.perfil, x.pago, x.estado, x.tipo, x.nota].filter(Boolean).join(' · '));
  main.innerHTML = '<h1>Hoy / Caja</h1>' +
    indicadores([['Cobrado hoy',q(r.I)],['Trabajos',r.n],['Gastos',q(r.G)],['Por cobrar',q(r.P)]]) +
    panel('Recuento de efectivo', fila('Fondo sugerido',q(fondo)) +
      fila('Cobros en efectivo',q(r.efI)) + fila('Gastos en efectivo',q(r.efG)) +
      fila('Retiros en efectivo',q(r.efR)) + fila('Debe haber',q(esperado)) +
      '<div class="field"><label for="contado">Efectivo contado en Q</label>' +
      '<input id="contado" type="number" min="0" step="0.01" inputmode="decimal"></div>' +
      '<p role="status" id="diferencia">El recuento es de consulta. Aún no guarda cierres.</p>') +
    panel('Movimientos','<div id="historial"></div>') +
    panel('Fiados pendientes', pendientes.map(x=>linea(x) + (x.ordenId ?
      '<button class="btn-ghost" data-cobrar="'+esc(x.ordenId)+'">Ver orden y cobrar</button>' : '')).join('') || 'No hay fiados pendientes.');
  historial(main,registrosHoy);
  main.querySelectorAll('[data-cobrar]').forEach(btn=>btn.onclick=()=>{
    const o = S.ordenes.find(x=>x.id===btn.dataset.cobrar);
    if(o) abrirOrden(o);
  });
  main.querySelector('#contado').oninput = e => {
    const diferencia = Math.round((e.target.valueAsNumber - esperado)*100)/100;
    main.querySelector('#diferencia').textContent = !e.target.value || !e.target.validity.valid
      ? 'Ingresa el efectivo contado.' : diferencia === 0 ? 'La caja cuadra.' :
        (diferencia < 0 ? 'Faltan ' : 'Sobran ') + q(Math.abs(diferencia));
  };
}
