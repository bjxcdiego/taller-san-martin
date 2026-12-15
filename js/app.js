/**
 * Taller San Martín · Controlador principal (Login, Perfiles, Navegación y Vistas)
 */

import {
  configIncompleta,
  login,
  logout,
  onAuthChange
} from './firebase.js';
import {
  S,
  suscribir,
  esAdmin,
  puedeVerFinanzas,
  perfilesActivos,
  perfilActualObj,
  setPerfil,
  ordenesActivasCount,
  resumenHoy,
  cargarUsuarioAutorizado,
  iniciarSincronizacion,
  reiniciarEstadoSesion,
  asegurarDatosIniciales
} from './state.js';
import { $, esc, rolLabel, toast } from './utils.js';
import { renderOperacion } from './operacion.js';

const TABS_DEF = [
  {
    id: 'reg',
    label: 'Registrar',
    permiso: () => true,
    icon: '<path d="M12 5v14M5 12h14"/>'
  },
  {
    id: 'ot',
    label: 'En taller',
    permiso: () => true,
    badge: () => ordenesActivasCount(),
    icon: '<path d="M14.7 6.3a4 4 0 0 0-5.4 5.1L3 17.7 6.3 21l6.3-6.3a4 4 0 0 0 5.1-5.4l-2.6 2.6-2.4-.7-.7-2.4z"/>'
  },
  {
    id: 'hoy',
    label: 'Hoy / Caja',
    permiso: () => true,
    badge: () => resumenHoy().r.np,
    icon: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M3 10h18M7 15h3"/>'
  },
  {
    id: 'fin',
    label: 'Finanzas',
    permiso: () => puedeVerFinanzas(),
    icon: '<path d="M4 19h16M7 16V9M12 16V5M17 16v-4"/>'
  },
  {
    id: 'admin',
    label: 'Admin',
    permiso: () => esAdmin(),
    icon: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09a1.65 1.65 0 0 0-1-1.51 1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09a1.65 1.65 0 0 0 1.51-1 1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33h.08a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51h.08a1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82v.08a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/>'
  }
];

const modulosDinamicos = {
  ot: { ruta: './ordenes.js', fn: 'renderOrdenes', fase: 'Fase 2', titulo: 'En taller (Órdenes de trabajo)' },
  hoy: { ruta: './cierres.js', fn: 'renderCierres', fase: 'Fase 3', titulo: 'Hoy / Caja (Fiados y cierres)' },
  fin: { ruta: './finanzas.js', fn: 'renderFinanzas', fase: 'Fase 4', titulo: 'Finanzas (Mensual y Anual)' },
  admin: { ruta: './admin.js', fn: 'renderAdmin', fase: 'Fase 4', titulo: 'Administración del taller' }
};

const cacheModulos = {};
let eligiendoPerfilManual = false;

/* =================== CONTROL DE PANTALLAS =================== */

function mostrarPantalla(id) {
  ['view-loading', 'view-login', 'view-perfil', 'app-shell'].forEach((v) => {
    const el = $(v);
    if (el) el.hidden = v !== id;
  });
}

function mostrarErrorLogin(msg) {
  const box = $('login-err');
  if (!box) return;
  box.textContent = msg || '';
  box.hidden = !msg;
}

/* =================== SELECTOR DE PERFIL =================== */

function renderSelectorPerfil() {
  const lista = $('perfil-lista');
  if (!lista) return;

  const activos = perfilesActivos();
  const btnCancelar = $('perfil-cancelar');
  if (btnCancelar) {
    btnCancelar.hidden = !(eligiendoPerfilManual && S.perfil);
  }

  if (!activos.length) {
    lista.innerHTML = '<p class="muted-sm">Cargando perfiles del taller...</p>';
    return;
  }

  lista.innerHTML = activos.map((p) => {
    const inicial = esc((p.nombre || '?').slice(0, 1).toUpperCase());
    const color = esc(p.color || '#073247');
    const actual = p.nombre === S.perfil;
    return `
      <button type="button" class="perfil-card ${actual ? 'active' : ''}" data-perfil="${esc(p.nombre)}">
        <span class="perfil-avatar" style="background:${color}">${inicial}</span>
        <span class="perfil-meta">
          <strong>${esc(p.nombre)}</strong>
          <span>${esc(p.descripcion || 'Equipo Taller San Martín')}</span>
        </span>
        ${actual ? '<span class="chip chip-soft">Actual</span>' : ''}
      </button>
    `;
  }).join('');

  lista.querySelectorAll('[data-perfil]').forEach((btn) => {
    btn.addEventListener('click', () => {
      eligiendoPerfilManual = false;
      setPerfil(btn.dataset.perfil);
      toast(`Perfil activo: ${btn.dataset.perfil}`);
      actualizarInterfaz('perfil');
    });
  });
}

