import { db, doc, collection, runTransaction, serverTimestamp } from './firebase.js';
import { S } from './state.js';
import { hoyISO, horaActual, uid, r2 } from './utils.js';
import { nuevaOrden, aplicarCambio, Aviso } from './orden-modelo.js';

function autorActual() {
  if (!S.user || !S.usuario || S.errorCarga || !S.conectado) {
    throw new Aviso('Para guardar necesitas una sesión activa y conexión.');
  }
  return {uid:S.user.uid, perfil:S.perfil, rol:S.usuario.rol, fecha:hoyISO(), hora:horaActual()};
}
const contador = () => doc(db,'config','contadores');

export async function crearOrden(datos) {
  const autor = autorActual();
  const id = uid('ot');
  const ref = doc(db,'ordenes',id);
  const control = contador();
  return runTransaction(db,async tx=>{
    const secuencia = await tx.get(control);
    const numero = Number(secuencia.data()?.seqOt || 0) + 1;
    const orden = nuevaOrden(datos,numero,autor);
    tx.set(control,{seqOt:numero},{merge:true});
    tx.set(ref,{...orden, creadoEn:serverTimestamp(), actualizadoEn:serverTimestamp()});
    return {...orden,id};
  });
}

export async function modificarOrden(vista, comando) {
  const autor = autorActual();
  const ref = doc(db,'ordenes',vista.id);
  const ingreso = comando.tipo === 'cobro' ? doc(collection(db,'registros')) : null;
  const control = contador();
  const accion = {...comando};
  if (accion.tipo === 'servicio') accion.id = uid('detalle');
  return runTransaction(db,async tx=>{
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
      const secuencia = await tx.get(control);
      const correlativo = Number(secuencia.data()?.seqReg || 0) + 1;
      tx.set(control,{seqReg:correlativo},{merge:true});
      tx.set(ingreso,{...cobro, correlativo, ordenId:vista.id, creadoEn:serverTimestamp(),
        comision:cobro.pago === 'Tarjeta' ? r2(cobro.monto*tasa) : 0});
    }
    tx.set(ref,{...orden,actualizadoEn:serverTimestamp()});
    return {...orden,id:vista.id};
  });
}
