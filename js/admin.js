import { S, puedeVerFinanzas, esAdmin, asegurarDatosIniciales } from './state.js';
import { guardarTarifas } from './tarifas.js';
import { Aviso } from './orden-modelo.js';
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
  const tarifas = S.catalogo.filter(i=>i.tipo==='Servicio' && i.rapido && i.activo!==false);
  const inicial = esAdmin() && !S.catalogo.length
    ? '<button id="iniciar" class="btn-primary">Preparar catálogo inicial</button>' : '';
  const borrador = main.edicionTarifas ??= {valores:new Map(), ocupado:false, error:''};
  const cambios = borrador.valores;
  const filas = tarifas.map((i,n)=>`<label class="tarifa">
    <span>${esc(i.nombre)}</span><span class="precio">Q<input type="number" min=".01" max="100000"
    inputmode="decimal" step=".01" data-precio="${n}" required
    value="${esc(cambios.get(i.id)?.valor ?? i.precioSugerido)}"></span></label>`).join('');
  const formulario=`<form id="tarifas">${filas}
    <p class="alert-err" role="alert" hidden></p>
    <div class="acciones"><button type="button" class="btn-ghost" id="descartar">Descartar</button>
    <button class="btn-primary">Guardar tarifas</button></div></form>`;
  const pct = n=>Number((100*n).toFixed(2))+'%';
  main.innerHTML='<h1>Administrar</h1><div class="admin-grid">'+
    panel('Tarifas fijas', filas ? formulario : inicial || 'El administrador debe preparar el catálogo.')+
    panel('Configuración actual', fila('Fondo sugerido',q(S.config.fondoCajaSugerido)) +
      fila('Reserva',pct(S.config.reservaPct)) + fila('Reinversión',pct(S.config.reinversionPct)) +
      fila('Comisión de tarjeta',pct(S.config.comisionPct)))+'</div>';
  enlazarInicio(main);
  if (!filas) return;
  const form = main.querySelector('#tarifas');
  const aviso = form.querySelector('[role="alert"]');
  function actualizar() {
    form.querySelectorAll('button').forEach(b=>b.disabled=!cambios.size || borrador.ocupado);
    form.querySelectorAll('input').forEach(input=>{
      input.disabled=borrador.ocupado;
      input.closest('label').classList.toggle('modificada',cambios.has(tarifas[input.dataset.precio].id));
    });
    aviso.hidden=!borrador.error;
    aviso.textContent=borrador.error;
  }
  form.oninput=e=>{
    const i=tarifas[e.target.dataset.precio];
    const original=cambios.get(i.id)?.original ?? i.precioSugerido;
    if (e.target.valueAsNumber===Number(original)) cambios.delete(i.id);
    else cambios.set(i.id,{id:i.id,original,valor:e.target.value,precio:e.target.valueAsNumber});
    borrador.error='';
    actualizar();
  };
  form.querySelector('#descartar').onclick=()=>{delete main.edicionTarifas; renderAdmin(main);};
  form.onsubmit=async e=>{
    e.preventDefault();
    if (borrador.ocupado || !cambios.size) return;
    const resumen=tarifas.filter(t=>cambios.has(t.id)).map(t=>
      t.nombre+' · '+q(cambios.get(t.id).original)+' → '+q(cambios.get(t.id).precio));
    if (!confirm('¿Guardar estas tarifas?\n\n'+resumen.join('\n'))) return;
    borrador.ocupado=true;
    actualizar();
    try {
      await guardarTarifas([...cambios.values()]);
      cambios.clear();
      borrador.error='';
      if (borrador===main.edicionTarifas) toast('Tarifas actualizadas.');
    } catch (error) {
      borrador.error=error instanceof Aviso ? error.message : error.code==='permission-denied' ?
        'Firebase denegó el cambio de precios a esta cuenta. Revisa los permisos del catálogo con el administrador.' :
        'No se guardaron las tarifas. Revisa la conexión y vuelve a intentar.';
    } finally {
      borrador.ocupado=false;
      if (borrador===main.edicionTarifas && S.tab==='admin') renderAdmin(main);
    }
  };
  actualizar();
}
