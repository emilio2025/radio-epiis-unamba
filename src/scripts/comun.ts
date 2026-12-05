// Comportamiento compartido por todas las pantallas: reloj, nivel de interfaz,
// avisos (toasts), ventanas modales, reproductor y micrófono.
import { abrirMic, cerrarMic } from './vivo';
import { Modal, initFlowbite } from 'flowbite';
import { sonar, sonidoActivo, ponerSonido, ponerVolumen, volumenActual, type Sonido } from './sonidos';
import { vibrar, vibracionActiva, vibracionDisponible, ponerVibracion, emitir } from './firmas';
import { firmaAviso, hablar, silenciarVozSi, vigilarFormularios, cargaDePagina, ponerLectura, lecturaActiva, lecturaDisponible } from './retro';
import { iniciarOrdenes } from './ordenes';
import { iniciarRed } from './red';
import { alCambiar, iniciarEmisora, saltar, segundo, escuchar, escuchando, type Ahora } from './emisora';
export { conCarga, botonDe, marcarError } from './retro';
export { emitir } from './firmas';
import { iniciarAtajos } from './atajos';
import { hora, horaActual, ponerFormatoHora, pintarFormatos, type FormatoHora } from '../i18n/formatos';
import { iniciarIdioma, ponerIdioma, idiomaActual, IDIOMAS, type Idioma } from '../i18n/idioma';

/** Cuánto está agrandado un elemento en pantalla (en monitores anchos la app usa zoom 1.12–1.6).
    Las coordenadas del mouse vienen en píxeles de pantalla; se dividen por esto para pasarlas a píxeles del diseño. */
export const escalaDe = (el: HTMLElement) => { const w = el.getBoundingClientRect().width; return w && el.offsetWidth ? w / el.offsetWidth : 1; };
export const $ = <T extends HTMLElement = HTMLElement>(s: string, r: ParentNode = document) => r.querySelector<T>(s);
export const $$ = <T extends HTMLElement = HTMLElement>(s: string, r: ParentNode = document) => [...r.querySelectorAll<T>(s)];
export const fmt = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
export const espera = (ms: number) => new Promise((r) => setTimeout(r, ms));

/* ---------- Avisos ---------- */
const TONOS: Record<string, string> = { mint: '#10f5a0', amber: '#ffc24b', coral: '#ff5a5f', aqua: '#22d3ee', faint: '#7d918b' };
// Icono por tipo de aviso: el color nunca es el único canal (WCAG 1.4.1)
const ICONOS: Record<string, string> = { mint: '✓', aqua: 'ℹ', amber: '!', coral: '✕', faint: '↩' };
let sonidoProximo: Sonido | null | undefined;
/** Cambia (o quita, con null) el sonido del siguiente aviso. */
export const conSonido = (s: Sonido | null) => (sonidoProximo = s);

/** Los avisos se van con un fundido corto en lugar de desaparecer de golpe (Act. 21-22). */
const quitarAviso = (t: HTMLElement) => {
  if (!t.isConnected || t.classList.contains('saliendo')) return;
  t.classList.add('saliendo');
  setTimeout(() => t.remove(), 150);
};

export function toast(titulo: string, detalle = '', tono = 'mint', accion?: { texto: string; fn: () => void }, ms = 4200) {
  const caja = $('#toasts');
  if (!caja) return;
  // Cada aviso lleva su firma de estado (Act. 14): sonido y vibración salen en el mismo cuadro que el aviso
  const propio = sonidoProximo;
  sonidoProximo = undefined;
  const c = TONOS[tono] ?? TONOS.mint;
  const t = document.createElement('div');
  t.className = 'toast pointer-events-auto flex items-center gap-3 rounded-2xl px-[18px] py-[14px] backdrop-blur-xl';
  t.style.cssText = `background:var(--flotante);border:1px solid ${c}73;box-shadow:var(--sombra-flotante)`;
  t.setAttribute('role', tono === 'coral' ? 'alert' : 'status');
  t.innerHTML = `<span class="grid h-6 w-6 flex-none place-items-center rounded-full text-[12px] font-bold leading-none" style="color:${c};border:1.5px solid ${c};box-shadow:0 0 10px ${c}55" aria-hidden="true">${ICONOS[tono] ?? '✓'}</span>
    <span class="min-w-0 flex-1"><b class="block text-[13.5px] leading-5 font-bold text-hi"></b><span class="block text-xs leading-[18px] text-muted"></span></span>`;
  t.querySelector('b')!.textContent = titulo;
  const d = t.querySelector('span span') as HTMLElement;
  detalle ? (d.textContent = detalle) : d.remove();
  if (accion) {
    const b = document.createElement('button');
    b.className = 'link text-xs';
    b.textContent = accion.texto;
    // «Deshacer» suena y vibra como cancelación (firma suave y descendente, distinta del error)
    b.onclick = () => { accion.fn(); quitarAviso(t); if (/deshacer/i.test(accion.texto)) emitir('cancelacion'); };
    t.append(b);
  }
  firmaAviso(tono, () => caja.append(t), propio);
  // Lectura por voz: se lee lo que se ve (ya traducido), un cuadro después de mostrarse
  setTimeout(() => hablar([t.querySelector('b')?.textContent, t.querySelector('span span')?.textContent].filter(Boolean).join('. '), tono === 'coral'), 60);
  setTimeout(() => quitarAviso(t), ms);
}

