// Inspecciones independientes de órdenes, caja y fichas compartidas.
export const vistas=['Izquierda','Frente','Derecha','Atrás','Superior'];
export const lados=['Lateral izquierdo','Frente','Lateral derecho','Parte trasera','Vista superior'];
export const clases=['Rayón','Golpe','Pintura','Pieza dañada','Cristal','Otro'];
export const resultados=['Sin daños visibles','Inspección no realizada'];
export const abierto=o=>['Recibido','En proceso','Esp. repuesto'].includes(o.estado);
export const permiteInicio=o=>o.estado==='Recibido' && !o.bitacora?.some(b=>b.texto?.startsWith('Recibido → '));
export function fechaLimite(ms){
  // Tres meses calendario en Guatemala. Acotar al último día del mes.
  const offset=6*3600000, f=new Date(ms-offset);
  const ultimo=new Date(Date.UTC(f.getUTCFullYear(),f.getUTCMonth()+4,0)).getUTCDate();
  f.setUTCMonth(f.getUTCMonth()+3,Math.min(ultimo,f.getUTCDate()));
  return +f+offset;
}
export function puntoValido(v,x,y,tipo){
  if(!vistas[v]||![x,y].every(Number.isFinite))return false;
  const borde=tipo==='moto' && ![0,2].includes(v)?36:
    (v===1||v===3)?26:v===4?8:3;
  return x>=borde && x<=100-borde && y>=7 && y<=94;
}
export function confirmar(borrador,orden,autor,fecha){
  if(!permiteInicio(orden)||!borrador.tipo||(!borrador.marcas.length&&!resultados.includes(borrador.resultado)))
    throw Error('Falta revisar el ingreso.');
  const marcas=borrador.marcas.map(m=>Object.freeze({...m}));
  return {ingreso:Object.freeze({tipo:borrador.tipo,color:borrador.color,autor,fecha,
    vehiculo:orden.vehiculo,placa:orden.placa,codigo:orden.codigo,
    marcas:Object.freeze(marcas),resultado:marcas.length?'':borrador.resultado}),anexos:[]};
}
export function anexar(ficha,orden,marca,autor,fecha){
  if(!abierto(orden)||!ficha.ingreso)throw Error('Orden cerrada.');
  return {ingreso:ficha.ingreso,anexos:[...ficha.anexos,Object.freeze({...marca,autor,fecha})]};
}
export const visibles=f=>f.ingreso?[...f.ingreso.marcas,...f.anexos]:f.marcas;
