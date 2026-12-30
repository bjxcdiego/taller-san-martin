import test from 'node:test';
import assert from 'node:assert/strict';
import { compatible, iniciarFicha, datosPublicos, sugerirTipo, huellaFuente } from '../js/ficha-modelo.js';
const u={activo:true,uid:'yo',rol:'operador'};
const d={id:'ot1',codigo:'OT-003',estado:'Listo',vehiculo:'Hilux 2020',cliente:'INTERNO',telefono:'INTERNO',motivo:'INTERNO',
  creadoPorUid:'yo',fechaTrabajo:'2026-12-23',placa:'P-123ABC',items:[{concepto:'Escape',cantidad:2,nota:'INTERNO',monto:300},{concepto:'Anulado',anulado:true}]};
test('Ficha de órdenes propias terminadas, con control de rol',()=>{
  assert.ok(compatible(d,true,u));
  assert.ok(!compatible({...d,estado:'En proceso'},true,u));
  assert.ok(!compatible({...d,estado:'Cancelada'},true,u));
  assert.ok(!compatible(d,true,{...u,uid:'otro'}));
  assert.ok(compatible({...d,estado:'Entregado'},true,{...u,uid:'otro',rol:'dueno'}));
  assert.ok(!compatible(d,true,{...u,activo:false}));
});
test('Los pagos vinculados, abonos, gastos y anulaciones no generan fichas',()=>{
  const r={id:'r',tipo:'Trabajo',concepto:'Prueba',estado:'Pagado',creadoPorUid:'yo'};
  for(const cambio of [{tipo:'Gasto'},{estado:'Anulado'},{clase:'Abono'},{ordenId:'ot'}])
    assert.equal(compatible({...r,...cambio},false,u),false);
  assert.ok(compatible({...r,estado:'Por cobrar'},false,u));
  assert.ok(compatible(r,false,u));
});
test('Solo trabajo vigente y placa parcial voluntaria. No se copian notas ni importes',()=>{
  const f=iniciarFicha(d,true);
  assert.equal(f.tipo,'pickup');
  assert.deepEqual(f.trabajos,[{titulo:'Escape × 2',detalle:''}]);
  assert.equal(datosPublicos(f,d).placaFinal,undefined);
  const p=datosPublicos({...f,mostrarPlaca:true},d);
  assert.equal(p.placaFinal,'ABC');
  assert.doesNotMatch(JSON.stringify(p),/INTERNO|123|300|Anulado/);
  assert.notEqual(huellaFuente(d,true),huellaFuente({...d,revision:5},true));
});
test('Se respeta la selección anterior y no se inventa una imagen para modelos desconocidos',()=>{
  assert.equal(sugerirTipo('Toyota Corolla Cross 2025'),'suv');
  assert.equal(sugerirTipo('Honda CR-V'),'suv');
  assert.equal(sugerirTipo('Corolla hatchback'),'hatch');
  assert.equal(sugerirTipo('desconocido'),'');
  const f=iniciarFicha(d,true,{tipo:'panel',color:'rojo'});
  assert.equal(f.tipo,'panel');assert.equal(f.color,'rojo');
});
