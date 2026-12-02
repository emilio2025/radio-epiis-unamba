// Módulo Cabina: operación al aire.
import { $, $$, fmt, toast, conSonido, abrir, cerrar, conCarga, siguientePista, alternarMic, estadoMic } from './comun';
import { sonar } from './sonidos';
import { api } from './api';
import { alCambiar } from './emisora';

// Datos que el servidor dejó en la página (programa al aire, siguiente programa, próxima tanda)
type Cab = { alAire: number; paraSiguiente: number; proxTanda: number; enVivo: boolean; siguiente: string | null; siguienteConductor: string | null; siguienteIni: string | null; siguienteFin: string | null; programa: string; usuario: string };
const CAB = (window as any).CABINA as Cab;

/* Tiempo al aire y cuentas regresivas (calculadas con la parrilla real) */
let aire = CAB.alAire, tanda = Math.max(0, Math.round((CAB.proxTanda - Date.now()) / 1000)), viene = CAB.paraSiguiente, alAire = true;
const hms = (s: number) => [Math.floor(s / 3600), Math.floor(s / 60) % 60, s % 60].map((n) => String(n).padStart(2, '0')).join(':');
setInterval(() => {
  if (alAire) { aire++; $$('.aire-tiempo').forEach((e) => (e.textContent = hms(aire))); }
  tanda = tanda > 0 ? tanda - 1 : 15 * 60;
  $$('.tanda-t').forEach((e) => (e.textContent = `${String(Math.floor(tanda / 60)).padStart(2, '0')}:${String(tanda % 60).padStart(2, '0')}`));
  if (viene > 0 && CAB.siguiente) { --viene; $('#viene-t')!.textContent = viene >= 3600 ? `${Math.floor(viene / 3600)} h ${String(Math.floor(viene / 60) % 60).padStart(2, '0')}` : `${String(Math.floor(viene / 60)).padStart(2, '0')}:${String(viene % 60).padStart(2, '0')}`; }
  // Act. 19 (visceral): un solo foco primario. «Dar paso» se vuelve botón lleno recién 5 min antes del cambio
  const bPaso = $('#btn-paso');
  if (bPaso && CAB.siguiente) { const urge = viene <= 300; bPaso.classList.toggle('btn-primary', urge); bPaso.classList.toggle('btn-tone', !urge); bPaso.classList.toggle("c-amber", !urge); }
}, 1000);

/* Canción */
// Act. 25 · Desfase D1: mientras suena una pauta, «Siguiente» la cortaría en el transmisor. Ahora queda en cola y entra al terminar.
let pautaRestante = 0, siguienteEnCola = false;
const cambiarPista = async () => { const p = await siguientePista(); toast(`Sonando: ${p.titulo}`, p.artista); };
$$<HTMLButtonElement>('.b-siguiente').forEach((b) => (b.onclick = () => {
  if (pautaRestante > 0) {
    siguienteEnCola = true;
    $$('.b-siguiente').forEach((x) => x.setAttribute('data-en-cola', ''));
    toast('Siguiente canción en cola', `Entra cuando termine la pauta (${fmt(pautaRestante)}). Así la pauta no se corta.`, 'amber');
    return;
  }
  conCarga(b, 600, cambiarPista);
}));
$$<HTMLButtonElement>('.b-autodj').forEach((b) => (b.onclick = () => conCarga(b, 500, () => toast('AutoDJ al mando', 'Elige las canciones de la lista del programa al aire'))));

/* Cola del AutoDJ (nivel avanzado): lo que viene según el servidor, con la hora en que entra cada canción */
alCambiar((a) => {
  const ul = $('#cola');
  if (!ul) return;
  let t = a.actual.inicio + a.actual.duracion * 1000;
  const html = a.siguientes.map((c) => {
    const h = new Date(t - 5 * 3600e3).toISOString().slice(11, 19); t += c.duracion * 1000;
    const tipo = c.origen === 'pedido' ? ['Pedido', 'aqua'] : c.origen === 'operador' ? ['Insertada', 'amber'] : ['AutoDJ', 'mint'];
    return `<li class="flex items-center gap-3 py-2"><span class="font-mono text-xs text-mint tabular-nums">${h}</span><span class="min-w-0 flex-1 truncate text-[13px] font-semibold text-hi" data-no-traducir>${c.titulo.replace(/</g, '&lt;')} · ${c.artista.replace(/</g, '&lt;')}</span><span class="pill c-${tipo[1]}">${tipo[0]}</span></li>`;
  }).join('');
  if (ul.dataset.firma !== html) { ul.dataset.firma = html; ul.innerHTML = html; }
});

