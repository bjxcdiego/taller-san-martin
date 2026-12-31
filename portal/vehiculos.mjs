// Perfiles de referencia. La geometría y los colores proceden de listas cerradas.
export const tipos = { sedan:'Sedán', hatch:'Hatchback', suv:'SUV', pickup:'Pickup', panel:'Panel', camion:'Camión', moto:'Moto' };
export const colores = { plata:'#b3c2ce', blanco:'#e8eef0', gris:'#69747e', negro:'#28303c', azul:'#2372b3', rojo:'#c13b37', verde:'#387760', naranja:'#e76b1e' };
// Cada contorno recorre el vehículo desde la defensa delantera hasta el faro trasero.
// El plano de apoyo común permite cambiar el perfil sin desplazar el suelo ni el paisaje.
const perfiles={
  sedan:{
    frente:126,atras:460,radio:42,largo:565,base:194,cintura:118,
    carro:'M23 155L29 145L34 133Q55 119 160 113C203 89 246 60 292 59C368 54 398 72 487 105L555 111Q567 114 563 127L560 139L565 156',
    marco:'M168 114Q242 65 286 65Q345 60 384 75L462 106Q337 117 168 114Z',
    cristal:'M188 110Q246 69 285 69L310 69L304 109Z M320 69Q352 69 380 79L404 105L318 109Z M391 83L447 104L414 105Z',
    juntas:'M198 114Q182 132 188 169L199 185H395L407 157L431 131L426 109 M311 113L312 185 M470 106L510 134',
    extras:'<path d="M485 105L558 108L554 113L513 111Z" fill="url(#pintura)"/>',
    espejo:205,manijas:[272,380],faro:132,cola:117
  },
  hatch:{
    frente:125,atras:417,radio:43,largo:528,base:194,cintura:115,
    carro:'M31 154L41 130Q62 119 144 109C202 70 224 48 308 46L423 47L482 56L465 64L508 104L520 111L522 144L528 155',
    marco:'M151 111Q218 54 283 53L401 53Q427 54 443 74L468 97Q423 107 151 111Z',
    cristal:'M170 107Q229 58 281 58H294L288 104Z M306 58H376L387 99L303 104Z M388 58Q420 54 432 73L453 94L399 98Z',
    juntas:'M187 111Q171 143 194 184H353L371 143L389 128L390 104 M297 108L297 185M468 68L507 109L503 144',
    extras:'<path d="M434 63L466 63L509 105L479 98Z" fill="url(#vidrio)"/><path d="M450 56L482 56L465 64H436Z" fill="#0b2330"/>',
    espejo:187,manijas:[255,359],faro:131,cola:106
  },
  suv:{
    frente:123,atras:459,radio:48,largo:563,base:187,cintura:103,todoterreno:true,
    carro:'M21 152L24 124L33 111Q64 102 152 97Q214 42 254 37C306 29 450 36 524 43L540 46L525 55L545 98L554 106L555 143L563 154',
    marco:'M158 99Q220 45 257 43Q354 37 461 44L500 51L526 87L456 95L290 101Z',
    cristal:'M176 95Q227 49 257 48L294 47L290 95Z M308 47L395 47L397 90L307 95Z M409 47L457 49L492 55L510 83L411 89Z',
    juntas:'M186 99L184 163L191 172H389L410 134L425 119L421 92M299 100L302 173 M513 56L536 107L532 136',
    extras:'<path d="M248 38L267 29Q388 23 477 36L491 41M285 29V35M442 33V37" stroke="#122735" stroke-width="6" fill="none"/><path d="M264 28Q372 21 471 34" stroke="#cad8dc" stroke-width="2" fill="none"/><path d="M504 51L524 54L541 93L526 87Z" fill="#0c2230"/>',
    espejo:190,manijas:[259,380],faro:114,cola:100
  },
  pickup:{
    frente:119,atras:471,radio:49,largo:570,base:179,cintura:102,todoterreno:true,
    carro:'M18 153L22 120L28 104Q64 94 144 91L206 42Q219 30 248 29L362 29Q384 30 388 46L400 98H404V91H569L566 147L570 153',
    marco:'M150 95L214 43Q224 35 248 35H357Q377 35 380 48L387 94Z',
    cristal:'M168 90L222 47Q232 40 250 40H278L275 90Z M292 40H355Q369 40 373 51L378 89L294 90Z',
    juntas:'M186 95L179 127L183 165H387L388 94M285 94V166M402 96V166M556 111V144',
    extras:'<path d="M412 90L396 49H409L452 90H440L406 58L423 90" fill="#243845"/><path d="M400 51H408L446 87" fill="none" stroke="#8c9da5" stroke-width="3"/><path d="M404 88H570V96H404Z" fill="#112634"/><path d="M405 88H566" stroke="#acbbc3" stroke-width="2"/><rect x="417" y="107" rx="4" width="22" height="13" fill="none" stroke="#0c1c32" opacity=".55"/><path d="M180 184H391" stroke="#16252e" stroke-width="8"/><path d="M188 183H387" stroke="#a5b6bb" stroke-width="3"/>',
    espejo:188,manijas:[246,351],faro:108,cola:100
  },
  panel:{
    frente:116,atras:458,radio:42,largo:557,base:190,cintura:106,
    carro:'M30 152L35 116L67 97L133 29Q146 15 168 15H506Q537 15 543 34L551 104L552 148L557 154',
    marco:'M73 101L140 34Q146 28 161 28H221V102Z',
    cristal:'M87 95L145 37L156 34L127 96Z M164 34H215V95H137Z',
    juntas:'M102 104L99 127M165 175H230V23H155M242 27Q244 24 249 24H391V174H242Z M398 118H531',
    extras:'<path d="M254 99V42Q254 33 263 33H380V99Z M405 98V33H508Q527 33 527 53L531 98Z" fill="#122739" fill-opacity=".095" stroke="#122739" stroke-opacity=".22" stroke-width="2"/><path d="M255 100H381M406 99H529" stroke="white" opacity=".5" stroke-width="2"/><path d="M359 117H527M173 154H411" stroke="#22343c" stroke-width="6"/>',
    espejo:121,manijas:[194,257],faro:123,cola:82
  }
};

