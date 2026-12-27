import { comprobarCola } from './pendientes.js';
import { desglosar, fondos } from './flujos.js';
import { S, puedeVerFinanzas } from './state.js';
import { db, doc, runTransaction, serverTimestamp } from './firebase.js';
import { q, dmy, esc, r2, hoyISO, horaActual, toast, RET } from './utils.js';
import { Aviso } from './orden-modelo.js';
import { ventana, enviar } from './dialogo.js';
import { fila } from './vistas.js';

export function efectivoDia(fecha,registros=S.registros,eventos=S.config.fondos||[]) {
  let ingresos=0,gastos=0,retiros=0;
  for(const m of desglosar(registros)) {
    if(m.estado==='Anulado' || m.pago!=='Efectivo') continue;
    const centavos=Math.round(100*Number(m.monto));
    if(m.tipo==='Trabajo') {
      if(m.estado==='Pagado' && m.fechaPago===fecha) ingresos+=centavos;
    } else if(m.fecha===fecha) {
      if(m.tipo==='Retiro'||m.concepto===RET) retiros+=centavos;
      else gastos+=centavos;
    }
  }
  const traslados=fondos(eventos.filter(e=>e.fecha===fecha)).Caja;
  return {traslados,ingresos:ingresos/100,gastos:gastos/100,retiros:retiros/100};
}

const cambio=(c,actual)=>['ingresos','gastos','retiros','traslados'].some(k=>(c[k]??0)!==(actual[k]??0));
const lineaFondos=c=>c.traslados?fila('Aportes y traslados · neto',q(c.traslados)):'';
const vigente=c=>c && !c.anulado;
const propio=c=>puedeVerFinanzas() || c.creadoPorUid===S.usuario?.uid;
const esperado=c=>r2(c.fondo+c.ingresos-c.gastos-c.retiros+(c.traslados||0));
const diferencia=d=>!d?'La caja cuadra.':(d<0?'Faltan ':'Sobran ')+q(Math.abs(d));
function monto(v) {
  const n=Number(v);
  if(v==='' || !Number.isFinite(n) || n<0 || r2(n)!==n) throw new Aviso('Revisa los importes de caja.');
  return n;
}

export async function guardarCierre(vista,datos,anular=false) {
  if(!S.conectado || !S.user || S.user.uid!==S.usuario?.uid || !S.usuario.activo || S.errorCarga)
    throw new Aviso('Comprueba tu cuenta y tu conexión.');
  const hoy=hoyISO();
  const autor={perfil:S.perfil,creadoPorUid:S.usuario.uid,hora:horaActual()};
  const {fecha,revision}=vista;
  const confirmar=vista.automatico===true && !anular;
  const motivo=confirmar?'Recuento del cierre automático':String(datos.motivo||'').trim().slice(0,200);
  if(!anular && fecha!==hoy && !(confirmar && fecha<hoy)) throw new Aviso('Cambió el día. Vuelve a abrir Caja.');
  if(anular && !revision) throw new Aviso('No hay cierre para anular.');
  if(!anular) await comprobarCola(fecha);
  const ref=doc(db,'cierres',fecha);
  return runTransaction(db,async tx=>{
    const previo=(await tx.get(ref)).data();
    if((previo?.revision??0)!==revision || (previo && previo.fecha!==fecha) || (previo && !previo.revision))
      throw new Aviso('El cierre cambió. Vuelve a abrir Caja para revisarlo.');
    if(confirmar && (!vigente(previo) || previo.automatico!==true || !puedeVerFinanzas()))
      throw new Aviso('Revisa el cierre automático con la cuenta de administración.');
    if(anular && previo?.automatico) throw new Aviso('Este cierre todavía no tiene un recuento.');
    if(vigente(previo) && !propio(previo))
      throw new Aviso('Solo el responsable o la administración pueden corregir el cierre.');
    if((anular || vigente(previo)) && !motivo) throw new Aviso('Escribe el motivo.');
    const historial=previo ? [...(previo.historial||[])] : [];
    let cierre;
    if(anular) {
      if(!vigente(previo)) throw new Aviso('Este cierre ya está anulado.');
      cierre={...previo,anulado:true,anulacion:{...autor,fecha:hoy,motivo}};
    } else {
      const secuencia=(await tx.get(doc(db,'config','contadores'))).data()?.seqReg || 0;
      const eventos=(await tx.get(doc(db,'config','general'))).data()?.fondos||[];
      const ultimo=S.registros.reduce((n,r)=>Math.max(n,Number(r.correlativo)||0),0);
      if(secuencia>ultimo || cambio(vista,efectivoDia(fecha)) || cambio(vista,efectivoDia(fecha,S.registros,eventos)))
        throw new Aviso('Hay movimientos nuevos. Revisa Caja antes de cerrar.');
      if(previo) {
        const {historial:anteriores,...anterior}=previo;
        historial.push(anterior);
      }
      const fondo=monto(datos.fondo), contado=monto(datos.contado);
      const {ingresos,gastos,retiros,traslados=0}=vista;
      const total=esperado({ingresos,gastos,retiros,traslados,fondo});
      cierre={...autor,fecha,ingresos,gastos,retiros,traslados,fondo,contado,esperado:total,
        diferencia:r2(contado-total),motivo,anulado:false,
        ...(confirmar?{fechaRecuento:hoy}: {})};
    }
    tx.set(ref,{...cierre,historial,revision:revision+1,actualizadoEn:serverTimestamp()});
  });
}

