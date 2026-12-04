// Música de respaldo para el servidor público (Railway): al construir, baja ~30 canciones de Jamendo
// (voz en español, populares, licencia Creative Commons) a public/audio/jamendo/ y deja su catálogo
// en catalogo.json; al arrancar, importar.mjs las registra. Así, si la laptop con AzuraCast está apagada,
// el motor propio de la radio sigue tocando música real. Solo corre en Railway o con JAMENDO_EN_BUILD=si.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DEST = path.join(RAIZ, 'public', 'audio', 'jamendo');
const CID = process.env.JAMENDO_CLIENT_ID;
if (!CID || !(process.env.RAILWAY_ENVIRONMENT || process.env.RAILWAY_PROJECT_ID || process.env.JAMENDO_EN_BUILD === 'si')) {
  console.log('· Música de respaldo (Jamendo): no se baja en esta instalación (la trae AzuraCast desde la página ⚙ AzuraCast).');
  process.exit(0);
}
const GENEROS = [['Pop', 'pop', 6], ['Rock', 'rock', 4], ['Latina', 'latin', 4], ['Cumbia', 'cumbia', 4], ['Salsa', 'salsa', 3], ['Balada', 'ballad', 3], ['Reggaetón', 'reggaeton', 3], ['Reggae', 'reggae', 3]];
const sinEntidades = (t) => t.replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#0?39;|&apos;/g, "'");
const NO = /\b(sex|porn|anal|fuck|puta|mierda|droga|coca[ií]na|marihuana)/i;
fs.mkdirSync(DEST, { recursive: true });
const CAT = path.join(DEST, 'catalogo.json');
const catalogo = fs.existsSync(CAT) ? JSON.parse(fs.readFileSync(CAT, 'utf8')) : [];
const ya = new Set(catalogo.map((c) => c.id)), porArtista = new Map();
const pendientes = [];
for (const [genero, tag, cuantas] of GENEROS) {
  try {
    const q = new URLSearchParams({ client_id: CID, format: 'json', limit: '40', lang: 'es', vocalinstrumental: 'vocal', tags: tag, boost: 'popularity_total', include: 'licenses', audiodlformat: 'mp32' });
    const j = await (await fetch(`https://api.jamendo.com/v3.0/tracks/?${q}`, { signal: AbortSignal.timeout(20000) })).json();
    let n = 0;
    for (const t of j.results ?? []) {
      if (n >= cuantas) break;
      const artista = sinEntidades(String(t.artist_name)).trim(), titulo = sinEntidades(String(t.name)).replace(/\s*-\s*$/, '').trim();
      if (!t.audiodownload_allowed || !t.audiodownload || NO.test(`${titulo} ${artista}`) || t.duration < 100 || t.duration > 420 || (porArtista.get(artista) ?? 0) >= 2) continue;
      porArtista.set(artista, (porArtista.get(artista) ?? 0) + 1); n++;
      const id = `jamendo-${t.id}`;
      if (ya.has(id)) continue;
      const cc = String(t.license_ccurl ?? '').match(/licenses\/([a-z-]+)\/([\d.]+)/);
      pendientes.push({ id, titulo: titulo.slice(0, 90), artista: artista.slice(0, 80), genero, duracion: Math.round(t.duration), licencia: cc ? `CC ${cc[1].toUpperCase()} ${cc[2]}` : 'Creative Commons', fuente: t.shareurl, url: t.audiodownload });
    }
  } catch (e) { console.warn(`  ! Jamendo (${genero}): ${e.message}`); }
}
let nuevas = 0;
for (let i = 0; i < pendientes.length; i += 4) {
  await Promise.all(pendientes.slice(i, i + 4).map(async ({ url, ...p }) => {
    try {
      const r = await fetch(url, { signal: AbortSignal.timeout(180000) });
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      fs.writeFileSync(path.join(DEST, `${p.id}.mp3`), Buffer.from(await r.arrayBuffer()));
      catalogo.push(p); nuevas++;
    } catch (e) { console.warn(`  ! No se pudo bajar «${p.titulo}» (${e.message})`); }
  }));
}
fs.writeFileSync(CAT, JSON.stringify(catalogo, null, 1));
console.log(`· Música de respaldo (Jamendo): ${catalogo.length} canciones, ${nuevas} nuevas`);
