// Módulo Sonido: ecualizador paramétrico de 5 bandas, espectro en vivo, perfiles y faders.
import { $, $$, toast, conCarga, escalaDe } from './comun';
import { api } from './api';
import { BANDAS } from '../data/radio';

type Banda = { f: number; g: number; q: number; on: boolean };
const inicial = (): Banda[] => BANDAS.map((b) => ({ f: b.f, g: b.g, q: b.q, on: true }));
const memoria: Record<string, Banda[]> = { A: inicial(), B: BANDAS.map((b) => ({ f: b.f, g: 0, q: b.q, on: true })) };
let ab = 'A', eq = memoria.A, activo = true, sel = 3, solo = -1;
// Lo que escuchan los oyentes: solo cambia al pulsar «Aplicar al aire» (los medidores de salida muestran esto, no la vista previa)
const estado = () => JSON.stringify({ eq, activo });
let alAire = estado();

/* ---------- Geometría de la curva (igual que el Figma: 20 Hz – 20 kHz, ±12 dB) ---------- */
const caja = $('#curva')!;
const X0 = 36, XR = 14, Y0 = 12, YH = 162;
const ancho = () => caja.clientWidth - X0 - XR;
const xDe = (f: number) => X0 + (Math.log10(f / 20) / 3) * ancho();
const fDe = (x: number) => 20 * 10 ** (((x - X0) / ancho()) * 3);
const yDe = (g: number) => Y0 + ((12 - g) / 24) * YH;
const gDe = (y: number) => 12 - ((y - Y0) / YH) * 24;
const lim = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));

// Respuesta aproximada de cada filtro (dB) en la frecuencia f
function aporte(b: Banda, i: number, f: number) {
  if (!b.on || (solo >= 0 && solo !== i)) return 0;
  const r = Math.log2(f / b.f);
  if (i === 0) return b.g / (1 + 2 ** (2.2 * (r - 1.5)));
  if (i === eq.length - 1) return b.g / (1 + 2 ** (-2.2 * (r + 1.5)));
  return b.g * Math.exp(-((r * b.q * 0.85) ** 2));
}
const respuesta = (f: number) => (activo ? eq.reduce((s, b, i) => s + aporte(b, i, f), 0) : 0);

const hz = (f: number) => (f >= 1000 ? `${(f / 1000).toFixed(f >= 10000 ? 0 : 2)} kHz` : `${Math.round(f)} Hz`);
const hzCorto = (f: number) => (f >= 1000 ? `${(f / 1000).toFixed(f >= 10000 ? 0 : 1)} kHz` : `${Math.round(f)} Hz`);
const db = (g: number) => `${g > 0.04 ? '+' : g < -0.04 ? '−' : ''}${Math.abs(g).toFixed(1)} dB`;

function rejilla() {
  const w = caja.clientWidth, h = [20, 50, 100, 200, 500, 1000, 2000, 5000, 10000, 20000];
  let s = '';
  h.forEach((f, i) => (s += `<rect x="${xDe(f)}" y="${Y0}" width="1" height="${YH}" fill="#fff" opacity="${i % 3 === 0 ? 0.09 : 0.04}"/>`));
  [12, 6, 0, -6, -12].forEach((g) => (s += `<rect x="${X0}" y="${yDe(g)}" width="${w - X0 - XR}" height="1" fill="#fff" opacity="${g === 0 ? 0.16 : 0.05}"/>`));
  $('#rejilla')!.innerHTML = s;
  // Etiquetas de los ejes justo sobre su línea (antes se repartían parejo y no coincidían con la escala logarítmica)
  $$<HTMLElement>('#ejes-f span').forEach((e, i, t) => {
    const v = parseFloat(e.textContent!) * (e.textContent!.endsWith('k') ? 1000 : 1);
    e.style.left = `${xDe(v)}px`;
    e.style.transform = `translateX(${i === t.length - 1 ? -85 : -50}%)`;
  });
  $$<HTMLElement>('#ejes-g span').forEach((e) => (e.style.top = `${yDe(parseFloat(e.textContent!)) - 6}px`));
}

