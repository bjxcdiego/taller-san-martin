/**
 * Taller San Martín · Utilidades compartidas (fechas GT, moneda, placas, íconos, UI y CSV)
 */

export const TZ = 'America/Guatemala';
export const RET = 'Retiro personal';

export const CATEGORIAS_SVC = [
  'Pinchazos',
  'Aros y soldadura',
  'Escapes',
  'Mecánica rápida',
  'Mecánica general'
];

export const ESTADOS_OT = [
  'Recibido',
  'Esp. repuesto',
  'En proceso',
  'Listo',
  'Entregado',
  'Cancelada'
];

export const PAGOS_TRABAJO = ['Efectivo', 'Transferencia', 'Tarjeta', 'Pendiente'];
export const PAGOS_GASTO = ['Efectivo', 'Transferencia'];
export const CATS_FIJ = ['Renta', 'Servicios', 'Sueldos', 'Impuestos', 'Otros'];
export const MESES = [
  'Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio',
  'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre'
];

/* =================== DOM Y TEXTO =================== */

export const $ = (id) => document.getElementById(id);

export function esc(s) {
  return String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;'
  }[c]));
}

export function rolLabel(rol) {
  if (rol === 'admin') return 'Admin';
  if (rol === 'dueno') return 'Dueño';
  return 'Operador';
}

export function normPlaca(v) {
  const s = String(v || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 12);
  const m = s.match(/^([A-Z]{1,3})(\d{3}[A-Z]{3})$/);
  return m ? `${m[1]} ${m[2]}` : s;
}

export function uid(prefijo = '') {
  const base = Date.now().toString(36) + Math.random().toString(36).slice(2, 9);
  return prefijo ? `${prefijo}_${base}` : base;
}

/* =================== NÚMEROS Y MONEDA =================== */

export function r2(n) {
  return Math.round((Number(n) || 0) * 100) / 100;
}

export function num(v) {
  const n = parseFloat(String(v == null ? '' : v).replace(',', '.'));
  return Number.isFinite(n) ? n : 0;
}

export function q(n) {
  return 'Q' + Number(n || 0).toLocaleString('es-GT', {
    minimumFractionDigits: Number.isInteger(Number(n || 0)) ? 0 : 2,
    maximumFractionDigits: 2
  });
}

export function q2(n) {
  return 'Q' + Number(n || 0).toLocaleString('es-GT', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2
  });
}

export function q0(n) {
  return 'Q' + Math.round(Number(n || 0)).toLocaleString('es-GT');
}

export function p2(n) {
  return String(n).padStart(2, '0');
}

/* =================== FECHAS (HORA GUATEMALA) =================== */

function partesGT(date = new Date()) {
  const fmt = new Intl.DateTimeFormat('en-CA', {
    timeZone: TZ,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false
  });
  const map = {};
  fmt.formatToParts(date).forEach((p) => {
    if (p.type !== 'literal') map[p.type] = p.value;
  });
  // Algunos navegadores devuelven '24' a medianoche con hour12: false
  const hora = map.hour === '24' ? '00' : map.hour;
  return {
    y: map.year,
    m: map.month,
    d: map.day,
    hh: hora,
    mm: map.minute
  };
}

export function hoyISO() {
  const p = partesGT();
  return `${p.y}-${p.m}-${p.d}`;
}

export function horaActual() {
  const p = partesGT();
  return `${p.hh}:${p.mm}`;
}

export function ahoraTexto() {
  const p = partesGT();
  return `${p.d}/${p.m}/${p.y} ${p.hh}:${p.mm}`;
}

export function diasAtrasISO(dias) {
  const d = new Date(Date.now() - Math.max(0, Number(dias) || 0) * 86400000);
  const p = partesGT(d);
  return `${p.y}-${p.m}-${p.d}`;
}

export function dmy(iso) {
  const a = String(iso || '').split('-');
  return a.length === 3 ? `${a[2]}/${a[1]}/${a[0]}` : String(iso || '');
}

export function diasEntre(isoDesde, isoHasta = hoyISO()) {
  if (!isoDesde || !isoHasta) return 0;
  const a = new Date(`${isoDesde}T12:00:00Z`).getTime();
  const b = new Date(`${isoHasta}T12:00:00Z`).getTime();
  if (!Number.isFinite(a) || !Number.isFinite(b)) return 0;
  return Math.max(0, Math.round((b - a) / 86400000));
}

export function tsToTexto(ts) {
  if (!ts) return '';
  if (typeof ts === 'string') return ts;
  const date = typeof ts.toDate === 'function' ? ts.toDate() : (ts instanceof Date ? ts : null);
  if (!date) return '';
  const p = partesGT(date);
  return `${p.d}/${p.m}/${p.y} ${p.hh}:${p.mm}`;
}

/* =================== ALMACENAMIENTO LOCAL =================== */

export const store = {
  get(clave, defecto = '') {
    try {
      const v = localStorage.getItem(clave);
      return v == null ? defecto : v;
    } catch {
      return defecto;
    }
  },
  set(clave, valor) {
    try {
      if (valor == null || valor === '') localStorage.removeItem(clave);
      else localStorage.setItem(clave, String(valor));
    } catch {
      // Ignora si el navegador bloquea storage
    }
  },
  del(clave) {
    try {
      localStorage.removeItem(clave);
    } catch {
      // Ignora
    }
  }
};

