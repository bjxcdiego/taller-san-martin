import { S } from './state.js';
import { q } from './utils.js';
import { fila, panel } from './vistas.js';

export function renderOrdenes(main) {
  const activas = S.ordenes.filter(o => !['Entregado','Cancelada'].includes(o.estado));
  main.innerHTML = '<h1>En taller</h1>' + panel('Órdenes activas', activas.map(o => {
    const gasto = S.registros.reduce((n,r) => r.ordenId === o.id && r.tipo === 'Gasto' &&
      r.estado !== 'Anulado' ? n + Number(r.monto) : n, 0);
    return fila([o.codigo || o.id, o.placa, o.vehiculo].filter(Boolean).join(' · '),
      o.estado, 'Gastos vinculados ' + q(gasto));
  }).join('') || 'No hay vehículos en reparación.');
}
