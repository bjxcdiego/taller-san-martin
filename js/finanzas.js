import { S, puedeVerFinanzas, movimientos } from './state.js';
import { q, hoyISO, MESES, esc } from './utils.js';
import { informeMensual } from './negocio.js';
import { indicadores, fila, panel } from './vistas.js';

let periodo = '';
export function renderFinanzas(main) {
  if (!puedeVerFinanzas()) return main.replaceChildren();
  const actual = hoyISO().slice(0,7);
  const mes = periodo || actual;
  const [y, m] = mes.split('-').map(Number);
  const anterior = new Date(Date.UTC(y, m-2, 1)).toISOString().slice(0,7);
  const informe = p => informeMensual(movimientos(), S.gastosFijos, S.config, p);
  const r = informe(mes);
  const previo = informe(anterior);
  const delta = Math.abs(r.cobrado - previo.cobrado);
  const resumen = delta === 0 ? 'El cobro coincide con el mes anterior.' :
    'Se cobraron ' + q(delta) + (r.cobrado > previo.cobrado ? ' más' : ' menos') +
    ' que en ' + MESES[Number(anterior.slice(-2))-1].toLowerCase() + '.';
  const aviso = r.faltanFijos
    ? '<p class="chip chip-warn">Cálculo provisional. Faltan gastos fijos o sueldos por completar.</p>' : '';
  const porcentaje = n => Number((100*n).toFixed(2)) + '%';
  main.innerHTML = '<h1>Finanzas</h1><div class="field"><label for="periodo">Mes del informe</label>' +
    '<input type="month" id="periodo" value="' + esc(mes) + '" max="' + actual + '"></div>' +
    indicadores([['Ganancia neta',q(r.neta)],['Cobrado',q(r.cobrado)],
      ['Gastos puntuales',q(r.gastos)],['Fijos y sueldos',q(r.costos)]]) +
    panel('Cómo va el taller', aviso + '<p>' + esc(resumen) + '</p>' +
      (mes === actual ? '<small>El mes actual sigue abierto. La comparación usa el mes anterior completo.</small>' : '') +
      fila('Trabajos registrados', r.trabajos, 'Cada orden se cuenta una vez al marcarla lista o entregada. Los pagos no suman trabajos.') +
      fila('Generado en trabajos',q(r.generado),'Incluye fiados del mes. Los abonos solo suman al cobro.') +
      fila('Por cobrar hoy',q(r.pendiente),'Fiados pendientes de todos los meses.') +
      fila('Comisiones de tarjeta',q(r.comisiones),'Ya descontadas de la ganancia neta.')) +
    panel('Distribución estimada',fila('Ganancia neta',q(r.neta),'Cobros menos gastos, comisiones y sueldos.') +
      fila('Impuestos',q(r.impuestos),porcentaje(S.config.impuestosPct) + ' de lo cobrado') +
      fila('Reserva',q(r.reserva),porcentaje(S.config.reservaPct) + ' después de impuestos') +
      fila('Reinversión',q(r.reinversion),porcentaje(S.config.reinversionPct) + ' después de impuestos') +
      fila('Retiros realizados',q(r.retiros)) +
      fila(r.disponible < 0 ? 'Retiros por encima del reparto' : 'Disponible estimado', q(Math.abs(r.disponible)),
        'Usa los porcentajes actuales. El saldo real de caja se consulta en Hoy / Caja.'));
  main.querySelector('#periodo').onchange = e => {
    const valor = e.target.value;
    if (/^20\d\d-(0[1-9]|1[0-2])$/.test(valor) && valor <= actual) periodo = valor;
    renderFinanzas(main);
  };
}
