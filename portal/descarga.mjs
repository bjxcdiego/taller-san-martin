import { fecha, paisaje } from './ficha.mjs';
import { ilustracion } from './vehiculos.mjs';
import { lienzoQR, pruebaQR, guardarArchivo } from './qr.mjs';

const km=n=>Number.isSafeInteger(n)&&n>=0?n.toLocaleString('es-GT')+' km':'';
const limpiar=s=>String(s??'').normalize('NFC').replace(/[\u0000-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069]/g,' ').replace(/\s+/g,' ').trim();
const unir=partes=>partes.filter(Boolean).join('   ·   ');
const ancho=595.28,alto=841.89,margen=38,util=ancho-2*margen;
export const nombrePDF=d=>'Taller-San-Martin-'+(limpiar(d.numero||d.fecha).replace(/[^A-Za-z0-9_-]/g,'').slice(0,40)||'Ficha')+'.pdf';
function lienzo(w,h){
  const canvas=document.createElement('canvas');
  canvas.width=Math.ceil(w*3);canvas.height=Math.ceil(h*3);
  const c=canvas.getContext('2d');
  c.scale(3,3);return c;
}
function vector(svg){
  const im=new Image();
  im.src='data:image/svg+xml;charset=utf-8,'+encodeURIComponent(svg.replace('<svg ','<svg xmlns="http://www.w3.org/2000/svg" '));
  return im.decode().then(()=>im);
}
async function portada(doc,d,h){
  const c=lienzo(util,h);
  const fondo=c.createLinearGradient(0,0,util,h);
  fondo.addColorStop(0,'#05283b');fondo.addColorStop(1,'#186181');
  c.fillStyle=fondo;c.fillRect(0,0,util+1,h+1);
  c.drawImage(await vector(paisaje()),util-298,0,298,h);
  const velo=c.createLinearGradient(util-300,0,util-152,0);
  velo.addColorStop(0,'#073247');velo.addColorStop(1,'#07324700');
  c.fillStyle=velo;c.fillRect(0,0,util-150,h+1);
  if(d.mostrarIlustracion!==false)c.drawImage(await vector(ilustracion(d.tipo,d.color)),util-254,h-113,244,102);
  c.globalCompositeOperation='destination-in';c.fillStyle='black';
  c.beginPath();c.roundRect(0,0,util,h,14);c.fill();
  return doc.embedPng(c.canvas.toDataURL());
}
function lineas(texto,medir,max){
  const partes=[];let actual='';
  for(const palabra of limpiar(texto).split(' ')){
    if(actual&&medir(actual+' '+palabra)>max){partes.push(actual);actual=''}
    if(actual){actual+=' '+palabra;continue}
    for(const letra of palabra){
      if(actual&&medir(actual+letra)>max){partes.push(actual);actual=''}
      actual+=letra;
    }
  }
  if(actual)partes.push(actual);
  return partes;
}

