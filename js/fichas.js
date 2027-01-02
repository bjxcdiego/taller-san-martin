import { publicar, enlaces, tamPagina, revocar, verEjemplo, enlace, fin, vencimiento } from './ficha-enlaces.js';
import { DIAS } from '../portal/sobre.mjs';
import { esc, toast, dmy } from './utils.js';
import { S } from './state.js';
import { practica } from './modo.js';
import { ventana } from './dialogo.js';
import { iniciarFicha, datosPublicos, sugerirTipo, huellaFuente, clavePlaca } from './ficha-modelo.js';
import { aspecto, buscar, fuente, guardarBorrador, quitarBorrador, borradores, prepararBorradores } from './ficha-almacen.js';
import { ilustracion, colores, tipos } from '../portal/vehiculos.mjs';
import { mensajeConsulta } from '../portal/contacto.mjs';
import { contenido, contacto } from '../portal/ficha.mjs';

const aviso=practica?'Práctica · Los borradores se descartan al recargar.':'Borradores privados de tu cuenta.';
const botones=(izq,der)=>`<div class="fc-pie"><button type="button" class="btn-ghost" data-atras>${izq}</button><button class="btn-primary" data-avanzar>${der}</button></div>`;
const btn=(texto,atributo)=>`<button type="button" class="btn-ghost-sm" ${atributo}>${texto}</button>`;
const sinAlmacen='Borradores no disponibles. Comprueba tu conexión y vuelve a intentarlo.';

