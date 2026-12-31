import { test } from 'node:test';
import assert from 'node:assert/strict';
import { enlacesTaller,mensajeConsulta } from '../portal/contacto.mjs';
import { contacto } from '../portal/ficha.mjs';
test('WhatsApp solo lleva el folio reconocido y no acepta texto libre ni enlaces de la ficha',()=>{
  for(const id of ['OT-001','R-12','1234']){
    const u=new URL(enlacesTaller(id).whatsapp);
    assert.equal(u.origin+u.pathname,'https://wa.me/50247618094');
    assert.deepEqual([...u.searchParams],[['text','Hola, Taller San Martín. Tengo una consulta sobre mi ficha de servicio '+id+'.']]);
  }
  for(const valor of [null,'<script>','OT-001&text=otro','P123ABC','https://example.com/#secreto'])
    assert.equal(mensajeConsulta(valor),mensajeConsulta(''));
});
test('Mapas y Waze usan los destinos del taller sin incluir datos de la ficha',()=>{
  const {maps,waze}=enlacesTaller('OT-034');
  assert.equal(new URL(maps).searchParams.get('query_place_id'),'ChIJ1UExLhWfiYURdALdD-1Xw9o');
  assert.equal(new URL(waze).searchParams.get('ll'),'14.6782375,-90.552265625');
  assert.equal(new URL(waze).searchParams.get('navigate'),'yes');
  assert.equal(maps,enlacesTaller('R-24').maps);assert.equal(waze,enlacesTaller('R-24').waze);
});
test('Los enlaces externos se aíslan de la ficha y los botones de vista previa no navegan',()=>{
  const html=contacto('OT-001');
  assert.equal((html.match(/referrerpolicy="no-referrer"/g)||[]).length,3);
  assert.equal((html.match(/rel="noopener noreferrer"/g)||[]).length,3);
  assert.doesNotMatch(html,/facebook|horario|reseña|data-accion="resena"/i);
  assert.doesNotMatch(contacto('OT-001',true),/href|wa\.me/);
});