/* Micrófono: el botón grande refleja el estado compartido */
document.addEventListener('mic', () => {
  const e = estadoMic();
  $$('[data-mic="grande"]').forEach((b) => {
    b.setAttribute('aria-pressed', String(e === 'abierto'));
    b.innerHTML = e === 'abierto' ? '■&nbsp; Cerrar micrófono' : e === 'abriendo' ? '<span class="spinner"></span>Abriendo…' : '🎙&nbsp; Hablar al aire';
    b.classList.toggle('ring-2', e === 'abierto');
    b.classList.toggle('ring-white/70', e === 'abierto');
  });
  $$('.mic-pill').forEach((p) => {
    const basico = !!p.closest('[data-niveles="basico"]');
    p.textContent = e === 'abierto' ? (basico ? 'Micrófono abierto · estás al aire' : 'MIC ABIERTO') : e === 'abriendo' ? 'Abriendo…' : basico ? 'Nivel correcto · te escuchan bien' : 'Cerrado';
    p.className = `mic-pill pill ${basico ? 'self-start' : ''} ${e !== 'cerrado' ? 'c-coral' : basico ? 'c-mint' : 'c-faint'}`;
  });
});

/* Cartuchos de pauta: un toque lanza la pieza; mientras suena queda bloqueado */
function lanzar(c: HTMLButtonElement) {
  if (c.disabled) return;
  const dur = Number(c.dataset.dur), txt = $('.dur', c)!, barra = $('.avance', c)!;
  let t = 0;
  c.disabled = true;
  c.classList.add('!border-(--c)/70', '!bg-(--c)/10');
  conSonido('ok');
  toast(`Al aire: ${c.dataset.nombre}`, `Dura ${fmt(dur)} · vuelve la música al terminar`, 'amber');
  // Queda en el registro de emisión con su tarifa (si no hay red, se envía al volver)
  if (c.dataset.pauta) api(`/api/pautas/${c.dataset.pauta}`, { metodo: 'POST', pendiente: `Pauta «${c.dataset.nombre}»` })
    .then(() => document.dispatchEvent(new CustomEvent('registro-cambio')))
    .catch((e) => toast(e.message, e.detalle, 'coral'));
  const paso = () => {
    pautaRestante = dur - t;
    txt.textContent = `■ ${fmt(dur - t)}`;
    barra.style.width = `${(t / dur) * 100}%`;
    if (t++ >= dur) {
      clearInterval(id);
      c.disabled = false;
      c.classList.remove('!border-(--c)/70', '!bg-(--c)/10');
      txt.textContent = `▶ ${fmt(dur)}`;
      barra.style.width = '0';
      pautaRestante = 0;
      if (siguienteEnCola) { siguienteEnCola = false; $$('.b-siguiente').forEach((x) => x.removeAttribute('data-en-cola')); cambiarPista(); }
    }
  };
  const id = setInterval(paso, 1000);
  paso();
}
$$<HTMLButtonElement>('.cart').forEach((c) => (c.onclick = () => lanzar(c)));
$$('.b-id').forEach((b) => (b.onclick = () => {
  const zona = b.closest('[data-niveles]')!.getAttribute('data-niveles')!;
  lanzar($<HTMLButtonElement>(zona === 'basico' ? '[data-id-emisora]' : '.cart[data-nombre^="ID"]') ?? $<HTMLButtonElement>('#cart-2')!);
  $$('.aviso-id').forEach((a) => (a.innerHTML = '<b class="text-[13px] leading-5 font-bold text-mint">Identificación lanzada ✓</b><p class="text-xs leading-[18px] text-muted">La próxima toca en 30 minutos.</p>'));
}));

/* Mensajes de oyentes */
const activarMsj = (m: HTMLElement) => ($('.leer', m)!.onclick = (ev) => conCarga(ev.currentTarget as HTMLButtonElement, 450, async () => {
  // Se marca en MySQL; si el oyente pidió una canción, entra primera en la cola del AutoDJ
  const pide = !!m.dataset.cancion;
  const r = await api(`/api/pedidos/${m.dataset.pedido}`, { metodo: 'PATCH', datos: { estado: 'leido', sonar: pide }, pendiente: 'Mensaje leído' });
  const b = $<HTMLButtonElement>('.leer', m)!;
  b.textContent = 'Leído ✓';
  b.disabled = true;
  b.className = 'text-faint';
  m.classList.add('opacity-60');
  contarNuevos(-1);
  toast('Mensaje marcado como leído al aire', pide && !r._pendiente ? 'La canción que pidió entra primera en la cola del AutoDJ' : '');
}));
// Total de mensajes sin leer en MySQL (la lista muestra solo los últimos): baja al leer, sube al llegar uno
let nuevos = Number(($('#msj-nuevos')?.textContent ?? '').match(/\d+/)?.[0] ?? 0);
const contarNuevos = (delta = 0) => {
  nuevos = Math.max(0, nuevos + delta);
  const n = nuevos, pill = $('#msj-nuevos');
  if (!pill) return;
  pill.textContent = n ? `${n} nuevo${n > 1 ? 's' : ''}` : 'Al día';
  pill.className = `pill ${n ? 'c-aqua' : 'c-faint'}`;
};
$$('.msj').forEach(activarMsj);

