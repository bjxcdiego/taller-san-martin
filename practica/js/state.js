/**
 * Taller San Martín · Estado central, sincronización en tiempo real y carga inicial
 */

import {
  db,
  doc,
  getDoc,
  getDocs,
  collection,
  onSnapshot,
  runTransaction,
  serverTimestamp
} from './firebase.js';
import { RET, hoyISO, r2 } from './utils.js';

import { desglosar } from './flujos.js';
import { movimientosOrdenes } from './orden-modelo.js';
import { gestionaNegocio, esServicio } from './negocio.js';

export const CONFIG_DEFECTO = {
  fondoCajaSugerido: 100,
  diasAtrasados: 7,
  impuestosPct: 0,
  reservaPct: 0.10,
  reinversionPct: 0.10,
  metaReservaMeses: 3,
  comisionPct: 0,
  diasTrabajoMes: 24
};

/* =================== ESTADO GLOBAL EN MEMORIA =================== */

export const S = {
  user: null,         // Usuario de Firebase Auth
  usuario: null,      // Documento de /usuarios/{uid}: { uid, email, nombre, rol, activo }
  perfil: '',
  errorCarga: '',
  tab: 'reg',         // Pestaña activa: reg | ot | hoy | fin | admin
  conectado: navigator.onLine,
  cargado: false,

  config: { ...CONFIG_DEFECTO },
  catalogo: [],
  gastosFijos: [],
  registros: [],
  ordenes: [],
  pendientes: [],
  cierres: []
};

const oyentes = new Set();
let unsubs = [];

export function suscribir(fn) {
  oyentes.add(fn);
  return () => oyentes.delete(fn);
}

export function notificar(origen = 'general') {
  oyentes.forEach((fn) => {
    try {
      fn(origen);
    } catch (err) {
      console.error('Error en oyente de estado:', err);
    }
  });
}

/* =================== PERMISOS Y SELECTORES =================== */

export function esAdmin() {
  return S.usuario?.rol === 'admin';
}

export function puedeVerFinanzas() {
  return gestionaNegocio(S.usuario?.rol);
}

export function serviciosActivos() {
  return S.catalogo
    .filter((i) => i.tipo === 'Servicio' && i.activo !== false)
    .sort((a, b) => (Number(a.orden) || 999) - (Number(b.orden) || 999));
}

export function gastosActivos() {
  return S.catalogo
    .filter((i) => i.tipo === 'Gasto' && i.activo !== false)
    .sort((a, b) => (Number(a.orden) || 999) - (Number(b.orden) || 999));
}

export function ordenesActivasCount() {
  return S.ordenes.filter((o) => o.estado !== 'Entregado' && o.estado !== 'Cancelada').length;
}

/* =================== RESUMEN DIARIO (CAJA / HOY) =================== */

export function movimientos() {
  return [...S.registros, ...movimientosOrdenes(S.ordenes)];
}

