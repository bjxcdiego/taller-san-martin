import test from 'node:test';
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { readFileSync } from 'node:fs';
import { gestionaNegocio, puedeEditar, informeMensual } from '../js/negocio.js';
import { hoyISO, RET } from '../js/utils.js';

// No se importa el SDK real ni se abre una conexión de red.
registerHooks({
  load(url, ctx, next) {
    if (!url.endsWith('/js/firebase.js')) return next(url, ctx);
    return { shortCircuit:true, format:'module', source:
      "export const db={},doc=(...args)=>args.slice(1).join('/')||{id:'registro'},collection=doc," +
      "getDoc=async()=>({exists:()=>true,data:()=>globalThis.cuenta}),getDocs=async()=>({empty:true})," +
      "onSnapshot=(ref)=>{globalThis.lecturas.push(ref);return ()=>{}},writeBatch=null," +
      "updateDoc=null,serverTimestamp=()=>123,runTransaction=(_,fn)=>fn(globalThis.tx)," +
      "configIncompleta=false,login=null,logout=null,onAuthChange=fn=>fn(null);" };
  }
});
Object.defineProperty(navigator,'onLine',{value:true,configurable:true});
const { S, CONFIG_DEFECTO: cfg, CATALOGO_INICIAL: catalogo, resumenHoy, cargarUsuarioAutorizado,
  iniciarSincronizacion, reiniciarEstadoSesion } = await import('../js/state.js');
const { renderOperacion, resetFormulario } = await import('../js/operacion.js');
const fecha = '2026-12-10';
const ingreso = (monto, pago='Efectivo', extra={}) => ({
  tipo:'Trabajo', fecha, fechaPago:fecha, estado:'Pagado', pago, monto, ...extra
});
const reporte = (datos, fijos=[], opciones={}) =>
  informeMensual(datos,fijos,{...cfg,...opciones},'2026-12');

test('Se conserva el catálogo activo del libro', () => {
  assert.equal(catalogo.filter(x=>x.activo).length,32);
  assert.deepEqual(catalogo.filter(x=>x.rapido).map(x=>x.precioSugerido),[25,50,80,125,50,125,10,25]);
});
test('El operador no puede editar registros ajenos ni retiros', () => {
  const u={activo:true,uid:'a',rol:'operador'};
  assert.ok(puedeEditar(u,{creadoPorUid:'a',tipo:'Gasto'}));
  assert.ok(!puedeEditar(u,{creadoPorUid:'b',tipo:'Trabajo'}));
  assert.ok(!puedeEditar(u,{creadoPorUid:'a',tipo:'Retiro'}));
  assert.ok(!gestionaNegocio('operador'));
  assert.ok(gestionaNegocio('dueno') && gestionaNegocio('admin'));
});
test('Perfil según la cuenta, consulta de gastos fijos solo para gestión',async()=>{
  for(const rol of ['operador','dueno','admin','sinRol']) {
    reiniciarEstadoSesion();
    globalThis.lecturas=[];
    globalThis.cuenta={rol,nombre:'Usuario de prueba',activo:true};
    const {ok}=await cargarUsuarioAutorizado('uid1');
    if(rol==='sinRol') { assert.equal(ok,false); continue; }
    assert.equal(S.perfil,cuenta.nombre);
    iniciarSincronizacion();
    assert.equal(lecturas.includes('gastos_fijos'),rol!=='operador');
  }
  reiniciarEstadoSesion();
  assert.equal(S.perfil,'');
});
test('Cierre del Excel con fondo de 100, efectivo de 850 y gasto de 75',()=>{
  const hoy=hoyISO();
  S.registros=[200,300,350,150,1200].map((n,i)=>ingreso(n,i<3?'Efectivo':'Tarjeta',{fecha:hoy,fechaPago:hoy}));
  S.registros.push({tipo:'Gasto',monto:75,pago:'Efectivo',fecha:hoy});
  const {r}=resumenHoy();
  assert.equal(r.I,2200);
  assert.equal(r.tj,1350);
  assert.equal(100+r.efI-r.efG-r.efR,875);
});
test('Crédito antiguo cobrado en diciembre y abono no duplican trabajos',()=>{
  const r=reporte([ingreso(100,'Efectivo',{fecha:'2026-11-30'}),ingreso(50,'Efectivo',{clase:'Abono'}),
    ingreso(200,'Pendiente',{estado:'Por cobrar'}),ingreso(25,'Tarjeta',{estado:'Anulado'})]);
  assert.deepEqual([r.trabajos,r.generado,r.cobrado,r.pendiente],[1,200,150,200]);
});
test('Comisiones, gasto vinculado, vigencias, reservas y retiro se descuentan una vez',()=>{
  const r=reporte([ingreso(1000,'Tarjeta',{comision:20}),{fecha,tipo:'Gasto',monto:80,ordenId:'ot'},
    {fecha,tipo:'Retiro',concepto:RET,monto:50}], [{desde:fecha,montoMensual:200},
    {hasta:'2026-11-30',montoMensual:500}],{impuestosPct:0.05});
  assert.deepEqual([r.neta,r.impuestos,r.reserva,r.reinversion,r.disponible],[700,50,65,65,470]);
});
test('Las pérdidas no crean apartados de dinero y los faltantes se indican',()=>{
  const r=reporte([{tipo:'Gasto',fecha,monto:35}]);
  assert.deepEqual([r.neta,r.reserva,r.disponible,r.faltanFijos],[-35,0,0,true]);
});

// Doble mínimo de las entradas y botones para probar los eventos del formulario.
function vista() {
  const nodos = new Map();
  function nodo(id) {
    if(!nodos.has(id)) nodos.set(id, {
      dataset:{},classList:{add(){},remove(){},toggle(){}}, reset(){}, replaceChildren(){},
      addEventListener(evento, fn){this[evento]=fn},focus(){}
    });
    return nodos.get(id);
  }
  return {innerHTML:'',querySelector:nodo,querySelectorAll(selector){
    if(selector==='[data-item-id]')return catalogo.map(x=>{
      const btn=nodo(x.id);btn.dataset.itemId=x.id;return btn;
    });
    return [];
  }};
}
test('Arranque sin sesión y pantallas con datos simulados',async()=>{
  const html=readFileSync(new URL('../index.html',import.meta.url),'utf8');
  const cont=vista();
  globalThis.document={getElementById(id){
    assert.ok(html.includes('id="'+id+'"'),id);
    return cont.querySelector(id);
  }};
  globalThis.window={addEventListener(){}};
  await import('../js/app.js');
  assert.equal(cont.querySelector('view-login').hidden,false);
  S.usuario={rol:'dueno',activo:true,uid:'a'};
  for (const [archivo,fn,titulo] of [['finanzas','renderFinanzas','Finanzas'],
    ['admin','renderAdmin','Administrar'],['ordenes','renderOrdenes','En taller'],
    ['cierres','renderCierres','Caja']]){
    (await import('../js/'+archivo+'.js'))[fn](cont);
    assert.ok(cont.innerHTML.includes('<h1>'+titulo+'</h1>'));
  }
});
test('Dos tarugos y un parche crean un solo registro y un correlativo en una transacción',async()=>{
  globalThis.document={getElementById(){return null}};
  const writes=[];
  globalThis.tx={get:async()=>({data:()=>({seqReg:7})}),set:(ref,v)=>writes.push([ref,v])};
  S.user={uid:'a'};S.perfil='Prueba';S.catalogo=catalogo;
  const cont=vista();
  resetFormulario(false);
  renderOperacion(cont);
  for(const id of ['svc_01','svc_01','svc_02'])cont.querySelector(id).click();
  const guardar=cont.querySelector('#op-guardar').click;
  await Promise.all([guardar(),guardar()]);
  assert.equal(writes.length,2);
  const r=writes[1][1];
  assert.deepEqual([r.correlativo,r.lineas.length,r.monto,r.creadoPorUid],[8,2,100,'a']);
  assert.equal(reporte([{...r,fecha,fechaPago:fecha}]).trabajos,1);
});

test('Transacción simulada de orden con dos teléfonos y pago final', async()=>{
  const {crearOrden, modificarOrden}=await import('../js/orden-datos.js');
  const registros=[];
  const tablas=new Map([['catalogo/svc_01',catalogo[0]]]);
  globalThis.tx={
    get:async path=>({data:()=>tablas.get(path)}),
    set(path,d,opts){
      if(path.id==='registro') registros.push(d);
      tablas.set(path,opts?.merge?{...tablas.get(path),...d}:d);
    }
  };
  S.user={uid:'u1'};
  S.usuario={uid:'u1',rol:'operador',activo:true};
  S.perfil='A';
  S.conectado=true;
  const inicial=await crearOrden({cliente:'Prueba',telefono:'00000000',placa:'P123ABC',motivo:'Revisión'});
  assert.equal(inicial.codigo,'OT-001');
  const detalle=await modificarOrden(inicial,{tipo:'servicio',catalogoId:'svc_01',cantidad:2,precioVisto:25});
  assert.equal(detalle.total,50);
  const abono=await modificarOrden(detalle,{tipo:'cobro',importe:20,pago:'Efectivo'});
  assert.equal(abono.bitacora.at(-1).registroId,'registro');
  S.perfil='B';S.user={uid:'u2'};S.usuario={uid:'u2',rol:'operador',activo:true};
  await assert.rejects(modificarOrden(detalle,{tipo:'cobro',importe:20,pago:'Efectivo'}),/otro dispositivo/);
  assert.equal(registros.length,1);
  const entregada=await modificarOrden(abono,{tipo:'estado',estado:'Entregado'});
  S.registros=registros;S.ordenes=[entregada];
  assert.equal(resumenHoy().r.P,30);
  assert.equal(resumenHoy().r.I,20);
  const pagada=await modificarOrden(entregada,{tipo:'cobro',importe:30,pago:'Efectivo'});
  S.ordenes=[pagada];
  const {r}=resumenHoy();
  assert.deepEqual([r.P,r.efI,r.n],[0,50,1]);
  assert.equal(pagada.saldo,0);
  assert.deepEqual(registros.map(x=>x.creadoPorUid),['u1','u2']);
  assert.deepEqual(registros.map(x=>x.correlativo),[1,2]);
  assert.deepEqual(tablas.get('config/contadores'),{seqReg:2,seqOt:1});
});

