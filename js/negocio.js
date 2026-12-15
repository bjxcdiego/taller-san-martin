import { RET, r2 } from './utils.js';

export function gestionaNegocio(rol) {
  return rol === 'dueno' || rol === 'admin';
}

export function puedeEditar(usuario, registro) {
  if (!usuario?.activo || !usuario.uid || !registro || registro.estado === 'Anulado') return false;
  return gestionaNegocio(usuario.rol) || (usuario.rol === 'operador' &&
    registro.creadoPorUid === usuario.uid && ['Trabajo', 'Gasto'].includes(registro.tipo)
    && registro.concepto !== RET);
}

// Un registro de trabajo puede contener varias líneas. Un abono solo mueve dinero.
export function esServicio(r) {
  return r.tipo === 'Trabajo' && !['Anticipo', 'Abono', 'Saldo'].includes(r.clase);
}

export function informeMensual(registros, fijos, config, mes) {
  const enMes = fecha => fecha?.slice(0, 7) === mes;
  const centavos = n => Math.round((Number(n) || 0) * 100);
  let cobrado = 0, generado = 0, gastos = 0, retiros = 0, pendiente = 0;
  let comisiones = 0, trabajos = 0;
  for (const r of registros) {
    if (r.estado === 'Anulado') continue;
    const monto = centavos(r.monto);
    if (r.tipo === 'Trabajo') {
      if (enMes(r.fecha) && esServicio(r)) {
        generado += monto;
        trabajos++;
      }
      if (r.estado === 'Por cobrar') pendiente += monto;
      if (r.estado === 'Pagado' && enMes(r.fechaPago)) {
        cobrado += monto;
        if (r.pago === 'Tarjeta') comisiones += centavos(r.comision);
      }
    } else if (enMes(r.fecha)) {
      if (r.tipo === 'Retiro' || r.concepto === RET) retiros += monto;
      else if (r.tipo === 'Gasto') gastos += monto;
    }
  }
  const vigentes = fijos.filter(f => f.activo !== false &&
    (!f.desde || f.desde.slice(0,7) <= mes) && (!f.hasta || f.hasta.slice(0,7) >= mes));
  const costos = vigentes.reduce((n,f) => n + centavos(f.montoMensual), 0);
  const neta = cobrado - gastos - comisiones - costos;
  const impuestos = Math.round(cobrado * config.impuestosPct);
  const base = Math.max(0, neta - impuestos);
  const reserva = Math.round(base * config.reservaPct);
  const reinversion = Math.round(base * config.reinversionPct);
  const disponible = base - reserva - reinversion - retiros;
  const valores = { cobrado, generado, gastos, retiros, pendiente, comisiones,
    costos, neta, impuestos, reserva, reinversion, disponible };
  return {
    ...Object.fromEntries(Object.entries(valores).map(([k,v]) => [k, r2(v/100)])),
    trabajos, faltanFijos: !vigentes.length || vigentes.some(f => !Number(f.montoMensual))
  };
}
