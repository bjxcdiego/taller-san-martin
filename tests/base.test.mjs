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
      "export const db={},doc=(...args)=>args.slice(1).join('/')||'registro',collection=doc," +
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
test('Fiado antiguo cobrado en diciembre y abono no duplican trabajos',()=>{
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
    ['cierres','renderCierres','Hoy / Caja']]){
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
      if(path==='registro') registros.push(d);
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
  S.perfil='B';S.user={uid:'u2'};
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
    set:(p,d,opts)=>tablas.set(p,opts?.merge?{...tablas.get(p),...d}:d)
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
test('Trabajos, retiros, gastos y fiados anulados se conservan sin alterar caja ni finanzas',async()=>{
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
test('Revertir un abono modifica la orden y el fiado una sola vez, incluso con dos pantallas',async()=>{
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
