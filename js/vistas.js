import { esc } from './utils.js';

export function indicadores(datos) {
  const fichas = datos.map(([titulo, valor]) =>
    '<article>' + esc(titulo) + '<strong' + (String(valor).length>10?' class="largo"':'') + '>' + esc(valor) + '</strong></article>');
  return '<div class="summary-grid">' + fichas.join('') + '</div>';
}

export function fila(titulo, dato, nota = '') {
  return '<div class="line"><span>' + esc(titulo) + '<small>' + esc(nota) +
    '</small></span><b>' + esc(dato) + '</b></div>';
}

export function panel(titulo, contenido) {
  return '<section class="card"><h2>' + esc(titulo) + '</h2>' + contenido + '</section>';
}
