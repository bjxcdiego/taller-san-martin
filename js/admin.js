import { descargarDatos, revisarCopia } from './copias.js';
import { comprobarCola } from './pendientes.js';
import { ventana, enviar } from './dialogo.js';
import { pagarFijo, guardarCosto, opcionesAjustes, valorCampo, guardarAjustes, crearServicio, cambiarServicio } from './gestion-datos.js';
import { costoMes, nombreMes, mesActual, selector, enlazarPeriodo } from './periodos.js';
import { S, puedeVerFinanzas, esAdmin, asegurarDatosIniciales } from './state.js';
import { guardarTarifas } from './tarifas.js';
import { Aviso } from './orden-modelo.js';
import { q, esc, toast, r2, dmy, hoyISO, diasEntre, horaActual, CATS_FIJ, CATEGORIAS_SVC } from './utils.js';
import { panel, fila } from './vistas.js';

export function enlazarInicio(main) {
  const inicio = main.querySelector('#iniciar');
  if (!inicio) return;
  inicio.onclick = async () => {
    if (!confirm('¿Preparar el catálogo, perfiles, ajustes y gastos fijos que falten? No se crean movimientos de dinero.')) return;
    inicio.disabled = true;
    try {
      await asegurarDatosIniciales();
      toast('Datos iniciales revisados. Abre Registrar para ver el catálogo.');
    } catch (error) {
      toast(error.code === 'permission-denied' ? 'Firebase no permitió preparar el catálogo. Verifica la cuenta administradora.' :
        'No se completó la carga inicial. Revisa tu conexión.',true);
    } finally { inicio.disabled = false; }
  };
}

