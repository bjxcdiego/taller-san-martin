import { S, puedeVerFinanzas, esAdmin, asegurarDatosIniciales } from './state.js';
import { db, doc, updateDoc } from './firebase.js';
import { q, esc, toast } from './utils.js';
import { panel, fila } from './vistas.js';

export function enlazarInicio(main) {
  const inicio = main.querySelector('#iniciar');
  if (!inicio) return;
  inicio.onclick = async () => {
    if (!confirm('¿Preparar el catálogo, perfiles, ajustes y gastos fijos que falten? No se crean movimientos de dinero.')) return;
    inicio.disabled = true;
    try {
      await asegurarDatosIniciales();
      toast('Datos iniciales revisados. Abre Registrar para ver el catálogo.');
    } catch (error) {
      toast(error.code === 'permission-denied' ? 'Firebase no permitió preparar el catálogo. Verifica la cuenta administradora.' :
        'No se completó la carga inicial. Revisa tu conexión.',true);
    } finally { inicio.disabled = false; }
  };
}

export function renderAdmin(main) {
  if (!puedeVerFinanzas()) return main.replaceChildren();
  const tarifas = S.catalogo.filter(i => i.rapido && i.activo !== false);
  const inicial = esAdmin() && !S.catalogo.length
    ? '<button id="iniciar" class="btn-primary">Preparar catálogo inicial</button>' : '';
  main.innerHTML = '<h1>Administrar</h1>' + panel('Tarifas fijas',
    tarifas.map(i => '<form class="line"><label>' + esc(i.nombre) +
      '<input aria-label="Precio en quetzales" type="number" name="precio" min="0.01" max="100000" step=".01" required value="' +
      esc(i.precioSugerido) + '"></label><button class="btn-ghost">Guardar</button></form>').join('') ||
    inicial || 'El administrador debe preparar el catálogo.') +
    panel('Configuración actual', fila('Fondo sugerido',q(S.config.fondoCajaSugerido)) +
      fila('Reserva',S.config.reservaPct*100 + '%') + fila('Reinversión',S.config.reinversionPct*100 + '%') +
      fila('Comisión de tarjeta',S.config.comisionPct*100 + '%'));
  enlazarInicio(main);
  main.querySelectorAll('form').forEach((form,i) => {
    form.onsubmit = async e => {
      e.preventDefault();
      const precioSugerido = form.elements.precio.valueAsNumber;
      if (!puedeVerFinanzas() || !confirm('¿Cambiar ' + tarifas[i].nombre + ' a ' + q(precioSugerido) + '?')) return;
      try {
        await updateDoc(doc(db,'catalogo',tarifas[i].id), {precioSugerido});
        toast('Tarifa actualizada.');
      } catch { toast('No se pudo actualizar la tarifa.', true); }
    };
  });
}
