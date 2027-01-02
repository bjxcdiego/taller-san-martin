import { iniciarBorradores } from './ficha-almacen.js';
import { limpiarConsultas } from './consulta.js';
import { practica } from './modo.js';
import { iniciarCola, sincronizar, sinRed } from './pendientes.js';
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
  puedeVerFinanzas,
  ordenesActivasCount,
  resumenHoy,
  cargarUsuarioAutorizado,
  iniciarSincronizacion,
  reiniciarEstadoSesion
} from './state.js';
import { $, esc, rolLabel, toast, hoyISO } from './utils.js';
import { renderOperacion, resetFormulario } from './operacion.js';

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
    label: 'Caja',
    permiso: () => true,
    badge: () => resumenHoy().r.np,
    icon: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M3 10h18M7 15h3"/>'
  },
  {
    id: 'hist',
    label: 'Registros',
    permiso: () => true,
    icon: '<rect x="4" y="3" width="16" height="18" rx="2"/><path d="M8 8h8M8 12h8M8 16h5"/>'
  },
  {
    id: 'fin',
    label: 'Finanzas',
    permiso: () => puedeVerFinanzas(),
    icon: '<path d="M4 19h16M7 16V9M12 16V5M17 16v-4"/>'
  },
  {
    id: 'admin',
    label: 'Administrar',
    permiso: () => puedeVerFinanzas(),
    icon: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09a1.65 1.65 0 0 0-1-1.51 1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09a1.65 1.65 0 0 0 1.51-1 1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33h.08a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51h.08a1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82v.08a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/>'
  }
];

const modulosDinamicos = {
  ot: { ruta: './ordenes.js', fn: 'renderOrdenes' },
  hoy: { ruta: './cierres.js', fn: 'renderCierres' },
  hist: { ruta: './registros.js', fn: 'renderRegistros' },
  fin: { ruta: './finanzas.js', fn: 'renderFinanzas' },
  admin: { ruta: './admin.js', fn: 'renderAdmin' }
};

const cacheModulos = {};
let versionVista = 0;

// Preparar el código no consulta datos ni dibuja secciones ocultas.
const cargas = new Map();
function prepararVista(tab) {
  const meta = modulosDinamicos[tab];
  if (!cargas.has(tab)) {
    const carga = import(meta.ruta).then(mod => cacheModulos[tab] = mod[meta.fn])
      .finally(() => cargas.delete(tab));
    cargas.set(tab, carga);
  }
  return cargas.get(tab);
}
let programado = false;
function anticiparVistas() {
  if (programado || navigator.connection?.saveData) return;
  programado = true;
  const preparar = () => {
    programado = false;
    if (!S.user || !S.usuario || !S.cargado || document.hidden) return;
    for (const {id} of tabsPermitidas()) {
      if (modulosDinamicos[id] && !cacheModulos[id]) {
        // Una descarga fallida en segundo plano se reintentará al abrir la sección.
        prepararVista(id).catch(() => {});
      }
    }
  };
  if (window.requestIdleCallback) window.requestIdleCallback(preparar, {timeout: 700});
  else window.setTimeout(preparar, 60);
}

// Las cantidades cambian al recibir datos, no al pulsar otra pestaña.
function marcarPestana() {
  document.querySelectorAll('[data-tab]').forEach(btn => {
    const activa = btn.dataset.tab === S.tab;
    btn.classList.toggle('active', activa);
    btn.setAttribute('aria-current', activa ? 'page' : 'false');
  });
}

/* =================== CONTROL DE PANTALLAS =================== */

