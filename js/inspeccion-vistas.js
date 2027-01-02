import { ilustracion,colores } from '../portal/vehiculos.mjs';
import { lados } from './inspeccion-modelo.js';

function moto(v,color){
  const cuerpo=v===4?`<rect x="188" y="106" width="85" height="34" rx="14" fill="#1c3041"/>
    <rect x="355" y="102" width="53" height="41" rx="11" fill="#1c3041"/>
    <path d="M216 58L238 123L216 188M265 96L246 60M265 150L246 186" fill="none" stroke="#36485a" stroke-width="10"/>
    <path d="M193 123Q257 65 321 100L390 108V138L321 146Q257 181 193 123Z" fill="${color}"/>
    <rect x="297" y="104" width="75" height="38" rx="14" fill="#192d3d"/> `:
   `<rect x="276" y="122" width="38" height="100" rx="16" fill="#112737"/>
    <path d="M229 66L295 81 361 66M260 71L245 39H226M330 71L345 39H364" fill="none" stroke="#1c3546" stroke-width="8"/>
    <path d="M249 91Q295 54 341 91L323 168H267Z" fill="${color}" stroke="#253e50" stroke-width="3"/>
    <path d="M266 89H324L311 116H279Z" fill="${v===1?'#feffe0':'#ea5543'}"/>
    <path d="M276 123L271 180M314 123L319 180" stroke="#afc2cd" stroke-width="7"/>`;
  return `<svg viewBox="0 0 590 246" role="img" aria-label="${lados[v]}"><ellipse cx="295" cy="222" rx="72" ry="8" opacity=".12"/>${cuerpo}</svg>`;
}
function cara(v,tipo,color){
 if(v!==0&&v!==2&&tipo==='moto')return moto(v,colores[color]);

 if(v===0||v===2)return ilustracion(tipo,color).replace('class="vehiculo"','class="vehiculo '+(v===2?'flip':'')+'"')
 const front=v===1, pintura=colores[color];
 const tono=n=>'rgb('+pintura.substring(1).match(/../g).map(hex=>Math.round(parseInt(hex,16)*(1-Math.abs(n))+255*Math.max(n,0))).join(',')+')';
 const cabina=tipo==='pickup'||tipo==='camion';
 const maletero=tipo==='sedan';

 const base='<svg viewBox="0 0 590 246" role="img" aria-label="'+lados[v]+'"><defs><linearGradient id="bl" x2="0" y2="1"><stop stop-color="#70b9ee"/><stop offset=".22" stop-color="#17679e"/><stop offset=".5" stop-color="#458ecb"/><stop offset=".62" stop-color="#145891"/><stop offset="1" stop-color="#073463"/></linearGradient><linearGradient id="gl" x2=".3" y2="1"><stop stop-color="#152e40"/><stop offset=".36" stop-color="#587d98"/><stop offset=".39" stop-color="#355b78"/><stop offset="1" stop-color="#0a2235"/></linearGradient><linearGradient id="st" x2="0" y2="1"><stop stop-color="#f6fbfe"/><stop offset=".48" stop-color="#9bb0be"/><stop offset="1" stop-color="#586875"/></linearGradient></defs>'+
 (v===4?`<rect x="48" y="32" width="497" height="185" rx="44" fill="#123" opacity=".15"/>
 <path fill="url(#bl)" stroke="#145487" stroke-width="3" d="M66 48Q80 27 148 32H521Q543 32 543 51V195Q543 213 521 213H141Q75 213 62 189Q41 120 66 48Z"/>
 <path d="M147 36 209 40 213 19 231 16 220 42 230 204 228 230 211 226 207 203 145 209Q115 121 147 36" fill="url(#gl)"/><path fill="url(#gl)" d="M187 38H383V207H188L228 174V70Z"/>
 <rect x="213" y="53" width="150" height="140" rx="20" fill="url(#bl)" stroke="#589ecb" stroke-width="3"/><path d="M237 70h105M237 174h105M79 72l53-14M79 168l53 15" stroke="#87c6ef" stroke-width="4" opacity=".65"/>
  ${cabina?`<rect x="390"  y="38" width="143" height="168" rx="5" fill="#172f40" stroke="#11283a" stroke-width="6"/>
 ${Array.from({length:12},(_,i)=>'<path d="M399 '+(49+i*13)+'h123" stroke="#334f61" stroke-width="4"/>').join('')}
 <path d="M392 43 426 65v115l-34 23" fill="none" stroke="url(#st)" stroke-width="7"/>`:
 `<path d="M359 38H495Q526 43 527 66V184Q524 205 495 205H359Z" fill="url(#bl)"/>
 <path d="M359 48L${maletero?436:494} 55V191L359 198Z" fill="url(#gl)"/>
 <rect x="356" y="54" width="${maletero?12:98}" height="138" fill="url(#bl)"/>`}
 <path stroke="#f7feff"  stroke-width="7" d="M70 52 58 84M70 191 58 159"/><path stroke="#ee5241" stroke-width="7" d="M537 42v33M537 168v33"/>`:
 `<ellipse cx="295" cy="223" rx="161" ry="12" fill="#173747" opacity=".2"/>
 <g fill="#12212c"><rect x="178" y="146" width="44" height="81" rx="9"/><rect x="368" y="146" width="44" height="81" rx="9"/><rect x="201" y="154" width="187" height="57" rx="14"/></g>
 <path d="M205 87 164 68Q147 64 150 82L154 91 196 101M385 87 426 68Q443 64 440 82L436 91 394 101" fill="url(#bl)" stroke="#1e4054" stroke-width="3"/>
 <path d="M176 164V109L187 93 203 35Q208 19 239 19H351Q382 19 387 35L403 93 414 109V177L402 199H188Z" fill="url(#bl)" stroke="#13466d" stroke-width="2"/>
 <path d="M197 89 212 38Q214 28 234 28H356Q376 28 378 38L393 89Z" fill="url(#gl)" stroke="#102f43" stroke-width="4"/>
 ${front?`<path d="M183 109 235 115 252 144H198L181 135ZM407 109 355 115 338 144H392L409 135Z" fill="url(#st)" stroke="#163249" stroke-width="3"/><path d="M189 116 229 122M401 116 361 122" stroke="#f7ffff" stroke-width="7"/>
 <path d="M221 110H369L341 168H249Z" fill="#0a1b29" stroke="url(#st)" stroke-width="6"/>
 <path d="M235 121h120M240 132h110M245 143h100M250 154h90" stroke="#516676" stroke-width="3"/>
 <path d="M184 160H220L241 188H181ZM406 160H370L349 188H409Z" fill="#0d2537"/><path d="M191 172h24M399 172h-24" stroke="white" stroke-width="6"/>
 <path d="M191 193h208" stroke="url(#st)" stroke-width="9"/>`:
 `<path d="M197 83H393V175H197Z" fill="url(#bl)" stroke="#0b3a60" stroke-width="2"/><path d="M184 84h222M215 43h160M220 42v40M370 42v40" stroke="#162734" stroke-width="9"/>
 ${cabina?'':'<path d="M204 40H386V89H204Z" fill="url(#gl)"/><path d="M192 93H398" stroke="url(#bl)" stroke-width="10"/>'}
 <path d="M189 102v59M401 102v59" stroke="#d83939" stroke-width="19"/><path d="M189 129v11M401 129v11" stroke="#f9dcbc" stroke-width="16"/>
 <path d="M272 101h46" stroke="#0e2938" stroke-width="10"/><path d="M178 176H412V197H178Z" fill="url(#st)"/><text x="295" y="142" font-size="15" text-anchor="middle" font-weight="900" fill="#abd7f0" letter-spacing="6"></text>`}
 <rect x="265" y="173" width="60" height="18" rx="3" fill="#f3f9fb" stroke="#314a5c" stroke-width="2"/><text x="295" y="186" font-size="10" font-weight="800" text-anchor="middle" fill="#29425c"></text>`)+'</svg>';
 return base.replaceAll('#70b9ee',tono(.42)).replaceAll('#17679e',tono(-.08)).replaceAll('#458ecb',tono(.16))
   .replaceAll('#145891',tono(-.22)).replaceAll('#073463',tono(-.52)).replaceAll('#145487',tono(-.38))
   .replaceAll('#13466d',tono(-.45)).replaceAll('#0b3a60',tono(-.35)).replaceAll('#87c6ef',tono(.48));
}
export const paisaje=`<svg class="scene" viewBox="0 0 700 250" preserveAspectRatio="none" aria-hidden="true"><circle cx="563" cy="94" r="49" fill="#ffe4c9" opacity=".9"/><path d="M0 138 93 92 123 93 194 53 208 55 223 45 245 51 259 60 325 88 361 86 384 79 466 100 495 96 575 126 653 79 700 67V212H0Z" fill="#dfeef5"/><path d="M0 76 36 88 104 121 140 131 205 114 240 116 278 104 325 128 377 114 427 119 453 100 465 102 505 79 513 82 537 68 549 71 557 78 576 86 625 116 700 129V214H0Z" fill="#d1e4ed"/><path d="m476 103 61-35 12 3 32 20-37-12-6 13-6-13-16 12 2-7Z" fill="#e8f2f7"/><path d="M0 141 66 135 127 150 248 160 394 149 513 154 566 137 645 125 700 105V210H0Z" fill="#c3dae5"/><path d="M0 175 109 166 202 182 461 163 581 169 700 152V210H0Z" fill="#b6d3e0"/><path d="M0 205H700V250H0Z" fill="#dce9f0"/></svg>`
const damagePaths=[
 'M3 15 14 4l-7 11 14-7-11 12M4 19l3-1',
 'M3 9h3c3 0 2 6 6 6s3-6 6-6h3M12 3v5m-2-2 2 2 2-2M7 18q5 4 10 0',
 'M13 3c-1 4-7 8-7 12a6 6 0 0 0 12 0c0-4-4-7-5-12ZM9 15q0 2 2 2.6',
 'M3 6 12 2l9 4v12l-9 4-9-4ZM3 6l9 4 9-4M12 10l-2 4 4 2-2 3v3',
 'M3 19 5 5q7-2 14 0l2 14H3ZM11 4l1 6-5 4m5-4 3 3-1 6m-2-9 6-2',
 'M3 12h.1m8.9 0h.1m8.9 0h.1'
]
export function iconoDano(n){return '<svg aria-hidden="true" viewBox="0 0 24 24" class="i"><path d="'+damagePaths[n]+'" '+(n===5?'style="stroke-width:3.5"':'')+'/></svg>'}

export function dibujar(v,tipo,color){
  return cara(v,tipo,color).replace(/(id="|url\(#)([a-z0-9-]+)/g,'$1insp-$2');
}