/* ---------- Ventanas modales (Flowbite Modal) ---------- */
const modales = new Map<string, Modal>();
function modal(id: string) {
  if (!modales.has(id)) {
    const el = document.getElementById(id);
    if (!el) throw new Error(`No existe el modal ${id}`);
    modales.set(id, new Modal(el, { backdropClasses: 'fondo-modal fixed inset-0 z-40 bg-black/60 backdrop-blur-[3px]', closable: true }));
  }
  return modales.get(id)!;
}
export const abrir = (id: string) => { sonar('abrir'); modal(id).show(); };
// Act. 21-22: la ventana sale más rápido de lo que entra (150 ms) para devolver la vista sin demora
export const cerrar = (id: string) => {
  const el = document.getElementById(id);
  if (!el || el.classList.contains('hidden') || matchMedia('(prefers-reduced-motion: reduce)').matches) return modal(id).hide();
  el.classList.add('modal-saliendo');
  document.querySelector('.fondo-modal')?.classList.add('fondo-saliendo');
  setTimeout(() => { el.classList.remove('modal-saliendo'); modal(id).hide(); }, 150);
};

/* ---------- Botón con estado de carga: ver conCarga en retro.ts (bucle de 4 fases + sonido de carga) ---------- */

/* ---------- ¿Qué está sonando y por qué? (programa de la parrilla, tanda, locutor en vivo o rotación) ---------- */
export function fuenteAlAire(a: Ahora) {
  const motor = a.motor === 'azuracast' ? 'AzuraCast' : a.motor === 'sin-red' ? '' : 'AutoDJ propio';
  if (a.motor === 'sin-red') return 'Sin conexión · tus canciones guardadas';
  if (a.vivo_azura) return `🎙 EN VIVO: ${a.vivo_azura} · ${motor}`;
  const l = a.actual.lista ?? '';
  if (/Publicidad|Identificación/.test(l)) return `Tanda comercial (${l.replace('EPIIS · ', '')}) · ${motor}`;
  const p = a.programa;
  if (p) return `Programa «${p.nombre}» ${p.hora_ini.slice(0, 5)}–${p.hora_fin.slice(0, 5)} · ${p.conductor ? `con ${p.conductor}` : 'AutoDJ'} · ${motor}`;
  return `Sin programa en la parrilla · rotación general${l ? ` (${l.replace('EPIIS · ', '')})` : ''} · ${motor}`;
}