const { anularMovimiento, aplicarAnulacion, filaMovimiento } = await import('../js/anulaciones.js');
const { asegurarDatosIniciales } = await import('../js/state.js');
const { movimientosOrdenes, aplicarCambio } = await import('../js/orden-modelo.js');
const responsable={uid:'u1',nombre:'Usuario',perfil:'Usuario',rol:'operador',activo:true,fecha,hora:'13:00'};
const propio={...ingreso(80),creadoPorUid:'u1',concepto:'Parche',id:'reg1'};
function prepararUsuario(rol='operador') {
  reiniciarEstadoSesion();
  S.usuario={...responsable,rol};
  S.user={uid:'u1'};
  S.perfil='Usuario';
  S.conectado=true;
}
function simular(base) {
  const tablas=new Map(Object.entries(base));
  globalThis.tx={
    get:async p=>({data:()=>tablas.get(p),exists:()=>tablas.has(p)}),
    set:(p,d,opts)=>tablas.set(p.id||p,opts?.merge?{...tablas.get(p.id||p),...d}:d)
  };
  return tablas;
}
test('Una cuenta operativa ve instrucciones y el admin puede iniciar desde Registrar',async()=>{
  prepararUsuario();
  const cont=vista();
  renderOperacion(cont);
  assert.match(cont.innerHTML,/Falta preparar el catálogo/);
  assert.doesNotMatch(cont.innerHTML,/id="iniciar"/);
  assert.equal(await asegurarDatosIniciales(),false);
  prepararUsuario('admin');
  renderOperacion(cont);
  assert.match(cont.innerHTML,/id="iniciar"/);
  const tablas=simular({'config/contadores':{seqReg:11,seqOt:2}});
  await asegurarDatosIniciales();
  assert.equal(tablas.get('config/contadores').seqReg,11);
  assert.equal(tablas.get('gastos_fijos/fij_sueldo').concepto,'Sueldos');
  S.catalogo=Array.from(tablas).filter(([k,v])=>k.startsWith('catalogo/')&&v.activo)
    .map(([k,v])=>({...v,id:k.split('/')[1]}));
  assert.equal(S.catalogo.length,32);
  renderOperacion(cont);
  assert.match(cont.innerHTML,/Tarugo vehículo/);
  assert.equal([...tablas.keys()].some(k=>k.startsWith('registros/')),false);
  tablas.get('catalogo/svc_01').precioSugerido=29;
  await asegurarDatosIniciales();
  assert.equal(tablas.get('catalogo/svc_01').precioSugerido,29);
});
test('Se exige motivo y cuenta autorizada y se conserva autor, fecha, estado original y nota',()=>{
  assert.throws(()=>aplicarAnulacion(propio,null,responsable,'  '),/motivo/);
  assert.throws(()=>aplicarAnulacion(propio,null,{...responsable,uid:'u2'},'Prueba'),/no puede/);
  const {cambio}=aplicarAnulacion(propio,null,responsable,'Prueba');
  assert.deepEqual([cambio.estadoAnterior,cambio.anuladoPorUid,cambio.motivoAnulacion,cambio.fechaAnulacion,
    cambio.horaAnulacion],['Pagado','u1','Prueba',fecha,'13:00']);
  const html=filaMovimiento({...propio,...cambio});
  assert.match(html,/Anulado/);
  assert.match(html,/Usuario/);
  assert.match(html,/Prueba/);
  assert.doesNotMatch(html,/data-anular-reg/);
});
test('Trabajos, retiros, gastos y créditos anulados se conservan sin alterar caja ni finanzas',async()=>{
  prepararUsuario('dueno');
  const hoy=hoyISO();
  const filas=[propio,{...propio,tipo:'Gasto',estado:'—'},{...propio,tipo:'Retiro',estado:'—'},
    {...propio,estado:'Por cobrar',pago:'Pendiente'}].map((r,i)=>({...r,id:'r'+i,fecha:hoy,fechaPago:hoy}));
  const tablas=simular(Object.fromEntries(filas.map(r=>['registros/'+r.id,r])));
  for(const r of filas) await anularMovimiento(r,'Prueba');
  S.registros=Array.from(tablas.values());
  const {r,registrosHoy}=resumenHoy();
  assert.equal(registrosHoy.length,4);
  assert.deepEqual([r.I,r.G,r.Rt,r.P,r.n],[0,0,0,0,0]);
  assert.equal(informeMensual(S.registros,[],cfg,hoy.slice(0,7)).generado,0);
});
test('Revertir un abono modifica la orden y el crédito una sola vez, incluso con dos pantallas',async()=>{
  prepararUsuario();
  const pago={...propio,ordenId:'ot',clase:'Abono'};
  const orden={estado:'Entregado',total:100,pagado:100,revision:4,fechaTrabajo:fecha,entrega:fecha};
  const tablas=simular({'registros/reg1':pago,'ordenes/ot':orden});
  const actual=await anularMovimiento(pago,'Duplicado');
  assert.deepEqual([actual.pagado,actual.saldo,actual.revision],[20,80,5]);
  assert.equal(movimientosOrdenes([actual]).at(-1).monto,80);
  assert.equal(actual.bitacora[0].registroId,'reg1');
  assert.equal(tablas.get('registros/reg1').estado,'Anulado');
  await assert.rejects(anularMovimiento(pago,'Repetido'),/cambió/);
  assert.equal(tablas.get('ordenes/ot').saldo,80);
});
test('Anular un gasto vinculado deja rastro y no altera cobros del vehículo',()=>{
  const gasto={...propio,tipo:'Gasto',ordenId:'ot',estado:'—'};
  const {ajuste}=aplicarAnulacion(gasto,{pagado:90},responsable,'Error');
  assert.equal(ajuste.pagado,undefined);
  assert.equal(ajuste.bitacora.length,1);
});
test('Una entrega de prueba se cancela solo por gestión sin pagos y conserva su historial',()=>{
  const o={id:'ot',creadoPorUid:'u1',estado:'Entregado',total:50,pagado:0,fechaTrabajo:fecha};
  const cancelar={tipo:'estado',estado:'Cancelada',motivo:'Prueba'};
  assert.throws(()=>aplicarCambio(o,cancelar,responsable),/cerrada/);
  const {orden}=aplicarCambio(o,cancelar,{...responsable,rol:'admin'});
  assert.equal(orden.cancelacion.motivo,'Prueba');
  assert.equal(orden.cancelacion.estadoAnterior,'Entregado');
  assert.equal(orden.saldo,0);
  assert.deepEqual(movimientosOrdenes([orden]),[]);
});

