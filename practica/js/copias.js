import { revisarMovimientos } from './recuperacion.js';
import { db,doc,collection,getDoc,getDocs,runTransaction,serverTimestamp } from './firebase.js';
import { S,esAdmin } from './state.js';
import { CATEGORIAS_SVC,esc,q,descargarCSV,toast,dmy } from './utils.js';
import { nombreCosto } from './periodos.js';
import { ventana,enviar } from './dialogo.js';
import { comprobarCola } from './pendientes.js';
import { Aviso } from './orden-modelo.js';

const grupos={registros:'Registros',ordenes:'Órdenes',cierres:'Cierres',gastosFijos:'Gastos fijos',catalogo:'Catálogo'};
const campos=Object.keys(grupos);
const objeto=x=>x!==null && typeof x==='object' && !Array.isArray(x);
const soloAdmin=uid=>uid && uid===S.user?.uid && uid===S.usuario?.uid && esAdmin() && S.usuario.activo && S.cargado && !S.errorCarga;
function comprobar(uid,red=false) {
  if(!soloAdmin(uid)) throw new Aviso('Abre la copia con la cuenta administradora.');
  if(red && (!S.conectado || S.pendientes.length)) throw new Aviso('Revisa la conexión y sincroniza los pendientes antes de continuar.');
}
async function huella(datos) {
  const bin=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(JSON.stringify(datos)));
  return Array.from(new Uint8Array(bin),n=>n.toString(16).padStart(2,'0')).join('');
}

export async function empaquetar(datos,contadores) {
  const contenido={...datos,formato:2,aplicacion:'taller-san-martin',contadores};
  return JSON.stringify({...contenido,sha256:await huella(contenido)},null,2);
}

export async function leerCopia(texto) {
  try {
    const archivo=JSON.parse(texto);
    if(!objeto(archivo) || ![1,2].includes(archivo.formato) || !objeto(archivo.config) ||
       typeof archivo.fecha!=='string' || new Date(archivo.fecha).toISOString()!==archivo.fecha) throw Error();
    if(archivo.formato===2) {
      const {sha256,...contenido}=archivo;
      if(archivo.aplicacion!=='taller-san-martin'||!objeto(archivo.contadores)||sha256!==await huella(contenido))
        throw new Aviso('El archivo está incompleto o cambió desde la descarga.');
    } else if('sha256' in archivo || 'aplicacion' in archivo) throw Error();
    for(const k of campos) {
      const ids=new Set();
      if(!Array.isArray(archivo[k])) throw Error();
      for(const f of archivo[k]) {
        if(!objeto(f)||typeof f.id!=='string'||!f.id||ids.has(f.id)||f.id.includes('/')) throw Error();
        ids.add(f.id);
      }
    }
    return archivo;
  } catch(e) {
    if(e instanceof Aviso) throw e;
    throw new Aviso('Selecciona una copia JSON válida de Taller San Martín.');
  }
}

// Solo se realizan estas lecturas cuando el administrador pide una descarga.
export async function descargarDatos(uid,base) {
  comprobar(uid,true);
  const confirmado=s=>{
    if(s.metadata.fromCache || s.metadata.hasPendingWrites) throw new Aviso('Falta confirmar datos con Firebase. Intenta de nuevo con conexión.');
    return s;
  };
  const control=async()=>confirmado(await getDoc(doc(db,'config','contadores'))).data()||{};
  const antes=await control();
  const datos={...base};
  await Promise.all(campos.map(async k=>{
    const ruta=k==='gastosFijos'?'gastos_fijos':k;
    const snap=confirmado(await getDocs(collection(db,ruta)));
    datos[k]=snap.docs.map(d=>({...d.data(),id:d.id}));
  }));
  const cfg=confirmado(await getDoc(doc(db,'config','general')));
  if(cfg.exists()) datos.config=cfg.data();
  const despues=await control();
  if(antes.seqReg!==despues.seqReg || antes.seqOt!==despues.seqOt)
    throw new Aviso('Se guardó un movimiento durante la copia. Repite la descarga.');
  datos.fecha=new Date().toISOString();
  const json=await empaquetar(datos,despues);
  if(new Blob([json]).size>40*1024*1024) throw new Aviso('La copia supera los 40 MB que puede abrir la aplicación.');
  comprobar(uid,true);
  return json;
}

