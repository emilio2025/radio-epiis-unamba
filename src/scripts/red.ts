// Act. 24 · Recuperación guiada en toda la app: sin red, fallos de la aplicación y service worker.
//  · Sin red: aviso fijo con lo que pasa y lo que se guarda; las acciones quedan pendientes y se envían al volver.
//  · Fallo de la aplicación (equivalente al 500 en el cliente): panel con reintento, nunca una pantalla en blanco.
//  · Service worker: guarda las secciones visitadas para que se puedan abrir sin internet.
import { emitir } from './firmas';
import { hablar } from './retro';
import { pendientes, enviarPendientes } from './api';

type Toast = (t: string, d?: string, tono?: string, accion?: { texto: string; fn: () => void }, ms?: number) => void;

export const sinRed = () => !navigator.onLine;

// Los envíos pendientes viven en IndexedDB (api.ts): sobreviven a recargar la página o cerrar el navegador
let toast: Toast = () => {};
async function pintarBanner() {
  const b = document.getElementById('banner-red');
  if (!b) return;
  const n = (await pendientes()).length;
  b.hidden = navigator.onLine && !n;
  const t = b.querySelector('[data-red="pend"]');
  if (t) t.textContent = !navigator.onLine
    ? (n ? `${n} ${n === 1 ? 'cambio guardado' : 'cambios guardados'} en este equipo, se enviarán al volver.` : 'Lo que hagas se guarda en este equipo y se enviará al volver.')
    : `${n} ${n === 1 ? 'cambio' : 'cambios'} por enviar.`;
}

async function alVolver() {
  const { enviados, rechazados } = await enviarPendientes();
  await pintarBanner();
  emitir(rechazados.length ? 'error' : 'exito');
  if (rechazados.length) toast('Conexión recuperada, pero algo no se pudo guardar', rechazados.slice(0, 2).join(' · '), 'coral', undefined, 9000);
  else toast('Conexión recuperada', enviados.length ? `${enviados.length} ${enviados.length === 1 ? 'cambio enviado' : 'cambios enviados'}: ${enviados.slice(0, 3).join(' · ')}` : 'Todo está al día', 'mint', undefined, 6000);
  document.dispatchEvent(new CustomEvent('sincronizado'));
}

function alPerder() {
  pintarBanner();
  emitir('error');
  hablar('Sin conexión a internet. Lo que hagas se guarda en este equipo.', true);
}

/* ---------- Fallo de la aplicación ---------- */
function mostrarFallo(detalle: string) {
  const f = document.getElementById('fallo-app') as HTMLDialogElement | null;
  if (!f || f.open) return;
  try { sessionStorage.setItem('ruta-fallida', location.pathname); } catch {}
  f.querySelector('[data-fallo="codigo"]')!.textContent = `EPIIS-${Date.now().toString(36).toUpperCase()}`;
  f.querySelector('[data-fallo="tecnico"]')!.textContent = detalle.slice(0, 300);
  f.showModal();
  emitir('error');
}

export function iniciarRed(t: Toast) {
  toast = t;
  addEventListener('online', alVolver);
  addEventListener('offline', alPerder);
  document.addEventListener('pendientes-cambio', pintarBanner);
  document.getElementById('red-reintentar')?.addEventListener('click', () => {
    if (navigator.onLine) alVolver();
    else { toast('Todavía sin conexión', 'Revisa el wifi o los datos móviles. Seguimos guardando lo que hagas.', 'amber'); emitir('error'); }
  });
  document.addEventListener('pendiente', (e) => toast('Guardado en este equipo', `«${(e as CustomEvent).detail}» se enviará solo cuando vuelva la red.`, 'amber'));
  pintarBanner();
  // Se abrió la app con cambios pendientes: se confirma que de verdad hay red (navigator.onLine no basta) antes de enviarlos
  pendientes().then((p) => { if (p.length) fetch(`/api/salud?red=${Date.now()}`, { cache: 'no-store' }).then((r) => { if (r.ok) alVolver(); }).catch(() => {}); });

  // Errores no controlados → panel de recuperación (se ignoran avisos inofensivos del navegador)
  addEventListener('error', (e) => { if (e.message && !/ResizeObserver/.test(e.message)) mostrarFallo(e.message); });
  addEventListener('unhandledrejection', (e) => mostrarFallo(String((e as PromiseRejectionEvent).reason ?? 'Promesa rechazada')));
  document.getElementById('fallo-reintentar')?.addEventListener('click', () => location.reload());
  // Prueba para la docente: ?simular=fallo provoca un fallo controlado
  if (new URLSearchParams(location.search).get('simular') === 'fallo') setTimeout(() => { throw new Error('Fallo simulado al cargar los datos de la sección'); }, 600);

  // Service worker (solo en la versión construida; en desarrollo estorbaría la recarga en caliente)
  if (import.meta.env.PROD && 'serviceWorker' in navigator) {
    navigator.serviceWorker.register('/sw.js').then((reg) => {
      // Control de actualizaciones: si hay una versión nueva instalada, se ofrece aplicarla (no se recarga sola en medio del trabajo)
      const ofrecer = (w: ServiceWorker) => toast('Hay una versión nueva de la aplicación', 'Se aplica al recargar; no perderás lo que guardaste.', 'aqua',
        { texto: 'Actualizar', fn: () => w.postMessage('SALTAR_ESPERA') }, 15000);
      if (reg.waiting && navigator.serviceWorker.controller) ofrecer(reg.waiting);
      reg.addEventListener('updatefound', () => {
        const n = reg.installing;
        n?.addEventListener('statechange', () => { if (n.state === 'installed' && navigator.serviceWorker.controller) ofrecer(n); });
      });
      setInterval(() => reg.update().catch(() => {}), 30 * 60e3);
    }).catch(() => {});
    // Solo se recarga si ya había una versión controlando la página (actualización), no en la primera instalación
    const habia = !!navigator.serviceWorker.controller;
    let recargado = false;
    navigator.serviceWorker.addEventListener('controllerchange', () => { if (habia && !recargado) { recargado = true; location.reload(); } });
  }
}
