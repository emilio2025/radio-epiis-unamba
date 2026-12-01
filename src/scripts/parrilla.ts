// Módulo Parrilla: calendario semanal de programas, cruces de horario y conductores.
// Intermedio: ver la semana, buscar, crear y editar con un clic.
// Avanzado: además arrastrar y estirar bloques (o Alt + flechas con el teclado), con control de cruces.
import { $, $$, toast, abrir, cerrar, conCarga, botonDe, emitir, marcarError, escalaDe } from './comun';
import { api } from './api';

// La semana real (fechas) y el día de hoy los manda el servidor; los programas se piden a la API (MySQL)
const PAR = (window as any).PARRILLA as { dias: string[]; hoy: number; iso: string[]; esAdmin: boolean };
const DIAS = PAR.dias;
type Programa = { dia: number; programa: string; ini: string; fin: string; conductor: string; tipo: string; tono: string; lista?: string | null };

const cal = $('#cal')!;
const H0 = +cal.dataset.h0!, H1 = +cal.dataset.h1!, PX = +cal.dataset.px!;
const f = $<HTMLFormElement>('#f-programa')!;
const campo = (n: string) => f.elements.namedItem(n) as HTMLInputElement;
const min = (h: string) => Number(h.slice(0, 2)) * 60 + Number(h.slice(3));
const hora = (m: number) => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
const avanzado = () => document.documentElement.dataset.nivel === 'avanzado';
const TONO_TIPO: Record<string, string> = { 'En vivo': 'coral', Música: 'mint', Magazine: 'aqua', Noticias: 'amber', Deportes: 'violet', Especial: 'amber' };

type P = Programa & { id: number };
let progs: P[] = [];
let editando: P | null = null;
let diaMovil = PAR.hoy;

// Del formato de la API al del calendario: sin conductor pero con lista = AutoDJ
const desdeApi = (h: any): P => ({ id: h.id, dia: h.dia, programa: h.programa, ini: h.ini, fin: h.fin, tipo: h.tipo, tono: h.tono, lista: h.lista, conductor: h.conductor ?? (h.lista ? 'AutoDJ' : '') });
const aApi = (p: { dia: number; programa: string; ini: string; fin: string; conductor: string; tipo?: string }) =>
  ({ dia: p.dia, programa: p.programa, ini: p.ini, fin: p.fin, conductor: p.conductor === 'AutoDJ' ? '' : p.conductor, tipo: p.tipo });
async function cargar() {
  try {
    const r = await api<{ horarios: any[] }>('/api/parrilla');
    progs = r.horarios.map(desdeApi);
    pintar();
  } catch (e: any) {
    $$('.cal-col', cal).forEach((c) => (c.innerHTML = ''));
    $('#resumen-txt')!.textContent = `${e.message}. ${e.detalle ?? ''}`;
  }
}
const soloAdmin = () => { if (PAR.esAdmin) return false; toast('Cambiar la parrilla es solo para administradores', 'Pídele a un administrador que lo haga', 'amber'); return true; };

const sin = (p: P) => !p.conductor;
const ahoraMin = () => { const d = new Date(Date.now() - 5 * 3600e3); return d.getUTCHours() * 60 + d.getUTCMinutes(); };
const enVivo = (p: P) => p.dia === PAR.hoy && ahoraMin() >= min(p.ini) && ahoraMin() < min(p.fin);
const choque = (dia: number, ini: number, fin: number, salvo?: P) =>
  progs.find((o) => o !== salvo && o.dia === dia && ini < min(o.fin) && fin > min(o.ini)) ?? null;

