// Servidor de Radio EPIIS (G1). Dos servicios Node.js, como pide la arquitectura del proyecto:
//
//   · Frontend  → puerto 4321 (PORT):     páginas Astro (SSR), archivos de public/ y el service worker de la PWA.
//   · Backend   → puerto 3001 (API_PORT): API REST /api/* conectada a MySQL (g1_radio).
//
// El navegador solo habla con el 4321: las llamadas a /api/* se reenvían al backend (proxy inverso),
// así no hay problemas de CORS ni de cookies entre puertos. El backend también se puede probar solo:
//   http://localhost:3001/api/salud
//
// Transmisión en vivo: WebSocket en /api/vivo (backend 3001). El locutor envía su voz (PCM 16 kHz)
// y el backend la reenvía al instante a todos los oyentes; también avisa cuándo suena una pauta.
import http from 'node:http';
import net from 'node:net';
import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { WebSocketServer } from 'ws';
import compression from 'compression';
import { handler as astro } from './dist/server/entry.mjs';

const PORT = Number(process.env.PORT ?? 4321);
const API_PORT = Number(process.env.API_PORT ?? 3001);
const HOST = process.env.HOST ?? '0.0.0.0';

function fallo(puerto) {
  return (e) => {
    console.error(e.code === 'EADDRINUSE'
      ? `\n  ✗ El puerto ${puerto} ya está en uso: la radio ya está abierta en otra ventana, o cambia el puerto en el archivo .env.\n`
      : e);
    process.exit(1);
  };
}