function detalle(c) {
  const nota=c.anulacion;
  return `<div class="detalle-cierre">
    <strong>${esc(c.perfil)} · ${esc(c.hora)}${c.anulado?' · Anulado':''}</strong>
    ${c.fechaRecuento?`<small>Recuento registrado el ${esc(dmy(c.fechaRecuento))}</small>`:''}
    ${fila(c.automatico?'Fondo sugerido':'Fondo',q(c.fondo))}${fila('Cobrado en efectivo',q(c.ingresos))}
    ${fila('Gastos',q(c.gastos))}${fila('Retiros',q(c.retiros))}
    ${lineaFondos(c)}${fila('Esperado',q(c.esperado))}${c.automatico?'<b>Sin recuento físico</b>':
      fila('Contado',q(c.contado))+`<b>${diferencia(c.diferencia)}</b>`}
    ${c.motivo?`<p>${esc(c.motivo)}</p>`:''}
    ${nota?`<p class="texto-anulado">${esc([nota.perfil,dmy(nota.fecha),nota.hora,nota.motivo].join(' · '))}</p>`:''}
    </div>`;
}

function formulario(previo,anular=false) {
  const fecha=previo?.fecha || hoyISO();
  const vista={fecha,automatico:!!previo?.automatico,revision:previo?.revision || 0,...efectivoDia(fecha)};
  const titulo=anular?'Anular cierre':vista.automatico?'Registrar recuento':vigente(previo)?'Corregir cierre':'Cerrar caja';
  const d=ventana(titulo+' · '+dmy(fecha),`<form>
    ${vista.automatico?'<small>Usa el efectivo contado al terminar ese día. Si no lo conoces, deja el cierre sin recuento.</small>':''}
    ${anular?detalle(previo):`<label>Fondo de apertura (Q)
       <input type="number" min="0" step=".01" name="fondo" value="${esc(previo?.fondo??S.config.fondoCajaSugerido)}" inputmode="decimal" required></label>
       <div>${fila('Cobros en efectivo',q(vista.ingresos))}${fila('Gastos en efectivo',q(vista.gastos))}
       ${fila('Retiros en efectivo',q(vista.retiros))}${lineaFondos(vista)}<div id="esperado"></div></div>
       <label>Efectivo contado (Q)<input type="number" min="0" step=".01" name="contado" inputmode="decimal" required></label>
       <strong role="status"></strong>`}
    ${vigente(previo)&&!vista.automatico?'<label>Motivo<input name="motivo" maxlength="200" required></label>':''}
    <button class="btn-primary ${anular?'confirmar-anulacion':''}">${anular?'Confirmar anulación':'Guardar cierre'}</button></form>`);
  if(!anular) {
    const form=d.querySelector('form');
    const {contado,fondo}=form.elements;
    form.oninput=()=>{
      const total=esperado({...vista,fondo:fondo.valueAsNumber});
      d.querySelector('#esperado').innerHTML=fondo.validity.valid?fila('Efectivo esperado',q(total)):'';
      d.querySelector('[role="status"]').textContent=contado.validity.valid && fondo.validity.valid ?
        diferencia(r2(contado.valueAsNumber-total)):'';
    };
    form.oninput();
    contado.focus();
  }
  enviar(d,datos=>guardarCierre(vista,datos,anular),()=>{
    d.close();
    toast(anular?'Cierre anulado. Se conservó el historial.':'Cierre guardado.');
  });
}

