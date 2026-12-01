// Sonidos de la interfaz, generados con Web Audio (sin archivos de audio).
// Cada tipo de respuesta suena distinto para reconocerla sin mirar la pantalla.
export type Sonido = 'toque' | 'ok' | 'aviso' | 'error' | 'abrir' | 'micOn' | 'micOff' | 'alerta' | 'exito' | 'fallo' | 'cancelar' | 'progreso' | 'tick';

type Nota = [frec: number, inicio: number, dur: number, onda?: OscillatorType, vol?: number];
const PARTITURAS: Record<Sonido, Nota[]> = {
  toque: [[880, 0, 0.045, 'triangle', 0.5]],                                   // clic corto al pulsar
  ok: [[660, 0, 0.11], [990, 0.09, 0.2]],                                      // confirmación: dos notas que suben
  aviso: [[520, 0, 0.14, 'triangle'], [520, 0.2, 0.14, 'triangle']],           // advertencia: misma nota dos veces
  error: [[330, 0, 0.16, 'square', 0.45], [220, 0.14, 0.26, 'square', 0.45]],  // error: dos notas graves que bajan
  abrir: [[440, 0, 0.07, 'sine', 0.6], [587, 0.05, 0.1, 'sine', 0.6]],         // se abre una ventana
  micOn: [[523, 0, 0.09], [784, 0.08, 0.09], [1047, 0.16, 0.18]],              // micrófono abierto: sube
  micOff: [[1047, 0, 0.09], [784, 0.08, 0.09], [523, 0.16, 0.18]],             // micrófono cerrado: baja
  // Firmas de estado (Actividades 13 y 14) · mismo timbre base (seno) y misma familia tonal (sol mayor)
  exito: [[784, 0, 0.12], [1175, 0.1, 0.2]],                                   // sube una quinta (sol → re): ~0,3 s
  fallo: [[311, 0, 0.2, 'square', 0.5], [330, 0, 0.2, 'square', 0.5], [233, 0.2, 0.3, 'square', 0.5], [247, 0.2, 0.3, 'square', 0.5]], // grave, baja y disonante (2.ª menor): 0,5 s
  cancelar: [[659, 0, 0.16, 'sine', 0.55], [523, 0.15, 0.24, 'sine', 0.55]],   // baja una 3.ª mayor, suave y consonante: ~0,4 s
  progreso: [[1568, 0, 0.03, 'triangle', 0.35], [1568, 0.3, 0.03, 'triangle', 0.35], [1568, 0.6, 0.03, 'triangle', 0.35], [1568, 0.9, 0.03, 'triangle', 0.35]], // 4 ticks sutiles: 0,93 s
  tick: [[1568, 0, 0.03, 'triangle', 0.35]],                                  // un tick de carga (se repite cada 300 ms mientras el sistema trabaja)
  alerta: [[740, 0, 0.18, 'sawtooth', 0.4], [554, 0.22, 0.18, 'sawtooth', 0.4], [740, 0.44, 0.18, 'sawtooth', 0.4], [554, 0.66, 0.24, 'sawtooth', 0.4]], // emergencia
};

let VOLUMEN = 0.16;
let ctx: AudioContext | null = null;
let activo = true;
try { activo = localStorage.getItem('sonido') !== 'no'; } catch {}

try { const v = Number(localStorage.getItem('volumen')); if (v > 0 && v <= 1) VOLUMEN = 0.32 * v; } catch {}

export const sonidoActivo = () => activo;
/** Volumen de las señales, 0 a 1 (por defecto 0,5). */
export const volumenActual = () => VOLUMEN / 0.32;
export function ponerVolumen(v: number) {
  VOLUMEN = 0.32 * Math.min(1, Math.max(0.05, v));
  try { localStorage.setItem('volumen', String(volumenActual())); } catch {}
}
/** Duración total de una firma en segundos (para verificar la brevedad). */
export const duracion = (tipo: Sonido) => Math.max(...PARTITURAS[tipo].map(([, i, d]) => i + d));
export const partitura = (tipo: Sonido) => PARTITURAS[tipo];
export function ponerSonido(on: boolean) {
  activo = on;
  try { localStorage.setItem('sonido', on ? 'si' : 'no'); } catch {}
}

export function sonar(tipo: Sonido) {
  if (!activo) return;
  try {
    ctx ??= new AudioContext();
    if (ctx.state === 'suspended') ctx.resume();
    const t0 = ctx.currentTime + 0.01;
    for (const [frec, ini, dur, onda = 'sine', vol = 1] of PARTITURAS[tipo]) {
      const osc = ctx.createOscillator(), gan = ctx.createGain();
      osc.type = onda;
      osc.frequency.value = frec;
      gan.gain.setValueAtTime(0.0001, t0 + ini);
      gan.gain.exponentialRampToValueAtTime(VOLUMEN * vol, t0 + ini + 0.012);
      gan.gain.exponentialRampToValueAtTime(0.0001, t0 + ini + dur);
      osc.connect(gan).connect(ctx.destination);
      osc.start(t0 + ini);
      osc.stop(t0 + ini + dur + 0.03);
    }
  } catch { /* sin audio disponible: la interfaz sigue funcionando igual */ }
}
