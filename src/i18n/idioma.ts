// Cambio de idioma de toda la interfaz (español ↔ runasimi) · i18n.
// Los textos viven en dos diccionarios JSON con la misma estructura (meta, formatos, textos por pantalla, patrones):
//   es.json → catálogo fuente: cada texto visible de la app, agrupado por pantalla.
//   qu.json → la misma clave con su traducción al runasimi (quechua chanka).
// Este módulo reemplaza cada texto visible por su traducción y vigila la página para traducir
// también lo que aparece después (avisos, estados, etc.). Los nombres propios no están en el diccionario.
import es from './es.json';
import qu from './qu.json';

export type Idioma = 'es' | 'qu';
type Diccionario = { meta: { id: string; nombre: string; corto: string; lang: string }; textos: Record<string, Record<string, string>>; patrones: string[][] };
const ARCHIVOS: Record<Idioma, Diccionario> = { es, qu };

export const IDIOMAS = (Object.values(ARCHIVOS)).map((d) => ({ id: d.meta.id as Idioma, nombre: d.meta.nombre, corto: d.meta.corto, lang: d.meta.lang }));

/** Une las secciones (navegacion, cabina, musica…) en una sola tabla texto → traducción. */
const plano = (d: Diccionario) => Object.assign({}, ...Object.values(d.textos)) as Record<string, string>;
const DICC: Record<Exclude<Idioma, 'es'>, { textos: Record<string, string>; patrones: [RegExp, string][] }> = {
  qu: { textos: plano(qu), patrones: qu.patrones.map(([r, t]) => [new RegExp(r), t] as [RegExp, string]) },
};

// En desarrollo avisa si a qu.json le falta alguna clave de es.json (o le sobra)
if (import.meta.env.DEV) {
  const fuente = Object.keys(plano(es)), destino = DICC.qu.textos;
  const faltan = fuente.filter((k) => !(k in destino));
  if (faltan.length) console.warn(`[i18n] qu.json no traduce ${faltan.length} textos:`, faltan);
}

const norm = (s: string) => s.replace(/[\s ]+/g, ' ').trim();
const LETRAS = /[A-Za-zÁÉÍÓÚáéíóúÑñ]/;
const ATRIBUTOS = ['placeholder', 'title', 'aria-label'];
const NO_TRADUCIR = 'script, style, textarea, [data-no-traducir]';

let idioma: Idioma = 'es';
try { const g = localStorage.getItem('idioma'); if (g === 'qu' || g === 'es') idioma = g; } catch {}
export const idiomaActual = () => idioma;

// Para volver al español sin recargar: cada nodo recuerda su texto original
const original = new WeakMap<Node, string>();
const puesto = new WeakMap<Node, string>();
const attrOriginal = new WeakMap<Element, Record<string, string>>();
const attrPuesto = new WeakMap<Element, Record<string, string>>();
let inverso = new Map<string, string>();

function construirInverso() {
  inverso = new Map();
  if (idioma === 'es') return;
  for (const [es, tr] of Object.entries(DICC[idioma].textos)) inverso.set(norm(tr), es);
}

/** Traduce un texto en español (ya normalizado) al idioma actual. */
export function t(es: string): string {
  if (idioma === 'es' || !es) return es;
  const d = DICC[idioma];
  const directo = d.textos[es];
  if (directo !== undefined) return directo;
  for (const [re, plantilla] of d.patrones) {
    const m = es.match(re);
    if (m) return plantilla.replace(/\$(\d)/g, (_, i) => t(norm(m[Number(i)] ?? '')));
  }
  return es;
}

function conBordes(crudo: string, traducido: string) {
  const ini = crudo.match(/^[\s ]*/)![0], fin = crudo.match(/[\s ]*$/)![0];
  return ini + traducido + fin;
}

