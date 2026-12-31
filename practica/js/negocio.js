import { desglosar } from './flujos.js';
import { costosMes, ajustesMes } from './periodos.js';
import { RET, r2 } from './utils.js';

export function gestionaNegocio(rol) {
  return rol === 'dueno' || rol === 'admin';
}

export function puedeEditar(usuario, registro) {
  if (!usuario?.activo || !usuario.uid || !registro || registro.estado === 'Anulado') return false;
  return gestionaNegocio(usuario.rol) || (usuario.rol === 'operador' &&
    registro.creadoPorUid === usuario.uid && ['Trabajo', 'Gasto'].includes(registro.tipo)
    && !registro.fijoId && registro.concepto !== RET);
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
  for (const r of desglosar(registros)) {
    if (r.fijoId || r.estado === 'Anulado') continue;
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
  const vigentes=costosMes(fijos,mes);
  config=ajustesMes(config,mes);
  const costos=vigentes.reduce((n,f)=>n+centavos(f.importe),0);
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
    trabajos, faltanFijos: !vigentes.length || vigentes.some(f=>f.pendiente)
  };
}

// El eje de caja usa la fecha del cobro. Los servicios usan la fecha del trabajo.
export function actividadMensual(registros,ordenes,mes) {
  const [y,m]=mes.split('-').map(Number);
  const dias=Array.from({length:new Date(Date.UTC(y,m,0)).getUTCDate()},(_,i)=>({dia:i+1,cobros:0,gastos:0}));
  const pagos=new Map(), gastos=new Map(), servicios=new Map();
  const sumar=(grupo,nombre,valor)=>grupo.set(nombre,r2((grupo.get(nombre)||0)+Number(valor)));
  const dia=fecha=>fecha?.slice(0,7)===mes ? dias[+fecha.slice(8)-1] : null;
  const contar=l=>sumar(servicios,l.concepto || 'Otro trabajo',l.cantidad || 1);
  for(const r of desglosar(registros)) {
    if (r.fijoId || r.estado==='Anulado') continue;
    const d=dia(r.fecha);
    const cobro=dia(r.fechaPago);
    if (r.tipo==='Trabajo' && r.estado==='Pagado' && cobro) {
      cobro.cobros=r2(cobro.cobros+Number(r.monto));
      sumar(pagos,r.pago || 'Otros',r.monto);
    }
    if (!d) continue;
    if (r.tipo==='Gasto' && r.concepto!==RET) {
      d.gastos=r2(d.gastos+Number(r.monto));
      sumar(gastos,r.concepto || 'Otros',r.monto);
    }
    if (esServicio(r) && !r.ordenId) (r.lineas?.length?r.lineas:[r]).forEach(contar);
  }
  for(const o of ordenes) {
    if(o.estado!=='Cancelada' && dia(o.fechaTrabajo))
      (o.items||[]).filter(l=>!l.anulado).forEach(contar);
  }
  const ordenar=map=>[...map].sort((a,b)=>b[1]-a[1]);
  return {dias,pagos:ordenar(pagos),gastos:ordenar(gastos),servicios:ordenar(servicios)};
}