export function renderAdmin(main) {
  if (!puedeVerFinanzas()) return main.replaceChildren();
  const seccion=main.gestion||'costos';
  const opciones=[['costos','Gastos y sueldos'],['servicios','Servicios y tarifas'],['ajustes','Ajustes']];
  const cabecera=`<h1>Administrar</h1><div class="gestion-tabs">${opciones.map(([id,t])=>
    `<button class="pill ${id===seccion?'active':''}" aria-pressed="${id===seccion}" data-gestion="${id}">${t}</button>`).join('')}</div>`;
  function mostrar(vista) {
    main.innerHTML=cabecera+vista;
    main.querySelectorAll('[data-gestion]').forEach(b=>b.onclick=()=>{
      main.gestion=b.dataset.gestion;
      renderAdmin(main);
    });
  }
  if(seccion==='costos') return mostrarCostos(main,mostrar);
  if(seccion==='ajustes') return mostrarAjustes(main,mostrar);
  const tarifas = S.catalogo.filter(i=>i.tipo==='Servicio' && i.rapido && i.activo!==false);
  const inicial = esAdmin() && !S.catalogo.length
    ? '<button id="iniciar" class="btn-primary">Preparar catálogo inicial</button>' : '';
  const borrador = main.edicionTarifas ??= {valores:new Map(), ocupado:false, error:''};
  const cambios = borrador.valores;
  const filas = tarifas.map((i,n)=>`<label class="tarifa">
    <span>${esc(i.nombre)}</span><span class="precio">Q<input type="number" min=".01" max="100000"
    inputmode="decimal" step=".01" data-precio="${n}" required
    value="${esc(cambios.get(i.id)?.valor ?? i.precioSugerido)}"></span></label>`).join('');
  const formulario=`<form id="tarifas">${filas}
    <p class="alert-err" role="alert" hidden></p>
    <div class="acciones"><button type="button" class="btn-ghost" id="descartar">Descartar</button>
    <button class="btn-primary">Guardar tarifas</button></div></form>`;
  const servicios=S.catalogo.filter(i=>i.tipo==='Servicio');
  const catalogo=`<button class="btn-primary full" id="crear-servicio">+ Nuevo servicio</button>
    <label class="busca-servicio">Buscar en el catálogo<input type="search" placeholder="Nombre o categoría"></label>
    <div class="cat-lista"></div>`;
  mostrar('<div class="admin-grid servicios-grid">'+
    panel('Tarifas fijas',filas ? formulario : inicial || (servicios.length?'Sin tarifas fijas activas.':'Pendiente de cargar el catálogo.'))+
    panel('Catálogo de servicios',catalogo)+'</div>');
  const buscar=main.querySelector('.busca-servicio input');
  const lista=main.querySelector('.cat-lista');
  function listar() {
    const normalizar=s=>s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'');
    lista.innerHTML=servicios.filter(x=>normalizar(x.nombre+' '+x.categoria).includes(normalizar(buscar.value))).map(x=>
      `<div class="line"><span>${esc(x.nombre)}<small>${esc(x.categoria)} · ${x.rapido?q(x.precioSugerido):'Variable'}</small></span>
      <button class="btn-ghost-sm" data-servicio="${esc(x.id)}">${x.activo===false?'Activar':'Pausar'}</button></div>`).join('') ||
      '<p class="muted-sm">Sin resultados.</p>';
  }
  buscar.oninput=listar;
  listar();
  lista.onclick=e=>{
    const b=e.target.closest('[data-servicio]');
    const s=servicios.find(x=>x.id===b?.dataset.servicio);
    if(!s) return;
    if(borrador.ocupado || cambios.has(s.id)) return toast('Guarda o descarta el cambio de tarifa antes de continuar.',true);
    const activar=s.activo===false;
    const titulo=activar?'Activar servicio':'Pausar servicio';
    const d=ventana(titulo,`<form><strong>${esc(s.nombre)}</strong>
      <span>${activar?'Volverá a aparecer en Registrar y En taller.':'Se ocultará del catálogo de trabajo. El historial se conserva.'}</span>
      <button class="btn-primary">${titulo}</button></form>`);
    enviar(d,()=>cambiarServicio(s,activar),()=>{
      cambios.delete(s.id); d.close(); toast(activar?'Servicio activo.':'Servicio pausado.');
      if(S.tab==='admin') renderAdmin(main);
    });
  };
  main.querySelector('#crear-servicio').onclick=()=>nuevoServicio(main);
  enlazarInicio(main);
  if (!filas) return;
  const form = main.querySelector('#tarifas');
  const aviso = form.querySelector('[role="alert"]');
  function actualizar() {
    form.querySelectorAll('button').forEach(b=>b.disabled=!cambios.size || borrador.ocupado);
    form.querySelectorAll('input').forEach(input=>{
      input.disabled=borrador.ocupado;
      input.closest('label').classList.toggle('modificada',cambios.has(tarifas[input.dataset.precio].id));
    });
    aviso.hidden=!borrador.error;
    aviso.textContent=borrador.error;
  }
  form.oninput=e=>{
    const i=tarifas[e.target.dataset.precio];
    const original=cambios.get(i.id)?.original ?? i.precioSugerido;
    if (e.target.valueAsNumber===Number(original)) cambios.delete(i.id);
    else cambios.set(i.id,{id:i.id,original,valor:e.target.value,precio:e.target.valueAsNumber});
    borrador.error='';
    actualizar();
  };
  form.querySelector('#descartar').onclick=()=>{delete main.edicionTarifas; renderAdmin(main);};
  form.onsubmit=async e=>{
    e.preventDefault();
    if (borrador.ocupado || !cambios.size) return;
    const resumen=tarifas.filter(t=>cambios.has(t.id)).map(t=>
      t.nombre+' · '+q(cambios.get(t.id).original)+' → '+q(cambios.get(t.id).precio));
    if (!confirm('¿Guardar estas tarifas?\n\n'+resumen.join('\n'))) return;
    borrador.ocupado=true;
    actualizar();
    try {
      await guardarTarifas([...cambios.values()]);
      cambios.clear();
      borrador.error='';
      if (borrador===main.edicionTarifas) toast('Tarifas actualizadas.');
    } catch (error) {
      borrador.error=error instanceof Aviso ? error.message : error.code==='permission-denied' ?
        'Firebase denegó el cambio de precios a esta cuenta. Revisa los permisos del catálogo con el administrador.' :
        'No se guardaron las tarifas. Revisa la conexión y vuelve a intentar.';
    } finally {
      borrador.ocupado=false;
      if (borrador===main.edicionTarifas && S.tab==='admin') renderAdmin(main);
    }
  };
  actualizar();
}