function resumen(c) {
  const alerta=vigente(c) && cambio(c,efectivoDia(c.fecha));
  return `<details class="cierre"><summary>${esc(dmy(c.fecha))} · ${c.anulado?'Anulado':c.automatico?'Automático · Sin recuento':q(c.contado)}</summary>
    ${detalle(c)}
    ${c.automatico && c.fecha<hoyISO() && puedeVerFinanzas()?`<button class="btn-ghost" data-recuento="${esc(c.id)}">Registrar recuento</button>`:''}
    ${!c.automatico&&vigente(c)&&propio(c)?`<button class="btn-ghost-sm anular" data-baja="${esc(c.id)}">Anular cierre</button>`:''}
    ${c.historial?.length?`<details><summary>Versiones anteriores</summary>${[...c.historial].reverse().map(detalle).join('')}</details>`:''}
  </details>${alerta?'<p class="provisional">Los movimientos cambiaron después del cierre.</p>':''}`;
}

export function panelCaja() {
  const hoy=hoyISO();
  const actual=S.cierres.find(c=>c.id===hoy && c.revision);
  const caja=efectivoDia(hoy);
  const fondo=Number(vigente(actual)?actual.fondo:S.config.fondoCajaSugerido);
  return fila(vigente(actual)?'Fondo de apertura':'Fondo sugerido',q(fondo))+
    fila('Cobros en efectivo',q(caja.ingresos))+fila('Gastos en efectivo',q(caja.gastos))+
    fila('Retiros en efectivo',q(caja.retiros))+lineaFondos(caja)+
    '<div class="disponible">'+fila('Debe haber',q(esperado({...caja,fondo})))+'</div>'+
    (actual?resumen(actual):'')+
    (!vigente(actual)||propio(actual)?`<button class="btn-primary full" id="cerrar-caja">${actual?.automatico?'Registrar recuento':vigente(actual)?'Corregir cierre':'Cerrar caja'}</button>`:'')+
    '<details id="anteriores"><summary>Cierres anteriores</summary><div></div></details>';
}

export function enlazarCaja(main) {
  const abrir=main.querySelector('#cerrar-caja');
  if(abrir) abrir.onclick=()=>formulario(S.cierres.find(c=>c.id===hoyISO()&&c.revision));
  const otros=main.querySelector('#anteriores');
  const enlazar=()=>main.querySelectorAll('[data-baja]').forEach(b=>b.onclick=()=>{
    const c=S.cierres.find(x=>x.id===b.dataset.baja);
    if(c) formulario(c,true);
  });
  otros.ontoggle=()=>{
    if(!otros.open) return;
    const cierres=S.cierres.filter(c=>c.fecha!==hoyISO() || !c.revision);
    otros.querySelector('div').innerHTML=cierres.map(c=>c.revision && c.id===c.fecha ? resumen(c) :
      fila(dmy(c.fecha),q(c.contado),c.perfil)).join('') || 'Sin cierres anteriores.';
    otros.querySelectorAll('[data-recuento]').forEach(b=>b.onclick=()=>{
      const c=S.cierres.find(x=>x.id===b.dataset.recuento && x.automatico);
      if(c) formulario(c);
    });
    enlazar();
  };
  enlazar();
}
