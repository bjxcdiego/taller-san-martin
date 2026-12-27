// Taller San Martín. Proyecto independiente de Apps Script, sin despliegue web.
const RAIZ='projects/taller-san-martin/databases/(default)/documents';
const ZONA='America/Guatemala';

function solicitar_(ruta,datos) {
  const respuesta=UrlFetchApp.fetch('https://firestore.googleapis.com/v1/'+RAIZ+ruta,{
    method:datos?'post':'get',contentType:'application/json',
    headers:{Authorization:'Bearer '+ScriptApp.getOAuthToken()},
    ...(datos?{payload:JSON.stringify(datos)}:{}),muteHttpExceptions:true,followRedirects:false
  });
  const codigo=respuesta.getResponseCode();
  if(codigo===404 && ruta.startsWith('/cierres/')) return null;
  if(codigo===409 && ruta===':commit' && JSON.parse(respuesta.getContentText()).error.status==='ALREADY_EXISTS')
    return null;
  if(codigo!==200) throw Error('Firestore respondió '+codigo+'. Revisa permisos y conexión.');
  return JSON.parse(respuesta.getContentText());
}

function leer_(v) {
  if('integerValue' in v) return Number(v.integerValue);
  if('doubleValue' in v) return v.doubleValue;
  if('stringValue' in v) return v.stringValue;
  if('booleanValue' in v) return v.booleanValue;
  if(v.arrayValue) return (v.arrayValue.values||[]).map(leer_);
  if(v.mapValue) return campos_(v.mapValue.fields);
  return null;
}
function campos_(obj) {
  const datos={};
  for(const [k,v] of Object.entries(obj||{})) datos[k]=leer_(v);
  return datos;
}
function escribir_(v) {
  if(v===null) return {nullValue:null};
  if(typeof v==='boolean') return {booleanValue:v};
  if(typeof v==='string') return {stringValue:v};
  if(Number.isInteger(v)) return {integerValue:String(v)};
  if(Number.isFinite(v)) return {doubleValue:v};
  if(Array.isArray(v) && v.length===0) return {arrayValue:{values:[]}};
  throw Error('Valor no válido en el cierre.');
}

function calcular_(fecha,config,registros) {
  const centavos=n=>{
    if(typeof n!=='number'||!Number.isFinite(n)||n<0) throw Error('Revisa los importes del día.');
    return Math.round(n*100);
  };
  const fondo=centavos(config.fondoCajaSugerido??100);
  let ingresos=0,gastos=0,retiros=0,traslados=0,actividad=false;
  function pago(dia,medio,monto) {
    if(dia!==fecha) return;
    actividad=true;
    if(medio==='Efectivo') ingresos+=centavos(monto);
  }
  for(const r of registros) {
    if(r.estado==='Anulado') continue;
    if(r.tipo==='Trabajo') {
      if(r.fecha===fecha) actividad=true;
      if(r.abonos?.length && !r.ordenId) {
        for(const a of r.abonos) if(!a.baja) pago(a.fecha,a.pago,a.monto);
      } else if(r.estado==='Pagado') pago(r.fechaPago,r.pago,r.monto);
    } else if(r.fecha===fecha) {
      actividad=true;
      if(r.pago!=='Efectivo') continue;
      if(r.tipo==='Retiro'||r.concepto==='Retiro personal') retiros+=centavos(r.monto);
      else gastos+=centavos(r.monto);
    }
  }
  for(const f of config.fondos||[]) {
    if(f.baja || f.fecha!==fecha || (f.origen!=='Caja' && f.destino!=='Caja')) continue;
    actividad=true;
    traslados+=(f.destino==='Caja'?1:-1)*centavos(f.monto);
  }
  if(!actividad) return null;
  return {fecha,hora:'23:00',perfil:'Cierre automático',automatico:true,creadoPorUid:'sistema-cierre',
    ingresos:ingresos/100,gastos:gastos/100,retiros:retiros/100,traslados:traslados/100,
    fondo:fondo/100,esperado:(fondo+ingresos-gastos-retiros+traslados)/100,
    contado:null,diferencia:null,revision:1,historial:[],anulado:false,motivo:''};
}