const opciones=lista=>lista.map(x=>`<option>${esc(x)}</option>`).join('');
function alGuardar(main,d,mensaje) {
  return ()=>{
    d.close();
    if(S.tab==='admin') renderAdmin(main);
    toast(mensaje);
  };
}

function nuevoServicio(main) {
  const d=ventana('Nuevo servicio',`<form>
    <label>Nombre<input name="nombre" maxlength="70" required></label>
    <label>Categoría<select name="categoria">${opciones(CATEGORIAS_SVC)}</select></label>
    <label>Tarifa<select name="tarifa"><option value="variable">Precio variable</option>
      <option value="fija">Precio fijo</option></select></label>
    <label hidden>Precio unitario (Q)<input type="number" name="precio" inputmode="decimal" step=".01" min=".01" max="100000"></label>
    <label class="casilla"><input type="checkbox" name="nota">Solicitar una nota al registrar</label>
    <button class="btn-primary">Agregar servicio</button></form>`);
  const f=d.querySelector('form').elements;
  f.tarifa.onchange=()=>{
    f.precio.required=f.tarifa.value==='fija';
    f.precio.closest('label').hidden=!f.precio.required;
  };
  enviar(d,crearServicio,alGuardar(main,d,'Servicio agregado al catálogo.'));
}

const acciones={mensual:'Importe habitual',real:'Importe real',quitar:'Volver al habitual',pausar:'Pausar'};
function editorCosto(main,f,mes) {
  const opciones=f?.pagoMes?['mensual']:f?.vigente?[...(f.pendiente?['mensual','real']:['real','mensual']),...(f.real!==null?['quitar']:[]),'pausar']:['mensual'];
  const d=ventana(f?.concepto||'Nuevo gasto o sueldo',`<form>
    <b>${nombreMes(mes)}</b>
    ${f?`<label>Aplicar cambio<select name="accion">${opciones.map(k=>
      `<option value="${k}">${acciones[k]}${k==='mensual'||k==='pausar'?' desde este mes':' de este mes'}</option>`).join('')}</select></label>`:
      `<label>Concepto<input required name="concepto" maxlength="70" placeholder="Ej. Sueldo de ayudante"></label>
      <label>Categoría<select name="categoria">${CATS_FIJ.map(x=>`<option>${esc(x)}</option>`).join('')}</select></label>`}
    <label><span id="titulo-monto">Importe mensual (Q)</span>
      <input type="number" name="monto" min="0" max="1000000" step=".01" inputmode="decimal" required></label>
    <small id="alcance"></small>
    <label>Nota opcional<input name="nota" maxlength="160"></label>
    <button class="btn-primary">Guardar</button></form>`);
  const {accion,monto}=d.querySelector('form').elements;
  function actualizar() {
    const k=accion?.value||'mensual';
    monto.closest('label').hidden=monto.disabled=['quitar','pausar'].includes(k);
    monto.value=k==='real'?(f.real??''):(f?.habitual||'');
    d.querySelector('#titulo-monto').textContent=k==='real'?'Importe real (Q)':'Importe mensual (Q)';
    d.querySelector('#alcance').textContent=({
      real:'Solo este mes. Sustituye el importe habitual de '+q(f?.habitual)+'.',
      mensual:'Se repetirá desde este mes. Se conservan los importes reales de cada mes.',
      pausar:'Deja de contar desde este mes hasta que lo reactives. Se conserva el historial.',
      quitar:'Se aplicará de nuevo el importe de '+q(f?.habitual)+'.'
    })[k];
  }
  if(accion) accion.onchange=actualizar;
  actualizar();
  enviar(d,datos=>guardarCosto(f,mes,datos),alGuardar(main,d,'Gasto actualizado en Finanzas.'));
}