/* ---------- Pintar el calendario ---------- */
function pintar() {
  const q = $<HTMLInputElement>('#buscar')!.value.trim().toLowerCase();
  let visibles = 0;
  $$('.cal-col', cal).forEach((col) => (col.innerHTML = ''));
  for (const p of progs) {
    const col = $(`.cal-col[data-col="${p.dia}"]`, cal)!;
    const top = ((min(p.ini) - H0 * 60) / 60) * PX, alto = ((min(p.fin) - min(p.ini)) / 60) * PX;
    const b = document.createElement('button');
    b.type = 'button';
    b.className = `bloque c-${p.tono}`;
    b.dataset.id = String(p.id);
    if (sin(p)) b.dataset.sin = '';
    if (enVivo(p)) b.dataset.vivo = '';
    b.style.top = `${top}px`;
    b.style.height = `${Math.max(alto - 2, 18)}px`;
    b.innerHTML = '<b></b><span class="t"></span><span class="cond"></span>';
    b.children[0].textContent = p.programa;
    b.children[1].textContent = `${p.ini} – ${p.fin} · ${p.tipo}`;
    b.children[2].textContent = sin(p) ? '⚠ Sin conductor' : p.conductor;
    b.setAttribute('aria-label', `${p.programa}, ${DIAS[p.dia]} de ${p.ini} a ${p.fin}, ${sin(p) ? 'sin conductor' : p.conductor}${enVivo(p) ? ', al aire ahora' : ''}`);
    if (alto < 60) b.children[2].remove();
    if (avanzado()) { const t = document.createElement('i'); t.className = 'tirador'; t.setAttribute('aria-hidden', 'true'); b.append(t); }
    const ok = !q || `${p.programa} ${p.conductor} ${p.tipo}`.toLowerCase().includes(q);
    b.classList.toggle('atenuado', !ok);
    if (ok) visibles++;
    col.append(b);
  }
  $('#vacio')!.hidden = visibles > 0;
  contar();
  lineaAhora();
}

/* Línea roja de la hora actual sobre la columna de hoy */
function lineaAhora() {
  const l = $('#cal-ahora')!, m = ahoraMin();
  const col = $(`.cal-col[data-col="${PAR.hoy}"]`, cal)!;
  l.hidden = m < H0 * 60 || m >= H1 * 60 || col.offsetParent === null;
  if (l.hidden) return;
  l.style.top = `${((m - H0 * 60) / 60) * PX}px`;
  l.style.left = `${col.offsetLeft}px`;
  l.style.width = `${col.offsetWidth}px`;
}
setInterval(lineaAhora, 30000);
addEventListener('resize', lineaAhora);

/* Programas sin conductor */
function contar() {
  const sinC = progs.filter(sin);
  $('#sin-cond')!.textContent = String(sinC.length);
  $('#sin-cond')!.className = `font-mono text-[15px] leading-5 font-bold ${sinC.length ? 'text-amber' : 'text-mint'}`;
  const rTxt = $('#resumen-txt')!, nuevoTxt = `${progs.length} programas · ${sinC.length ? `${sinC.length} sin conductor` : 'todos con conductor'}`;
  // Act. 23: el contador destella cuando cambia, para que se note que el programa se sumó o se quitó
  if (rTxt.dataset.valor && rTxt.dataset.valor !== nuevoTxt) { rTxt.classList.remove('contador-cambio'); void rTxt.offsetWidth; rTxt.classList.add('contador-cambio'); }
  rTxt.dataset.valor = nuevoTxt;
  rTxt.textContent = nuevoTxt;
  $('#alerta')!.hidden = sinC.length === 0;
  // Resumen del día de hoy (horas en vivo, con AutoDJ y sin programa)
  const deHoy = progs.filter((p) => p.dia === PAR.hoy), h = (ps: P[]) => ps.reduce((t, p) => t + min(p.fin) - min(p.ini), 0) / 60;
  const vivo = h(deHoy.filter((p) => p.conductor && p.conductor !== 'AutoDJ')), auto = h(deHoy.filter((p) => p.conductor === 'AutoDJ' || !p.conductor));
  const fmtH = (n: number) => `${Math.round(n * 10) / 10} h`.replace('.', ',');
  $('#rd-vivo')!.textContent = fmtH(vivo); $('#rd-autodj')!.textContent = fmtH(auto); $('#rd-libre')!.textContent = fmtH(Math.max(0, 24 - vivo - auto));
  if (sinC[0]) {
    $('#alerta b')!.textContent = `«${sinC[0].programa}» no tiene conductor`;
    $('#alerta p:not(.label)')!.textContent = `${DIAS[sinC[0].dia]}: si nadie lo toma, sonará el AutoDJ de ${sinC[0].ini} a ${sinC[0].fin}.`;
  }
}

