import {comprobante} from './comprobante.js';
// La duración de un seguimiento es independiente de las fichas estáticas anteriores.
export const plazo=45*86400000;
export const etapas={
  Recibido:[1,'Recibido'],'En proceso':[2,'En proceso'],'Esp. repuesto':[2,'Esperando repuesto'],
  Listo:[3,'Listo para recoger'],Entregado:[4,'Entregado']
};
export function estadoEnlace(c,o,ahora){
  if(!c)return 'Sin crear';
  if(c.baja||!o||!Object.hasOwn(etapas,o.estado))return 'Desactivado';
  return ahora>=c.creado+plazo?'Vencido':'Activo';
}
export function iniciar(o,clave,ahora){
  if(!Object.hasOwn(etapas,o.estado))throw Error('Orden no disponible');
  return {clave,creado:ahora,eventos:[{estado:o.estado,fecha:ahora,texto:''}]};
}
export function registrar(c,o,ahora,mensaje=''){
  if(estadoEnlace(c,o,ahora)!=='Activo')return false;
  const texto=mensaje.trim().slice(0,160);
  if(!texto&&c.eventos.at(-1).estado===o.estado)return false;
  c.eventos.push({estado:o.estado,fecha:ahora,texto});
  return true;
}
// Lista cerrada de campos. No transferir ni la orden ni la bitácora del taller.
export function paraCliente(c,o,inspeccion,ahora,tipo,foto){
  const situacion=estadoEnlace(c,o,ahora);
  if(situacion!=='Activo')return {situacion};
  const i=inspeccion?.ingreso;
  const datos={situacion,numero:o.codigo,fecha:o.ingreso,vehiculo:o.vehiculo||'Vehículo',
    tipo:i?.tipo||tipo,color:i?.color||'plata',estado:o.estado,vence:c.creado+plazo,
    eventos:c.eventos.map(({estado,fecha,texto})=>({estado,fecha,texto}))};
  const factura=comprobante(c,o);
  if(factura)datos.comprobante=factura;
  if(i){
    const marca=(m,anexo)=>({v:m.v,x:m.x,y:m.y,t:m.t,detalle:m.detalle||'',
      fecha:anexo?m.fecha:i.fecha,anexo,foto:m.foto?foto(m.foto):undefined});
    datos.inspeccion={fecha:i.fecha,resultado:i.resultado,
      marcas:[...i.marcas.map(m=>marca(m,false)),...inspeccion.anexos.map(m=>marca(m,true))]};
  }
  return datos;
}