function pintar() {
  // Curva
  let d = '';
  const n = 160;
  for (let k = 0; k <= n; k++) {
    const x = X0 + (k / n) * ancho();
    d += `${k ? 'L' : 'M'}${x.toFixed(1)},${yDe(lim(respuesta(fDe(x)), -12, 12)).toFixed(1)}`;
  }
  $('#linea')!.setAttribute('d', d);
  $('#linea')!.style.opacity = activo ? '1' : '.35';
  $('#area')!.setAttribute('d', `${d}L${X0 + ancho()},${yDe(0)}L${X0},${yDe(0)}Z`);
  // Curva propia de cada banda (punteada): muestra que cada nodo marca la ganancia de SU banda; la línea gruesa es la suma
  $$('#bandas-curvas path').forEach((pt, i) => {
    let c = '';
    for (let k = 0; k <= n; k++) {
      const x = X0 + (k / n) * ancho();
      c += `${k ? 'L' : 'M'}${x.toFixed(1)},${yDe(lim(activo ? aporte(eq[i], i, fDe(x)) : 0, -12, 12)).toFixed(1)}`;
    }
    pt.setAttribute('d', c);
    pt.style.opacity = !activo || !eq[i].on || (solo >= 0 && solo !== i) ? '0' : i === sel ? '.9' : '.45';
  });
  // Nodos
  $$('.nodo').forEach((nd, i) => {
    nd.style.left = `${xDe(eq[i].f)}px`;
    nd.style.top = `${yDe(eq[i].g)}px`;
    nd.style.opacity = eq[i].on && activo ? '1' : '.35';
    nd.style.outline = i === sel ? `6px solid ${BANDAS[i].color}40` : 'none';
  });
  // Tarjetas de banda
  $$('.banda').forEach((c, i) => {
    const b = eq[i], ang = (b.g / 12) * 135, col = BANDAS[i].color, p = $('.perilla', c)!;
    c.classList.toggle('sel', i === sel);
    c.classList.toggle('off', !b.on);
    $('.v-db', c)!.textContent = db(b.g);
    $('.v-hz', c)!.textContent = hzCorto(b.f);
    p.setAttribute('aria-valuenow', b.g.toFixed(1));
    p.style.background = ang >= 0
      ? `conic-gradient(${col} ${ang}deg, var(--w08) 0)`
      : `conic-gradient(var(--w08) ${360 + ang}deg, ${col} 0)`;
    $('.indicador', c)!.style.transform = `translateX(-50%) rotate(${ang}deg)`;
    $('.b-on', c)!.setAttribute('aria-pressed', String(b.on));
    $('.b-on', c)!.textContent = b.on ? 'ON' : 'OFF';
    $('.b-solo', c)!.setAttribute('aria-pressed', String(solo === i));
  });
  // Etiqueta flotante de la banda elegida
  const tip = $('#tip')!, b = eq[sel], col = BANDAS[sel].color;
  $('#tip-n')!.textContent = `${sel + 1} · ${BANDAS[sel].nombre}`;
  $('#tip-n')!.style.color = col;
  $('#tip-v')!.textContent = `${hz(b.f)}   ${db(b.g)}   Q ${b.q.toFixed(2)}`;
  tip.style.borderColor = `${col}80`;
  tip.style.left = `${lim(xDe(b.f) - 200, 44, caja.clientWidth - 215)}px`;
  tip.style.top = `${yDe(b.g) > 68 ? yDe(b.g) - 64 : yDe(b.g) + 18}px`;
  // Sonoridad: «Salida al aire» mide lo que está al aire; los cambios sin aplicar se avisan aparte
  const aplicado = JSON.parse(alAire) as { eq: Banda[]; activo: boolean };
  const m = medir(aplicado.eq, aplicado.activo), v = medir(eq, activo);
  $('#lufs')!.textContent = $('#lufs-corto')!.textContent = fmt(m.lufs);
  $('#pico')!.textContent = fmt(m.pico);
  $('#obj')!.textContent = m.txt;
  $('#obj')!.className = `pill !border-0 !text-[11.5px] !leading-[14px] ${m.ok ? 'c-mint' : 'c-amber'}`;
  const pendiente = estado() !== alAire;
  $('#pend')!.hidden = !pendiente;
  $('#pend-txt')!.textContent = `Tienes cambios sin aplicar: con ellos la salida sería ${fmt(v.lufs)} LUFS (${v.txt.toLowerCase()}). Los oyentes aún escuchan lo de arriba.`;
  $('#btn-aplicar')!.classList.toggle('opacity-60', !pendiente);
}
const fmt = (v: number) => v.toFixed(1).replace('-', '−');
function medir(bs: Banda[], on: boolean) {
  const extra = on ? bs.reduce((s, x) => s + (x.on ? x.g : 0), 0) / 10 - 0.8 : -0.8;
  const lufs = -16.2 + extra, pico = lim(-1.4 + extra, -9, 0);
  const ok = Math.abs(lufs + 16) <= 1 && pico <= -1;
  return { lufs, pico, ok, txt: ok ? 'En objetivo' : lufs > -15 ? 'Muy fuerte' : pico > -1 ? 'Riesgo de saturar' : 'Muy bajo' };
}
const elegir = (i: number) => { sel = i; pintar(); };
const sinPerfil = () => $$('.perfil').forEach((p) => p.setAttribute('aria-pressed', 'false'));

