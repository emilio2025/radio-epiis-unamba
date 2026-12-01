// Funciones del nivel avanzado: cola del AutoDJ con inserción por categorías (Cabina)
// y edición / eliminación protegida de canciones (Música).
import { $, $$, toast, abrir, cerrar, conSonido, conCarga, botonDe, marcarError } from './comun';
import { api } from './api';
import { adelantar } from './emisora';

const norm = (s: string) => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');

/* ---------- Cabina: insertar en la cola (3 categorías + búsqueda en la base de datos) ---------- */
const cola = $('#cola');
if (cola) {
  let cat = 'Canción', pedido = 0;
  const buscar = $<HTMLInputElement>('#ins-buscar')!, lista = $('#ins-lista')!;
  const fmtD = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
  const pautas = $$<HTMLButtonElement>('.cart[data-pauta]').map((c) => ({ id: c.dataset.pauta!, nombre: c.dataset.nombre!, dur: Number(c.dataset.dur), boton: c }));
  async function pintar() {
    const q = buscar.value.trim(), mio = ++pedido;
    $$('#ins-cats button').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.cat === cat)));
    buscar.placeholder = `🔍  Busca dentro de «${cat}» (2–3 letras)`;
    let items: { nombre: string; dur: number; fn: () => Promise<void> | void }[] = [];
    if (cat === 'Cuña y pauta') {
      items = pautas.filter((p) => !/^ID|Hora exacta/.test(p.nombre) && (!q || norm(p.nombre).includes(norm(q))))
        .map((p) => ({ nombre: p.nombre, dur: p.dur, fn: () => { cerrar('m-insertar'); p.boton.click(); } }));
    } else {
      lista.innerHTML = '<div class="esqueleto-fila"><span class="esqueleto-t flex-1"></span><span class="esqueleto-t w-10"></span></div>'.repeat(3);
      try {
        const r = await api<{ items: any[] }>(`/api/canciones?por=8&q=${encodeURIComponent(q)}${cat === 'Jingle e ID' ? '&genero=Jingles' : ''}`);
        if (mio !== pedido) return;
        items = r.items.filter((c) => cat === 'Jingle e ID' || c.genero !== 'Jingles').map((c) => ({
          nombre: `${c.titulo} · ${c.artista}`, dur: c.duracion,
          fn: async () => {
            await adelantar(c.id);
            cerrar('m-insertar');
            toast(`«${c.titulo}» insertada`, 'Sonará al terminar la canción actual', 'mint');
          },
        }));
      } catch (e: any) { lista.innerHTML = `<p class="py-5 text-center text-[13px] text-muted">${e.message}</p>`; return; }
    }
    lista.innerHTML = '';
    items.forEach((it) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'row flex w-full items-center gap-3 px-3 py-2.5 text-left';
      b.innerHTML = `<span class="min-w-0 flex-1 truncate text-[13px] font-semibold text-hi" data-no-traducir></span><span class="font-mono text-xs text-muted">${fmtD(it.dur)}</span><span class="link text-xs">Insertar</span>`;
      b.firstElementChild!.textContent = it.nombre;
      b.onclick = () => conCarga(b, 400, it.fn);
      lista.append(b);
    });
    if (!items.length) lista.innerHTML = `<p class="py-5 text-center text-[13px] text-muted">No encontramos «${q.replace(/</g, '')}» en esta categoría. Prueba con otra palabra.</p>`;
  }
  let t = 0;
  $$('#ins-cats button').forEach((b) => (b.onclick = () => { cat = b.dataset.cat!; buscar.value = ''; pintar(); }));
  buscar.addEventListener('input', () => { clearTimeout(t); t = window.setTimeout(pintar, 220); });
  $('#btn-insertar')!.onclick = () => { buscar.value = ''; pintar(); abrir('m-insertar'); setTimeout(() => buscar.focus(), 80); };
  $('#ins-sugerida')!.onclick = () => { cerrar('m-insertar'); pautas[0]?.boton.click(); };
}

