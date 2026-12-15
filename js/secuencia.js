import { db, doc, runTransaction } from './firebase.js';
import { S } from './state.js';
import { Aviso } from './orden-modelo.js';

// La regla del contador exige exactamente +1. Dos transacciones que leen el mismo
// número pueden recibir permission-denied antes de que el SDK detecte la colisión.
export async function conSecuencia(campo,operacion) {
  const uid=S.user?.uid;
  const ref=doc(db,'config','contadores');
  const cuentaActiva=()=>uid && S.user?.uid===uid && S.usuario?.uid===uid && S.usuario.activo;
  const leer=async tx=>Number((await tx.get(ref)).data()?.[campo]??0);
  for(let intento=0;;intento++) {
    let anterior;
    try {
      return await runTransaction(db,async tx=>{
        anterior=undefined;
        if(!cuentaActiva()) throw new Aviso('Revisa la cuenta activa.');
        // Pedir el consecutivo solo al terminar todas las otras lecturas.
        return operacion(tx,async()=>{
          anterior=await leer(tx);
          if(!cuentaActiva()) throw new Aviso('Cambió la cuenta.');
          const numero=anterior+1;
          tx.set(ref,{[campo]:numero},{merge:true});
          return numero;
        });
      });
    } catch(error) {
      if(error.code!=='permission-denied' || anterior===undefined || intento>=2 ||
        !cuentaActiva() || !S.conectado) throw error;
      // Leer el valor confirmado por el servidor. Un rechazo normal se propaga.
      const actual=await runTransaction(db,leer);
      if(!(actual>anterior) || !cuentaActiva()) throw error;
    }
  }
}