function fallo(d,mensaje){
  const a=d.querySelector('[role=alert]');
  if(a){a.textContent=mensaje;a.hidden=false;d.scrollTop=0}
}
async function esperar(d,accion,mensaje){
  if(d.getAttribute('aria-busy')==='true')return;
  const botones=[...d.querySelectorAll('button:enabled')];
  botones.forEach(b=>b.disabled=true);
  d.setAttribute('aria-busy','true');
  try{await accion()}catch{if(d.isConnected)fallo(d,mensaje)}
  finally{botones.forEach(b=>b.disabled=false);d.removeAttribute('aria-busy')}
}
function marco(dlg,datos){
  const vista=contenido(datos,{acciones:false});
  const frame=dlg.querySelector('iframe');
  frame.onload=()=>{
    const bloque=frame.contentDocument?.querySelector('.contacto');
    if(!bloque)return;
    const estado=document.createElement('p');
    estado.setAttribute('role','status');bloque.append(estado);
    bloque.onclick=e=>{
      const id=e.target.closest('button')?.dataset.accion;
      if(!id)return;
      estado.textContent=id==='whatsapp'?'Mensaje de ejemplo · '+mensajeConsulta(datos.numero):
        'Vista previa · '+({maps:'Google Maps',waze:'Waze',resena:'Reseñas de Google'})[id];
      estado.scrollIntoView({block:'nearest'});
    };
  };
  frame.srcdoc=`<!doctype html><html lang="es"><head><meta charset="utf-8"><link rel="stylesheet" href="./portal/portal.css?v=2.1.0-b6">
    <style>body{color-scheme:light}main{padding:12px;max-width:760px}.columnas{grid-template-columns:minmax(0,1fr)}</style></head>
    <body><main><header><img alt="Taller San Martín" src="./assets/logo.svg?v=2.1.0-b6">
    <div><b>Ficha de servicio</b><span>${esc(vista.folio)}</span></div></header><article>${vista.html}${contacto(datos.numero,true)}</article></main></body></html>`;
}
const visor='<iframe title="Ficha para el cliente" sandbox="allow-same-origin"></iframe>';
async function mostrarQR(c,origen){
  const {lienzoQR,pruebaQR,guardarArchivo}=await import('../portal/qr.mjs');
  if(!origen.open)return;
  if(c.baja||Date.now()>=vencimiento(c))return gestionarFichas();
  const canvas=lienzoQR(practica?pruebaQR:enlace(c));
  const d=ventana('Código QR',`<div class="fc-qr">
    <strong>${practica?'Prueba de escaneo':'Escanea con la cámara del teléfono'}</strong>
    <div data-imagen></div><small>${practica?'El QR de práctica muestra un texto de ejemplo.':'Quien escanee el código podrá abrir la ficha hasta el '+esc(fin(c))+'.'}</small>
    ${botones('Volver','Guardar QR')}</div>`);
  d.querySelector('[data-imagen]').append(canvas);
  d.querySelector('[data-atras]').onclick=()=>compartir(c);
  d.querySelector('[data-avanzar]').onclick=()=>canvas.toBlob(blob=>{
    if(blob)guardarArchivo(blob,practica?'QR-Taller-Practica.png':'QR-Taller-San-Martin.png');
    else fallo(d,'No pudimos guardar la imagen.');
  },'image/png');
}
function compartir(c){
  const texto=practica?'Simulación local · El enlace de práctica no se puede enviar.':'Cualquier persona que reciba el enlace podrá abrir la ficha.';
  const d=ventana('Enlace listo',`<div class="fc-envio"><strong>Válido hasta el ${esc(fin(c))}</strong>
    <p>${texto}</p>
    ${practica?'':'<input aria-label="Enlace para el cliente" readonly><div class="fc-pie"><button class="btn-ghost" data-copiar>Copiar enlace</button>'+
      (navigator.share?'<button class="btn-primary" data-enviar>Compartir</button>':'')+'</div>'}
    <button class="btn-ghost" data-qr>Mostrar código QR</button>
    <button class="btn-ghost" data-cliente>Ver como cliente</button>
    <button class="btn-ghost-sm" data-lista>Mis fichas</button>
    <button class="btn-ghost-sm fc-baja" data-baja>Desactivar enlace</button></div>`);
  d.querySelector('[data-qr]').onclick=()=>esperar(d,()=>mostrarQR(c,d),'No se pudo cargar el QR. Vuelve a intentarlo.');
  d.querySelector('[data-lista]').onclick=gestionarFichas;
  d.querySelector('[data-baja]').onclick=()=>desactivar(d,c);
  if(practica){
    d.querySelector('[data-cliente]').onclick=()=>esperar(d,async()=>{
      const datos=await verEjemplo(c);
      const v=ventana('Vista del cliente',`<div class="fc-preview">${visor}<small>Práctica · Válido hasta el ${esc(fin(c))}</small><div class="fc-pie"><button class="btn-ghost" data-regresar>Volver</button><button class="btn-primary" data-pdf>Descargar PDF</button></div></div>`);
      marco(v,datos);
      const pdf=v.querySelector('[data-pdf]');
      pdf.onclick=()=>esperar(v,async()=>{
        const [{descargar},{pruebaQR}]=await Promise.all([import('../portal/descarga.mjs'),import('../portal/qr.mjs')]);
        if(v.open)await descargar(pdf,datos,{logo:document.querySelector('img.marca-color'),url:pruebaQR},m=>{if(m)fallo(v,m)});
      },'No se pudo cargar el PDF. Vuelve a intentarlo.');
      v.querySelector('[data-regresar]').onclick=()=>compartir(c);
    },'El enlace ya no está activo.');
    return;
  }
  const url=enlace(c),campo=d.querySelector('input');
  campo.value=url;campo.onclick=()=>campo.select();
  d.querySelector('[data-cliente]').onclick=()=>window.open(url,'_blank','noopener,noreferrer');
  d.querySelector('[data-copiar]').onclick=async e=>{
    const b=e.currentTarget;
    try{await navigator.clipboard.writeText(url);b.textContent='Copiado ✓'}
    catch{campo.select();fallo(d,'Copia el enlace seleccionado para enviarlo.')}
  };
  const enviar=d.querySelector('[data-enviar]');
  if(enviar)enviar.onclick=async()=>{
    try{await navigator.share({title:'Taller San Martín',text:'Tu ficha de servicio · Taller San Martín',url})}
    catch(e){if(e.name!=='AbortError')fallo(d,'Usa «Copiar enlace» para enviarlo.')}
  };
}
function desactivar(d,c){
  if(!confirm('¿Desactivar este enlace? Dejará de abrirse. Las copias que ya guardó el cliente se conservan.'))return;
  esperar(d,async()=>{await revocar(c);if(d.isConnected)gestionarFichas()},
    'No pudimos confirmar la baja. Revisa tu conexión y vuelve a consultar Mis fichas.');
}
function paginar(div,pagina,hayMas,cambiar){
  if(!pagina&&!hayMas)return;
  const nav=document.createElement('div');
  nav.className='fc-paginas';
  nav.innerHTML=(pagina?btn('Anterior','data-prev'):'')+'<small>Página '+(pagina+1)+'</small>'+
    (hayMas?btn('Siguiente','data-next'):'');
  div.append(nav);
  nav.onclick=e=>{
    if(!e.target.closest('button'))return;
    cambiar(pagina+(e.target.closest('[data-next]')?1:-1));
    div.previousElementSibling?.scrollIntoView({block:'start'});
  };
}
async function mostrarEnlaces(div,cursores=[null],pagina=0){
  div.innerHTML='<small role="status">Consultando enlaces…</small>';
  try{
    const {items,siguiente}=await enlaces(cursores[pagina]);
    if(!div.isConnected||!div.closest('dialog')?.open)return;
    if(siguiente)cursores[pagina+1]=siguiente;
    div.innerHTML=items.map((c,i)=>{
      const orden=c.origen==='ordenes',original=fuente(c.fuente,orden);
      const nombre=original?(orden?original.codigo:'R-'+original.correlativo)+' · '+((orden?original.vehiculo:original.modelo)||original.concepto||'Vehículo'):'Trabajo no disponible';
      const vencido=vencimiento(c)<=Date.now();
      const estado=c.baja?'Desactivado':vencido?'Vencido':!original?'Sin acceso':'Válido hasta el '+fin(c);
      return `<div class="fc-item"><b>${esc(nombre)}</b><small>${esc(new Date(c.creado?.toMillis?.()??c.creado).toLocaleDateString('es-GT',{timeZone:'America/Guatemala'}))} · <span>${esc(estado)}</span></small><div>
        ${!c.baja&&!vencido&&original?btn(practica?'Ver enlace':'Compartir','data-abrir-link="'+i+'"'):''}
        ${!c.baja?btn('Desactivar','data-desactivar="'+i+'"'):''}</div></div>`;
    }).join('')||'<p>Aún no has creado enlaces.</p>';
    div.querySelectorAll('[data-abrir-link]').forEach(b=>b.onclick=()=>compartir(items[b.dataset.abrirLink]));
    div.querySelectorAll('[data-desactivar]').forEach(b=>b.onclick=()=>desactivar(div.closest('dialog'),items[b.dataset.desactivar]));
    paginar(div,pagina,!!siguiente,n=>mostrarEnlaces(div,cursores,n));
  }catch{
    div.innerHTML='<p>No pudimos consultar los enlaces. Revisa la conexión y los permisos.</p>'+btn('Reintentar','data-reintentar');
    div.querySelector('button').onclick=()=>mostrarEnlaces(div,cursores,pagina);
  }
}