// Leer el estado de las 23:00, aunque el disparador se ejecute más tarde.
function corte_(fecha,readTime) {
  const [res]=solicitar_(':batchGet',{readTime,documents:[RAIZ+'/config/general'],
    mask:{fieldPaths:['fondoCajaSugerido','fondos']}});
  const config=res?.found;
  if(!config) throw Error('No se encontró la configuración del taller.');
  const unicos=new Map();
  const campos=['fecha','fechaPago','tipo','pago','estado','monto','concepto','ordenId','abonos'];
  // Los créditos anteriores pueden haber recibido un abono sin liquidarse.
  for(const [campo,valor] of [['fecha',fecha],['fechaPago',fecha],['estado','Por cobrar']]) {
    const filas=solicitar_(':runQuery',{readTime,structuredQuery:{
      from:[{collectionId:'registros'}],select:{fields:campos.map(fieldPath=>({fieldPath}))},
      where:{fieldFilter:{field:{fieldPath:campo},op:'EQUAL',value:{stringValue:valor}}}
    }});
    for(const f of filas) {
      if(f.error) throw Error('Consulta de caja incompleta.');
      if(f.document) unicos.set(f.document.name,campos_(f.document.fields));
    }
  }
  return calcular_(fecha,campos_(config.fields),[...unicos.values()]);
}

function guardarCorte_(fecha,instante) {
  if(solicitar_('/cierres/'+fecha)) return 'existente';
  const corte=corte_(fecha,instante);
  if(!corte) return 'sin movimientos';
  const fields={corteEn:{timestampValue:instante}};
  for(const [k,v] of Object.entries(corte)) fields[k]=escribir_(v);
  // Si otro usuario cerró la caja durante el cálculo, prevalece su recuento.
  const resultado=solicitar_(':commit',{writes:[{
    update:{name:RAIZ+'/cierres/'+fecha,fields},currentDocument:{exists:false},
    updateTransforms:[{fieldPath:'actualizadoEn',setToServerValue:'REQUEST_TIME'}]
  }]});
  return resultado?'guardado':'existente';
}

function cierreNocturno() {
  const ahora=new Date();
  const fecha=Utilities.formatDate(ahora,ZONA,'yyyy-MM-dd');
  const instante=new Date(fecha+'T23:00:00-06:00');
  const retraso=ahora.getTime()-instante.getTime();
  if(retraso<0 || retraso>=3600000) return;
  const bloqueo=LockService.getScriptLock();
  if(!bloqueo.tryLock(2000)) return;
  try {
    const props=PropertiesService.getScriptProperties();
    if(props.getProperty('ultimoCorte')===fecha) return;
    const estado=guardarCorte_(fecha,instante.toISOString());
    props.setProperty('ultimoCorte',fecha);
    console.log(fecha+' · '+estado);
  } finally {
    bloqueo.releaseLock();
  }
}

// No cambia documentos. Comprueba la lectura con la cuenta que ejecutará el disparador.
function probarConexion() {
  const ahora=new Date();
  const fecha=Utilities.formatDate(ahora,ZONA,'yyyy-MM-dd');
  corte_(fecha,new Date(ahora.getTime()-10000).toISOString());
  console.log('Lectura correcta. No se guardó ningún cierre.');
}

function activarCierre() {
  probarConexion();
  const existe=ScriptApp.getProjectTriggers().some(t=>t.getHandlerFunction()==='cierreNocturno');
  if(!existe) ScriptApp.newTrigger('cierreNocturno').timeBased().everyMinutes(1).create();
  console.log('Corte diario a las 23:00 de Guatemala.');
}

function desactivarCierre() {
  for(const t of ScriptApp.getProjectTriggers()) {
    if(t.getHandlerFunction()==='cierreNocturno') ScriptApp.deleteTrigger(t);
  }
}