function mostrarPantalla(id) {
  ['view-loading', 'view-login', 'view-error', 'app-shell'].forEach((v) => {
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

/* =================== NAVEGACIÓN (MÓVIL + ESCRITORIO) =================== */

function tabsPermitidas() {
  return TABS_DEF.filter((t) => t.permiso());
}

function renderNavegacion() {
  const tabs = tabsPermitidas();
  if (!tabs.some((t) => t.id === S.tab)) {
    S.tab = tabs[0]?.id || 'reg';
  }

  const cantidades = new Map(tabs.filter(t=>t.badge).map(t=>[t.id,t.badge()]));
  const navHtml = (items,movil=false) => items.map((t) => {
    const count = cantidades.get(t.id) || 0;
    return `
      <button type="button" aria-current="${S.tab === t.id ? 'page' : 'false'}" class="nav-btn ${S.tab === t.id ? 'active' : ''}" data-tab="${t.id}">
        <span class="nav-ico">
          <svg width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
            ${t.icon}
          </svg>
          ${count > 0 ? `<span class="nav-badge">${count > 99 ? '99+' : count}</span>` : ''}
        </span>
        <span class="nav-lbl">${esc(movil && t.id==='hoy' ? 'Caja' : t.label)}</span>
      </button>
    `;
  }).join('');

  const bottomNav = $('bottom-nav');
  const sideNav = $('side-nav');
  if (bottomNav) bottomNav.innerHTML = navHtml(tabs.filter(t=>t.id!=='admin'),true);
  const gestion = $('mobile-admin');
  if (gestion) gestion.innerHTML = navHtml(tabs.filter(t=>t.id==='admin'));
  if (sideNav) {
    const negocio=t=>['fin','admin'].includes(t.id);
    sideNav.innerHTML='<span class="nav-grupo">Operación</span>'+navHtml(tabs.filter(t=>!negocio(t)))+
      (tabs.some(negocio)?'<span class="nav-grupo">Gestión</span>'+navHtml(tabs.filter(negocio)):'');
  }
  $('estado-red').textContent=practica?'Práctica local':S.conectado?'En línea':'Sin conexión';
  $('estado-red').classList.toggle('sin-red',!S.conectado);

  document.querySelectorAll('[data-tab]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const nueva = btn.dataset.tab;
      const main=$('main-view');
      if(nueva===S.tab&&!main.retorno?.length&&!main.agenda&&!main.diaInforme) return;
      limpiarConsultas(main);
      if(nueva==='fin') {
        delete main.anual;
        delete main.fondos;
      }
      S.tab = nueva;
      marcarPestana();
      renderVistaActiva();
      window.scrollTo({ top: 0, behavior: 'instant' });
    });
  });

  // Actualiza el encabezado y botones de perfil

  const nombrePerfil = S.perfil || 'Sin perfil';
  const rolTexto = rolLabel(S.usuario?.rol);

  const chipMob = $('btn-perfil-mob');
  if (chipMob) {
    chipMob.setAttribute('aria-label',nombrePerfil+' · Cuenta y apariencia');
    chipMob.innerHTML = `
      <span class="avatar-mob">${esc(nombrePerfil.slice(0,1).toUpperCase())}</span>
      <span>${esc(nombrePerfil)}</span>
    `;
  }

  const sideUser = $('side-user-info');
  if (sideUser) {
    sideUser.innerHTML = `
      <span class="perfil-avatar sm">${esc(nombrePerfil.slice(0, 1).toUpperCase())}</span>
      <span class="side-user-txt">
        <strong>${esc(nombrePerfil)}</strong>
        <span>${esc(rolTexto)}</span>
      </span>
    `;
  }

  const aviso = $('connection');
  aviso.hidden = S.conectado;
  aviso.textContent = 'Sin conexión · Puedes guardar trabajos y gastos en Registrar. Los datos pueden estar desactualizados.';
  const netDot = $('net-status');
  if (netDot) {
    netDot.classList.toggle('offline', !S.conectado);
    netDot.title = S.conectado ? 'Conectado en tiempo real' : 'Sin conexión';
  }
}

/* =================== RENDER DE PESTAÑA ACTIVA =================== */

