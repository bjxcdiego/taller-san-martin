import {test} from 'node:test';
import assert from 'node:assert/strict';
import {fechaLimite,confirmar,anexar,permiteInicio,puntoValido,visibles} from '../js/inspeccion-modelo.js';
import {dibujar} from '../js/inspeccion-vistas.js';
import {tipos,colores} from '../portal/vehiculos.mjs';
const o={codigo:'OT-002',estado:'Recibido',placa:'P-482ABC',vehiculo:'Hilux',bitacora:[]};
const m={x:38,y:53,v:0,t:1,detalle:'Puerta'};
const nuevo=()=>({tipo:'pickup',color:'azul',marcas:[{...m}]});
test('La recepción original permanece independiente de anexos, orden y borrador',()=>{
 const b=nuevo(),orden={...o},f=confirmar(b,orden,'Persona',1);
 b.marcas[0].x=12;orden.placa='Otra';
 assert.equal(f.ingreso.placa,o.placa);
 assert.equal(f.ingreso.marcas[0].x,38);
 assert.throws(()=>{f.ingreso.marcas[0].x=14});
 const otra=anexar(f,{...o,estado:'En proceso'},m,'Persona',2);
 assert.equal(otra.ingreso,f.ingreso);
 assert.equal(visibles(otra).length,2);
 assert.equal(otra.anexos[0].fecha,2);
 assert.equal(visibles(f).length,1);
 for(const estado of ['Listo','Entregado','Cancelada'])assert.throws(()=>anexar(f,{...o,estado},m,'Persona',3));
});
test('La inspección sin marcas requiere elegir el resultado y no se puede fechar tras el inicio',()=>{
 const b={...nuevo(),marcas:[]};
 assert.throws(()=>confirmar(b,o,'Persona',1));
 for(const resultado of ['Inspección no realizada','Sin daños visibles'])
   assert.equal(confirmar({...b,resultado},o,'Persona',1).ingreso.resultado,resultado);
 assert.equal(permiteInicio({...o,bitacora:[{texto:'Recibido → En proceso'}]}),false);
 assert.equal(permiteInicio({...o,estado:'En proceso'}),false);
});
test('Límite de las fotos en meses de Guatemala, incluyendo años bisiestos',()=>{
 for(const [a,b] of [['2027-01-31','2027-04-30'],['2027-11-30','2028-02-29'],['2028-11-30','2029-02-28']]){
  const ms=s=>Date.parse(s+'T23:50:00-06:00');
  assert.equal(fechaLimite(ms(a)),ms(b));
 }
});
test('Cinco vistas por tipo y color con puntos en coordenadas relativas',()=>{
 for(const tipo in tipos)for(const color in colores)for(let i=0;i<5;i++){
   const svg=dibujar(i,tipo,color);
   assert.match(svg,/viewBox="0 0 590 246"/);
   assert.doesNotMatch(svg,/undefined|NaN/);
   assert.ok(puntoValido(i,50,50,tipo));
   assert.ok(!puntoValido(i,-1,15,tipo));
 }
});
