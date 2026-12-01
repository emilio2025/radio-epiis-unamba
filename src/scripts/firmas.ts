// Firmas multimodales de los estados del sistema (Actividades Prácticas 13 y 14).
// Una sola fuente de verdad: la página /estados dibuja su matriz con estos datos y los reproduce.
// Cada estado combina tres canales sincronizados: visual (color + icono + texto), sonoro y háptico.
import { sonar, sonidoActivo, duracion, type Sonido } from './sonidos';

export type Estado = 'exito' | 'error' | 'cancelacion' | 'progreso';

export interface Firma {
  id: Estado;
  nombre: string;
  sonido: Sonido;
  melodia: string;      // dirección melódica
  tono: string;         // altura y timbre
  vibracion: number[];  // pulso, pausa, pulso… en ms
  haptico: string;      // descripción del patrón
  color: string;        // token de color
  icono: string;
  texto: string;        // texto visible (el color nunca va solo)
}

export const FIRMAS: Firma[] = [
  { id: 'exito', nombre: 'Éxito', sonido: 'exito', melodia: 'Ascendente (quinta justa sol5 → re6)', tono: 'Agudo · seno limpio · 2 notas',
    vibracion: [40], haptico: '1 pulso corto de 40 ms', color: 'mint', icono: '✓', texto: 'Cobro registrado' },
  { id: 'error', nombre: 'Error', sonido: 'fallo', melodia: 'Descendente y disonante (2.ª menor 311+330 → 233+247 Hz)', tono: 'Grave · onda cuadrada · más intensa',
    vibracion: [120, 60, 120, 60, 120], haptico: '3 pulsos largos de 120 ms (pausas de 60 ms)', color: 'coral', icono: '✕', texto: 'Error de validación' },
  { id: 'cancelacion', nombre: 'Cancelación', sonido: 'cancelar', melodia: 'Descendente suave, consonante (3.ª mayor mi5 → do5)', tono: 'Medio · seno · volumen 55 %',
    vibracion: [25, 120, 25], haptico: '2 toques muy breves de 25 ms (pausa de 120 ms)', color: 'faint', icono: '↩', texto: 'Operación cancelada' },
  { id: 'progreso', nombre: 'Progreso', sonido: 'progreso', melodia: 'Plana: 4 ticks iguales cada 300 ms (sol6)', tono: 'Muy agudo · triangular · 30 ms por tick, volumen 35 %',
    vibracion: [10, 290, 10, 290, 10, 290, 10], haptico: '4 micro-pulsos de 10 ms al ritmo de los ticks', color: 'aqua', icono: '⟳', texto: 'Cargando datos…' },
];

export const firma = (id: Estado) => FIRMAS.find((f) => f.id === id)!;
export const duracionFirma = (id: Estado) => duracion(firma(id).sonido);

// Vibración: se puede apagar aparte del sonido (ej.: equipo apoyado en la mesa de la cabina)
let vibra = true;
try { vibra = localStorage.getItem('vibracion') !== 'no'; } catch {}
export const vibracionActiva = () => vibra;
export const vibracionDisponible = () => typeof navigator !== 'undefined' && 'vibrate' in navigator;
export function ponerVibracion(on: boolean) {
  vibra = on;
  try { localStorage.setItem('vibracion', on ? 'si' : 'no'); } catch {}
}
export function vibrar(patron: number[] | number) {
  if (!vibra) return;
  if ((navigator as any).userActivation && !(navigator as any).userActivation.hasBeenActive) return; // el navegador lo bloquearía igual
  try { navigator.vibrate?.(patron); } catch { /* el equipo no vibra: los otros canales siguen */ }
}

/**
 * Emite la firma completa en el mismo cuadro de animación: el cambio visual (callback),
 * el sonido y la vibración salen juntos para que el usuario los perciba como un solo evento.
 * Respeta el silencio general de la interfaz (WCAG 1.4.2).
 */
export function emitir(id: Estado, visual?: () => void) {
  const f = firma(id);
  requestAnimationFrame(() => {
    visual?.();
    if (sonidoActivo()) sonar(f.sonido);
    vibrar(f.vibracion);
  });
}
