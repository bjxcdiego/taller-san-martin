import { S, esAdmin } from './state.js';
import { db, doc, collection, getDoc, getDocs, runTransaction, serverTimestamp } from './firebase.js';
import { comprobarCola } from './pendientes.js';
import { Aviso } from './orden-modelo.js';
import { ventana, enviar } from './dialogo.js';
import { esc, q, dmy, hoyISO, horaActual, RET, r2, descargarCSV, toast } from './utils.js';

const texto=(s,max=250)=>typeof s==='string' && s.trim().length>0 && s.length<=max;
const dinero=x=>Number.isFinite(x) && x>0 && x<=100000 && r2(x)===x;
const positivo=x=>Number.isSafeInteger(x) && x>0;
const dia=s=>typeof s==='string' && /^20\d\d-\d\d-\d\d$/.test(s) && s<=hoyISO() &&
  Number.isFinite(Date.parse(s)) && new Date(s).toISOString().slice(0,10)===s;
const campos=['fecha','hora','tipo','concepto','categoria','cantidad','estado','monto','pago','fechaPago',
  'comision','tasaComision','placa','modelo','nota','perfil'];
const datosLinea=['catalogoId','concepto','categoria','cantidad','monto','fija'];
const elegir=(o,claves)=>Object.fromEntries(claves.filter(k=>o[k]!==undefined).map(k=>[k,o[k]]));
const simple=r=>({...elegir(r,campos),lineas:r.lineas.map(l=>elegir(l,datosLinea))});

function valido(r) {
  if(typeof r.id!=='string'||!/^[a-zA-Z0-9]{20}$/.test(r.id)||r.idOperacion!==r.id||
    !positivo(r.correlativo)||!dia(r.fecha)||typeof r.hora!=='string'||!/^([01]\d|2[0-3]):[0-5]\d$/.test(r.hora)||
    !texto(r.perfil)||!texto(r.creadoPorUid,128)||!texto(r.categoria)||!texto(r.concepto,3000)||
    ['nota','placa','modelo'].some(k=>r[k]!==undefined && (typeof r[k]!=='string'||r[k].length>2000))||
    !dinero(r.monto)||!positivo(r.cantidad)||!Array.isArray(r.lineas)||!r.lineas.length||r.lineas.length>100||
    !r.lineas.every(l=>l && texto(l.catalogoId)&&texto(l.concepto)&&texto(l.categoria)&&typeof l.fija==='boolean'&&
      positivo(l.cantidad)&&l.cantidad<=99&&dinero(l.monto)&&l.concepto!==RET)||
    r.lineas.map(l=>l.concepto).join(' + ')!==r.concepto||
    r.lineas.reduce((a,l)=>a+l.cantidad,0)!==r.cantidad||
    r.lineas.reduce((a,l)=>a+Math.round(l.monto*100),0)!==Math.round(r.monto*100)) return false;
  if(r.tipo==='Trabajo') {
    if(r.estado!=='Pagado'||r.fechaPago!==r.fecha) return false;
    if(r.pago==='Tarjeta') return Number.isFinite(r.tasaComision)&&r.tasaComision>=0&&r.tasaComision<=1&&
      r.comision===r2(r.monto*r.tasaComision);
  } else if(r.tipo!=='Gasto'||r.estado!=='—'||r.fechaPago!=='') return false;
  return ['Efectivo','Transferencia'].includes(r.pago)&&r.comision===0&&r.tasaComision===undefined;
}

const clave=r=>[r.fecha,r.tipo,r.monto].join('|');
const detalle=(lista,claves)=>Array.isArray(lista)?lista.map(l=>l && claves.map(k=>l[k])):null;
const gruposCambio=[
  ['Importe',['monto','comision','tasaComision']],
  ['Estado',['estado','motivoAnulacion']],
  ['Pago',['pago','fechaPago','horaPago','cobradoPor']],
  ['Fecha u hora',['fecha','hora']],
  ['Concepto',['concepto','cantidad','categoria','tipo']],
  ['Vehículo',['placa','modelo']],
  ['Nota',['nota']],
  ['Perfil',['perfil']],
  ['Vínculo',['ordenId','fijoId']]
];
function diferencias(a,b) {
  const cambios=gruposCambio.filter(([,claves])=>claves.some(k=>(a[k]??'')!==(b[k]??''))).map(([nombre])=>nombre);
  for(const [k,titulo,claves] of [['lineas','Detalle',datosLinea],['abonos','Abonos',['fecha','hora','pago','monto','comision','baja']]]) {
    if(JSON.stringify(detalle(a[k],claves))!==JSON.stringify(detalle(b[k],claves))) cambios.push(titulo);
  }
  return cambios.join(' · ');
}

