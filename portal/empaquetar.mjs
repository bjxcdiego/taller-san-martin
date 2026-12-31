// Crea un único HTML de ensayo sin conexiones ni dependencias externas.
import {readFileSync,writeFileSync} from 'node:fs';
const leer=(ruta,formato='utf8')=>readFileSync(new URL(ruta,import.meta.url),formato);
const logo='data:image/svg+xml;base64,'+leer('../assets/logo.svg','base64');
const fuente='data:font/woff2;base64,'+leer('../assets/dm-sans.woff2','base64');
const css=leer('portal.css').replace('../assets/dm-sans.woff2',fuente);
const js=['vehiculos','iconos','contacto','ejemplos','ficha','demo'].map(n=>
  leer(n+'.mjs').replace(/^import .*;$/gm,'').replace(/^export /gm,'')).join('\n');
const pagina=leer('demo.html').replace('../assets/logo.svg',logo)
  .replace('<link rel="stylesheet" href="portal.css">',()=>'<style>'+css+'</style>')
  .replace('<script type="module" src="demo.mjs"></script>',()=>'<script type="module">'+js+'</script>')
  .replace('</head>',()=>'<!-- '+leer('../assets/DM-Sans-LICENSE.txt').replaceAll('--','—')+' -->\n</head>');
writeFileSync(process.argv[2]||'Ficha-Taller-B1.html',pagina);
