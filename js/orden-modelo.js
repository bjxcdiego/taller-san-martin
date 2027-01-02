import { ESTADOS_OT, PAGOS_TRABAJO, normPlaca, q, r2 } from './utils.js';
import { gestionaNegocio } from './negocio.js';

export class Aviso extends Error {}
function exigir(ok, mensaje) {
  if (!ok) throw new Aviso(mensaje);
}
function texto(s, max = 200) {
  return String(s || '').trim().slice(0, max);
}
export const cerrada = o => ['Entregado', 'Cancelada'].includes(o.estado);
export const saldo = o => r2((o.total || 0) - (o.pagado || 0));
export const propias = (u, item) => gestionaNegocio(u.rol) || u.uid === item.creadoPorUid;

function datosIngreso(datos) {
  const cliente = texto(datos.cliente,80);
  const telefono = texto(datos.telefono,24);
  const placa = normPlaca(datos.placa);
  const vehiculo = texto(datos.vehiculo,80);
  const motivo = texto(datos.motivo);
  exigir(cliente && motivo, 'Escribe el cliente y el motivo del ingreso.');
  exigir(telefono.replace(/\D/g,'').length >= 8, 'Revisa el teléfono del cliente.');
  exigir(placa || vehiculo, 'Escribe la placa o la marca, modelo y año.');
  return {cliente,telefono,placa,vehiculo,motivo};
}

const clave=v=>String(v||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]/g,'');
export function buscarOrdenes(lista,consulta) {
  const valor=clave(consulta);
  if(!valor) return lista;
  return lista.filter(o=>[o.cliente,o.placa,o.vehiculo,o.telefono,o.codigo,o.motivo].some(t=>clave(t).includes(valor)));
}

export function sugerencias(lista,consulta) {
  if(clave(consulta).length<2) return [];
  const vistos=new Set();
  return buscarOrdenes(lista,consulta).filter(o=>{
    const llave=JSON.stringify([clave(o.placa),clave(o.telefono),clave(o.vehiculo),clave(o.cliente)]);
    if(o.estado==='Cancelada' || vistos.has(llave)) return false;
    vistos.add(llave);
    return true;
  }).slice(0,5);
}

export function nuevaOrden(datos, numero, autor) {
  const {cliente,telefono,placa,vehiculo,motivo}=datosIngreso(datos);
  return {
    codigo: 'OT-' + String(numero).padStart(3,'0'), cliente, telefono, placa, vehiculo, motivo,
    estado: 'Recibido', ingreso: autor.fecha, creadoPorUid: autor.uid, responsable: autor.perfil,
    total: 0, pagado: 0, saldo: 0, items: [], revision: 1,
    bitacora: [{...autor, texto:'Ingreso · ' + motivo}]
  };
}

function importe(n) {
  const v = Number(n);
  exigir(v > 0 && v <= 100000 && r2(v) === v, 'Revisa el importe en quetzales. Usa hasta dos decimales.');
  return v;
}