// Las colecciones se reemplazan en cada cambio de Firestore. El día también
// forma parte de la clave para dispositivos que pasan la noche con la app abierta.
let ultimoResumen;
export function resumenHoy() {
  const hoy = hoyISO();
  if(ultimoResumen?.dia===hoy&&ultimoResumen.registros===S.registros&&ultimoResumen.ordenes===S.ordenes)
    return ultimoResumen.valor;
  const r = {
    n: 0, I: 0, P: 0, np: 0, G: 0, Rt: 0,
    efI: 0, efG: 0, efR: 0, tr: 0, tj: 0, late: 0
  };
  const registrosHoy = [];
  const pendientes = [];

  const lista=movimientos();
  for (const reg of lista) {
    if ((reg.fecha === hoy || (reg.tipo === 'Trabajo' && (reg.fechaPago === hoy || reg.abonos?.some(a=>!a.baja && a.fecha===hoy)))) &&
        !(reg.ordenId && reg.estado === 'Por cobrar')) registrosHoy.push(reg);
  }
  for(const reg of desglosar(lista)) {
    if (reg.estado === 'Anulado') continue;

    const m = Number(reg.monto) || 0;
    if (reg.estado === 'Por cobrar') {
      pendientes.push(reg.original||reg);
      r.P += m;
      r.np++;
    }

    if (reg.tipo === 'Trabajo') {
      if (reg.fecha === hoy && esServicio(reg)) r.n++;
      if (reg.estado === 'Pagado' && reg.fechaPago === hoy) {
        r.I += m;
        if (reg.fecha !== hoy) r.late += m;
        if (reg.pago === 'Efectivo') r.efI += m;
        else if (reg.pago === 'Transferencia') r.tr += m;
        else if (reg.pago === 'Tarjeta') r.tj += m;
      }
    } else if (reg.fecha === hoy) {
      const esRetiro = reg.tipo === 'Retiro' || reg.concepto === RET;
      if (esRetiro) {
        r.Rt += m;
        if (reg.pago === 'Efectivo') r.efR += m;
      } else {
        r.G += m;
        if (reg.pago === 'Efectivo') r.efG += m;
      }
    }
  }

  Object.keys(r).forEach((k) => {
    r[k] = r2(r[k]);
  });

  registrosHoy.sort((a, b) => {
    const ka = `${a.fecha || ''} ${a.hora || ''} ${String(a.correlativo || 0).padStart(6, '0')}`;
    const kb = `${b.fecha || ''} ${b.hora || ''} ${String(b.correlativo || 0).padStart(6, '0')}`;
    return kb.localeCompare(ka);
  });

  pendientes.sort((a, b) => {
    const ka = `${a.fecha || ''} ${a.hora || ''}`;
    const kb = `${b.fecha || ''} ${b.hora || ''}`;
    return ka.localeCompare(kb);
  });

  const valor={r,registrosHoy,pendientes};
  ultimoResumen={dia:hoy,registros:S.registros,ordenes:S.ordenes,valor};
  return valor;
}

/* =================== AUTORIZACIÓN (/usuarios/{uid}) =================== */

export async function cargarUsuarioAutorizado(uid) {
  const snap = await getDoc(doc(db, 'usuarios', uid));
  if (!snap.exists()) {
    return {
      ok: false,
      msg: 'Tu cuenta no está autorizada en el taller. Pídele a Diego que te agregue en /usuarios.'
    };
  }
  const data = snap.data();
  if (data.activo !== true) {
    return {
      ok: false,
      msg: 'Tu acceso al taller está desactivado.'
    };
  }
  if (!['admin', 'dueno', 'operador'].includes(data.rol)) {
    return { ok: false, msg: 'Revisa el rol de la cuenta en Usuarios.' };
  }
  S.usuario = {
    uid,
    email: String(data.email || ''),
    nombre: String(data.nombre || ''),
    rol: String(data.rol || 'operador'),
    activo: true
  };
  S.perfil = S.usuario.nombre.trim() || S.usuario.email || uid;
  return { ok: true, usuario: S.usuario };
}

/* =================== SINCRONIZACIÓN EN TIEMPO REAL =================== */

export function detenerSincronizacion() {
  unsubs.forEach((u) => {
    try {
      u();
    } catch {
      // Ignora
    }
  });
  unsubs = [];
  S.cargado = false;
}

export function reiniciarEstadoSesion() {
  detenerSincronizacion();
  S.perfil = '';
  S.tab = 'reg';
  S.errorCarga = '';
  S.user = null;
  S.usuario = null;
  S.config = { ...CONFIG_DEFECTO };
  S.catalogo = [];
  S.gastosFijos = [];
  ultimoResumen=null;
  S.registros = [];
  S.ordenes = [];
  S.cierres = [];
  S.pendientes = [];
}