/* ---------- Reproductor (canción al aire): datos reales del AutoDJ del servidor ---------- */
function pintarPista(a: Ahora) {
  const p = a.actual, sig = a.siguientes[0], seg = Math.min(p.duracion, Math.floor(segundo())), resta = Math.max(0, p.duracion - seg);
  const mm = `${String(Math.floor(resta / 60)).padStart(2, '0')}:${String(resta % 60).padStart(2, '0')}`;
  const set = (k: string, v: string) => $$(`[data-np="${k}"]`).forEach((e) => { if (e.textContent !== v) e.textContent = v; });
  const lista = p.lista ? ` · Lista «${p.lista}»` : '';
  set('titulo', p.titulo);
  set('artista', p.artista);
  set('meta', `${p.artista} · ${p.genero}${lista}`);
  set('meta-corta', `${p.artista}${p.lista ? ` · ${p.lista}` : ` · ${p.genero}`}`);
  set('restan', mm);
  set('restan-corto', `−${fmt(resta)}`);
  set('trans', fmt(seg));
  set('dur', fmt(p.duracion));
  set('luego', sig ? `luego: «${sig.titulo}»` : '');
  set('siguiente', sig ? `Siguiente: «${sig.titulo}» · ${fmt(sig.duracion)}` : '');
  set('oyentes', String(a.oyentes));
  set('fuente', fuenteAlAire(a));
  $$('[data-np="barra"]').forEach((e) => (e.style.width = `${(seg / p.duracion) * 100}%`));
}
/** Act. 22: cambios grandes de vista (nivel, tema) con fundido cruzado de 240 ms en lugar de un salto. */
export function conTransicion(fn: () => void) {
  const vt = (document as any).startViewTransition;
  if (!vt || matchMedia('(prefers-reduced-motion: reduce)').matches) return fn();
  vt.call(document, fn);
}
/** El operador pasa a la siguiente canción: lo decide el servidor y queda en el registro de emisión. */
export async function siguientePista() {
  const p = await saltar();
  // Act. 22: el título nuevo entra con un desplazamiento corto para que el cambio se note (evita la ceguera al cambio)
  $$('[data-np="titulo"], [data-np="meta"], [data-np="artista"]').forEach((e) => { e.classList.remove('np-cambio'); void e.offsetWidth; e.classList.add('np-cambio'); });
  return p;
}

/* ---------- Micrófono (compartido entre la cabina y la barra inferior) ---------- */
export type Mic = 'cerrado' | 'abriendo' | 'abierto';
let mic: Mic = 'cerrado';
export const estadoMic = () => mic;
export async function alternarMic() {
  if (mic === 'abriendo') return;
  if (mic === 'abierto') {
    cerrarMic();
    mic = 'cerrado';
    conSonido('micOff');
    toast('Micrófono cerrado', 'La música volvió a su volumen normal');
  } else {
    mic = 'abriendo';
    document.dispatchEvent(new CustomEvent('mic', { detail: mic }));
    try {
      await abrirMic();   // micrófono real: la voz sale en vivo a todos los oyentes (WebSocket, backend 3001)
      mic = 'abierto';
      conSonido('micOn');
      toast('Micrófono abierto · estás hablando al aire', 'Los oyentes te escuchan en vivo; la música bajó automáticamente', 'coral');
    } catch (e) {
      mic = 'cerrado';
      toast('No se pudo abrir el micrófono', (e as Error).message, 'coral');
    }
  }
  document.dispatchEvent(new CustomEvent('mic', { detail: mic }));
}

/* ---------- Vúmetros ---------- */
function vumetros() {
  $$('.vu').forEach((v) => {
    if (v.children.length) return;
    const n = Number(v.dataset.n ?? 36);
    for (let i = 0; i < n; i++) {
      const s = document.createElement('i');
      if (!v.classList.contains('vu-mini')) s.className = i >= n * 0.86 ? 'r' : i >= n * 0.72 ? 'w' : '';
      v.append(s);
    }
  });
  // Medidor de voz real: nivel RMS del micrófono (−50 dB = vacío, 0 dB = tope)
  let voz = 0, vozDb = -90;
  document.addEventListener('nivel-mic', (e) => {
    const rms = (e as CustomEvent<number>).detail;
    vozDb = Math.max(-60, rms > 0 ? 20 * Math.log10(rms) : -60);
    voz = Math.min(1, Math.max(0, (vozDb + 50) / 50));
    const db = $('#voz-db'), est = $('#voz-estado');
    if (!db || !est) return;
    db.textContent = mic === 'abierto' ? `${Math.round(vozDb)} dB` : '— dB';
    const [t, c] = mic !== 'abierto' ? ['Micrófono cerrado', 'c-faint'] : vozDb > -6 ? ['Muy fuerte · aléjate', 'c-coral'] : vozDb > -32 ? ['Nivel correcto', 'c-mint'] : ['Habla más cerca', 'c-amber'];
    est.textContent = t; est.className = `pill ${c}`;
  });
  let base = 0.62;
  setInterval(() => {
    base += (0.6 + (mic === 'abierto' ? 0.12 : 0) - base) * 0.3;
    $$('.vu').forEach((v, k) => {
      const real = v.classList.contains('vu-voz');
      const nivel = real ? (mic === 'abierto' ? Math.max(0, voz - (k % 2) * 0.02) : 0) : Math.min(0.98, Math.max(0.2, base + (Math.random() - 0.5) * 0.22 - (k % 2) * 0.02));
      const hasta = Math.round(nivel * v.children.length);
      [...v.children].forEach((s, i) => s.classList.toggle('lit', i < hasta));
    });
  }, 110);
}

