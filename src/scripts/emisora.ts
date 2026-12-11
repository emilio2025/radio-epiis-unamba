// La emisora en el navegador: sincroniza «lo que suena» con el servidor (AutoDJ) y reproduce el audio real.
//  · El servidor dice qué canción suena y cuándo empezó; cada pantalla calcula el segundo exacto con el reloj del servidor.
//  · Se vuelve a consultar al terminar cada canción y cada 20 s (por si el operador saltó desde otro equipo).
//  · Sin red, se sigue avanzando con «lo que viene» que ya se conocía, así la interfaz no se congela.
import { api } from './api';
import { iniciarVivo } from './vivo';

export type Pista = { id: number; titulo: string; artista: string; genero: string; tono: string; anio?: number | null; audio: string; duracion: number; lista?: string | null; inicio?: number };
export type Ahora = {
  servidor: number; actual: Pista & { inicio: number; transcurrido: number }; siguientes: (Pista & { origen?: string })[]; anteriores?: (Pista & { sono: number })[];
  programa: { nombre: string; conductor: string | null; hora_ini: string; hora_fin: string; tipo: string } | null;
  proximo: { nombre: string; conductor: string | null; hora_ini: string; hora_fin: string } | null;
  oyentes: number; en_silencio: boolean;
  /** «azuracast»: la radio la transmite AzuraCast y se escucha su stream de Icecast; «propio»: motor de esta app */
  motor?: 'azuracast' | 'propio' | 'sin-red'; stream?: string; vivo_azura?: string | null;
};

let estado: Ahora | null = null;
let desfase = 0; // reloj del servidor − reloj local
const oyentes: ((a: Ahora, cambio: boolean) => void)[] = [];
export const alCambiar = (fn: (a: Ahora, cambio: boolean) => void) => { oyentes.push(fn); if (estado) fn(estado, false); };
export const actual = () => estado;
export const segundo = () => (estado ? Math.max(0, (Date.now() + desfase - estado.actual.inicio) / 1000) : 0);

function aplicar(a: Ahora, rtt = 0) {
  const cambio = !!estado && estado.actual.id !== a.actual.id;
  desfase = a.servidor + rtt / 2 - Date.now();   // reloj del servidor, compensando la mitad del viaje de red
  estado = a;
  oyentes.forEach((fn) => fn(a, cambio));
  if (reproduciendo) cargarAudio();
}

export async function sincronizar() {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) { entrarSinRed(); return; }
  if (sinRed) salirSinRed();
  try { const t0 = Date.now(); const a = await api<Ahora>('/api/ahora'); aplicar(a, Date.now() - t0); }
  catch {
    // Sin servidor: se avanza localmente con la cola conocida
    if (estado && segundo() >= estado.actual.duracion && estado.siguientes.length) {
      const [sig, ...resto] = estado.siguientes;
      aplicar({ ...estado, servidor: Date.now() + desfase, actual: { ...sig, inicio: estado.actual.inicio + estado.actual.duracion * 1000, transcurrido: 0 }, siguientes: resto });
    } else if (!estado || estado.stream) entrarSinRed(); // el stream en vivo no se puede seguir sin servidor
  }
}

/* ---------- Modo sin conexión: canciones guardadas en este equipo ----------
   El oyente guarda canciones con «Guardar para escuchar sin conexión» (o quedan las que ya sonaron en el motor
   propio); el service worker conserva el audio. Sin red, el reproductor las toca en orden aleatorio y,
   al volver la red, regresa solo a la radio en vivo. */
