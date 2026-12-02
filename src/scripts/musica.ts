// Módulo Música: biblioteca de 1000+ canciones (MySQL, paginada), listas de reproducción y orden de cada lista.
import { $, $$, toast, abrir, cerrar, conCarga, botonDe } from './comun';
import { sonidoCarga } from './retro';
import { api } from './api';
import { actual, alCambiar, adelantar } from './emisora';

type Cancion = { id: number; titulo: string; artista: string; genero: string; tono: string; duracion: number; bpm: number; lufs: number; intro_s: number; anio: number };
const esAdmin = !!(window as any).ES_ADMIN;
const fmt = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
const esc = (t: string) => t.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);

/* ---------- Biblioteca: búsqueda, género, orden y páginas (cada cambio es una consulta a la API) ---------- */
let genero = 'Todo', pagina = 1, paginas = 1, control: AbortController | null = null;
const buscar = $<HTMLInputElement>('#buscar')!, ul = $('#biblioteca')!, ordenPor = $<HTMLSelectElement>('#orden-por')!;
const listaSel = () => $('#listas .lista-sel') as HTMLElement | null;
const esqueleto = () => Array.from({ length: 8 }, () => `<li class="esqueleto-fila py-[9px] pr-3 pl-2" aria-hidden="true"><span class="flex min-w-0 flex-1 flex-col gap-1.5"><span class="esqueleto-t h-3.5 w-[46%]"></span><span class="esqueleto-t h-3 w-[30%]"></span></span><span class="esqueleto-t h-5 w-16 rounded-full max-sm:hidden"></span><span class="esqueleto-t h-3.5 w-9"></span><span class="esqueleto-t h-3.5 w-20"></span></li>`).join('');

function fila(c: Cancion) {
  const sonando = actual()?.actual.id === c.id;
  const li = document.createElement('li');
  li.className = `row flex items-center gap-3.5 py-[7px] pr-3 pl-2${sonando ? ' row-on' : ''}`;
  Object.assign(li.dataset, { id: String(c.id), titulo: c.titulo, artista: c.artista, genero: c.genero, dur: String(c.duracion) });
  li.innerHTML = `
    <div class="min-w-0 flex-1" data-no-traducir>
      <p class="truncate text-[13.5px] leading-[18px] font-bold text-hi">${esc(c.titulo)}</p>
      <p class="mt-0.5 truncate text-xs leading-[18px] text-muted">${esc(c.artista)}${c.anio ? ` · ${c.anio}` : ''}</p>
    </div>
    <span class="tec flex gap-3 whitespace-nowrap font-mono text-[11.5px] leading-4 text-muted tabular-nums max-xl:hidden" data-niveles="avanzado" title="BPM · sonoridad integrada · intro hablable">
      <span class="w-[52px] text-right">${c.bpm ? `${c.bpm} bpm` : '—'}</span><span class="w-[74px] text-right">${c.lufs.toFixed(1)} LUFS</span><span class="w-[70px] text-right">intro 0:${String(c.intro_s).padStart(2, '0')}</span>
    </span>
    <span class="pill c-${c.tono} max-sm:hidden">${esc(c.genero)}</span>
    <span class="w-[34px] font-mono text-[12.5px] leading-[17px] text-muted tabular-nums">${fmt(c.duracion)}</span>
    ${sonando ? '<span class="flex min-w-[110px] items-center gap-2 text-xs leading-4 font-bold text-coral"><span class="eq-vivo" aria-hidden="true"><i></i><i></i><i></i><i></i></span>Sonando</span>'
      : `<span class="flex min-w-[110px] flex-col items-start gap-0.5"><button type="button" class="anadir link inline-flex min-h-6 items-center whitespace-nowrap text-xs leading-4" data-cargando="Añadiendo…">＋ Añadir a lista</button><button type="button" class="adelantar link inline-flex min-h-6 items-center whitespace-nowrap text-xs leading-4 !text-muted" data-cargando="Un momento…">▶ Que suene después</button></span>`}
    <span class="flex gap-3 text-xs leading-4 font-bold" data-niveles="avanzado">
      <button type="button" class="b-editar inline-flex min-h-6 items-center text-aqua hover:underline">Editar</button>
      ${!sonando && esAdmin ? '<button type="button" class="b-eliminar inline-flex min-h-6 items-center text-coral hover:underline">Eliminar</button>' : ''}
    </span>`;
  return li;
}