/* ---------- Búsqueda, días (móvil) y repetición ---------- */
$<HTMLInputElement>('#buscar')!.addEventListener('input', pintar);
const mostrarDia = (d: number) => {
  diaMovil = d;
  $$('#dias button').forEach((x) => x.setAttribute('aria-pressed', String(+x.dataset.dia! === d)));
  $$('.cal-dia, .cal-col', cal).forEach((x) => x.classList.toggle('activo', +x.dataset.col! === d));
  lineaAhora();
};
$$('#dias button').forEach((b) => (b.onclick = () => mostrarDia(+b.dataset.dia!)));
$('#repetir')!.onclick = (e) => {
  const t = e.currentTarget as HTMLElement, on = t.getAttribute('aria-checked') !== 'true';
  t.setAttribute('aria-checked', String(on));
  toast(on ? 'La parrilla se repetirá cada semana' : 'Cada semana se programa por separado');
};

/* ---------- Formulario: nuevo o edición ---------- */
function cruce() {
  const dia = +campo('dia').value, ini = campo('ini').value, fin = campo('fin').value, caja = $('#cruce')!;
  caja.hidden = true;
  if (!ini || !fin || min(fin) <= min(ini)) return null;
  const c = choque(dia, min(ini), min(fin), editando ?? undefined);
  if (!c) return null;
  const dur = min(fin) - min(ini);
  let libre = min(c.fin);
  while (choque(dia, libre, libre + dur, editando ?? undefined) && libre + dur <= 24 * 60) libre += 30;
  $('#cruce-txt')!.textContent = `Se cruza con «${c.programa}» (${c.ini} – ${c.fin})`;
  const b = $('#cruce-mover')!;
  b.textContent = `Mover a ${hora(libre)} – ${hora(libre + dur)}`;
  b.onclick = () => { campo('ini').value = hora(libre); campo('fin').value = hora(libre + dur); cruce(); };
  caja.hidden = false;
  return c;
}
['ini', 'fin', 'dia'].forEach((n) => campo(n).addEventListener('input', cruce));

function abrirForm(p: P | null, dia = diaMovil, iniSug?: number) {
  editando = p;
  f.reset();
  $('#m-programa-t')!.textContent = p ? 'Editar programa' : 'Nuevo programa';
  $('#btn-guardar')!.textContent = p ? 'Guardar cambios' : 'Guardar programa';
  $('#btn-quitar')!.hidden = !p;
  if (p) {
    campo('dia').value = String(p.dia);
    campo('programa').value = p.programa;
    campo('ini').value = p.ini;
    campo('fin').value = p.fin;
    campo('conductor').value = p.conductor;
  } else {
    // Valores inteligentes: la hora tocada o la siguiente libre de ese día, una hora de duración
    const ult = Math.max(H0 * 60, ...progs.filter((x) => x.dia === dia).map((x) => min(x.fin)));
    const ini = iniSug ?? ult;
    campo('dia').value = String(dia);
    campo('ini').value = hora(ini);
    campo('fin').value = hora(Math.min(ini + 60, 23 * 60 + 59));
  }
  cruce();
  abrir('m-programa');
  setTimeout(() => campo(p && !p.conductor ? 'conductor' : 'programa').focus(), 80);
}
$('#btn-nuevo')!.onclick = () => { if (!soloAdmin()) abrirForm(null); };
$('#btn-asignar')!.onclick = () => { if (!soloAdmin()) abrirForm(progs.find(sin) ?? null); };

