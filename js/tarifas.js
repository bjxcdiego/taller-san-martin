import { S, puedeVerFinanzas } from './state.js';
import { db, doc, runTransaction } from './firebase.js';
import { Aviso } from './orden-modelo.js';
import { r2 } from './utils.js';

export async function guardarTarifas(cambios) {
  if (!S.usuario?.activo || !puedeVerFinanzas() || !S.user || S.user.uid!==S.usuario.uid)
    throw new Aviso('Se requiere una cuenta de dueño o administrador.');
  if (!S.conectado || S.errorCarga) throw new Aviso('Revisa tu conexión antes de guardar.');
  if (!cambios.length || cambios.some(c=>!(c.precio>0 && c.precio<=100000 && r2(c.precio)===c.precio)))
    throw new Aviso('Revisa los precios. Usa hasta dos decimales.');
  return runTransaction(db,async tx=>{
    const refs=cambios.map(c=>doc(db,'catalogo',c.id));
    const leidos=await Promise.all(refs.map(ref=>tx.get(ref)));
    cambios.forEach((c,i)=>{
      const s=leidos[i].data();
      if (!s?.rapido || s.tipo!=='Servicio' || s.activo===false || s.precioSugerido!==c.original)
        throw new Aviso('Una tarifa cambió en otro dispositivo. Pulsa Descartar para ver los precios vigentes.');
      tx.set(refs[i],{precioSugerido:c.precio},{merge:true});
    });
  });
}