export async function cargar() {
  control?.abort(); control = new AbortController();
  const q = buscar.value.trim();
  ul.setAttribute('aria-busy', 'true');
  ul.innerHTML = esqueleto();
  $('#vacio')!.hidden = true;
  try {
    const r = await api<{ total: number; paginas: number; items: Cancion[]; ms: number; _cache?: boolean }>(
      `/api/canciones?pagina=${pagina}&por=25&orden=${ordenPor.value}&genero=${encodeURIComponent(genero)}&q=${encodeURIComponent(q)}`, { senal: control.signal });
    paginas = r.paginas;
    ul.innerHTML = '';
    r.items.forEach((c) => ul.append(fila(c)));
    $('#bib-resumen')!.textContent = r.total
      ? `${r.total.toLocaleString('es-PE')} canciones${genero !== 'Todo' ? ` de ${genero}` : ''}${q ? ` con «${q}»` : ''} · mostrando ${(pagina - 1) * 25 + 1}–${Math.min(pagina * 25, r.total)}${r._cache ? ' · copia guardada (sin red)' : ''}`
      : 'Sin resultados';
    $('#pag-txt')!.textContent = `Página ${pagina} de ${paginas}`;
    ($('#pag-ant') as HTMLButtonElement).disabled = pagina <= 1;
    ($('#pag-sig') as HTMLButtonElement).disabled = pagina >= paginas;
    // Act. 23: el estado vacío dice exactamente qué se buscó y dónde, en lugar de un «sin resultados» genérico
    $('#vacio')!.hidden = r.total > 0;
    if (!r.total) $('#vacio-txt')!.textContent = q ? `No encontramos «${q}»${genero !== 'Todo' ? ` en ${genero}` : ''} en la biblioteca.` : `Todavía no hay canciones de ${genero} en la biblioteca.`;
  } catch (e: any) {
    if (e?.name === 'AbortError') return;
    ul.innerHTML = '';
    $('#vacio')!.hidden = false;
    $('#vacio-txt')!.textContent = `${e.message}. ${e.detalle ?? ''}`;
  } finally { ul.removeAttribute('aria-busy'); }
}
let tBuscar = 0;
buscar.addEventListener('input', () => { clearTimeout(tBuscar); tBuscar = window.setTimeout(() => { pagina = 1; cargar(); }, 250); });
ordenPor.addEventListener('change', () => { pagina = 1; cargar(); });
$$('#filtros button').forEach((b) => (b.onclick = () => {
  genero = b.dataset.genero!; pagina = 1;
  $$('#filtros button').forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
  cargar();
}));
$('#pag-ant')!.onclick = () => { pagina = Math.max(1, pagina - 1); cargar(); ul.scrollIntoView({ block: 'nearest' }); };
$('#pag-sig')!.onclick = () => { pagina = Math.min(paginas, pagina + 1); cargar(); ul.scrollIntoView({ block: 'nearest' }); };
$('#limpiar')!.onclick = () => { buscar.value = ''; genero = 'Todo'; pagina = 1; $$('#filtros button').forEach((x, i) => x.setAttribute('aria-pressed', String(i === 0))); cargar(); };
// La fila que suena se marca sola cuando cambia la canción
alCambiar((a, cambio) => {
  if (!cambio) return;
  $$('#biblioteca li[data-id]').forEach((li) => {
    if (li.classList.contains('row-on') || Number(li.dataset.id) === a.actual.id) li.replaceWith(fila({ ...(li.dataset as any), id: Number(li.dataset.id), duracion: Number(li.dataset.dur), tono: li.querySelector('.pill')?.className.match(/c-(\w+)/)?.[1] ?? 'mint', bpm: 0, lufs: -15.7, intro_s: 0, anio: 0 } as Cancion));
  });
});

/* Acciones de cada fila (delegación: las filas se crean con cada página) */
ul.addEventListener('click', (e) => {
  const b = (e.target as HTMLElement).closest<HTMLButtonElement>('button');
  const li = b?.closest<HTMLElement>('li[data-id]');
  if (!b || !li) return;
  if (b.classList.contains('anadir')) {
    const l = listaSel();
    if (!l) return toast('Primero elige una lista', 'Tócala en «Listas de reproducción»', 'amber');
    conCarga(b, 400, async () => {
      const r = await api(`/api/listas/${l.dataset.lista}/canciones`, { metodo: 'POST', datos: { cancion_id: Number(li.dataset.id) }, pendiente: `Añadir «${li.dataset.titulo}» a ${l.dataset.nombre}` });
      b.textContent = '✓ En la lista'; b.disabled = true;
      toast(`«${li.dataset.titulo}» añadida`, `Quedó al final de «${l.dataset.nombre}»`, 'mint');
      if (!r._pendiente) { const n = $('.n-canciones', l); if (n) n.textContent = String(Number(n.textContent) + 1); cargarOrden(); }
    });
  }
  if (b.classList.contains('adelantar')) conCarga(b, 400, async () => {
    await adelantar(Number(li.dataset.id));
    b.textContent = '✓ Sonará después'; b.disabled = true;
    toast(`«${li.dataset.titulo}» sonará después`, 'Entra al terminar la canción actual', 'mint');
  });
});

