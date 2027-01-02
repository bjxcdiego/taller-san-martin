// El archivo conserva las referencias de la inspección, nunca los archivos binarios.
const clave=v=>String(v??'').toLowerCase().normalize('NFD').replace(/[^a-z0-9]/g,'');
export function buscarFichas(lista,busqueda,filtro){
  const texto=clave(busqueda);
  return lista.filter(({o,c,i,estado})=>{
    if(filtro==='cerradas'&&!['Vencido','Desactivado'].includes(estado))return false;
    if(filtro==='activas'&&estado!=='Activo')return false;
    if(filtro==='inspecciones'&&!i)return false;
    if(!texto)return true;
    return [o.codigo,o.vehiculo,o.placa,o.cliente,i?.ingreso.placa,i?.ingreso.vehiculo,
      ...Array.from(c?.huellas?.values()||[],r=>r.folio)].some(x=>clave(x).includes(texto));
  });
}
export function guardarVersion(c,recibo,fecha){
  if(!recibo)return;
  c.versiones??=[];
  const ultima=c.versiones.at(-1);
  if(ultima&&JSON.stringify(ultima.recibo)===JSON.stringify(recibo))return;
  c.versiones.push({fecha,recibo:structuredClone(recibo)});
}
export function resumenFotos(inspeccion,consultar){
  const marcas=inspeccion?[...inspeccion.ingreso.marcas,...inspeccion.anexos]:[];
  const ids=[...new Set(marcas.map(m=>m.foto).filter(Boolean))];
  const disponibles=ids.map(consultar).filter(Boolean);
  return {total:ids.length,vivas:disponibles.length,hasta:disponibles.length?Math.max(...disponibles.map(f=>f.hasta)):0};
}