const {guardarTarifas}=await import('../js/tarifas.js');
const {cobrarFiado}=await import('../js/fiados.js');
const {filtrarRegistros}=await import('../js/registros.js');
const {efectivoDia,guardarCierre}=await import('../js/arqueo.js');
const {actividadMensual}=await import('../js/negocio.js');
test('Todos los módulos comparten versión en GitHub Pages',async()=>{
  const {readdirSync}=await import('node:fs');
  const html=readFileSync(new URL('../index.html',import.meta.url),'utf8');
  const version=html.match(/Versión ([\d.]+(?:-[a-z0-9.-]+)?)/)[1];
  const {imports}=JSON.parse(html.split('type="importmap">')[1].split('</script>')[0]);
  for(const file of readdirSync(new URL('../js/',import.meta.url))) {
    const base='./js/'+file;
    assert.equal(imports[base],base+'?v='+version);
  }
});
test('Tarifas de dueño y administrador, con control de cambios y comprobación de perfil',async()=>{
  const precios=[{id:'svc_01',original:25,precio:27.50}];
  const datos=simular({'catalogo/svc_01':catalogo[0]});
  prepararUsuario();
  await assert.rejects(guardarTarifas(precios),/dueño/);
  prepararUsuario('dueno');
  await guardarTarifas(precios);
  assert.deepEqual(datos.get('catalogo/svc_01'),{...catalogo[0],precioSugerido:27.5});
  prepararUsuario('admin');
  await assert.rejects(guardarTarifas(precios),/otro dispositivo/);
  await assert.rejects(guardarTarifas([{...precios[0],precio:0}]),/precios/);
  await guardarTarifas([{...precios[0],original:27.50,precio:30}]);
  assert.equal(datos.get('catalogo/svc_01').precioSugerido,30);
});
test('La búsqueda incluye placa, nota, orden y filtros combinados',()=>{
  const a={...propio,perfil:'Efraín',placa:'P 123ABC',nota:'Inspección',ordenId:'o'};
  const b={...a,estado:'Anulado',perfil:'Pancho'};
  const ordenes=new Map([['o',{codigo:'OT-055'}]]);
  for(const buscar of ['p123abc','inspeccion','OT055','efrain']) {
    const filas=filtrarRegistros([a,b],{buscar,desde:fecha,hasta:fecha,tipo:'Trabajo',estado:'Pagado',
      perfil:'Efraín',pago:'Efectivo'},ordenes);
    assert.deepEqual(filas,[a]);
  }
  assert.deepEqual(filtrarRegistros([a,b],{estado:'Anulado'}),[b]);
  assert.deepEqual(filtrarRegistros([a,b],{hasta:'2024-12-31'}),[]);
});
const deuda={...propio,estado:'Por cobrar',pago:'Pendiente',fechaPago:'',fecha:'2020-01-05',creadoPorUid:'otro'};
test('Cobrar un crédito anterior cambia solo el registro pendiente y no duplica el trabajo',async()=>{
  prepararUsuario();
  const tablas=simular({'registros/reg1':deuda,'config/general':{comisionPct:0.03}});
  await assert.rejects(cobrarFiado(deuda,'Efectivo'),/crédito/);
  prepararUsuario('dueno');
  await assert.rejects(cobrarFiado({...deuda,ordenId:'ot'},'Tarjeta'),/crédito/);
  await cobrarFiado(deuda,'Tarjeta');
  await assert.rejects(cobrarFiado(deuda,'Tarjeta'),/ya se cobró/);
  const pagado=tablas.get('registros/reg1');
  assert.deepEqual([pagado.fecha,pagado.fechaPago,pagado.cobradoPorUid,pagado.comision],['2020-01-05',hoyISO(),'u1',2.4]);
  S.registros=[pagado];
  const {r,registrosHoy}=resumenHoy();
  assert.deepEqual([r.n,r.P,r.late,r.tj,registrosHoy.length],[0,0,80,80,1]);
  await anularMovimiento(pagado,'Ejemplo de prueba');
  S.registros=[tablas.get('registros/reg1')];
  assert.equal(resumenHoy().r.I,0);
});
test('Las gráficas cuadran con caja, distinguen servicios de abonos y excluyen anulaciones',()=>{
  const lista=[ingreso(100,'Tarjeta',{lineas:[{concepto:'Tarugo',cantidad:2},{concepto:'Aro',cantidad:1}]}),
    ingreso(40,'Efectivo',{fecha:'2026-10-01',clase:'Abono',ordenId:'o'}),ingreso(30,'Tarjeta',{estado:'Anulado'}),
    {tipo:'Gasto',fecha,monto:20,concepto:'Material'},{tipo:'Gasto',fecha,monto:5,concepto:RET}];
  const ordenes=[{id:'o',estado:'Listo',fechaTrabajo:fecha,items:[{concepto:'Tarugo',cantidad:3},{anulado:true,concepto:'Otro'}]}];
  const a=actividadMensual(lista,ordenes,'2026-12');
  assert.deepEqual(a.dias[9],{dia:10,cobros:140,gastos:20});
  assert.deepEqual(a.servicios,[['Tarugo',5],['Aro',1]]);
  assert.deepEqual(a.pagos,[['Tarjeta',100],['Efectivo',40]]);
  assert.equal(a.dias.reduce((s,x)=>s+x.cobros,0),reporte(lista).cobrado);
  assert.equal(a.dias.reduce((s,x)=>s+x.gastos,0),reporte(lista).gastos);
  assert.equal(actividadMensual([],[],'2028-02').dias.length,29);
});
test('Cierre con fondo real, corrección, anulación y nueva versión sin perder el recuento anterior',async()=>{
  prepararUsuario();
  const fecha=hoyISO();
  const efectivo={fecha,tipo:'Gasto',pago:'Efectivo',monto:5.75};
  S.registros=[efectivo,{...efectivo,tipo:'Retiro',monto:10},{...efectivo,estado:'Anulado'},
    {...propio,fechaPago:fecha,monto:75.75},{...propio,fechaPago:fecha,pago:'Tarjeta'}];
  const vista={fecha,revision:0,...efectivoDia(fecha)};
  const ruta='cierres/'+fecha;
  const tablas=simular({});
  const datos={fondo:80,contado:139};
  await guardarCierre(vista,datos);
  const c=tablas.get(ruta);
  assert.deepEqual([c.esperado,c.contado,c.diferencia,c.revision],[140,139,-1,1]);
  await assert.rejects(guardarCierre(vista,datos),/cambió/);
  await assert.rejects(guardarCierre(c,datos),/motivo/);
  await guardarCierre(c,{...datos,contado:140,motivo:'Segundo conteo'});
  const corregido=tablas.get(ruta);
  assert.equal(corregido.historial[0].contado,139);
  assert.equal(corregido.diferencia,0);
  await guardarCierre(corregido,{motivo:'Prueba'},true);
  const baja=tablas.get(ruta);
  assert.equal(baja.anulado,true);
  assert.equal(baja.anulacion.motivo,'Prueba');
  await guardarCierre(baja,datos);
  assert.equal(tablas.get(ruta).historial[1].anulado,true);
  assert.equal(tablas.size,1);
});
test('Un movimiento nuevo o una diferencia de sincronización detienen el cierre',async()=>{
  prepararUsuario('dueno');
  const fecha=hoyISO();
  const vista={fecha,revision:0,...efectivoDia(fecha)};
  const tablas=simular({});
  S.registros=[{...propio,fechaPago:fecha}];
  await assert.rejects(guardarCierre(vista,{fondo:0,contado:0}),/nuevos/);
  S.registros=[];
  tablas.set('config/contadores',{seqReg:3});
  await assert.rejects(guardarCierre(vista,{fondo:0,contado:0}),/nuevos/);
  assert.equal(tablas.size,1);
});

const {guardarCosto,guardarAjustes,opcionesAjustes,valorCampo,crearServicio,cambiarServicio}
  =await import('../js/gestion-datos.js');
const {costoMes,ajustesMes,mesActual,desplazar}=await import('../js/periodos.js');
const {resumenAnual}=await import('../js/anual.js');
const mesesFijo={concepto:'Luz',categoria:'Servicios',montoMensual:100,desde:'2026-01-01',cambios:[
  {mes:'2026-04',accion:'mensual',monto:140},{mes:'2026-03',accion:'mensual',monto:110},
  {mes:'2026-04',accion:'real',monto:121.05},{mes:'2026-05',accion:'real',monto:0},
  {mes:'2026-06',accion:'pausar'},{mes:'2026-08',accion:'mensual',monto:130}
]};
test('Costos históricos, importes reales, pausa y reactivación',()=>{
  assert.equal(costoMes(mesesFijo,'2025-12'),null);
  assert.deepEqual(Array.from({length:9},(_,i)=>costoMes(mesesFijo,'2026-0'+(i+1)).importe),
    [100,100,110,121.05,0,0,0,130,130]);
  assert.equal(costoMes(mesesFijo,'2026-05').pendiente,false);
  assert.equal(costoMes({...mesesFijo,cambios:[...mesesFijo.cambios,{mes:'2026-04',accion:'quitar'}]},'2026-04').importe,140);
  assert.equal(costoMes({montoMensual:0},'2026-04').pendiente,true);
  assert.equal(costoMes({montoMensual:0,cambios:[{mes:'2026-04',accion:'mensual',monto:0}]},'2026-04').pendiente,false);
});
test('El informe anual solo suma meses transcurridos y respeta el pago de créditos y anulaciones',()=>{
  const reg=[ingreso(250,'Tarjeta',{fecha:'2025-12-30',fechaPago:'2026-03-18',comision:5}),
    ingreso(500,'Efectivo',{fecha:'2026-04-01',fechaPago:'2026-04-01',estado:'Anulado'}),
    {fecha:'2026-03-15',tipo:'Gasto',monto:75}];
  const {meses,total}=resumenAnual(reg,[mesesFijo],cfg,2026,'2026-04');
  assert.equal(meses.length,4);
  assert.deepEqual([total.cobrado,total.costos,total.comisiones,total.neta,total.trabajos],[250,431.05,5,-261.05,0]);
});
test('Cada sueldo conserva autor y revisiones, también ante dos sesiones simultáneas',async()=>{
  prepararUsuario('dueno');
  const tablas=simular({});
  const datos={concepto:'Ayudante',categoria:'Sueldos',monto:'1234.56'};
  await guardarCosto(null,mesActual(),datos);
  const [ref,f]=[...tablas.entries()][0];
  assert.equal(f.cambios[0].uid,S.user.uid);
  const vista={...f,id:ref.split('/')[1]};
  await guardarCosto(vista,mesActual(),{accion:'real',monto:'1350'});
  await assert.rejects(guardarCosto(vista,mesActual(),{accion:'real',monto:'1450'}),/dispositivo/);
  assert.equal(costoMes(tablas.get(ref),mesActual()).importe,1350);
  assert.equal(costoMes(tablas.get(ref),desplazar(mesActual(),1)).importe,1234.56);
  assert.equal(tablas.size,1);
});
test('Los ajustes conservan la historia mensual y las opciones técnicas',async()=>{
  prepararUsuario('dueno');
  const tablas=simular({'config/general':cfg});
  const campos=Object.fromEntries(opcionesAjustes.map(([k])=>[k,valorCampo(k,cfg[k])]));
  await assert.rejects(guardarAjustes(cfg,{...campos,reservaPct:95}),/100%/);
  await assert.rejects(guardarAjustes(cfg,{...campos,diasTrabajoMes:1.5}),/entero/);
  await guardarAjustes(cfg,{...campos,reservaPct:25,comisionPct:3.25});
  const antes=desplazar(mesActual(),-1);
  const actual=tablas.get('config/general');
  assert.equal(ajustesMes(actual,antes).reservaPct,0.10);
  assert.equal(ajustesMes(actual,mesActual()).reservaPct,0.25);
  assert.equal(actual.diasAtrasados,cfg.diasAtrasados);
  await guardarAjustes(actual,{...campos,reservaPct:15});
  const ultima=tablas.get('config/general');
  assert.equal(ajustesMes(ultima,antes).reservaPct,0.10);
  assert.equal(ultima.reservaPct,0.15);
  await assert.rejects(guardarAjustes(cfg,{...campos,reservaPct:17}),/dispositivo/);
});
test('El catálogo permite agregar, pausar y reactivar un servicio sin borrarlo',async()=>{
  prepararUsuario('dueno');
  const tablas=simular({});
  await crearServicio({nombre:'Balanceo especial',categoria:'Pinchazos',tarifa:'fija',precio:'27.50'});
  const [ref,item]=[...tablas.entries()][0],id=ref.split('/')[1];
  assert.equal(item.precioSugerido,27.5);
  await cambiarServicio({...item,id},false);
  assert.equal(tablas.get(ref).activo,false);
  await cambiarServicio({...tablas.get(ref),id},true);
  assert.equal(tablas.get(ref).activo,true);
  assert.equal(tablas.size,1);
});
test('El operador no administra gastos fijos, ajustes ni servicios desde la aplicación',async()=>{
  prepararUsuario();
  for (const accion of [guardarCosto,guardarAjustes,crearServicio,cambiarServicio])
    await assert.rejects(accion(),/administrador/);
});
test('Sueldos antiguos sin categoría se desglosan sin modificar documentos',()=>{
  const original={concepto:'Sueldo del tío',montoMensual:300};
  assert.equal(costoMes(original,mesActual()).categoria,'Sueldos');
  assert.equal(costoMes(original,mesActual()).concepto,'Sueldos');
  assert.equal(original.categoria,undefined);
  assert.equal(original.concepto,'Sueldo del tío');
});

