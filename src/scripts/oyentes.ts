// Módulo Oyentes: audiencia en vivo, gráfico por hora y reporte para anunciantes.
import { $, $$, toast, abrir, cerrar, conCarga, botonDe, marcarError } from './comun';
import { api } from './api';
import { alCambiar } from './emisora';

type Datos = { desde: string; hasta: string; ahora: number; pico: { pico: number; hora: string; fecha: string } | null; promedio: number; escucha_media: number; horas: number[];
  ciudades: { nombre: string; pct: number }[]; dispositivos: { nombre: string; pct: number }[]; canales: { nombre: string; pct: number }[]; _cache?: boolean };
let datos: number[] = [], nombre = '7 días', ultimo: Datos | null = null, ctl: AbortController | null = null;
const barras = $('#barras')!;
const TONO_CANAL: Record<string, string> = { 'Web y app': 'mint', 'Radio FM (estimado)': 'aqua', 'Facebook Live': 'violet', Otros: 'amber' };
const fecha = (d: string) => d.split('-').reverse().join('/');

function reparto(id: string, filas: { nombre: string; pct: number }[], tono?: (n: string) => string) {
  $(`#${id}`)!.innerHTML = filas.map((f) => `<div class="c-${tono ? tono(f.nombre) : 'mint'} flex flex-col gap-1.5"><p class="flex items-center justify-between text-[13px] leading-[18px] font-semibold text-hi"><span>${f.nombre}</span><b class="font-mono text-[13px] leading-[17px] font-bold text-(--c)">${f.pct} %</b></p><div class="bar h-1.5"><i class="!bg-none !bg-(--c)" style="width:${f.pct}%"></i></div></div>`).join('')
    || '<p class="text-xs text-muted">Sin escuchas en este rango.</p>';
}

/** Pide las estadísticas del rango (skeleton mientras responde la API) y pinta todo. */
async function cargar(rango: string, desde = '', hasta = '') {
  ctl?.abort(); ctl = new AbortController();
  $$('[data-tarjeta]').forEach((t) => t.setAttribute('aria-busy', 'true'));
  barras.setAttribute('aria-busy', 'true');
  barras.innerHTML = Array.from({ length: 24 }, (_, h) => `<span class="esqueleto-t !min-w-0 w-7 rounded-b-none" style="height:${30 + ((h * 37) % 55)}%"></span>`).join('');
  try {
    const d = await api<Datos>(`/api/oyentes?rango=${rango}&desde=${desde}&hasta=${hasta}`, { senal: ctl.signal });
    ultimo = d; datos = d.horas;
    $('#k-ahora')!.textContent = String(d.ahora);
    $('#n-ahora')!.textContent = d.ahora ? 'escuchando en /escuchar' : 'nadie en la web en este momento';
    $('#k-pico')!.textContent = String(d.pico?.pico ?? 0);
    $('#n-pico')!.textContent = d.pico ? `${d.desde === d.hasta ? '' : `el ${d.pico.fecha} `}a las ${d.pico.hora}` : '—';
    $('#k-promedio')!.textContent = String(d.promedio);
    $('#n-promedio')!.textContent = d.desde === d.hasta ? `hoy ${fecha(d.desde)}` : `${fecha(d.desde)} – ${fecha(d.hasta)}`;
    $('#k-media')!.textContent = `${d.escucha_media} min`;
    $('#n-media')!.textContent = 'por cada sesión de escucha';
    reparto('canales', d.canales, (n) => TONO_CANAL[n] ?? 'mint');
    reparto('ciudades', d.ciudades.slice(0, 6), () => 'aqua');
    reparto('dispositivos', d.dispositivos, () => 'violet');
    $('#rango-txt')!.textContent = (rango === 'hoy' ? 'Oyentes de hoy, hasta esta hora' : `Promedio por hora · ${fecha(d.desde)} – ${fecha(d.hasta)}`) + (d._cache ? ' · copia guardada (sin red)' : '');
    grafico();
  } catch (e: any) {
    if (e?.name === 'AbortError') return;
    barras.innerHTML = `<p class="m-auto text-[13px] text-muted">${e.message}. ${e.detalle ?? ''}</p>`;
  } finally {
    $$('[data-tarjeta]').forEach((t) => t.removeAttribute('aria-busy'));
    barras.removeAttribute('aria-busy');
  }
}