/* =================== NAVEGACIÓN (MÓVIL + ESCRITORIO) =================== */

function tabsPermitidas() {
  return TABS_DEF.filter((t) => t.permiso());
}

function renderNavegacion() {
  const tabs = tabsPermitidas();
  if (!tabs.some((t) => t.id === S.tab)) {
    S.tab = tabs[0]?.id || 'reg';
  }

  const navHtml = tabs.map((t) => {
    const count = typeof t.badge === 'function' ? t.badge() : 0;
    return `
      <button type="button" class="nav-btn ${S.tab === t.id ? 'active' : ''}" data-tab="${t.id}">
        <span class="nav-ico">
          <svg width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
            ${t.icon}
          </svg>
          ${count > 0 ? `<span class="nav-badge">${count > 99 ? '99+' : count}</span>` : ''}
        </span>
        <span class="nav-lbl">${esc(t.label)}</span>
      </button>
    `;
  }).join('');

  const bottomNav = $('bottom-nav');
  const sideNav = $('side-nav');
  if (bottomNav) bottomNav.innerHTML = navHtml;
  if (sideNav) sideNav.innerHTML = navHtml;

  document.querySelectorAll('[data-tab]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const nueva = btn.dataset.tab;
      if (nueva === S.tab) return;
      S.tab = nueva;
      renderNavegacion();
      renderVistaActiva();
      window.scrollTo({ top: 0, behavior: 'instant' });
    });
  });

  // Actualiza el encabezado y botones de perfil
  const pObj = perfilActualObj();
  const color = pObj?.color || '#073247';
  const nombrePerfil = S.perfil || 'Sin perfil';
  const rolTexto = rolLabel(S.usuario?.rol);

  const chipMob = $('btn-perfil-mob');
  if (chipMob) {
    chipMob.innerHTML = `
      <span class="dot" style="background:${esc(color)}"></span>
      <span>${esc(nombrePerfil)}</span>
    `;
  }

  const sideUser = $('side-user-info');
  if (sideUser) {
    sideUser.innerHTML = `
      <span class="perfil-avatar sm" style="background:${esc(color)}">${esc(nombrePerfil.slice(0, 1).toUpperCase())}</span>
      <span class="side-user-txt">
        <strong>${esc(nombrePerfil)}</strong>
        <span>${esc(S.usuario?.nombre || '')} · ${esc(rolTexto)}</span>
      </span>
    `;
  }

  const netDot = $('net-status');
  if (netDot) {
    netDot.classList.toggle('offline', !S.conectado);
    netDot.title = S.conectado ? 'Conectado en tiempo real' : 'Sin conexión (guardando en caché local)';
  }
}

/* =================== RENDER DE PESTAÑA ACTIVA =================== */

async function renderVistaActiva() {
  const main = $('main-view');
  if (!main) return;

  if (S.tab === 'reg') {
    renderOperacion(main);
    return;
  }

  const meta = modulosDinamicos[S.tab];
  if (!meta) return;

  // Si ya se cargó el módulo, renderiza directo
  if (cacheModulos[S.tab]) {
    cacheModulos[S.tab](main);
    return;
  }

  // Intenta cargar el módulo de la fase correspondiente
  try {
    const mod = await import(meta.ruta);
    if (typeof mod[meta.fn] === 'function') {
      cacheModulos[S.tab] = mod[meta.fn];
      cacheModulos[S.tab](main);
      return;
    }
  } catch {
    // Aún no se ha subido el archivo de esta fase
  }

  main.innerHTML = `
    <div class="card placeholder-card">
      <span class="chip chip-soft">${esc(meta.fase)}</span>
      <h2>${esc(meta.titulo)}</h2>
      <p class="muted-sm">
        Esta sección ya está conectada al menú y lista para activarse en cuanto subamos
        <strong>${esc(meta.ruta.replace('./', 'js/'))}</strong> en la ${esc(meta.fase)}.
      </p>
    </div>
  `;
}

function actualizarInterfaz(origen = 'general') {
  if (!S.user || !S.usuario) return;

  if (!S.cargado) {
    mostrarPantalla('view-loading');
    return;
  }

  if (!S.perfil || eligiendoPerfilManual) {
    mostrarPantalla('view-perfil');
    renderSelectorPerfil();
    return;
  }

  mostrarPantalla('app-shell');
  renderNavegacion();

  // Evita re-renderizar el formulario de Registrar si el usuario está escribiendo en otro cambio de fondo
  const focoEnInput =
    S.tab === 'reg' &&
    document.activeElement &&
    ['INPUT', 'TEXTAREA', 'SELECT'].includes(document.activeElement.tagName) &&
    origen !== 'listo' &&
    origen !== 'perfil';

  if (!focoEnInput) {
    renderVistaActiva();
  }
}

