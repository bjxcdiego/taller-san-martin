// Las fechas son días civiles de Guatemala. UTC solo sirve para sumar días sin desfases.
import { r2, RET } from './utils.js';
import { desglosar, abonosActivos } from './flujos.js';
import { esServicio } from './negocio.js';
import { movimientosOrdenes } from './orden-modelo.js';

export const moverDia=(d,n)=>new Date(Date.parse(d+'T00:00:00Z')+n*86400000).toISOString().slice(0,10);
export const lunes=d=>(new Date(d+'T00:00:00Z').getUTCDay()+6)%7;
export const finMes=m=>new Date(Date.UTC(+m.slice(0,4),+m.slice(-2),0)).toISOString().slice(0,10);
export const estados={
  cuadrada:'Cuadrada', diferencia:'Diferencia', auto:'Sin recuento',
  cambio:'Cambió el efectivo', falta:'Sin cierre', baja:'Anulado',
  curso:'En curso', antiguo:'Cierre anterior', vacio:'Sin actividad'
};
export const requiere=x=>['diferencia','auto','cambio','falta','baja'].includes(x.estado);
export const coincide=(x,f)=>!f || (f==='revisar'?requiere(x):x.estado===f);

// Indexar una vez por consulta. Un crédito conserva su fecha de trabajo y cada abono su fecha de cobro.
export function jornadas({registros,ordenes,config,cierres},desde,hasta,hoy,efectivoDia) {
  const dias=new Map();
  for(let d=desde;d<=hasta;d=moverDia(d,1)) dias.set(d,{
    fecha:d,registros:[],eventos:[],cierres:[],ordenes:[],pagos:new Map(),servicios:new Map(),
    gastos:new Map(),cobrado:0,gasto:0,trabajos:0,generado:0,abonos:0,comision:0,actividad:false
  });
  const sumar=(map,k,n)=>map.set(k,r2((map.get(k)||0)+n));
  const servicio=(x,l)=>sumar(x.servicios,l.concepto||'Otro trabajo',Number(l.cantidad)||1);
  for(const r of registros) {
    if(r.estado==='Anulado') continue;
    const fechas=new Set([r.fecha]);
    if(r.tipo==='Trabajo') {
      if(r.abonos?.length && !r.ordenId) for(const a of abonosActivos(r)) fechas.add(a.fecha);
      else if(r.estado==='Pagado') fechas.add(r.fechaPago);
    }
    for(const fecha of fechas) dias.get(fecha)?.registros.push(r);
  }
  for(const e of config.fondos||[]) if(!e.baja && (e.origen==='Caja'||e.destino==='Caja'))
    dias.get(e.fecha)?.eventos.push(e);
  for(const c of cierres) dias.get(c.fecha)?.cierres.push(c);
  for(const o of ordenes) {
    const x=dias.get(o.fechaTrabajo);
    if(!x || o.estado==='Cancelada'||!(o.total>0)) continue;
    x.ordenes.push(o);
    for(const l of o.items||[]) if(!l.anulado) servicio(x,l);
  }
  for(const r of desglosar([...registros,...movimientosOrdenes(ordenes)])) {
    if(r.estado==='Anulado'||r.fijoId) continue;
    const x=dias.get(r.fecha),p=dias.get(r.fechaPago),n=Number(r.monto)||0;
    if(r.tipo==='Trabajo') {
      if(x && esServicio(r)) {
        x.trabajos++; x.generado=r2(x.generado+n);
        if(!r.ordenId) for(const l of r.lineas?.length?r.lineas:[r]) servicio(x,l);
      }
      if(p && r.estado==='Pagado') {
        p.cobrado=r2(p.cobrado+n);
        sumar(p.pagos,r.pago||'Otros',n);
        if(r.clase==='Abono'||r.fecha!==r.fechaPago) p.abonos=r2(p.abonos+n);
        if(r.pago==='Tarjeta') p.comision=r2(p.comision+Number(r.comision||0));
      }
    } else if(x && r.tipo==='Gasto' && r.concepto!==RET) {
      x.gasto=r2(x.gasto+n);
      sumar(x.gastos,r.concepto||'Otros',n);
    }
  }
  for(const x of dias.values()) {
    const d=x.fecha;
    x.actividad=!!(x.registros.length||x.eventos.length||x.ordenes.length);
    x.caja=efectivoDia(d,x.registros,x.eventos);
    const c=x.cierres.find(v=>v.id===d&&v.revision);
    x.cierre=c;
    x.cambio=!!c&&!c.anulado&&Object.keys(x.caja).some(k=>x.caja[k]!==Number(c[k]||0));
    x.estado=c?(c.anulado?'baja':c.automatico?'auto':x.cambio?'cambio':
      c.contado==null||c.diferencia==null?'antiguo':c.diferencia?'diferencia':'cuadrada'):
      x.cierres.length?'antiguo':!x.actividad?'vacio':d===hoy?'curso':'falta';
  }
  return [...dias.values()];
}

export function balanceCierres(dias) {
  let faltantes=0,sobrantes=0;
  for(const {cierre:c} of dias) {
    if(!c||c.anulado||c.automatico||c.contado==null||!Number.isFinite(c.diferencia)) continue;
    if(c.diferencia<0) faltantes=r2(faltantes-c.diferencia);
    else sobrantes=r2(sobrantes+c.diferencia);
  }
  return {faltantes,sobrantes,neto:r2(sobrantes-faltantes)};
}