function grafico() {
  const max = Math.max(1, ...datos), pico = datos.indexOf(max);
  barras.innerHTML = '';
  datos.forEach((v, h) => {
    const col = document.createElement('div');
    col.className = 'relative flex h-full w-7 items-end';
    const esPico = h === pico;
    const b = document.createElement('i');
    b.className = 'block w-full rounded-t-[5px] transition-[height] duration-500';
    b.style.background = esPico ? 'var(--color-amber)' : 'var(--color-mint)';
    b.style.height = '0';
    b.title = `${String(h).padStart(2, '0')}:00 · ${v} oyentes`;
    col.append(b);
    if (esPico) {
      const e = document.createElement('span');
      e.className = 'absolute left-1/2 -translate-x-1/2 font-mono text-[12px] leading-[15px] font-bold whitespace-nowrap text-amber';
      e.textContent = `Hora con más oyentes: ${v} · ${String(h).padStart(2, "0")}:00`;
      e.style.bottom = 'calc(92% + 4px)';
      col.append(e);
    }
    barras.append(col);
    requestAnimationFrame(() => (b.style.height = `${v ? Math.max(3, (v / max) * 92) : 0}%`));
  });
}

$$('#rangos [data-rango]').forEach((b) => (b.onclick = () => {
  nombre = b.textContent!.trim();
  $$('#rangos button').forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
  cargar(b.dataset.rango!);
}));

/* Rango personalizado */
$('#btn-rango')!.onclick = () => abrir('m-rango');
$<HTMLFormElement>('#f-rango')!.onsubmit = (e) => {
  e.preventDefault();
  const f = new FormData(e.currentTarget as HTMLFormElement), d = String(f.get('desde')), h = String(f.get('hasta'));
  if (h < d) return void marcarError((e.currentTarget as HTMLFormElement).querySelector<HTMLInputElement>('[name="hasta"]')!, 'La fecha «Hasta» es anterior a «Desde», así que no hay días que mostrar. Elige una fecha igual o posterior.');
  return conCarga(botonDe(e), 700, async () => {
    nombre = `${d} a ${h}`;
    $$('#rangos button').forEach((x) => x.setAttribute('aria-pressed', String(x.id === 'btn-rango')));
    cerrar('m-rango');
    await cargar('rango', d, h);
  });
};

/* Oyentes en vivo: el mismo conteo que da /api/ahora (latidos del reproductor público) */
alCambiar((a) => { const k = $('#k-ahora'); if (k && ultimo) k.textContent = String(a.oyentes); });

/* Reporte para anunciantes (CSV que abre Excel) */
const bEx = $<HTMLButtonElement>('#btn-exportar')!;
bEx.onclick = () => conCarga(bEx, 800, () => {
  const filas = [
    ['Radio Sol Andino 98.7 FM · Reporte de audiencia', nombre], [],
    ['Hora', 'Oyentes'], ...datos.map((v, h) => [`${String(h).padStart(2, '0')}:00`, v]), [],
    ['Pico', ultimo?.pico?.pico ?? 0, ultimo?.pico?.hora ?? ''], ['Promedio por hora', ultimo?.promedio ?? 0], ['Escucha media (min)', ultimo?.escucha_media ?? 0], [],
    ['Canal', '%'], ...(ultimo?.canales ?? []).map((c) => [c.nombre, c.pct]), [],
    ['Ciudad', '%'], ...(ultimo?.ciudades ?? []).map((c) => [c.nombre, c.pct]), [],
    ['Dispositivo', '%'], ...(ultimo?.dispositivos ?? []).map((c) => [c.nombre, c.pct]),
  ];
  const csv = '﻿' + filas.map((r) => r.join(';')).join('\r\n');
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
  a.download = 'reporte-oyentes-sol-andino.csv';
  a.click();
  URL.revokeObjectURL(a.href);
  toast('Reporte descargado', 'reporte-oyentes-sol-andino.csv · se abre con Excel');
});

cargar('7d');
