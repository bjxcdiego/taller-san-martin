import { tituloTrabajo } from './vistas.js';
import { saldoFiado, abonosActivos } from './flujos.js';
import { db, doc, runTransaction, serverTimestamp } from './firebase.js';
import { S } from './state.js';
import { puedeEditar } from './negocio.js';
import { Aviso, saldo } from './orden-modelo.js';
import { q, r2, esc, dmy, tsToTexto, horaActual, hoyISO } from './utils.js';

// Los movimientos derivados de una orden no son documentos de caja.
export function anulable(r) {
  return !!r.id && !r.fijoId && puedeEditar(S.usuario, r);
}

export function aplicarAnulacion(r, orden, autor, motivo) {
  if (r?.estado === 'Anulado') throw new Aviso('El movimiento ya está anulado.');
  if (r.fijoId || !puedeEditar(autor, r)) throw new Aviso('Tu cuenta no puede anular este movimiento.');
  const razon = String(motivo || '').trim();
  if (!razon || razon.length > 200) throw new Aviso('Escribe un motivo de hasta 200 caracteres.');
  const cambio = {estado:'Anulado', estadoAnterior:r.estado, motivoAnulacion:razon,
    anuladoPorUid:autor.uid, anuladoPor:autor.perfil, fechaAnulacion:autor.fecha, horaAnulacion:autor.hora};
  if (!r.ordenId) return {cambio};
  if (!orden) throw new Aviso('No se encontró la orden vinculada. Revisa su historial.');
  const ajuste = {revision:(orden.revision || 0)+1};
  if (r.tipo === 'Trabajo') {
    if (r.estado !== 'Pagado' || !['Anticipo','Abono','Saldo'].includes(r.clase) ||
        !(r.monto > 0) || !(orden.pagado >= r.monto)) {
      throw new Aviso('El cobro no coincide con la orden. Revisa los importes antes de continuar.');
    }
    ajuste.pagado = r2(orden.pagado - r.monto);
    ajuste.saldo = saldo({...orden, pagado:ajuste.pagado});
  }
  const evento = {fecha:autor.fecha,hora:autor.hora,uid:autor.uid,perfil:autor.perfil,
    registroId:r.id, texto:'Anuló ' + r.concepto + ' · ' + q(r.monto) + ' · ' + razon};
  ajuste.bitacora = [...(orden.bitacora || []), evento];
  return {cambio,ajuste};
}

export async function anularMovimiento(vista, motivo) {
  if (!S.conectado || S.errorCarga || !S.user || S.user.uid !== S.usuario?.uid)
    throw new Aviso('Comprueba la conexión y tu sesión.');
  if (!anulable(vista)) throw new Aviso('El movimiento no está disponible para anular.');
  const autor = {...S.usuario, perfil:S.perfil, fecha:hoyISO(), hora:horaActual()};
  const ref = doc(db,'registros',vista.id);
  return runTransaction(db,async tx=>{
    const original = (await tx.get(ref)).data();
    if (!original || ['monto','tipo','concepto','estado','ordenId','pago','creadoPorUid','revision'].some(k=>original[k]!==vista[k]))
      throw new Aviso('El movimiento cambió en otro dispositivo. Revisa el historial.');
    const ot = original.ordenId ? doc(db,'ordenes',original.ordenId) : null;
    const orden = ot ? (await tx.get(ot)).data() : null;
    const {cambio,ajuste} = aplicarAnulacion({...original,id:vista.id},orden,autor,motivo);
    tx.set(ref,{...cambio,anuladoEn:serverTimestamp()},{merge:true});
    if (ot) tx.set(ot,{...ajuste,actualizadoEn:serverTimestamp()},{merge:true});
    return ot ? {...orden,...ajuste,id:original.ordenId} : null;
  });
}

export function filaMovimiento(r, mostrarAnular=true) {
  const [titulo,nota]=tituloTrabajo(r);
  const anulado = r.estado === 'Anulado';
  const fecha = r.fechaAnulacion ? dmy(r.fechaAnulacion)+' '+r.horaAnulacion : tsToTexto(r.anuladoEn);
  const info = [dmy(r.fecha),r.hora,r.perfil,r.tipo,r.pago,r.estadoAnterior||r.estado].filter(x=>x&&x!=='—');
  const auditoria = [r.anuladoPor,fecha,r.motivoAnulacion].filter(Boolean).join(' · ');
  return `<article class="mov ${anulado?'mov-anulado':''}">
    <div class="mov-cab"><strong>${esc(titulo)}</strong><b>${q(r.monto)}</b></div>
    <small>${esc(info.join(' · '))}</small>
    ${nota?`<small>${esc(nota)}</small>`:''}
    ${r.abonos?.length && !anulado?`<small>${esc(abonosActivos(r).map(a=>dmy(a.fecha)+' · '+q(a.monto)+' '+a.pago).join(' / '))} · Saldo ${q(saldoFiado(r))}</small>`:''}
    ${r.fijoId && !anulado && ['admin','dueno'].includes(S.usuario?.rol)?'<small>Gestionar en Administrar · Gastos y sueldos</small>':''}
    ${anulado?`<p><b>Anulado</b> · ${esc(auditoria)}</p>`:''}
    ${mostrarAnular && anulable(r)?`<button class="btn-ghost-sm anular" data-anular-reg="${esc(r.id)}">Anular</button>`:''}
  </article>`;
}
