import { iconoUI } from './vistas.js';
import { conSecuencia } from './secuencia.js';
import { encolar, sinRed } from './pendientes.js';
import { Aviso } from './orden-modelo.js';
import { buscarServicios } from './buscador.js';
import { ventana } from './dialogo.js';
/**
 * Taller San Martín · Pestaña "Registrar" (Operación rápida de trabajos y gastos)
 */

import {
  db,
  doc,
  collection,
  serverTimestamp
} from './firebase.js';
import {
  S,
  esAdmin,
  serviciosActivos,
  gastosActivos,
  puedeVerFinanzas
} from './state.js';
import {
  CATEGORIAS_SVC,
  PAGOS_TRABAJO,
  PAGOS_GASTO,
  RET,
  esc,
  normPlaca,
  num,
  r2,
  q,
  hoyISO,
  horaActual,
  diasAtrasISO,
  toast,
  svgIcon
} from './utils.js';

import { ajustesMes } from './periodos.js';
import { enlazarInicio } from './admin.js';
import { anularMovimiento } from './anulaciones.js';
import { ilustracion } from './ilustraciones.js';

const op = {
  anteriores: [],
  modelo: '',
  ordenId: '',
  modo: 'Trabajo',              // 'Trabajo' | 'Gasto'
  catActiva: 'Escapes', // Categoría seleccionada en servicios
  item: null,                   // Objeto del catálogo seleccionado
  cantidad: 1,
  monto: '',
  pago: 'Efectivo',
  placa: '',
  nota: '',
  usarFechaOtra: false,
  fecha: hoyISO(),
  hora: horaActual(),
  guardando: false
};

export function resetFormulario(mantenerModo = true) {
  op.anteriores = [];
  op.unitario = null;
  op.modelo = '';
  op.ordenId = '';
  op.guardando = false;
  if (!mantenerModo) op.modo = 'Trabajo';
  op.item = null;
  op.cantidad = 1;
  op.monto = '';
  op.pago = 'Efectivo';
  op.placa = '';
  op.nota = '';
  op.usarFechaOtra = false;
  op.fecha = hoyISO();
  op.hora = horaActual();
}

function total() {
  return r2(op.anteriores.reduce((t, linea) => t + linea.monto, num(op.monto)));
}

function seleccionarItem(item) {
  if (op.modo === 'Trabajo' && op.item) {
    if (op.item.id === item.id) {
      if (item.rapido) cambiarCantidad(1);
      return;
    }
    if (num(op.monto) > 0) {
      op.anteriores.push({ item: op.item, monto: r2(op.monto), cantidad: op.cantidad, unitario:op.unitario });
    }
    const previa = op.anteriores.findIndex(l => l.item.id === item.id);
    if (previa >= 0) {
      const l = op.anteriores.splice(previa, 1)[0];
      op.item = item;
      op.cantidad = l.cantidad;
      op.unitario = l.unitario;
      op.monto = String(l.monto);
      return;
    }
  }
  if (item.nombre === RET) op.ordenId = '';
  op.item = item;
  op.unitario = null;
  op.cantidad = 1;
  op.monto = item.precioSugerido > 0 ? String(r2(item.precioSugerido)) : '';
}

function cambiarCantidad(delta) {
  const nueva = Math.max(1, Math.min(99, op.cantidad + delta));
  if (nueva === op.cantidad) return;
  op.cantidad = nueva;
  if(nueva===1) op.unitario=null;
  if (op.item && op.item.precioSugerido > 0) {
    op.monto = String(r2(op.item.precioSugerido * op.cantidad));
  }
}