/* ---------- Música: editar metadatos y eliminar con doble confirmación ---------- */
const fEd = $<HTMLFormElement>('#f-editar');
if (fEd) {
  let fila: HTMLElement | null = null;
  const campo = (n: string) => fEd.elements.namedItem(n) as HTMLInputElement;
  // Delegación: las filas de la biblioteca se crean con cada página que llega de la API
  $('#biblioteca')?.addEventListener('click', (ev) => {
    const b = (ev.target as HTMLElement).closest<HTMLElement>('.b-editar, .b-eliminar');
    if (!b) return;
    fila = b.closest('li')!;
    if (b.classList.contains('b-eliminar')) return pedirEliminar();
    campo('titulo').value = fila.dataset.titulo!;
    campo('artista').value = fila.dataset.artista!;
    campo('genero').value = fila.dataset.genero!;
    abrirPuntos(fila);
    abrir('m-editar');
  });
  // Puntos de la pista (avanzado): entrada, fin de la intro y comienzo del final, sobre la forma de onda
  const seg = (t: string) => { const [m, x] = t.split(':').map(Number); return m * 60 + (x || 0); };
  const mmss = (n: number) => `${Math.floor(n / 60)}:${String(Math.round(n) % 60).padStart(2, '0')}`;
  const rangos = $$<HTMLInputElement>('[data-pt]');
  let durPista = 200;
  const pintarPuntos = () => rangos.forEach((r) => {
    const id = r.dataset.pt!;
    $(`[data-pt-v="${id}"]`)!.textContent = mmss(+r.value);
    $(`#mk-${id}`)!.style.left = `${(+r.value / durPista) * 100}%`;
    r.style.setProperty('--p', `${(+r.value / durPista) * 100}%`);
  });
  rangos.forEach((r) => r.addEventListener('input', () => {
    // Orden lógico: entrada ≤ fin de intro ≤ comienzo del final
    const [c, i, o] = rangos.map((x) => +x.value);
    if (r.dataset.pt === 'cue' && c > i) rangos[1].value = String(c);
    if (r.dataset.pt === 'intro') { if (i < c) rangos[0].value = String(i); if (i > o) rangos[2].value = String(i); }
    if (r.dataset.pt === 'outro' && o < i) rangos[1].value = String(o);
    pintarPuntos();
  }));
  function abrirPuntos(li: HTMLElement) {
    if (!rangos.length) return;
    const durTxt = [...li.querySelectorAll('span')].map((x) => x.textContent!.trim()).find((t) => /^\d+:\d\d$/.test(t)) ?? '3:20';
    durPista = Math.max(10, seg(durTxt));
    const introTxt = li.querySelector('.tec span:nth-child(3)')?.textContent?.replace('intro', '').trim() ?? '0:08';
    const intro = /\d/.test(introTxt) ? seg(introTxt) : 0;
    rangos.forEach((r) => (r.max = String(durPista)));
    rangos[0].value = li.dataset.cue ?? '1';
    rangos[1].value = li.dataset.intro ?? String(intro);
    rangos[2].value = li.dataset.outro ?? String(Math.max(intro, durPista - 12));
    // Forma de onda aproximada a partir del título (siempre la misma para la misma pista)
    let h = [...li.dataset.titulo!].reduce((a, ch) => (a * 31 + ch.charCodeAt(0)) >>> 0, 7);
    const rnd = () => ((h = (h * 1103515245 + 12345) >>> 0) / 2 ** 32);
    const barras = Array.from({ length: 100 }, (_, k) => {
      const env = Math.min(1, k / 8, (100 - k) / 10) * (0.55 + 0.45 * Math.sin(k / 6));
      const a = Math.max(2, (0.25 + 0.75 * rnd()) * env * 30);
      return `<rect x="${k * 4 + 0.5}" y="${32 - a}" width="3" height="${a * 2}" rx="1"/>`;
    }).join('');
    $('#onda')!.innerHTML = `<g fill="currentColor" class="text-white/35">${barras}</g>`;
    pintarPuntos();
  }

  $$('#gen-cats button').forEach((b) => (b.onclick = () => { campo('genero').value = b.textContent!.trim(); campo('genero').focus(); }));
  fEd.onsubmit = (e) => {
    e.preventDefault();
    const f = fila;
    if (!f) return;
    const t = campo('titulo').value.trim(), a = campo('artista').value.trim(), g = campo('genero').value.trim();
    if (!t) return void marcarError(campo('titulo'), 'Falta el título de la canción. Sin él, el registro de emisión no sabrá qué sonó. Escríbelo para guardar.');
    if (!a) return void marcarError(campo('artista'), 'Falta el artista. Se usa para no repetir al mismo intérprete seguido. Escríbelo para guardar.');
    return conCarga(botonDe(e), 650, async () => {
    const fila = f;
    await api(`/api/canciones/${fila.dataset.id}`, { metodo: 'PATCH', datos: { titulo: t, artista: a, genero: g || undefined }, pendiente: `Editar «${t}»` });
    Object.assign(fila.dataset, { titulo: t, artista: a, genero: g });
    if (rangos.length && document.documentElement.dataset.nivel === 'avanzado') {
      const [c, i, o] = rangos.map((x) => x.value);
      Object.assign(fila.dataset, { cue: c, intro: i, outro: o });
      const it = fila.querySelector('.tec span:nth-child(3)');
      if (it) it.textContent = `intro ${mmss(+i - +c)}`;
    }
    const ps = fila.querySelectorAll('p');
    ps[0].textContent = t;
    ps[1].textContent = a;
    const pill = fila.querySelector('.pill');
    if (pill && g) pill.textContent = g;
    cerrar('m-editar');
    toast('Metadatos guardados', `«${t}» · ${a}`);
    });
};

  // Eliminar: hay que escribir el nombre y marcar la casilla; después se puede deshacer 10 s
  const inp = $<HTMLInputElement>('#del-nombre')!, chk = $<HTMLInputElement>('#del-check')!, ok = $<HTMLButtonElement>('#del-ok')!;
  const revisar = () => {
    const coincide = !!fila && norm(inp.value.trim()) === norm(fila.dataset.titulo!);
    $('#del-coincide')!.hidden = !coincide;
    ok.disabled = !(coincide && chk.checked);
  };
  inp.addEventListener('input', revisar);
  chk.addEventListener('change', revisar);
  function pedirEliminar() {
    if (!fila) return;
    $('#del-titulo')!.textContent = fila.dataset.titulo!;
    inp.value = '';
    chk.checked = false;
    revisar();
    abrir('m-eliminar');
    setTimeout(() => inp.focus(), 80);
  }
  ok.onclick = () => conCarga(ok, 400, async () => {
    if (!fila) return;
    const f = fila, sig = f.nextSibling, padre = f.parentElement!, id = f.dataset.id;
    await api(`/api/canciones/${id}`, { metodo: 'DELETE' });
    f.remove();
    cerrar('m-eliminar');
    conSonido('aviso');
    // Borrado lógico: «Deshacer» la vuelve a activar en MySQL
    toast(`«${f.dataset.titulo}» eliminada`, 'Tienes 10 segundos para deshacer', 'coral', { texto: 'Deshacer', fn: async () => {
      try { await api(`/api/canciones/${id}`, { metodo: 'PUT' }); padre.insertBefore(f, sig); toast('Canción restaurada', `«${f.dataset.titulo}» volvió a la biblioteca`); }
      catch (e: any) { toast(e.message, e.detalle, 'coral'); }
    } }, 10000);
  });
}
