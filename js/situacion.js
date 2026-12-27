import { verCaja } from './consulta.js';
import { S, resumenHoy, puedeVerFinanzas } from './state.js';
import { q, r2, dmy, esc, hoyISO } from './utils.js';
import { ventana } from './dialogo.js';
import { efectivoDia } from './arqueo.js';
import { saldoFiado } from './flujos.js';
import { fila, iconoUI } from './vistas.js';
import { abrirOrden, solicitarCobro } from './ordenes.js';

// Un saldo puede proceder de otro mes. Solo se muestra en la vista actual.
export function avisosMes(r,fijos,cierres,registros,fondos,mes,hoy=hoyISO()) {
  const filas=[];
  const agregar=(id,nombre,dato,estado='normal')=>filas.push({id,nombre,dato,estado});
  const actual=mes===hoy.slice(0,7);
  if(actual) {
    const cierre=cierres.filter(c=>!c.anulado && c.revision && c.fecha<=hoy)
      .sort((a,b)=>b.fecha.localeCompare(a.fecha))[0];
    if(cierre) {
      const caja=efectivoDia(cierre.fecha,registros,fondos);
      const modificado=Object.keys(caja).some(k=>caja[k]!==Number(cierre[k]||0));
      const dif=cierre.diferencia;
      if(cierre.automatico && !modificado) agregar('cierre','Cierre · '+dmy(cierre.fecha),'Sin recuento','revisar');
      else if(modificado||dif) agregar('cierre','Cierre · '+dmy(cierre.fecha),
        modificado?'Cambió el efectivo':(dif<0?'Faltan ':'Sobran ')+q(Math.abs(dif)),'alerta');
    }
    if(r.pendiente>0) agregar('cobros','Por cobrar · total',q(r.pendiente),'revisar');
  }
  const pendientes=fijos.filter(x=>!x.pagoMes && x.importe>0);
  const pagar=r2(pendientes.reduce((s,x)=>s+x.importe,0));
  const sinMonto=fijos.filter(x=>x.pendiente).length;
  if(!fijos.length||sinMonto)
    agregar('definir','Gastos fijos',sinMonto?sinMonto+' sin definir':'Sin configurar','revisar');
  if(pendientes.length) agregar('pagos','Fijos por pagar · '+pendientes.length,q(pagar),'revisar');
  else if(fijos.length && !sinMonto) agregar('pagos','Gastos fijos','Al día','bien');
  agregar('disponible',r.disponible<0?'Exceso de retiros':'Disponible estimado',q(Math.abs(r.disponible)),r.disponible<0?'alerta':'normal');
  return filas;
}

export function situacion(r,fijos,mes) {
  const filas=avisosMes(r,fijos,S.cierres,S.registros,S.config.fondos||[],mes);
  return `<section class="situacion" aria-label="Situación del taller">
    <h2>${iconoUI('actividad')}Situación del taller</h2>
    <div>${filas.map(x=>`<button data-aviso="${x.id}" class="${x.estado}" type="button">
      <span>${esc(x.nombre)}</span><strong>${esc(x.dato)}</strong></button>`).join('')}</div>
  </section>`;
}

export function enlazarSituacion(main,r,mes) {
  function ir(tab) {
    if(tab==='admin') {
      main.mesCostos=mes;
      main.gestion='costos';
    }
    document.querySelector('#side-nav [data-tab="'+tab+'"]')?.click();
  }
  main.querySelectorAll('[data-aviso]').forEach(b=>b.onclick=()=>{
    if(!puedeVerFinanzas()) return;
    const id=b.dataset.aviso;
    if(id==='disponible') {
      const monto=n=>(n<0?'−':'')+q(Math.abs(n));
      ventana('Distribución estimada',fila('Ganancia neta',monto(r.neta))+
        fila('Impuestos',q(r.impuestos))+fila('Reserva',q(r.reserva))+fila('Reinversión',q(r.reinversion))+
        fila('Retiros',q(r.retiros))+`<div class="disponible${r.disponible<0?' deficit':''}">${fila('Disponible estimado',monto(r.disponible))}</div>`+
        (r.faltanFijos?'<p class="provisional">Quedan costos por definir.</p>':''));
    } else if(id==='cobros') {
      const lista=resumenHoy().pendientes;
      const d=ventana('Por cobrar · todos los meses',lista.map((x,i)=>`<button type="button" class="por-cobrar" data-saldo="${i}">
        ${fila(x.concepto,q(saldoFiado(x)),[dmy(x.fecha),x.placa,x.nota].filter(Boolean).join(' · '))}</button>`).join('')||'<p>Sin saldos pendientes.</p>');
      d.querySelectorAll('[data-saldo]').forEach(btn=>btn.onclick=()=>{
        const x=lista[Number(btn.dataset.saldo)];
        if(x.ordenId) {
          const orden=S.ordenes.find(o=>o.id===x.ordenId);
          if(orden) abrirOrden(orden);
        } else solicitarCobro(x);
      });
    } else if(id==='cierre') {
      const c=S.cierres.find(x=>!x.anulado && x.revision && x.fecha<=hoyISO());
      if(!c) return ir('hoy');
      const caja=efectivoDia(c.fecha);
      const actual=r2(c.fondo+caja.ingresos-caja.gastos-caja.retiros+caja.traslados);
      const d=ventana('Cierre · '+dmy(c.fecha),fila('Esperado al cerrar',q(c.esperado))+
        fila('Contado',c.automatico?'Sin recuento':q(c.contado))+fila('Esperado ahora',q(actual))+
        '<button class="btn-ghost full" id="ir-caja">Revisar en Caja</button>');
      d.querySelector('#ir-caja').onclick=()=>{d.close();verCaja(main,c.fecha);};
    } else ir('admin');
  });
}
