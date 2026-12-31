import { qrcode } from './vendor/qrcode.mjs';

// Nunca enviar el fragmento privado a un generador externo.
export const pruebaQR='Taller San Martin | QR de practica | Sin enlace a datos reales';
export function matrizQR(valor){
  if(valor!==pruebaQR&&!/^https:\/\/bjxcdiego\.github\.io\/taller-san-martin\/portal\/#[A-Za-z0-9_-]{43}$/.test(valor))
    throw Error('Enlace de ficha inválido');
  const codigo=qrcode(0,'M');
  codigo.addData(valor,'Byte');
  codigo.make();
  const n=codigo.getModuleCount();
  // Margen blanco de cuatro módulos incluso al exportar a PNG.
  const zonas=[];
  for(let y=0;y<n;y++){
    for(let x=0;x<n;){
      if(!codigo.isDark(y,x)){x++;continue}
      const inicio=x++;
      while(x<n&&codigo.isDark(y,x))x++;
      zonas.push([inicio+4,y+4,x-inicio]);
    }
  }
  return {lado:n+8,zonas};
}
export function lienzoQR(valor){
  const {lado,zonas}=matrizQR(valor);
  const canvas=document.createElement('canvas'),factor=16;
  canvas.width=canvas.height=lado*factor;
  canvas.setAttribute('aria-label','Código QR de la ficha de servicio');
  canvas.setAttribute('role','img');
  const c=canvas.getContext('2d');
  c.fillStyle='#fff';c.fillRect(0,0,canvas.width,canvas.height);
  c.fillStyle='#05283b';
  for(const [x,y,w] of zonas)c.fillRect(x*factor,y*factor,w*factor,factor);
  return canvas;
}
export function guardarArchivo(blob,nombre){
  const a=document.createElement('a');
  const url=URL.createObjectURL(blob);
  a.href=url;a.download=nombre;
  document.body.append(a);a.click();a.remove();
  setTimeout(()=>URL.revokeObjectURL(url),60000);
}