/* ---------- Listas: elegir, activar/pausar y crear ---------- */
function interruptor(t: HTMLElement) {
  t.onclick = async (e) => {
    e.stopPropagation();
    const on = t.getAttribute('aria-checked') !== 'true';
    t.setAttribute('aria-checked', String(on));
    try {
      await api(`/api/listas/${t.dataset.id}`, { metodo: 'PATCH', datos: { activa: on }, pendiente: `${on ? 'Activar' : 'Pausar'} «${t.dataset.nombre}»` });
      toast(on ? `Lista «${t.dataset.nombre}» activada` : `Lista «${t.dataset.nombre}» en pausa`, on ? 'Sonará en su horario' : 'El AutoDJ no la usará', on ? 'mint' : 'amber');
    } catch (err: any) { t.setAttribute('aria-checked', String(!on)); toast(err.message, err.detalle, 'coral'); }
  };
}
function elegible(l: HTMLElement) {
  const elegir = () => {
    $$('#listas .lista').forEach((x) => { x.classList.toggle('lista-sel', x === l); $('.sel-lista', x)?.setAttribute('aria-pressed', String(x === l)); });
    $('#orden-nombre')!.textContent = l.dataset.nombre!;
    $('#orden')!.dataset.lista = l.dataset.lista;
    cargarOrden();
  };
  l.addEventListener('click', elegir); // el botón del nombre es el control accesible; la tarjeta entera también responde al clic
}
$$<HTMLElement>('#listas .toggle').forEach(interruptor);
$$<HTMLElement>('#listas .lista').forEach(elegible);

$('#btn-nueva')!.onclick = () => (esAdmin ? abrir('m-lista') : toast('Crear listas es solo para administradores', 'Pídele a un administrador que la cree', 'amber'));
$<HTMLFormElement>('#f-lista')!.onsubmit = (e) => {
  e.preventDefault();
  const form = e.currentTarget as HTMLFormElement, f = new FormData(form), nombre = String(f.get('nombre')).trim();
  if (!nombre) return void toast('Falta el nombre de la lista', '', 'coral');
  return conCarga(botonDe(e), 600, async () => {
    const r = await api<{ id: number }>('/api/listas', { metodo: 'POST', datos: { nombre, ini: f.get('ini'), fin: f.get('fin') } });
    const nueva = $('#listas .lista:last-child')!.cloneNode(true) as HTMLElement;
    nueva.dataset.lista = String(r.id); nueva.dataset.nombre = nombre;
    nueva.classList.remove('lista-sel'); $('.sel-lista', nueva)!.setAttribute('aria-pressed', 'false'); $('.sel-lista', nueva)!.setAttribute('aria-label', `Ver el orden de ${nombre}`);
    $('b', nueva)!.textContent = nombre;
    $('p', nueva)!.innerHTML = `${f.get('ini')} – ${f.get('fin')} · <span class="n-canciones">0</span> canciones`;
    const t = $('.toggle', nueva)!;
    Object.assign(t.dataset, { nombre, id: String(r.id) });
    t.setAttribute('aria-checked', 'false');
    interruptor(t); elegible(nueva);
    $('#listas')!.append(nueva);
    form.reset();
    cerrar('m-lista');
    nueva.click();
    toast(`Lista «${nombre}» creada`, 'Añádele canciones desde la biblioteca');
  });
};

