import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import {guardarVersion,resumenFotos,buscarFichas} from '../js/archivo-modelo.js';
import {plazo} from '../js/seguimiento-modelo.js';
test('La búsqueda encuentra placa original, cliente sin tildes, código o folio del PDF',()=>{
 const entrada={o:{codigo:'OT-018',cliente:'María',placa:'P-480ABC'},estado:'Vencido',
  i:{ingreso:{placa:'P-470ABC'}},c:{huellas:new Map([['firma',{folio:'OT-018-ffe7'}]])}};
 for(const q of ['P470 ABC','p-480','maria','OT018','ffe7'])assert.equal(buscarFichas([entrada],q,'cerradas').length,1);
 assert.equal(buscarFichas([entrada],'','activas').length,0);
 assert.equal(buscarFichas([entrada],'','inspecciones').length,1);
});
test('Una consulta no duplica el comprobante y un abono no modifica la copia anterior',()=>{
 const c={},r={saldo:35000,servicios:[{nombre:'Cambio'}]};
 guardarVersion(c,r,10);guardarVersion(c,r,12);
 r.saldo=30000;r.servicios[0].nombre='Actualizado';
 guardarVersion(c,r,20);
 assert.deepEqual(c.versiones.map(x=>x.recibo.saldo),[35000,30000]);
 assert.equal(c.versiones[0].recibo.servicios[0].nombre,'Cambio');
});
test('La eliminación de la imagen deja la descripción y los anexos',()=>{
 const i={ingreso:{marcas:[{foto:'a',detalle:'Rayón'}]},anexos:[{foto:'b'}]};
 assert.deepEqual(resumenFotos(i,id=>id==='b'?{hasta:3}:null),{total:2,vivas:1,hasta:3});
 assert.deepEqual(resumenFotos(i,()=>null),{total:2,vivas:0,hasta:0});
 assert.equal(i.ingreso.marcas[0].detalle,'Rayón');
});
test('La limpieza limita la colección y la fecha, y exige la misma versión al eliminar',()=>{
 const gs=readFileSync(new URL('../cierre/Archivo.gs',import.meta.url),'utf8');
 const limpiar=runInNewContext(gs+'\nloteArchivo_',{RAIZ:'demo'});
 const ahora=Date.now();
 for(const col of ['vistas21','evidencias21']){
   const vista=col==='vistas21',campo=vista?'creado':'hasta',tope=ahora-(vista?plazo:0);
   const doc=(nombre,offset=0)=>({document:{name:'demo/'+nombre+'/'+('a'.repeat(22)),updateTime:'v1',
     fields:{[campo]:{timestampValue:new Date(tope+offset).toISOString()}}}});
   const llamadas=[];
   const salida=limpiar(ahora,col,(ruta,cuerpo)=>{
     llamadas.push(ruta);
     if(ruta===':runQuery'){
       assert.equal(cuerpo.structuredQuery.from[0].collectionId,col);
       assert.equal(Date.parse(cuerpo.structuredQuery.where.fieldFilter.value.timestampValue),tope);
       return [doc(col),doc(col,1),doc('ordenes'),doc('usuarios'),doc(col+'/otra'),{}];
     }
     assert.equal(cuerpo.writes[0].delete,doc(col).document.name);
     assert.equal(cuerpo.writes[0].currentDocument.updateTime,'v1');
   });
   assert.equal(salida,1);assert.deepEqual(llamadas,[':runQuery',':commit']);
 }
 assert.throws(()=>limpiar(ahora,'registros',()=>{}));
});