const clave=s=>s.trim().normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/\s+/g,' ');
function servicioValido(s) {
  return typeof s.id==='string' && /^(svc_\d+|servicio_[a-z0-9]+)$/.test(s.id) &&
    s.tipo==='Servicio' && s.activo===true && CATEGORIAS_SVC.includes(s.categoria) &&
    typeof s.nombre==='string' && s.nombre.trim().length>=2 && s.nombre.length<=70 &&
    typeof s.pideNota==='boolean' && typeof s.rapido==='boolean' &&
    (s.rapido ? Number.isFinite(s.precioSugerido) && s.precioSugerido>0 && s.precioSugerido<=100000 &&
      Number(s.precioSugerido.toFixed(2))===s.precioSugerido : s.precioSugerido===0);
}
export function faltantes(copia,actual) {
  const ids=new Set(actual.map(x=>x.id)),nombres=new Set(actual.map(x=>clave(x.nombre)));
  return copia.catalogo.filter(s=>{
    if(!servicioValido(s)||ids.has(s.id)||nombres.has(clave(s.nombre))) return false;
    nombres.add(clave(s.nombre));
    ids.add(s.id);
    return true;
  });
}

export async function recuperarServicios(uid,lista) {
  comprobar(uid,true);
  await comprobarCola();
  if(!lista.length) throw new Aviso('Marca al menos un servicio.');
  if(lista.length>100 || faltantes({catalogo:lista},S.catalogo).length!==lista.length)
    throw new Aviso('Revisa el catálogo antes de recuperar servicios.');
  const remoto=await getDocs(collection(db,'catalogo'));
  if(remoto.metadata.fromCache || remoto.metadata.hasPendingWrites ||
    faltantes({catalogo:lista},remoto.docs.map(d=>({...d.data(),id:d.id}))).length!==lista.length)
    throw new Aviso('El catálogo cambió o falta conexión. Revisa los servicios.');
  const refs=lista.map(s=>doc(db,'catalogo',s.id));
  return runTransaction(db,async tx=>{
    const cuenta=(await tx.get(doc(db,'usuarios',uid))).data();
    if(!cuenta?.activo || cuenta.rol!=='admin') throw new Aviso('Verifica la cuenta administradora.');
    const existentes=await Promise.all(refs.map(ref=>tx.get(ref)));
    comprobar(uid,true);
    if(existentes.some(s=>s.exists())) throw new Aviso('El catálogo cambió. Vuelve a revisar la copia.');
    lista.forEach((s,i)=>{
      const {nombre,categoria,rapido,precioSugerido,pideNota}=s;
      tx.set(refs[i],{tipo:'Servicio',activo:true,nombre,categoria,rapido,precioSugerido,pideNota,
        orden:Number.isInteger(s.orden)?s.orden:1000,icono:typeof s.icono==='string'&&/^[a-z0-9_-]{1,30}$/i.test(s.icono||'')?s.icono:'otro',
        creadoPorUid:uid,creadoEn:serverTimestamp(),recuperadoDeCopia:true});
    });
    return lista.length;
  });
}

const columnas={
  registros:['fecha','hora','correlativo','tipo','concepto','monto','estado','pago','perfil','placa','nota','ordenId','fechaPago','comision','motivoAnulacion'],
  ordenes:['codigo','ingreso','placa','vehiculo','cliente','telefono','motivo','estado','total','pagado','saldo','responsable'],
  cierres:['fecha','hora','perfil','fondo','esperado','contado','diferencia','anulado','motivo'],
  gastosFijos:['concepto','categoria','montoMensual','desde','hasta','activo'],
  catalogo:['nombre','categoria','tipo','rapido','precioSugerido','activo']
};
export function tablaCopia(datos,k,consulta='') {
  const columnasVista=columnas[k];
  const filtro=clave(consulta);
  const filas=datos[k].map(f=>columnasVista.map(c=>{
    const v=f[c];
    if(typeof v==='number') return v;
    if(typeof v==='boolean') return v?'Sí':'No';
    if(typeof v!=='string') return '';
    return k==='gastosFijos'&&c==='concepto'?nombreCosto(v):v;
  })).filter(f=>!filtro||clave(f.join(' ')).includes(filtro));
  return {titulos:columnasVista,filas};
}

const etiquetas={fechaPago:'Fecha de pago',ordenId:'Orden',motivoAnulacion:'Motivo de anulación',
  pago:'Forma de pago',comision:'Comisión',codigo:'Código',vehiculo:'Vehículo',telefono:'Teléfono',
  categoria:'Categoría',montoMensual:'Monto mensual',rapido:'Tarifa fija',precioSugerido:'Precio sugerido'};
const importes=new Set(['monto','comision','total','pagado','saldo','fondo','esperado','contado','diferencia','montoMensual','precioSugerido']);
function visualizar(campo,valor) {
  if(importes.has(campo) && typeof valor==='number') return q(valor);
  if(['fecha','fechaPago','ingreso','desde','hasta'].includes(campo)) return dmy(valor);
  return valor;
}

