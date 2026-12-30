// Perfiles de referencia. La geometría y los colores proceden de listas cerradas.
export const tipos = { sedan:'Sedán', hatch:'Hatchback', suv:'SUV', pickup:'Pickup', panel:'Panel', camion:'Camión', moto:'Moto' };
export const colores = { plata:'#b3c2ce', blanco:'#e8eef0', gris:'#69747e', negro:'#28303c', azul:'#2372b3', rojo:'#c13b37', verde:'#387760', naranja:'#e76b1e' };

const perfiles = {
  sedan:{
    techo:'M28 137L31 125Q53 111 149 103Q225 38 325 52Q372 52 473 98L547 107L550 135',
    marco:'M157 105Q227 49 319 56Q369 55 454 98Z',
    cristales:'M176 101Q237 57 301 60L296 98Z M316 60Q350 60 390 78L401 96L319 98Z M399 80L438 96H409Z',
    lado:'M200 104Q173 142 198 172H396L400 151L432 101M308 102Q302 138 313 172',
    alto:104
  },
  hatch:{
    techo:'M32 136L34 121Q65 109 144 100Q217 36 274 40L415 42L476 52L466 59L510 109L515 136',
    marco:'M152 101Q225 43 273 45L407 49L452 96Z',
    cristales:'M169 97Q230 48 275 50H294L289 95Z M308 51L397 54L411 93L311 95Z M405 55L444 92L419 93Z',
    lado:'M186 103Q165 127 194 173H373L410 100M298 101L308 173',
    alto:101,corto:true
  },
  suv:{
    techo:'M24 131L30 110L144 94Q218 31 252 30L430 30L522 40L513 47L549 94L553 130',
    marco:'M150 96Q220 36 254 36H444L502 88Z',
    cristales:'M169 91Q229 40 258 41H290L287 89Z M305 41H402L404 86L309 89Z M414 41H441L492 83L419 86Z',
    lado:'M186 96L184 147L197 171H384L423 91M298 94L303 171',
    alto:94,extra:'<path d="M248 29L261 21H434L459 30M270 21V29M421 21V29" stroke="#172d3b" stroke-width="5" fill="none"/>'
  },
  pickup:{
    techo:'M20 128L26 105L151 96L221 33L252 27H365L385 35L398 98H405L408 90H570L567 133',
    marco:'M158 96L225 36L251 32H359L377 40L384 94Z',
    cristales:'M178 91L231 41L250 37H282L279 91Z M297 37H359L369 44L373 90H300Z',
    lado:'M190 96L188 160H389L390 111L380 96M289 96V160M403 98V157',
    alto:96,extra:'<path d="M406 91H571" stroke="#142a35" stroke-width="7"/><path d="M420 88L392 52H404L440 88Z" fill="#142a35"/>'
  },
  panel:{
    techo:'M32 133L34 112L73 92L146 15L166 9H511L542 20L554 133',
    marco:'M81 96L149 21H212V96Z',
    cristales:'M96 91L154 26H205V91Z',
    lado:'M111 96L103 120Q164 111 176 167H219V21M232 22H389V165H232ZM394 110H522',
    alto:96,extra:'<rect x="242" y="27" width="137" height="64" rx="8" fill="#203c50" opacity=".14"/><rect x="401" y="27" width="123" height="64" rx="8" fill="#203c50" opacity=".14"/>'
  }
};
function rueda(x,y,r=43){
  let radios='';
  for(let i=0;i<10;i++) radios+='<path transform="rotate('+i*36+')" d="M-4 -4L-9 -26L-2 -29L3 -9L6 -3" fill="#dae2e6" stroke="#687a86"/>';
  return `<g transform="translate(${x} ${y}) scale(${r/43})">
    <circle r="43" fill="url(#borde)"/><circle r="37" fill="none" stroke="#3e4f59"/>
    <circle r="30" fill="#142533" stroke="#d7e0e6" stroke-width="3"/><circle r="23" fill="#475864"/><circle r="18" fill="#283644"/>
    ${radios}<circle r="9" fill="#405160"/><circle r="5.7" fill="#d2dbe1"/></g>`;
}
function auto(t) {
  const p=perfiles[t], x=p.corto?418:465, y=p.alto, h=t==='pickup'?11:0;
  const l=t==='pickup'?569:p.corto?515:552;
  const puertas=t==='panel'?[196,250]:t==='pickup'?[254,352]:[269,373];
  return `<path d="M40 161L84 111H${l-23}L${l-15} 172L471 187H94Z" fill="#0c1a24"/>
  <path fill="url(#carroceria)" stroke="#11273a" stroke-width="1.7" d="${p.techo}
  L${l+5} 153L${l-2} 172L${x+49} 177 Q${x+47} 127 ${x} 127Q${x-45} 127 ${x-49} 181H174Q171 127 125 127Q79 127 76 179L30 176L19 161Z"/>
  <path fill="#0b1d2c" stroke="#bbc8cd" stroke-width="2.8" d="${p.marco}"/>
  <path fill="url(#vidrio)" d="${p.cristales}"/>
  ${p.extra||''}
  <path d="${p.lado}" stroke="#142d3f" stroke-opacity=".55" fill="none" stroke-width="1.3"/>
  <path d="M60 132L${l-32} ${y+10}L221 132Z" fill="white" opacity=".55"/>
  <path d="M193 151L${x-61} 138L${x-70} 164H198Z" fill="#0e2b42" opacity=".12"/>
  <path d="M184 174L${x-57} 172L${x-62} 166L200 170Z" fill="white" opacity=".59"/>
  <g transform="translate(${t==='panel'?-70:0} ${y-100})"><path d="M180 97L188 87H203L214 94L208 101H183Z" fill="url(#carroceria)" stroke="#1b3647" stroke-width="2"/><path d="M181 98H212L207 103H189Z" fill="#102533"/></g>
  <path d="M${puertas[0]} ${y+11}h19M${puertas[1]} ${y+10}h19" stroke="#132e42" stroke-opacity=".74" stroke-width="4" stroke-linecap="round"/>
  <path d="M28 127L89 120L68 136L24 138Z" fill="#ecfaff" stroke="#445e72" stroke-width="2"/>
  <path d="M55 135L82 124L66 135Z" fill="#ff920d"/><path d="M25 146L65 143L52 168L23 167Z" fill="#142938"/><path d="M25 155L56 150L52 156L25 158Z" fill="white"/>
  <g transform="translate(${l} ${y})"><path d="M${t==='sedan'?-54:-22} 9L0 6V33L-15 30Z" fill="#bc2c31"/><path d="M-17 13H0V17H-14Z" fill="#ffaaa0"/></g>
  <path d="M${l-28} 159H${l+4}L${l} 171H${l-30}Z M172 177h${x-218}v7H172" fill="#172b38"/>
  ${rueda(125,178+h,45+h*.28)}${rueda(x,178+h,45+h*.28)}`;
}
function camion(){
  return `<rect x="200" y="6" width="362" height="143" rx="5" fill="#dee7ec" stroke="#7b8e98" stroke-width="3"/>
  ${Array.from({length:19},(_,i)=>'<path d="M'+(213+i*18)+' 15V139" stroke="#b9c8d0" stroke-width="4"/>').join('')}
  <path d="M20 150H572V183H25Z" fill="#182b37"/><path d="M25 152V99L61 34H184V176H162Q121 76 63 174H30Z" fill="url(#carroceria)" stroke="#152e40" stroke-width="2"/>
  <path d="M40 97L71 43H159V97Z" fill="url(#vidrio)"/><path d="M66 100H165V147H159L145 126H66Z" fill="none" stroke="#284053"/>
  <path d="M25 124H53V141H25Z" fill="#eef7ff"/><path d="M28 113H17V75M132 108H151M212 164H395" stroke="#142532" stroke-width="5"/>
  <rect x="224" y="160" width="111" height="31" rx="6" fill="#92a7b1"/>
  <path d="M559 154H574V167H559Z" fill="#e43239"/>${rueda(112,184,41)}${rueda(456,184,41)}`;
}
function moto(){
  return `<g transform="translate(0 -5)">${rueda(156,177,57)}${rueda(442,177,57)}
  <g stroke-linecap="round" stroke-linejoin="round">
  <path d="M442 177L304 159L223 68L401 111L300 188Z" fill="#253a4a" stroke="#101f2b" stroke-width="15"/>
  <path d="M158 178L221 45L254 49M206 75L188 27L171 23" fill="none" stroke="#c0cbd1" stroke-width="8"/>
  <path d="M216 71L185 67L169 94L195 99Z" fill="#edf8ff" stroke="#182938" stroke-width="5"/>
  <path d="M231 81Q293 36 348 89L468 72L419 111L328 128L285 112L242 118Z M109 141Q165 88 214 143Q166 116 109 149Z" fill="url(#carroceria)" stroke="#112734" stroke-width="3"/>
  <path d="M326 80L378 83L405 68H466L463 78L381 98L350 95Z" fill="#162c38"/>
  <path d="M247 136L293 134L317 164L283 195H247Z" fill="#475c68" stroke="#132331" stroke-width="4"/><circle cx="282" cy="167" r="17" fill="#142331"/>
  <path d="M234 124Q195 197 288 198L450 156" fill="none" stroke="#8698a4" stroke-width="9"/><path d="M356 179L467 149" stroke="#d0dbe3" stroke-width="18"/>
  <path d="M452 83L468 78" stroke="#f04e30" stroke-width="7"/></g></g>`;
}
export function ilustracion(tipo,color){
  const t=Object.hasOwn(tipos,tipo)?tipo:'sedan', c=Object.hasOwn(colores,color)?color:'plata';
  const hex=colores[c];
  const tono=n=>'rgb('+hex.slice(1).match(/../g).map(v=>Math.round(parseInt(v,16)*(1-Math.abs(n))+(n>0?255*n:0))).join(',')+')';
  return `<svg class="vehiculo" viewBox="0 0 590 246" role="img" aria-label="Ilustración de referencia · ${tipos[t]} · ${c}">
  <defs>
    <linearGradient id="carroceria" x2="0.02" y2="1">
    ${[[0,.5],[.23,-.07],[.48,.32],[.56,.12],[.62,-.26],[.84,0],[1,-.34]].map(([pos,n])=>'<stop offset="'+pos+'" stop-color="'+tono(n)+'"/>').join('')}
    </linearGradient>
    <linearGradient id="vidrio" x2=".65" y2="1"><stop stop-color="#19364b"/><stop offset=".42" stop-color="#678a9e"/><stop offset=".45" stop-color="#466280"/><stop offset="1" stop-color="#0a1c2b"/></linearGradient>
    <linearGradient id="borde" x2="0" y2="1"><stop stop-color="#34434f"/><stop offset=".5" stop-color="#08121a"/><stop offset="1" stop-color="#18202a"/></linearGradient>
    <radialGradient id="sombra"><stop stop-color="#001323"/><stop offset="1" stop-color="#001323" stop-opacity="0"/></radialGradient>
  </defs>
  <ellipse cx="296" cy="224" rx="294" ry="20" fill="url(#sombra)"/>
  ${t==='moto'?moto():t==='camion'?camion():auto(t)}</svg>`;
}