async function renderVistaActiva() {
  const version = ++versionVista;
  const main = $('main-view');
  if (!main) return;
  if (main.inert) {
    main.inert = false;
    main.removeAttribute('aria-busy');
  }

  if (S.tab === 'reg') {
    try {
      renderOperacion(main);
    } catch (error) {
      console.error('No se pudo abrir Registrar', error);
      main.textContent = 'No se pudo mostrar Registrar. Actualiza la página y revisa si hay tarifas en Administrar.';
    }
    return;
  }

  const tab = S.tab;
  if (!modulosDinamicos[tab]) return;
  if (cacheModulos[tab]) {
    cacheModulos[tab](main);
    return;
  }

  // Mantener la vista anterior inactiva durante una espera breve evita un destello.
  main.inert = true;
  main.setAttribute('aria-busy','true');
  const aviso = setTimeout(() => {
    if (version === versionVista) main.textContent = 'Cargando…';
  }, 160);
  try {
    const render = await prepararVista(tab);
    if (version !== versionVista || !S.user || S.tab !== tab) return;
    main.inert = false;
    render(main);
  } catch (error) {
    if (version !== versionVista) return;
    console.error(error);
    main.textContent = 'No se pudo abrir la sección. Intenta recargar la página.';
  } finally {
    clearTimeout(aviso);
    if (version === versionVista) {
      main.inert = false;
      main.removeAttribute('aria-busy');
    }
  }
}

