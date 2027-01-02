import {test} from 'node:test';
import assert from 'node:assert/strict';
import {calcular,preparar,publicarImportes,comprobante,huella} from '../js/comprobante.js';
import {paraCliente,iniciar,plazo} from '../js/seguimiento-modelo.js';

const o={codigo:'OT-001',estado:'Listo',total:350,pagado:30.05,items:[
  {id:'a',concepto:'Cambio',monto:300,cantidad:2,nota:'privado'},
  {id:'b',concepto:'Anulado',monto:150,anulado:true},
  {id:'c',concepto:'Revisión',monto:50,cantidad:1}
]};
const editor=()=>{
  const f=preparar(o);f[0].piezas.push({nombre:'Silenciador',importe:'200,50'});return f;
};
const cliente=(c,orden=o,fecha=50)=>paraCliente(c,orden,null,fecha,'pickup');
test('El importe de la línea ya incluye la cantidad y se conserva el total de caja',()=>{
  const copia=structuredClone(o),d=calcular(o,editor());
  assert.equal(d.mano,14950);assert.equal(d.repuestos,20050);
  assert.equal(d.total,35000);assert.equal(d.saldo,31995);
  assert.equal(d.servicios.length,2);assert.deepEqual(o,copia);
  assert.doesNotMatch(JSON.stringify(d),/privado|Anulado|"id"/);
});
test('Varios repuestos pueden cubrir un servicio completo, sin importes negativos o incompletos',()=>{
  const f=editor();f[0].piezas.push({nombre:'Otro',importe:'99.50'});
  assert.equal(calcular(o,f).servicios[0].trabajo,0);
  for(const importe of ['99.51','-1','2.011','1e2','',0]){
    f[0].piezas[1].importe=importe;
    assert.throws(()=>calcular(o,f));
  }
});
test('Solo la publicación expresa en una orden finalizada habilita los importes',()=>{
  const c=iniciar(o,'clave',2),f=editor();c.borrador=f;
  assert.ok(!cliente(c).comprobante);
  assert.throws(()=>publicarImportes(c,{...o,estado:'En proceso'},f,3));
  publicarImportes(c,o,f,3);
  f[0].nombre='privado';assert.doesNotMatch(JSON.stringify(cliente(c)),/privado/);
  assert.equal(cliente(c).comprobante.saldo,31995);
  assert.equal(cliente(c,{...o,estado:'Entregado',pagado:350}).comprobante.saldo,0);
  assert.deepEqual(cliente(c,o,plazo+2),{situacion:'Vencido'});
  assert.ok(!comprobante(c,{...o,estado:'En proceso'}));
  assert.ok(!comprobante(c,{...o,items:[...o.items].reverse()}));
});
test('La huella permite comparar el archivo entero, incluso con un cambio mínimo',async()=>{
  const bytes=new Uint8Array([37,80,68,70,45,49,46,55]);
  const h=await huella(bytes);assert.equal(h.length,64);
  assert.equal(h,await huella(bytes.slice()));
  bytes[7]++;assert.notEqual(h,await huella(bytes));
});

import {aplicarCambio} from '../js/orden-modelo.js';
const autor={uid:'tecnico',perfil:'Técnico',rol:'operador',fecha:'2027-01-02',hora:'09:00'};
test('Compra y precio distinto en la misma orden. Desglose, privacidad y anulación',()=>{
 const c=iniciar(o,'clave',1);
 const pieza={tipo:'repuesto',id:'nuevo',nombre:'Filtro',precio:'75.50',compra:'si',costo:'40',pago:'Transferencia'};
 const {orden,gasto}=aplicarCambio(o,pieza,autor);
 assert.equal(gasto.monto,40);assert.equal(gasto.cargoId,'nuevo');assert.equal(gasto.pago,'Transferencia');
 assert.equal(orden.total,425.50);assert.equal(orden.pagado,30.05);
 assert.ok(!cliente(c,orden).comprobante);
 publicarImportes(c,orden,preparar(orden,editor()),3);
 const r=cliente(c,orden).comprobante;
 assert.equal(r.mano,14950);assert.equal(r.repuestos,27600);assert.equal(r.total,42550);
 assert.doesNotMatch(JSON.stringify(r),/Transferencia|Técnico|costo|creadoPorUid/);
 const corregida=aplicarCambio(orden,{tipo:'anular',id:'nuevo',motivo:'Error'},autor).orden;
 assert.equal(corregida.total,350);assert.ok(!comprobante(c,corregida));
 assert.throws(()=>aplicarCambio({...o,estado:'Entregado'},pieza,autor));
 assert.throws(()=>aplicarCambio(o,{...pieza,costo:0},autor));
});
test('El gasto solo afecta al cliente cuando se elige sumarlo',()=>{
 const a={tipo:'gasto',id:'salida',nombre:'Traslado interno',precio:90,pago:'Efectivo',costo:50};
 const privado=aplicarCambio(o,a,autor);
 assert.equal(privado.orden.total,350);assert.equal(privado.gasto.monto,50);
 const publico=aplicarCambio(privado.orden,{...a,cargar:'si',nombre:'Grúa'},autor);
 const r=calcular(publico.orden,preparar(publico.orden));
 assert.equal(r.total,44000);assert.equal(r.adicionales,9000);assert.equal(r.mano,35000);
 assert.doesNotMatch(JSON.stringify(r),/Traslado interno/);
 const inventario=aplicarCambio(o,{tipo:'repuesto',id:'stock',nombre:'Fusible',precio:15},autor);
 assert.equal(inventario.gasto,undefined);assert.equal(inventario.orden.total,365);
});