export function aplicarCambio(original, accion, autor) {
  const o = {...original, items: [...(original.items || [])]};
  let mensaje, cobro, gasto;
  const cancelarEntrega = o.estado === 'Entregado' && accion.tipo === 'estado' &&
    accion.estado === 'Cancelada' && gestionaNegocio(autor.rol);
  exigir(!cerrada(o) || cancelarEntrega || (o.estado === 'Entregado' && accion.tipo === 'cobro'),
    'La orden ya está cerrada.');
  switch (accion.tipo) {
    case 'datos': {
      exigir(propias(autor,o),'Solo quien abrió la orden o la administración puede corregir el ingreso.');
      const razon=texto(accion.razon);
      exigir(razon,'Escribe un motivo de corrección.');
      const valores=datosIngreso(accion);
      const cambios=[];
      for(const [campo,nuevo] of Object.entries(valores)) {
        if((original[campo]||'')===nuevo) continue;
        cambios.push(campo+' · '+(original[campo]||'—')+' → '+(nuevo||'—'));
        o[campo]=nuevo;
      }
      exigir(cambios.length,'No hay cambios para guardar.');
      mensaje='Corrigió el ingreso · '+razon+' · '+cambios.join(' / ');
      break;
    }
    case 'estado': {
      const estado = accion.estado;
      exigir(ESTADOS_OT.includes(estado) && estado !== o.estado, 'Selecciona otro estado.');
      if (estado === 'Cancelada') {
        exigir(!o.pagado, 'La orden tiene pagos. Revisa la caja antes de cancelarla.');
        exigir(propias(autor, o), 'Solo quien abrió la orden o la administración puede cancelarla.');
        exigir(texto(accion.motivo), 'Escribe el motivo de cancelación.');
        o.cancelacion = {...autor,motivo:texto(accion.motivo),estadoAnterior:o.estado};
      }
      if (estado === 'Entregado') o.entrega = autor.fecha;
      if (estado === 'Entregado' || estado === 'Listo') {
        exigir(o.total > 0, 'Agrega al menos un servicio antes de finalizar.');
        o.fechaTrabajo ||= autor.fecha;
      }
      mensaje = o.estado + ' → ' + estado;
      if (estado === 'Cancelada') mensaje += ' · ' + texto(accion.motivo);
      o.estado = estado;
      break;
    }
    case 'nota':
      mensaje = texto(accion.nota);
      exigir(mensaje, 'Escribe un avance.');
      break;
    case 'servicio': {
      const s = accion.servicio;
      exigir(s?.tipo === 'Servicio' && s.activo !== false, 'Elige un servicio disponible.');
      const cantidad = Number(accion.cantidad);
      exigir(Number.isInteger(cantidad) && cantidad >= 1 && cantidad <= 99, 'Revisa la cantidad.');
      const nota = texto(accion.nota);
      exigir(!s.pideNota || nota, 'Describe el trabajo en la nota.');
      const precio = importe(s.rapido ? s.precioSugerido : accion.importe);
      const monto = importe(s.rapido || accion.unitario ? r2(precio*cantidad) : precio);
      const item = {id:accion.id, catalogoId:s.id, concepto:s.nombre, cantidad, monto,
        nota, perfil:autor.perfil, creadoPorUid:autor.uid, fecha:autor.fecha};
      o.items.push(item);
      mensaje = 'Agregó ' + item.concepto + ' × ' + cantidad + ' · ' + q(monto);
      break;
    }
    case 'repuesto':
    case 'gasto': {
      const pieza=accion.tipo==='repuesto';
      const nombre=texto(accion.nombre,75);
      const conCosto=!pieza||accion.compra==='si';
      const conCargo=pieza||accion.cargar==='si';
      exigir(nombre,'Escribe una descripción.');
      const concepto=pieza?'Repuesto':'Gasto adicional';
      const partes=[concepto+' · '+nombre];
      if(conCargo){
        const monto=importe(accion.precio);
        exigir(accion.id&&!o.items.some(i=>i.id===accion.id),'El cargo ya está en la orden.');
        o.items.push({id:accion.id,concepto:nombre,claseCargo:pieza?'Repuesto':'Adicional',
          cantidad:1,monto,nota:'',perfil:autor.perfil,creadoPorUid:autor.uid,fecha:autor.fecha});
        partes.push('Cliente '+q(monto));
      }
      if(conCosto){
        exigir(['Efectivo','Transferencia'].includes(accion.pago),'Revisa la forma de pago.');
        const monto=importe(accion.costo);
        gasto={tipo:'Gasto',estado:'—',concepto,categoria:pieza?'Repuestos':'Otros',cantidad:1,
          monto,nota:nombre,fecha:autor.fecha,hora:autor.hora,perfil:autor.perfil,pago:accion.pago,
          creadoPorUid:autor.uid,comision:0,fechaPago:'',placa:'',modelo:'',
          ...(conCargo?{cargoId:accion.id}:{})};
        partes.push('Gasto '+q(monto));
      }
      mensaje=partes.join(' · ');
      break;
    }
    case 'anular': {
      const i = o.items.findIndex(x => x.id === accion.id && !x.anulado);
      exigir(i >= 0 && propias(autor,o.items[i]), 'No puedes anular ese trabajo.');
      const motivo = texto(accion.motivo);
      exigir(motivo, 'Indica por qué se anula el trabajo.');
      o.items[i] = {...o.items[i], anulado:true, motivoAnulacion:motivo, anuladoPorUid:autor.uid,
        anuladoPor:autor.perfil,fechaAnulacion:autor.fecha,horaAnulacion:autor.hora};
      mensaje = 'Anuló ' + o.items[i].concepto + ' · ' + q(o.items[i].monto) + ' · ' + motivo;
      break;
    }
    case 'cobro': {
      const monto = importe(accion.importe);
      exigir(monto <= saldo(o), 'El monto supera el saldo actual.');
      exigir(PAGOS_TRABAJO.includes(accion.pago) && accion.pago !== 'Pendiente', 'Revisa la forma de pago.');
      o.pagado = r2((o.pagado || 0) + monto);
      const clase = saldo(o) === 0 ? 'Saldo' : o.pagado === monto ? 'Anticipo' : 'Abono';
      cobro = {tipo:'Trabajo', clase, concepto:clase+' · '+o.codigo, cantidad:1, monto,
        pago:accion.pago, estado:'Pagado', fecha:autor.fecha, fechaPago:autor.fecha, hora:autor.hora,
        nota:texto(accion.nota), perfil:autor.perfil, creadoPorUid:autor.uid, placa:o.placa || ''};
      mensaje = clase + ' · ' + q(monto) + ' · ' + accion.pago;
      break;
    }
    default: throw new Aviso('Acción desconocida.');
  }
  if (['servicio','anular','repuesto','gasto'].includes(accion.tipo)) {
    o.total = r2(o.items.reduce((t,x) => t + (x.anulado ? 0 : x.monto),0));
    exigir(o.total >= (o.pagado || 0), 'El total quedaría por debajo de los abonos recibidos.');
    exigir(o.estado !== 'Listo' || o.total > 0, 'Vuelve a En proceso antes de quitar el último servicio.');
  }
  o.saldo = o.estado === 'Cancelada' ? 0 : saldo(o);
  o.revision = (o.revision || 0) + 1;
  o.bitacora = [...(o.bitacora || []), {...autor, texto:mensaje}];
  return {orden:o, cobro,...(gasto?{gasto}:{})};
}

// Los importes generados y los créditos de órdenes se derivan, nunca se suman a los cobros.
export function movimientosOrdenes(ordenes) {
  const filas = [];
  for (const o of ordenes) {
    if (o.estado === 'Cancelada' || !o.fechaTrabajo || !(o.total > 0)) continue;
    const base = {tipo:'Trabajo', ordenId:o.id, concepto:o.codigo+' · '+(o.placa || o.vehiculo),
      fecha:o.fechaTrabajo, perfil:o.responsable, clase:'Orden', monto:o.total, estado:'Realizado'};
    filas.push(base);
    if (o.estado === 'Entregado' && saldo(o) > 0) {
      filas.push({...base, fecha:o.entrega, clase:'Saldo', monto:saldo(o), estado:'Por cobrar',
        nota:[o.cliente,o.telefono].join(' · ')});
    }
  }
  return filas;
}