function obstaculo(r,c,numero,similar,cerrado) {
  if(c.formato!==2) return 'Copia anterior sin verificación';
  if(r.estado==='Anulado'||r.motivoAnulacion) return 'Anulado en la copia';
  if(r.ordenId||r.fijoId||r.mesCosto||r.tipo==='Retiro') return 'Orden, gasto fijo o retiro';
  if(r.abonos||r.cobradoPor||r.estado==='Por cobrar') return 'Crédito o abono';
  if(r.correcciones||r.revision||r.recuperacion) return 'Tiene historial previo';
  if(!positivo(c.contadores?.seqReg)||r.correlativo>c.contadores.seqReg||!valido(r)) return 'Datos incompletos o incompatibles';
  if(numero||similar) return 'Posible duplicado';
  if(cerrado) return 'El día tiene cierre de caja';
  return '';
}

// Se comparan los movimientos de la copia con lo cargado, sin leer de nuevo toda la base al abrir el visor.
export function comparar(c,actuales,cierres) {
  const porId=new Map(actuales.map(r=>[r.id,r]));
  const numeros=new Set(actuales.map(r=>r.correlativo));
  const similares=new Set(actuales.map(clave));
  const fechas=new Set([...cierres,...c.cierres].map(x=>x.fecha));
  const repetidos=new Set(),vistos=new Set();
  for(const r of c.registros) {
    if(vistos.has(r.correlativo)) repetidos.add(r.correlativo);
    vistos.add(r.correlativo);
  }
  const resultado={iguales:0,cambios:[],faltantes:[],revisar:[]};
  for(const r of c.registros) {
    const actual=porId.get(r.id);
    if(actual) {
      const cambio=diferencias(r,actual);
      if(!cambio) resultado.iguales++;
      else resultado.cambios.push({r,actual,razon:'Cambio · '+cambio});
      continue;
    }
    const razon=obstaculo(r,c,numeros.has(r.correlativo)||repetidos.has(r.correlativo),similares.has(clave(r)),fechas.has(r.fecha));
    resultado[razon?'revisar':'faltantes'].push({r,razon});
  }
  return resultado;
}

function comprobar(uid) {
  if(!uid||S.user?.uid!==uid||S.usuario?.uid!==uid||!esAdmin()||!S.usuario.activo||!S.cargado||S.errorCarga)
    throw new Aviso('Revisa la cuenta administradora.');
  if(!S.conectado||S.pendientes.length) throw new Aviso('Sincroniza los pendientes y verifica la conexión.');
}

export async function recuperarMovimiento(uid,c,id,motivo) {
  comprobar(uid);
  if(!texto(motivo,180)||motivo.trim().length<4) throw new Aviso('Escribe el motivo de la recuperación.');
  await comprobarCola();
  const control=doc(db,'config','contadores');
  const previo=await getDoc(control);
  const lista=await getDocs(collection(db,'registros'));
  const ultimo=previo.data()?.seqReg;
  if([previo,lista].some(s=>s.metadata.fromCache||s.metadata.hasPendingWrites)||!positivo(ultimo))
    throw new Aviso('No se pudieron confirmar los registros y la numeración.');
  const actuales=lista.docs.map(d=>({...d.data(),id:d.id}));
  const r=comparar(c,actuales,S.cierres).faltantes.find(x=>x.r.id===id)?.r;
  if(!r||r.correlativo>ultimo||actuales.some(a=>a.correlativo>ultimo))
    throw new Aviso('El movimiento ya existe, hay coincidencias o la numeración no concuerda. Vuelve a comparar.');
  const ref=doc(db,'registros',id);
  return runTransaction(db,async tx=>{
    const [cuenta,registro,cierre,contador]=await Promise.all([doc(db,'usuarios',uid),ref,
      doc(db,'cierres',r.fecha),control].map(x=>tx.get(x)));
    comprobar(uid);
    if(!cuenta.data()?.activo||cuenta.data().rol!=='admin') throw new Aviso('Se requiere la cuenta administradora.');
    if(registro.exists()||cierre.exists()||contador.data()?.seqReg!==ultimo)
      throw new Aviso('Los registros o la caja cambiaron. Vuelve a comparar.');
    const correlativo=ultimo+1;
    tx.set(control,{seqReg:correlativo},{merge:true});
    tx.set(ref,{...simple(r),idOperacion:id,ordenId:'',correlativo,creadoEn:serverTimestamp(),creadoPorUid:uid,
      creadoPorNombre:S.usuario.nombre||S.perfil||uid,recuperacion:{numero:r.correlativo,autorUid:r.creadoPorUid,
        copia:c.fecha,fecha:hoyISO(),hora:horaActual(),perfil:S.perfil||uid,motivo:motivo.trim()}});
    return correlativo;
  });
}

