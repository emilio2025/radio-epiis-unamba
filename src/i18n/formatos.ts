// Localización regional (l10n): fecha, hora y moneda.
// Las reglas salen del bloque "formatos" de cada diccionario (es.json / qu.json).
// Las dos lenguas comparten región (Perú), por eso usan el mismo formato:
//   fecha DD/MM/AAAA · hora 24 h o 12 h (a elección del operador) · moneda S/ (PEN).
import es from './es.json';

export type FormatoHora = '24h' | '12h';
const F = es.formatos;

let formatoHora: FormatoHora = F.hora as FormatoHora;
try { const g = localStorage.getItem('hora'); if (g === '12h' || g === '24h') formatoHora = g; } catch {}

export const horaActual = () => formatoHora;

export function ponerFormatoHora(h: FormatoHora) {
  formatoHora = h;
  try { localStorage.setItem('hora', h); } catch {}
  document.documentElement.dataset.formatoHora = h;
  document.dispatchEvent(new CustomEvent('formato', { detail: h }));
}

const dos = (n: number) => String(n).padStart(2, '0');

/** 16/11/2026 */
export function fecha(d: Date = new Date()): string {
  return F.fecha.replace('DD', dos(d.getDate())).replace('MM', dos(d.getMonth() + 1)).replace('AAAA', String(d.getFullYear()));
}

/** 19:42:05 · 7:42:05 p. m. (acepta Date o "HH:MM") */
export function hora(d: Date | string = new Date(), segundos = false): string {
  let h: number, m: number, s = 0;
  if (typeof d === 'string') [h, m] = d.split(':').map(Number);
  else { h = d.getHours(); m = d.getMinutes(); s = d.getSeconds(); }
  const resto = `${dos(m)}${segundos ? ':' + dos(s) : ''}`;
  if (formatoHora === '24h') return `${dos(h)}:${resto}`;
  const h12 = h % 12 || 12;
  return `${h12}:${resto} ${h < 12 ? 'a. m.' : 'p. m.'}`;
}

const soles = new Intl.NumberFormat(F.locale, { style: 'currency', currency: F.moneda, minimumFractionDigits: F.decimales, maximumFractionDigits: F.decimales });

/** S/ 1,260.00 */
export function moneda(n: number): string {
  // Intl puede devolver "S/ 1,260.00" con espacio duro; se normaliza a "S/ " para que se lea igual en todas partes
  return soles.format(n).replace(/^S\/\s*/, `${F.simboloMoneda} `);
}

/** Repinta todo lo marcado con data-fecha, data-hora o data-moneda. */
export function pintarFormatos(raiz: ParentNode = document) {
  raiz.querySelectorAll<HTMLElement>('[data-fecha]').forEach((el) => (el.textContent = fecha(el.dataset.fecha ? new Date(el.dataset.fecha) : new Date())));
  raiz.querySelectorAll<HTMLElement>('[data-hora]').forEach((el) => (el.textContent = hora(el.dataset.hora || new Date())));
  raiz.querySelectorAll<HTMLElement>('[data-moneda]').forEach((el) => (el.textContent = moneda(Number(el.dataset.moneda))));
}