/* ---------- Nodos: arrastrar cambia frecuencia y ganancia ---------- */
$$('.nodo').forEach((nd, i) => {
  nd.addEventListener('pointerdown', (e) => { nd.setPointerCapture(e.pointerId); elegir(i); });
  nd.addEventListener('pointermove', (e) => {
    if (!nd.hasPointerCapture(e.pointerId)) return;
    const r = caja.getBoundingClientRect(), k = escalaDe(caja);
    eq[i].f = lim(fDe((e.clientX - r.left) / k), i ? eq[i - 1].f * 1.2 : 20, i < eq.length - 1 ? eq[i + 1].f / 1.2 : 20000);
    eq[i].g = Math.round(lim(gDe((e.clientY - r.top) / k), -12, 12) * 2) / 2;
    sinPerfil();
    pintar();
  });
  nd.addEventListener('keydown', (e) => {
    const paso: Record<string, [number, number]> = { ArrowUp: [0, 0.5], ArrowDown: [0, -0.5], ArrowLeft: [1 / 1.06, 0], ArrowRight: [1.06, 0] };
    const p = paso[e.key];
    if (!p) return;
    e.preventDefault();
    eq[i].g = lim(eq[i].g + p[1], -12, 12);
    if (p[0]) eq[i].f = lim(eq[i].f * p[0], 20, 20000);
    sinPerfil();
    pintar();
  });
});

/* ---------- Perillas: arrastrar arriba/abajo, rueda o flechas ---------- */
$$('.banda').forEach((c, i) => {
  const p = $('.perilla', c)!;
  let y0 = 0, g0 = 0;
  const poner = (g: number) => { eq[i].g = Math.round(lim(g, -12, 12) * 2) / 2; sel = i; sinPerfil(); pintar(); };
  c.addEventListener('pointerdown', () => elegir(i));
  p.addEventListener('pointerdown', (e) => { p.setPointerCapture(e.pointerId); y0 = e.clientY; g0 = eq[i].g; });
  p.addEventListener('pointermove', (e) => { if (p.hasPointerCapture(e.pointerId)) poner(g0 + (y0 - e.clientY) / escalaDe(p) / 6); });
  p.addEventListener('wheel', (e) => { e.preventDefault(); poner(eq[i].g + (e.deltaY < 0 ? 0.5 : -0.5)); }, { passive: false });
  p.addEventListener('dblclick', () => poner(0));
  p.addEventListener('keydown', (e) => {
    const d = e.key === 'ArrowUp' || e.key === 'ArrowRight' ? 0.5 : e.key === 'ArrowDown' || e.key === 'ArrowLeft' ? -0.5 : 0;
    if (d) { e.preventDefault(); poner(eq[i].g + d); }
  });
  $('.b-on', c)!.onclick = () => { eq[i].on = !eq[i].on; pintar(); };
  $('.b-solo', c)!.onclick = () => { solo = solo === i ? -1 : i; pintar(); };
});

/* ---------- Barra de herramientas ---------- */
$$('#ab button').forEach((b) => (b.onclick = () => {
  ab = b.textContent!;
  eq = memoria[ab];
  $$('#ab button').forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
  sinPerfil();
  pintar();
  toast(`Ajuste ${ab}`, ab === 'A' ? 'Tu ecualización' : 'Referencia para comparar');
}));
$('#eq-on')!.onclick = (e) => {
  activo = !activo;
  (e.currentTarget as HTMLElement).setAttribute('aria-checked', String(activo));
  pintar();
};
$('#btn-reset')!.onclick = () => {
  const antes = JSON.stringify(eq);
  eq.forEach((b, i) => Object.assign(b, { f: BANDAS[i].f, g: 0, q: BANDAS[i].q, on: true }));
  solo = -1;
  sinPerfil();
  pintar();
  toast('Ecualizador en plano', 'Todas las bandas a 0 dB', 'amber', { texto: 'Deshacer', fn: () => { memoria[ab] = eq = JSON.parse(antes); pintar(); } });
};
$('#btn-proc')!.onclick = () => {
  if (document.documentElement.dataset.nivel === 'avanzado') return $('#proc')!.scrollIntoView({ behavior: 'smooth', block: 'center' });
  toast('Disponible en el nivel avanzado', 'Compresor y limitador', 'aqua', { texto: 'Cambiar de nivel', fn: () => { $<HTMLButtonElement>('[data-nivel-op="avanzado"]')!.click(); setTimeout(() => $('#proc')!.scrollIntoView({ behavior: 'smooth', block: 'center' }), 60); } });
};
// Medidor del procesamiento: el relleno de la barra sigue al valor
$$<HTMLInputElement>('.proc').forEach((r) => r.addEventListener('input', () => {
  r.parentElement!.querySelector('output')!.textContent = r.value;
  r.style.setProperty('--p', `${((+r.value - +r.min) / (+r.max - +r.min)) * 100}%`);
}));