/* ---------- Orden de la lista elegida: arrastrar o usar las flechas; se guarda en MySQL al soltar ---------- */
const orden = $('#orden')!;
const numerar = () => $$('li', orden).forEach((li, i) => { const n = $('.num', li); if (n) n.textContent = String(i + 1).padStart(2, '0'); });
async function guardarOrden() {
  const ids = $$('li[data-id]', orden).map((li) => Number(li.dataset.id));
  try {
    await api(`/api/listas/${orden.dataset.lista}/canciones`, { metodo: 'PUT', datos: { ids }, pendiente: `Orden de «${$('#orden-nombre')!.textContent}»` });
    toast('Orden guardado', `La lista «${$('#orden-nombre')!.textContent}» sonará en este orden`);
  } catch (e: any) { toast(e.message, e.detalle, 'coral'); }
}
let arrastrado: HTMLElement | null = null;
function preparar(li: HTMLElement) {
  li.addEventListener('dragstart', (e) => { arrastrado = li; li.classList.add('opacity-40'); e.dataTransfer!.effectAllowed = 'move'; });
  li.addEventListener('dragend', () => { li.classList.remove('opacity-40'); arrastrado = null; numerar(); guardarOrden(); });
  li.addEventListener('dragover', (e) => {
    e.preventDefault();
    if (!arrastrado || arrastrado === li) return;
    const r = li.getBoundingClientRect();
    orden.insertBefore(arrastrado, e.clientY < r.top + r.height / 2 ? li : li.nextSibling);
  });
  li.addEventListener('keydown', (e) => {
    const otro = e.key === 'ArrowUp' ? li.previousElementSibling : e.key === 'ArrowDown' ? li.nextElementSibling : null;
    if (!otro) return;
    e.preventDefault();
    orden.insertBefore(li, e.key === 'ArrowUp' ? otro : otro.nextSibling);
    numerar();
    li.focus();
    clearTimeout((li as any)._t); (li as any)._t = setTimeout(guardarOrden, 700);
  });
}
async function cargarOrden() {
  orden.setAttribute('aria-busy', 'true');
  orden.innerHTML = Array.from({ length: 5 }, () => '<li class="esqueleto-fila" aria-hidden="true"><span class="esqueleto-t w-6"></span><span class="esqueleto-t flex-1"></span></li>').join('');
  try {
    const items = await api<{ id: number; titulo: string; artista: string }[]>(`/api/listas/${orden.dataset.lista}/canciones`);
    orden.innerHTML = '';
    items.forEach((c, i) => {
      const li = document.createElement('li');
      li.draggable = true; li.tabIndex = 0; li.dataset.id = String(c.id);
      li.className = 'flex cursor-grab items-center gap-2.5 rounded-[10px] border border-white/[.07] bg-black/30 px-2.5 py-2 active:cursor-grabbing';
      li.setAttribute('aria-label', `${i + 1}. ${c.titulo}. Usa flecha arriba o abajo para moverla`);
      li.innerHTML = `<span class="text-[13px] leading-5 font-bold text-faint" aria-hidden="true">⋮⋮</span><span class="num font-mono text-xs leading-4 text-mint">${String(i + 1).padStart(2, '0')}</span><span class="nom min-w-0 flex-1 truncate text-[12.5px] leading-[17px] font-semibold text-hi" data-no-traducir>${esc(c.titulo)}</span>`;
      preparar(li); orden.append(li);
    });
    if (!items.length) orden.innerHTML = '<li class="py-3 text-xs text-muted">Esta lista está vacía. Usa «＋ Añadir a lista» en la biblioteca.</li>';
  } catch (e: any) { orden.innerHTML = `<li class="py-3 text-xs text-muted">${e.message}</li>`; }
  orden.removeAttribute('aria-busy');
}

