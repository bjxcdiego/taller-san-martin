import {test} from 'node:test';
import assert from 'node:assert/strict';
import {estadoEnlace,iniciar,paraCliente,registrar,plazo} from '../js/seguimiento-modelo.js';
const o={codigo:'OT-002',estado:'Recibido',cliente:'privado',telefono:'privado',placa:'privado',bitacora:[{texto:'privado'}],total:300,items:[{concepto:'privado'}]};
const vista=(c,t,i)=>paraCliente(c,o,i,t,'pickup',()=>undefined);
test('Seguimiento desde recepción sin exponer bitácora, placa, importes ni borrador',()=>{
 const c=iniciar(o,'privado',42);
 const v=vista(c,42,{marcas:[{detalle:'privado'}]});
 assert.ok(!JSON.stringify(v).includes('privado'));
 assert.ok(!('total' in v||'inspeccion' in v));
 assert.equal(v.estado,'Recibido');
});
test('Las actualizaciones no renuevan los 45 días y el corte excluye los datos',()=>{
 const c=iniciar(o,'ejemplo',42);
 assert.equal(plazo,3888000000);
 assert.equal(registrar(c,o,50),false);
 assert.ok(registrar(c,o,51,'Mensaje'));
 assert.ok(registrar(c,{...o,estado:'Esp. repuesto'},plazo+41));
 assert.equal(vista(c,plazo+41).vence,plazo+42);
 assert.equal(registrar(c,o,plazo+42,'Esto no se publica'),false);
 assert.deepEqual(vista(c,plazo+42),{situacion:'Vencido'});
});
test('Desactivación, cancelación y pérdida de la orden bloquean la consulta',()=>{
 const c=iniciar(o,'prueba',10);
 assert.equal(estadoEnlace(c,{...o,estado:'Cancelada'},12),'Desactivado');
 assert.equal(estadoEnlace(c,null,12),'Desactivado');
 c.baja=true;
 assert.deepEqual(vista(c,13),{situacion:'Desactivado'});
});
test('Se distinguen ingreso y anexos, sin datos internos ni IDs de foto',()=>{
 const c=iniciar(o,'prueba',10);
 const m={v:0,t:1,x:43,y:20,detalle:'Puerta',foto:'privado',autor:'privado'};
 const i={ingreso:{fecha:8,marcas:[m],placa:'privado',autor:'privado'},anexos:[{...m,fecha:13}]};
 const v=vista(c,14,i);
 assert.deepEqual(v.inspeccion.marcas.map(m=>[m.fecha,m.anexo]),[[8,false],[13,true]]);
 assert.ok(!JSON.stringify(v).includes('privado'));
});
