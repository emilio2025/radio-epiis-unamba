// Descarga la música real y legal de database/musica_libre.json (Wikimedia Commons: dominio público y
// Creative Commons) a public/audio/libre/. Se ejecuta antes de construir la app (npm run build), así
// Railway y la laptop de la docente la bajan solos. Si no hay internet, la radio igual funciona con lo demás.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const DIR = path.dirname(fileURLToPath(import.meta.url));
const DEST = path.join(DIR, '..', 'public', 'audio', 'libre');
const lista = JSON.parse(fs.readFileSync(path.join(DIR, 'musica_libre.json'), 'utf8'));
fs.mkdirSync(DEST, { recursive: true });

let nuevas = 0, fallos = 0;
await Promise.all(lista.map(async (m, i) => {
  const destino = path.join(DEST, `${m.id}.mp3`);
  if (fs.existsSync(destino) && fs.statSync(destino).size > 50_000) return;
  await new Promise((r) => setTimeout(r, i * 250)); // sin apuro: Wikimedia pide no saturar
  try {
    const r = await fetch(m.url, { headers: { 'User-Agent': 'RadioSolAndino/2.0 (proyecto UNAMBA IHC; github.com/emilio2025/radio-sol-andino)' }, signal: AbortSignal.timeout(120_000) });
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    fs.writeFileSync(destino, Buffer.from(await r.arrayBuffer()));
    nuevas++;
  } catch (e) { fallos++; console.warn(`  ! No se pudo bajar «${m.titulo}» (${e.message})`); }
}));
const hay = lista.filter((m) => fs.existsSync(path.join(DEST, `${m.id}.mp3`))).length;
console.log(`· Música real (Wikimedia Commons): ${hay}/${lista.length} canciones${nuevas ? `, ${nuevas} descargadas ahora` : ''}${fallos ? ` · ${fallos} sin internet, se reintentará la próxima vez` : ''}`);