/* ---------- Perfiles ---------- */
function perfil(p: HTMLElement) {
  p.onclick = () => {
    const g = p.dataset.g!.split(',').map(Number);
    eq.forEach((b, i) => Object.assign(b, { f: BANDAS[i].f, g: g[i], on: true }));
    $$('.perfil').forEach((x) => x.setAttribute('aria-pressed', String(x === p)));
    pintar();
  };
}
$$('.perfil').forEach(perfil);
let propios = 0;
$<HTMLButtonElement>('#btn-guardar')!.onclick = (ev) => conCarga(ev.currentTarget as HTMLButtonElement, 600, () => {
  const nuevo = $('.perfil')!.cloneNode(true) as HTMLElement, g = eq.map((b) => b.g);
  nuevo.dataset.g = g.join(',');
  $('b', nuevo)!.textContent = `Mi perfil ${++propios}`;
  $('span', nuevo)!.textContent = 'Guardado por ti';
  $('path', nuevo)!.setAttribute('d', 'M' + g.map((v, i) => `${i * 18},${6 - v * 1.1}`).join(' L'));
  $('#perfiles')!.append(nuevo);
  perfil(nuevo);
  nuevo.click();
  toast(`Perfil «Mi perfil ${propios}» guardado`, 'Queda disponible para todos los turnos');
});

/* ---------- Faders de las fuentes ---------- */
const fuentes = $$('.fuente').map((f) => {
  const r = $<HTMLInputElement>('.fader', f)!, vu = $('.vuv', f)!;
  vu.innerHTML = [0, 1].map(() => `<span>${'<i></i>'.repeat(25)}</span>`).join('');
  const poner = () => {
    const pct = ((Number(r.value) + 40) / 46) * 100;
    r.style.background = `linear-gradient(to top, var(--c) 0, color-mix(in srgb, var(--c) 35%, transparent) ${pct}%, var(--w08) ${pct}%)`;
    $('.val', f)!.textContent = Number(r.value).toFixed(1).replace('-', '−');
  };
  r.addEventListener('input', poner);
  poner();
  return { r, cols: $$('span', vu) };
});
setInterval(() => fuentes.forEach(({ r, cols }) => cols.forEach((c) => {
  const nivel = lim((Number(r.value) + 40) / 46 + (Math.random() - 0.5) * 0.16, 0, 1), hasta = Math.round(nivel * 25);
  [...c.children].forEach((s, i) => s.classList.toggle('lit', i < hasta));
})), 120);

/* ---------- Prueba en audífonos y aplicar al aire ---------- */
$('#btn-prueba')!.onclick = (e) => {
  const b = e.currentTarget as HTMLElement, on = b.getAttribute('aria-pressed') !== 'true';
  b.setAttribute('aria-pressed', String(on));
  b.textContent = on ? '■  Detener prueba en audífonos' : 'Escuchar prueba en audífonos (A/B)';
  b.classList.toggle('!border-aqua/60', on);
  toast(on ? 'Prueba en audífonos' : 'Prueba detenida', on ? 'Solo tú escuchas los cambios; los oyentes no' : '', 'aqua');
};
const bAp = $<HTMLButtonElement>('#btn-aplicar')!;
bAp.onclick = () => {
  if (estado() === alAire) return toast('No hay cambios por aplicar', 'Los oyentes ya escuchan esta ecualización', 'faint');
  conCarga(bAp, 900, async () => {
    // Queda guardada en MySQL como el perfil al aire (lo que escuchan los oyentes)
    await api('/api/perfiles-eq', { metodo: 'POST', datos: { nombre: 'Al aire', bandas: eq, al_aire: true }, pendiente: 'Aplicar ecualización al aire' });
    const antes = alAire;
    alAire = estado();
    pintar();
    toast('Cambios aplicados al aire', 'Los oyentes ya escuchan la nueva ecualización', 'mint', { texto: 'Deshacer', fn: () => {
      const a = JSON.parse(antes); memoria[ab] = eq = a.eq; activo = a.activo; alAire = antes;
      $('#eq-on')!.setAttribute('aria-checked', String(activo)); sinPerfil(); pintar(); toast('Se restauró el sonido anterior');
    } }, 10000);
  });
};

