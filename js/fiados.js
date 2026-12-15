import { S } from './state.js';
import { db, doc, runTransaction, serverTimestamp } from './firebase.js';
import { puedeEditar } from './negocio.js';
import { Aviso } from './orden-modelo.js';
import { hoyISO, horaActual, r2 } from './utils.js';

export function cobrable(r,autor=S.usuario) {
  return !!r?.id && !r.ordenId && r.tipo==='Trabajo' && r.estado==='Por cobrar' &&
    r.monto>0 && puedeEditar(autor,r);
}

export async function cobrarFiado(vista,pago) {
  const autor=S.usuario;
  if (!S.conectado || S.errorCarga || !S.user || S.user.uid!==autor?.uid)
    throw new Aviso('Revisa tu conexión y tu cuenta.');
  if (!cobrable(vista) || !['Efectivo','Tarjeta','Transferencia'].includes(pago))
    throw new Aviso('Comprueba el fiado y la forma de pago.');
  const ref=doc(db,'registros',vista.id);
  const perfil=S.perfil;
  return runTransaction(db,async tx=>{
    const r=(await tx.get(ref)).data();
    if (!cobrable({...r,id:vista.id},autor) ||
        ['monto','creadoPorUid','concepto','nota','fecha'].some(k=>r[k]!==vista[k]))
      throw new Aviso('El fiado cambió o ya se cobró. Revisa Registros.');
    const tasa=pago==='Tarjeta' ? (await tx.get(doc(db,'config','general'))).data()?.comisionPct ?? 0 : 0;
    tx.set(ref,{estado:'Pagado',pago,fechaPago:hoyISO(),horaPago:horaActual(),
      comision:r2(r.monto*tasa),cobradoPor:perfil,cobradoPorUid:autor.uid,
      cobradoEn:serverTimestamp()},{merge:true});
  });
}