export function gestionarFichas(filtro){
  const d=ventana('Mis fichas','<div data-seguimientos></div><h3>Enlaces para clientes</h3><div data-enlaces></div><h3>Borradores</h3><div data-borradores></div>');
  if(typeof window!=='undefined')import('./seguimiento.js').then(m=>m.listar(d.querySelector('[data-seguimientos]'),gestionarFichas,filtro?.tipo?filtro:undefined));
  mostrarEnlaces(d.querySelector('[data-enlaces]'));
  const div=d.querySelector('[data-borradores]');
  div.innerHTML='<small role="status">Consultando borradores…</small>';
  Promise.resolve(prepararBorradores()).then(()=>{if(div.isConnected&&d.open)mostrarBorradores(div,0)});
}
function mostrarBorradores(div,pagina){
  const d=div.closest('dialog');
  let datos;
  try{datos=borradores(pagina*tamPagina,tamPagina)}
  catch{div.textContent=sinAlmacen;return}
  const {items:lista,total}=datos;
  if(!lista.length&&pagina)return mostrarBorradores(div,pagina-1);
  div.innerHTML=`<p class="muted-sm">${aviso}</p>
    ${lista.map(({datos:f,vigente,pendiente},i)=>`<div class="fc-item">
    <b>${esc(f.numero)} · ${esc(f.vehiculo||'Vehículo')}</b>
    <small>${esc(dmy(f.fecha))} · ${vigente?(pendiente?'Sincronización pendiente':'Borrador'):'El original cambió o ya no está disponible'}</small>
    <div>${vigente?btn('Abrir','data-abrir="'+i+'"'):''}${btn('Quitar borrador','data-quitar="'+i+'"')}</div>
    </div>`).join('')||'<p>Aún no hay borradores. Abre «Ficha de servicio» en un trabajo o una orden lista o entregada.</p>'}`;
  paginar(div,pagina,total>(pagina+1)*tamPagina,n=>mostrarBorradores(div,n));
  div.querySelectorAll('[data-abrir]').forEach(b=>b.onclick=()=>{
    const item=lista[b.dataset.abrir];
    abrirFicha(item.original,item.orden,gestionarFichas);
  });
  div.querySelectorAll('[data-quitar]').forEach(b=>b.onclick=()=>{
    if(!confirm('¿Quitar este borrador de tu cuenta? El trabajo y los enlaces se conservan.'))return;
    const item=lista[b.dataset.quitar];
    esperar(d,async()=>{await quitarBorrador(item);if(d.isConnected)gestionarFichas()},'No se pudo quitar. Revisa tu conexión y vuelve a abrir Mis fichas.')
  });
}