/* ---------- Espectro en vivo (80 bandas con picos; sin reflejo ni brillo: Actividad 18) ---------- */
const cv = $<HTMLCanvasElement>('#espectro')!, ctx = cv.getContext('2d')!;
const N = 80, niv = new Array(N).fill(0), pic = new Array(N).fill(0);
let t = 0;
function espectro() {
  const w = cv.clientWidth, h = cv.clientHeight, dpr = window.devicePixelRatio || 1;
  if (cv.width !== Math.round(w * dpr)) { cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr); }
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, w, h);
  const base = 106, alto = 96, x0 = 28, paso = (w - 56) / N, bw = Math.max(3, paso - 3);
  t += 0.05;
  for (let i = 0; i < N; i++) {
    const f = 20 * 10 ** ((i / (N - 1)) * 3);
    const forma = 0.2 + 0.62 * Math.exp(-(((i - 36) / 24) ** 2)) + 0.12 * Math.exp(-(((i - 8) / 7) ** 2));
    const mov = 0.72 + 0.28 * Math.sin(t * 1.7 + i * 0.55) * Math.sin(t * 0.9 + i * 0.21) + (Math.random() - 0.5) * 0.3;
    const obj = lim(forma * mov * 10 ** (respuesta(f) / 20), 0.03, 1);
    niv[i] += (obj - niv[i]) * (obj > niv[i] ? 0.45 : 0.16);
    pic[i] = Math.max(niv[i], pic[i] - 0.006);
    const x = x0 + i * paso, bh = niv[i] * alto;
    ctx.fillStyle = '#2bdc86';
    ctx.fillRect(x, base - bh, bw, bh);
    ctx.fillStyle = 'rgb(232 255 243 / .9)';
    ctx.fillRect(x, base - pic[i] * alto - 5, bw, 2);
  }
  requestAnimationFrame(espectro);
}

// Solo se dibuja cuando el ecualizador está visible (en el nivel básico queda oculto)
new ResizeObserver(() => { if (caja.clientWidth) { rejilla(); pintar(); } }).observe(caja);
espectro();

/* ---------- Medidores de dinámica (avanzado): reducción de ganancia, entrada/salida, limitador y correlación ----------
   Simulación coherente con los controles: la señal de entrada oscila entre −26 y −6 dBFS; el compresor reduce
   (entrada − umbral) × (1 − 1/relación) con la velocidad del ataque, y el limitador corta lo que pase del techo. */
const proc = $$<HTMLInputElement>('input.proc');
if (proc.length >= 4 && $('#gr-barra')) {
  let gr = 0, fase = 0;
  const pct = (db: number) => `${Math.max(0, Math.min(100, ((db + 40) / 40) * 100))}%`; // −40 … 0 dBFS
  setInterval(() => {
    if (document.hidden || $('#proc')!.offsetParent === null) return;
    const [umbral, relacion, ataque, techo] = proc.slice(0, 4).map((r) => +r.value);
    fase += 0.12;
    const entrada = -16 + 8 * Math.sin(fase) * Math.sin(fase * 0.37) + (Math.random() - 0.5) * 3;
    const objetivo = entrada > umbral ? (entrada - umbral) * (1 - 1 / relacion) : 0;
    const k = Math.min(1, 100 / Math.max(1, ataque) / 6); // ataque corto = reacción rápida
    gr += (objetivo - gr) * (objetivo > gr ? k : 0.15);
    let salida = entrada - gr;
    const limita = salida > techo;
    if (limita) salida = techo;
    $('#gr-v')!.textContent = gr ? `-${gr.toFixed(1)}` : '0.0';
    $('#gr-barra')!.style.width = `${Math.min(100, (gr / 20) * 100)}%`;
    $('#in-v')!.textContent = entrada.toFixed(0);
    $('#out-v')!.textContent = salida.toFixed(0);
    $('#in-barra')!.style.width = pct(entrada);
    $('#out-barra')!.style.width = pct(salida);
    const lim = $('#lim')!;
    lim.textContent = limita ? 'Activo' : 'En reposo';
    lim.className = `pill ${limita ? 'c-coral' : 'c-faint'}`;
    const cor = 0.78 + 0.12 * Math.sin(fase * 0.6) + (Math.random() - 0.5) * 0.08;
    $('#cor-v')!.textContent = `${cor >= 0 ? '+' : ''}${cor.toFixed(2)}`;
    $('#cor-aguja')!.style.left = `${((cor + 1) / 2) * 100}%`;
  }, 100);
}
