import { S } from './state.js';
import { puedeEditar } from './negocio.js';
import { db, doc, runTransaction, serverTimestamp } from './firebase.js';
import { ajustesMes } from './periodos.js';
import { Aviso } from './orden-modelo.js';
import { ventana,enviar } from './dialogo.js';
import { anularAbono } from './fiados.js';
import { saldoFiado, abonado } from './flujos.js';
import { esc, q, dmy, toast, normPlaca, hoyISO, horaActual, r2, PAGOS_GASTO } from './utils.js';

export const corregible=r=>!!r?.id && !r.ordenId && !r.fijoId && puedeEditar(S.usuario,r);
const directo=r=>!r.abonos?.length && !r.cobradoPor && r.estado!=='Por cobrar' &&
  (!r.fechaPago || r.fechaPago===r.fecha);
const medios=r=>r.tipo==='Trabajo'?[...PAGOS_GASTO,'Tarjeta']:PAGOS_GASTO;
const campos={nota:'Descripción',placa:'Placa',modelo:'Modelo',pago:'Pago',monto:'Importe'};
const resumen=e=>[dmy(e.fecha),e.hora,e.perfil,e.motivo].filter(Boolean).join(' · ');

export async function corregir(vista,datos) {
  if(!S.conectado || S.errorCarga || !S.user || S.user.uid!==S.usuario?.uid || !corregible(vista))
    throw new Aviso('Verifica tu conexión y tu cuenta.');
  const motivo=String(datos.motivo||'').trim();
  if(!motivo || motivo.length>200) throw new Aviso('Escribe un motivo de hasta 200 caracteres.');
  const por={uid:S.usuario.uid,perfil:S.perfil,fecha:hoyISO(),hora:horaActual(),motivo};
  const ref=doc(db,'registros',vista.id);
  return runTransaction(db,async tx=>{
    const r=(await tx.get(ref)).data();
    if(!r || S.usuario?.uid!==por.uid || !corregible({...r,id:vista.id}) ||
       ['estado','concepto','creadoPorUid','revision','monto','pago','fecha'].some(k=>r[k]!==vista[k]))
      throw new Aviso('El registro cambió. Vuelve a abrirlo.');
    const cambio={},antes={};
    const poner=(k,v)=>{
      if(v!==(r[k]??'')) { antes[k]=r[k]??''; cambio[k]=v; }
    };
    if(datos.nota!==undefined) poner('nota',datos.nota.trim().slice(0,200));
    if(cambio.nota==='' && (r.estado==='Por cobrar' || r.abonos?.length)) throw new Aviso('Conserva los datos del cliente en la descripción.');
    if(r.tipo==='Trabajo') {
      if(datos.placa!==undefined) poner('placa',normPlaca(datos.placa));
      if(datos.modelo!==undefined) poner('modelo',datos.modelo.trim().slice(0,80));
    }
    if(datos.pago!==undefined && datos.pago!==r.pago) {
      if(!directo(r) || !medios(r).includes(datos.pago)) throw new Aviso('Revisa la forma de pago.');
      poner('pago',datos.pago);
    }
    const lineas=[];
    for(const [i,l] of (r.lineas||[]).entries()) {
      const nuevo=Number(datos['precio'+i]??l.monto);
      if(nuevo!==l.monto || cambio.nota==='') {
        const item=(await tx.get(doc(db,'catalogo',l.catalogoId))).data();
        if(cambio.nota==='' && (!item || item.pideNota)) throw new Aviso('Este concepto requiere una descripción.');
        if(nuevo!==l.monto && (!item || item.rapido || l.fija || r.abonos?.length || r.cobradoPor ||
            !(nuevo>0) || r2(nuevo)!==nuevo)) throw new Aviso('Revisa el importe y la tarifa.');
      }
      lineas.push({...l,monto:nuevo});
    }
    if(lineas.some((l,i)=>l.monto!==r.lineas[i].monto)) {
      const total=r2(lineas.reduce((n,l)=>n+l.monto,0));
      if(total>100000) throw new Aviso('El total supera Q100,000.');
      poner('monto',total);
      antes.lineas=r.lineas;
      cambio.lineas=lineas;
    }
    if(!Object.keys(cambio).length) throw new Aviso('No hay cambios para guardar.');
    if(cambio.pago || cambio.monto) {
      let tasa=0;
      if((cambio.pago||r.pago)==='Tarjeta') {
        if(r.pago==='Tarjeta' && r.tasaComision==null && cambio.monto)
          throw new Aviso('Este cobro antiguo no tiene la tasa guardada. Anula y registra de nuevo.');
        const cfg=(await tx.get(doc(db,'config','general'))).data()||{};
        tasa=r.pago==='Tarjeta'?r.tasaComision:ajustesMes(cfg,r.fecha.slice(0,7)).comisionPct??0;
      }
      antes.comision=r.comision||0;
      cambio.tasaComision=tasa;
      cambio.comision=r2((cambio.monto??r.monto)*tasa);
    }
    const historial=[...(r.correcciones||[]),{...por,antes,despues:cambio}];
    tx.set(ref,{...cambio,correcciones:historial,revision:(r.revision||0)+1,
      actualizadoEn:serverTimestamp()},{merge:true});
  });
}

