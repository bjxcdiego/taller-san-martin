import { esc } from './utils.js';

export function indicadores(datos) {
  const fichas = datos.map(([titulo, valor]) =>
    '<article><span class="nombre-total">'+iconoUI(iconoDato(titulo))+esc(titulo)+'</span><strong style="--digitos:'+String(valor).length+'" ' + (String(valor).length>10?' class="largo"':'') + '>' + esc(valor) + '</strong></article>');
  return '<div class="summary-grid">' + fichas.join('') + '</div>';
}

export function fila(titulo, dato, nota = '') {
  return '<div class="line"><span>' + esc(titulo) + '<small>' + esc(nota) +
    '</small></span><b>' + esc(dato) + '</b></div>';
}

const iconoDato=t=>t.includes('Trabajo')?'Trabajo':t==='Por cobrar'?'Pendiente':t.includes('Gasto')?'gastos':t.startsWith('Cobrado')?'cobrado':'neta';
const secciones={'Control de caja':'costos','Cierre de caja':'Efectivo','Actividad de 7 días':'actividad','Formas de cobro':'Tarjeta','Servicios realizados':'Trabajo','Gastos puntuales':'gastos','Actividad del mes':'actividad','Distribución estimada':'reparto','Avance del mes':'avance',
  'Trabajos y cobros':'Efectivo','Servicios destacados':'Trabajo','Gastos fijos y sueldos':'costos',
  'Recuento de efectivo':'Efectivo','Movimientos':'lista','Créditos pendientes':'Pendiente','Tarifas fijas':'detalle',
  'Flujo del mes':'Transferencia','Fondos del taller':'Efectivo','Copia de datos':'exportar'};
export function panel(titulo, contenido) {
  return '<section class="card"><h2>' + (secciones[titulo]?iconoUI(secciones[titulo]):'') + esc(titulo) + '</h2>' + contenido + '</section>';
}

const trazos={
  neta:'M3 18 10 11l4 4 7-9M14 6h7v7',
  cobrado:'M18 6 6 18M6 7v11h11',
  gastos:'M6 18 18 6M7 6h11v11',
  costos:'M6 3v3m12-3v3M3 10h18M5 5h14q2 0 2 2v12q0 2-2 2H5q-2 0-2-2V7q0-2 2-2Zm3 10 3 3 5-5',
  Trabajo:'M20 3a6 6 0 0 0-8 7l-9 8a2 2 0 0 0 3 3l8-9a6 6 0 0 0 7-8l-4 4-3-3 3-3',
  Efectivo:'M2 5h20v14H2ZM2 9q4 0 4-4m12 0q0 4 4 4M2 15q4 0 4 4m12 0q0-4 4-4M15 12a3 3 0 1 1-6 0 3 3 0 1 1 6 0',
  Transferencia:'M3 7h17l-4-4m5 14H4l4 4',
  Tarjeta:'M5 5h14q2 0 2 2v10q0 2-2 2H5q-2 0-2-2V7q0-2 2-2ZM3 10h18M7 15h4',
  Pendiente:'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0ZM12 7v5l4 2',
  auto:'M3 11l2-6q.5-1 2-1h10q1.5 0 2 1l2 6M3 11h18v7H3ZM4 18v2h2v-2m12 0v2h2v-2M6 14h2m8 0h2M2 9h1m18 0h1',
  persona:'M16 8a4 4 0 1 1-8 0 4 4 0 1 1 8 0ZM4 20a8 6 0 0 1 16 0Z',
  detalle:'M6 3h12v18l-3-2-3 2-3-2-3 2ZM9 8h6m-6 4h4',
  actividad:'M4 19h16M6 15V9m6 6V4m6 11v-4',
  reparto:'M10 3a9 9 0 1 0 11 11H10ZM14 3v7h7a9 9 0 0 0-7-7Z',
  avance:'M3 18a10 10 0 1 1 18 0M12 14l5-5m-5 5v.1M5 10l1 1m6-6v2',
  lista:'M9 6h12M9 12h12M9 18h12M3 6h1M3 12h1M3 18h1',
  exportar:'M12 3v12m-5-5 5 5 5-5M4 15v5h16v-5'
};
export function iconoUI(id) {
  return `<svg class="ui-icon" aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linejoin="round" stroke-linecap="round"><path d="${trazos[id]||trazos.detalle}"/></svg>`;
}

// Nunca usar los datos de un cliente o una nota compartida como título.
export function tituloTrabajo(r) {
  const destacar=r.tipo==='Trabajo' && r.lineas?.length===1 &&
    r.lineas[0].catalogoId==='svc_28' && r.nota?.trim() &&
    r.estado!=='Por cobrar' && r.estadoAnterior!=='Por cobrar' && r.pago!=='Pendiente' &&
    !r.abonos?.length && !r.cobradoPor && !r.cobradoPorUid && !r.ordenId;
  return destacar ? [r.nota,r.concepto] : [r.concepto,r.nota];
}
