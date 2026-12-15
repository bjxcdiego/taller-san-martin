import { db, doc, runTransaction, serverTimestamp } from './firebase.js';
import { S, CONFIG_DEFECTO, puedeVerFinanzas } from './state.js';
import { Aviso } from './orden-modelo.js';
import { CATS_FIJ, CATEGORIAS_SVC, horaActual, hoyISO, r2, uid } from './utils.js';
import { mesActual } from './periodos.js';

function exigir(ok,texto) { if(!ok) throw new Aviso(texto); }
function autor() {
  exigir(S.usuario?.activo && S.user && S.user.uid===S.usuario.uid && puedeVerFinanzas(),
    'Necesitas una cuenta de dueño o administrador.');
  exigir(S.conectado && !S.errorCarga,'Revisa la conexión antes de guardar.');
  return {uid:S.usuario.uid,perfil:S.perfil,fecha:hoyISO(),hora:horaActual()};
}
function numero(v,max=1000000,min=0) {
  const n=Number(v);
  exigir(v!=null && String(v).trim() && Number.isFinite(n) && r2(n)===n && n>=min && n<=max,
    'Revisa los importes y porcentajes. Usa hasta dos decimales.');
  return n;
}
function nombre(v) {
  const s=String(v??'').trim().replace(/\s+/g,' ');
  exigir(s.length>=2 && s.length<=70,'Usa entre 2 y 70 caracteres para el nombre.');
  return s;
}
const clave=s=>s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').trim();
const conflicto='Otro dispositivo cambió estos datos. Cierra el formulario y vuelve a abrirlo.';
const revision=d=>d?.revision||0;

export async function guardarCosto(f,mes,datos) {
  const por=autor();
  exigir(/^20\d\d-(0[1-9]|1[0-2])$/.test(mes) && mes<=mesActual(),'Revisa el mes seleccionado.');
  const ref=doc(db,'gastos_fijos',f?.id||uid('fijo'));
  const accion=f?datos.accion:'mensual';
  exigir(['mensual','real','quitar','pausar'].includes(accion),'Acción no válida.');
  const monto=['mensual','real'].includes(accion)?numero(datos.monto):0;
  const nota=String(datos.nota||'').trim().slice(0,160);
  const evento={...por,mes,accion,monto,nota};
  let inicial;
  if(!f) {
    const concepto=nombre(datos.concepto);
    exigir(CATS_FIJ.includes(datos.categoria),'Elige una categoría.');
    exigir(!S.gastosFijos.some(x=>clave(x.concepto)===clave(concepto) && x.activo!==false &&
      (!x.hasta||x.hasta.slice(0,7)>=mes)),'Ya existe ese concepto. Busca su nombre para actualizarlo.');
    inicial={concepto,categoria:datos.categoria,montoMensual:monto,desde:mes+'-01',
      hasta:'',activo:true,creadoPorUid:por.uid,creadoEn:serverTimestamp()};
  }
  return runTransaction(db,async tx=>{
    const actual=(await tx.get(ref)).data();
    exigir(f?actual && revision(actual)===revision(f) && actual.activo!==false:!actual,conflicto);
    tx.set(ref,{...inicial,cambios:[...(actual?.cambios||[]),evento],revision:revision(actual)+1,
      actualizadoEn:serverTimestamp()},{merge:true});
  });
}

export const opcionesAjustes=[
  ['fondoCajaSugerido','Fondo de caja (Q)',100000],
  ['comisionPct','Comisión de tarjeta (%)',100],
  ['impuestosPct','Impuestos sobre cobros (%)',100],
  ['reservaPct','Reserva (%)',100],
  ['reinversionPct','Reinversión (%)',100],
  ['diasTrabajoMes','Días de trabajo al mes',31,1],
  ['metaReservaMeses','Meta de reserva (meses)',120,1]
];
export const valorCampo=(clave,v)=>clave.endsWith('Pct')?r2(100*v):v;
export async function guardarAjustes(vista,datos) {
  const por=autor();
  const mes=por.fecha.slice(0,7);
  const nuevos={},antes={};
  for(const [k,titulo,max,min] of opcionesAjustes) {
    const n=numero(datos[k],max,min);
    if(min) exigir(Number.isInteger(n),'Usa un número entero en '+titulo+'.');
    nuevos[k]=k.endsWith('Pct')?n/100:n;
    antes[k]=vista[k]??CONFIG_DEFECTO[k];
  }
  exigir(r2(Number(datos.reservaPct)+Number(datos.reinversionPct))<=100,
    'Reserva y reinversión juntas no pueden superar el 100%.');
  exigir(Object.keys(nuevos).some(k=>nuevos[k]!==antes[k]),'No hay cambios para guardar.');
  const ref=doc(db,'config','general');
  return runTransaction(db,async tx=>{
    const actual=(await tx.get(ref)).data()||{};
    exigir((actual.revisionAjustes||0)===(vista.revisionAjustes||0) &&
      Object.keys(antes).every(k=>(actual[k]??CONFIG_DEFECTO[k])===antes[k]),conflicto);
    const historialAjustes=[...(actual.historialAjustes||[]),{...por,mes,antes}];
    tx.set(ref,{...nuevos,historialAjustes,revisionAjustes:historialAjustes.length,
      actualizadoEn:serverTimestamp()},{merge:true});
  });
}

export async function crearServicio(datos) {
  const por=autor();
  const texto=nombre(datos.nombre);
  exigir(CATEGORIAS_SVC.includes(datos.categoria),'Elige una categoría de servicio.');
  exigir(!S.catalogo.some(s=>s.tipo==='Servicio' && clave(s.nombre)===clave(texto)),
    'Ya existe ese servicio en el catálogo.');
  const rapido=datos.tarifa==='fija';
  const precioSugerido=rapido?numero(datos.precio,100000,0.01):0;
  const ref=doc(db,'catalogo',uid('servicio'));
  return runTransaction(db,async tx=>{
    exigir(!(await tx.get(ref)).data(),conflicto);
    tx.set(ref,{tipo:'Servicio',nombre:texto,categoria:datos.categoria,activo:true,
      orden:1000,icono:'otro',rapido,precioSugerido,pideNota:datos.nota==='on',
      creadoPorUid:por.uid,creadoEn:serverTimestamp()});
  });
}

export async function cambiarServicio(s,activo) {
  const por=autor();
  const ref=doc(db,'catalogo',s.id);
  return runTransaction(db,async tx=>{
    const actual=(await tx.get(ref)).data();
    exigir(actual?.tipo==='Servicio' && actual.nombre===s.nombre && actual.activo===s.activo,conflicto);
    tx.set(ref,{activo,modificadoPorUid:por.uid,actualizadoEn:serverTimestamp()},{merge:true});
  });
}