function pieza(p={}){
  return `<div class="fc-pieza"><label>Repuesto<input required maxlength="90" value="${esc(p.nombre)}"></label>
  <label>Cant.<input type="number" inputmode="numeric" min="1" max="999" required value="${esc(p.cantidad??1)}"></label>
  <button type="button" class="btn-ghost-sm" aria-label="Quitar repuesto">×</button></div>`;
}
function detalle(t,i){
  return `<div class="fc-linea"><label><input type="checkbox" ${t.visible===false?'':'checked'}> Incluir trabajo ${i+1}</label>
    <input aria-label="Trabajo ${i+1}" value="${esc(t.titulo)}" required maxlength="160">
    <input aria-label="Detalle ${i+1}" maxlength="240" value="${esc(t.detalle)}" placeholder="Detalle para el cliente (opcional)"></div>`;
}
export async function abrirFicha(original,orden=false,volver){
  const sesion=S.user,origen=document.activeElement;
  const carga=prepararBorradores();
  if(carga){
    const espera=setTimeout(()=>toast('Consultando borradores…'),350);
    await carga;
    clearTimeout(espera);
    if(sesion!==S.user||!origen?.isConnected||origen.closest('dialog:not([open])'))return;
  }
  const d=fuente(original.id,orden);
  if(!d)return toast('Este trabajo ya no está disponible.');
  const base=huellaFuente(d,orden),uid=S.user.uid;
  const vigente=()=>{
    const hoy=fuente(d.id,orden);
    return uid===S.user?.uid&&hoy&&huellaFuente(hoy,orden)===base;
  };
  let anterior={},f,version=0,sinDatos=false;
  try{anterior=aspecto(d.placa);({version,datos:f}=buscar(d,orden))}catch{sinDatos=true}
  if(practica && orden){
    const inspeccion=(await import('./inspeccion.js')).apariencia(d.id);
    if(inspeccion)anterior=inspeccion;
  }
  const sugerencia=anterior.tipo?'Recordado por placa':'Sugerencia por modelo';
  f??=iniciarFicha(d,orden,anterior);
  function editar(){
    const placa=clavePlaca(d.placa),p=f.proximo||{};
    const dlg=ventana('Ficha de servicio',`<form class="fc-editor">
      <div class="fc-ref">${esc(f.numero)} · ${esc(dmy(f.fecha))}</div>
      <label>Vehículo<input name="vehiculo" maxlength="80" placeholder="Marca, modelo y año (opcional)" value="${esc(f.vehiculo)}"></label>
      <div class="fc-auto">
        <div class="fc-dibujo"></div>
        <div><label>Carrocería<select name="tipo"><option value="">Sin ilustración</option>
        ${Object.entries(tipos).map(([id,n])=>`<option value="${id}" ${id===f.tipo?'selected':''}>${n}</option>`).join('')}</select></label>
        <small class="fc-razon"></small></div>
      </div>
      <fieldset class="fc-pintura"><legend>Color <span></span></legend>
        <div>${Object.entries(colores).map(([id,hex])=>`<label title="${id}"><input type="radio" name="color" aria-label="${id}" value="${id}" ${id===f.color?'checked':''}><span style="background:${hex}"></span></label>`).join('')}</div>
      </fieldset>
      ${/^P\d{3}[A-Z]{3}$/.test(placa)?`<label class="fc-marca"><input type="checkbox" name="placa" ${f.mostrarPlaca?'checked':''}>Mostrar placa parcial · P••• ${placa.slice(-3)}</label>`:''}
      <label>Kilometraje actual (opcional)<input type="number" name="km" inputmode="numeric" min="0" max="9999999" value="${esc(f.kilometraje??'')}"></label>
      <div><h3>Trabajos realizados</h3><small>Revisa los textos que verá el cliente. Los importes y las notas internas se omiten.</small></div>
      ${f.trabajos.map(detalle).join('')}
      <details ${f.repuestos.length?'open':''}><summary>Repuestos utilizados</summary>
        <div class="fc-partes">${f.repuestos.map(pieza).join('')}</div>
        ${btn('+ Agregar repuesto','data-agregar')}</details>
      <details ${f.recomendaciones.length||p.kilometraje||p.fecha||p.titulo?'open':''}><summary>Recomendaciones y próxima visita</summary>
        <label>Recomendaciones<textarea name="notas" rows="2" maxlength="600">${esc(f.recomendaciones.join('\n'))}</textarea></label>
        <label>Próximo servicio<input name="proximo" maxlength="90" placeholder="Nombre del servicio (opcional)" value="${esc(p.titulo)}"></label>
        <div class="fc-fechas"><label>Al llegar a (km)<input type="number" name="distancia" inputmode="numeric" min="1" max="9999999" value="${esc(p.kilometraje??'')}"></label>
        <label>Fecha sugerida<input type="date" name="fecha" min="${esc(f.fecha)}" value="${esc(p.fecha)}"></label></div>
        <small>Puedes indicar kilómetros, fecha o ambos.</small></details>
      <p class="fc-ayuda">${sinDatos?sinAlmacen:aviso}</p>
      ${botones('Volver','Vista previa')}</form>`);
    const form=dlg.querySelector('form'),campos=form.elements;
    const alerta=dlg.querySelector('[role=alert]');
    function error(m){alerta.textContent=m;alerta.hidden=false;dlg.scrollTop=0}
    let manual=!!anterior.tipo||f.tipo!==sugerirTipo(f.vehiculo);
    function dibujar(razon){
      const t=campos.tipo.value,c=campos.color.value;
      form.querySelector('.fc-dibujo').innerHTML=t?ilustracion(t,c):'<small>Sin imagen</small>';
      form.querySelector('.fc-pintura').hidden=!t;
      form.querySelector('legend span').textContent=c;
      if(razon!==undefined)form.querySelector('.fc-razon').textContent=t?razon:'Elige el tipo si lo deseas.';
    }
    dibujar(manual&&!anterior.tipo?'Elección manual':sugerencia);
    campos.vehiculo.oninput=()=>{
      if(!manual){campos.tipo.value=sugerirTipo(campos.vehiculo.value);dibujar('Sugerencia por modelo')}
    };
    campos.tipo.onchange=()=>{manual=true;dibujar('Elección manual')};
    campos.color.forEach(r=>r.onchange=()=>dibujar());
    const partes=form.querySelector('.fc-partes');
    partes.onclick=e=>e.target.closest('button')?.closest('.fc-pieza').remove();
    form.querySelector('[data-agregar]').onclick=()=>{
      partes.insertAdjacentHTML('beforeend',pieza());partes.lastElementChild.querySelector('input').focus();
    };
    form.addEventListener('invalid',e=>{const a=e.target.closest('details');if(a)a.open=true},true);
    const lineas=[...form.querySelectorAll('.fc-linea')];
    for(const l of lineas){
      const [check,titulo,info]=l.querySelectorAll('input');
      check.onchange=()=>{titulo.disabled=info.disabled=!check.checked};
      check.onchange();
    }
    form.querySelector('[data-atras]').onclick=()=>volver?volver():dlg.close();
    form.onsubmit=e=>{
      e.preventDefault();
      if(!vigente())return error('Cambió el trabajo original. Cierra la ficha y vuelve a abrirla.');
      const numero=campo=>campo.value===''?null:campo.valueAsNumber;
      const kilometraje=numero(campos.km),distancia=numero(campos.distancia);
      if(distancia&&distancia<=kilometraje)return error('El próximo kilometraje debe ser mayor al actual.');
      if(campos.proximo.value.trim()&&!distancia&&!campos.fecha.value)return error('Indica fecha o kilometraje del próximo servicio.');
      const trabajos=lineas.map(l=>{
        const [a,b,c]=l.querySelectorAll('input');
        return {visible:a.checked,titulo:b.value.trim(),detalle:c.value.trim()};
      });
      if(!trabajos.some(t=>t.visible)||trabajos.some(t=>t.visible&&!t.titulo))return error('Incluye al menos un trabajo y revisa sus títulos.');
      const repuestos=[...partes.children].map(el=>{
        const [n,c]=el.querySelectorAll('input');
        return {nombre:n.value.trim(),cantidad:numero(c)};
      });
      if(repuestos.some(r=>!r.nombre))return error('Escribe el nombre de cada repuesto o quita la fila.');
      f={...f,vehiculo:campos.vehiculo.value.trim(),tipo:campos.tipo.value,color:campos.color.value,
        mostrarPlaca:!!campos.placa?.checked,kilometraje,trabajos,repuestos,
        recomendaciones:campos.notas.value.split('\n').map(t=>t.trim()).filter(Boolean),
        proximo:{titulo:campos.proximo.value.trim(),kilometraje:distancia,fecha:campos.fecha.value}};
      vista();
    };
  }
  function vista(){
    const publico=datosPublicos(f,d);
    const dlg=ventana('Vista previa',`<div class="fc-preview">${visor}
      <small>${practica?'Práctica · ':''}Solo se compartirá lo que ves arriba.</small>
      ${botones('Editar','Guardar borrador')}
      <button class="btn-primary full" data-crear>Crear enlace para el cliente</button></div>`);
    marco(dlg,publico);
    dlg.querySelector('[data-avanzar]').className='btn-ghost';
    dlg.querySelector('[data-atras]').onclick=editar;
    dlg.querySelector('[data-avanzar]').onclick=()=>{
      if(!vigente())return fallo(dlg,'La orden o el registro cambió. Vuelve a abrir la ficha.');
      esperar(dlg,async()=>{
        const confirmado=await guardarBorrador(d,orden,f,version);
        if(!dlg.isConnected||uid!==S.user?.uid)return;
        if(volver)volver();else dlg.close();
        toast(confirmado?'Borrador guardado en Mis fichas':'Borrador pendiente de sincronizar');
      },'No se confirmó el guardado. Revisa la conexión y si cambió el borrador en otro dispositivo.');
    };
    dlg.querySelector('[data-crear]').onclick=()=>{
      const aviso=ventana('Crear enlace',`<div class="fc-envio">
        <strong>${esc(f.vehiculo||f.numero||'Ficha de servicio')}</strong>
        <p>Cualquier persona con el enlace podrá ver esta copia durante ${DIAS} días. Podrás desactivarla en «Mis fichas».</p>
        <small>${practica?'En esta práctica solo se simula el enlace.':'Los cambios posteriores y los nuevos enlaces no reemplazan esta copia.'}</small>
        ${botones('Volver','Crear enlace')}</div>`);
      aviso.querySelector('[data-atras]').onclick=vista;
      aviso.querySelector('[data-avanzar]').onclick=()=>{
        if(!vigente())return fallo(aviso,'El trabajo cambió. Vuelve a abrirlo.');
        esperar(aviso,async()=>{
          const c=await publicar(d,orden,f,base);
          if(aviso.isConnected&&S.user?.uid===uid)compartir(c);
        },'No se confirmó la creación. Revisa Mis fichas antes de reintentar y verifica la conexión y los permisos.');
      };
    };
  }
  editar();
}
