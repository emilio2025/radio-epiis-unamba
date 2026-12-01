// Servidor de producción de Radio Sol Andino: Express + compresión gzip delante de Astro (adaptador Node en modo middleware).
//  · /_astro: archivos con huella en el nombre → caché de 1 año (immutable).
//  · Resto de public/ (audios, íconos, manifest): caché de 1 hora; sw.js sin caché para que las actualizaciones lleguen.
//  · Todo lo demás (páginas y API) lo atiende Astro con SSR y MySQL.
import express from 'express';
import compression from 'compression';
import { handler as astro } from './dist/server/entry.mjs';

const app = express();
app.disable('x-powered-by');
app.use(compression({ filter: (req, res) => !req.path.startsWith('/audio/') && compression.filter(req, res) }));
app.use('/_astro', express.static('dist/client/_astro', { immutable: true, maxAge: '1y' }));
app.use(express.static('dist/client', {
  maxAge: '1h',
  setHeaders: (res, ruta) => { if (ruta.endsWith('sw.js') || ruta.endsWith('.webmanifest')) res.setHeader('Cache-Control', 'no-cache'); },
}));
app.use(astro);

const PORT = Number(process.env.PORT ?? 4321), HOST = process.env.HOST ?? '0.0.0.0';
app.listen(PORT, HOST, async () => {
  const url = `http://localhost:${PORT}`;
  console.log(`\n  Radio Sol Andino lista en ${url}\n  (no cierres esta ventana mientras uses la aplicación)\n`);
  // iniciar.bat pide abrir el navegador recién cuando el servidor ya responde
  if (process.env.ABRIR_NAVEGADOR) (await import('node:child_process')).exec(process.platform === 'win32' ? `start "" ${url}` : `xdg-open ${url}`);
}).on('error', (e) => {
  console.error(e.code === 'EADDRINUSE' ? `\n  ✗ El puerto ${PORT} ya está en uso: la radio ya está abierta en otra ventana, o cambia PORT en el archivo .env.\n` : e);
  process.exit(1);
});
