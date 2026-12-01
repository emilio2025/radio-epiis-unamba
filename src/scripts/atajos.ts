// Actividad Práctica 18 · Diseño inclusivo.
// Escenario 2 — operar la cabina con una sola mano y sin ratón:
//   permanente (movilidad reducida en una mano), temporal (brazo enyesado),
//   situacional (una mano en el micrófono o en el teléfono del oyente).
// Atajos de una sola tecla para las acciones de cabina y Alt + número para cambiar de módulo.
// No actúan mientras se escribe en un campo, para no robar letras.
import { toast } from './comun';
import { MODULOS } from '../data/atajos';

const visible = (el: Element | null): el is HTMLElement => !!el && (el as HTMLElement).offsetParent !== null;
const primero = (sel: string) => [...document.querySelectorAll<HTMLElement>(sel)].find(visible) ?? null;
const pulsar = (sel: string, nombre: string) => {
  const b = primero(sel);
  if (!b) return toast(`«${nombre}» funciona en otra pantalla`, 'Ve a la Cabina con Alt + 1 y vuelve a pulsar la tecla.', 'amber');
  b.focus({ preventScroll: false });
  b.click();
};

const escribiendo = (t: EventTarget | null) => {
  const el = t as HTMLElement | null;
  return !!el && (el.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName));
};

export function iniciarAtajos(alternarContraste: () => void) {
  const dlg = document.getElementById('atajos') as HTMLDialogElement | null;
  // Interruptor para apagar los atajos de una sola tecla (WCAG 2.1.4)
  let unaTecla = true;
  try { unaTecla = localStorage.getItem('atajos') !== 'no'; } catch {}
  const sw = document.getElementById('atajos-on');
  sw?.setAttribute('aria-checked', String(unaTecla));
  sw?.addEventListener('click', () => {
    unaTecla = !unaTecla;
    sw.setAttribute('aria-checked', String(unaTecla));
    try { localStorage.setItem('atajos', unaTecla ? 'si' : 'no'); } catch {}
  });
  document.querySelectorAll('[data-abrir-atajos]').forEach((b) => b.addEventListener('click', () => dlg?.showModal()));

  document.addEventListener('keydown', (e) => {
    if (e.defaultPrevented || e.ctrlKey || e.metaKey) return;
    const k = e.key.toLowerCase();

    // Alt + número: módulos · Alt + C: alto contraste (funcionan aunque se esté escribiendo)
    if (e.altKey) {
      const n = Number(e.code.replace('Digit', ''));
      if (n >= 1 && n <= MODULOS.length) { e.preventDefault(); location.href = MODULOS[n - 1][0]; }
      else if (e.code === 'KeyC') { e.preventDefault(); alternarContraste(); }
      return;
    }
    if (escribiendo(e.target) || dlg?.open && k !== '?') return;
    if (!unaTecla && k !== '?') return; // el usuario apagó los atajos de una tecla (WCAG 2.1.4)
    if ([...document.querySelectorAll('.modal-card, [role="alertdialog"]')].some(visible)) return; // un modal abierto manda

    const enCabina = location.pathname === '/';
    if (k === '?') { e.preventDefault(); dlg?.open ? dlg.close() : dlg?.showModal(); return; }
    if (k === 'm') { e.preventDefault(); return pulsar('[data-mic]', 'Micrófono'); }
    if (k === '/') { const f = primero('input[type="search"]'); if (f) { e.preventDefault(); f.focus(); } return; }
    if (!enCabina) return;
    if (k === 'n') return pulsar('.b-siguiente', 'Siguiente canción');
    if (k === 'a') return pulsar('.b-autodj', 'Volver al AutoDJ');
    if (k === 'i') return pulsar('.b-id, [data-id-emisora]', 'Identificación de emisora');
    if (/^[1-6]$/.test(k)) {
      const carts = [...document.querySelectorAll<HTMLElement>('.cart')].filter(visible);
      const c = carts[Number(k) - 1];
      if (c) { e.preventDefault(); c.focus(); c.click(); }
    }
  });
}