/* =================== AVISOS FLOTANTES (TOAST) =================== */

let toastTimer = null;

export function toast(mensaje, esError = false, accion = null) {
  const el = $('toast');
  const msg = $('tmsg');
  const btn = $('undo');
  if (!el || !msg) return;

  msg.textContent = mensaje;
  el.classList.toggle('bad', !!esError);

  if (btn) {
    btn.hidden = !accion;
    if (accion) {
      btn.textContent = accion.label || 'Deshacer';
      btn.onclick = () => {
        el.classList.remove('on');
        if (typeof accion.fn === 'function') accion.fn();
      };
    } else {
      btn.onclick = null;
    }
  }

  el.classList.add('on');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    el.classList.remove('on');
  }, esError ? 5500 : accion ? 4500 : 2600);
}

/* =================== EXPORTACIÓN CSV (EXCEL) =================== */

export function descargarCSV(nombreArchivo, encabezados, filas) {
  const escaparCelda = (val) => {
    const texto = String(val ?? '');
    const s = (typeof val === 'string' && /^\s*[=+@-]/.test(texto) ? "'" + texto : texto).replace(/"/g, '""');
    return /[",\n\r;]/.test(s) ? `"${s}"` : s;
  };
  const lineas = [
    encabezados.map(escaparCelda).join(','),
    ...filas.map((f) => f.map(escaparCelda).join(','))
  ];
  const blob = new Blob(['\uFEFF' + lineas.join('\r\n')], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = nombreArchivo.endsWith('.csv') ? nombreArchivo : `${nombreArchivo}.csv`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/* =================== ÍCONOS SVG DEL CATÁLOGO =================== */

export const IC = {
  pin: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="4"/>',
  cal: '<circle cx="12" cy="13" r="7"/><path d="M12 13l3-3M9 3h6M12 3v3"/>',
  lla: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="3"/><path d="M12 3v3M12 18v3M3 12h3M18 12h3"/>',
  esc: '<path d="M2 10h10l3-2h3v8h-3l-3-2H2z"/><circle cx="21" cy="9" r="1.2"/><circle cx="21.5" cy="14.5" r="1"/>',
  sil: '<rect x="3" y="7" width="13" height="10" rx="4"/><path d="M16 12h5"/>',
  aro: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="2"/><path d="M12 3v7M5 16l5.3-3M19 16l-5.3-3"/>',
  sol: '<path d="M13 2 6 13h5l-1 9 7-11h-5z"/>',
  mec: '<path d="M14.7 6.3a4 4 0 0 0-5.4 5.1L3 17.7 6.3 21l6.3-6.3a4 4 0 0 0 5.1-5.4l-2.6 2.6-2.4-.7-.7-2.4z"/>',
  dia: '<rect x="3" y="4" width="18" height="14" rx="2"/><path d="M7 11h2l2-3 2 6 2-3h2"/>',
  fre: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="3"/><path d="M17 5a9 9 0 0 1 2 7"/>',
  sus: '<path d="M12 3v3M8 7h8l-8 3h8l-8 3h8l-8 3h8M12 18v3"/>',
  ace: '<path d="M12 3s6 7 6 11a6 6 0 0 1-12 0c0-4 6-11 6-11z"/>',
  mot: '<rect x="4" y="8" width="16" height="10" rx="2"/><path d="M8 8V5h8v3M2 11v4M22 11v4"/>',
  tra: '<circle cx="7" cy="7" r="2"/><circle cx="17" cy="7" r="2"/><circle cx="7" cy="17" r="2"/><circle cx="17" cy="17" r="2"/><path d="M7 9v6M17 9v6M7 12h10"/>',
  otro: '<rect x="3" y="3" width="18" height="18" rx="5"/><path d="M8 12h8M12 8v8"/>',
  rep: '<path d="M21 8 12 3 3 8v8l9 5 9-5z"/><path d="M3 8l9 5 9-5M12 13v8"/>',
  her: '<path d="M3 21l7-7M14.5 3.5a4 4 0 0 0 5.6 5.6L17 12l-5-5z"/><path d="M8 13l3 3"/>',
  alq: '<path d="M3 11 12 4l9 7"/><path d="M5 10v10h14V10"/><path d="M10 20v-5h4v5"/>',
  luz: '<path d="M13 2 7 12h4l-1 7 6-10h-4z"/><path d="M19 15c0 2-1.3 3.5-2.5 3.5S14 17 14 15s2.5-4 2.5-4 2.5 2 2.5 4z"/>',
  ayu: '<circle cx="12" cy="8" r="4"/><path d="M4 21c1-4 4.5-6 8-6s7 2 8 6"/>',
  ret: '<rect x="3" y="6" width="18" height="13" rx="3"/><path d="M16 12.5h2M3 10h18"/>',
  gen: '<rect x="3" y="3" width="18" height="18" rx="5"/><path d="M8 12h8M12 8v8"/>'
};

export function svgIcon(clave, tam = 20) {
  const path = IC[clave] || IC.gen;
  return `<svg width="${tam}" height="${tam}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${path}</svg>`;
}
