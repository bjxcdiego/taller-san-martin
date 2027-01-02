// Los importes de la ficha se expresan en centavos. El único total válido es el de la orden.
export const dinero=n=>'Q'+(n/100).toLocaleString('es-GT',{minimumFractionDigits:2,maximumFractionDigits:2});
export const finalizable=o=>['Listo','Entregado'].includes(o?.estado);
const centavos=x=>{
  const valor=String(x??'').trim().replace(',','.');
  if(!/^\d{1,10}(\.\d{1,2})?$/.test(valor))throw Error('Usa importes positivos con hasta dos decimales.');
  return Math.round(Number(valor)*100);
};
export const activos=o=>(o.items||[]).filter(x=>!x.anulado);
export const esCargo=x=>['Repuesto','Adicional'].includes(x.claseCargo);
export const lineaImporte=s=>esCargo(s)?[s.claseCargo,s.importe]:['Mano de obra',s.trabajo];
export const base=o=>JSON.stringify([o.total,activos(o).map(x=>[x.id,x.concepto,x.cantidad,x.monto,...(esCargo(x)?[x.claseCargo]:[])])]);
export function preparar(o,borrador){
  return activos(o).map(x=>{
    const previo=borrador?.find(f=>f.id===x.id);
    return {id:x.id,nombre:previo?.nombre??x.concepto,piezas:esCargo(x)?[]:structuredClone(previo?.piezas||[])};
  });
}
export function calcular(o,filas){
  const items=activos(o);
  if(!items.length||items.length!==filas.length)throw Error('Revisa los servicios de la orden.');
  let total=0,repuestos=0,adicionales=0;
  const servicios=items.map((x,i)=>{
    const fila=filas[i],nombre=fila.nombre.trim(),importe=centavos(x.monto);
    if(fila.id!==x.id||!nombre||nombre.length>100)throw Error('Revisa el nombre de cada servicio.');
    if(esCargo(x)){
      if(fila.piezas.length)throw Error('El cargo ya está sumado a la orden.');
      if(x.claseCargo==='Repuesto')repuestos+=importe;else adicionales+=importe;
      total+=importe;
      return {nombre,cantidad:1,claseCargo:x.claseCargo,importe,trabajo:0,piezas:[]};
    }
    let trabajo=importe;
    const piezas=fila.piezas.map(p=>{
      const nombre=p.nombre.trim(),monto=centavos(p.importe);
      if(!nombre||nombre.length>75||!monto)throw Error('Completa el nombre y el valor de cada repuesto.');
      trabajo-=monto;
      repuestos+=monto;
      return {nombre,monto};
    });
    if(trabajo<0)throw Error('Los repuestos superan el precio de «'+nombre+'».');
    total+=importe;
    return {nombre,cantidad:x.cantidad,trabajo,piezas};
  });
  const pagado=centavos(o.pagado??0);
  if(total<=0||total!==centavos(o.total)||pagado>total)throw Error('Verifica el total y los abonos en la orden.');
  return {servicios,mano:total-repuestos-adicionales,repuestos,...(adicionales?{adicionales}:{}),total,pagado,saldo:total-pagado};
}
export function publicarImportes(c,o,filas,fecha){
  if(!finalizable(o))throw Error('Primero cambia la orden a Listo o Entregado.');
  calcular(o,filas);
  c.borrador=structuredClone(filas);
  c.publicado={base:base(o),fecha,filas:structuredClone(filas)};
}
export function comprobante(c,o){
  if(!c.publicado||!finalizable(o)||base(o)!==c.publicado.base)return;
  return {...calcular(o,c.publicado.filas),fecha:c.publicado.fecha};
}
export async function huella(bytes){
  const digest=await crypto.subtle.digest('SHA-256',bytes);
  return Array.from(new Uint8Array(digest),n=>n.toString(16).padStart(2,'0')).join('');
}
export const etiqueta=s=>s.nombre+(s.cantidad>1?' × '+s.cantidad:'');
export const formatoFecha=t=>new Date(t).toLocaleString('es-GT',{timeZone:'America/Guatemala',dateStyle:'medium',timeStyle:'short'});
export const resumenImportes=d=>[['Mano de obra',d.mano],['Repuestos',d.repuestos],...(d.adicionales?[['Adicionales',d.adicionales]]:[]),['Total',d.total],['Abonado',d.pagado],['Saldo pendiente',d.saldo]];
export const resultadoPDF=registro=>registro?'El archivo coincide con el PDF emitido el '+formatoFecha(registro.fecha)+' · '+registro.folio+'.':'El archivo no coincide con ningún PDF de esta ficha.';
export async function leerHuella(file){
  if(!file||file.size>40*1024*1024)throw Error('Selecciona un PDF de hasta 40 MB.');
  return huella(await file.arrayBuffer());
}