function pagoFijo(main,f,mes) {
  const p=f.pagoMes;
  const d=ventana(p?'Anular pago':'Registrar pago',`<form>
    <strong>${esc(f.concepto)} · ${nombreMes(mes)}</strong>
    ${p?`<span>${q(p.monto)} · ${esc(p.pago)} · ${esc(dmy(p.fecha))}</span>
      <small>Se revierte la salida y se recupera el importe anterior del mes.</small>`:
      `<label>Total pagado hoy (Q)<input type="number" min=".01" max="100000" step=".01" name="monto"
        inputmode="decimal" required value="${f.importe||''}"></label>
      <label>Forma de pago<select name="pago" required><option value="">Elegir</option>
        <option>Efectivo</option><option>Transferencia</option></select></label>
      <small>Este será el importe real del mes. El dinero sale hoy.</small>`}
    <label>${p?'Motivo':'Nota opcional'}<input name="nota" maxlength="160" ${p?'required':''}></label>
    <button class="btn-primary ${p?'confirmar-anulacion':''}">${p?'Confirmar anulación':'Confirmar pago'}</button></form>`);
  enviar(d,datos=>pagarFijo(f,mes,datos,!!p),alGuardar(main,d,p?'Pago anulado.':'Pago guardado.'));
}

function mostrarCostos(main,mostrar) {
  const actual=mesActual(), mes=main.mesCostos||actual;
  const items=S.gastosFijos.map(f=>costoMes(f,mes)).filter(Boolean).sort((a,b)=>a.concepto.localeCompare(b.concepto,'es'));
  const activos=items.filter(x=>x.vigente), pausados=items.filter(x=>!x.vigente);
  const total=lista=>r2(lista.reduce((n,x)=>n+x.importe,0));
  const sueldos=total(activos.filter(x=>x.categoria==='Sueldos'));
  const abonado=total(activos.filter(x=>x.pagoMes));
  const porPagar=total(activos.filter(x=>!x.pagoMes));
  const avance=total(activos)?Math.min(100,Math.round(100*abonado/total(activos))):0;
  const pendientes=activos.filter(x=>x.pendiente).length;
  const historia=items.flatMap(i=>(i.cambios||[]).map((e,n)=>({...e,concepto:i.concepto,n})))
    .filter(e=>e.mes===mes).sort((a,b)=>(b.fecha+b.hora).localeCompare(a.fecha+a.hora)||b.n-a.n);
  const filaCosto=x=>`<div class="costo">
    <div><b>${esc(x.concepto)}</b><small>${x.categoria===x.concepto?'':esc(x.categoria)+' · '}${x.pagoMes?'Pagado · '+esc(dmy(x.pagoMes.fecha))+' · '+esc(x.pagoMes.pago):!x.vigente?'Pausado':x.pendiente?'Sin definir':x.real!==null?'Real del mes':'Habitual'}</small></div>
    <strong>${x.pendiente||!x.vigente?'—':q(x.importe)}</strong>
    <div class="acciones-fijo">
    ${x.vigente?`<button class="btn-ghost-sm ${x.pagoMes?'anular':''}" data-pagar="${esc(x.id)}">${x.pagoMes?'Anular pago':'Pagar'}</button>`:''}
    <button class="btn-ghost-sm" data-costo="${esc(x.id)}">${!x.vigente?'Reactivar':x.pendiente?'Definir':'Editar'}</button></div></div>`;
  const lista=activos.map(filaCosto).join('')||'<p class="muted-sm">Sin gastos activos para este mes.</p>';
  mostrar(`<div class="fin-cab cab-costos"><div class="meses">
    ${mes!==actual?'<button id="actual" class="btn-ghost">Este mes</button>':''}${selector(mes,actual)}</div>
    <button class="btn-primary" id="nuevo-fijo">+ Gasto o sueldo</button></div>
    <div class="admin-grid"><div>${panel('Gastos fijos y sueldos',lista+
      (pausados.length?`<details><summary>Pausados (${pausados.length})</summary>${pausados.map(filaCosto).join('')}</details>`:'')+
      '<p class="muted-sm ayuda-costos">Se descuentan en Finanzas. Evita repetirlos en Registrar.</p>')}</div>
    <div>${panel(nombreMes(mes),`<div class="total-costos">Total mensual<strong>${q(total(activos))}</strong></div>`+
      fila('Gastos fijos',q(r2(total(activos)-sueldos)))+fila('Sueldos',q(sueldos))+
      (total(activos)?`<div class="progreso-fijo"><div aria-hidden="true"><i style="width:${avance}%"></i></div>
        <div><span>Pagado<b>${q(abonado)}</b></span><span>Por pagar<b>${q(porPagar)}</b></span></div></div>`:
        fila('Pagado',q(abonado))+fila('Por pagar',q(porPagar)))+
      (pendientes?`<p class="provisional">Por definir · ${pendientes}</p>`:'')+
      (historia.length?`<details><summary>Historial del mes</summary>${historia.map(e=>
        fila(e.concepto,['mensual','real'].includes(e.accion)?q(e.monto):'—',
        [acciones[e.accion],dmy(e.fecha),e.hora,e.perfil,e.nota].filter(Boolean).join(' · '))).join('')}</details>`:''))}
    </div></div>`);
  enlazarPeriodo(main,mes,p=>{main.mesCostos=p;renderAdmin(main);});
  main.querySelector('#nuevo-fijo').onclick=()=>editorCosto(main,null,mes);
  main.querySelectorAll('[data-pagar]').forEach(b=>b.onclick=()=>pagoFijo(main,items.find(x=>x.id===b.dataset.pagar),mes));
  main.querySelectorAll('[data-costo]').forEach(b=>b.onclick=()=>editorCosto(main,items.find(x=>x.id===b.dataset.costo),mes));
}