export function renderOperacion(contenedor) {
  if (!contenedor) return;

  if (!S.catalogo.length) {
    contenedor.innerHTML = `<h1>Registrar</h1><section class="card inicio-catalogo">
      <h2>Falta preparar el catálogo</h2>
      <p>${esAdmin() ? 'Carga las 8 tarifas rápidas, los servicios por categoría y los gastos del taller. Esto no registra ventas.' :
        'Pídele a Diego que entre con su cuenta de administrador y pulse Preparar catálogo inicial. Las tarifas aparecerán aquí.'}</p>
      ${esAdmin()?'<button id="iniciar" class="btn-primary btn-lg">Preparar catálogo inicial</button>':''}
    </section>`;
    enlazarInicio(contenedor);
    return;
  }

  const esTrabajo = op.modo === 'Trabajo';
  const servicios = serviciosActivos();
  const gastos = gastosActivos().filter(g => g.nombre !== RET || puedeVerFinanzas());
  const otro=servicios.find(s=>s.id==='svc_28' && !s.rapido);
  const rapidos = servicios.filter((s) => s.rapido);
  const grupos = [...new Set([...CATEGORIAS_SVC,...servicios.map(s=>s.categoria)])]
    .filter(c=>c && servicios.some(s=>s.categoria===c && !s.rapido));
  if (grupos.length && !grupos.includes(op.catActiva)) op.catActiva = grupos[0];
  const porCat = servicios.filter((s) => s.categoria === op.catActiva && !s.rapido);
  const todosCat = porCat.length ? porCat : servicios.filter((s) => s.categoria === op.catActiva);

  const pagos = esTrabajo ? PAGOS_TRABAJO : PAGOS_GASTO;
  if (!pagos.includes(op.pago)) op.pago = pagos[0];

  const montoNum = num(op.monto);
  const mostrarMultiplicar =
    esTrabajo &&
    op.item &&
    !(op.item.precioSugerido > 0) &&
    op.cantidad > 1;

  const minFecha = diasAtrasISO(S.config.diasAtrasados ?? 7);
  const maxFecha = hoyISO();
  const notaObligatoria = op.pago === 'Pendiente' || op.item?.pideNota ||
    op.anteriores.some(l => l.item.pideNota);

  contenedor.innerHTML = `
    <div class="ot-cab"><h1>Registrar</h1>
      ${esTrabajo?`<button type="button" id="op-buscar" class="btn-ghost-sm">
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">
        <circle cx="10" cy="10" r="7"/><path d="M15 15L22 22"/></svg>Buscar servicio</button>`:''}
    </div>
    <div class="op-layout">
      <!-- COLUMNA IZQUIERDA: Selector y Catálogo -->
      <div class="op-col-cat">
        <div class="seg-control" role="group" aria-label="Tipo de movimiento">
          <button type="button" class="seg-btn ${esTrabajo ? 'active' : ''}" data-modo="Trabajo" aria-pressed="${esTrabajo}">
            Trabajo
          </button>
          <button type="button" class="seg-btn ${!esTrabajo ? 'active' : ''}" data-modo="Gasto" aria-pressed="${!esTrabajo}">
            Gasto
          </button>
        </div>

        ${esTrabajo ? `
          ${rapidos.length ? `
            <div class="card">
              <div class="card-head">
                <span class="card-title">Tarifas fijas</span>
                ${otro?`<button type="button" class="otro-directo" data-item-id="svc_28"
                  aria-pressed="${op.item?.id===otro.id || op.anteriores.some(l=>l.item.id===otro.id)}">＋ Otro trabajo</button>`:
                  '<span class="chip chip-soft">Servicios</span>'}
              </div>
              <div class="cat-grid fixed-rates">
                ${rapidos.map((s) => renderBotonCatalogo(s)).join('')}
              </div>
            </div>
          ` : ''}

          <div class="card">
            <div class="card-head">
              <span class="card-title">Servicios por categoría</span>
            </div>
            <div class="pill-row" role="group" aria-label="Categorías de servicio">
              ${grupos.map((c) => `
                <button type="button" class="pill ${op.catActiva === c ? 'active' : ''}" data-cat="${esc(c)}" aria-pressed="${op.catActiva===c}">
                  ${esc(c)}
                </button>
              `).join('')}
            </div>
            <div class="cat-grid">
              ${todosCat.length
                ? todosCat.map((s) => renderBotonCatalogo(s)).join('')
                : '<p class="muted-sm">No hay servicios activos en esta categoría.</p>'
              }
            </div>
          </div>
        ` : `
          <div class="card">
            <div class="card-head">
              <span class="card-title">Selecciona el tipo de gasto</span>
              <span class="chip chip-warn">Salida de caja</span>
            </div>
            <div class="cat-grid">
              ${gastos.length
                ? gastos.map((g) => renderBotonCatalogo(g)).join('')
                : '<p class="muted-sm">No hay gastos activos en el catálogo.</p>'
              }
            </div>
          </div>
        `}
      </div>

      <!-- COLUMNA DERECHA: Detalle, cobro y guardar -->
      <div class="op-col-form">
        <div class="card form-card">
          <h2>${iconoUI('detalle')}${esTrabajo ? 'Detalle del cobro' : 'Detalle del gasto'}</h2>
          ${op.anteriores.map((l,i) => `
            <div class="line"><span>${esc(l.item.nombre)} × ${l.cantidad} · ${q(l.monto)}</span>
            <button class="btn-ghost-sm" data-quitar="${i}">Quitar</button></div>`).join('')}
          <div class="sel-banner ${op.item ? 'has-item' : ''}">
            <div class="sel-icon">
              ${op.item ? svgIcon(op.item.icono, 22) : svgIcon('gen', 22)}
            </div>
            <div class="sel-info">
              <div class="sel-label">${esTrabajo ? 'Servicio seleccionado' : 'Gasto seleccionado'}</div>
              <div class="sel-name">${op.item ? esc(op.item.nombre) : 'Toca una opción del catálogo'}</div>
            </div>
            ${op.item ? `<button type="button" class="btn-ghost-sm" id="op-limpiar">${op.anteriores.length?'Quitar':'Limpiar'}</button>` : ''}
          </div>

          <div class="form-row-2">
            ${esTrabajo ? `
              <div class="field">
                <label>Cantidad</label>
                <div class="qty-box">
                  <button type="button" class="qty-btn" id="op-q-menos" aria-label="Menos">−</button>
                  <span class="qty-val" id="op-q-val">${op.cantidad}</span>
                  <button type="button" class="qty-btn" id="op-q-mas" aria-label="Más">+</button>
                </div>
              </div>
            ` : ''}

            <div class="field ${esTrabajo ? '' : 'span-2'}">
              <label for="op-monto">Total (Q)</label>
              <div class="input-prefix">
                <span>Q</span>
                <input
                  id="op-monto" ${op.item?.rapido ? 'readonly' : ''}
                  type="number"
                  inputmode="decimal"
                  step="0.01"
                  min="0"
                  placeholder="0.00"
                  value="${esc(op.monto)}"
                >
              </div>
            </div>
          </div>

          ${mostrarMultiplicar ? `
            <button type="button" class="btn-helper" id="op-mult" ${montoNum > 0 ? '' : 'hidden'}>
              ${op.unitario!=null?'Deshacer multiplicación · '+q(op.unitario):'¿Era c/u? ×'+op.cantidad+' = '+q(r2(montoNum*op.cantidad))}
            </button>
          ` : ''}

          <div class="field">
            <label>Forma de pago</label>
            <div class="pay-grid">
              ${pagos.map((p) => `
                <button type="button" class="pay-btn ${op.pago === p ? 'active' : ''} ${p === 'Pendiente' ? 'is-pend' : ''}" data-pago="${esc(p)}" aria-pressed="${op.pago===p}">
                  ${iconoUI(p)}${p === 'Pendiente' ? 'Fiado' : esc(p)}
                </button>
              `).join('')}
            </div>
          </div>

          ${esTrabajo ? `
            <div class="datos-auto"><div class="field">
              <label for="op-modelo">Modelo <span class="opt">(opcional)</span></label>
              <input type="text" maxlength="80" id="op-modelo" value="${esc(op.modelo)}" placeholder="Ej. Civic 2015">
            </div>
            <div class="field">
              <label for="op-placa">Placa <span class="opt">(opcional)</span></label>
              <input
                id="op-placa"
                type="text"
                maxlength="12"
                autocomplete="off"
                placeholder="Ej. P 123ABC"
                value="${esc(op.placa)}"
              >
            </div></div>
          ` : ''}

          ${!esTrabajo && op.item?.nombre !== RET ? `
            <div class="field"><label for="op-orden">Vincular a vehículo (opcional)</label>
            <select id="op-orden"><option value="">Sin vincular</option>
              ${S.ordenes.filter(o => !['Entregado','Cancelada'].includes(o.estado)).map(o =>
                `<option value="${esc(o.id)}" ${op.ordenId === o.id ? 'selected' : ''}>
                ${esc([o.codigo || o.id, o.placa, o.vehiculo].filter(Boolean).join(' · '))}</option>`).join('')}
            </select></div>` : ''}
          <div class="field">
            <label for="op-nota">
              ${op.pago === 'Pendiente' ? 'Cliente y teléfono' : 'Nota'} ${notaObligatoria ? '<span class="req">* obligatoria</span>' : '<span class="opt">(opcional)</span>'}
            </label>
            <input
              id="op-nota"
              type="text"
              maxlength="180"
              placeholder="${op.pago==='Pendiente'?'Nombre y teléfono del cliente':notaObligatoria ? 'Describe brevemente el trabajo o gasto' : 'Detalle adicional...'}"
              value="${esc(op.nota)}"
            >
          </div>

          <div class="fecha-toggle-row">
            <label class="check-inline">
              <input type="checkbox" id="op-fecha-chk" ${op.usarFechaOtra ? 'checked' : ''}>
              <span>Registrar con fecha/hora atrasada</span>
            </label>
          </div>

          ${op.usarFechaOtra ? `
            <div class="form-row-2">
              <div class="field">
                <label for="op-fecha">Fecha</label>
                <input id="op-fecha" type="date" min="${minFecha}" max="${maxFecha}" value="${esc(op.fecha)}">
              </div>
              <div class="field">
                <label for="op-hora">Hora</label>
                <input id="op-hora" type="time" value="${esc(op.hora)}">
              </div>
            </div>
          ` : ''}

          <div class="save-bar">
            <div class="save-total">
              <span>${esTrabajo ? (op.pago === 'Pendiente' ? 'Por cobrar' : 'Total') : 'Gasto'}</span>
              <strong id="op-total-txt">${q(total())}</strong>
            </div>
            <button type="button" class="btn-ghost-sm" id="op-detalle">Detalle${op.anteriores.length?' ('+(op.anteriores.length+1)+')':''}</button>
            <button type="button" class="btn-primary btn-lg" id="op-guardar" ${op.guardando || !op.item ? 'disabled' : ''}>
              ${op.guardando ? 'Guardando…' : 'Guardar'}
            </button>
          </div>
        </div>
      </div>
    </div>
  `;

  contenedor.querySelector('.op-layout').inert = op.guardando;
  enlazarEventos(contenedor);
}

