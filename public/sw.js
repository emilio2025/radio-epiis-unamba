// Service worker de Radio EPIIS (PWA del proyecto final).
// Estrategias de caché:
//  · Páginas (navegación): primero la red; sin red, la última copia guardada o /sin-red.
//  · API GET (/api/…): primero la red; sin red, la última respuesta guardada (con la cabecera X-Desde-Cache).
//  · Archivos con versión (/_astro, /iconos, fuentes): primero la caché.
//  · Audio (/audio/*.mp3): se guarda completo la primera vez que suena y se sirve por rangos sin red.
// Control de actualizaciones: la versión nueva espera hasta que la página pide «SALTAR_ESPERA».
const VERSION = 'epiis-v4';
const ESTATICOS = `${VERSION}-estaticos`, PAGINAS = `${VERSION}-paginas`, API = `${VERSION}-api`, AUDIO = 'epiis-audio';
const PRECARGA = ['/escuchar', '/login', '/sin-red', '/404', '/500', '/manifest.webmanifest', '/favicon.svg', '/iconos/icono-192.png', '/iconos/icono-512.png'];

// Se guarda una por una: /404 y /500 responden con su código de error y addAll() las rechazaría
self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(PAGINAS).then((c) => Promise.all(PRECARGA.map((u) => fetch(u, { credentials: 'same-origin' }).then((r) => c.put(u, r)).catch(() => {})))));
});
self.addEventListener('message', (e) => { if (e.data === 'SALTAR_ESPERA') self.skipWaiting(); });
self.addEventListener('activate', (e) => {
  const vigentes = [ESTATICOS, PAGINAS, API, AUDIO];
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => !vigentes.includes(k)).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});

const guardar = (cache, req, res) => { if (res.ok && !res.redirected && res.type === 'basic') { const copia = res.clone(); caches.open(cache).then((c) => c.put(req, copia)); } return res; };

async function deCache(req, cache) {
  const hit = await caches.match(req, { cacheName: cache, ignoreSearch: false });
  if (!hit) return null;
  const h = new Headers(hit.headers); h.set('X-Desde-Cache', '1');
  return new Response(await hit.blob(), { status: hit.status, headers: h });
}

/** Audio: responde a «Range» desde el archivo completo guardado (las respuestas 206 no se pueden guardar). */
async function audio(req) {
  const url = new URL(req.url); url.search = '';
  const c = await caches.open(AUDIO);
  // Con red, el reproductor pide el audio por partes («Range»): se lo deja ir directo al servidor para que
  // empiece a sonar al instante (antes había que bajar el archivo entero primero). Sin red, se usa lo guardado.
  if (req.headers.get('Range')) {
    try { const res = await fetch(req); if (res.ok) return res; } catch { /* sin red: se sirve desde la caché */ }
  }
  let entero = await c.match(url.href);
  if (!entero) {
    try {
      const res = await fetch(url.href);
      if (res.ok) { await c.put(url.href, res.clone()); entero = res; }
      else return res;
    } catch { return new Response('', { status: 504 }); }
  }
  const blob = await entero.blob();
  const rango = req.headers.get('Range');
  if (!rango) return new Response(blob, { headers: { 'Content-Type': 'audio/mpeg', 'Content-Length': String(blob.size), 'Accept-Ranges': 'bytes' } });
  const [, a, b] = /bytes=(\d*)-(\d*)/.exec(rango) ?? [];
  const ini = a ? Number(a) : 0, fin = b ? Math.min(Number(b), blob.size - 1) : blob.size - 1;
  return new Response(blob.slice(ini, fin + 1), { status: 206, headers: {
    'Content-Type': 'audio/mpeg', 'Content-Range': `bytes ${ini}-${fin}/${blob.size}`, 'Content-Length': String(fin - ini + 1), 'Accept-Ranges': 'bytes' } });
}

self.addEventListener('fetch', (e) => {
  const r = e.request, url = new URL(r.url);
  if (r.method !== 'GET' || url.origin !== location.origin) return;
  if (url.pathname.startsWith('/audio/')) return e.respondWith(audio(r));
  if (url.pathname.startsWith('/api/')) {
    if (url.pathname.startsWith('/api/auth') || url.searchParams.get('formato') === 'csv') return;
    e.respondWith(fetch(r).then((res) => guardar(API, r, res)).catch(async () => (await deCache(r, API)) ??
      new Response(JSON.stringify({ error: 'Sin conexión y sin copia guardada', detalle: 'Esta información no se abrió antes con red. Se cargará al volver la conexión.' }), { status: 503, headers: { 'Content-Type': 'application/json' } })));
    return;
  }
  if (r.mode === 'navigate') {
    e.respondWith(fetch(r).then((res) => guardar(PAGINAS, r, res))
      .catch(async () => (await caches.match(r, { cacheName: PAGINAS, ignoreSearch: true })) ?? (await caches.match('/sin-red'))));
    return;
  }
  e.respondWith(caches.match(r).then((hit) => hit ?? fetch(r).then((res) => guardar(ESTATICOS, r, res))));
});
