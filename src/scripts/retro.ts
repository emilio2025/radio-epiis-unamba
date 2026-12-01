// Retroalimentación multimodal de TODA la aplicación (segundo avance).
// Junta lo que pidieron las actividades prácticas para que cada pantalla responda igual:
//   · Act. 10 — bucle perceptual de los botones: pulsar (< 50 ms) → procesar → confirmar el cierre.
//   · Act. 13 y 14 — firmas de estado: color + icono + texto, sonido y vibración en el mismo cuadro.
//   · Sesión de retroalimentación auditiva — sonido de carga (ticks) mientras el sistema trabaja.
//   · Act. 16 — lectura por voz de los avisos (los órdenes por voz están en ordenes.ts).
// Todo respeta los interruptores del usuario: sonido, voz y vibración se apagan por separado (WCAG 1.4.2).
import { sonar, sonidoActivo, volumenActual } from './sonidos';
import { emitir, vibrar, type Estado } from './firmas';

const espera = (ms: number) => new Promise((r) => setTimeout(r, ms));

/* ---------- Lectura por voz (texto a voz) ---------- */
let leer = false;
try { leer = localStorage.getItem('voz') === 'si'; } catch {}
export const lecturaDisponible = () => typeof window !== 'undefined' && 'speechSynthesis' in window;
export const lecturaActiva = () => leer && lecturaDisponible();
export function ponerLectura(on: boolean) {
  leer = on;
  try { localStorage.setItem('voz', on ? 'si' : 'no'); } catch {}
  if (!on && lecturaDisponible()) speechSynthesis.cancel();
}

let alAire = () => false; // lo conecta comun.ts: con el micrófono abierto la voz se calla para no salir al aire
export const silenciarVozSi = (fn: () => boolean) => (alAire = fn);

function vozEspanol() {
  const vs = speechSynthesis.getVoices();
  return vs.find((v) => /^es[-_](PE|419|MX|US|CO|AR)/i.test(v.lang)) ?? vs.find((v) => v.lang.toLowerCase().startsWith('es')) ?? null;
}

/** Lee un texto en voz alta. `urgente` corta lo que se estaba leyendo. */
export function hablar(texto: string, urgente = false) {
  if (!lecturaActiva() || alAire() || !texto.trim()) return;
  try {
    if (urgente) speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(texto);
    u.lang = 'es-PE';
    const v = vozEspanol();
    if (v) u.voice = v;
    u.rate = 1.05;
    u.volume = Math.min(1, 0.4 + volumenActual());
    speechSynthesis.speak(u);
  } catch { /* sin voz disponible: los otros canales siguen */ }
}

/* ---------- Firmas para los avisos ---------- */
// Tono visual del aviso → estado del sistema. El color nunca va solo: el aviso trae texto e icono de punto.
export const ESTADO_TONO: Record<string, Estado | 'aviso'> = { mint: 'exito', aqua: 'exito', coral: 'error', amber: 'aviso', faint: 'cancelacion' };

/** Sonido y vibración de un aviso, sincronizados con su aparición en pantalla. */
export function firmaAviso(tono: string, mostrar: () => void, sonidoPropio?: Parameters<typeof sonar>[0] | null) {
  const estado = ESTADO_TONO[tono] ?? 'exito';
  if (sonidoPropio !== undefined) {
    // El que llama eligió otro sonido (ej.: micrófono abierto) o ninguno: igual vibra según el tipo
    requestAnimationFrame(() => { mostrar(); if (sonidoPropio) sonar(sonidoPropio); vibrar(estado === 'error' ? [120, 60, 120] : 30); });
  } else if (estado === 'aviso') {
    requestAnimationFrame(() => { mostrar(); sonar('aviso'); vibrar([40, 60, 40]); });
  } else emitir(estado, mostrar);
}