const claveCopia=()=> 'san-martin.copia.'+S.user.uid;
function recordatorio() {
  let fecha;
  try { fecha=localStorage.getItem(claveCopia()); } catch {}
  if(!fecha) return 'Todavía no hay descargas registradas en este navegador.';
  return (diasEntre(fecha)>=7?'Conviene renovar la copia. ':'')+'Última descarga solicitada aquí · '+dmy(fecha);
}

// Ninguna entrada se clasifica como ficticia por su nombre, fecha o autor.
function revisarAnteriores(main) {
  if(!esAdmin()) return;
  const d=ventana('Revisar pruebas anteriores',`<p>Los datos anteriores siguen en el taller. Revisa cada caso y anula solo las pruebas con su motivo.</p>
    <div class="revision-pruebas">
    <button data-ir="hist">Registros vigentes <b>${S.registros.filter(x=>x.estado!=='Anulado').length} ›</b></button>
    <button data-ir="ot">Órdenes sin cancelar <b>${S.ordenes.filter(x=>x.estado!=='Cancelada').length} ›</b></button>
    <button data-ir="hoy">Cierres sin anular <b>${S.cierres.filter(x=>!x.anulado).length} ›</b></button>
    <button data-ir="admin">Gastos fijos y sueldos <b>›</b></button>
    <button data-ir="fin">Aportes y traslados <b>›</b></button></div>
    <p class="muted-sm">Si una orden tiene cobros, revisa esos movimientos primero. Las anulaciones se conservan en el historial.</p>`);
  d.querySelectorAll('[data-ir]').forEach(b=>b.onclick=()=>{
    if(!esAdmin()) return;
    const tab=b.dataset.ir;
    d.close();
    if(tab==='admin') {
      main.gestion='costos';
      main.mesCostos=mesActual();
      renderAdmin(main);
      return;
    }
    if(tab==='fin') {main.anual=false;main.fondos=true;main.mesInforme=mesActual();}
    if(tab==='ot') main.busquedaOT='';
    if(tab==='hist') main.filtrosRegistro={limite:40,estado:'Vigentes'};
    document.querySelector('#side-nav [data-tab="'+tab+'"]')?.click();
  });
}

