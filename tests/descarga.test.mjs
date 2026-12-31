import test from 'node:test';
import assert from 'node:assert/strict';
import { matrizQR, pruebaQR } from '../portal/qr.mjs';
import { nombrePDF } from '../portal/descarga.mjs';
const url='https://bjxcdiego.github.io/taller-san-martin/portal/#';
test('El QR admite enlaces de ficha completos y mantiene una zona blanca',()=>{
  for(const t of [pruebaQR,url+'a'.repeat(43)]){
    const {lado,zonas}=matrizQR(t);
    assert.ok(zonas.length>100);
    assert.ok(zonas.every(([x,y,w])=>x>=4&&y>=4&&x+w<=lado-4&&y<lado-4));
  }
});
test('El QR rechaza enlaces incompletos o de otro sitio',()=>{
  for(const t of [url,url+'xyz','https://example.com/#'+'a'.repeat(43)])assert.throws(()=>matrizQR(t));
});
test('El nombre del PDF solo incluye el folio o la fecha',()=>{
  assert.equal(nombrePDF({numero:'OT-001',placa:'P123ABC',cliente:'Juan'}),'Taller-San-Martin-OT-001.pdf');
  assert.equal(nombrePDF({fecha:'2026-12-30'}),'Taller-San-Martin-2026-12-30.pdf');
});