// ── Backend: API REST (puerto 3001) ──────────────────────────────────────────
const api = express();
api.disable('x-powered-by');
api.use(compression());
// Subida real de canciones (MP3/OGG/M4A/WAV/FLAC) a la carpeta «subidas/». Solo en la instalación local:
// en un servidor público (Railway) queda desactivada para no difundir música con derechos de autor.
const SUBIDAS = path.resolve('subidas');
const subidasActivas = () => process.env.SUBIDAS !== 'no' && !process.env.RAILWAY_ENVIRONMENT;
api.put('/api/archivo', async (req, res) => {
  if (!subidasActivas()) return res.status(403).json({ error: 'Subir música está desactivado en el servidor público', detalle: 'Por derechos de autor, las canciones comerciales solo se suben en la instalación local (laptop).' });
  const usuario = await usuarioDe(req.headers.cookie);
  if (!usuario) return res.status(401).json({ error: 'Tu sesión terminó', detalle: 'Vuelve a ingresar para subir canciones.' });
  const nombre = String(req.query.nombre ?? '');
  const ext = (nombre.match(/\.(mp3|ogg|m4a|wav|flac)$/i)?.[1] ?? '').toLowerCase();
  if (!ext) return res.status(400).json({ error: 'Ese archivo no es de audio', detalle: 'Usa MP3, OGG, M4A, WAV o FLAC.' });
  const base = nombre.replace(/\.[^.]+$/, '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/gi, '-').replace(/^-|-$/g, '').toLowerCase().slice(0, 50) || 'cancion';
  const archivo = `${base}-${Date.now().toString(36)}.${ext}`;
  fs.mkdirSync(SUBIDAS, { recursive: true });
  const destino = path.join(SUBIDAS, archivo), salida = fs.createWriteStream(destino);
  let bytes = 0, cortado = false;
  req.on('data', (d) => { bytes += d.length; if (bytes > 40 * 1024 * 1024 && !cortado) { cortado = true; req.unpipe(salida); salida.destroy(); fs.rm(destino, () => {}); res.status(413).json({ error: 'El archivo pesa más de 40 MB', detalle: 'Conviértelo a MP3 de 192 kbps y vuelve a intentarlo.' }); } });
  req.pipe(salida);
  salida.on('finish', () => { if (!cortado) res.status(201).json({ archivo: `subidas/${archivo}`, bytes }); });
  salida.on('error', () => { if (!res.headersSent) res.status(500).json({ error: 'No se pudo guardar el archivo', detalle: 'Revisa que haya espacio en el disco.' }); });
});
api.use((req, res, next) => (req.path.startsWith('/api/') ? astro(req, res, next) : next()));
api.use((req, res) => res.status(404).json({ error: 'Este puerto es el backend: solo atiende /api/*' }));

// ── Backend: transmisión en vivo por WebSocket (/api/vivo) ───────────────────
const wss = new WebSocketServer({ noServer: true, maxPayload: 64 * 1024 });
const vivo = { mic: false, quien: null, locutor: null, pauta: null, stream: false };
function difundir(dato, excepto) {
  const binario = Buffer.isBuffer(dato) || dato instanceof ArrayBuffer;
  const carga = binario ? dato : JSON.stringify(dato);
  for (const c of wss.clients) if (c !== excepto && c.readyState === 1) c.send(carga, { binary: binario });
}
// Las rutas de la API (p. ej. lanzar una pauta) avisan a los oyentes por aquí
globalThis.__radioVivo = {
  difundir,
  // Solo a las cabinas (usuarios con sesión): p. ej. un saludo nuevo de un oyente
  aCabinas(dato) { const t = JSON.stringify(dato); for (const c of wss.clients) if (c.usuario && c.readyState === 1) c.send(t); },
  pauta(p) { vivo.pauta = p; difundir({ t: 'pauta', ...p }); },
  oyentesConectados: () => wss.clients.size,
};
async function usuarioDe(cookie) {
  if (!cookie) return null;
  try {
    const r = await fetch(`http://127.0.0.1:${API_PORT}/api/auth/yo`, { headers: { cookie } });
    return r.ok ? (await r.json()).usuario : null;
  } catch { return null; }
}
async function alConectarVivo(req, socket, head) {
  if (!req.url.startsWith('/api/vivo')) return socket.destroy();
  const usuario = await usuarioDe(req.headers.cookie);   // con sesión = puede hablar al aire; sin sesión = oyente
  wss.handleUpgrade(req, socket, head, (ws) => {
    ws.usuario = usuario; ws.vivo = true;
    ws.on('pong', () => (ws.vivo = true));
    const p = vivo.pauta && Date.now() - vivo.pauta.inicio < vivo.pauta.dur * 1000 ? vivo.pauta : null;
    ws.send(JSON.stringify({ t: 'estado', mic: vivo.mic, quien: vivo.quien, stream: vivo.stream, pauta: p }));
    ws.on('message', (dato, binario) => {
      if (!ws.usuario) return;                               // los oyentes no transmiten
      if (binario) { if (vivo.mic && vivo.locutor === ws) difundir(dato, ws); return; }
      let m; try { m = JSON.parse(dato.toString()); } catch { return; }
      if (m.t === 'mic') {
        vivo.mic = !!m.on; vivo.locutor = m.on ? ws : null; vivo.quien = m.on ? ws.usuario.nombre : null; vivo.stream = !!(m.on && m.stream);
        difundir({ t: 'mic', on: vivo.mic, quien: vivo.quien, stream: vivo.stream });
      }
    });
    ws.on('close', () => {
      if (vivo.locutor === ws) { vivo.mic = false; vivo.locutor = null; vivo.quien = null; vivo.stream = false; difundir({ t: 'mic', on: false, quien: null, stream: false }); }
    });
  });
}
// Latido: mantiene viva la conexión a través de proxies (Railway) y limpia las caídas
setInterval(() => { for (const c of wss.clients) { if (!c.vivo) { c.terminate(); continue; } c.vivo = false; c.ping(); } }, 25000).unref();

// ── Frontend: páginas y PWA (puerto 4321) ────────────────────────────────────
const web = express();
web.disable('x-powered-by');
// Proxy inverso hacia el backend: conserva método, cabeceras (cookie de sesión, origen) y cuerpo
web.use('/api', (req, res) => {
  const salida = http.request(
    { host: '127.0.0.1', port: API_PORT, method: req.method, path: req.originalUrl, headers: { ...req.headers, 'x-forwarded-for': req.socket.remoteAddress ?? '' } },
    (r) => { res.writeHead(r.statusCode ?? 502, r.headers); r.pipe(res); },
  );
  salida.on('error', () => { if (!res.headersSent) res.status(503).json({ error: 'El backend (puerto ' + API_PORT + ') no responde' }); });
  req.pipe(salida);
});
web.use(compression({ filter: (req, res) => !req.path.startsWith('/audio/') && compression.filter(req, res) }));
web.use('/_astro', express.static('dist/client/_astro', { immutable: true, maxAge: '1y' }));
web.use('/audio/subidas', express.static(SUBIDAS, { maxAge: '1h' }));
web.use('/audio/jamendo', express.static(path.resolve('public', 'audio', 'jamendo'), { maxAge: '1h' })); // música traída de Jamendo   // canciones subidas en esta laptop
web.use(express.static('dist/client', {
  maxAge: '1h',
  setHeaders: (res, ruta) => { if (ruta.endsWith('sw.js') || ruta.endsWith('.webmanifest')) res.setHeader('Cache-Control', 'no-cache'); },
}));
web.use(astro);
// Ruta que no existe: se muestra la vista de recuperación 404 del proyecto (no la página en blanco de Express)
web.use((req, res, next) => {
  if (req.method !== 'GET' || req.path.startsWith('/api/') || req.path.startsWith('/audio/')) return next();
  req.url = '/404';
  astro(req, res, next);
});

// WebSocket del 4321 → túnel al backend 3001 (el navegador solo conoce el 4321 / la URL pública)
function tunelVivo(req, socket, head) {
  if (!req.url.startsWith('/api/vivo')) return socket.destroy();
  const back = net.connect(API_PORT, '127.0.0.1', () => {
    let cab = `${req.method} ${req.url} HTTP/${req.httpVersion}\r\n`;
    for (let i = 0; i < req.rawHeaders.length; i += 2) cab += `${req.rawHeaders[i]}: ${req.rawHeaders[i + 1]}\r\n`;
    back.write(cab + '\r\n');
    if (head?.length) back.write(head);
    socket.pipe(back).pipe(socket);
  });
  back.on('error', () => socket.destroy());
  socket.on('error', () => back.destroy());
}

const servidorApi = api.listen(API_PORT, HOST, () => {
  const servidorWeb = web.listen(PORT, HOST, async () => {
    const url = `http://localhost:${PORT}`;
    console.log(`\n  Radio EPIIS (G1)`);
    console.log(`  · Frontend (Astro):   ${url}`);
    console.log(`  · Backend (API Node): http://localhost:${API_PORT}/api/salud`);
    console.log(`  (no cierres esta ventana mientras uses la aplicación)\n`);
    // iniciar.bat pide abrir el navegador recién cuando el servidor ya responde
    if (process.env.ABRIR_NAVEGADOR) (await import('node:child_process')).exec(process.platform === 'win32' ? `start "" ${url}` : `xdg-open ${url}`);
  }).on('error', fallo(PORT));
  servidorWeb.on('upgrade', tunelVivo);
}).on('error', fallo(API_PORT));
servidorApi.on('upgrade', alConectarVivo);

// Túnel público de AzuraCast: el contenedor «tunel-epiis» (cloudflared) publica su dirección en
// http://127.0.0.1:20241/quicktunnel. Si cambia (reinicio, suspensión, corte), esta laptop se la avisa
// sola al servidor público (Railway) para que la radio en internet siga conectada a AzuraCast.
const SERVIDOR_PUBLICO = (process.env.SERVIDOR_PUBLICO ?? 'https://radio-epiis-unamba.up.railway.app').replace(/\/$/, '');
if (!process.env.RAILWAY_ENVIRONMENT && process.env.AZURACAST_KEY && process.env.AVISAR_TUNEL !== 'no') {
  let avisada = '', ultimo = 0;
  const avisarTunel = async () => {
    try {
      const r = await fetch(process.env.TUNEL_METRICAS ?? 'http://127.0.0.1:20241/quicktunnel', { signal: AbortSignal.timeout(3000) });
      const { hostname } = await r.json();
      if (!hostname) return;
      const url = `https://${hostname}`;
      if (url === avisada && Date.now() - ultimo < 10 * 60e3) return;
      const a = await fetch(`${SERVIDOR_PUBLICO}/api/azuracast/tunel`, {
        method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Tunel-Clave': process.env.AZURACAST_KEY }, body: JSON.stringify({ url }), signal: AbortSignal.timeout(10000),
      });
      if (a.ok) { if (url !== avisada) console.log(`  · Túnel público de AzuraCast: ${url} (avisado a ${SERVIDOR_PUBLICO})`); avisada = url; ultimo = Date.now(); }
    } catch { /* sin túnel o sin internet: se reintenta */ }
  };
  setTimeout(avisarTunel, 5000);
  setInterval(avisarTunel, 60e3).unref();
}