function mostrarAjustes(main,mostrar) {
  const v=S.config;
  const campo=([k,t,max,min])=>`<label>${t}<input type="number" name="${k}" min="${min||0}" max="${max}"
    step="${min?1:'.01'}" inputmode="${min?'numeric':'decimal'}" required value="${esc(valorCampo(k,v[k]))}"></label>`;
  mostrar(`<div class="admin-grid">${panel('Ajustes del negocio',`<form class="config-negocio">
    ${opcionesAjustes.map(campo).join('')}
    <div class="acciones"><button type="reset" class="btn-ghost">Restablecer</button>
    <button class="btn-primary">Revisar cambios</button></div></form>`)}
    ${panel('Vigencia',fila('Distribución',nombreMes(mesActual()))+
      '<p>Los porcentajes de reserva, reinversión e impuestos se aplican desde este mes.</p>'+
      '<p>La comisión de tarjeta se aplica a los próximos cobros. Los anteriores conservan su comisión.</p>'+
      (v.historialAjustes?.length?`<small>Último cambio · ${esc(v.historialAjustes.at(-1).perfil)} · ${esc(dmy(v.historialAjustes.at(-1).fecha))}</small>`:''))}
    ${esAdmin()?panel('Copia de datos',`<p>Descarga los datos del taller o abre una copia para comparar registros y recuperar movimientos o servicios faltantes.</p>
      <p class="provisional" id="estado-copia">${esc(recordatorio())}</p>
      <div class="acciones"><button class="btn-ghost" id="copia-taller">Descargar copia de datos</button>
      <button class="btn-ghost" id="abrir-copia">Abrir copia</button></div>`)+
      panel('Datos de prueba',`<p>Practica sin afectar los totales del taller desde tu perfil. Revisa los movimientos anteriores antes de comenzar con la caja real.</p>
        <button class="btn-ghost" id="revisar-anteriores">Revisar pruebas anteriores</button>`):''}
    </div>`);
  const revisar=main.querySelector('#revisar-anteriores');
  if(esAdmin() && revisar) revisar.onclick=()=>revisarAnteriores(main);
  const abrir=main.querySelector('#abrir-copia');
  if(esAdmin() && abrir) abrir.onclick=revisarCopia;
  const boton=main.querySelector('#copia-taller');
  if(esAdmin() && boton) boton.onclick=()=>{
    const d=ventana('Descargar copia',`<form><p>El archivo JSON contiene información personal y financiera. Guárdalo en un lugar privado.</p>
      ${fila('Registros',S.registros.length)}${fila('Órdenes',S.ordenes.length)}${fila('Cierres',S.cierres.length)}
      <p>Incluye catálogo, gastos fijos y ajustes. No incluye cuentas ni envíos pendientes en otros dispositivos.</p>
      <button class="btn-primary">Descargar JSON</button></form>`);
    const uid=S.user.uid;
    enviar(d,async()=>{
      await comprobarCola();
      if(uid!==S.user?.uid) throw new Aviso('Cambió la cuenta.');
      return descargarDatos(uid,copiaTaller());
    },json=>{
      const a=document.createElement('a');
      a.href=URL.createObjectURL(new Blob([json],{type:'application/json'}));
      a.download='taller-san-martin-'+hoyISO()+'-'+horaActual().replace(':','')+'.json';
      a.click();
      try {
        localStorage.setItem(claveCopia(),hoyISO());
        main.querySelector('#estado-copia').textContent=recordatorio();
      } catch {}
      setTimeout(()=>URL.revokeObjectURL(a.href),30000);
      d.close();
    });
  };
  main.querySelector('.config-negocio').onsubmit=e=>{
    e.preventDefault();
    const datos=Object.fromEntries(new FormData(e.target));
    const dif=opcionesAjustes.filter(([k])=>Number(datos[k])!==valorCampo(k,v[k]));
    if(!dif.length) return toast('No hay cambios.');
    const d=ventana('Confirmar ajustes',`<form><div>${dif.map(([k,t])=>
      fila(t,valorCampo(k,v[k])+' → '+datos[k])).join('')}</div>
      <button class="btn-primary">Guardar ajustes</button></form>`);
    enviar(d,()=>guardarAjustes(v,datos),alGuardar(main,d,'Ajustes guardados.'));
  };
}

export function copiaTaller() {
  if(!esAdmin() || !S.usuario.activo || !S.user || S.usuario.uid!==S.user.uid || !S.cargado ||
    !S.conectado || S.errorCarga || S.pendientes.length)
    throw new Aviso('Revisa la cuenta, la conexión y los envíos pendientes.');
  const {config,catalogo,gastosFijos,registros,ordenes,cierres}=S;
  return {formato:1,fecha:new Date().toISOString(),config,catalogo,gastosFijos,registros,ordenes,cierres};
}
