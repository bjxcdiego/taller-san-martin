import { conSecuencia } from './secuencia.js';
import { db, doc, collection, serverTimestamp } from './firebase.js';
import { S } from './state.js';
import { hoyISO, horaActual, uid, r2 } from './utils.js';
import { nuevaOrden, aplicarCambio, Aviso } from './orden-modelo.js';

function autorActual() {
  if (!S.user || !S.usuario || S.errorCarga || !S.conectado) {
    throw new Aviso('Para guardar necesitas una sesión activa y conexión.');
  }
  return {uid:S.user.uid, perfil:S.perfil, rol:S.usuario.rol, fecha:hoyISO(), hora:horaActual()};
}

export async function crearOrden(datos) {
  const autor = autorActual();
  const id = uid('ot');
  const ref = doc(db,'ordenes',id);
  return conSecuencia('seqOt',async (tx,siguiente)=>{
    const numero=await siguiente();
    const orden = nuevaOrden(datos,numero,autor);
    tx.set(ref,{...orden, creadoEn:serverTimestamp(), actualizadoEn:serverTimestamp()});
    return {...orden,id};
  });
}

export async function modificarOrden(vista, comando) {
  const autor = autorActual();
  const ref = doc(db,'ordenes',vista.id);
  const ingreso = comando.tipo === 'cobro' ? doc(collection(db,'registros')) : null;
  const accion = {...comando};
  if (accion.tipo === 'servicio') accion.id = uid('detalle');
  return conSecuencia('seqReg',async (tx,siguiente)=>{
    const snap = await tx.get(ref);
    const actual = snap.data();
    if (!actual || actual.revision !== vista.revision)
      throw new Aviso('La orden cambió en otro dispositivo. Ciérrala y vuelve a abrirla.');
    if (accion.tipo === 'servicio') {
      const servicio = (await tx.get(doc(db,'catalogo',accion.catalogoId))).data();
      if (!servicio || (servicio.rapido && servicio.precioSugerido !== accion.precioVisto))
        throw new Aviso('Cambió la tarifa. Vuelve a abrir la orden.');
      accion.servicio = {...servicio,id:accion.catalogoId};
    }
    const {orden,cobro} = aplicarCambio(actual,accion,autor);
    if (cobro) {
      const tasa=cobro.pago==='Tarjeta' ? (await tx.get(doc(db,'config','general'))).data()?.comisionPct??0 : 0;
      const correlativo=await siguiente();
      orden.bitacora.at(-1).registroId=ingreso.id;
      tx.set(ingreso,{...cobro, correlativo, ordenId:vista.id, creadoEn:serverTimestamp(),
        comision:cobro.pago === 'Tarjeta' ? r2(cobro.monto*tasa) : 0});
    }
    tx.set(ref,{...orden,actualizadoEn:serverTimestamp()});
    return {...orden,id:vista.id};
  });
}