function iniciar() {
  iniciarIdioma();
  initFlowbite();

  // Tema claro u oscuro (se recuerda en la PC; la primera vez sigue al sistema operativo)
  const meta = document.querySelector('meta[name="theme-color"]');
  const pintarTema = () => {
    const claro = document.documentElement.dataset.tema === 'claro';
    const b = $('#btn-tema');
    if (b) { const txt = claro ? 'Cambiar a modo oscuro' : 'Cambiar a modo claro'; b.setAttribute('aria-label', txt); b.title = txt; }
    meta?.setAttribute('content', claro ? '#e6eeea' : '#05080a');
  };
  pintarTema();
  $('#btn-tema')?.addEventListener('click', () => {
    const nuevo = document.documentElement.dataset.tema === 'claro' ? 'oscuro' : 'claro';
    conTransicion(() => { document.documentElement.dataset.tema = nuevo; pintarTema(); });
    try { localStorage.setItem('tema', nuevo); } catch {}
    document.dispatchEvent(new CustomEvent('tema', { detail: nuevo }));
  });

  // Ajustes del nivel avanzado: interruptores y deslizadores con su valor a la vista
  $$('[data-ajuste]').forEach((t) => t.addEventListener('click', () => {
    const on = t.getAttribute('aria-checked') !== 'true';
    t.setAttribute('aria-checked', String(on));
    toast(`${t.dataset.ajuste} ${on ? 'activado' : 'desactivado'}`, 'Se aplica a las próximas canciones', on ? 'mint' : 'amber');
  }));
  $$<HTMLInputElement>('[data-ajuste-rango]').forEach((r) => r.addEventListener('input', () => {
    r.parentElement!.querySelector('output')!.textContent = r.value;
    r.style.setProperty('--p', `${((+r.value - +r.min) / (+r.max - +r.min)) * 100}%`);
  }));

  // Alto contraste (Actividad 18 · escenario 1): baja visión, ojos dilatados o sol sobre la pantalla
  const pintarContraste = () => {
    const alto = document.documentElement.dataset.contraste === 'alto';
    $('#btn-contraste')?.setAttribute('aria-pressed', String(alto));
  };
  const alternarContraste = () => {
    const alto = document.documentElement.dataset.contraste !== 'alto';
    if (alto) document.documentElement.dataset.contraste = 'alto'; else delete document.documentElement.dataset.contraste;
    try { localStorage.setItem('contraste', alto ? 'alto' : 'normal'); } catch {}
    pintarContraste();
    toast(alto ? 'Alto contraste activado' : 'Alto contraste desactivado', 'Atajo: Alt + C');
  };
  pintarContraste();
  $('#btn-contraste')?.addEventListener('click', alternarContraste);
  iniciarAtajos(alternarContraste);

  // Menú de idioma
  const pintarIdioma = () => {
    const actual = IDIOMAS.find((i) => i.id === idiomaActual())!;
    $('#idioma-txt')!.textContent = actual.corto;
    $$('[data-idioma-op]').forEach((b) => b.setAttribute('aria-checked', String(b.dataset.idiomaOp === actual.id)));
  };
  pintarIdioma();
  $$('[data-idioma-op]').forEach((b) => b.addEventListener('click', () => {
    const nuevo = b.dataset.idiomaOp as Idioma;
    if (!$('#dd-idioma')!.classList.contains('hidden')) $('#btn-idioma')!.click();
    if (nuevo === idiomaActual()) return;
    ponerIdioma(nuevo);
    pintarIdioma();
    toast('Idioma cambiado', IDIOMAS.find((i) => i.id === nuevo)!.nombre);
  }));

  // Reloj y formatos regionales (fecha DD/MM/AAAA · hora 24 h / 12 h · S/)
  const reloj = $('#reloj');
  const tic = () => reloj && (reloj.textContent = hora(new Date(), true));
  const pintarHora = () => {
    const h = horaActual();
    document.documentElement.dataset.formatoHora = h;
    $$('[data-hora-op]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.horaOp === h)));
    tic();
    pintarFormatos();
  };
  const cambiarHora = (h: FormatoHora) => {
    if (h === horaActual()) return;
    ponerFormatoHora(h);
    pintarHora();
    toast('Formato de hora cambiado', h === '24h' ? '24 h · 18:42' : '12 h · 6:42 p. m.');
  };
  $$('[data-hora-op]').forEach((b) => b.addEventListener('click', () => cambiarHora(b.dataset.horaOp as FormatoHora)));
  $('#btn-hora')?.addEventListener('click', () => cambiarHora(horaActual() === "24h" ? "12h" : "24h"));
  pintarHora();
  setInterval(tic, 1000);

  // Nivel de interfaz (se recuerda en esta PC)
  const NOMBRES: Record<string, string> = { basico: 'Básico', intermedio: 'Intermedio', avanzado: 'Avanzado' };
  const ponerNivel = (n: string, avisar = false) => {
    document.documentElement.dataset.nivel = n;
    document.dispatchEvent(new CustomEvent('nivel', { detail: n }));
    try { localStorage.setItem('nivel', n); } catch {}
    const t = $('#nivel-txt');
    if (t) t.textContent = NOMBRES[n];
    $$('[data-nivel-op]').forEach((b) => b.setAttribute('aria-checked', String(b.dataset.nivelOp === n)));
    if (avisar) toast(`Nivel ${NOMBRES[n].toLowerCase()} activado`, 'La pantalla muestra solo lo que ese nivel necesita');
  };
  ponerNivel(document.documentElement.dataset.nivel ?? 'intermedio');
  $$('[data-nivel-op]').forEach((b) => b.addEventListener('click', () => {
    if (!$('#dd-nivel')!.classList.contains('hidden')) $('#btn-nivel')!.click(); // cierra el menú al elegir
    conTransicion(() => ponerNivel(b.dataset.nivelOp!, true));
  }));

  // Sonidos: clic corto en los botones principales y botón para silenciarlos
  document.addEventListener('pointerdown', (e) => {
    const b = (e.target as HTMLElement).closest?.('.btn-primary, .btn-danger, .btn-ghost, .btn-tone, .cart, .btn-fin, .seg > *, .toggle, .perfil');
    if (b && !(b as HTMLButtonElement).disabled) sonar('toque');
  });
  // Panel «Sonido y voz»: sonidos, lectura por voz, vibración y volumen (cada canal se apaga por separado, WCAG 1.4.2)
  const bSon = $('#btn-sonido');
  const swS = $('#sw-sonido'), swV = $('#sw-voz'), swH = $('#sw-vibra'), rVol = $<HTMLInputElement>('#rg-volumen');
  const pintarSonido = () => {
    if (bSon) {
      bSon.textContent = sonidoActivo() ? '🔊' : '🔇';
      bSon.title = sonidoActivo() ? 'Sonido y voz · sonidos activados' : 'Sonido y voz · sonidos silenciados';
      bSon.dataset.apagado = String(!sonidoActivo());
    }
    swS?.setAttribute('aria-checked', String(sonidoActivo()));
    swV?.setAttribute('aria-checked', String(lecturaActiva()));
    swH?.setAttribute('aria-checked', String(vibracionActiva() && vibracionDisponible()));
    if (rVol) { rVol.value = String(Math.round(volumenActual() * 100)); rVol.parentElement!.querySelector('output')!.textContent = `${rVol.value} %`; rVol.style.setProperty('--p', `${rVol.value}%`); }
  };
  if (swV && !lecturaDisponible()) { (swV as HTMLButtonElement).disabled = true; swV.title = 'Este navegador no puede leer en voz alta'; }
  if (swH && !vibracionDisponible()) { (swH as HTMLButtonElement).disabled = true; swH.title = 'Este equipo no vibra (funciona en celulares y tablets)'; }
  pintarSonido();
  document.addEventListener('ajustes-sonido', pintarSonido);
  bSon?.addEventListener('click', pintarSonido);
  swS?.addEventListener('click', () => {
    ponerSonido(!sonidoActivo());
    pintarSonido();
    conSonido(sonidoActivo() ? 'exito' : null);
    toast(sonidoActivo() ? 'Sonidos activados' : 'Sonidos silenciados', sonidoActivo() ? 'Éxito, error, cancelación y carga suenan distinto' : 'La interfaz ya no emite sonidos', sonidoActivo() ? 'mint' : 'faint');
  });
  swV?.addEventListener('click', () => {
    ponerLectura(!lecturaActiva());
    pintarSonido();
    toast(lecturaActiva() ? 'Lectura por voz activada' : 'Lectura por voz desactivada', lecturaActiva() ? 'Los avisos se leerán en voz alta' : '', lecturaActiva() ? 'mint' : 'faint');
  });
  swH?.addEventListener('click', () => {
    ponerVibracion(!vibracionActiva());
    pintarSonido();
    if (vibracionActiva()) vibrar(40);
    toast(vibracionActiva() ? 'Vibración activada' : 'Vibración desactivada', '', vibracionActiva() ? 'mint' : 'faint');
  });
  rVol?.addEventListener('input', () => { ponerVolumen(Number(rVol.value) / 100); pintarSonido(); });
  rVol?.addEventListener('change', () => emitir('exito'));
  $('#btn-probar-firmas')?.addEventListener('click', async () => {
    for (const e of ['exito', 'error', 'cancelacion', 'progreso'] as const) { emitir(e); await espera(1100); }
  });

  // Reproductor: sincronizado con el AutoDJ del servidor; «Escuchar» reproduce la salida real
  alCambiar((a, cambio) => {
    pintarPista(a);
    const motor = document.getElementById('motor');
    if (motor) { const az = a.motor === 'azuracast'; if (motor.hidden === az) { motor.hidden = !az; motor.style.display = az ? 'flex' : ''; } }
    if (cambio) $$('[data-np="titulo"], [data-np="meta"]').forEach((e) => { e.classList.remove('np-cambio'); void e.offsetWidth; e.classList.add('np-cambio'); });
  });
  iniciarEmisora();
  $$('[data-escuchar]').forEach((b) => b.addEventListener('click', () => escuchar(!escuchando())));
  document.addEventListener('escuchando', (e) => $$('[data-escuchar]').forEach((b) => {
    const on = (e as CustomEvent).detail;
    b.setAttribute('aria-pressed', String(on));
    b.innerHTML = on ? '■&nbsp; Silenciar monitor' : '🎧&nbsp; Escuchar';
  }));

  // Botones que cierran un modal o controlan el micrófono desde cualquier pantalla
  // Los botones «Cancelar» de las ventanas emiten la firma de cancelación (Act. 14)
  $$('[data-cerrar]').forEach((b) => b.addEventListener('click', () => { cerrar(b.dataset.cerrar!); if (b.classList.contains('btn-ghost')) emitir('cancelacion'); }));
  $$('[data-mic]').forEach((b) => b.addEventListener('click', alternarMic));
  document.addEventListener('mic', () => {
    $$('[data-mic="mini"]').forEach((b) => (b.innerHTML = mic === 'abierto' ? '■&nbsp; Cerrar' : mic === 'abriendo' ? '<span class="spinner"></span>' : '🎙&nbsp; Hablar'));
  });

  vumetros();

  // Capa de retroalimentación de toda la app (segundo avance)
  silenciarVozSi(() => mic === 'abierto'); // la voz de la interfaz nunca sale al aire
  vigilarFormularios();
  cargaDePagina();
  iniciarOrdenes({ toast, alternarMic, estadoMic });
  iniciarRed(toast);
  // Errores de la API (mensajes humanizados del servidor) que llegan desde conCarga
  // Saludo nuevo de un oyente (llega en vivo por WebSocket): aviso en cualquier pantalla de la cabina
  document.addEventListener('saludo', (e) => {
    const m = (e as CustomEvent<{ oyente: string; ciudad: string | null; mensaje: string }>).detail;
    conSonido('ok');
    toast(`Nuevo saludo de ${m.oyente}${m.ciudad ? ` (${m.ciudad})` : ''}`, m.mensaje.length > 90 ? `${m.mensaje.slice(0, 90)}…` : m.mensaje, 'aqua');
  });
  document.addEventListener('aviso', (e) => { const { t, d, tono } = (e as CustomEvent).detail; toast(t, d, tono); });
}
iniciar();