// Saludo que llega en vivo desde /escuchar: entra arriba de la lista sin recargar la página
const CANAL: Record<string, string> = { whatsapp: 'WhatsApp', facebook: 'Facebook', web: 'Web', llamada: 'Llamada' };
const escHtml = (t: string) => t.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);
document.addEventListener('saludo', (e) => {
  const m = (e as CustomEvent<{ id: number; oyente: string; ciudad: string | null; canal: string; mensaje: string; cancion_id: number | null }>).detail;
  const caja = $('#msj-nuevos')?.closest('section');
  if (!caja || caja.querySelector(`[data-pedido="${m.id}"]`)) return;
  caja.querySelector(':scope > p')?.remove();                    // «No hay mensajes nuevos…»
  const a = document.createElement('article');
  a.className = 'msj inner flex flex-col gap-1.5 px-3.5 py-3 np-cambio';
  a.dataset.pedido = String(m.id); a.dataset.cancion = m.cancion_id ? String(m.cancion_id) : '';
  a.innerHTML = `<div class="flex items-center justify-between gap-3 text-[12.5px] leading-4 font-bold">
      <span class="min-w-0 truncate text-aqua" data-no-traducir>${escHtml(m.oyente)} · ${CANAL[m.canal] ?? 'Web'}${m.ciudad ? ` (${escHtml(m.ciudad)})` : ''}</span>
      <button type="button" class="leer flex-none text-mint hover:underline" data-cargando="Un momento…">Leer al aire →</button></div>
    <p class="text-[12.5px] leading-[17px] text-hi" data-no-traducir>${escHtml(m.mensaje)}</p>`;
  caja.firstElementChild!.after(a);
  activarMsj(a);
  const sobran = caja.querySelectorAll('.msj'); if (sobran.length > 4) sobran[sobran.length - 1].remove();
  contarNuevos(+1);
});



/* Dar paso al noticiero */
$('#btn-paso')!.onclick = () => abrir('m-paso');
$('#btn-paso-ok')!.onclick = (ev) => conCarga((ev.currentTarget as HTMLButtonElement), 700, async () => {
  await api('/api/paso', { metodo: 'POST', datos: { tipo: 'paso' }, pendiente: `Paso a «${CAB.siguiente}»` });
  cerrar('m-paso');
  $('#viene-nombre')!.textContent = 'Según la parrilla';
  viene = 0; $('#viene-t')!.textContent = '—';
  ($('#btn-paso') as HTMLButtonElement).disabled = true;
  $('#btn-paso')!.innerHTML = '✓&nbsp; Paso dado';
  // Act. 25 · Desfase D2: el transmisor ya cambió de fuente, pero la cabina seguía diciendo «Estás al aire» y contando el tiempo de Ana
  alAire = false;
  if (estadoMic() === 'abierto') alternarMic();
  $$('.aire-label').forEach((e) => (e.textContent = 'Cediste el aire'));
  $$('.aire-titulo').forEach((e) => (e.textContent = (CAB.siguiente ?? 'AUTODJ').toUpperCase().slice(0, 14)));
  $$('.aire-nota').forEach((e) => (e.textContent = CAB.siguienteConductor ? `conduce ${CAB.siguienteConductor}` : 'con el AutoDJ'));
  $$('.btn-fin').forEach((b) => b.classList.add('aire-fin'));
  toast(`${CAB.siguiente} al aire`, `${CAB.siguienteConductor ? `Conduce ${CAB.siguienteConductor} · ` : ''}${CAB.siguienteIni ?? ''} – ${CAB.siguienteFin ?? ''} · tu micrófono quedó cerrado`);
  $('#rs-intro')!.textContent = `Le diste paso a ${CAB.siguiente} y tu turno quedó cerrado. Esto es lo que salió al aire en tu turno:`;
  resumenTurno();
});