function renderBotonCatalogo(item) {
  const linea=op.item?.id===item.id?op:op.anteriores.find(l=>l.item.id===item.id);
  const activo=!!linea;
  const icono = /^svc_0[1-8]$/.test(item.id)
    ? ilustracion(Number(item.id.slice(-1))-1) : svgIcon(item.icono,20);
  return `
    <button type="button" class="cat-btn ${activo ? 'active' : ''}" data-item-id="${esc(item.id)}" aria-pressed="${activo}">
      ${activo?`<span class="unidades">×${linea.cantidad}</span>`:''}
      <span class="cat-ico">${icono}</span>
      <span class="cat-name">${esc(item.nombre)}</span>
      ${item.precioSugerido > 0 ? `<span class="cat-price${q(item.precioSugerido).length>6?' largo':''}">${q(item.precioSugerido)}</span>` : ''}
    </button>
  `;
}

function enlazarEventos(contenedor) {
  contenedor.querySelectorAll('[data-quitar]').forEach(btn => {
    btn.onclick = () => {
      op.anteriores.splice(Number(btn.dataset.quitar), 1);
      renderOperacion(contenedor);
    };
  });
  contenedor.querySelector('#op-modelo')?.addEventListener('input', e => op.modelo = e.target.value);
  contenedor.querySelector('#op-orden')?.addEventListener('change', e => op.ordenId = e.target.value);
  // Cambiar Trabajo / Gasto
  contenedor.querySelectorAll('[data-modo]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const nuevo = btn.dataset.modo;
      if (nuevo === op.modo) return;
      op.modo = nuevo;
      resetFormulario(true);
      renderOperacion(contenedor);
    });
  });

  // Cambiar categoría de servicios
  contenedor.querySelectorAll('[data-cat]').forEach((btn) => {
    btn.addEventListener('click', () => {
      op.catActiva = btn.dataset.cat;
      renderOperacion(contenedor);
    });
  });

  function elegir(id) {
    const encontrado=S.catalogo.find(i=>i.id===id && i.activo!==false);
    if(!encontrado) return toast('El servicio ya no está disponible.',true);
    if(encontrado.tipo==='Servicio' && !encontrado.rapido) op.catActiva=encontrado.categoria;
    seleccionarItem(encontrado);
    renderOperacion(contenedor);
    if(!(encontrado.precioSugerido>0)) contenedor.querySelector('#op-monto')?.focus();
  }
  contenedor.querySelectorAll('[data-item-id]').forEach(btn=>{
    btn.addEventListener('click',()=>elegir(btn.dataset.itemId));
  });
  const buscar=contenedor.querySelector('#op-buscar');
  if(buscar) buscar.onclick=()=>{
    const d=ventana('Buscar servicio',`<label>Nombre o categoría<input id="buscar-servicio" type="search"
      placeholder="Ej. frenos" autocomplete="off"></label><div class="servicios-ot"></div>`);
    buscarServicios(d,serviciosActivos(),id=>{d.close();elegir(id);});
  };

  // Limpiar selección
  const btnLimpiar = contenedor.querySelector('#op-limpiar');
  if (btnLimpiar) {
    btnLimpiar.addEventListener('click', () => {
      const anterior=op.anteriores.pop();
      if(anterior) Object.assign(op,{item:anterior.item,cantidad:anterior.cantidad,unitario:anterior.unitario,monto:String(anterior.monto)});
      else resetFormulario(true);
      renderOperacion(contenedor);
    });
  }

  // Cantidad
  const btnMenos = contenedor.querySelector('#op-q-menos');
  const btnMas = contenedor.querySelector('#op-q-mas');
  if (btnMenos) {
    btnMenos.addEventListener('click', () => {
      cambiarCantidad(-1);
      renderOperacion(contenedor);
    });
  }
  if (btnMas) {
    btnMas.addEventListener('click', () => {
      cambiarCantidad(1);
      renderOperacion(contenedor);
    });
  }

  // Monto (sin re-render completo para no perder el cursor en celular)
  const inpMonto = contenedor.querySelector('#op-monto');
  if (inpMonto) {
    inpMonto.addEventListener('input', (e) => {
      op.unitario = null;
      op.monto = e.target.value;
      const tot = contenedor.querySelector('#op-total-txt');
      if (tot) tot.textContent = q(total());
      // Actualiza el botón auxiliar si aplica
      const mult = contenedor.querySelector('#op-mult');
      if (mult) {
        mult.hidden = !(num(op.monto) > 0);
        mult.textContent = `¿Era c/u? ×${op.cantidad} = ${q(r2(num(op.monto) * op.cantidad))}`;
      }
    });
  }

  // Botón "¿Era c/u? ×N"
  const btnMult = contenedor.querySelector('#op-mult');
  if (btnMult) {
    btnMult.addEventListener('click', () => {
      if (op.unitario!=null) {
        op.monto=String(op.unitario);
        op.unitario=null;
      } else {
        op.unitario=num(op.monto);
        op.monto=String(r2(op.unitario*op.cantidad));
      }
      renderOperacion(contenedor);
    });
  }

  // Forma de pago
  contenedor.querySelectorAll('[data-pago]').forEach((btn) => {
    btn.addEventListener('click', () => {
      op.pago = btn.dataset.pago;
      renderOperacion(contenedor);
    });
  });

  // Placa
  const inpPlaca = contenedor.querySelector('#op-placa');
  if (inpPlaca) {
    inpPlaca.addEventListener('input', (e) => {
      op.placa = e.target.value.toUpperCase();
    });
    inpPlaca.addEventListener('blur', (e) => {
      op.placa = normPlaca(e.target.value);
      e.target.value = op.placa;
    });
  }

  // Nota
  const inpNota = contenedor.querySelector('#op-nota');
  if (inpNota) {
    inpNota.addEventListener('input', (e) => {
      op.nota = e.target.value;
    });
  }

  // Fecha/hora atrasada
  const chkFecha = contenedor.querySelector('#op-fecha-chk');
  if (chkFecha) {
    chkFecha.addEventListener('change', (e) => {
      op.usarFechaOtra = e.target.checked;
      if (op.usarFechaOtra) {
        op.fecha = op.fecha || hoyISO();
        op.hora = op.hora || horaActual();
      }
      renderOperacion(contenedor);
    });
  }

  const inpFecha = contenedor.querySelector('#op-fecha');
  if (inpFecha) {
    inpFecha.addEventListener('change', (e) => {
      op.fecha = e.target.value || hoyISO();
    });
  }

  const inpHora = contenedor.querySelector('#op-hora');
  if (inpHora) {
    inpHora.addEventListener('change', (e) => {
      op.hora = e.target.value || horaActual();
    });
  }

  contenedor.querySelector('#op-detalle').onclick = () =>
    contenedor.querySelector('.form-card').scrollIntoView({ block:'start' });

  // Guardar
  const btnGuardar = contenedor.querySelector('#op-guardar');
  if (btnGuardar) {
    btnGuardar.addEventListener('click', () => guardarMovimiento(contenedor));
  }
}