const {anularAbono}=await import('../js/fiados.js');
const {corregir}=await import('../js/correcciones.js');
const {pagarFijo,moverFondos}=await import('../js/gestion-datos.js');
const {saldoFiado,flujoMes,produccion,estimacion}=await import('../js/flujos.js');

test('Varios abonos en dos meses y medios distintos dejan una sola venta',async()=>{
  prepararUsuario('dueno');
  const anterior=desplazar(mesActual(),-1);
  const d={...deuda,fecha:anterior+'-03',abonos:[
    {id:'a',fecha:anterior+'-04',pago:'Tarjeta',comision:0.6,monto:20}]};
  const t=simular({'registros/reg1':d,'config/general':{comisionPct:.03}});
  const actual=()=>t.get('registros/reg1');
  await assert.rejects(cobrarFiado(d,'Efectivo',60.01),/saldo/);
  await cobrarFiado(d,'Efectivo',25.35);
  const parcial=actual();
  await assert.rejects(cobrarFiado(d,'Efectivo',5),/cambió/);
  await assert.rejects(anularMovimiento(d,'duplicado'),/cambió/);
  S.registros=[parcial];
  assert.deepEqual([resumenHoy().r.I,resumenHoy().r.P,resumenHoy().r.n],[25.35,34.65,0]);
  await cobrarFiado(parcial,'Tarjeta');
  const fin=actual();
  const antes=informeMensual([fin],[],cfg,anterior),hoy=informeMensual([fin],[],cfg,mesActual());
  assert.deepEqual([antes.generado,antes.cobrado,antes.comisiones,antes.trabajos],[80,20,.6,1]);
  assert.deepEqual([hoy.generado,hoy.cobrado,hoy.comisiones,hoy.trabajos],[0,60,1.04,0]);
  assert.deepEqual(actividadMensual([fin],[],mesActual()).pagos,[['Tarjeta',34.65],['Efectivo',25.35]]);
  assert.equal(efectivoDia(hoyISO(),[fin]).ingresos,25.35);
  assert.equal(flujoMes([fin],[],mesActual()).movimiento.Banco,33.61);
  await anularAbono(fin,fin.abonos[1].id,'Prueba');
  assert.equal(saldoFiado(actual()),25.35);
  assert.equal(actual().abonos[1].baja.motivo,'Prueba');
  assert.equal(efectivoDia(hoyISO(),[actual()]).ingresos,0);
  await assert.rejects(anularAbono(fin,'a','Otra sesión'),/cambió/);
  await anularMovimiento(actual(),'Prueba');
  assert.equal(informeMensual([actual()],[],cfg,anterior).cobrado,0);
});
test('Una factura del mes pasado pagada hoy afecta caja sin duplicar gastos',async()=>{
  prepararUsuario('admin');
  const mes=desplazar(mesActual(),-1);
  const fijo={id:'f1',concepto:'Renta',montoMensual:300,cambios:[{mes,accion:'real',monto:310}]};
  const t=simular({'gastos_fijos/f1':fijo});
  const datos={monto:311.5,pago:'Efectivo'};
  await pagarFijo(fijo,mes,datos);
  await assert.rejects(pagarFijo(fijo,mes,datos),/dispositivo/);
  const vista=costoMes(t.get('gastos_fijos/f1'),mes);
  const pago=()=>t.get('registros/'+vista.pagoMes.id);
  assert.equal(vista.importe,311.5);
  assert.equal(efectivoDia(hoyISO(),[pago()]).gastos,311.5);
  const actual=informeMensual([pago()],[vista],cfg,mesActual());
  assert.deepEqual([actual.gastos,actual.costos,actual.neta],[0,300,-300]);
  assert.equal(actividadMensual([pago()],[],mesActual()).gastos.length,0);
  assert.equal(flujoMes([pago()],[],mesActual()).movimiento.Caja,-311.5);
  await assert.rejects(anularMovimiento({...pago(),id:vista.pagoMes.id},'Prueba'),/disponible/);
  await assert.rejects(guardarCosto(vista,mes,{accion:'pausar'}),/pago/);
  await pagarFijo(vista,mes,{nota:'Prueba'},true);
  assert.equal(pago().estado,'Anulado');
  assert.equal(costoMes(t.get('gastos_fijos/f1'),mes).importe,310);
  assert.equal(efectivoDia(hoyISO(),[pago()]).gastos,0);
});
test('Trasladar y anular fondos conserva el historial, el cierre y la ganancia',async()=>{
  prepararUsuario('admin');
  const t=simular({});
  const actual=()=>t.get('config/general');
  const aporte={origen:'Aporte',destino:'Caja',monto:100};
  await moverFondos({},aporte);
  await assert.rejects(moverFondos({},aporte),/dispositivo/);
  await moverFondos(actual(),{origen:'Caja',destino:'Reserva',monto:60});
  await moverFondos(actual(),{origen:'Reserva',destino:'Banco',monto:25});
  const eventos=actual().fondos;
  assert.deepEqual(flujoMes([],eventos,mesActual()).movimiento,{Caja:40,Banco:25,Reserva:35,Reinversión:0});
  await assert.rejects(moverFondos(actual(),{nota:'prueba'},eventos[1].id),/insuficiente/);
  S.config={...cfg,...actual()};
  const vista={fecha:hoyISO(),revision:0,...efectivoDia(hoyISO())};
  await guardarCierre(vista,{contado:140,fondo:100});
  assert.equal(t.get('cierres/'+hoyISO()).diferencia,0);
  assert.equal(informeMensual([],[],S.config,mesActual()).neta,0);
  await moverFondos(actual(),{nota:'Corrección'},eventos[2].id);
  assert.equal(flujoMes([],actual().fondos,mesActual()).total.Reserva,60);
});
test('El operador no paga fijos, mueve fondos ni modifica registros de otro perfil',async()=>{
  prepararUsuario();
  await assert.rejects(pagarFijo({},mesActual(),{}),/cuenta/);
  await assert.rejects(moverFondos({},{}),/cuenta/);
  await assert.rejects(corregir(deuda,{motivo:'Prueba'}),/cuenta/);
});
test('Edición de registro mixto conserva el precio fijo, los valores anteriores y la comisión',async()=>{
  prepararUsuario();
  const r={...propio,lineas:[{catalogoId:'f',monto:25},{catalogoId:'v',monto:55}]};
  const t=simular({'registros/reg1':r,'catalogo/f':{rapido:true},'catalogo/v':{rapido:false},
    'config/general':{comisionPct:.03}});
  await assert.rejects(corregir(r,{precio0:30,motivo:'Prueba'}),/tarifa/);
  await corregir(r,{precio1:75,pago:'Tarjeta',placa:'p123abc',motivo:'Importe incorrecto'});
  const nuevo=t.get('registros/reg1');
  assert.deepEqual([nuevo.monto,nuevo.comision,nuevo.placa,nuevo.correcciones[0].antes.monto],[100,3,'P 123ABC',80]);
  await assert.rejects(corregir(r,{nota:'Otro',motivo:'Nuevo'}),/cambió/);
  t.set('config/general',{comisionPct:.09});
  await corregir(nuevo,{precio1:175,motivo:'Nueva revisión'});
  assert.equal(t.get('registros/reg1').comision,6);
});
test('Proyección diaria, meta y equilibrio respetan costos mensuales y años bisiestos',()=>{
  const r={cobrado:1000,gastos:180,comisiones:20,costos:400};
  assert.deepEqual(estimacion(r,'2028-02','2028-02-10',25),{cobrado:2900,neta:1920,equilibrio:500,meta:20});
  assert.equal(estimacion({...r,cobrado:0},'2028-02','2028-02-10',25).meta,null);
});
test('Importes de servicios excluyen abonos y gastos anulados',()=>{
  const ot={id:'x',codigo:'OT1',fechaTrabajo:fecha,total:150,items:[{concepto:'Parche',monto:150}]};
  const costo={tipo:'Gasto',ordenId:'x',monto:25};
  const p=produccion([propio,{...propio,ordenId:'x'},costo,{...costo,estado:'Anulado'}],[ot],'2026-12');
  assert.deepEqual(p.importes,[['Parche',230]]);
  assert.equal(p.margenes[0].margen,125);
});

