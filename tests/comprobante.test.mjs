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