f.onsubmit = (e) => {
  e.preventDefault();
  const dia = +campo('dia').value, programa = campo('programa').value.trim(), ini = campo('ini').value, fin = campo('fin').value, conductor = campo('conductor').value.trim();
  if (!programa) return void marcarError(campo('programa'), 'Falta el nombre del programa: así aparecerá en la cabina y en la parrilla. Escríbelo para guardar.');
  if (!ini || !fin || min(fin) <= min(ini))
    return void marcarError(campo('fin'), `El programa terminaría antes de empezar (${ini || '—'} → ${fin || '—'}). Elige una hora de fin posterior al inicio.`);
  if (cruce()) { emitir('error', () => { $('#cruce')!.classList.remove('sacudir'); void $('#cruce')!.offsetWidth; $('#cruce')!.classList.add('sacudir'); }); return; }
  return conCarga(botonDe(e), 650, async () => {
  let id: number;
  const tipo = editando?.tipo ?? (conductor && conductor !== 'AutoDJ' ? 'En vivo' : 'Música');
  // El servidor vuelve a validar el cruce (por si otro usuario cambió la parrilla mientras tanto)
  const r = await api(editando ? `/api/parrilla/${editando.id}` : '/api/parrilla', { metodo: editando ? 'PATCH' : 'POST', datos: aApi({ dia, programa, ini, fin, conductor, tipo }), pendiente: `Guardar «${programa}»` });
  if (editando) { Object.assign(editando, { dia, programa, ini, fin, conductor }); id = editando.id; }
  else {
    id = r._pendiente ? -Date.now() : r.id;
    progs.push(r._pendiente ? { id, dia, programa, ini, fin, conductor, tipo, tono: TONO_TIPO[tipo] } : desdeApi(r));
  }
  cerrar('m-programa');
  pintar();
  // Act. 19 (conductual): el usuario ve dónde quedó su programa — se lleva a la vista y destella un momento
  const nuevo = [...cal.querySelectorAll<HTMLElement>(`.bloque[data-id="${id}"]`)].find((b) => b.offsetParent !== null);
  if (nuevo) { nuevo.scrollIntoView({ block: 'center', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }); nuevo.classList.add('bloque-nuevo'); setTimeout(() => nuevo.classList.remove('bloque-nuevo'), 1600); }
  toast(editando ? 'Cambios guardados' : 'Programa guardado', `«${programa}» · ${DIAS[dia]} ${ini} – ${fin}${conductor ? ` · ${conductor}` : ''}`);
  });
};
$('#btn-quitar')!.onclick = (ev) => conCarga(ev.currentTarget as HTMLButtonElement, 500, async () => {
  const p = editando!;
  await api(`/api/parrilla/${p.id}`, { metodo: 'DELETE', pendiente: `Quitar «${p.programa}»` });
  progs = progs.filter((x) => x !== p);
  cerrar('m-programa');
  pintar();
  // Deshacer = volver a crearlo con los mismos datos
  toast('Programa quitado', `«${p.programa}» · ${DIAS[p.dia]}`, 'amber', { texto: 'Deshacer', fn: async () => {
    try { const r = await api('/api/parrilla', { metodo: 'POST', datos: aApi(p) }); progs.push(r._pendiente ? p : desdeApi(r)); pintar(); }
    catch (e: any) { toast(e.message, e.detalle, 'coral'); }
  } });
});

/* ---------- Clics en el calendario: bloque = editar, hueco = nuevo a esa hora ---------- */
let arrastrado = false;
cal.addEventListener('click', (e) => {
  if (arrastrado) { arrastrado = false; return; }
  const b = (e.target as HTMLElement).closest<HTMLElement>('.bloque');
  if (b) return abrirForm(progs.find((p) => p.id === +b.dataset.id!)!);
  const col = (e.target as HTMLElement).closest<HTMLElement>('.cal-col');
  if (!col || soloAdmin()) return;
  const y = (e.clientY - col.getBoundingClientRect().top) / escalaDe(col);
  const m = H0 * 60 + Math.floor((y / PX) * 2) * 30;
  abrirForm(null, +col.dataset.col!, m);
});