/* ---------- Subir canciones reales: archivo → carpeta subidas/ (con progreso real) → registro en MySQL ---------- */
$('#btn-subir')!.onclick = () => abrir('m-subir');
type Fila = { f: File; li: HTMLLIElement; dur: number };
let filas: Fila[] = [];
const GEN = ['Criolla', 'Huayno', 'Cumbia', 'Andina'];
const escA = (t: string) => t.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);
/** «Eva Ayllón - Mal paso.mp3» → artista y título (si hay guion); si no, todo es el título */
function adivinar(nombre: string) {
  const base = nombre.replace(/\.[a-z0-9]+$/i, '').replace(/[_]+/g, ' ').replace(/\s*\((official|audio|video|letra|lyrics?)[^)]*\)/gi, '').trim();
  const [x, y] = base.split(/\s+-\s+/);
  return y ? { artista: x.trim(), titulo: y.trim() } : { artista: '', titulo: base };
}
const duracionDe = (f: File) => new Promise<number>((r) => {
  const a = new Audio(); const u = URL.createObjectURL(f);
  a.preload = 'metadata'; a.onloadedmetadata = () => { r(a.duration); URL.revokeObjectURL(u); }; a.onerror = () => { r(0); URL.revokeObjectURL(u); }; a.src = u;
});
const btnOk = $<HTMLButtonElement>('#btn-subir-ok');
$<HTMLInputElement>('#archivos')?.addEventListener('change', async (e) => {
  const ul = $('#subidas')!;
  for (const f of [...((e.target as HTMLInputElement).files ?? [])]) {
    const { artista, titulo } = adivinar(f.name), dur = await duracionDe(f);
    const li = document.createElement('li');
    li.className = 'inner flex flex-col gap-2 px-3.5 py-3';
    const gSel = genero !== 'Todo' && genero !== 'Jingles' ? genero : 'Criolla';
    li.innerHTML = `<div class="flex justify-between gap-3 text-xs"><span class="truncate font-semibold text-muted">${escA(f.name)} · ${dur ? `${Math.floor(dur / 60)}:${String(Math.round(dur % 60)).padStart(2, '0')}` : 'duración no legible'}</span><b class="estado flex-none font-mono text-mint"></b></div>
      <div class="grid grid-cols-[1fr_1fr_auto] gap-2 max-sm:grid-cols-1">
        <input class="field t" aria-label="Título" placeholder="Título" value="${escA(titulo)}" maxlength="90" />
        <input class="field a" aria-label="Artista" placeholder="Artista (ej.: Eva Ayllón)" value="${escA(artista)}" maxlength="80" />
        <select class="field g" aria-label="Género">${GEN.map((g) => `<option${g === gSel ? ' selected' : ''}>${g}</option>`).join('')}</select>
      </div><div class="bar"><i style="width:0"></i></div>`;
    ul.append(li); filas.push({ f, li, dur });
  }
  (e.target as HTMLInputElement).value = '';
  if (btnOk) btnOk.disabled = !filas.length;
});
function enviar(fila: Fila) {
  return new Promise<string>((ok, mal) => {
    const x = new XMLHttpRequest();
    x.open('PUT', `/api/archivo?nombre=${encodeURIComponent(fila.f.name)}`);
    x.upload.onprogress = (ev) => { if (ev.lengthComputable) { const p = (ev.loaded / ev.total) * 100; (fila.li.querySelector('.bar i') as HTMLElement).style.width = `${p}%`; fila.li.querySelector('.estado')!.textContent = `${Math.round(p)} %`; } };
    x.onload = () => { let r: any = {}; try { r = JSON.parse(x.responseText); } catch {} ; x.status === 201 ? ok(r.archivo) : mal(new Error(r.error ? `${r.error}. ${r.detalle ?? ''}` : 'No se pudo subir')); };
    x.onerror = () => mal(new Error('Se cortó la conexión mientras subía. Vuelve a intentarlo.'));
    x.send(fila.f);
  });
}
btnOk?.addEventListener('click', async () => {
  btnOk.disabled = true;
  const parar = sonidoCarga();
  let bien = 0;
  for (const fila of [...filas]) {
    const est = fila.li.querySelector('.estado')!;
    const titulo = (fila.li.querySelector('.t') as HTMLInputElement).value.trim(), artista = (fila.li.querySelector('.a') as HTMLInputElement).value.trim();
    if (!titulo || !artista) { est.textContent = 'Falta título o artista'; est.className = 'estado font-mono text-coral'; continue; }
    if (!fila.dur) { est.textContent = 'Archivo dañado'; est.className = 'estado font-mono text-coral'; continue; }
    try {
      const archivo = await enviar(fila);
      await api('/api/canciones', { metodo: 'POST', datos: { titulo, artista, genero: (fila.li.querySelector('.g') as HTMLSelectElement).value, archivo, duracion: fila.dur } });
      est.textContent = 'Lista ✓'; fila.li.querySelectorAll('input,select').forEach((c) => ((c as HTMLInputElement).disabled = true));
      filas = filas.filter((x) => x !== fila); bien++;
    } catch (e) { est.textContent = 'Error'; est.className = 'estado font-mono text-coral'; toast('No se pudo subir', (e as Error).message, 'coral'); }
  }
  parar();
  btnOk.disabled = !filas.length;
  if (bien) { toast(`${bien} ${bien === 1 ? 'canción subida' : 'canciones subidas'}`, 'Ya están en la biblioteca y en las listas de su género: el AutoDJ las tocará'); ordenPor.value = 'recientes'; pagina = 1; cargar(); }
});

cargar();
cargarOrden();
