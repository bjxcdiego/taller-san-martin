import { fecha, paisaje } from '../portal/ficha.mjs';
import { ilustracion } from '../portal/vehiculos.mjs';
import {etapas} from '../js/seguimiento-modelo.js';
import {formatoFecha,etiqueta,lineaImporte,dinero,resumenImportes} from '../js/comprobante.js';
import {clases,lados} from '../js/inspeccion-modelo.js';
import {dibujar} from '../js/inspeccion-vistas.js';

const km=n=>Number.isSafeInteger(n)&&n>=0?n.toLocaleString('es-GT')+' km':'';
const limpiar=s=>String(s??'').normalize('NFC').replace(/[\u0000-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069]/g,' ').replace(/\s+/g,' ').trim();
const unir=partes=>partes.filter(Boolean).join('   ·   ');
const ancho=595.28,alto=841.89,margen=38,util=ancho-2*margen;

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
export async function crearPDF(d,{logo,folioPDF,emision,real=false}){
  const {PDFDocument,StandardFonts,rgb}=await import('../portal/vendor/pdf-lib.mjs');
  const doc=await PDFDocument.create();
  doc.setTitle((d.comprobante?'Comprobante de servicio':'Ficha de seguimiento')+' · '+folioPDF+(real?'':' · Práctica'));doc.setAuthor('Taller San Martín');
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
  const logotipo=await doc.embedPng(marca.canvas.toDataURL());
  const tipo=d.comprobante?'Comprobante de servicio':'Ficha de seguimiento';
  const folio=unir([fecha(d.fecha,true),d.numero?'N.º '+limpiar(d.numero).slice(0,24):'']);
  function pagina(){
    pag=doc.addPage([ancho,alto]);
    const primera=doc.getPageCount()===1;
    if(primera)img(logotipo,margen,24,116,64);
    else texto('Taller San Martín',margen,29,15,negrita);
    texto(primera?tipo:tipo+'  /  Continuación',ancho-margen,primera?33:26,primera?19:12,negrita,tinta,true);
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
  texto('VEHÍCULO',margen+42,inicio,9,negrita,'dceef6');
  titulos.forEach((t,i)=>texto(t,margen+20,inicio+20+25*i,21,negrita,blanco));
  texto(unir([/^[A-Z]{3}$/.test(d.placaFinal)?'P••• '+d.placaFinal:'',km(d.kilometraje)]),margen+20,inicio+30+titulos.length*25,12,negrita,'dceef6');
  y+=altoHero+19;
  function espacio(h){if(y+h>(doc.getPageCount()===1?694:774))pagina()}
  function seccion(titulo,filas){
    if(!filas.length)return;
    let anterior;
    for(const fila of filas){
      const [principal,detalle='',cantidad='']=fila;
      const tit=lineas(principal,s=>medir(s,11.8,negrita),util-(cantidad?132:36));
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

  const estado=etapas[d.estado][1];
  const cuando=formatoFecha(emision);
  texto('Estado · '+estado,margen,y,12,negrita);
  texto(cuando,ancho-margen,y,10,normal,gris,true);y+=25;
  const r=d.comprobante;
  if(r){
    seccion('Servicios y repuestos',r.servicios.flatMap(s=>[
      [etiqueta(s),lineaImporte(s)[0],dinero(lineaImporte(s)[1])],
      ...s.piezas.map(p=>[p.nombre,'Repuesto',dinero(p.monto)])]));
    espacio(r.adicionales?155:129);
    for(const [titulo,v] of resumenImportes(r)){
      const fuerte=titulo==='Total'||titulo==='Saldo pendiente';
      if(fuerte)barra(margen,y,util,22,titulo==='Total'?tinta:'e9f4f8');
      const tono=titulo==='Total'?blanco:tinta;
      texto(titulo,margen+10,y+4,11,fuerte?negrita:normal,tono);
      texto(dinero(v),ancho-margen-10,y+4,11,negrita,tono,true);y+=23;
    }
    y+=14;
  }
  if(d.inspeccion){
    const i=d.inspeccion;
    espacio(85);
    texto('Inspección de ingreso',margen,y,15,negrita);
    texto(formatoFecha(i.fecha),ancho-margen,y+2,10,normal,gris,true);
    y+=25;
    if(i.resultado){texto(i.resultado,margen,y,11);y+=21}
    for(const [n,m] of i.marcas.entries()){
      const nota=lineas(m.detalle,s=>medir(s,10,normal),util-24);
      const h=125+nota.length*14;
      espacio(h+6);barra(margen,y,util,1,claro);y+=8;
      texto((n+1)+'. '+clases[m.t]+' · '+lados[m.v],margen,y,11.5,negrita);
      if(m.anexo)texto('Anexo · '+formatoFecha(m.fecha),ancho-margen,y,10,normal,gris,true);
      y+=18;
      for(const l of nota){texto(l,margen,y,10,normal,gris);y+=14}
      const w=205,a=w*246/590,ctx=lienzo(w,a);
      const auto=await vector(dibujar(m.v,d.tipo,d.color));
      ctx.save();
      if(m.v===2){ctx.translate(w,0);ctx.scale(-1,1)}
      ctx.drawImage(auto,0,0,w,a);ctx.restore();
      const x=w*m.x/100,py=a*m.y/100;
      ctx.fillStyle='white';ctx.strokeStyle='#163b50';ctx.beginPath();ctx.arc(x,py,6,0,2*Math.PI);ctx.fill();ctx.stroke();
      ctx.fillStyle='#163b50';ctx.font='bold 8px Arial';ctx.textAlign='center';ctx.fillText(String(n+1),x,py+3);
      if(real){
        const plano=document.createElement('canvas');plano.width=ctx.canvas.width;plano.height=ctx.canvas.height;
        const fondo=plano.getContext('2d');fondo.fillStyle='#f1f6fa';fondo.fillRect(0,0,plano.width,plano.height);
        fondo.drawImage(ctx.canvas,0,0);
        img(await doc.embedJpg(plano.toDataURL('image/jpeg',.82)),margen,y,w,a);
      }else img(await doc.embedPng(ctx.canvas.toDataURL()),margen,y,w,a);
      if(m.foto){
        const foto=new Image();foto.src=m.foto;await foto.decode();
        const escala=Math.min(1,780/foto.naturalWidth,380/foto.naturalHeight);
        const cc=document.createElement('canvas');
        cc.width=Math.max(1,Math.round(foto.naturalWidth*escala));cc.height=Math.max(1,Math.round(foto.naturalHeight*escala));
        cc.getContext('2d').drawImage(foto,0,0,cc.width,cc.height);
        const ajuste=Math.min(260/cc.width,a/cc.height);
        img(await doc.embedJpg(cc.toDataURL('image/jpeg',.86)),ancho-margen-cc.width*ajuste,y,cc.width*ajuste,cc.height*ajuste);
      }
      y+=a+12;
    }
  }
  seccion('Avances',d.eventos.map(e=>[etapas[e.estado][1]+' · '+formatoFecha(e.fecha),e.texto]));
  const paginas=doc.getPages();
  paginas.forEach((hoja,i)=>{
    pag=hoja;
    if(i===0){
      barra(margen,703,util,1,claro);
      texto((real?'Folio   /   ':'Práctica   /   ')+folioPDF,margen,717,12,negrita);
      texto(real?'Conserva el archivo original para verificarlo con el taller.':'Puedes verificar este archivo desde la ficha durante la sesión de práctica.',margen,738,10,normal,gris);
      texto('Enlace disponible hasta el '+formatoFecha(d.vence),margen,756,10,normal,gris);
    }
    barra(margen,792,util,1,claro);
    texto(real?'TALLER SAN MARTÍN':'TALLER SAN MARTÍN    /    PRÁCTICA',margen,801,8.5,negrita);
    texto(folioPDF,237,801,8.5,normal,gris);
    texto('Página '+(i+1)+' de '+paginas.length,ancho-margen,800,9,normal,gris,true);
  });
  await Promise.all(dibujos);
  return doc.save();
}