/* ---------- Avanzado: arrastrar para mover, tirador para cambiar la duración (pasos de 30 min) ---------- */
cal.addEventListener('pointerdown', (e) => {
  if (!avanzado() || e.button !== 0 || !PAR.esAdmin) return;
  const b = (e.target as HTMLElement).closest<HTMLElement>('.bloque');
  if (!b) return;
  const p = progs.find((x) => x.id === +b.dataset.id!)!;
  const estirar = (e.target as HTMLElement).classList.contains('tirador');
  const k = escalaDe(cal), x0 = e.clientX, y0 = e.clientY, ini0 = min(p.ini), fin0 = min(p.fin);
  const cols = $$('.cal-col', cal).filter((c) => c.offsetParent !== null);
  let dia = p.dia, ini = ini0, fin = fin0, movio = false;
  b.setPointerCapture(e.pointerId);
  const mover = (ev: PointerEvent) => {
    const dy = Math.round(((ev.clientY - y0) / k / PX) * 2) * 30;
    if (!movio && Math.abs(ev.clientY - y0) + Math.abs(ev.clientX - x0) < 6) return;
    movio = true;
    b.classList.add('arrastrando');
    if (estirar) { fin = Math.min(H1 * 60, Math.max(ini0 + 30, fin0 + dy)); ini = ini0; }
    else {
      const dur = fin0 - ini0;
      ini = Math.min(H1 * 60 - dur, Math.max(H0 * 60, ini0 + dy)); fin = ini + dur;
      const sobre = cols.find((c) => { const r = c.getBoundingClientRect(); return ev.clientX >= r.left && ev.clientX < r.right; });
      if (sobre) dia = +sobre.dataset.col!;
    }
    const col = $(`.cal-col[data-col="${dia}"]`, cal)!;
    if (b.parentElement !== col) col.append(b);
    b.style.top = `${((ini - H0 * 60) / 60) * PX}px`;
    b.style.height = `${((fin - ini) / 60) * PX - 2}px`;
    b.children[1].textContent = `${hora(ini)} – ${hora(fin)} · ${p.tipo}`;
    b.classList.toggle('choca', !!choque(dia, ini, fin, p));
  };
  const soltar = () => {
    b.removeEventListener('pointermove', mover);
    if (!movio) return;
    arrastrado = true;
    setTimeout(() => (arrastrado = false), 0);
    const c = choque(dia, ini, fin, p);
    if (c) { toast('Lo dejé donde estaba', `Habría pisado «${c.programa}» (${c.ini} – ${c.fin}). Suéltalo en un horario libre o acorta ese programa primero.`, 'coral'); pintar(); return; }
    const antes = { dia: p.dia, ini: p.ini, fin: p.fin };
    Object.assign(p, { dia, ini: hora(ini), fin: hora(fin) });
    pintar();
    guardarMovimiento(p, antes, estirar ? 'Duración cambiada' : 'Programa movido');
  };
  b.addEventListener('pointermove', mover);
  b.addEventListener('pointerup', soltar, { once: true });
  b.addEventListener('pointercancel', () => pintar(), { once: true });
});

/* Teclado (alternativa al arrastre, WCAG 2.5.7): Alt + ↑/↓ mueve 30 min, Alt + ←/→ cambia de día, Alt + Mayús + ↑/↓ cambia la duración */
cal.addEventListener('keydown', (e) => {
  const b = (e.target as HTMLElement).closest<HTMLElement>('.bloque');
  if (!b || !e.altKey || !avanzado() || !/^Arrow/.test(e.key)) return;
  e.preventDefault();
  const p = progs.find((x) => x.id === +b.dataset.id!)!;
  let dia = p.dia, ini = min(p.ini), fin = min(p.fin);
  const d = e.key === 'ArrowUp' ? -30 : e.key === 'ArrowDown' ? 30 : 0;
  if (e.shiftKey) fin = Math.max(ini + 30, Math.min(H1 * 60, fin + d));
  else if (d) { ini += d; fin += d; }
  else dia = Math.max(0, Math.min(6, dia + (e.key === 'ArrowLeft' ? -1 : 1)));
  if (ini < H0 * 60 || fin > H1 * 60) return;
  const c = choque(dia, ini, fin, p);
  if (c) { toast('Lo dejé donde estaba', `Habría pisado «${c.programa}». Prueba con otra hora libre o acorta ese programa primero.`, 'coral'); return; }
  const antes = { dia: p.dia, ini: p.ini, fin: p.fin };
  Object.assign(p, { dia, ini: hora(ini), fin: hora(fin) });
  pintar();
  ($(`.bloque[data-id="${p.id}"]`, cal) as HTMLElement).focus();
  guardarMovimiento(p, antes, 'Programa movido');
});