/* ---------- Sonido de carga ---------- */
/**
 * Ticks sutiles (y micro-pulsos de 10 ms) cada 300 ms mientras dura una espera.
 * Si la espera es corta (< 250 ms) no suena nada: principio de no invasividad.
 */
export function sonidoCarga() {
  let id = 0;
  const arranque = window.setTimeout(() => {
    const tic = () => { if (sonidoActivo()) sonar('tick'); vibrar(10); };
    tic();
    id = window.setInterval(tic, 300);
  }, 250);
  return () => { clearTimeout(arranque); clearInterval(id); };
}

/* ---------- Botón con bucle perceptual de 4 fases (Act. 10) ---------- */
// 1. Estímulo: el usuario pulsa · 2. Respuesta inmediata: el botón se hunde (CSS :active, < 50 ms)
// 3. Procesamiento: spinner + brillo que recorre el botón + ticks de carga · 4. Cierre: el botón confirma «✓ Listo» o tiembla si falló.
export type Resultado = void | boolean | string;
const ocupados = new WeakSet<HTMLElement>();

export async function conCarga(btn: HTMLButtonElement | null | undefined, ms: number, fn: () => Resultado | Promise<Resultado>) {
  if (!btn) { await fn(); return; }
  if (ocupados.has(btn) || btn.disabled) return;
  ocupados.add(btn);
  const antes = btn.innerHTML, ancho = btn.style.minWidth;
  btn.style.minWidth = `${btn.offsetWidth}px`; // el botón no salta de tamaño al cambiar el texto
  btn.disabled = true;
  btn.classList.add('cargando');
  btn.setAttribute('aria-busy', 'true');
  btn.innerHTML = `<span class="spinner" aria-hidden="true"></span><span>${btn.dataset.cargando ?? 'Un momento…'}</span>`;
  const parar = sonidoCarga();
  // La acción real (petición a la API) corre mientras el botón muestra «Guardando…»; un mínimo breve evita parpadeos
  let r: Resultado;
  const [res] = await Promise.all([(async () => { try { return await fn(); } catch (e) { return e as Error; } })(), espera(Math.min(ms, 350))]);
  if (res instanceof Error) {
    r = false;
    if ((res as any).name !== 'AbortError') document.dispatchEvent(new CustomEvent('aviso', { detail: { t: res.message, d: (res as any).detalle ?? '', tono: 'coral' } }));
  } else r = res;
  parar();
  btn.classList.remove('cargando');
  btn.removeAttribute('aria-busy');
  if (btn.querySelector('.spinner')) btn.innerHTML = antes;
  btn.style.minWidth = ancho;
  btn.disabled = false;
  const fallo = r === false || typeof r === 'string';
  if (fallo) {
    btn.classList.add('b-fallo');
    if (typeof r === 'string') hablar(r, true);
    setTimeout(() => btn.classList.remove('b-fallo'), 520);
  } else if (btn.innerHTML === antes && !btn.disabled && btn.isConnected && btn.offsetParent !== null) {
    // Cierre visual: solo si la acción no cambió el botón por su cuenta (ej.: «Leído ✓»)
    const listo = `<span aria-hidden="true" data-marca-listo>✓</span><span>${btn.dataset.listo ?? 'Listo'}</span>`;
    btn.style.minWidth = `${btn.offsetWidth}px`;
    btn.classList.add('b-listo');
    btn.innerHTML = listo;
    await espera(900);
    btn.classList.remove('b-listo');
    if (btn.querySelector('[data-marca-listo]')) btn.innerHTML = antes; // la acción no lo cambió mientras tanto
    btn.style.minWidth = ancho;
  }
  ocupados.delete(btn);
}

/** Para formularios: usa el botón que los envió. */
export const botonDe = (e: Event) => ((e as SubmitEvent).submitter ?? (e.currentTarget as HTMLFormElement)?.querySelector('[type="submit"]')) as HTMLButtonElement | null;