// Una lista por suscripción. Se conserva el orden cronológico y se reemplaza
// la referencia de la lista únicamente cuando cambia su contenido.
const ordenHistorial={
  registros:r=>`${r.fecha||''} ${r.hora||''} ${String(r.correlativo||0).padStart(6,'0')}`,
  cierres:r=>`${r.fecha||''} ${r.hora||''}`,
  ordenes:o=>Number(String(o.codigo||o.id).replace(/\D/g,''))||0
};
export function historialOrdenado(tipo){
  const clave=ordenHistorial[tipo],claves=new WeakMap();
  let lista;
  function convertir(doc){
    const fila={...doc.data(),id:doc.id};
    claves.set(fila,clave(fila));
    return fila;
  }
  function comparar(a,b){
    const x=claves.get(a),y=claves.get(b);
    return (tipo==='ordenes'?y-x:y.localeCompare(x)) || (a.id<b.id?-1:a.id>b.id?1:0);
  }
  return snap=>{
    if(!lista||!snap.docChanges)return lista=snap.docs.map(convertir).sort(comparar);
    const cambios=snap.docChanges();
    if(!cambios.length)return lista;
    if(cambios.length>Math.max(32,lista.length/3))return lista=snap.docs.map(convertir).sort(comparar);
    const ids=new Set(cambios.map(c=>c.doc.id));
    const altas=cambios.filter(c=>c.type!=='removed').map(c=>convertir(c.doc)).sort(comparar);
    const resultado=[];
    let i=0;
    for(const fila of lista){
      if(ids.has(fila.id))continue;
      while(i<altas.length&&comparar(altas[i],fila)<0)resultado.push(altas[i++]);
      resultado.push(fila);
    }
    while(i<altas.length)resultado.push(altas[i++]);
    return lista=resultado;
  };
}

export function iniciarSincronizacion() {
  detenerSincronizacion();

  const pendientesCarga = new Set([
    'config', 'catalogo', 'registros', 'ordenes', 'cierres',
    ...(puedeVerFinanzas() ? ['gastosFijos'] : [])
  ]);

  const marcarLista = (nombre) => {
    pendientesCarga.delete(nombre);
    if (pendientesCarga.size === 0 && !S.cargado) {
      S.cargado = true;
      notificar('listo');
    } else {
      notificar(nombre);
    }
  };

  const onErr = (nombre) => (err) => {
    console.error(`Error sincronizando ${nombre}:`, err);
    S.errorCarga = 'No se pudieron cargar los datos de ' + nombre + '. Revisa la conexión y los permisos de la cuenta.';
    notificar('error');
  };

  // 1) Configuración general
  unsubs.push(
    onSnapshot(
      doc(db, 'config', 'general'),
      (snap) => {
        S.config = snap.exists()
          ? { ...CONFIG_DEFECTO, ...snap.data() }
          : { ...CONFIG_DEFECTO };
        marcarLista('config');
      },
      onErr('config')
    )
  );

  // 3) Catálogo
  unsubs.push(
    onSnapshot(
      collection(db, 'catalogo'),
      (snap) => {
        S.catalogo = snap.docs
          .map((d) => ({ ...d.data(), id: d.id }))
          .sort((a, b) => (Number(a.orden) || 999) - (Number(b.orden) || 999));
        marcarLista('catalogo');
      },
      onErr('catalogo')
    )
  );

  // El operador solo carga los movimientos necesarios para caja.
  if (puedeVerFinanzas()) unsubs.push(
    onSnapshot(
      collection(db, 'gastos_fijos'),
      (snap) => {
        S.gastosFijos = snap.docs.map((d) => ({ ...d.data(), id: d.id }));
        marcarLista('gastosFijos');
      },
      onErr('gastosFijos')
    )
  );

  for(const nombre of ['registros','ordenes','cierres']){
    const actualizar=historialOrdenado(nombre);
    unsubs.push(onSnapshot(collection(db,nombre),snap=>{
      S[nombre]=actualizar(snap);
      marcarLista(nombre);
    },onErr(nombre)));
  }
}