export type Guardada = Pista;
const CLAVE_SIN_RED = 'epiis-sin-red', CACHE_AUDIO = 'epiis-audio';
export const guardadas = (): Guardada[] => { try { return JSON.parse(localStorage.getItem(CLAVE_SIN_RED) || '[]'); } catch { return []; } };
const fijarGuardadas = (l: Guardada[]) => { try { localStorage.setItem(CLAVE_SIN_RED, JSON.stringify(l.slice(-40))); } catch { /* sin espacio */ } };
const urlAudio = (a: string) => new URL(`/audio/${a}`, location.href).href;
function recordar(p: Pista) {
  if (!/^(jamendo|subidas)\//.test(p.audio ?? '')) return;
  const l = guardadas();
  if (!l.some((x) => x.audio === p.audio)) fijarGuardadas([...l, { id: p.id, titulo: p.titulo, artista: p.artista, genero: p.genero, tono: p.tono, audio: p.audio, duracion: p.duracion }]);
}
/** Baja n canciones de música real a este equipo. Devuelve cuántas hay guardadas en total. */
export async function guardarParaSinRed(n: number, avance: (hechas: number, total: number) => void) {
  const lista = await api<Guardada[]>(`/api/sin-red/paquete?n=${n}`);
  let k = 0;
  for (const p of lista) {
    try { const r = await fetch(`/audio/${p.audio}`); if (r.ok) { await r.blob(); recordar(p); } } catch { /* se intenta con la siguiente */ }
    avance(++k, lista.length);
  }
  return (await disponiblesSinRed()).length;
}
/** Las guardadas cuyo audio sigue de verdad en la caché del navegador */
export async function disponiblesSinRed() {
  if (!('caches' in window)) return [];
  const c = await caches.open(CACHE_AUDIO), out: Guardada[] = [];
  for (const g of guardadas()) if (await c.match(urlAudio(g.audio))) out.push(g);
  return out;
}
let sinRed = false, colaSinRed: Guardada[] = [];
export const enSinRed = () => sinRed;
async function entrarSinRed() {
  if (sinRed) return;
  sinRed = true;
  colaSinRed = (await disponiblesSinRed()).sort(() => Math.random() - 0.5);
  siguienteSinRed();
}
function siguienteSinRed() {
  const [act, ...resto] = colaSinRed;
  const a: Ahora = {
    servidor: Date.now(), oyentes: 0, programa: null, proximo: null, anteriores: [], motor: 'sin-red', en_silencio: !act,
    actual: act ? { ...act, inicio: Date.now(), transcurrido: 0 } : { id: 0, titulo: 'Sin conexión', artista: 'Guarda canciones para escuchar sin internet', genero: '', tono: 'mint', audio: '', duracion: 1, inicio: Date.now(), transcurrido: 0 },
    siguientes: resto.slice(0, 3),
  };
  if (act) colaSinRed = [...resto, act]; // vuelve a empezar cuando se acaban
  desfase = 0;
  const cambio = estado?.actual.id !== a.actual.id;
  estado = a;
  oyentes.forEach((fn) => fn(a, cambio));
  if (reproduciendo) cargarAudio();
}
function salirSinRed() { sinRed = false; colaSinRed = []; cargado = 0; }

/** El operador pasa a la siguiente canción (el servidor la registra en el registro de emisión). */
export async function saltar() {
  const a = await api<Ahora>('/api/autodj/saltar', { metodo: 'POST' });
  aplicar(a);
  return a.actual;
}
export async function adelantar(cancionId: number) {
  aplicar(await api<Ahora>('/api/autodj/cola', { metodo: 'POST', datos: { cancion_id: cancionId } }));
}

/* ---------- Audio real (monitor de la cabina y reproductor de oyentes) ---------- */
let audio: HTMLAudioElement | null = null, reproduciendo = false, cargado = 0;
function cargarAudio() {
  if (!estado) return;
  if (!audio) {
    audio = Object.assign(new Audio(), { preload: 'auto' });
    // Al terminar la canción se pide la siguiente al instante (con la pantalla del celular apagada
    // los temporizadores se frenan, así que no se puede esperar al reloj de la página)
    audio.addEventListener('ended', () => (sinRed ? siguienteSinRed() : sincronizar()));
    audio.addEventListener('error', () => { cargado = 0; setTimeout(sincronizar, 1500); }); // si un audio falla, se vuelve a preguntar qué suena
  }
  aplicarVol();
  if (estado.motor === 'sin-red') {
    if (!estado.actual.audio) { audio.pause(); return; }
    if (audio.src !== urlAudio(estado.actual.audio)) audio.src = urlAudio(estado.actual.audio);
    audio.play().catch(() => {});
    return;
  }
  // Motor AzuraCast: se escucha el stream en vivo de su Icecast (ya viene sincronizado para todos)
  if (estado.stream) {
    if (audio.src !== estado.stream) { audio.src = estado.stream; cargado = -1; }
    if (audio.paused) audio.play().catch(() => {});
    return;
  }
  if (cargado !== estado.actual.id || audio.src.indexOf(estado.actual.audio) < 0) {
    cargado = estado.actual.id;
    audio.src = `/audio/${estado.actual.audio}`;
    recordar(estado.actual); // lo que suena en el motor propio también queda para escuchar sin conexión
  }
  // Todos los oyentes en el mismo segundo: si este reproductor se adelantó o atrasó más de 0,8 s, se corrige
  const ir = () => { if (!audio) return; const s = segundo(); if (Math.abs(audio.currentTime - s) > 0.8) audio.currentTime = Math.min(s, Math.max(0, (audio.duration || 999) - 0.3)); };
  if (audio.readyState >= 1) ir(); else audio.addEventListener('loadedmetadata', ir, { once: true });
  audio.play().catch(() => {});
}
export function escuchar(on: boolean) {
  reproduciendo = on;
  if (on) cargarAudio();
  else audio?.pause();
  document.dispatchEvent(new CustomEvent('escuchando', { detail: on }));
}
export const escuchando = () => reproduciendo;
// Volumen = el que elige el oyente × la atenuación de la consola (baja con el micrófono o una pauta)
let volBase = 1, atenuacion = 1;
const aplicarVol = () => { if (audio) audio.volume = Math.min(1, Math.max(0, volBase * atenuacion)); };
export const volumen = (v: number) => { audio ??= new Audio(); volBase = v; aplicarVol(); };
export const atenuar = (f: number) => { atenuacion = f; aplicarVol(); };

/* ---------- Reloj ---------- */
let iniciado = false;
export function iniciarEmisora() {
  if (iniciado) return; iniciado = true;
  sincronizar();
  iniciarVivo();
  addEventListener('offline', () => entrarSinRed());
  addEventListener('online', () => sincronizar());
  setInterval(() => {
    if (!estado) return;
    if (sinRed) { if (audio && !audio.paused && audio.duration) estado.actual.inicio = Date.now() - audio.currentTime * 1000; oyentes.forEach((fn) => fn(estado!, false)); return; }
    if (segundo() >= estado.actual.duracion) sincronizar();
    else oyentes.forEach((fn) => fn(estado!, false));
  }, 1000);
  setInterval(() => { if (!document.hidden && (!sinRed || navigator.onLine)) sincronizar(); }, 20000);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) sincronizar(); });
}
