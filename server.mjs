// Servidor de Radio Sol Andino (G1). Dos servicios Node.js, como pide la arquitectura del proyecto:
//
//   · Frontend  → puerto 4321 (PORT):     páginas Astro (SSR), archivos de public/ y el service worker de la PWA.
//   · Backend   → puerto 3001 (API_PORT): API REST /api/* conectada a MySQL (g1_radio).
//
// El navegador solo habla con el 4321: las llamadas a /api/* se reenvían al backend (proxy inverso),
// así no hay problemas de CORS ni de cookies entre puertos. El backend también se puede probar solo:
//   http://localhost:3001/api/salud
import http from 'node:http';
import express from 'express';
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
api.use((req, res, next) => (req.path.startsWith('/api/') ? astro(req, res, next) : next()));
api.use((req, res) => res.status(404).json({ error: 'Este puerto es el backend: solo atiende /api/*' }));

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
web.use(express.static('dist/client', {
  maxAge: '1h',
  setHeaders: (res, ruta) => { if (ruta.endsWith('sw.js') || ruta.endsWith('.webmanifest')) res.setHeader('Cache-Control', 'no-cache'); },
}));
web.use(astro);

api.listen(API_PORT, HOST, () => {
  web.listen(PORT, HOST, async () => {
    const url = `http://localhost:${PORT}`;
    console.log(`\n  Radio Sol Andino (G1)`);
    console.log(`  · Frontend (Astro):   ${url}`);
    console.log(`  · Backend (API Node): http://localhost:${API_PORT}/api/salud`);
    console.log(`  (no cierres esta ventana mientras uses la aplicación)\n`);
    // iniciar.bat pide abrir el navegador recién cuando el servidor ya responde
    if (process.env.ABRIR_NAVEGADOR) (await import('node:child_process')).exec(process.platform === 'win32' ? `start "" ${url}` : `xdg-open ${url}`);
  }).on('error', fallo(PORT));
}).on('error', fallo(API_PORT));