async function guardarMovimiento(contenedor) {
  if (op.guardando) return;

  if (S.tab !== 'reg' || S.errorCarga) return;
  if (!S.perfil || !S.user) {
    toast('Primero selecciona tu perfil arriba.', true);
    return;
  }
  if (!op.item) {
    toast('Selecciona un servicio o gasto del catálogo.', true);
    return;
  }

  const monto = r2(num(op.monto));
  if (!(monto > 0) || monto > 100000) {
    toast('Ingresa un monto válido mayor a Q0.', true);
    const inp = contenedor.querySelector('#op-monto');
    if (inp) inp.focus();
    return;
  }

  const nota = String(op.nota || '').trim();
  if ((op.pago === 'Pendiente' || op.item.pideNota || op.anteriores.some(l => l.item.pideNota)) && !nota) {
    toast('Este concepto requiere una nota breve.', true);
    const inp = contenedor.querySelector('#op-nota');
    if (inp) inp.focus();
    return;
  }

  const fecha = op.usarFechaOtra ? (op.fecha || hoyISO()) : hoyISO();
  const hora = op.usarFechaOtra ? (op.hora || horaActual()) : horaActual();
  const minFecha = diasAtrasISO(S.config.diasAtrasados ?? 7);
  if (fecha < minFecha || fecha > hoyISO() || (fecha === hoyISO() && hora > horaActual())) {
    toast(`La fecha debe estar entre ${minFecha} y hoy.`, true);
    return;
  }

  const esTrabajo = op.modo === 'Trabajo';
  const esRetiro = !esTrabajo && op.item.nombre === RET;
  const tipo = esTrabajo ? 'Trabajo' : (esRetiro ? 'Retiro' : 'Gasto');
  const estado = esTrabajo
    ? (op.pago === 'Pendiente' ? 'Por cobrar' : 'Pagado')
    : '—';

  if (!S.conectado && esRetiro) return toast('Los retiros requieren conexión.', true);
  if (esRetiro && !puedeVerFinanzas()) return toast('Solo el dueño y el administrador registran retiros.', true);
  if (op.ordenId && !S.ordenes.some(o => o.id === op.ordenId && !['Entregado','Cancelada'].includes(o.estado))) {
    return toast('Revisa la orden vinculada.', true);
  }
  const seleccion = [...op.anteriores, { item: op.item, cantidad: op.cantidad, monto }];
  const lineas = [];
  for (const l of seleccion) {
    const actual = S.catalogo.find(c => c.id === l.item.id && c.activo !== false);
    if (!actual || actual.nombre !== l.item.nombre || (actual.rapido && r2(actual.precioSugerido*l.cantidad) !== l.monto)
        || !(l.monto > 0) || l.monto > 100000 || (actual.pideNota && !nota)) {
      return toast('Revisa los precios y notas del catálogo antes de guardar.', true);
    }
    lineas.push({ catalogoId: actual.id, fija:!!actual.rapido, concepto: actual.nombre, categoria: actual.categoria,
      cantidad: l.cantidad, monto: l.monto });
  }
  const suma = total();
  if (suma > 100000) return toast('El total supera Q100,000.', true);
  const usuario = S.user.uid;
  const registro = {
    fecha, hora, tipo, estado, lineas, nota, perfil: S.perfil, pago: op.pago, monto: suma,
    categoria: lineas.length === 1 ? lineas[0].categoria : 'Varios',
    concepto: lineas.map(l => l.concepto).join(' + '),
    cantidad: lineas.reduce((n,l) => n + l.cantidad, 0),
    fechaPago: estado === 'Pagado' ? fecha : '',
    comision: 0,
    placa: esTrabajo ? normPlaca(op.placa) : '',
    modelo: esTrabajo ? op.modelo.trim() : '',
    ordenId: tipo === 'Gasto' ? op.ordenId : '',
    creadoPorUid: usuario, creadoPorNombre: S.usuario.nombre || S.perfil
  };
  const ref=doc(collection(db,'registros'));
  const id=ref.id;
  const guardarLocal=async intento=>{
    await encolar(registro,id,intento);
    if(S.user?.uid!==usuario) return;
    resetFormulario();
    toast('Guardado en este dispositivo · Pendiente de envío.');
  };
  if(registro.pago==='Tarjeta') {
    registro.tasaComision=ajustesMes(S.config,fecha.slice(0,7)).comisionPct??0;
    registro.comision=r2(suma*registro.tasaComision);
  }
  op.guardando = true;
  renderOperacion(contenedor);
  try {
    // Una transacción confirma el registro completo junto con su número.
    if(!S.conectado) { await guardarLocal(false); return; }
    await conSecuencia('seqReg',async (tx,siguiente)=>{
      if (registro.pago==='Tarjeta') {
        const cfg=(await tx.get(doc(db,'config','general'))).data()||{};
        registro.tasaComision=ajustesMes(cfg,fecha.slice(0,7)).comisionPct??0;
        registro.comision=r2(suma*registro.tasaComision);
      }
      const correlativo=await siguiente();
      tx.set(ref, {...registro, correlativo, creadoEn:serverTimestamp(), ...(id?{idOperacion:id}:{})});
    });
    if (S.user?.uid !== usuario) return;
    resetFormulario();
    toast('Guardado · ' + q(suma), false, {
      label: 'Deshacer',
      fn: async () => {
        if (S.user?.uid !== usuario) return;
        try {
          await anularMovimiento({...registro, id:ref.id}, 'Deshacer inmediatamente después de guardar');
          toast('Registro anulado.');
        } catch {
          toast('No se pudo anular. Revisa la caja.', true);
        }
      }
    });
  } catch (error) {
    if (S.user?.uid !== usuario) return;
    if(!esRetiro && sinRed(error)) {
      try { await guardarLocal(true); return; }
      catch(local) { error=local; }
    }
    toast(error instanceof Aviso?error.message:'No se guardó. Revisa tu conexión y los permisos.',true);
  } finally {
    if (S.user?.uid === usuario) {
      op.guardando = false;
      if (S.tab === 'reg') renderOperacion(contenedor);
    }
  }
}
