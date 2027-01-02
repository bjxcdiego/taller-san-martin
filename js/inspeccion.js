// Las fotos se guardan separadas de caja y órdenes.
import {practica} from './modo.js';
import {S} from './state.js';
import {esc,uid,toast} from './utils.js';
import {propias} from './orden-modelo.js';
import {ventana} from './dialogo.js';
import {sugerirTipo} from './ficha-modelo.js';
import {tipos,colores} from '../portal/vehiculos.mjs';
import {vistas,lados,clases,resultados,abierto,permiteInicio,fechaLimite,puntoValido,confirmar,anexar,visibles} from './inspeccion-modelo.js';
import {dibujar,paisaje,iconoDano} from './inspeccion-vistas.js';

const archivo=new Map(),fotos=new Map();
const fecha=ms=>new Date(ms).toLocaleString('es-GT',{timeZone:'America/Guatemala',dateStyle:'medium',timeStyle:'short'});
const boton=(id,texto,clase='btn-ghost')=>`<button type="button" class="${clase}" data-in="${id}">${texto}</button>`;
const tieneAcceso=o=>S.usuario?.activo&&S.user?.uid===S.usuario.uid&&propias(S.usuario,o);
const titulo=n=>n===1?'1 observación':n+' observaciones';
const pintar=['#b85a1a','#c13a4c','#956023','#1a6b9f','#7a5da1','#627e8b'];
if(typeof document!=='undefined'&&document.head?.append){
  const estilos=document.createElement('link');
  estilos.rel='stylesheet';
  estilos.href=new URL('../css/inspeccion.css?v=2.1.0-b6',import.meta.url).href;
  document.head.append(estilos);
}

export function opcionIngreso(){
  return '<label class="in-opcion"><input type="checkbox" data-revisar-ingreso>Inspeccionar al crear la orden</label>';
}
export function confirmada(o){
  if(!tieneAcceso(o))return;
  const f=archivo.get(o.id);
  return f?.ingreso?f:undefined;
}
export const fotoDePractica=id=>foto(id)?.url;
export function apariencia(id){
  const dato=archivo.get(id)?.ingreso;
  if(dato)return {tipo:dato.tipo,color:dato.color};
}
export function resumen(o){
  if(!tieneAcceso(o))return '';
  const f=archivo.get(o.id);
  if(!f)return '';
  return '<div class="in-resumen">'+(f.ingreso?'Inspección · '+(visibles(f).length?titulo(visibles(f).length):esc(f.ingreso.resultado)):'Inspección en borrador')+'</div>';
}
export function acceso(o){
  if(!tieneAcceso(o))return '';
  const f=archivo.get(o.id);
  if(!f&&!permiteInicio(o))return '';
  return '<button type="button" class="btn-ghost in-acceso" data-inspeccion>'+
    (!f?'Inspección de ingreso':f.ingreso?'Ver inspección':permiteInicio(o)?'Continuar inspección':'Ver borrador de inspección')+' <span aria-hidden="true">→</span></button>';
}
function foto(id){
  const f=fotos.get(id);
  if(f&&Date.now()>=f.hasta){URL.revokeObjectURL(f.url);fotos.delete(id);return}
  return f;
}
async function comprimir(file){
  if(!/^image\/(jpe?g|png|webp|heic|heif|avif)$/i.test(file.type))throw Error('Imagen incompatible');
  const img=await createImageBitmap(file);
  try{
    const canvas=document.createElement('canvas');
    const ratio=Math.min(1,1600/Math.max(img.width,img.height));
    canvas.width=Math.max(1,Math.round(img.width*ratio));
    canvas.height=Math.max(1,Math.round(img.height*ratio));
    const ctx=canvas.getContext('2d',{alpha:false});
    ctx.fillStyle='white';ctx.fillRect(0,0,canvas.width,canvas.height);
    ctx.drawImage(img,0,0,canvas.width,canvas.height);
    let blob;
    for(let paso=0;paso<6;paso++){
      blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/webp',.82-paso*.05));
      if(blob?.size<=262144)break;
      canvas.width=Math.round(canvas.width*.82);canvas.height=Math.round(canvas.height*.82);
      ctx.drawImage(img,0,0,canvas.width,canvas.height);
    }
    if(blob?.size>262144)throw Error('Foto demasiado grande');
    if(!blob)throw Error('No se pudo procesar la imagen');
    return blob;
  }finally{img.close()}
}
function soltar(id){
  const f=fotos.get(id);
  if(f){URL.revokeObjectURL(f.url);fotos.delete(id)}
}

