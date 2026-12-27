import test from 'node:test';
import assert from 'node:assert/strict';
import { nuevaOrden, aplicarCambio, movimientosOrdenes } from '../js/orden-modelo.js';
import { informeMensual } from '../js/negocio.js';

const autor={uid:'u1',rol:'operador',perfil:'Técnico',fecha:'2026-12-15',hora:'11:30'};
const otro={...autor,uid:'u2',perfil:'Técnico 2'};
const datos={cliente:'Ejemplo',telefono:'5555-0000',motivo:'Ruido en el motor',placa:'p123abc'};
const tarifa={tipo:'Servicio',id:'s1',nombre:'Tarugo',rapido:true,precioSugerido:25};
const crear=()=>nuevaOrden(datos,1,autor);
const agregar=(o=crear())=>aplicarCambio(o,{tipo:'servicio',id:'d1',servicio:tarifa,cantidad:2,importe:1},autor).orden;
const cobrar=(o,importe)=>aplicarCambio(o,{tipo:'cobro',importe,pago:'Efectivo'},autor);
const estado=(o,estado)=>aplicarCambio(o,{tipo:'estado',estado},autor).orden;
const balance = (o, pagos) => informeMensual([...pagos,...movimientosOrdenes([o])],[],
  {impuestosPct:0,reservaPct:0,reinversionPct:0},'2026-12');

test('Ingreso por placa o vehículo y motivo obligatorio',()=>{
  assert.equal(crear().placa,'P 123ABC');
  assert.throws(()=>nuevaOrden({...datos,placa:''},1,autor),/placa/);
  assert.throws(()=>nuevaOrden({...datos,motivo:' '},1,autor),/motivo/);
  assert.equal(nuevaOrden({...datos,placa:'',vehiculo:'Honda Civic 2015'},1001,autor).codigo,'OT-1001');
});
test('Se mantiene la tarifa del catálogo y se registra el autor de cada avance',()=>{
  const o=agregar();
  assert.equal(o.total,50);
  const actual=aplicarCambio(o,{tipo:'nota',nota:'  Ajustado  '},otro).orden;
  assert.equal(actual.bitacora.at(-1).uid,'u2');
  assert.equal(actual.items[0].creadoPorUid,'u1');
  assert.equal(actual.bitacora.at(-1).texto,'Ajustado');
  assert.equal(o.bitacora.length,2);
});
test('Importe variable total o por unidad',()=>{
  const accion={tipo:'servicio',id:'d2',servicio:{...tarifa,rapido:false},cantidad:3,importe:14.25};
  assert.equal(aplicarCambio(crear(),accion,autor).orden.total,14.25);
  assert.equal(aplicarCambio(crear(),{...accion,unitario:true},autor).orden.total,42.75);
});
test('Un operador solo anula sus propios servicios y el historial se conserva',()=>{
  const o=agregar();
  const a={tipo:'anular',id:'d1',motivo:'Duplicado'};
  assert.throws(()=>aplicarCambio(o,a,otro),/No puedes/);
  const fin=aplicarCambio(o,a,autor).orden;
  assert.ok(fin.items[0].anulado);
  assert.equal(fin.total,0);
  assert.equal(fin.items[0].motivoAnulacion,'Duplicado');
  assert.throws(()=>aplicarCambio(cobrar(o,10).orden,a,autor),/abonos/);
});
test('Un anticipo, una entrega a crédito y un pago posterior solo cuentan un trabajo',()=>{
  const a=cobrar(agregar(),20);
  assert.equal(a.orden.estado,'Recibido');
  const o=estado(estado(a.orden,'Listo'),'Entregado');
  const fiado=balance(o,[a.cobro]);
  assert.deepEqual([fiado.trabajos,fiado.generado,fiado.cobrado,fiado.pendiente],[1,50,20,30]);
  const b=cobrar(o,30);
  const fin=balance(b.orden,[a.cobro,b.cobro]);
  assert.deepEqual([fin.trabajos,fin.generado,fin.cobrado,fin.pendiente],[1,50,50,0]);
  assert.equal(b.orden.estado,'Entregado');
});
test('Pagar no entrega, no hay sobrecobros ni cancelaciones con cobros previos',()=>{
  const o=cobrar(agregar(),50).orden;
  assert.equal(o.estado,'Recibido');
  assert.throws(()=>cobrar(o,1),/supera el saldo/);
  assert.throws(()=>estado(o,'Cancelada'),/tiene pagos/);
  assert.throws(()=>cobrar(agregar(),-5),/importe/);
  assert.throws(()=>agregar(estado(o,'Entregado')),/cerrada/);
});

test('Corregir ingreso deja los importes intactos, exige autorización y guarda el cambio',()=>{
  const o=agregar();
  const accion={...datos,tipo:'datos',placa:'P200XYZ',razon:'Transcripción'};
  assert.throws(()=>aplicarCambio(o,accion,otro),/administración/);
  assert.throws(()=>aplicarCambio(o,{...accion,razon:''},autor),/motivo/);
  const cambio=aplicarCambio(o,accion,autor).orden;
  assert.equal(cambio.total,o.total);
  assert.equal(cambio.placa,'P 200XYZ');
  assert.match(cambio.bitacora.at(-1).texto,/Transcripción.*123ABC.*200XYZ/);
  assert.throws(()=>aplicarCambio(estado(o,'Entregado'),accion,autor),/cerrada/);
});
test('La búsqueda incluye órdenes cerradas y las sugerencias omiten cancelaciones y duplicados',async()=>{
  const {buscarOrdenes,sugerencias}=await import('../js/orden-modelo.js');
  const o={...crear(),cliente:'José López'};
  const cerrada={...o,estado:'Entregado'};
  const lista=[{...o,estado:'Cancelada'},o,cerrada];
  for(const consulta of ['P-123ABC','55550000','jose lopez','ot001'])
    assert.deepEqual(sugerencias(lista,consulta),[o]);
  assert.equal(buscarOrdenes(lista,'123 ABC').length,3);
  assert.deepEqual(sugerencias(lista,'p'),[]);
});
