// Interacciones de las pantallas del nivel básico (y el cambio rápido de nivel desde las notas).
import { $, $$, toast, abrir, cerrar, conCarga } from './comun';
import { api } from './api';
import { alCambiar, adelantar } from './emisora';

$$('[data-ir-nivel]').forEach((b) => (b.onclick = () => $<HTMLButtonElement>(`[data-nivel-op="${b.dataset.irNivel}"]`)?.click()));

/* Cuentas regresivas genéricas (mm:ss) */
setInterval(() => $$('.cuenta').forEach((c) => {
  const s = Math.max(0, Number(c.dataset.seg) - 1);
  c.dataset.seg = String(s);
  c.textContent = `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
}), 1000);

/* ---------- Música básica: búsqueda en la biblioteca real y «poner a continuación» en la cola del AutoDJ ---------- */
const buscar = $<HTMLInputElement>('#b-buscar');
if (buscar) {
  const res = $('#b-resultados')!, cola = $('#b-cola')!;
  const esc = (t: string) => t.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);
  const fmt = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
  let ctl: AbortController | null = null, t = 0;
  async function pedir() {
    const q = buscar!.value.trim();
    ctl?.abort(); ctl = new AbortController();
    res.innerHTML = '<li class="inner esqueleto-fila p-2.5 pr-3" aria-hidden="true"><span class="flex flex-1 flex-col gap-1.5"><span class="esqueleto-t h-4 w-1/2"></span><span class="esqueleto-t h-3 w-1/3"></span></span><span class="esqueleto-t h-[42px] w-44 rounded-xl"></span></li>'.repeat(3);
    try {
      const r = await api<{ items: any[]; total: number }>(`/api/canciones?por=${q ? 6 : 3}&orden=${q ? 'titulo' : 'recientes'}&q=${encodeURIComponent(q)}`, { senal: ctl.signal });
      const items = r.items.filter((c) => c.genero !== 'Jingles');
      res.innerHTML = items.map((c) => `<li class="inner flex items-center gap-3.5 p-2.5 pr-3"><div class="min-w-0 flex-1" data-no-traducir><p class="truncate text-[15px] leading-5 font-bold text-hi">${esc(c.titulo)}</p><p class="mt-0.5 truncate text-xs leading-[18px] text-muted">${esc(c.artista)} · ${fmt(c.duracion)}</p></div><button type="button" class="b-poner btn-primary h-[42px] py-0" data-titulo="${esc(c.titulo)}" data-id="${c.id}" data-cargando="Un momento…">＋&nbsp; Poner a continuación</button></li>`).join('');
      $('#b-sugerencia')!.textContent = q ? `${r.total} resultado${r.total === 1 ? '' : 's'}` : 'Agregadas hace poco';
      $('#b-vacio')!.hidden = items.length > 0;
    } catch (e: any) { if (e?.name !== 'AbortError') { res.innerHTML = ''; $('#b-vacio')!.hidden = false; } }
  }
  buscar.addEventListener('input', () => { clearTimeout(t); t = window.setTimeout(pedir, 250); });
  pedir();
  // «Sonará después» = la cola real del AutoDJ
  alCambiar((a) => {
    const html = a.siguientes.slice(0, 3).map((c, i) => `<li class="flex items-center gap-3 rounded-[10px] bg-black/30 px-3 py-2"><b class="num font-mono text-[13px] font-bold text-mint">${i + 1}</b><span class="min-w-0 flex-1 truncate text-[13px] leading-[18px] font-semibold text-hi" data-no-traducir>${esc(c.titulo)}${c.origen === 'pedido' ? ' · pedido' : ''}</span></li>`).join('');
    if (cola.dataset.firma !== html) { cola.dataset.firma = html; cola.innerHTML = html; }
  });
  document.addEventListener('click', (e) => {
    const b = (e.target as HTMLElement).closest<HTMLButtonElement>('.b-poner');
    if (!b || b.disabled) return;
    conCarga(b, 400, async () => {
      if (b.dataset.pedido) await api(`/api/pedidos/${b.dataset.pedido}`, { metodo: 'PATCH', datos: { estado: 'leido', sonar: true } });
      else await adelantar(Number(b.dataset.id));
      b.disabled = true; b.textContent = '✓ En cola';
      toast(`«${b.dataset.titulo}» sonará después`, 'Entra al terminar la canción actual', 'mint');
    });
  });
}

/* ---------- Parrilla básica: dar paso al siguiente programa (queda en el registro de emisión) ---------- */
const paso = $<HTMLButtonElement>('#b-paso');
if (paso) {
  const { programa, conductor, ini, fin } = paso.dataset;
  $$('#m-paso-b .modal-titulo, #m-paso-b h2').forEach((t) => (t.textContent = `¿Dar paso a ${programa}?`));
  paso.onclick = () => abrir('m-paso-b');
  $('#b-paso-ok')!.onclick = (ev) => conCarga((ev.currentTarget as HTMLButtonElement), 700, async () => {
    await api('/api/paso', { metodo: 'POST', datos: { tipo: 'paso' }, pendiente: `Paso a «${programa}»` });
    cerrar('m-paso-b');
    const filas = $$('.b-fila'), i = filas.findIndex((f) => f.classList.contains('row-on'));
    if (i >= 0) { filas[i].classList.remove('row-on'); filas[i].querySelector('.pill')?.remove(); filas[i].classList.add('opacity-50'); }
    paso.disabled = true;
    paso.textContent = '✓ Paso dado';
    toast(`${programa} al aire`, `${conductor !== 'AutoDJ' ? `Conduce ${conductor} · ` : 'Con AutoDJ · '}${ini} – ${fin}`);
  });
}

/* ---------- Oyentes básica: leer un mensaje al aire lo marca como leído en MySQL ---------- */
$$('.b-msj').forEach((m) => ($<HTMLButtonElement>('.b-leer', m)!.onclick = (e) => conCarga(e.currentTarget as HTMLButtonElement, 450, async () => {
  await api(`/api/pedidos/${m.dataset.pedido}`, { metodo: 'PATCH', datos: { estado: 'leido' }, pendiente: 'Mensaje leído' });
  const b = $<HTMLButtonElement>('.b-leer', m)!;
  b.disabled = true;
  b.textContent = 'Leído ✓';
  m.classList.add('opacity-55');
  const q = $$('.b-leer:not(:disabled)').length, p = $('#b-nuevos')!;
  p.textContent = q ? `${q} nuevo${q > 1 ? 's' : ''}` : 'Al día';
  p.className = `pill ${q ? 'c-aqua' : 'c-faint'}`;
  toast('Mensaje leído al aire', 'Se guardó en el historial de pedidos');
})));