function mostrarArchivo(datos,uid) {
  const fecha=new Date(datos.fecha).toLocaleString('es-GT',{timeZone:'America/Guatemala'});
  const faltan=faltantes(datos,S.catalogo);
  const d=ventana('Consultar copia',`<div class="visor-copia">
    <strong>${esc(fecha)} · Solo lectura</strong>
    <small>${datos.formato===2?'Integridad comprobada':'Formato anterior sin verificación de integridad'}</small>
    <button class="btn-ghost" id="comparar-reg">Comparar registros con la app</button>
    <label>Sección<select id="grupo-copia">${campos.map(k=>`<option value="${k}">${grupos[k]} (${datos[k].length})</option>`).join('')}</select></label>
    <label>Buscar<input type="search" placeholder="Fecha, nombre, placa…" id="buscar-copia"></label>
    <div class="acciones"><b id="cuenta-copia"></b><button class="btn-ghost-sm" id="csv-copia">Exportar CSV</button></div>
    ${faltan.length?`<button class="btn-ghost" id="revisar-catalogo">Revisar servicios faltantes (${faltan.length})</button>`:''}
    <div id="filas-copia"></div><button class="btn-ghost" id="mas-copia" hidden>Mostrar más</button></div>`);
  d.querySelector('#comparar-reg').onclick=()=>revisarMovimientos(datos,uid,()=>{
    if(soloAdmin(uid)) mostrarArchivo(datos,uid);
  });
  const grupo=d.querySelector('#grupo-copia'),buscar=d.querySelector('#buscar-copia'),mas=d.querySelector('#mas-copia');
  let tabla,limite;
  function pintar() {
    limite+=25;
    d.querySelector('#cuenta-copia').textContent=tabla.filas.length+' resultados';
    d.querySelector('#filas-copia').innerHTML=tabla.filas.slice(0,limite).map(f=>{
      const vista=f.map((v,i)=>visualizar(tabla.titulos[i],v));
      const rotulo=vista.slice(0,grupo.value==='registros'?6:5).filter(x=>x!=='').join(' · ');
      return `<details><summary>${esc(rotulo)}</summary>${vista.map((v,i)=>v===''?'':`<div><b>${esc(etiquetas[tabla.titulos[i]]||tabla.titulos[i])}</b> ${esc(v)}</div>`).join('')}</details>`;
    }).join('')||'<p>Sin coincidencias.</p>';
    mas.hidden=limite>=tabla.filas.length;
  }
  function filtrar(){tabla=tablaCopia(datos,grupo.value,buscar.value);limite=0;pintar();}
  grupo.onchange=()=>{buscar.value='';filtrar();};
  buscar.oninput=filtrar;
  mas.onclick=pintar;
  d.querySelector('#csv-copia').onclick=()=>{
    if(soloAdmin(uid)) descargarCSV('copia-'+grupo.value+'-'+datos.fecha.slice(0,10),tabla.titulos,tabla.filas);
  };
  filtrar();
  if(faltan.length) d.querySelector('#revisar-catalogo').onclick=()=>{
    ventana('Recuperar servicios',`<form><p>Solo se crearán los servicios que marques. Se conservan los precios actuales y los movimientos de caja.</p>
      <fieldset class="opciones">${faltan.slice(0,100).map((s,i)=>`<label><input type="checkbox" name="s${i}">
        ${esc(s.nombre)} · ${s.rapido?q(s.precioSugerido):'Variable'}</label>`).join('')}</fieldset>
      <button class="btn-primary">Confirmar recuperación</button></form>`);
    enviar(d,seleccion=>recuperarServicios(uid,faltan.slice(0,100).filter((s,i)=>seleccion['s'+i])),
      n=>{d.close();toast(n===1?'Servicio recuperado.':n+' servicios recuperados.');});
  };
}

export function revisarCopia() {
  const uid=S.user?.uid;
  if(!soloAdmin(uid)) return;
  const d=ventana('Abrir copia',`<form><p>Consulta una copia del taller en este dispositivo. Abrirla no cambia los datos del negocio.</p>
    <label>Archivo JSON<input type="file" required accept=".json,application/json" name="archivo"></label>
    <button class="btn-primary">Revisar copia</button></form>`);
  enviar(d,async({archivo})=>{
    if(!archivo?.size || archivo.size>40*1024*1024) throw new Aviso('Selecciona un archivo JSON de hasta 40 MB.');
    const datos=await leerCopia(await archivo.text());
    comprobar(uid);
    return datos;
  },datos=>mostrarArchivo(datos,uid));
}