test('Un traslado de caja todavía sin sincronizar impide guardar un conteo obsoleto',async()=>{
  prepararUsuario('admin');
  const fecha=hoyISO();
  const vista={fecha,revision:0,...efectivoDia(fecha)};
  const t=simular({'config/general':{fondos:[{fecha,origen:'Caja',destino:'Reserva',monto:50}]}});
  await assert.rejects(guardarCierre(vista,{contado:100,fondo:100}),/nuevos/);
  assert.equal(t.has('cierres/'+fecha),false);
});

test('El libro concilia el efectivo, el banco y los fondos sin sumar traslados a los cobros',async()=>{
  const {libroMes,variacion,cuentas}=await import('../js/flujos.js');
  const datos=[ingreso(100),ingreso(200,'Tarjeta',{comision:6}),ingreso(20,'Efectivo',{estado:'Anulado'}),
    {...deuda,fecha:'2026-11-14',abonos:[{fecha,monto:15,pago:'Transferencia',perfil:'Responsable',hora:'08:00'},
      {fecha,monto:60,pago:'Efectivo',baja:{motivo:'Error'}}]},
    {tipo:'Gasto',fecha,pago:'Efectivo',monto:22.35},
    {tipo:'Retiro',fecha,pago:'Transferencia',monto:9},
    {tipo:'Gasto',fecha,pago:'Transferencia',fijoId:'f',monto:50}];
  const eventos=[{fecha,origen:'Aporte',destino:'Caja',monto:40},
    {fecha,origen:'Caja',destino:'Reserva',monto:12.15},
    {fecha,origen:'Banco',destino:'Reinversión',monto:25},
    {fecha,origen:'Banco',destino:'Caja',monto:300,baja:{}}];
  const filas=libroMes(datos,eventos,'2026-12');
  assert.equal(filas.length,9);
  const resumen=flujoMes(datos,eventos,'2026-12');
  assert.deepEqual(resumen.movimiento,{Caja:105.5,Banco:125,Reserva:12.15,Reinversión:25});
  assert.equal(filas.filter(x=>x.tipo==='Cobro').reduce((s,f)=>s+f.monto,0),reporte(datos).cobrado);
  assert.equal(filas.find(x=>x.monto===15).perfil,'Responsable');
  for(const f of filas.filter(x=>x.tipo==='Traslado')) assert.equal(cuentas.reduce((n,c)=>n+variacion(f,c),0),0);
  assert.equal(libroMes(datos,eventos,'2026-11').length,0);
});
test('Los rangos de Registros respetan cambios de año y febrero bisiesto',async()=>{
  const {rangosRapidos}=await import('../js/registros.js');
  assert.deepEqual(rangosRapidos('2026-01-15').at(-1),['Mes anterior','2025-12-01','2025-12-31']);
  assert.deepEqual(rangosRapidos('2028-03-01').at(-1),['Mes anterior','2028-02-01','2028-02-29']);
});
test('La búsqueda de servicios entiende acentos, categorías y palabras en distinto orden',async()=>{
  const {opcionesServicio}=await import('../js/buscador.js');
  const resultado=opcionesServicio(catalogo,'frenos mecanica');
  assert.match(resultado,/Revisión y frenos/);
  assert.doesNotMatch(resultado,/Tarugo/);
  assert.match(opcionesServicio([{...catalogo[0],activo:false}],'tarugo'),/Sin coincidencias/);
});
test('Quitar el último servicio conserva el resto del cobro',async()=>{
  prepararUsuario('dueno');
  S.catalogo=catalogo;
  const t=simular({});
  const cont=vista();
  resetFormulario(false);
  renderOperacion(cont);
  for(const id of ['svc_01','svc_01','svc_02']) cont.querySelector(id).click();
  cont.querySelector('#op-limpiar').click();
  await cont.querySelector('#op-guardar').click();
  const r=t.get('registro');
  assert.deepEqual([r.monto,r.lineas.length,r.lineas[0].cantidad],[50,1,2]);
});
test('La evolución anual representa pérdidas bajo cero y resuelve series vacías',async()=>{
  const {tendencia}=await import('../js/anual.js');
  const meses=[{nombre:'Enero',mes:'2026-01',neta:-100},{nombre:'Febrero',mes:'2026-02',neta:300}];
  const html=tendencia(meses,'neta');
  assert.match(html,/--eje:25%/);
  assert.match(html,/negativo.*bottom:0%;height:25%/);
  assert.doesNotMatch(tendencia([{...meses[0],neta:0}],'neta'),/NaN|Infinity/);
});

const { confirmarPendiente, validarLocal }=await import('../js/pendientes.js');
const { copiaTaller }=await import('../js/admin.js');
function simularCola() {
  prepararUsuario();
  const s=catalogo.find(c=>c.rapido);
  const l={catalogoId:s.id,fija:true,cantidad:1,monto:s.precioSugerido,concepto:s.nombre};
  const registro=ingreso(l.monto,'Efectivo',{creadoPorUid:'u1',perfil:'Usuario',lineas:[l],concepto:s.nombre});
  const p={id:'abc',uid:'u1',registro};
  const tablas=simular({'usuarios/u1':responsable,['catalogo/'+s.id]:s,'config/contadores':{seqReg:9,seqOt:5}});
  return {s,p,tablas};
}
test('El reintento de un envío confirmado conserva el número y los cambios posteriores',async()=>{
  const {p,tablas}=simularCola();
  assert.equal(await confirmarPendiente(p),'creado');
  const r=tablas.get('registros/abc');
  assert.equal(r.fecha,fecha);
  assert.equal(r.correlativo,10);
  r.nota='Corregido';
  assert.equal(await confirmarPendiente(p),'existente');
  assert.deepEqual(tablas.get('config/contadores'),{seqReg:10,seqOt:5});
  assert.equal(tablas.get('registros/abc').nota,'Corregido');
});
test('Pendientes bloquea retiros, cuentas distintas e inactivas',async()=>{
  const {p,tablas}=simularCola();
  assert.throws(()=>validarLocal({...p.registro,tipo:'Retiro'},p.uid));
  assert.throws(()=>validarLocal({...p.registro,monto:0},p.uid));
  S.user.uid='u2';
  await assert.rejects(confirmarPendiente(p),/cuenta original/);
  S.user.uid='u1';
  tablas.set('usuarios/u1',{...responsable,activo:false});
  await assert.rejects(confirmarPendiente(p),/acceso/);
  assert.equal(tablas.get('config/contadores').seqReg,9);
});
test('Una tarifa distinta requiere revisión y admite anulación con motivo',async()=>{
  const {p,s,tablas}=simularCola();
  tablas.set('catalogo/'+s.id,{...s,precioSugerido:300});
  await assert.rejects(confirmarPendiente(p),/tarifa/);
  assert.equal(tablas.has('registros/abc'),false);
  await confirmarPendiente({...p,baja:{fecha,hora:'15:00',motivo:'Prueba'}});
  const r=tablas.get('registros/abc');
  assert.deepEqual([r.estado,r.estadoAnterior,r.motivoAnulacion,r.anuladoPorUid],['Anulado','Pagado','Prueba','u1']);
  assert.equal(reporte([r]).cobrado,0);
});
test('Un gasto guardado sin conexión comprueba de nuevo la orden vinculada',async()=>{
  const {p,tablas}=simularCola();
  const g=catalogo.find(c=>c.tipo==='Gasto' && !c.pideNota && c.nombre!==RET);
  tablas.set('catalogo/'+g.id,g);
  Object.assign(p.registro,{tipo:'Gasto',ordenId:'ot',estado:'—',concepto:g.nombre});
  Object.assign(p.registro.lineas[0],{catalogoId:g.id,concepto:g.nombre,fija:false});
  tablas.set('ordenes/ot',{estado:'Entregado'});
  await assert.rejects(confirmarPendiente(p),/cerrada/);
  tablas.set('ordenes/ot',{estado:'En proceso'});
  assert.equal(await confirmarPendiente(p),'creado');
});
test('La copia excluye la sesión, los perfiles y la cola local, y requiere administrador',()=>{
  for(const rol of ['operador','dueno','admin']) {
    prepararUsuario(rol);
    S.cargado=true;
    if(rol!=='admin') { assert.throws(copiaTaller); continue; }
    assert.deepEqual(Object.keys(copiaTaller()),['formato','fecha','config','catalogo','gastosFijos','registros','ordenes','cierres']);
    S.pendientes=[{}];
    assert.throws(copiaTaller);
    S.pendientes=[];
    S.conectado=false;
    assert.throws(copiaTaller);
  }
  reiniciarEstadoSesion();
});
test('Los recursos de instalación corresponden a la versión de la página',()=>{
  const leer=r=>readFileSync(new URL('../'+r,import.meta.url),'utf8');
  const sw=leer('sw.js');
  const html=leer('index.html');
  const locales=JSON.parse(sw.split('const locales=')[1].split('.map(url)')[0]);
  for(const [,ruta] of html.matchAll(/"([.][/](?:js|css)[/][^"]+[?]v=[^"]+)"/g)) assert.ok(locales.includes(ruta),ruta);
  for(const ruta of locales) assert.ok(leer(ruta.split('?')[0]).length>0);
  for(const icono of JSON.parse(leer('app.webmanifest')).icons) assert.ok(locales.includes(icono.src));
});