export function limpiarFotos(f,ahora=Date.now()){
  if(f)for(const m of visibles(f)){
    if(fotos.get(m.foto)?.hasta<=ahora)soltar(m.foto);
  }
}
const remotas=new Map();
export function limpiarSesion(){
  for(const id of fotos.keys())soltar(id);
  archivo.clear();remotas.clear();clearTimeout(alarma);
}
export function restaurar(id,inspeccion,datos){
  archivo.set(id,inspeccion);
  for(const [k,r] of Object.entries(datos))remotas.set(k,r);
}
export function restaurarFoto(id,bytes,hasta){
  if(fotos.has(id)||hasta<=Date.now())return;
  const blob=new Blob([bytes],{type:'image/webp'});
  fotos.set(id,{url:URL.createObjectURL(blob),hasta,blob});programarLimpieza();
}
export function datosFoto(id){
  const dato=foto(id);
  if(dato)return dato;
  const r=remotas.get(id);if(r?.hasta>Date.now())return r;
}
function programarLimpieza(){
  let proxima=Infinity;
  for(const [id,f] of fotos){
    if(f.hasta<=Date.now())soltar(id);
    else proxima=Math.min(proxima,f.hasta);
  }
  clearTimeout(alarma);
  if(Number.isFinite(proxima))alarma=setTimeout(programarLimpieza,Math.min(2000000000,proxima-Date.now()));
}
let alarma;
if(typeof document!=='undefined')document.addEventListener?.('visibilitychange',programarLimpieza);
export async function abrir(orden,volver,lectura=false){
  const usuario=S.user;
  if(!practica&&tieneAcceso(orden)){
    try{await (await import('../firestore/taller.mjs')).fotosDe(orden.id)}
    catch{toast('No se pudieron cargar todas las fotos.')}
    if(S.user!==usuario)return;
  }
  if(!tieneAcceso(orden))return;
  const id=orden.id;
  let f=archivo.get(id);
  if(!f&&!permiteInicio(orden))return volver();
  f??={tipo:sugerirTipo(orden.vehiculo)||'sedan',color:id==='recepcion'?'azul':'plata',marcas:[],resultado:''};
  const actual=()=>S.ordenes.find(o=>o.id===id)||orden;
  const editable=()=>!lectura&&tieneAcceso(actual())&&(f.ingreso?abierto(actual()):permiteInicio(actual()));
  const guardar=()=>{
    archivo.set(id,f);
    if(f.ingreso)document.dispatchEvent(new CustomEvent('inspeccion-confirmada',{detail:id}));
  };
  async function enviar(candidato,b){
    if(practica)return true;
    const d=b.closest('dialog');
    if(d.getAttribute('aria-busy')==='true')return false;
    d.setAttribute('aria-busy','true');
    const botones=[...d.querySelectorAll('button:enabled')];botones.forEach(x=>x.disabled=true);
    try{
      const {guardarInspeccion}=await import('./seguimiento.js');
      await guardarInspeccion(id,candidato);
      return S.user===usuario&&b.isConnected;
    }catch(e){
      const a=d.querySelector('[role=alert]');
      if(a){a.hidden=false;a.textContent=e.code?'No se confirmó el guardado. Revisa la conexión y vuelve a abrir la orden.':e.message}
      return false;
    }finally{d.removeAttribute('aria-busy');botones.forEach(x=>x.disabled=false)}
  }
  const perfil=()=>f.ingreso||f;
  let v=0;
  const fig=(m,i,activa=true)=>{
    const tag=activa?'button':'span';
    return `<${tag} ${activa?'type="button" data-in="marca-'+i+'"':''} class="in-pin"
      aria-label="Observación ${i+1} · ${clases[m.t]}" style="left:${m.x}%;top:${m.y}%">${i+1}</${tag}>`;
  };
  function mostrar(nombre,cuerpo){
    const d=ventana(nombre,'<div class="in-box">'+cuerpo+'</div>');
    const bloque=d.querySelector('.in-box');
    const al=(accion,fn)=>{const b=bloque.querySelector('[data-in="'+accion+'"]');if(b)b.onclick=fn};
    al('volver',volver);
    return {bloque,al};
  }
  function escenario(marcas,mini=false){
    return `<div class="in-escena ${mini?'in-mini':''}">${paisaje}
      <div class="in-auto">${dibujar(v,perfil().tipo,perfil().color)}${marcas}</div>
      ${mini?'':`<div class="in-vistas">${vistas.map((nombre,i)=>boton('vista-'+i,nombre,i===v?'activa':'')).join('')}</div>`}
    </div>`;
  }
  function activarAuto(bloque,click,deslizar){
    const auto=bloque.querySelector('.in-auto');
    let inicio;
    auto.onpointerdown=e=>{
      if(!e.isPrimary||e.target.closest('button'))return;
      inicio=[e.clientX,e.clientY];
      auto.setPointerCapture(e.pointerId);
    };
    auto.onpointercancel=()=>inicio=null;
    auto.onpointerup=e=>{
      if(!inicio||!e.isPrimary)return;
      const dx=e.clientX-inicio[0],dy=e.clientY-inicio[1];inicio=null;
      if(deslizar&&Math.abs(dx)>32&&Math.abs(dx)>Math.abs(dy))return deslizar(dx<0?1:-1);
      if(!click||Math.abs(dx)>10||Math.abs(dy)>10)return;
      const r=auto.getBoundingClientRect(),x=Math.round((e.clientX-r.left)*100/r.width),y=Math.round((e.clientY-r.top)*100/r.height);
      if(puntoValido(v,x,y,perfil().tipo))click(x,y);
    };
  }
  function lista(){
    const dato=perfil(),marcas=visibles(f),cambia=editable();
    const nombre=(f.ingreso||orden).vehiculo||'Vehículo';
    const imagen=marcas.map((m,i)=>m.v===v?fig(m,i):'').join('');
    const entrada=f.ingreso;
    const configurar=!entrada&&cambia;
    const {bloque,al}=mostrar('Inspección · '+orden.codigo.replace('-','‑'),`
      <div class="in-identidad"><b>${esc(nombre)}</b> <span>${esc((entrada||orden).placa)}</span></div>
      ${configurar?`<div class="in-cuerpo"><select aria-label="Carrocería" ${marcas.length?'disabled':''}>${Object.entries(tipos).map(([k,n])=>'<option value="'+k+'" '+(k===dato.tipo?'selected':'')+'>'+n+'</option>').join('')}</select>
      <div class="in-colores">${Object.entries(colores).map(([k,c])=>`<button type="button" data-color="${k}" aria-label="${k}" title="${k}" aria-pressed="${dato.color===k}" style="--color:${c}"></button>`).join('')}</div></div>`:
      `<small>${tipos[dato.tipo]} · ${dato.color} · ${entrada?'Ingreso confirmado<br>'+esc(entrada.autor)+' · '+fecha(entrada.fecha):'Borrador sin confirmar'}</small>`}
      ${escenario(imagen)}
      <small class="in-hint">${cambia?'Toca el vehículo para '+(entrada?'añadir un anexo':'marcar un daño'):'Desliza para cambiar de vista'}</small>
      <div class="in-fila"><b>${marcas.length?titulo(marcas.length):'Estado de ingreso'}</b>
      ${cambia?boton('otra',entrada?'+ Anexo':'+ Añadir daño','btn-ghost-sm'):''}</div>
      ${entrada?.resultado?'<p>'+esc(entrada.resultado)+'</p>':''}
      ${!marcas.length&&configurar?`<div class="in-opciones">${resultados.map((r,i)=>`<label class="in-opcion"><input type="radio" name="resultado" value="${i}" ${f.resultado===r?'checked':''}>${r}</label>`).join('')}</div>`:''}
      <div>${marcas.map((m,i)=>`<button type="button" class="in-dano" data-fila="${i}">
        <span>${i+1}</span><div><b>${clases[m.t]}</b> · ${lados[m.v]}
        ${m.fecha?'<small>Anexo · '+fecha(m.fecha)+'</small>':''}
        ${m.detalle?'<small>'+esc(m.detalle)+'</small>':''}</div>
        ${foto(m.foto)?'<img alt="Detalle" src="'+foto(m.foto).url+'">':''} ›</button>`).join('')}</div>
      <div class="in-pie">${boton('volver',lectura?'Volver al archivo':'Volver a la orden')}${configurar?boton('cerrar','Confirmar ingreso','btn-primary'):''}</div>`);
    function girar(n){v=(n+5)%5;lista()}
    vistas.forEach((_,i)=>al('vista-'+i,()=>girar(i)));
    activarAuto(bloque,cambia?(x,y)=>detalle(-1,x,y):null,n=>girar(v+n));
    bloque.querySelectorAll('[data-fila]').forEach(b=>{
      const i=Number(b.dataset.fila);
      b.onclick=()=>detalle(i);
      al('marca-'+i,b.onclick);
    });
    al('otra',()=>detalle(-1));
    if(!configurar)return;
    bloque.querySelector('select').onchange=e=>{f.tipo=e.target.value;guardar();lista()};
    bloque.querySelectorAll('[data-color]').forEach(b=>b.onclick=()=>{f.color=b.dataset.color;guardar();lista()});
    bloque.querySelectorAll('input').forEach(r=>r.onchange=()=>{f.resultado=resultados[r.value];guardar();lista()});
    bloque.querySelector('[data-in=cerrar]').disabled=!marcas.length&&!f.resultado;
    al('cerrar',()=>{
      const pasos=mostrar('Confirmar ingreso',`<b>${esc(nombre)} · ${esc(orden.codigo)}</b><p>${marcas.length?titulo(marcas.length)+' · '+marcas.filter(m=>foto(m.foto)).length+' fotos':esc(f.resultado)}</p>
        <p>La inspección quedará cerrada. Los daños que registres después se guardarán como anexos.</p>
        ${boton('sellar','Confirmar inspección','btn-primary')}${boton('regresar','Seguir revisando')}`);
      pasos.al('regresar',lista);
      pasos.al('sellar',async e=>{
        if(!editable())return volver();
        const candidato=confirmar(f,actual(),S.perfil,Date.now());
        if(await enviar(candidato,e.currentTarget)){f=candidato;guardar();lista()}
      });
    });
  }
  function detalle(i,x=50,y=51){
    const previo=i>=0,anexo=!!f.ingreso&&!previo;
    const m=previo?{...visibles(f)[i]}:{v,x,y,t:0,detalle:''};
    v=m.v;
    const n=previo?i:visibles(f).length;
    const cambia=editable()&&!(previo&&f.ingreso);
    const titulo=cambia?(anexo?'Añadir anexo':previo?'Editar daño':'Marcar daño'):clases[m.t];
    const {bloque,al}=mostrar(titulo,`
      <div class="in-fila"><b>${lados[m.v]}</b>${cambia?'<small>Toca para ajustar el punto</small>':''}</div>
      ${escenario(fig(m,n,false),true)}
      ${cambia?`<div class="in-tipos">${clases.map((c,i)=>`<button type="button" data-tipo="${i}" style="--tono:${pintar[i]}">${iconoDano(i)}${c}</button>`).join('')}</div>
        <label>Descripción opcional<textarea maxlength="180" rows="2">${esc(m.detalle)}</textarea></label>`
        :`<small>${m.fecha?'Anexo':'Ingreso'} · ${fecha(m.fecha||f.ingreso.fecha)} · ${esc(m.autor||f.ingreso.autor)}</small><p>${esc(m.detalle)}</p>`}
      <div class="in-foto"></div>
      ${cambia?`<label class="in-adjuntar"><span>Añadir foto</span><input type="file" accept="image/*"></label>
        <div class="in-error" role="status"></div>
        <div class="in-pie">${boton('atras','Volver')}${boton('guardar',anexo?'Guardar anexo':'Guardar daño','btn-primary')}</div>
        ${previo?boton('quitar','Quitar daño','btn-ghost-sm anular'):''}`:boton('atras','Volver a la inspección')}`);
    const cuadro=bloque.querySelector('.in-foto'),input=bloque.querySelector('[type=file]');
    const error=bloque.querySelector('.in-error'),guardarBtn=bloque.querySelector('[data-in=guardar]');
    let nueva=null,quitada=false;
    const limpiar=()=>{if(nueva)URL.revokeObjectURL(nueva.url);nueva=null};
    const dlg=bloque.closest('dialog');
    const cerrar=()=>{limpiar();dlg.removeEventListener('close',limpiar);lista()};
    dlg.addEventListener('close',limpiar,{once:true});
    al('atras',cerrar);
    function pintarFoto(){
      const fotoActual=nueva||(!quitada&&foto(m.foto));
      cuadro.innerHTML=fotoActual?`<img src="${fotoActual.url}" alt="Detalle del daño">
        ${cambia?boton('sin-foto','Quitar foto','btn-ghost-sm anular'):''}`:
        (m.foto&&!quitada?'<small>Foto eliminada por antigüedad</small>':'');
      if(input)input.previousElementSibling.textContent=fotoActual?'Cambiar foto':'Añadir foto';
      al('sin-foto',()=>{limpiar();quitada=true;input.value='';pintarFoto()});
    }
    pintarFoto();
    if(!cambia)return;
    activarAuto(bloque,(x,y)=>{
      m.x=x;m.y=y;
      Object.assign(bloque.querySelector('.in-pin').style,{left:x+'%',top:y+'%'});
    });
    const tipos=bloque.querySelectorAll('[data-tipo]');
    function elegir(t){
      m.t=t;
      tipos.forEach((b,j)=>b.setAttribute('aria-pressed',String(j===t)));
      bloque.querySelector('.in-pin').style.borderColor=pintar[t];
    }
    tipos.forEach((b,j)=>b.onclick=()=>elegir(j));
    elegir(m.t);
    input.onchange=async()=>{
      const file=input.files[0];if(!file)return;
      guardarBtn.disabled=input.disabled=true;
      error.textContent='Preparando imagen…';
      try{
        const blob=await comprimir(file);
        if(!bloque.isConnected||!dlg.open)return;
        limpiar();
        const captura=Date.now();nueva={url:URL.createObjectURL(blob),hasta:fechaLimite(captura),captura,blob};
        error.textContent='';
        pintarFoto();
      }catch{error.textContent='No se pudo abrir la foto. Prueba un archivo JPG o PNG.'}
      finally{guardarBtn.disabled=input.disabled=false;input.value=''}
    };
    al('quitar',()=>{
      soltar(m.foto);f.marcas.splice(i,1);guardar();cerrar();
    });
    al('guardar',async e=>{
      if(!editable())return cerrar();
      m.detalle=bloque.querySelector('textarea').value.trim();
      if(quitada||nueva){soltar(m.foto);delete m.foto}
      if(nueva){m.foto=practica?uid('foto'):crypto.randomUUID();fotos.set(m.foto,nueva);programarLimpieza();nueva=null}
      if(anexo){
        const candidato=anexar(f,actual(),m,S.perfil,Date.now());
        if(!await enviar(candidato,e.currentTarget))return;
        f=candidato;
      }
      else{
        f.resultado='';
        if(previo)f.marcas[i]=m;else f.marcas.push(m);
      }
      guardar();cerrar();
    });
  }
  lista();
}
