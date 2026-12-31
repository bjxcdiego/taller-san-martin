import test from 'node:test';
import assert from 'node:assert/strict';
import { sellar, abrir, identificador, duracion } from '../portal/sobre.mjs';
import { contenido } from '../portal/ficha.mjs';
import { datosPublicos, iniciarFicha } from '../js/ficha-modelo.js';
import { readFileSync } from 'node:fs';
const trabajo={fecha:'2026-12-30',concepto:'Reparación de escape',placa:'P123ABC',modelo:'Toyota',cliente:'Privado',nota:'Privado',telefono:'Privado',monto:379};
const ficha=datosPublicos(iniciarFicha(trabajo,false),trabajo);
test('El portal abre solo la ficha seleccionada y los enlaces son independientes',async()=>{
  const a=await sellar(ficha),b=await sellar(ficha);
  assert.notEqual(a.id,b.id);
  assert.equal(await identificador(a.clave),a.id);
  assert.deepEqual(await abrir(a.clave,a.sobre),ficha);
  assert.doesNotMatch(JSON.stringify(ficha),/Privado|P123ABC|379/);
  assert.deepEqual(Object.keys(a.sobre).sort(),['iv','texto','v']);
  assert.ok(!JSON.stringify(a.sobre).includes(a.clave));
  assert.doesNotMatch(contenido(ficha,{acciones:false}).html,/data-accion|<button/);
});
test('Falla una apertura incompleta o con contenido modificado',async()=>{
  const a=await sellar(ficha),b=await sellar(ficha);
  await assert.rejects(identificador('incompleto'));
  await assert.rejects(abrir(b.clave,a.sobre));
  await assert.rejects(abrir(a.clave,{...a.sobre,texto:b.sobre.texto}));
});
test('El plazo de la aplicación coincide con el obligatorio en Firestore',()=>{
  const reglas=readFileSync(new URL('../firestore/firestore.rules',import.meta.url),'utf8');
  assert.equal(Number(reglas.match(/duration.value\((\d+),'d'\)/)[1])*86400000,duracion);
});
