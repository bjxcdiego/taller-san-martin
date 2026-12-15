import { S } from './state.js';
import { q, esc, toast, dmy, r2, hoyISO } from './utils.js';
import { fila, panel } from './vistas.js';
import { ventana, enviar } from './dialogo.js';
import { moverFondos } from './gestion-datos.js';
import { cuentas, flujoMes, fondos } from './flujos.js';
import { mesActual } from './periodos.js';

export function panelFondos(mes,meta) {
  const eventos=S.config.fondos||[];
  const {movimiento,total,aportes,pagos}=flujoMes(S.registros,eventos,mes);
  const progreso=meta>0?Math.min(100,Math.floor(100*total.Reserva/meta)):0;
  const lista=eventos.filter(x=>x.fecha.slice(0,7)===mes).reverse();
  const lineas=lista.map(e=>`<div class="evento-fondo ${e.baja?'baja':''}">
    ${fila(e.origen+' → '+e.destino,q(e.monto),[dmy(e.fecha),e.hora,e.perfil,e.nota].filter(Boolean).join(' · '))}
    ${e.baja?`<small>Anulado · ${esc([dmy(e.baja.fecha),e.baja.perfil,e.baja.nota].join(' · '))}</small>`:
      `<button class="btn-ghost-sm anular" data-fondo="${esc(e.id)}">Anular</button>`}</div>`).join('');
  return panel('Flujo del mes',fila('Efectivo · cambio neto',q(movimiento.Caja))+
    fila('Banco · cambio neto',q(movimiento.Banco),'Transferencias y tarjetas, descontando comisiones')+
    fila('Aportes recibidos',q(aportes))+fila('Pagos de fijos y sueldos',q(pagos))+
    '<small class="muted-sm">Movimientos del período sin saldos iniciales.</small>')+
    panel('Fondos del taller',fila('Reserva acumulada',q(total.Reserva))+
      (meta?`<div class="barra verde"><span>Meta de ${q(meta)}</span><b>${progreso}%</b>
      <div><i style="width:${progreso}%"></i></div></div>`:'')+
      fila('Reinversión acumulada',q(total.Reinversión))+
      (mes===mesActual()?'<button class="btn-ghost full" id="mov-fondo">Registrar aporte o traslado</button>':'')+
      (lista.length?`<details class="bitacora-reg"><summary>Movimientos del mes (${lista.length})</summary>${lineas}</details>`:''));
}

function formulario(e) {
  const vista=S.config;
  const opciones=lista=>lista.map(x=>`<option value="${x}">${x==='Aporte'?'Aporte externo':x}</option>`).join('');
  const d=ventana(e?'Anular movimiento':'Aporte o traslado',`<form>
    ${e?fila(e.origen+' → '+e.destino,q(e.monto),dmy(e.fecha)):
    `<b>${dmy(hoyISO())}</b>
    <label>Origen<select name="origen" required><option value="">Elegir origen</option>${opciones([...cuentas,'Aporte'])}</select></label>
    <label>Destino<select name="destino" required><option value="">Elegir destino</option>${opciones(cuentas)}</select></label>
    <label>Importe (Q)<input type="number" min=".01" max="100000" step=".01" name="monto" inputmode="decimal" required></label>
    <strong role="status"></strong>`}
    <label>${e?'Motivo':'Nota opcional'}<input name="nota" maxlength="160" ${e?'required':''}></label>
    <button class="btn-primary ${e?'confirmar-anulacion':''}">${e?'Confirmar anulación':'Guardar movimiento'}</button>
    </form>`);
  if(!e) {
    const form=d.querySelector('form');
    const {origen,destino,monto}=form.elements;
    const saldos=fondos(vista.fondos);
    form.oninput=()=>{
      for(const o of destino.options) o.disabled=!!o.value && o.value===origen.value;
      if(destino.value===origen.value) destino.value='';
      const desde=origen.value,hasta=destino.value;
      const cuenta=[desde,hasta].find(c=>['Reserva','Reinversión'].includes(c));
      const delta=monto.validity.valid?monto.valueAsNumber:0;
      d.querySelector('[role="status"]').textContent=cuenta?
        cuenta+' · '+q(saldos[cuenta])+' → '+q(r2(saldos[cuenta]+(cuenta===desde?-delta:delta))):'';
    };
  }
  enviar(d,datos=>moverFondos(vista,datos,e?.id),()=>{d.close();toast(e?'Movimiento anulado.':'Movimiento guardado.');});
}

export function enlazarFondos(main) {
  const b=main.querySelector('#mov-fondo');
  if(b) b.onclick=()=>formulario();
  main.querySelectorAll('[data-fondo]').forEach(btn=>btn.onclick=()=>{
    const e=S.config.fondos?.find(x=>x.id===btn.dataset.fondo);
    if(e) formulario(e);
  });
}
