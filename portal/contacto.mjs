// Datos públicos del taller. El enlace de reseñas es el mismo para todas las fichas.
export const taller=Object.freeze({
  whatsapp:'50247618094',
  nombre:'Taller San Martín, Bulevar Minerva, Guatemala',
  lugar:'ChIJ1UExLhWfiYURdALdD-1Xw9o',
  // Centro del Plus Code MCHX+73X. Confirmar la entrada antes del lanzamiento.
  coordenadas:'14.6782375,-90.552265625',
  resena:'https://g.page/r/CXQC3Q_tV8PaEAE/review'
});

export function mensajeConsulta(numero){
  const folio=String(numero??'').trim();
  const ref=/^(?:(?:OT|R)-)?\d{1,16}$/.test(folio)?' '+folio:'';
  return 'Hola, Taller San Martín. Tengo una consulta sobre mi ficha de servicio'+ref+'.';
}

function resenaGoogle(valor){
  if(!valor)return '';
  try{
    const url=new URL(valor);
    const permitidos=['g.page','search.google.com','maps.google.com','www.google.com','maps.app.goo.gl','share.google'];
    if(url.protocol==='https:'&&permitidos.includes(url.hostname)&&!url.username&&!url.password&&!url.port&&url.pathname!=='/')return url.href;
  }catch{ /* Ocultar el botón si el enlace está incompleto. */ }
  return '';
}

export function enlacesTaller(numero){
  const enc=encodeURIComponent;
  return {
    whatsapp:'https://wa.me/'+taller.whatsapp+'?text='+enc(mensajeConsulta(numero)),
    maps:'https://www.google.com/maps/search/?api=1&query='+enc(taller.nombre)+'&query_place_id='+enc(taller.lugar),
    waze:'https://www.waze.com/ul?ll='+enc(taller.coordenadas)+'&navigate=yes',
    resena:resenaGoogle(taller.resena)
  };
}