export function editar(r) {
  const precios=(r.lineas||[]).map((l,i)=>{
    const item=S.catalogo.find(x=>x.id===l.catalogoId);
    if(!item || item.rapido || l.fija || r.abonos?.length || r.cobradoPor ||
      (r.pago==='Tarjeta' && r.tasaComision==null)) return '';
    return `<label>${esc(l.concepto)} · Total (Q)<input name="precio${i}" type="number" required
      value="${esc(l.monto)}" inputmode="decimal" min=".01" step=".01" max="100000"></label>`;
  }).join('');
  const d=ventana('Corregir registro',`<form><strong>${esc(r.concepto)} · ${q(r.monto)}</strong>
    ${precios}
    ${directo(r)?`<label>Pago<select name="pago">${medios(r).map(m=>`<option ${m===r.pago?'selected':''}>${m}</option>`).join('')}</select></label>`:''}
    <label>Descripción<input name="nota" maxlength="200" value="${esc(r.nota)}"></label>
    ${r.tipo==='Trabajo'?`<label>Placa<input name="placa" maxlength="13" value="${esc(r.placa)}"></label>
    <label>Modelo<input name="modelo" maxlength="80" value="${esc(r.modelo)}"></label>`:''}
    <label>Motivo de la corrección<input name="motivo" maxlength="200" required></label>
    <button class="btn-primary">Guardar corrección</button></form>`);
  enviar(d,datos=>corregir(r,datos),()=>{d.close();toast('Corrección guardada en el historial.');});
}

export function detalleCambios(r) {
  const abonos=r.abonos?.length?`<details class="bitacora-reg"><summary>Abonos · ${q(abonado(r))}${r.estado==='Por cobrar'?' · Falta '+q(saldoFiado(r)):''}</summary>
    ${r.abonos.map(a=>`<div><b>${q(a.monto)} · ${esc(a.pago)}</b><small>${esc(resumen(a))}</small>
    ${a.baja?`<small>Anulado · ${esc(resumen(a.baja))}</small>`:corregible(r)?
      `<button class="btn-ghost-sm anular" data-accion="abono" data-abono="${esc(a.id)}">Anular abono</button>`:''}</div>`).join('')}</details>`:'';
  const cambios=(r.correcciones||[]).map(e=>{
    const detalle=Object.entries(campos).filter(([k])=>k in e.antes).map(([k,t])=>
      `<small>${t} · ${esc(e.antes[k]||'—')} → ${esc(e.despues[k]||'—')}</small>`);
    if(e.antes.lineas) e.antes.lineas.forEach((l,i)=>{
      if(l.monto!==e.despues.lineas[i].monto)
        detalle.push(`<small>${esc(l.concepto)} · ${q(l.monto)} → ${q(e.despues.lineas[i].monto)}</small>`);
    });
    return `<div>${esc(resumen(e))}${detalle.join('')}</div>`;
  }).join('');
  return abonos+(cambios?`<details class="bitacora-reg"><summary>Correcciones</summary>${cambios}</details>`:'');
}

export function quitarAbono(r,id) {
  const a=r.abonos.find(a=>a.id===id);
  const d=ventana('Anular abono',`<form><strong>${q(a.monto)} · ${esc(a.pago)} · ${esc(dmy(a.fecha))}</strong>
    <span>Saldo después de anular · ${q(r2(saldoFiado(r)+a.monto))}</span>
    <label>Motivo<input name="motivo" required maxlength="200"></label>
    <button class="btn-primary confirmar-anulacion">Confirmar anulación</button></form>`);
  enviar(d,datos=>anularAbono(r,id,datos.motivo),()=>{d.close();toast('Saldo actualizado.');});
}
