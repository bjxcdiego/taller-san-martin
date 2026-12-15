import { r2, RET } from './utils.js';

export const abonosActivos=r=>(r.abonos||[]).filter(a=>!a.baja);
export const abonado=r=>r2(abonosActivos(r).reduce((s,a)=>s+a.monto,0));
export const saldoFiado=r=>r.estado==='Por cobrar'?r2(r.monto-abonado(r)):0;

// Proyección de lectura. El documento conserva su fecha de trabajo y el importe original.
export function* desglosar(datos) {
  for(const r of datos) {
    if(!r.abonos?.length || r.ordenId || r.estado==='Anulado') { yield r; continue; }
    yield {...r,estado:'Realizado',fechaPago:''};
    for(const a of abonosActivos(r)) yield {tipo:'Trabajo',clase:'Abono',estado:'Pagado',
      fecha:r.fecha,fechaPago:a.fecha,monto:a.monto,pago:a.pago,comision:a.comision,
      horaPago:a.hora,perfil:a.perfil,concepto:'Abono · '+r.concepto,correlativo:r.correlativo};
    if(saldoFiado(r)>0) yield {...r,clase:'Saldo',monto:saldoFiado(r),original:r};
  }
}

export const cuentas=['Caja','Banco','Reserva','Reinversión'];
export function fondos(eventos=[],mes='9999-12') {
  const saldos={Caja:0,Banco:0,Reserva:0,'Reinversión':0};
  for(const e of eventos) {
    if(e.baja || e.fecha.slice(0,7)>mes) continue;
    if(e.origen!=='Aporte') saldos[e.origen]=r2(saldos[e.origen]-e.monto);
    saldos[e.destino]=r2(saldos[e.destino]+e.monto);
  }
  return saldos;
}

// Libro de movimientos efectivos. El día siempre es el de la entrada o salida.
export function libroMes(datos,eventos=[],mes) {
  const filas=[];
  for(const r of desglosar(datos)) {
    const cobro=r.tipo==='Trabajo';
    if(r.estado==='Anulado' || (cobro && r.estado!=='Pagado')) continue;
    const fecha=cobro?r.fechaPago:r.fecha;
    if(fecha?.slice(0,7)!==mes) continue;
    const cuenta=r.pago==='Efectivo'?'Caja':'Banco';
    const comision=cobro && r.pago==='Tarjeta'?Number(r.comision||0):0;
    const tipo=cobro?'Cobro':r.fijoId?'Pago fijo':r.tipo==='Retiro'||r.concepto===RET?'Retiro':'Gasto';
    filas.push({fecha,hora:(cobro && r.horaPago)||r.hora||'',perfil:(cobro && r.cobradoPor)||r.perfil,
      tipo,concepto:r.concepto,numero:r.correlativo,medio:r.pago,monto:Number(r.monto),comision,
      origen:cobro?'':cuenta,destino:cobro?cuenta:''});
  }
  for(const e of eventos) {
    if(e.baja || e.fecha.slice(0,7)!==mes) continue;
    filas.push({fecha:e.fecha,hora:e.hora,perfil:e.perfil,tipo:e.origen==='Aporte'?'Aporte':'Traslado',
      concepto:e.origen+' → '+e.destino,origen:e.origen,destino:e.destino,monto:e.monto,comision:0});
  }
  return filas.sort((a,b)=>(b.fecha+b.hora).localeCompare(a.fecha+a.hora));
}

export function variacion(fila,cuenta) {
  if(fila.origen===cuenta) return -fila.monto;
  if(fila.destino===cuenta) return r2(fila.monto-fila.comision);
  return 0;
}

export function flujoMes(datos,eventos=[],mes) {
  const filas=libroMes(datos,eventos,mes);
  const sumar=valor=>filas.reduce((s,f)=>s+Math.round(100*valor(f)),0)/100;
  const movimiento=Object.fromEntries(cuentas.map(c=>[c,sumar(f=>variacion(f,c))]));
  return {movimiento,total:fondos(eventos,mes),filas,pagos:sumar(f=>f.tipo==='Pago fijo'?f.monto:0),
    aportes:sumar(f=>f.tipo==='Aporte'?f.monto:0)};
}

export function estimacion(r,mes,hoy,diasTrabajo) {
  const [y,m]=mes.split('-').map(Number);
  const dias=new Date(Date.UTC(y,m,0)).getUTCDate();
  const factor=mes===hoy.slice(0,7)?dias/Number(hoy.slice(-2)):1;
  const contribucion=r2(r.cobrado-r.gastos-r.comisiones);
  const equilibrio=contribucion>0 && r.costos>0 ? r2(r.costos*r.cobrado/contribucion):null;
  return {equilibrio,meta:equilibrio===null?null:r2(equilibrio/diasTrabajo),
    cobrado:r2(r.cobrado*factor),neta:r2(contribucion*factor-r.costos)};
}

// Solo se descuentan costos vinculados a una orden. Sin repartirlos arbitrariamente entre servicios.
export function produccion(registros,ordenes,mes) {
  const importes=new Map(),costos=new Map(),margenes=[];
  const sumar=(map,k,n)=>map.set(k,r2((map.get(k)||0)+Number(n||0)));
  for(const r of registros) {
    if(r.estado==='Anulado') continue;
    if(r.ordenId && r.tipo==='Gasto' && r.concepto!==RET) sumar(costos,r.ordenId,r.monto);
    if(r.tipo==='Trabajo' && !r.ordenId && r.fecha?.slice(0,7)===mes)
      for(const l of r.lineas?.length?r.lineas:[r]) sumar(importes,l.concepto,l.monto);
  }
  for(const o of ordenes) {
    if(o.estado==='Cancelada'||o.fechaTrabajo?.slice(0,7)!==mes) continue;
    for(const l of o.items||[]) if(!l.anulado) sumar(importes,l.concepto,l.monto);
    if(costos.has(o.id)) margenes.push({codigo:o.codigo,importe:o.total,costo:costos.get(o.id),
      margen:r2(o.total-costos.get(o.id))});
  }
  return {importes:[...importes].sort((a,b)=>b[1]-a[1]),margenes};
}