/* =================== EVENTOS GLOBALES =================== */

function enlazarEventosBase() {
  // Formulario de Login
  const formLogin = $('form-login');
  if (formLogin) {
    formLogin.addEventListener('submit', async (e) => {
      e.preventDefault();
      if (configIncompleta) {
        mostrarErrorLogin('Falta pegar tu firebaseConfig en js/firebase.js.');
        return;
      }

      const email = $('login-email')?.value || '';
      const pass = $('login-pass')?.value || '';
      const btn = $('login-btn');

      mostrarErrorLogin('');
      if (btn) {
        btn.disabled = true;
        btn.textContent = 'Entrando...';
      }

      try {
        await login(email, pass);
      } catch (err) {
        console.error(err);
        let msg = 'No se pudo iniciar sesión. Revisa tu correo y contraseña.';
        if (err.code === 'auth/invalid-credential' || err.code === 'auth/wrong-password' || err.code === 'auth/user-not-found') {
          msg = 'Correo o contraseña incorrectos.';
        } else if (err.code === 'auth/too-many-requests') {
          msg = 'Demasiados intentos. Espera un minuto y vuelve a intentar.';
        } else if (err.code === 'auth/network-request-failed') {
          msg = 'Sin conexión a internet.';
        }
        mostrarErrorLogin(msg);
      } finally {
        if (btn) {
          btn.disabled = false;
          btn.textContent = 'Entrar al taller';
        }
      }
    });
  }

  // Abrir selector de perfil manualmente
  const abrirPerfil = () => {
    eligiendoPerfilManual = true;
    actualizarInterfaz('perfil');
  };
  $('btn-perfil-mob')?.addEventListener('click', abrirPerfil);
  $('btn-perfil-desk')?.addEventListener('click', abrirPerfil);

  // Cancelar cambio manual de perfil
  $('perfil-cancelar')?.addEventListener('click', () => {
    eligiendoPerfilManual = false;
    actualizarInterfaz('perfil');
  });

  // Cerrar sesión
  const hacerLogout = async () => {
    if (!confirm('¿Cerrar sesión en este dispositivo?')) return;
    eligiendoPerfilManual = false;
    await logout();
    toast('Sesión cerrada.');
  };
  $('btn-logout-desk')?.addEventListener('click', hacerLogout);
  $('btn-logout-perfil')?.addEventListener('click', hacerLogout);

  // Estado de red
  window.addEventListener('online', () => {
    S.conectado = true;
    renderNavegacion();
    toast('Conexión restaurada.');
  });
  window.addEventListener('offline', () => {
    S.conectado = false;
    renderNavegacion();
    toast('Sin internet. Los cambios se sincronizarán al volver.', true);
  });
}

/* =================== ARRANQUE =================== */

function registrarServiceWorker() {
  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('./sw.js').catch(() => {
      // No bloquea la app si falla el registro del SW
    });
  }
}

function init() {
  enlazarEventosBase();
  registrarServiceWorker();
  suscribir((origen) => actualizarInterfaz(origen));

  if (configIncompleta) {
    mostrarPantalla('view-login');
    mostrarErrorLogin('Falta configurar firebaseConfig en js/firebase.js.');
    return;
  }

  onAuthChange(async (user) => {
    if (!user) {
      reiniciarEstadoSesion();
      mostrarPantalla('view-login');
      return;
    }

    mostrarPantalla('view-loading');
    try {
      const authRes = await cargarUsuarioAutorizado(user.uid);
      if (!authRes.ok) {
        await logout();
        mostrarPantalla('view-login');
        mostrarErrorLogin(authRes.msg);
        return;
      }

      S.user = user;

      // Si entra el admin por primera vez con la BD vacía, precarga catálogo, perfiles y config
      if (esAdmin()) {
        try {
          const creo = await asegurarDatosIniciales();
          if (creo) toast('Catálogo y configuración inicial cargados.');
        } catch (err) {
          console.error('Error en carga inicial:', err);
        }
      }

      iniciarSincronizacion();
    } catch (err) {
      console.error('Error verificando usuario:', err);
      await logout();
      mostrarPantalla('view-login');
      mostrarErrorLogin('No se pudo verificar tu cuenta en Firestore.');
    }
  });
}

init();
