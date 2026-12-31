import { test } from 'node:test';
import assert from 'node:assert/strict';
import { contenido } from '../portal/ficha.mjs';
import { ejemplos } from '../portal/ejemplos.mjs';
import { tipos, colores, ilustracion } from '../portal/vehiculos.mjs';

test('Cada ejemplo muestra solo las secciones informadas',()=>{
  for(const e of ejemplos){
    const {folio,html}=contenido(e);
    assert.ok(folio.includes(e.numero));
    assert.ok(html.includes(e.vehiculo));
    assert.equal(html.includes('Repuestos utilizados'),!!e.repuestos?.length);
    assert.equal(html.includes('Recomendaciones'),!!e.recomendaciones?.length);
    assert.equal(html.includes('class="cita"'),!!e.proximo);
    assert.equal(html.includes('class="km"'),e.kilometraje!=null);
    assert.equal(html.includes('P•••'),!!e.placaFinal);
    assert.equal(html.includes('lo que ocurra primero'),!!(e.proximo?.fecha&&e.proximo?.kilometraje));
  }
});
test('La vista descarta datos privados y escapa el texto recibido',()=>{
  const texto='<img src=prueba>';
  const {html}=contenido({...ejemplos[0],cliente:'NO-MOSTRAR',telefono:'NO-MOSTRAR',nota:'NO-MOSTRAR',
    placa:'NO-MOSTRAR',placaFinal:'NO-MOSTRAR',costo:'NO-MOSTRAR',vehiculo:texto,
    trabajos:[{titulo:texto,nota:'NO-MOSTRAR'}],recomendaciones:[texto],repuestos:[{nombre:texto}]});
  assert.doesNotMatch(html,/NO-MOSTRAR|<img/);
  assert.equal(html.split('&lt;img src=prueba&gt;').length-1,4);
});
test('Sin fecha o kilometraje válidos no se inventa un próximo servicio',()=>{
  const {html}=contenido({...ejemplos[0],kilometraje:0,proximo:{fecha:'2027-02-29',kilometraje:-100}});
  assert.ok(html.includes('0 km'));
  assert.ok(!html.includes('class="cita"'));
});
test('Cada combinación tiene una ilustración distinta y las claves ajenas usan valores seguros',()=>{
  const vistas=new Set(Object.keys(tipos).flatMap(t=>Object.keys(colores).map(c=>ilustracion(t,c))));
  assert.equal(vistas.size,56);
  assert.equal(ilustracion('constructor','__proto__'),ilustracion('sedan','plata'));
});
test('Las ilustraciones del selector conservan sus propios degradados al combinar tipos y colores',()=>{
  const usados=new Set();
  for(const tipo of Object.keys(tipos))for(const color of Object.keys(colores)){
    const svg=ilustracion(tipo,color);
    const ids=new Set();
    for(const [,id] of svg.matchAll(/\bid="([^"]+)"/g)){
      assert.ok(!usados.has(id),id);
      usados.add(id);
      ids.add(id);
    }
    const referencias=[...svg.matchAll(/url\(#([^)]+)\)/g)];
    assert.ok(referencias.length);
    for(const [,id] of referencias)assert.ok(ids.has(id),id);
  }
});