/* Terminar el programa */
$$('.btn-fin').forEach((b) => (b.onclick = () => (alAire ? abrir('m-terminar') : null)));
$('#btn-terminar-ok')!.onclick = (ev) => conCarga((ev.currentTarget as HTMLButtonElement), 700, async () => {
  await api('/api/paso', { metodo: 'POST', datos: { tipo: 'paso' }, pendiente: `Fin de «${CAB.programa}»` });
  cerrar('m-terminar');
  alAire = false;
  if (estadoMic() === 'abierto') alternarMic();
  $$('.aire-label').forEach((e) => (e.textContent = 'Programa terminado'));
  $$('.aire-titulo').forEach((e) => (e.textContent = 'AUTODJ'));
  $$('.aire-nota').forEach((e) => (e.textContent = 'la música sigue sola'));
  $$('.btn-fin').forEach((b) => b.classList.add('aire-fin'));
  toast('Programa terminado', 'El AutoDJ sigue con la música');
  resumenTurno();
});

/* Act. 19 (reflexivo): al cerrar el turno, la radio le devuelve al locutor lo que logró y el respaldo de que quedó registrado */
function resumenTurno() {
  const tipos = [...document.querySelectorAll<HTMLElement>('#registro li[data-tipo]')].map((li) => li.dataset.tipo);
  const cuenta = (t: string) => tipos.filter((x) => x === t).length;
  const leidos = document.querySelectorAll('.leer:disabled, .b-leer:disabled').length;
  const datos: [string, string][] = [
    ['#rs-tiempo', hms(aire)],
    ['#rs-canciones', String(cuenta('Canción'))],
    ['#rs-pautas', String(cuenta('Pauta'))],
    ['#rs-mensajes', String(leidos)],
  ];
  datos.forEach(([sel, v]) => ($(sel)!.textContent = v));
  setTimeout(() => abrir('m-resumen'), 900);
}
$('#rs-exportar')?.addEventListener('click', () => ($('#reg-exportar') as HTMLButtonElement | null)?.click());

/* Silenciar la emisora: hay que mantener el botón 2 segundos */
$('#btn-silenciar')!.onclick = () => abrir('m-silenciar');
const mant = $('#btn-mantener')!, mBarra = $('#mantener-barra')!;
let inicio = 0, raf = 0, silencio = 0, idSil = 0;
const soltar = () => { cancelAnimationFrame(raf); inicio = 0; mBarra.style.width = '0'; };
const cuadro = () => {
  const p = Math.min(1, (performance.now() - inicio) / 2000);
  mBarra.style.width = `${p * 100}%`;
  if (p < 1) return (raf = requestAnimationFrame(cuadro));
  soltar();
  cerrar('m-silenciar');
  enSilencio();
};
function enSilencio() {
  clearInterval(idSil);
  sonar('alerta');
  silencio = 0;
  $('#alerta-silencio')!.hidden = false;
  $('#silencio-t')!.textContent = '0 s';
  idSil = window.setInterval(() => ($('#silencio-t')!.textContent = `${++silencio} s`), 1000);
  window.scrollTo({ top: 0, behavior: 'smooth' });
}
$$('.demo-silencio').forEach((b) => (b.onclick = enSilencio));
const apretar = () => { if (!inicio) { inicio = performance.now(); raf = requestAnimationFrame(cuadro); } };
mant.addEventListener('pointerdown', apretar);
['pointerup', 'pointerleave', 'pointercancel'].forEach((e) => mant.addEventListener(e, soltar));
mant.addEventListener('keydown', (e) => { if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); apretar(); } });
mant.addEventListener('keyup', soltar);
// Act. 25 · Desfase D3: «Transmisión restablecida» aparecía antes de que el transmisor volviera a conectarse.
// Ahora el botón espera la reconexión (en la versión con API: hasta que Icecast confirme la fuente) y el contador sigue mientras tanto.
$('#btn-reanudar')!.onclick = (ev) => conCarga(ev.currentTarget as HTMLButtonElement, 1400, async () => {
  await api('/api/paso', { metodo: 'POST', datos: { tipo: 'silencio', duracion_s: silencio }, pendiente: 'Registro del silencio al aire' });
  clearInterval(idSil);
  $('#alerta-silencio')!.hidden = true;
  toast('Transmisión restablecida', `El transmisor volvió a enviar señal · el silencio duró ${silencio} s`);
});

// Act. 26 · Prueba Think-Aloud, tarea 3: el facilitador abre /?simular=silencio y la emisora «se cae» a los 4 s
if (new URLSearchParams(location.search).get('simular') === 'silencio') setTimeout(enSilencio, 4000);