/* =================== SEMILLA INICIAL (SOLO ADMIN) =================== */

export const CATALOGO_INICIAL = [
  // Pinchazos · tarifa fija (bloque rápido arriba)
  { id: 'svc_01', tipo: 'Servicio', nombre: 'Tarugo vehículo', precioSugerido: 25, icono: 'pin', pideNota: false, activo: true, orden: 1, categoria: 'Pinchazos', rapido: true },
  { id: 'svc_02', tipo: 'Servicio', nombre: 'Parche pequeño', precioSugerido: 50, icono: 'pin', pideNota: false, activo: true, orden: 2, categoria: 'Pinchazos', rapido: true },
  { id: 'svc_03', tipo: 'Servicio', nombre: 'Parche mediano (lona)', precioSugerido: 80, icono: 'pin', pideNota: false, activo: true, orden: 3, categoria: 'Pinchazos', rapido: true },
  { id: 'svc_04', tipo: 'Servicio', nombre: 'Parche grande (pesado)', precioSugerido: 125, icono: 'pin', pideNota: false, activo: true, orden: 4, categoria: 'Pinchazos', rapido: true },
  { id: 'svc_05', tipo: 'Servicio', nombre: 'Tubo de moto', precioSugerido: 50, icono: 'pin', pideNota: false, activo: true, orden: 5, categoria: 'Pinchazos', rapido: true },
  { id: 'svc_06', tipo: 'Servicio', nombre: 'Vulcanizado de llanta', precioSugerido: 125, icono: 'pin', pideNota: false, activo: true, orden: 6, categoria: 'Pinchazos', rapido: true },
  { id: 'svc_07', tipo: 'Servicio', nombre: 'Calibración de llanta', precioSugerido: 10, icono: 'cal', pideNota: false, activo: true, orden: 7, categoria: 'Pinchazos', rapido: true },
  { id: 'svc_08', tipo: 'Servicio', nombre: 'Cambio / rotación llanta', precioSugerido: 25, icono: 'lla', pideNota: false, activo: true, orden: 8, categoria: 'Pinchazos', rapido: true },
  // Pinchazos · precio variable
  { id: 'svc_09', tipo: 'Servicio', nombre: 'Venta de llanta', precioSugerido: 0, icono: 'lla', pideNota: true, activo: true, orden: 9, categoria: 'Pinchazos', rapido: false },
  { id: 'svc_10', tipo: 'Servicio', nombre: 'Venta e inst. tubo moto', precioSugerido: 0, icono: 'lla', pideNota: false, activo: true, orden: 10, categoria: 'Pinchazos', rapido: false },

  // Aros y soldadura
  { id: 'svc_11', tipo: 'Servicio', nombre: 'Enderezado y rect. de aro', precioSugerido: 0, icono: 'aro', pideNota: false, activo: true, orden: 11, categoria: 'Aros y soldadura', rapido: false },
  { id: 'svc_12', tipo: 'Servicio', nombre: 'Soldadura aluminio / aro', precioSugerido: 0, icono: 'sol', pideNota: false, activo: true, orden: 12, categoria: 'Aros y soldadura', rapido: false },
  { id: 'svc_13', tipo: 'Servicio', nombre: 'Soldadura eléctrica / piezas', precioSugerido: 0, icono: 'sol', pideNota: false, activo: true, orden: 13, categoria: 'Aros y soldadura', rapido: false },
  { id: 'svc_14', tipo: 'Servicio', nombre: 'Reparación de chasis', precioSugerido: 0, icono: 'sol', pideNota: true, activo: true, orden: 14, categoria: 'Aros y soldadura', rapido: false },

  // Escapes
  { id: 'svc_15', tipo: 'Servicio', nombre: 'Soldadura tubo (autógena)', precioSugerido: 0, icono: 'esc', pideNota: false, activo: true, orden: 15, categoria: 'Escapes', rapido: false },
  { id: 'svc_16', tipo: 'Servicio', nombre: 'Silenciador / mofle', precioSugerido: 0, icono: 'sil', pideNota: false, activo: true, orden: 16, categoria: 'Escapes', rapido: false },
  { id: 'svc_17', tipo: 'Servicio', nombre: 'Flexible / detonador', precioSugerido: 0, icono: 'esc', pideNota: false, activo: true, orden: 17, categoria: 'Escapes', rapido: false },
  { id: 'svc_18', tipo: 'Servicio', nombre: 'Sistema de escape completo', precioSugerido: 0, icono: 'sil', pideNota: false, activo: true, orden: 18, categoria: 'Escapes', rapido: false },
  { id: 'svc_19', tipo: 'Servicio', nombre: 'Catalizador / manifold', precioSugerido: 0, icono: 'esc', pideNota: false, activo: true, orden: 19, categoria: 'Escapes', rapido: false },

  // Mecánica rápida
  { id: 'svc_20', tipo: 'Servicio', nombre: 'Diagnóstico / escaneo', precioSugerido: 0, icono: 'dia', pideNota: false, activo: true, orden: 20, categoria: 'Mecánica rápida', rapido: false },
  { id: 'svc_21', tipo: 'Servicio', nombre: 'Revisión y frenos', precioSugerido: 0, icono: 'fre', pideNota: false, activo: true, orden: 21, categoria: 'Mecánica rápida', rapido: false },
  { id: 'svc_22', tipo: 'Servicio', nombre: 'Reparación suspensión', precioSugerido: 0, icono: 'sus', pideNota: false, activo: true, orden: 22, categoria: 'Mecánica rápida', rapido: false },
  { id: 'svc_23', tipo: 'Servicio', nombre: 'Servicio menor / mayor', precioSugerido: 0, icono: 'ace', pideNota: false, activo: true, orden: 23, categoria: 'Mecánica rápida', rapido: false },
  { id: 'svc_24', tipo: 'Servicio', nombre: 'Lavado chasis / flushing', precioSugerido: 0, icono: 'mec', pideNota: false, activo: true, orden: 24, categoria: 'Mecánica rápida', rapido: false },

  // Mecánica general
  { id: 'svc_25', tipo: 'Servicio', nombre: 'Empaques y fugas', precioSugerido: 0, icono: 'mec', pideNota: false, activo: true, orden: 25, categoria: 'Mecánica general', rapido: false },
  { id: 'svc_26', tipo: 'Servicio', nombre: 'Motor (overhaul / cambio)', precioSugerido: 0, icono: 'mot', pideNota: true, activo: true, orden: 26, categoria: 'Mecánica general', rapido: false },
  { id: 'svc_27', tipo: 'Servicio', nombre: 'Transmisión (rep. / cambio)', precioSugerido: 0, icono: 'tra', pideNota: true, activo: true, orden: 27, categoria: 'Mecánica general', rapido: false },
  { id: 'svc_28', tipo: 'Servicio', nombre: 'Otro trabajo general', precioSugerido: 0, icono: 'otro', pideNota: true, activo: true, orden: 28, categoria: 'Mecánica general', rapido: false },

  // Gastos puntuales (los fijos viven en gastos_fijos)
  { id: 'gas_01', tipo: 'Gasto', nombre: 'Repuestos y material', precioSugerido: 0, icono: 'rep', pideNota: false, activo: true, orden: 1, categoria: 'Gastos', rapido: false },
  { id: 'gas_02', tipo: 'Gasto', nombre: 'Herramienta', precioSugerido: 0, icono: 'her', pideNota: false, activo: true, orden: 2, categoria: 'Gastos', rapido: false },
  { id: 'gas_03', tipo: 'Gasto', nombre: 'Alquiler', precioSugerido: 0, icono: 'alq', pideNota: false, activo: false, orden: 3, categoria: 'Gastos', rapido: false },
  { id: 'gas_04', tipo: 'Gasto', nombre: 'Luz y agua', precioSugerido: 0, icono: 'luz', pideNota: false, activo: false, orden: 4, categoria: 'Gastos', rapido: false },
  { id: 'gas_05', tipo: 'Gasto', nombre: 'Ayudante', precioSugerido: 0, icono: 'ayu', pideNota: false, activo: false, orden: 5, categoria: 'Gastos', rapido: false },
  { id: 'gas_06', tipo: 'Gasto', nombre: RET, precioSugerido: 0, icono: 'ret', pideNota: false, activo: true, orden: 6, categoria: 'Gastos', rapido: false },
  { id: 'gas_07', tipo: 'Gasto', nombre: 'Otro gasto', precioSugerido: 0, icono: 'gen', pideNota: true, activo: true, orden: 7, categoria: 'Gastos', rapido: false }
];