const {conSecuencia}=await import('../js/secuencia.js');
test('Relee el contador solo si falla una escritura que reservó número',async()=>{
  prepararUsuario();
  let numero=15,intentos=0;
  globalThis.tx={
    get:async()=>({data:()=>({seqReg:numero})}),
    set(_,d){
      intentos++;
      if(intentos===1) {
        numero++;
        throw Object.assign(new Error('Colisión'),{code:'permission-denied'});
      }
      numero=d.seqReg;
    }
  };
  assert.equal(await conSecuencia('seqReg',(_,siguiente)=>siguiente()),17);
  assert.equal(intentos,2);
});
test('Un rechazo de permisos con contador sin cambios no se reintenta',async()=>{
  prepararUsuario();
  let intentos=0;
  const rechazo=Object.assign(new Error('Sin permiso'),{code:'permission-denied'});
  globalThis.tx={
    get:async()=>({data:()=>({seqReg:8,seqOt:4})}),
    set(){intentos++;throw rechazo;}
  };
  await assert.rejects(conSecuencia('seqOt',(_,siguiente)=>siguiente()),e=>e===rechazo);
  assert.equal(intentos,1);
});
test('El reintento se detiene si se cambia de cuenta o persiste la colisión',async()=>{
  for(const cambio of [true,false]) {
    prepararUsuario();
    let intentos=0;
    const rechazo=Object.assign(new Error('Colisión'),{code:'permission-denied'});
    globalThis.tx={
      get:async()=>({data:()=>({seqReg:intentos})}),
      set(){intentos++;if(cambio) S.user={uid:'otro'};throw rechazo;}
    };
    await assert.rejects(conSecuencia('seqReg',(_,siguiente)=>siguiente()),e=>e===rechazo);
    assert.equal(intentos,cambio?1:3);
  }
});

const {partidasMes,tarjetasMes,abrirTotal}=await import('../js/detalle-mes.js');
test('Las cifras del detalle mensual coinciden con el informe, incluidos abonos y comisiones',()=>{
  const datos=[
    ingreso(500,'Tarjeta',{comision:15}),
    ingreso(350,'Pendiente',{fecha:'2026-11-02',estado:'Por cobrar',abonos:[
      {monto:30,fecha,pago:'Tarjeta',comision:0.90},{monto:90,fecha,pago:'Efectivo',baja:{}},
      {monto:80,fecha:'2026-11-05',pago:'Efectivo'}]}),
    ingreso(200,'Tarjeta',{comision:5,estado:'Anulado'}),
    {fecha,tipo:'Gasto',monto:40,estado:'—',ordenId:'ot'},
    {fecha,tipo:'Retiro',monto:50},
    {fecha,tipo:'Gasto',monto:300,fijoId:'f1',mesCosto:'2026-11'},
    {fecha,tipo:'Gasto',monto:80,estado:'Anulado'}];
  const fijos=[{desde:'2026-11-01',montoMensual:175,concepto:'Luz'}];
  const r=reporte(datos,fijos);
  const detalle=k=>partidasMes(k,'2026-12',datos,fijos.map(f=>({...f,importe:175})));
  for(const k of ['cobrado','gastos','costos','comisiones']) {
    assert.equal(detalle(k).reduce((s,x)=>s+x.monto,0),r[k],k);
  }
  assert.equal(r.neta,299.10);
  assert.deepEqual(detalle('comisiones').map(f=>f.monto).sort((a,b)=>a-b),[0.9,15]);
});
test('El desglose de fijos distingue lo pagado, pendiente y sin definir',()=>{
  const filas=partidasMes('costos','2026-12',[],[
    {importe:0,pendiente:true},{importe:50},{importe:60,pagoMes:{fecha:'2027-01-05',pago:'Transferencia'}}]);
  assert.deepEqual(filas.map(x=>x.detalle),['Sin definir','Por pagar','Pagado · Transferencia · 05/01/2027']);
  assert.deepEqual(filas.map(x=>x.monto),[null,50,60]);
});
test('Las cuatro tarjetas son accesibles y conservan el signo y los centavos',()=>{
  const html=tarjetasMes({neta:-1234567.89,cobrado:0,gastos:0,costos:1234567.89});
  assert.equal(html.match(/aria-haspopup="dialog"/g).length,4);
  assert.match(html,/−Q1,234,567.89/);
  assert.match(html,/total-mes extenso/);
  prepararUsuario('operador');
  assert.equal(abrirTotal('neta','2026-12',null,[]),undefined);
});

test('Sueldos conserva el pago del mes y evita crear un segundo gasto con el mismo nombre',async()=>{
  prepararUsuario('dueno');
  const mes=mesActual();
  const pago={id:'test',mes,monto:315,fecha:mes+'-01',pago:'Efectivo'};
  const f={id:'fij_sueldo',concepto:'Sueldo del tío',montoMensual:300,
    cambios:[{mes,accion:'real',monto:315}],pagos:[pago]};
  S.gastosFijos=[f];
  const vista=costoMes(f,mes);
  assert.deepEqual([vista.concepto,vista.id,vista.importe,vista.pagoMes],['Sueldos',f.id,315,pago]);
  assert.equal(costoMes({...f,concepto:'Sueldo de ayudante'},mes).concepto,'Sueldo de ayudante');
  await assert.rejects(guardarCosto(null,mes,{concepto:'Sueldos',categoria:'Sueldos',monto:300}),/Ya existe/);
  reiniciarEstadoSesion();
});

const {leerCopia,empaquetar,faltantes,tablaCopia,recuperarServicios}=await import('../js/copias.js');
test('Abrir copias anteriores y actuales conserva las cifras y verifica la integridad del formato 2',async()=>{
  prepararUsuario('admin');
  S.cargado=true;
  S.registros=[{id:'r1',concepto:'Revisión de motor',monto:125.50}];
  const base=copiaTaller();
  const simple=await leerCopia(JSON.stringify(base));
  assert.equal(simple.formato,1);
  const texto=await empaquetar(base,{seqReg:1,seqOt:0});
  const copia=await leerCopia(texto);
  assert.equal(copia.contadores.seqReg,1);
  const t=tablaCopia(copia,'registros','revision');
  assert.equal(t.filas[0][t.titulos.indexOf('monto')],125.50);
  assert.equal(tablaCopia(copia,'registros','pastillas').filas.length,0);
  await assert.rejects(leerCopia(texto.replace('125.5','100')),/cambió/);
  await assert.rejects(leerCopia('{"formato":1}'),/válida/);
  await assert.rejects(leerCopia(JSON.stringify({...base,registros:[...base.registros,...base.registros]})),/válida/);
});
test('Solo se ofrecen servicios faltantes, sin reemplazar tarifas, duplicar nombres ni reactivar servicios pausados',()=>{
  const [a,b,c,d]=catalogo;
  const candidatos={catalogo:[a,b,c,d,{...d,id:'svc_99'},catalogo.find(s=>s.tipo==='Gasto'),{...c,id:'ruta/erronea'}]};
  const vigentes=[{...a,precioSugerido:500},{...b,activo:false},{...c,id:'nuevo',nombre:c.nombre.toUpperCase()}];
  assert.deepEqual(faltantes(candidatos,vigentes),[d]);
  assert.equal(vigentes[0].precioSugerido,500);
  assert.equal(faltantes({catalogo:[{...d,precioSugerido:-1}]},[]).length,0);
});
test('Recuperar servicios requiere administrador activo, conexión y cola vacía',async()=>{
  for(const rol of ['operador','dueno','admin']) {
    prepararUsuario(rol);
    S.cargado=true;
    if(rol!=='admin') await assert.rejects(recuperarServicios('u1',[catalogo[0]]),/administradora/);
    else {
      S.conectado=false;
      await assert.rejects(recuperarServicios('u1',[catalogo[0]]),/conexión/);
      S.conectado=true;S.pendientes=[{}];
      await assert.rejects(recuperarServicios('u1',[catalogo[0]]),/pendientes/);
    }
  }
  reiniciarEstadoSesion();
});

