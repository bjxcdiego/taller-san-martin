import { S, resumenHoy } from './state.js';
import { abrirOrden } from './ordenes.js';
import { q, dmy, esc } from './utils.js';
import { indicadores, fila, panel } from './vistas.js';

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
    panel('Movimientos registrados hoy', registrosHoy.map(linea).join('') || 'Todavía no hay movimientos.') +
    panel('Fiados pendientes', pendientes.map(x=>linea(x) + (x.ordenId ?
      '<button class="btn-ghost" data-cobrar="'+esc(x.ordenId)+'">Ver orden y cobrar</button>' : '')).join('') || 'No hay fiados pendientes.');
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