// Las líneas de texto se mantienen seleccionables. Los caracteres que no están
// en las fuentes estándar se dibujan con la tipografía del dispositivo.
export async function crearPDF(d,{logo,url,vence}){
  const {PDFDocument,StandardFonts,rgb}=await import('./vendor/pdf-lib.mjs');
  const doc=await PDFDocument.create();
  doc.setTitle('Ficha de servicio · Taller San Martín');doc.setAuthor('Taller San Martín');
  const [normal,negrita]=await Promise.all([StandardFonts.Helvetica,StandardFonts.HelveticaBold].map(f=>doc.embedFont(f)));
  const permitidos=new Set(normal.getCharacterSet());
  const estandar=s=>Array.from(s).every(ch=>permitidos.has(ch.codePointAt(0)));
  const medidas=lienzo(1,1);
  function medir(s,n,f){
    if(estandar(s))return f.widthOfTextAtSize(s,n);
    medidas.font=(f===negrita?'bold ':'')+n+'px Arial,sans-serif';
    return medidas.measureText(s).width;
  }
  const color=h=>rgb(...h.match(/../g).map(c=>parseInt(c,16)/255));
  const tinta='073247',gris='456174',claro='dce7ed',blanco='ffffff',naranja='ff721e';
  let pag,y;
  const dibujos=[];
  function texto(s,x,top,n=11,f=normal,tono=tinta,derecha=false){
    s=limpiar(s);if(!s)return;
    if(derecha)x-=medir(s,n,f);
    if(estandar(s)){
      pag.drawText(s,{x,y:alto-top-n,size:n,font:f,color:color(tono)});return;
    }
    const w=Math.ceil(medir(s,n,f))+3,h=n*1.55;
    const ctx=lienzo(w,h),hoja=pag;
    ctx.font=(f===negrita?'bold ':'')+n+'px Arial,sans-serif';ctx.fillStyle='#'+tono;ctx.fillText(s,0,n*1.2);
    dibujos.push(doc.embedPng(ctx.canvas.toDataURL()).then(im=>hoja.drawImage(im,{x,y:alto-top+.2*n-h,width:w,height:h})));
  }
  const barra=(x,top,w,h,tono)=>pag.drawRectangle({x,y:alto-top-h,width:w,height:h,color:color(tono)});
  const img=(im,x,top,w,h)=>pag.drawImage(im,{x,y:alto-top-h,width:w,height:h});
  await logo.decode();
  const marca=lienzo(116,64);marca.drawImage(logo,0,0,116,64);
  const [logotipo,qr]=await Promise.all([doc.embedPng(marca.canvas.toDataURL()),doc.embedPng(lienzoQR(url).toDataURL())]);
  const demo=url===pruebaQR;
  const folio=unir([fecha(d.fecha,true),d.numero?'N.º '+limpiar(d.numero).slice(0,24):'']);
  function pagina(){
    pag=doc.addPage([ancho,alto]);
    const primera=doc.getPageCount()===1;
    if(primera)img(logotipo,margen,24,116,64);
    else texto('Taller San Martín',margen,29,15,negrita);
    texto(primera?'Ficha de servicio':'Ficha de servicio  /  Continuación',ancho-margen,primera?33:26,primera?19:12,negrita,tinta,true);
    texto(folio,ancho-margen,primera?61:44,10.5,normal,gris,true);
    y=primera?104:75;
    if(!primera)barra(margen,64,util,1,claro);
  }
  pagina();
  const nombre=unir([limpiar(d.vehiculo)||'Vehículo',Number.isInteger(d.modelo)?d.modelo:'']);
  const titulos=lineas(nombre,s=>medir(s,21,negrita),224);
  const altoHero=Math.max(133,88+titulos.length*25);
  img(await portada(doc,d,altoHero),margen,y,util,altoHero);
  const inicio=y+(altoHero-55-25*titulos.length)/2;
  barra(margen+20,inicio+4,15,2.5,naranja);
  texto('VEHÍCULO ATENDIDO',margen+42,inicio,9,negrita,'dceef6');
  titulos.forEach((t,i)=>texto(t,margen+20,inicio+20+25*i,21,negrita,blanco));
  texto(unir([/^[A-Z]{3}$/.test(d.placaFinal)?'P••• '+d.placaFinal:'',km(d.kilometraje)]),margen+20,inicio+30+titulos.length*25,12,negrita,'dceef6');
  y+=altoHero+19;
  function espacio(h){if(y+h>(doc.getPageCount()===1?694:774))pagina()}
  function seccion(titulo,filas){
    if(!filas.length)return;
    let anterior;
    for(const fila of filas){
      const [principal,detalle='',cantidad='']=fila;
      const tit=lineas(principal,s=>medir(s,11.8,negrita),util-(cantidad?98:36));
      const det=lineas(detalle,s=>medir(s,10.8,normal),util-34);
      const h=10+tit.length*16+det.length*15;
      espacio(h+(anterior===pag?0:33));
      if(anterior!==pag){
        texto(titulo,margen,y,15,negrita);y+=25;
        barra(margen,y,util,1,claro);y+=7;
      }
      anterior=pag;
      pag.drawCircle({x:margen+7,y:alto-y-7,size:3.3,color:color('0a887b')});
      if(cantidad)texto(cantidad,ancho-margen-5,y,11,negrita,gris,true);
      for(const t of tit){texto(t,margen+20,y,11.8,negrita);y+=16}
      for(const t of det){texto(t,margen+20,y,10.8,normal,gris);y+=15}
      y+=10;
    }
    y+=8;
  }
  seccion('Trabajos realizados',d.trabajos.map(t=>[t.titulo,t.detalle]));
  seccion('Repuestos utilizados',(d.repuestos||[]).map(p=>[p.nombre,p.referencia,p.cantidad?'× '+p.cantidad:'']));
  seccion('Recomendaciones',(d.recomendaciones||[]).map(t=>[t]));
  const proximo=d.proximo;
  if(proximo&&(fecha(proximo.fecha)||km(proximo.kilometraje))){
    const limite=km(proximo.kilometraje),dia=fecha(proximo.fecha);
    const tit=lineas(proximo.titulo||'Próximo servicio',s=>medir(s,12,negrita),util-40);
    const h=55+tit.length*16;
    espacio(h);barra(margen,y,util,h,'fff3e6');barra(margen,y,4,h,naranja);
    tit.forEach((t,i)=>texto(t,margen+17,y+10+i*16,12,negrita));
    texto(limite&&dia?limite+' o el '+dia+', lo que ocurra primero.':limite||dia,margen+17,y+18+tit.length*16,12,normal,tinta);
  }
  const paginas=doc.getPages();
  paginas.forEach((hoja,i)=>{
    pag=hoja;
    if(i===0){
      barra(margen,703,util,1,claro);img(qr,margen-4,710,78,78);
      texto(demo?'Ficha de práctica':'Consulta tu ficha en línea',margen+87,720,12,negrita);
      texto(demo?'Este QR identifica una demostración sin datos reales.':'Escanea el QR hasta el '+vence+'. Quien tenga el código podrá abrir la ficha.',margen+87,741,10,normal,gris);
      texto('Puedes conservar este PDF para tus próximas visitas.',margen+87,758,10,normal,gris);
    }
    barra(margen,792,util,1,claro);
    texto('TALLER SAN MARTÍN',margen,801,8.5,negrita);
    texto('MULTISERVICIOS',margen+99,801,8.5,negrita,'b54a00');
    texto('Página '+(i+1)+' de '+paginas.length,ancho-margen,800,9,normal,gris,true);
  });
  await Promise.all(dibujos);
  return doc.save();
}

export async function descargar(boton,datos,opciones,informar){
  const etiqueta=boton.innerHTML;
  boton.disabled=true;boton.textContent='Preparando PDF…';informar('');
  try{
    const bytes=await crearPDF(datos,opciones);
    if(boton.isConnected)guardarArchivo(new Blob([bytes],{type:'application/pdf'}),nombrePDF(datos));
  }catch{
    if(boton.isConnected)informar('No se pudo preparar el PDF. Comprueba tu conexión y vuelve a intentarlo.');
  }finally{boton.disabled=false;boton.innerHTML=etiqueta}
}
