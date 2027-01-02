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

async function verificarServicio(tx,accion) {
  const servicio=(await tx.get(doc(db,'catalogo',accion.catalogoId))).data();
  if (!servicio || servicio.activo===false || servicio.tipo!=='Servicio' ||
      (servicio.rapido && servicio.precioSugerido!==accion.precioVisto) ||
      (accion.nombreVisto!==undefined && (accion.nombreVisto!==servicio.nombre ||
        accion.fijaVista!==!!servicio.rapido || (servicio.pideNota && !accion.nota?.trim()))))
    throw new Aviso('Cambió el catálogo. Revisa el servicio y su tarifa.');
  return {...servicio,id:accion.catalogoId};
}

export async function crearOrden(datos, id=uid('ot'), acciones=[]) {
  const autor = autorActual();
  const ref = doc(db,'ordenes',id);
  return conSecuencia('seqOt',async (tx,siguiente)=>{
    const previa=(await tx.get(ref)).data();
    if (previa) {
      if (previa.creadoPorUid!==autor.uid || previa.revision!==1)
        throw new Aviso('Revisa la orden existente en En taller antes de continuar.');
      return {...previa,id};
    }
    await Promise.all(acciones.map(a=>verificarServicio(tx,a)));
    const numero=await siguiente();
    const orden = nuevaOrden(datos,numero,autor);
    tx.set(ref,{...orden, creadoEn:serverTimestamp(), actualizadoEn:serverTimestamp()});
    return {...orden,id};
  });
}

export async function modificarOrden(vista, comando) {
  const autor = autorActual();
  const ref = doc(db,'ordenes',vista.id);
  const ingreso = ['cobro','repuesto','gasto'].includes(comando.tipo) ? doc(collection(db,'registros')) : null;
  const accion = {...comando};
  if (['servicio','repuesto','gasto'].includes(accion.tipo)) accion.id ??= uid('detalle');
  return conSecuencia('seqReg',async (tx,siguiente)=>{
    const snap = await tx.get(ref);
    const actual = snap.data();
    if (accion.tipo==='servicio' && actual?.items?.some(i=>i.id===accion.id && i.creadoPorUid===autor.uid)) {
      if (actual.revision!==vista.revision+1) throw new Aviso('La orden cambió. Revisa los servicios guardados.');
      return {...actual,id:vista.id};
    }
    if (!actual || actual.revision !== vista.revision)
      throw new Aviso('La orden cambió en otro dispositivo. Ciérrala y vuelve a abrirla.');
    if (accion.tipo === 'servicio') {
      accion.servicio=await verificarServicio(tx,accion);
    }
    const {orden,cobro,gasto} = aplicarCambio(actual,accion,autor);
    if(gasto){
      const correlativo=await siguiente();
      orden.bitacora.at(-1).gastoId=ingreso.id;
      tx.set(ingreso,{...gasto,correlativo,ordenId:vista.id,creadoEn:serverTimestamp()});
    }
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