/* ---------- Errores de campo con mensaje humanizado (Act. 23) ---------- */
let idErr = 0;
/**
 * Marca un campo con error: borde, tiembla, mensaje claro debajo (qué pasó · qué hacer),
 * foco en el campo, firma de error y lectura por voz. El mensaje se va solo al corregir.
 */
export function marcarError(campo: HTMLElement, mensaje: string, foco = true) {
  if (!campo.id) campo.id = `campo-${++idErr}`;
  const idMsg = `${campo.id}-error`;
  let msg = document.getElementById(idMsg);
  if (!msg) {
    msg = document.createElement('span');
    msg.id = idMsg;
    msg.className = 'campo-error';
    msg.setAttribute('role', 'alert');
    campo.insertAdjacentElement('afterend', msg);
  }
  msg.innerHTML = `<span aria-hidden="true">✕</span><span></span>`;
  msg.lastElementChild!.textContent = mensaje;
  campo.setAttribute('aria-invalid', 'true');
  campo.setAttribute('aria-describedby', idMsg);
  const limpiar = () => { campo.removeAttribute('aria-invalid'); campo.removeAttribute('aria-describedby'); document.getElementById(idMsg)?.remove(); };
  campo.addEventListener('input', limpiar, { once: true });
  campo.addEventListener('change', limpiar, { once: true });
  if (foco) emitir('error', () => { campo.classList.remove('sacudir'); void campo.offsetWidth; campo.classList.add('sacudir'); });
  setTimeout(() => campo.classList.remove('sacudir'), 520);
  if (foco) { campo.focus(); hablar(mensaje, true); }
}

/* Validación nativa de cualquier formulario: en lugar del globo genérico del navegador («Completa este campo»)
   se muestra el mensaje humanizado del atributo data-error, junto al campo. */
export function vigilarFormularios() {
  let ultimo = 0;
  document.addEventListener('invalid', (e) => {
    e.preventDefault();
    const campo = e.target as HTMLInputElement;
    const primero = Date.now() - ultimo > 400; // solo el primer campo con error recibe el foco
    if (primero) ultimo = Date.now();
    const etiqueta = (campo.labels?.[0]?.childNodes[0]?.textContent ?? campo.getAttribute('aria-label') ?? campo.name ?? '').replace(/\s+/g, ' ').trim();
    const v = campo.validity;
    const mensaje = campo.dataset.error
      ?? (v.valueMissing ? `Falta completar «${etiqueta}». Escríbelo para continuar.`
        : v.tooLong || v.tooShort ? `«${etiqueta}» tiene un largo que no se acepta. ${campo.validationMessage}`
        : `Revisa «${etiqueta}»: ${campo.validationMessage}`);
    marcarError(campo, mensaje, primero);
  }, true);
}

/* ---------- Carga de páginas y de datos ---------- */
export function cargaDePagina() {
  const barra = document.getElementById('barra-carga');
  // Al pasar a otro módulo: barra superior mientras llega la página (mismo sitio, misma pestaña)
  document.addEventListener('click', (e) => {
    const a = (e.target as HTMLElement).closest?.('a[href]') as HTMLAnchorElement | null;
    if (!a || !barra || e.defaultPrevented || e.ctrlKey || e.metaKey || e.shiftKey || a.target === '_blank') return;
    const u = new URL(a.href, location.href);
    if (u.origin !== location.origin || u.pathname === location.pathname) return;
    barra.dataset.estado = 'yendo';
  });
  addEventListener('pageshow', () => barra && delete barra.dataset.estado);
  // Los paneles marcados con data-datos muestran un esqueleto mientras «llegan» los datos de AzuraCast
  const panels = [...document.querySelectorAll<HTMLElement>('[data-datos]')];
  panels.forEach((p) => p.setAttribute('aria-busy', 'true'));
  setTimeout(() => {
    delete document.documentElement.dataset.cargando;
    panels.forEach((p) => p.removeAttribute('aria-busy'));
  }, 420);
}