let archivo21;
function actualizarInterfaz(origen = 'general') {
  if (!S.user || !S.usuario) return;

  if (S.errorCarga) {
    $('load-error').textContent = S.errorCarga;
    $('exit-error').hidden = false;
    mostrarPantalla('view-error');
    return;
  }
  if (!S.cargado) {
    mostrarPantalla('view-loading');
    return;
  }

  if(origen==='listo' && !practica){
    iniciarCola();
    const usuario=S.user;
    import('./seguimiento.js').then(m=>{
      if(S.user!==usuario)return;
      archivo21=m;m.conectar();
    }).catch(()=>toast('No se pudo conectar el archivo del taller.'));
  }
  if(origen==='ordenes'&&!practica)archivo21?.sincronizar();
  mostrarPantalla('app-shell');
  renderNavegacion();
  if (origen === 'listo') anticiparVistas();

  // Evita re-renderizar un formulario si el usuario está escribiendo en otro cambio de fondo
  const focoEnInput =
    document.activeElement &&
    ['INPUT', 'TEXTAREA', 'SELECT'].includes(document.activeElement.tagName) &&
    origen !== 'listo' &&
    origen !== 'perfil';

  if (!focoEnInput || ['hist','hoy','fin'].includes(S.tab)) {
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
        mostrarErrorLogin('Falta pegar tu firebaseConfig en js/nube.js.');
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

  // Cerrar sesión
  const hacerLogout = async () => {
    if(practica) return logout();
    const aviso=S.pendientes.length?'Hay envíos pendientes. Se conservarán aquí hasta que vuelvas a entrar con esta cuenta. ':'';
    if (!confirm(aviso+'¿Cerrar sesión en este dispositivo?')) return;

    await logout();
    toast('Sesión cerrada.');
  };
  $('btn-logout-desk')?.addEventListener('click', hacerLogout);
  $('exit-error').addEventListener('click', hacerLogout);
  for (const id of ['btn-perfil-mob', 'btn-perfil-desk']) {
    $(id).title = 'Cuenta y apariencia';
    $(id).addEventListener('click',()=>{
      $('cuenta-nombre').textContent=(S.perfil||'Mi cuenta')+' · '+rolLabel(S.usuario?.rol);
      $('cuenta').showModal();
    });
  }

  $('cuenta-cerrar').onclick=()=>$('cuenta').close();
  $('cuenta-salir').onclick=()=>{ $('cuenta').close(); hacerLogout(); };

  // La pestaña puede pasar la noche suspendida. No reemplazar el formulario de ingreso.
  let dia=hoyISO();
  function revisarDia() {
    if(document.visibilityState==='hidden' || !S.user || !S.cargado || S.errorCarga) return;
    const hoy=hoyISO();
    if(dia===hoy) return;
    const main=$('main-view');
    if(main.mesInforme===dia.slice(0,7) && dia.slice(0,7)!==hoy.slice(0,7)) {
      delete main.mesInforme;
      delete main.semanaVista;
    }
    dia=hoy;
    renderNavegacion();
    if(['hist','hoy','fin'].includes(S.tab)) renderVistaActiva();
  }
  window.addEventListener('focus',revisarDia);
  window.addEventListener('pageshow',revisarDia);
  document.addEventListener?.('visibilitychange',revisarDia);
  window.setInterval?.(revisarDia,60000);

  if(practica) { S.conectado=true; return; }
  // Estado de red
  window.addEventListener('online', () => {
    S.conectado = true;
    renderNavegacion();
    toast('Conexión restaurada.');
    sincronizar(true);
  });
  // En Android la pestaña puede quedar suspendida justo al volver la señal.
  function alVolver() {
    if(document.visibilityState==='hidden' || !S.user || !S.cargado) return;
    if(S.conectado!==navigator.onLine) {
      S.conectado=navigator.onLine;
      renderNavegacion();
    }
    if(S.conectado && S.pendientes.length) sincronizar();
  }
  window.addEventListener('focus',alVolver);
  window.addEventListener('pageshow',alVolver);
  window.addEventListener('visibilitychange',alVolver);
  window.addEventListener('offline', () => {
    S.conectado = false;
    renderNavegacion();
    toast('Sin conexión · Guardado local disponible en Registrar.');
  });
}

/* =================== ARRANQUE =================== */

function init() {
  $('main-view').addEventListener('consulta',async ({detail})=>{
    if(!S.usuario||!['hoy','hist','fin'].includes(detail.tab)||!tabsPermitidas().some(t=>t.id===detail.tab)) return;
    S.tab=detail.tab;
    marcarPestana();
    await renderVistaActiva();
    if(S.tab!==detail.tab) return;
    const lista=$('main-view').querySelector('.jc-lista');
    if(lista) lista.scrollTop=detail.lista||0;
    window.scrollTo(0,detail.y||0);
  });
  enlazarEventosBase();

  suscribir((origen) => actualizarInterfaz(origen));

  if (configIncompleta) {
    mostrarPantalla('view-login');
    mostrarErrorLogin('Falta configurar firebaseConfig en js/nube.js.');
    return;
  }

  onAuthChange(async (user) => {
    versionVista++;
    document.querySelector?.('#orden-modal')?.remove();
    if($('cuenta').open) $('cuenta').close();
    archivo21?.salir();
    reiniciarEstadoSesion();
    iniciarBorradores();
    $('pendientes-locales').hidden=true;
    resetFormulario(false);
    $('main-view').removeAttribute?.('data-filtro-caja');
    limpiarConsultas($('main-view'));
    delete $('main-view').filtrosRegistro;
    delete $('main-view').mesInforme;
    delete $('main-view').semanaVista;
    delete $('main-view').gestion;
    delete $('main-view').mesCostos;
    delete $('main-view').anual;
    delete $('main-view').fondos;
    delete $('main-view').busquedaOT;
    delete $('main-view').edicionTarifas;
    $('main-view').replaceChildren();
    $('form-login').reset();
    $('toast').classList.remove('on');
    $('undo').onclick = null;
    if (!user) {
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

      iniciarSincronizacion();
      iniciarBorradores();
    } catch (err) {
      if(!S.conectado||sinRed(err)) {
        $('load-error').textContent='Conéctate para verificar esta cuenta y vuelve a intentarlo. Los pendientes siguen en este dispositivo.';
        $('exit-error').hidden=false;
        mostrarPantalla('view-error');
        return;
      }
      console.error('Error verificando usuario:', err);
      await logout();
      mostrarPantalla('view-login');
      mostrarErrorLogin('No se pudo verificar tu cuenta en Firestore.');
    }
  });
}

init();