function traducirNodo(n: Text) {
  const v = n.nodeValue ?? '';
  if (puesto.get(n) === v) return; // lo pusimos nosotros
  // La app cambió el texto: ese es el nuevo original (si llegó ya traducido, se recupera el español)
  const k = norm(v);
  const es = inverso.get(k);
  const crudo = es ? conBordes(v, es) : v;
  original.set(n, crudo);
  if (!LETRAS.test(crudo)) { puesto.set(n, v); return; }
  const tr = idioma === 'es' ? crudo : conBordes(crudo, t(norm(crudo)));
  puesto.set(n, tr);
  if (tr !== v) n.nodeValue = tr;
}

function retraducirNodo(n: Text) {
  const crudo = original.get(n);
  if (crudo === undefined) return traducirNodo(n);
  const tr = idioma === 'es' || !LETRAS.test(crudo) ? crudo : conBordes(crudo, t(norm(crudo)));
  puesto.set(n, tr);
  if (n.nodeValue !== tr) n.nodeValue = tr;
}

function traducirAtributo(el: Element, a: string, forzar = false) {
  const v = el.getAttribute(a);
  if (v === null) return;
  const orig = attrOriginal.get(el) ?? {}, put = attrPuesto.get(el) ?? {};
  if (!forzar && put[a] === v) return; // lo pusimos nosotros
  if (orig[a] === undefined || put[a] !== v) orig[a] = inverso.get(norm(v)) ?? v; // valor nuevo de la app
  const tr = idioma === 'es' ? orig[a] : t(norm(orig[a]));
  put[a] = tr;
  attrOriginal.set(el, orig);
  attrPuesto.set(el, put);
  if (tr !== v) el.setAttribute(a, tr);
}

function recorrer(raiz: Node, forzar: boolean) {
  if (raiz.nodeType === Node.TEXT_NODE) {
    if (!(raiz.parentElement?.closest(NO_TRADUCIR))) forzar ? retraducirNodo(raiz as Text) : traducirNodo(raiz as Text);
    return;
  }
  if (raiz.nodeType !== Node.ELEMENT_NODE) return;
  const el = raiz as Element;
  if (el.closest(NO_TRADUCIR)) return;
  const w = document.createTreeWalker(el, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT, {
    acceptNode: (n) => (n.nodeType === Node.ELEMENT_NODE && (n as Element).matches(NO_TRADUCIR) ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT),
  });
  let n: Node | null = el;
  while (n) {
    if (n.nodeType === Node.TEXT_NODE) forzar ? retraducirNodo(n as Text) : traducirNodo(n as Text);
    else for (const a of ATRIBUTOS) traducirAtributo(n as Element, a, forzar);
    n = w.nextNode();
  }
}

let tituloOriginal = '';
function aplicarTodo(forzar: boolean) {
  construirInverso();
  const meta = IDIOMAS.find((i) => i.id === idioma)!;
  document.documentElement.lang = meta.lang;
  document.documentElement.dataset.idioma = idioma;
  if (!tituloOriginal) tituloOriginal = document.title;
  document.title = idioma === 'es' ? tituloOriginal : tituloOriginal.split(' · ').map((p) => t(norm(p))).join(' · ');
  recorrer(document.body, forzar);
  document.documentElement.dataset.traducido = '';
}

export function ponerIdioma(nuevo: Idioma) {
  if (nuevo === idioma) return;
  idioma = nuevo;
  try { localStorage.setItem('idioma', nuevo); } catch {}
  aplicarTodo(true);
  document.dispatchEvent(new CustomEvent('idioma', { detail: nuevo }));
}

/** Arranca la traducción y vigila los cambios de la página. */
export function iniciarIdioma() {
  aplicarTodo(false);
  new MutationObserver((cambios) => {
    for (const c of cambios) {
      if (c.type === 'characterData') recorrer(c.target, false);
      else if (c.type === 'attributes') { if (!(c.target as Element).closest(NO_TRADUCIR)) traducirAtributo(c.target as Element, c.attributeName!); }
      else c.addedNodes.forEach((n) => recorrer(n, false));
    }
  }).observe(document.body, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ATRIBUTOS });
}