/** Guarda un movimiento en MySQL; si el servidor lo rechaza (cruce con otro usuario), vuelve a su lugar. */
async function guardarMovimiento(p: P, antes: { dia: number; ini: string; fin: string }, titulo: string) {
  try {
    await api(`/api/parrilla/${p.id}`, { metodo: 'PATCH', datos: { dia: p.dia, ini: p.ini, fin: p.fin }, pendiente: `Mover «${p.programa}»` });
    toast(titulo, `«${p.programa}» · ${DIAS[p.dia]} ${p.ini} – ${p.fin}`, 'mint', { texto: 'Deshacer', fn: async () => {
      Object.assign(p, antes); pintar();
      try { await api(`/api/parrilla/${p.id}`, { metodo: 'PATCH', datos: antes }); } catch (e: any) { toast(e.message, e.detalle, 'coral'); }
    } });
  } catch (e: any) { Object.assign(p, antes); pintar(); toast(e.message, e.detalle, 'coral'); }
}
document.addEventListener('nivel', pintar);

mostrarDia(PAR.hoy);
cargar();
document.addEventListener('sincronizado', cargar);

/* ---------- Nivel avanzado: mezcla de géneros del AutoDJ y exportación de la parrilla ---------- */
const mezcla = $$<HTMLInputElement>('[data-mezcla]');
const pintarMezcla = () => {
  const total = mezcla.reduce((t, i) => t + (+i.value || 0), 0);
  mezcla.forEach((i) => ($('#mz-' + i.dataset.mezcla)!.style.width = `${total ? ((+i.value || 0) / total) * 100 : 0}%`));
  $('#mezcla-total')!.textContent = `${total} %`;
  $('#mezcla-total')!.className = `font-mono ${total === 100 ? 'text-hi' : 'text-amber'}`;
  $('#mezcla-aviso')!.hidden = total === 100;
  mezcla.forEach((i) => i.setAttribute('aria-invalid', String(total !== 100)));
};
mezcla.forEach((i) => i.addEventListener('input', pintarMezcla));

/* Exportar la semana: CSV (Excel) e iCal (Google Calendar, Outlook) con las fechas reales de esta semana */
const bajar = (nombre: string, tipo: string, texto: string) => {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([texto], { type: tipo }));
  a.download = nombre;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
};
const fechaDia = (d: number) => PAR.iso[d];
$$<HTMLButtonElement>('[data-exportar]').forEach((b) => b.addEventListener('click', () => conCarga(b, 700, () => {
  const lista = [...progs].sort((a, b) => a.dia - b.dia || min(a.ini) - min(b.ini));
  if (b.dataset.exportar === 'CSV') {
    const q = (v: string) => `"${v.replace(/"/g, '""')}"`;
    bajar('parrilla-radio-sol-andino.csv', 'text/csv;charset=utf-8', '﻿' + ['dia,inicio,fin,programa,conductor,tipo',
      ...lista.map((p) => [DIAS[p.dia], p.ini, p.fin, p.programa, p.conductor || 'sin conductor', p.tipo].map(q).join(','))].join('\r\n'));
  } else {
    const t = (d: number, h: string) => `${fechaDia(d)}T${h.replace(':', '')}00`;
    bajar('parrilla-radio-sol-andino.ics', 'text/calendar;charset=utf-8', ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Radio Sol Andino//Parrilla//ES',
      ...lista.flatMap((p) => ['BEGIN:VEVENT', `UID:parrilla-${p.id}-${fechaDia(p.dia)}@solandino`, `DTSTAMP:${t(0, '00:00')}`,
        `DTSTART;TZID=America/Lima:${t(p.dia, p.ini)}`, `DTEND;TZID=America/Lima:${t(p.dia, p.fin)}`, `SUMMARY:${p.programa}`,
        `DESCRIPTION:Conductor: ${p.conductor || 'sin conductor'}`, 'END:VEVENT']),
      'END:VCALENDAR'].join('\r\n'));
  }
  toast(`Parrilla exportada (${b.dataset.exportar})`, `${lista.length} programas`, 'mint');
})));