const repetir=(n,forma)=>Array.from({length:n},(_,i)=>`<g transform="rotate(${360*i/n})">${forma}</g>`).join('');
function rueda(x,r,estilo='calle'){
  const moto=estilo==='moto',carga=estilo==='carga',campo=estilo==='campo';
  const llanta=moto?38:campo||carga?29:35;
  const radios=carga?
    '<circle r="30" fill="url(#metal)"/>'+repetir(8,'<ellipse cy="-22" rx="4.6" ry="6" fill="#192631"/>'):
    repetir(moto?6:campo?6:5,moto?
      '<path d="M-3 0L-10 -31H-6L3 0" fill="#93a9b5"/>':
      '<path d="M-6 -4L-14 -28L-8 -30L-1 -12L6 -30L12 -28L5 -5Z" fill="url(#metal)" stroke="#172736" stroke-width=".9"/><path d="M-4 -7L-11 -28M3 -9L8 -28" stroke="#fff" stroke-opacity=".72" stroke-width=".9"/>');
  return `<g transform="translate(${x} ${229-r}) scale(${r/50})">
    <circle r="50" fill="url(#goma)" stroke="#09131c" stroke-width="1.5"/>
    <circle r="46" fill="none" stroke="#86919a" stroke-opacity=".35" stroke-width="1.4" ${campo?'stroke-dasharray="5 2"':''}/>
    <circle r="${llanta+3}" fill="none" stroke="#050f16" stroke-width="3"/>
    <g transform="scale(${llanta/32})">
      <circle r="32" fill="#0b1a26" stroke="url(#metal)" stroke-width="3.6"/>
      <circle r="24" fill="${moto?'#1a3040':'#405461'}" stroke="#748895" stroke-width="1.3"/>
      <circle r="17" fill="#162630" stroke="#718795" stroke-width="2"/>
      ${carga?'':'<path d="M-22 -10Q-26 3 -21 11L-15 9V-9Z" fill="#d65832"/>'}
      ${radios}
      <circle r="${carga?15:9}" fill="#20323f" stroke="url(#metal)" stroke-width="2"/>
      ${repetir(carga?8:5,`<circle cy="-${carga?11:6.4}" r="1.2" fill="#dae4eb"/>`)}
      <circle r="${carga?7:4}" fill="url(#metal)"/>
    </g></g>`;
}
function espejo(x,y){
  return `<g transform="translate(${x} ${y})"><path d="M6 3L22 9L29 7L18 -1L7 -10Z" fill="#112334"/>
    <path d="M-9 -5Q-5 -16 11 -13Q22 -12 20 -5L16 1H-6Z" fill="url(#pintura)" stroke="#142538" stroke-width="1.5"/>
    <path d="M-7 -6L13 -5" stroke="white" stroke-width="2"/><path d="M-5 0Q5 4 18 -1" fill="none" stroke="#0a1b28" stroke-width="4"/></g>`;
}
function auto(t){
  const p=perfiles[t],{frente:a,atras:b,radio:r,largo:l,base:y,cintura:h}=p;
  const cy=229-r,R=r+6,arco=x=>`L${x+R} ${cy}a${R} ${R} 0 0 0 ${-R*2} 0`;
  const inicio=t==='panel'?30:t==='hatch'?31:t==='pickup'?18:t==='sedan'?23:21;
  const perfil=p.carro+`L${l-4} ${y-15}L${b+R+1} ${y-7}${arco(b)}V${y}H${a+R}${arco(a)}L${inicio+7} ${y-8}L${inicio-2} ${y-14}Z`;
  const u=p.todoterreno;
  const estilo=t==='panel'?'carga':u?'campo':'calle';
  const cola=t==='pickup'||t==='panel'?'M-16 1L1 0L-1 39H-15Z':'M-55 0Q-21 -2 0 0L-3 25L-16 21L-25 10Z';
  return `<path d="M44 153L110 121H${b+15}L${l-10} 170L${b+29} ${y}H72Z" fill="#071724"/>
    <defs><clipPath id="chapa"><path d="${perfil}"/></clipPath><clipPath id="lunas"><path d="${p.cristal}"/></clipPath></defs>
    <path d="${perfil}" fill="url(#pintura)" stroke="#0c2331" stroke-width="2" stroke-linejoin="round"/>
    <g clip-path="url(#chapa)">
      <path d="M0 ${h+17}Q122 ${h-9} 305 ${h}L590 ${h-10}V${h-6}L111 ${h+10}Z" fill="#fff" opacity=".58"/>
      <path d="M31 ${h+20}L503 ${h+3}L589 ${h+12}L524 ${h+14}L225 ${h+17}Z" fill="#001928" opacity=".18"/>
      <path d="M152 ${y-12}Q252 ${y-22} 412 ${y-41}L377 ${y-15}L180 ${y-4}Z" fill="#001724" opacity=".16"/>
      <path d="M180 ${y-10}L398 ${y-26}L374 ${y-19}L205 ${y-9}Z" fill="white" opacity=".61"/>
      <path d="M17 ${y-11}L95 ${y-8}H${b+42}L${l+4} ${y-24}V208H12Z" fill="#0d202e" opacity="${u?1:.83}"/>
      <path d="${p.juntas}" stroke="#001a28" stroke-opacity=".62" fill="none" stroke-width="1.6"/>
      <path d="${p.carro}" fill="none" stroke="white" stroke-opacity=".54" stroke-width="5" transform="translate(0 2)"/>
      <path d="${p.marco}" fill="#0b1c2a" stroke="url(#metal)" stroke-width="2.5"/>
      <path d="${p.cristal}" fill="url(#vidrio)"/>
      <g clip-path="url(#lunas)"><path d="M49 105L545 40V0H0Z" fill="white" opacity=".13"/>
      <path d="M175 135L295 0H328L208 135Z M221 135L341 0H353L233 135Z M294 136L421 0H475L348 136Z" opacity=".08" fill="#ecfaff"/>
      <path d="M101 111L351 99L532 74V124H75Z" fill="#001a2d" opacity=".43"/></g>
      ${[a,b].map(x=>`<g transform="translate(${x} ${cy})"><path d="M-63 0Q-61 -66 0 -66Q59 -66 64 0L48 0H-49Z" fill="url(#ala)"/>
        <circle r="${R+1}" stroke="${u?'#162635':'#0b2537'}" stroke-width="${u?12:4}" fill="none"/><path d="M-58 -15Q-50 -63 0 -61Q41 -61 56 -23" stroke="white" opacity=".45" stroke-width="2" fill="none"/></g>`).join('')}
      <g transform="translate(${inicio} ${p.faro})">
        <path d="M0 5L67 -5L45 13L1 17Z" fill="#071d2d" stroke="#435864" stroke-width="2"/>
        <path d="M5 7L58 -1L44 8L4 13Z" fill="#caefff"/>
        <path d="M7 11L44 7L54 1" fill="none" stroke="white" stroke-width="3"/>
        <path d="M45 11L58 2L52 10Z" fill="#ffae31"/>
      </g>
      <path d="M15 ${y-35}L62 ${y-39}L54 ${y-19}L14 ${y-18}Z" fill="#071a25"/>
      <path d="M${inicio+3} ${y-25}l23 -2l7 -7" stroke="#c6ecff" fill="none" stroke-width="3"/>
      <g transform="translate(${l-2} ${p.cola})"><path d="${cola}" fill="#ac0d20" stroke="#471c29" stroke-width="2"/>
      <path d="M-13 7H-2V16" fill="none" stroke="#ff6b51" stroke-width="5"/><path d="M-12 17H-2" stroke="#fff" stroke-width="3"/></g>
      <path d="M${l-31} ${y-25}h28" stroke="#dc392c" stroke-width="4"/>
    </g>
    ${p.extras||''}
    ${p.manijas.map(x=>`<g transform="translate(${x} ${h+10})"><rect width="23" height="5" rx="2.5" fill="#0c2334" opacity=".8"/><path d="M2 1H21" stroke="url(#metal)" stroke-width="2.5"/></g>`).join('')}
    ${espejo(p.espejo,h-7)}${rueda(a,r,estilo)}${rueda(b,r,estilo)}`;
}
function camion(){
  return `<path d="M47 130H175V154H573V186H39Z" fill="#152330"/>
    <rect x="193" y="10" width="372" height="148" rx="5" fill="url(#metal)" stroke="#223949" stroke-width="2"/>
    <rect x="200" y="16" width="356" height="130" fill="url(#caja)"/>
    ${Array.from({length:19},(_,i)=>`<path d="M${210+i*18} 20V142" stroke="#304654" stroke-opacity=".18" stroke-width="3"/><path d="M${212+i*18} 20V142" stroke="#fff" stroke-opacity=".73" stroke-width="2"/>`).join('')}
    <path d="M199 13H557M202 147H555" stroke="#f3fbfc" stroke-width="3"/>
    <path d="M207 152H557" stroke="#db4930" stroke-width="5" stroke-dasharray="26 26"/>
    <path d="M225 165H386V199H225Z" fill="#1a2a34"/>
    <rect x="229" y="164" width="93" height="35" rx="7" fill="url(#metal)"/>
    <path d="M246 164V199M306 164V199" stroke="#263a45" stroke-width="5"/>
    <path d="M330 171H398V180H330ZM330 190H398V199H330Z" fill="#7b93a1"/>
    <path d="M401 188H499L483 155H416Z" fill="#091924"/><path d="M389 196L408 151H492L512 199V209H503L486 165H416L401 202Z" fill="#243746"/>
    <path d="M531 177H563V197H523M553 171H574V185H553" fill="url(#metal)" stroke="#20313a" stroke-width="3"/>
    <path d="M551 168H574V181H551Z" fill="#bf1e21"/><path d="M555 171H570" stroke="#ffab5d" stroke-width="4"/>
    <path d="M19 153L26 102L57 44Q60 36 77 36H179L184 175H162Q154 133 111 135Q66 138 64 188H22Z" fill="url(#pintura)" stroke="#102434" stroke-width="2"/>
    <path d="M68 35Q116 6 176 15L179 35Z" fill="url(#pintura)" stroke="#182f42" stroke-width="2"/>
    <path d="M28 100L59 46H159V107H77L71 100Z" fill="#0a2032"/>
    <path d="M36 95L62 51H77L52 95Z M61 95L85 51H153V101H81L74 95Z" fill="url(#vidrio)"/>
    <path d="M55 93L85 51H150L123 68Z" fill="#daf7ff" opacity=".2"/>
    <path d="M45 144L48 110L78 43H164L168 158Q135 111 61 138M28 108H45V127H21" fill="none" stroke="#0b2736" stroke-opacity=".7" stroke-width="2"/>
    <path d="M131 115H152M26 114H43M25 123H41" stroke="#1b3140" stroke-width="5"/>
    <path d="M51 53H24V88H42" stroke="#0d2030" fill="none" stroke-width="4"/>
    <rect x="14" y="59" width="18" height="36" rx="5" fill="#1b2c36" stroke="#708594" stroke-width="2"/>
    <path d="M18 141L54 136L48 158H14Z" fill="#eefbff" stroke="#152938" stroke-width="3"/>
    <path d="M14 164H62L58 188H21Z" fill="url(#metal)"/><path d="M20 173H42" stroke="#172735" stroke-width="6"/>
    <path d="M51 141H39V154H48Z" fill="#ff9427"/>
    ${rueda(112,42,'carga')}${rueda(451,42,'carga')}`;
}
function moto(){
  return `<g stroke-linejoin="round" stroke-linecap="round">
    ${rueda(147,63,'moto')}${rueda(442,63,'moto')}
    <path d="M441 165L299 179L222 75L312 72L413 102L298 181" stroke="#0d1c29" stroke-width="19" fill="none"/>
    <path d="M437 166L307 178L257 109L370 109L316 166Z" fill="#283947" stroke="#697983" stroke-width="4"/>
    <path d="M340 150L381 89" stroke="#182630" stroke-width="16"/><path d="M340 150L381 89" stroke="#eda737" stroke-width="13" stroke-dasharray="3 5"/>
    <path d="M146 166L211 41L250 41M231 46L214 12L188 10 M185 56L221 57L247 75M183 98L204 63L212 44" stroke="#0d1d29" stroke-width="8" fill="none"/>
    <path d="M175 111L214 43" stroke="#da9d42" stroke-width="10"/><path d="M174 109L210 46" stroke="#fee09e" stroke-width="3"/>
    <path d="M146 166L180 102" stroke="url(#metal)" stroke-width="14"/>
    <path d="M147 166L169 129" stroke="#182535" stroke-width="9"/>
    <path d="M75 154Q91 93 148 93Q194 92 220 138L181 120Q129 89 75 154Z" fill="url(#pintura)" stroke="#142b38" stroke-width="3"/>
    <path d="M189 13L170 5Q158 4 164 19L186 23Z" fill="#14232d" stroke="#708797" stroke-width="2"/>
    <path d="M155 59L175 37L204 47L190 92L165 91Z" fill="#162631"/>
    <path d="M158 58L187 71L176 91L163 82Z" fill="#e6faff" stroke="#47667a" stroke-width="2"/>
    <path d="M158 58L178 33L203 45L191 66Z" fill="url(#pintura)"/>
    <path d="M232 75L222 61L245 42Q285 24 322 55L345 79L401 74L431 57L504 47L441 91L358 114L300 98L264 129L232 113Z" fill="url(#pintura)" stroke="#0b1e2a" stroke-width="3"/>
    <path d="M231 59Q277 28 311 56L276 53Z M314 87L404 84L386 92L345 97Z" fill="#fff" opacity=".54"/>
    <path d="M222 69L269 66L319 82L285 88L258 117L224 108Z" fill="url(#pintura)" stroke="#101e2a" stroke-width="2"/>
    <path d="M248 79L285 82L264 98Z" fill="#0a2231"/>
    <path d="M318 60L344 65L399 65L423 48L500 44L499 51L438 62L401 81H345Z" fill="#10212f" stroke="#415261" stroke-width="2"/>
    <path d="M484 58L502 53" stroke="#ff4436" stroke-width="7"/>
    <path d="M218 67L243 104L232 154" fill="none" stroke="#162635" stroke-width="9"/><path d="M234 106L276 114L308 98L353 119L318 189L261 188L241 162Z" fill="#1b2d3c" stroke="#111d27" stroke-width="5"/>
    <path d="M251 119L276 123M254 128L276 132M257 137L277 141M315 111L332 119M312 120L328 128" stroke="#92a5aa" stroke-width="4"/>
    <circle cx="295" cy="157" r="26" fill="url(#goma)" stroke="#9dadb5" stroke-width="3"/>
    <circle cx="295" cy="157" r="17" fill="#425461" stroke="#091d2c" stroke-width="3"/>
    <path d="M236 118Q183 208 277 200L353 194" stroke="#243743" stroke-width="15" fill="none"/>
    <path d="M236 118Q183 208 277 200L353 194" stroke="url(#metal)" stroke-width="8" fill="none"/>
    <path d="M331 189L367 166L478 135L496 158L366 199L332 198Z" fill="url(#metal)" stroke="#0b1d29" stroke-width="3"/>
    <path d="M359 184L469 149L478 156L381 188Z" fill="#182e3f"/>
    <path d="M342 164L376 129L394 129" fill="none" stroke="#aebcc7" stroke-width="4"/>
    </g>`;
}
function degradado(id,paradas,x=0,y=1){
  return `<linearGradient id="${id}" x2="${x}" y2="${y}">${paradas.map(([n,c])=>`<stop offset="${n}" stop-color="${c}"/>`).join('')}</linearGradient>`;
}
export function ilustracion(tipo,color){
  const t=Object.hasOwn(tipos,tipo)?tipo:'sedan',c=Object.hasOwn(colores,color)?color:'plata';
  const base=colores[c].slice(1).match(/../g).map(v=>parseInt(v,16));
  const tono=n=>'rgb('+base.map(v=>Math.round(v*(1-Math.abs(n))+(n>0?255*n:0))).join(',')+')';
  const metal=[[0,'#636f79'],[.22,'#fff'],[.44,'#adbbc0'],[.53,'#485964'],[.82,'#e8f2fa'],[1,'#8f9fa9']];
  const brillo=[[0,.35],[.05,.13],[.29,-.05],[.46,.31],[.5,.03],[.57,-.09],[.75,-.32],[.91,-.02],[.95,.16],[1,-.19]];
  const svg=`<svg class="vehiculo" viewBox="0 0 590 246" role="img" aria-label="Ilustración de referencia · ${tipos[t]} · ${c}">
    <defs>
      ${degradado('pintura',brillo.map(([n,v])=>[n,tono(v)]),.012)}
      ${degradado('metal',metal,.22)}
      ${degradado('caja',[[0,'#f5fafb'],[.5,'#d3e1e9'],[1,'#a0b5c1']])}
      ${degradado('vidrio',[[0,'#48677d'],[.38,'#6c8da4'],[.42,'#34516b'],[.8,'#102d46'],[1,'#091e32']],.11)}
      ${degradado('goma',[[0,'#35434e'],[.35,'#1b2530'],[.74,'#0c1620'],[1,'#020b14']],.32)}
      <linearGradient id="ala" x2=".1" y2="1"><stop stop-color="#fff" stop-opacity=".43"/><stop offset=".65" stop-color="#fff" stop-opacity="0"/></linearGradient>
      <radialGradient id="suelo"><stop stop-color="#00111b" stop-opacity=".9"/><stop offset="1" stop-color="#00111b" stop-opacity="0"/></radialGradient>
    </defs>
    <ellipse cx="296" cy="226" rx="${t==='moto'?227:291}" ry="17" fill="url(#suelo)"/>
    ${t==='moto'?moto():t==='camion'?camion():auto(t)}
  </svg>`;
  // Los selectores y la ficha pueden mostrar colores distintos en el mismo documento.
  return svg.replace(/(id="|url\(#)([a-z]+)/g,'$1v-'+t+'-'+c+'-$2');
}
