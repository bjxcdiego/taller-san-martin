// 2.1 · Complemento de Cierre.gs. Instalar solo junto a la versión de producción.
// Solo descarta vistas cifradas vencidas y fotos. Nunca borra la orden ni sus eventos.
function loteArchivo_(ahora,coleccion,consultar) {
  const vista=['vistas21','comprobantes21'].includes(coleccion);
  if(!vista&&coleccion!=='evidencias21')throw Error('Colección no permitida');
  const campo=vista?'creado':'hasta';
  const corte=ahora-(vista?45*86400000:0);
  const prefijo=RAIZ+'/'+coleccion+'/';
  const respuesta=consultar(':runQuery',{structuredQuery:{
    select:{fields:[{fieldPath:campo}]},from:[{collectionId:coleccion}],
    where:{fieldFilter:{field:{fieldPath:campo},op:'LESS_THAN_OR_EQUAL',value:{timestampValue:new Date(corte).toISOString()}}},
    limit:100
  }});
  const escrituras=[];
  for(const fila of respuesta){
    const doc=fila.document;
    if(!doc||!doc.name.startsWith(prefijo)||!doc.updateTime)continue;
    const id=doc.name.slice(prefijo.length);
    if(!/^[A-Za-z0-9_-]{20,64}$/.test(id))continue;
    const valor=Date.parse(doc.fields?.[campo]?.timestampValue);
    if(!Number.isFinite(valor)||valor>corte)continue;
    escrituras.push({delete:doc.name,currentDocument:{updateTime:doc.updateTime}});
  }
  if(escrituras.length)consultar(':commit',{writes:escrituras});
  return escrituras.length;
}
function limpiarArchivoTaller(){
  const ahora=Date.now();
  for(const nombre of ['evidencias21','vistas21','comprobantes21']){
    for(let n=0;n<5;n++)if(loteArchivo_(ahora,nombre,solicitar_)<100)break;
  }
}
function activarLimpiezaArchivo(){
  if(!ScriptApp.getProjectTriggers().some(t=>t.getHandlerFunction()==='limpiarArchivoTaller'))
    ScriptApp.newTrigger('limpiarArchivoTaller').timeBased().everyHours(1).create();
}
