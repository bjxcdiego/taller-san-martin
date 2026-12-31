import { S } from './state.js';
import { uid } from './utils.js';
import { Aviso, nuevaOrden, aplicarCambio } from './orden-modelo.js';
import { crearOrden, modificarOrden } from './orden-datos.js';

// Un intento conserva sus identificadores aunque se pierda la respuesta del servidor.
export function prepararLote(vista, datos, lineas) {
  const autor={uid:S.user.uid, perfil:S.perfil};
  if (vista && !lineas.length) throw new Aviso('Elige un servicio.');
  const ingreso={...datos, motivo:datos.motivo?.trim() ||
    lineas.map(l=>l.servicio.nombre).join(' · ').slice(0,200)};
  let prueba=vista || nuevaOrden(ingreso,1,autor);
  const acciones=lineas.map(({servicio,cantidad,importe,unitario,nota})=>{
    const accion={tipo:'servicio',id:uid('detalle'),catalogoId:servicio.id,
      cantidad,importe,unitario,nota,precioVisto:servicio.precioSugerido,
      nombreVisto:servicio.nombre,fijaVista:!!servicio.rapido};
    prueba=aplicarCambio(prueba,{...accion,servicio},autor).orden;
    return accion;
  });
  return {uid:autor.uid,id:vista?.id || uid('ot'),vista,ingreso,acciones,confirmadas:0};
}

// Firestore admite un alta sin líneas y un evento por revisión. Confirmar cada
// paso antes de avanzar permite continuar desde el último acuse de recibo.
export async function guardarLote(lote, progreso=()=>{}) {
  const comprobar=()=>{
    if (lote.uid!==S.user?.uid) throw new Aviso('Cambió la cuenta activa.');
  };
  comprobar();
  if (!lote.vista) {
    lote.vista=await crearOrden(lote.ingreso,lote.id,lote.acciones);
    progreso(lote);
  }
  while (lote.confirmadas<lote.acciones.length) {
    comprobar();
    const linea=lote.acciones[lote.confirmadas];
    lote.vista=await modificarOrden(lote.vista,linea);
    lote.confirmadas++;
    progreso(lote);
  }
  return lote.vista;
}
