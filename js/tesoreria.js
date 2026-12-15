import { S } from './state.js';
import { descargarCSV, q, esc, toast, dmy, r2, hoyISO } from './utils.js';
import { fila, panel } from './vistas.js';
import { ventana, enviar } from './dialogo.js';
import { moverFondos } from './gestion-datos.js';
import { cuentas, flujoMes, fondos, variacion, libroMes } from './flujos.js';
import { mesActual } from './periodos.js';

export function panelFondos(mes,meta) {
  const eventos=S.config.fondos||[];
  const {movimiento,total,aportes,pagos,filas}=flujoMes(S.registros,eventos,mes);
  const progreso=meta>0?Math.min(100,Math.floor(100*total.Reserva/meta)):0;
  const lista=eventos.filter(x=>x.fecha.slice(0,7)===mes).reverse();
  const lineas=lista.map(e=>`<div class="evento-fondo ${e.baja?'baja':''}">
    ${fila(e.origen+' → '+e.destino,q(e.monto),[dmy(e.fecha),e.hora,e.perfil,e.nota].filter(Boolean).join(' · '))}
    ${e.baja?`<small>Anulado · ${esc([dmy(e.baja.fecha),e.baja.perfil,e.baja.nota].join(' · '))}</small>`:
      `<button class="btn-ghost-sm anular" data-fondo="${esc(e.id)}">Anular</button>`}</div>`).join('');
  return panel('Flujo del mes',fila('Efectivo · cambio neto',q(movimiento.Caja))+
    fila('Banco · cambio neto',q(movimiento.Banco),'Transferencias y tarjetas, descontando comisiones')+
    fila('Aportes recibidos',q(aportes))+fila('Pagos de fijos y sueldos',q(pagos))+
    '<small class="muted-sm">Movimientos del período sin saldos iniciales.</small>'+
    (filas.length?`<div class="acciones"><button class="btn-ghost" id="libro">Ver movimientos</button>
      <button class="btn-ghost" id="exportar-flujo">Exportar CSV</button></div>`:''))+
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

export function detalleFlujo(mes,dia='') {
  if(!['admin','dueno'].includes(S.usuario?.rol)) return;
  const filas=libroMes(S.registros,S.config.fondos,mes).filter(f=>!dia||f.fecha===dia);
  const d=ventana(dia?dmy(dia):'Movimientos del mes',`<div class="gestion-tabs">
    ${['Todos',...cuentas].map(c=>`<button class="pill" data-cuenta="${c}">${c}</button>`).join('')}
    </div><div id="detalle-flujo"></div>`);
  const botones=d.querySelectorAll('[data-cuenta]');
  function ver(cuenta) {
    const todos=cuenta==='Todos';
    botones.forEach(b=>{
      const activo=b.dataset.cuenta===cuenta;
      b.classList.toggle('active',activo);
      b.setAttribute('aria-pressed',String(activo));
    });
    const lista=filas.filter(f=>todos||variacion(f,cuenta));
    const suma=fn=>r2(lista.reduce((s,f)=>s+fn(f),0));
    const saldo=todos?fila('Cobros',q(suma(f=>f.tipo==='Cobro'?f.monto:0)))+
      fila('Gastos puntuales',q(suma(f=>f.tipo==='Gasto'?f.monto:0))):
      fila('Cambio neto',q(suma(f=>variacion(f,cuenta))));
    let limite=40;
    function pintar() {
      const detalle=d.querySelector('#detalle-flujo');
      detalle.innerHTML=`<div class="resumen-flujo">${saldo}</div>`+
        (lista.slice(0,limite).map(f=>{
          const monto=todos?f.monto:variacion(f,cuenta);
          const signo=todos?(f.tipo==='Traslado'?'':f.destino?'+':'−'):monto>0?'+':'−';
          const texto=[!dia&&dmy(f.fecha),f.hora,f.perfil,f.numero&&'#'+f.numero,f.medio,
            f.comision?'Comisión '+q(f.comision):''].filter(Boolean).join(' · ');
          return fila(f.concepto,signo+q(Math.abs(monto)),texto);
        }).join('')||'<p>Sin movimientos en esta cuenta.</p>')+
        (limite<lista.length?'<button id="mas-flujo" class="btn-ghost full">Ver más</button>':'');
      const mas=d.querySelector('#mas-flujo');
      if(mas) mas.onclick=()=>{limite+=40;pintar();};
    }
    pintar();
  }
  botones.forEach(b=>b.onclick=()=>ver(b.dataset.cuenta));
  ver('Todos');
}

export function enlazarFondos(main,mes) {
  const libro=main.querySelector('#libro');
  if(libro) libro.onclick=()=>detalleFlujo(mes);
  const csv=main.querySelector('#exportar-flujo');
  if(csv) csv.onclick=()=>{
    const filas=libroMes(S.registros,S.config.fondos,mes);
    descargarCSV('Flujo-'+mes,['Fecha','Hora','Tipo','Concepto','Registro','Perfil','Medio','Importe Q',
      'Comisión Q',...cuentas.map(c=>c+' · variación Q')],filas.map(f=>[f.fecha,f.hora,f.tipo,f.concepto,
      f.numero,f.perfil,f.medio,f.monto,f.comision,...cuentas.map(c=>variacion(f,c))]));
  };
  const b=main.querySelector('#mov-fondo');
  if(b) b.onclick=()=>formulario();
  main.querySelectorAll('[data-fondo]').forEach(btn=>btn.onclick=()=>{
    const e=S.config.fondos?.find(x=>x.id===btn.dataset.fondo);
    if(e) formulario(e);
  });
}
