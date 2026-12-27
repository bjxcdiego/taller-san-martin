import {test} from 'node:test';
import assert from 'node:assert/strict';
import { jornadas, finMes, moverDia, lunes, balanceCierres, coincide, requiere } from '../js/jornadas.js';
import { informeMensual } from '../js/negocio.js';

globalThis.location={search:'?practica=1'};
const {efectivoDia}=await import('../js/arqueo.js');
const {filtrarRegistros,rangosRapidos}=await import('../js/registros.js');
const {CONFIG_DEFECTO}=await import('../js/state.js');
const dia='2026-12-26',hoy=moverDia(dia,1),antes=moverDia(dia,-1);
const base={fecha:dia,tipo:'Trabajo',estado:'Pagado',pago:'Efectivo',fechaPago:dia,monto:50};
const cierre={id:dia,fecha:dia,revision:1,ingresos:50,gastos:0,retiros:0,traslados:0,
  esperado:150,contado:150,diferencia:0};
const dias=(datos={})=>jornadas({registros:[],config:{},ordenes:[],cierres:[],...datos},antes,hoy,hoy,efectivoDia);
const actual=datos=>dias(datos)[1];

test('Días civiles, semana y meses de distinta duración',()=>{
  assert.equal(finMes('2028-02'),'2028-02-29');
  assert.equal(lunes('2027-01-04'),0);
  assert.equal(moverDia('2027-01-01',-1),'2026-12-31');
  assert.deepEqual(rangosRapidos('2027-01-01').find(([k])=>k==='Semana anterior'),
    ['Semana anterior','2026-12-21','2026-12-27']);
});
test('Sin actividad, sin cierre y en curso son estados distintos',()=>{
  const a=dias({registros:[base,{...base,fecha:antes,estado:'Anulado'},{...base,fecha:hoy,fechaPago:hoy}]});
  assert.deepEqual(a.map(x=>x.estado),['vacio','falta','curso']);
  assert.deepEqual(a.filter(requiere).map(x=>x.fecha),[dia]);
});
test('Los cortes sin contado y las versiones antiguas no se marcan como cuadradas',()=>{
  for(const [c,k] of [[{...cierre,automatico:true,contado:null,diferencia:null},'auto'],
    [{...cierre,anulado:true},'baja'],[{...cierre,id:'archivo'},'antiguo'],[cierre,'cuadrada']]) {
    const x=actual({registros:[base],cierres:[c]});
    assert.equal(x.estado,k);
    assert.ok(coincide(x,k));
    assert.equal(coincide(x,'revisar'),['auto','baja'].includes(k));
  }
});
test('Una salida tardía cambia el efectivo sin reescribir el corte. Fijos y retiros se separan del gasto puntual',()=>{
  const registros=[base,{tipo:'Gasto',fecha:dia,pago:'Efectivo',fijoId:'luz',monto:30},
    {tipo:'Retiro',fecha:dia,pago:'Efectivo',monto:5}];
  const x=actual({registros,cierres:[cierre],config:{fondos:[{fecha:dia,origen:'Banco',destino:'Caja',monto:10}]}});
  assert.equal(x.estado,'cambio');
  assert.deepEqual(x.caja,{ingresos:50,gastos:30,retiros:5,traslados:10});
  assert.equal(x.gasto,0);
  assert.equal(x.cierre.esperado,150);
});
test('Abonos en fechas distintas se ven en la consulta de caja y cuentan un único trabajo',()=>{
  const r={...base,fecha:antes,monto:100,abonos:[{fecha:antes,monto:65,pago:'Tarjeta',comision:2},
    {fecha:dia,monto:35,pago:'Efectivo'},{fecha:dia,monto:60,pago:'Efectivo',baja:{}}]};
  const a=dias({registros:[r]});
  assert.deepEqual(a.map(x=>[x.trabajos,x.cobrado,x.comision,x.caja.ingresos]),[[1,65,2,0],[0,35,0,35],[0,0,0,0]]);
  const f={desde:dia,hasta:dia};
  assert.equal(filtrarRegistros([r],f).length,0);
  assert.equal(filtrarRegistros([r],{...f,jornada:true}).length,1);
  assert.equal(filtrarRegistros([r],{buscar:'Q100'}).length,1);
  assert.equal(informeMensual([r],[],CONFIG_DEFECTO,'2026-12').cobrado,100);
});
test('Anticipos de taller no duplican la producción de la orden',()=>{
  const a=dias({registros:[{...base,clase:'Anticipo',ordenId:'ot1'}],
    ordenes:[{id:'ot1',fechaTrabajo:antes,total:200,items:[{concepto:'Parche',cantidad:2}]}]});
  assert.equal(a[0].servicios.get('Parche'),2);
  assert.equal(a[0].generado,200);
  assert.equal(a[1].generado,0);
  assert.equal(a[1].cobrado,50);
});
test('El balance conserva centavos y excluye anulados y automáticos',()=>{
  const lista=[{diferencia:-25.15},{diferencia:20.05},{anulado:true,diferencia:-100},{automatico:true,diferencia:40}];
  assert.deepEqual(balanceCierres(lista.map(c=>({cierre:{...cierre,...c}}))),{faltantes:25.15,sobrantes:20.05,neto:-5.1});
});
