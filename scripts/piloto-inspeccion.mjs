// Generar el piloto en una copia del sitio estable. Solo se agregan archivos a practica/.
import {mkdirSync,readFileSync,writeFileSync,copyFileSync} from 'node:fs';
import {resolve} from 'node:path';
const ruta=process.argv[2];
if(!ruta||resolve(ruta)===process.cwd())throw Error('Indica una copia de la versión estable como destino.');
const destino=resolve(ruta,'practica');
mkdirSync(destino+'/js',{recursive:true});
mkdirSync(destino+'/css',{recursive:true});
const leer=f=>readFileSync(f,'utf8');
const archivos=['archivo','archivo-modelo','comprobante','comprobante-ui','seguimiento','seguimiento-modelo','ordenes','practica','fichas','inspeccion','inspeccion-modelo','inspeccion-vistas'];
for(const f of archivos)copyFileSync('js/'+f+'.js',destino+'/js/'+f+'.js');
copyFileSync('css/inspeccion.css',destino+'/css/inspeccion.css');
writeFileSync(destino+'/js/modo.js','export const practica=true;\n');
let html=leer(resolve(ruta,'index.html'));
const clave='type="importmap">';
const json=html.split(clave)[1].split('</script>')[0];
const {imports}=JSON.parse(json);
// Todas las rutas, tanto las compartidas como las de prueba, usan una sola instancia de cada módulo.
for(const f of [...archivos,'modo'])imports['./js/'+f+'.js']='./practica/js/'+f+'.js?v=2.1.0-b5';
imports['./js/nube.js']=imports['./js/practica.js'];
for(const [ruta,alias] of Object.entries(imports))imports[ruta.replace('./','./practica/')]=alias;
imports['./practica/practica/pdf.mjs?v=2.1.0-b5']='./practica/pdf.mjs?v=2.1.0-b5';
html=html.replace(json,()=>JSON.stringify({imports},null,2))
 .replace('<head>',`<head>
  <base href="../">
  <meta name="robots" content="noindex,nofollow">
  <meta http-equiv="Content-Security-Policy" content="connect-src 'self'; form-action 'none'; object-src 'none'">
  <script>
   const urlPiloto=new URL(location.href);
   urlPiloto.searchParams.set('practica','1');
   history.replaceState(null,'',urlPiloto);
  </script>`)
 .replace('Práctica · Datos ficticios','Práctica 2.1 · Datos ficticios')
 .replaceAll('Versión 2.0.1','Versión 2.1 · Práctica').replace('v2.0.1</small>','Práctica 2.1</small>');
writeFileSync(destino+'/inspeccion.html',html);

for(const f of ['cliente.mjs','seguimiento.css','pdf.mjs'])copyFileSync('practica/'+f,destino+'/'+f);
const mapa={'./portal/vehiculos.mjs':'../portal/vehiculos.mjs?v=2.0.1'};
for(const f of ['comprobante','inspeccion-modelo','inspeccion-vistas','seguimiento-modelo']){
  mapa['../js/'+f+'.js']=mapa['./js/'+f+'.js']='./js/'+f+'.js?v=2.1.0-b5';
}
writeFileSync(destino+'/seguimiento.html',leer('practica/seguimiento.html')
 .replace(/(<script type="importmap">).+(<\/script>)/,'$1'+JSON.stringify({imports:mapa})+'$2'));
