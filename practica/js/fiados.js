import { S } from './state.js';
import { db, doc, runTransaction, serverTimestamp } from './firebase.js';
import { puedeEditar } from './negocio.js';
import { saldoFiado, abonosActivos } from './flujos.js';
import { Aviso } from './orden-modelo.js';
import { hoyISO, horaActual, r2, uid } from './utils.js';

export function cobrable(r,autor=S.usuario) {
  return !!r?.id && !r.ordenId && r.tipo==='Trabajo' && r.estado==='Por cobrar' &&
    saldoFiado(r)>0 && puedeEditar(autor,r);
}

export async function cobrarFiado(vista,pago,importe=saldoFiado(vista)) {
  const monto=Number(importe);
  if (!cobrable(vista) || !['Efectivo','Tarjeta','Transferencia'].includes(pago))
    throw new Aviso('Comprueba el crédito y la forma de pago.');
  if(!(monto>0) || r2(monto)!==monto || monto>saldoFiado(vista))
    throw new Aviso('Revisa el importe. No puede superar el saldo pendiente.');
  return actualizar(vista,{id:uid('abono'),pago,monto});
}

export async function anularAbono(vista,id,motivo) {
  const razon=String(motivo||'').trim();
  if(!razon || razon.length>200) throw new Aviso('Escribe el motivo de la anulación.');
  return actualizar(vista,{id,motivo:razon});
}

async function actualizar(vista,accion) {
  const autor=S.usuario;
  if (!S.conectado || S.errorCarga || !S.user || S.user.uid!==autor?.uid)
    throw new Aviso('Revisa tu conexión y tu cuenta.');
  const ref=doc(db,'registros',vista.id);
  const por={uid:autor.uid,perfil:S.perfil,fecha:hoyISO(),hora:horaActual()};
  return runTransaction(db,async tx=>{
    const r=(await tx.get(ref)).data();
    if (!puedeEditar(autor,r) || r.ordenId || r.tipo!=='Trabajo' ||
        ['monto','creadoPorUid','concepto','nota','fecha','estado','revision'].some(k=>r[k]!==vista[k]))
      throw new Aviso('El crédito cambió o ya se cobró. Revisa Registros.');
    let abonos=[...(r.abonos||[])];
    if(accion.motivo) {
      if(!abonos.some(a=>a.id===accion.id && !a.baja)) throw new Aviso('Revisa el abono.');
      abonos=abonos.map(a=>a.id===accion.id?{...a,baja:{...por,motivo:accion.motivo}}:a);
    } else {
      if(!cobrable({...r,id:vista.id},autor) || accion.monto>saldoFiado(r))
        throw new Aviso('El saldo cambió. Vuelve a abrir el crédito.');
      const tasa=accion.pago==='Tarjeta' ? (await tx.get(doc(db,'config','general'))).data()?.comisionPct ?? 0 : 0;
      abonos.push({...accion,...por,comision:r2(accion.monto*tasa)});
    }
    const activos=abonosActivos({abonos});
    const fin=activos.at(-1);
    const completo=saldoFiado({...r,estado:'Por cobrar',abonos})===0;
    const pago=new Set(activos.map(a=>a.pago)).size>1?'Mixto':fin?.pago;
    tx.set(ref,{abonos,revision:(r.revision||0)+1,estado:completo?'Pagado':'Por cobrar',
      pago:completo?pago:'Pendiente',fechaPago:completo?fin.fecha:'',horaPago:completo?fin.hora:'',
      comision:r2(activos.reduce((n,a)=>n+a.comision,0)),cobradoPor:completo?fin.perfil:'',
      cobradoPorUid:completo?fin.uid:'',cobradoEn:completo?serverTimestamp():null},{merge:true});
  });
}