const {comparar,recuperarMovimiento}=await import('../js/recuperacion.js');
const idRespaldo='AZaz1234567890BCDEFH';
const movimientoCopia={id:idRespaldo,idOperacion:idRespaldo,fecha:'2025-03-02',fechaPago:'2025-03-02',hora:'09:04',
  perfil:'Taller',creadoPorUid:'u2',concepto:'Ajuste',categoria:'Otros',correlativo:5,tipo:'Trabajo',monto:31.75,
  pago:'Efectivo',estado:'Pagado',comision:0,cantidad:1,
  lineas:[{catalogoId:'svc_08',concepto:'Ajuste',categoria:'Otros',monto:31.75,cantidad:1,fija:false}]};
const archivoMov=(extras={})=>({formato:2,contadores:{seqReg:9},registros:[{...movimientoCopia,...extras}],cierres:[]});
test('Comparación distingue coincidencias, cambios y faltantes por identidad',()=>{
  const base=archivoMov();
  assert.equal(comparar(base,[movimientoCopia],[]).iguales,1);
  assert.equal(comparar(base,[{...movimientoCopia,estado:'Anulado'}],[]).cambios.length,1);
  assert.equal(comparar(base,[],[]).faltantes.length,1);
  assert.equal(comparar(base,[{...movimientoCopia,id:'otro',correlativo:3}],[]).revisar.length,1);
  assert.equal(comparar(base,[{...movimientoCopia,id:'otro',monto:98}],[]).revisar.length,1);
  assert.equal(comparar({...base,formato:1},[],[]).faltantes.length,0);
});
test('Quedan fuera de recuperación las fechas cerradas, órdenes, créditos y datos incompletos',()=>{
  const cierres=[{fecha:movimientoCopia.fecha}];
  assert.equal(comparar(archivoMov(),[],cierres).faltantes.length,0);
  assert.equal(comparar({...archivoMov(),cierres},[],[]).faltantes.length,0);
  for(const cambios of [{estado:'Anulado'},{fijoId:'fijo'},{ordenId:'orden'},{abonos:[{}]},{correcciones:[{}]},
    {estado:'Por cobrar'},{fecha:'2025-02-30'},{monto:30},{comision:1},{lineas:[null]},{correlativo:10},
    {pago:'Tarjeta',tasaComision:0.03,comision:0},{recuperacion:{numero:1}}])
    assert.equal(comparar(archivoMov(cambios),[],[]).revisar.length,1,JSON.stringify(cambios));
});
test('Se conservan los centavos de la comisión histórica y se admiten gastos simples',()=>{
  for(const cambios of [{pago:'Tarjeta',comision:0.95,tasaComision:0.03},
    {tipo:'Gasto',pago:'Transferencia',estado:'—',fechaPago:''}])
    assert.equal(comparar(archivoMov(cambios),[],[]).faltantes.length,1);
});
test('Solo administración con conexión y motivo puede confirmar una recuperación',async()=>{
  for(const rol of ['operador','dueno','admin']){
    prepararUsuario(rol);
    S.cargado=true;
    const intentar=motivo=>recuperarMovimiento('u1',archivoMov(),idRespaldo,motivo);
    if(rol!=='admin') await assert.rejects(intentar('Prueba'),/administradora/);
    else {
      await assert.rejects(intentar('   '),/motivo/);
      S.conectado=false;
      await assert.rejects(intentar('Prueba'),/conexión/);
    }
  }
  reiniciarEstadoSesion();
});

test('La distribución solo grafica importes que forman una ganancia positiva completa',async()=>{
  const {distribucion}=await import('../js/finanzas.js');
  const r={neta:120,reserva:10,reinversion:10,impuestos:0,retiros:20,disponible:80};
  const ajustes={reservaPct:.1,reinversionPct:.1,impuestosPct:0};
  const grafico=distribucion(r,ajustes);
  assert.equal(grafico.match(/data-parte=/g).length,5);
  assert.match(grafico,/conic-gradient/);
  assert.match(grafico,/Q80/);
  assert.doesNotMatch(grafico,/Infinity|NaN/);
  for(const caso of [{neta:-20,disponible:0},{disponible:-5,retiros:105},{neta:99}])
    assert.doesNotMatch(distribucion({...r,...caso},ajustes),/conic-gradient/);
  assert.match(distribucion({...r,disponible:-5,retiros:105},ajustes),/Exceso de retiros/);
});

test('Se respeta el tema manual incluso al cambiar el sistema y se tolera almacenamiento bloqueado',async()=>{
  const {runInNewContext}=await import('node:vm');
  const codigo=readFileSync(new URL('../js/tema.js',import.meta.url),'utf8');
  for(const valor of ['claro','oscuro','sistema','invalido',null]) {
    const eventos={},raiz={dataset:{}},medio={matches:true,addEventListener:(e,f)=>eventos[e]=f};
    const grupo={nextElementSibling:{hidden:true}};
    let guardado;
    const escuchar=(e,f)=>eventos[e]=f;
    runInNewContext(codigo,{location:{search:''},URLSearchParams,matchMedia:()=>medio,window:{addEventListener:escuchar},
      localStorage:{getItem(){if(valor===null)throw Error();return valor;},setItem(k,v){if(valor===null)throw Error();guardado=v;}},
      document:{documentElement:raiz,querySelector:()=>({}),querySelectorAll:s=>s==='.selector-tema'?[grupo]:[],addEventListener:escuchar}});
    assert.equal(raiz.dataset.tema,valor==='claro'?'claro':'oscuro');
    eventos.DOMContentLoaded();
    medio.matches=false;eventos.change();
    assert.equal(raiz.dataset.tema,valor==='oscuro'?'oscuro':'claro');
    grupo.onclick({target:{closest:()=>({dataset:{modoTema:'oscuro'}})}});
    assert.equal(raiz.dataset.tema,'oscuro');
    if(valor===null) assert.equal(grupo.nextElementSibling.hidden,false);
    else assert.equal(guardado,'oscuro');
  }
});

const {avisosMes}=await import('../js/situacion.js');
test('Situación suma fijos sin pagar, omite cierres anulados y limita alertas actuales al mes en curso',()=>{
  const r={pendiente:55,disponible:250};
  const gastos=[{importe:80,pagoMes:{}},{importe:10.15},{importe:20.10},{pendiente:true,importe:0}];
  const cierres=[{fecha:'2026-12-14',revision:2,diferencia:15,anulado:true},{fecha:'2026-12-13',revision:1,diferencia:-2}];
  const filas=mes=>avisosMes(r,gastos,cierres,[],[],mes,'2026-12-15');
  const actual=filas('2026-12');
  assert.equal(actual.find(x=>x.id==='cierre').dato,'Faltan Q2');
  assert.equal(actual.find(x=>x.id==='pagos').dato,'Q30.25');
  assert.equal(actual.find(x=>x.id==='cobros').dato,'Q55');
  assert.equal(actual.find(x=>x.id==='definir').dato,'1 sin definir');
  assert.ok(!filas('2026-11').some(x=>['cierre','cobros'].includes(x.id)));
});
test('Una entrada posterior al cierre activa el aviso, incluso con un recuento inicialmente exacto',()=>{
  const avisos=avisosMes({pendiente:0,disponible:-15},[{importe:40,pagoMes:{}}],[{fecha,revision:1,diferencia:0}],
    [ingreso(25)],[],fecha.slice(0,7),fecha);
  assert.equal(avisos.find(x=>x.id==='cierre').dato,'Cambió el efectivo');
  assert.equal(avisos.find(x=>x.id==='disponible').estado,'alerta');
  assert.equal(avisos.find(x=>x.id==='pagos').estado,'bien');
});
test('El filtro de vigentes conserva historial y excluye anulaciones',()=>{
  const datos=[ingreso(100),{...ingreso(25),estado:'Anulado'}, {tipo:'Gasto',estado:'—',monto:20}];
  assert.deepEqual(filtrarRegistros(datos,{estado:'Vigentes'}),[datos[0],datos[2]]);
  assert.equal(datos.length,3);
});