export const PERFILES_INICIALES = [
  { id: 'efrain', nombre: 'Efrain', descripcion: 'Dueño del taller', color: '#073247', activo: true, orden: 1 },
  { id: 'francisco', nombre: 'Francisco', descripcion: 'Mecánico', color: '#FF690B', activo: true, orden: 2 }
];

export async function asegurarDatosIniciales() {
  if (!esAdmin()) return false;

  if (!S.conectado) throw new Error('Sin conexión');
  const [catSnap, perSnap, fijSnap] = await Promise.all([
    getDocs(collection(db,'catalogo')), getDocs(collection(db,'perfiles')),
    getDocs(collection(db,'gastos_fijos'))
  ]);
  const pendientes = [
    ['config', {id:'general',...CONFIG_DEFECTO,actualizadoEn:serverTimestamp()}],
    ['config', {id:'contadores',seqReg:0,seqOt:0}]
  ];
  if (perSnap.empty) pendientes.push(...PERFILES_INICIALES.map(p=>['perfiles',p]));
  if (catSnap.empty) pendientes.push(...CATALOGO_INICIAL.map(c=>['catalogo',c]));
  if (fijSnap.empty) {
    const mesInicio = hoyISO().slice(0, 7) + '-01';
    const fijosBase = [
      { id: 'fij_renta', concepto: 'Renta del local', categoria: 'Renta', montoMensual: 0, desde: mesInicio, hasta: '', notas: 'Escribe el monto real en Admin', activo: true },
      { id: 'fij_luz', concepto: 'Luz', categoria: 'Servicios', montoMensual: 0, desde: mesInicio, hasta: '', notas: 'Promedio mensual', activo: true },
      { id: 'fij_agua', concepto: 'Agua', categoria: 'Servicios', montoMensual: 0, desde: mesInicio, hasta: '', notas: '', activo: true },
      { id: 'fij_tel', concepto: 'Teléfono / internet', categoria: 'Servicios', montoMensual: 0, desde: mesInicio, hasta: '', notas: '', activo: true },
      { id: 'fij_sueldo', concepto: 'Sueldos', categoria: 'Sueldos', montoMensual: 0, desde: mesInicio, hasta: '', notas: 'Monto mensual', activo: true }
    ];
    pendientes.push(...fijosBase.map(f=>['gastos_fijos',f]));
  }

  // Si otro teléfono acaba de guardar algo, nunca reiniciar contadores ni pisar precios.
  return runTransaction(db,async tx=>{
    const refs=pendientes.map(([coleccion,item])=>doc(db,coleccion,item.id));
    const leidos=await Promise.all(refs.map(ref=>tx.get(ref)));
    let cambios=0;
    pendientes.forEach(([, {id,...datos}],i)=>{
      if (leidos[i].exists()) return;
      tx.set(refs[i],datos);
      cambios++;
    });
    return cambios>0;
  });
}