const importe=r=>dinero(r.monto)?q(r.monto):'Sin importe válido';
const resumen=r=>[dmy(r.fecha),r.hora,r.estado==='—'?r.tipo:r.estado,r.pago,r.placa,r.modelo,r.perfil].filter(Boolean).join(' · ');
const tarjeta=r=>`<div class="mov-copia"><strong>${esc(r.concepto)}</strong><b>${importe(r)}</b>
  <small>${esc(resumen(r))}</small>${r.nota?`<small>${esc(r.nota)}</small>`:''}
  ${r.motivoAnulacion?`<small>${esc(r.motivoAnulacion)}</small>`:''}
  ${r.comision && dinero(r.comision)?`<small>Comisión · ${q(r.comision)}</small>`:''}
  ${Array.isArray(r.abonos)&&r.abonos.length?`<small>Abonos vigentes · ${q(r.abonos.reduce((n,a)=>n+(!a?.baja&&dinero(a?.monto)?a.monto:0),0))}</small>`:''}</div>`;

export function revisarMovimientos(c,uid,volver) {
  if(uid!==S.user?.uid||!esAdmin()) return;
  const datos=comparar(c,S.registros,S.cierres);
  const grupos={faltantes:'Para recuperar',revisar:'Para revisar',cambios:'Modificados'};
  const distintos=Object.keys(grupos).flatMap(k=>datos[k]);
  const d=ventana('Comparar registros',`<div class="visor-copia">
    <div class="copia-balance"><b>${datos.iguales} de ${c.registros.length} · Coincidencias</b>
    <small>Movimientos de la copia del ${esc(new Date(c.fecha).toLocaleDateString('es-GT',{timeZone:'America/Guatemala'}))} comparados con la app.</small></div>
    ${distintos.length?`<label>Ver diferencias<select id="tipo-diferencia">${Object.keys(grupos).filter(k=>datos[k].length)
      .map(k=>`<option value="${k}">${grupos[k]} (${datos[k].length})</option>`).join('')}</select></label>
    <div id="diferencias"></div><button class="btn-ghost" id="mas-diferencias" hidden>Mostrar más</button>
    <button class="btn-ghost" id="csv-diferencias">Exportar todas las diferencias</button>`:''}
    <button class="btn-ghost" id="volver-copia">Volver a la copia</button></div>`);
  d.querySelector('#volver-copia').onclick=volver;
  if(!distintos.length) return;
  const select=d.querySelector('#tipo-diferencia'),lista=d.querySelector('#diferencias'),mas=d.querySelector('#mas-diferencias');
  function confirmar(r) {
    const efecto=r.tipo==='Gasto'?-r.monto:r2(r.monto-r.comision);
    ventana('Recuperar registro',`<form>${tarjeta(r)}
      <div class="copia-balance"><b>${r.pago==='Efectivo'?'Caja':'Banco'} · ${efecto>=0?'+':'−'}${q(Math.abs(efecto))}</b>
        <small>${r.comision?'Comisión descontada · '+q(r.comision)+' · ':''}Se actualizarán los totales del ${esc(dmy(r.fecha))}.</small></div>
      <p>El registro original #${r.correlativo} recibirá un número nuevo. Usa solo copias propias y verifica que ambos teléfonos estén sincronizados.</p>
      <label>Motivo<input name="motivo" minlength="4" maxlength="180" required></label>
      <label class="casilla"><input type="checkbox" required>Confirmo que este movimiento falta en el taller.</label>
      <button class="btn-primary">Confirmar recuperación</button>
      <button type="button" id="atras-comparar" class="btn-ghost">Volver</button></form>`);
    d.querySelector('#atras-comparar').onclick=()=>revisarMovimientos(c,uid,volver);
    enviar(d,({motivo})=>recuperarMovimiento(uid,c,r.id,motivo),numero=>{
      d.close();
      toast('Registro recuperado · #'+numero+' en Registros');
    });
  }
  let limite=0;
  function pintar() {
    const filas=datos[select.value];
    limite+=20;
    lista.innerHTML=filas.slice(0,limite).map(({r,razon,actual},i)=>`<article class="dif-copia">
      <small>${esc(razon||'Falta en la app')} · Copia #${esc(r.correlativo)}</small>${tarjeta(r)}
      ${actual?`<small>Actual #${esc(actual.correlativo)}</small>${tarjeta(actual)}`:''}
      ${!razon?`<button class="btn-ghost-sm" data-revisar="${i}">Revisar y recuperar</button>`:''}</article>`).join('');
    mas.hidden=limite>=filas.length;
    lista.querySelectorAll('[data-revisar]').forEach(b=>b.onclick=()=>confirmar(filas[Number(b.dataset.revisar)].r));
  }
  select.onchange=()=>{limite=0;pintar();};
  mas.onclick=pintar;
  d.querySelector('#csv-diferencias').onclick=()=>{
    if(uid!==S.user?.uid||!esAdmin()) return;
    descargarCSV('comparacion-'+c.fecha.slice(0,10),
      ['Número','Fecha','Concepto','Importe copia','Estado copia','Medio copia','Resultado','Importe actual','Estado actual','Medio actual','ID'],
      distintos.map(({r,razon,actual})=>[r.correlativo,r.fecha,r.concepto,r.monto,r.estado,r.pago,razon||'Falta en la app',
        actual?.monto,actual?.estado,actual?.pago,r.id]));
  };
  pintar();
}