const {prepararLote,guardarLote}=await import('../js/lote-orden.js');
const {tituloTrabajo}=await import('../js/vistas.js');
const datosOT={cliente:'Prueba',telefono:'55550000',placa:'P123ABC'};
const variable=catalogo.find(x=>x.id==='svc_28');
function ejemploLote() {
  prepararUsuario();
  const lineas=[{servicio:catalogo[0],cantidad:2},{servicio:variable,cantidad:3,unitario:true,importe:40,nota:'Soldadura'}];
  const tablas=simular({'catalogo/svc_01':catalogo[0],'catalogo/svc_28':variable});
  return {tablas,lineas};
}
test('Alta por motivo o servicios, con validación completa antes de abrir la orden',async()=>{
  const {tablas,lineas}=ejemploLote();
  assert.throws(()=>prepararLote(null,datosOT,[]),/motivo/);
  assert.throws(()=>prepararLote(null,datosOT,[lineas[0],{...lineas[1],nota:' '}]),/nota/);
  assert.throws(()=>prepararLote(null,datosOT,[{...lineas[1],importe:0}]),/importe/);
  assert.equal(tablas.size,2);
  const o=await guardarLote(prepararLote(null,{...datosOT,motivo:'Revisar ruido'},[]));
  assert.equal(o.motivo,'Revisar ruido');
  assert.equal(o.total,0);
  assert.equal(o.revision,1);
});
test('La misma selección se guarda al ingresar o en una orden abierta sin cobrar',async()=>{
  const {tablas,lineas}=ejemploLote();
  const lote=prepararLote(null,datosOT,lineas);
  const o=await guardarLote(lote);
  assert.equal(o.motivo,'Tarugo vehículo · Otro trabajo general');
  assert.deepEqual([o.revision,o.total,o.saldo,o.pagado,o.bitacora.length],[3,170,170,0,3]);
  assert.equal(o.items[1].nota,'Soldadura');
  const otra=await guardarLote(prepararLote(o,{},[lineas[0],{...lineas[1],unitario:false}]));
  assert.deepEqual([otra.total,otra.items.length,otra.bitacora.length],[260,4,5]);
  assert.equal(new Set(otra.items.map(i=>i.id)).size,4);
  assert.ok(otra.items.every(i=>i.creadoPorUid==='u1'));
  assert.deepEqual(tablas.get('config/contadores'),{seqOt:1});
  assert.equal(movimientosOrdenes([otra]).length,0);
});
test('Una tarifa que cambió antes del alta no deja una orden vacía',async()=>{
  const {tablas,lineas}=ejemploLote();
  tablas.set('catalogo/svc_01',{...catalogo[0],precioSugerido:99});
  await assert.rejects(guardarLote(prepararLote(null,datosOT,lineas)),/tarifa/);
  assert.equal(tablas.size,2);
});
test('Una interrupción después de confirmar el primer servicio no repite la línea ni el ingreso',async()=>{
  const {tablas,lineas}=ejemploLote();
  const lote=prepararLote(null,datosOT,lineas);
  await assert.rejects(guardarLote(lote,l=>{if(l.confirmadas===1) throw Error('corte');}),/corte/);
  assert.equal(lote.vista.total,50);
  assert.equal((await guardarLote(lote)).total,170);
  assert.equal((await guardarLote(lote)).items.length,2);
  assert.equal(tablas.get('config/contadores').seqOt,1);
});
test('Un acuse perdido durante el alta o el agregado permite reintentar con el mismo identificador',async()=>{
  for (const revision of [1,2,3]) {
    const {tablas,lineas}=ejemploLote();
    const lote=prepararLote(null,datosOT,lineas);
    const escribir=tx.set;
    let perdido=false;
    tx.set=(ruta,d,opts)=>{
      escribir(ruta,d,opts);
      if(d.revision===revision && !perdido) {perdido=true;throw Error('sin respuesta');}
    };
    await assert.rejects(guardarLote(lote),/sin respuesta/);
    const o=await guardarLote(lote);
    assert.equal(o.total,170);
    assert.equal(o.revision,3);
    assert.equal(tablas.get('config/contadores').seqOt,1);
  }
});
test('Un cambio de cuenta o una modificación concurrente detiene la selección',async()=>{
  const {lineas}=ejemploLote();
  const o=await guardarLote(prepararLote(null,datosOT,lineas));
  const lote=prepararLote(o,{},lineas);
  await guardarLote(prepararLote(o,{},lineas));
  await assert.rejects(guardarLote(lote),/otro dispositivo/);
  S.user={uid:'u2'};
  await assert.rejects(guardarLote(lote),/cuenta/);
});
test('El título personalizado excluye créditos, abonos y notas de trabajos agrupados',()=>{
  const mov={tipo:'Trabajo',concepto:variable.nombre,estado:'Pagado',pago:'Efectivo',nota:'Soldadura',lineas:[{catalogoId:variable.id}]};
  assert.deepEqual(tituloTrabajo(mov),[mov.nota,mov.concepto]);
  for (const extra of [{estado:'Por cobrar'},{pago:'Pendiente'},{abonos:[{}]},{lineas:[...mov.lineas,{}]},{lineas:[]}])
    assert.deepEqual(tituloTrabajo({...mov,...extra}),[mov.concepto,mov.nota]);
});

test('Registrar antepone Descripción y conserva los campos del vehículo sin ejemplos',()=>{
  prepararUsuario();
  S.catalogo=catalogo;
  resetFormulario(false);
  const cont=vista();
  renderOperacion(cont);
  const html=cont.innerHTML;
  assert.match(html,/for="op-nota">\s*Descripción/);
  for(const campo of ['placa','modelo']) {
    assert.ok(html.indexOf('id="op-nota"')<html.indexOf('id="op-'+campo+'"'));
    const entrada=html.match(new RegExp('<input[^>]*id="op-'+campo+'"[^>]*>'))[0];
    assert.doesNotMatch(entrada,/placeholder/);
  }
});

test('Un cierre automático nunca informa que el efectivo se contó o cuadró',async()=>{
  prepararUsuario('dueno');
  const {panelCaja}=await import('../js/arqueo.js');
  const fecha=hoyISO();
  S.cierres=[{id:fecha,fecha,revision:1,automatico:true,perfil:'Automático',hora:'23:00',
    fondo:100,ingresos:0,gastos:0,retiros:0,traslados:0,esperado:100,contado:null,diferencia:null}];
  const html=panelCaja();
  assert.match(html,/Sin recuento físico/);
  assert.doesNotMatch(html,/La caja cuadra|Contado|Anular cierre/);
  assert.match(html,/Registrar recuento/);
  const avisos=avisosMes({disponible:0},[],S.cierres,[],[],fecha.slice(0,7),fecha);
  assert.equal(avisos.find(x=>x.id==='cierre').dato,'Sin recuento');
  S.usuario.rol='operador';
  assert.doesNotMatch(panelCaja(),/Registrar recuento/);
});
test('Solo gestión completa un recuento automático anterior. El original queda en el historial',async()=>{
  prepararUsuario();
  const fecha='2025-01-10';
  S.registros=[{tipo:'Gasto',fecha,monto:30,pago:'Efectivo'}];
  const anterior={fecha,creadoPorUid:'sistema',automatico:true,revision:1,historial:[],anulado:false,
    hora:'23:00',perfil:'Automático',fondo:100,contado:null,diferencia:null,esperado:100,
    ingresos:0,gastos:0,retiros:0,traslados:0};
  const path='cierres/'+fecha;
  const tablas=simular({[path]:anterior});
  const vista={...anterior,...efectivoDia(fecha)};
  const datos={fondo:100,contado:65};
  await assert.rejects(guardarCierre(vista,datos),/administración/);
  S.usuario.rol='dueno';
  await assert.rejects(guardarCierre(vista,{contado:'',fondo:100}),/importes/);
  await guardarCierre(vista,datos);
  const confirmado=tablas.get(path);
  assert.deepEqual([confirmado.esperado,confirmado.contado,confirmado.diferencia],[70,65,-5]);
  assert.equal(confirmado.historial[0].esperado,100);
  assert.equal(confirmado.historial[0].contado,null);
  assert.equal(confirmado.fechaRecuento,hoyISO());
  await assert.rejects(guardarCierre(vista,datos),/cambió/);
});

test('Historial incremental conserva orden y solo decodifica documentos modificados', async()=>{
  const {historialOrdenado}=await import('../js/state.js');
  let lecturas=0;
  const doc=(id,n)=>({id,data:()=>{lecturas++;return {codigo:'OT-'+n,fecha:'2026-12-20',hora:'10:15',correlativo:n}}});
  const docs=Array.from({length:5000},(_,i)=>doc('r'+i,i));
  const actualizar=historialOrdenado('registros');
  const antes=actualizar({docs});
  assert.equal(lecturas,5000);
  const modificado=doc('r1',6500),alta=doc('r5000',5200);
  const despues=actualizar({docChanges:()=>[{type:'modified',doc:modificado},{type:'added',doc:alta},{type:'removed',doc:docs[4]}]});
  assert.equal(lecturas,5002);
  assert.equal(despues.length,5000);
  assert.deepEqual(despues.slice(0,3).map(x=>x.id),['r1','r5000','r4999']);
  assert.equal(despues[2],antes[0]);
  assert.equal(antes.at(-2).correlativo,1);
  assert.ok(!despues.some(x=>x.id==='r4'));
  assert.equal(actualizar({docChanges:()=>[]}),despues);
  const cierre=historialOrdenado('cierres');
  cierre({docs:[doc('b',1),doc('c',1)]});
  assert.deepEqual(cierre({docChanges:()=>[{type:'added',doc:doc('a',1)}]}).map(d=>d.id),['a','b','c']);
  const orden=historialOrdenado('ordenes');
  orden({docs:[doc('a',2),doc('b',9)]});
  assert.deepEqual(orden({docChanges:()=>[{type:'modified',doc:doc('a',10)}]}).map(d=>d.id),['a','b']);
});

test('Los resultados de búsqueda reflejan las ediciones de una orden vinculada',()=>{
  const r={id:'r1',ordenId:'ot',tipo:'Trabajo',concepto:'Escape',monto:35};
  const buscar=vehiculo=>filtrarRegistros([r],{buscar:'hilux'},new Map([['ot',{vehiculo}]]));
  assert.equal(buscar('Hilux').length,1);
  assert.equal(buscar('Corolla').length,0);
});

test('Los accesos anteriores solo permiten práctica y conservan el historial de ejemplo',async()=>{
  const {runInNewContext}=await import('node:vm');
  const html=readFileSync(new URL('../practica/index.html',import.meta.url),'utf8');
  const codigo=html.split('<script>')[1].split('</script>')[0];
  for(const search of ['', '?practica=0&next=https://example.org', '?historial=1&practica=0']){
    let destino;
    runInNewContext(codigo,{URLSearchParams,location:{search,replace:v=>{destino=v}}});
    assert.equal(destino,search.includes('historial=1')?'../?practica=1&historial=1':'../?practica=1');
  }
});
