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

const UA = 'RadioSolAndino/2.0 (proyecto academico UNAMBA IHC; https://github.com/emilio2025/radio-sol-andino) node-fetch';
const dormir = (ms) => new Promise((r) => setTimeout(r, ms));
// Una canción a la vez, con pausa entre cada una. Si Wikimedia responde 429 (demasiadas peticiones)
// se espera lo que pida (Retry-After) o cada vez más (5 s, 15 s, 30 s, 60 s) y se reintenta.
async function bajar(m, destino) {
  const esperas = [5, 15, 30, 60];
  for (let intento = 0; ; intento++) {
    const r = await fetch(m.url, { headers: { 'User-Agent': UA, 'Api-User-Agent': UA }, signal: AbortSignal.timeout(180_000) });
    if (r.ok) { fs.writeFileSync(destino, Buffer.from(await r.arrayBuffer())); return; }
    if ((r.status === 429 || r.status >= 500) && intento < esperas.length) {
      const pide = Number(r.headers.get('retry-after'));
      const s = Math.min(120, pide > 0 ? pide : esperas[intento]);
      console.log(`  … Wikimedia pide esperar (${r.status}): reintento de «${m.titulo}» en ${s} s`);
      await dormir(s * 1000);
      continue;
    }
    throw new Error(`HTTP ${r.status}`);
  }
}

let nuevas = 0, fallos = 0;
const faltan = lista.filter((m) => { const d = path.join(DEST, `${m.id}.mp3`); return !(fs.existsSync(d) && fs.statSync(d).size > 50_000); });
if (faltan.length) console.log(`· Bajando ${faltan.length} canciones legales de Wikimedia Commons (una por una, puede tardar unos minutos)…`);
for (const m of faltan) {
  try { await bajar(m, path.join(DEST, `${m.id}.mp3`)); nuevas++; console.log(`  ✓ ${m.titulo}`); }
  catch (e) { fallos++; console.warn(`  ! No se pudo bajar «${m.titulo}» (${e.message})`); }
  await dormir(2500);
}
const hay = lista.filter((m) => fs.existsSync(path.join(DEST, `${m.id}.mp3`))).length;
console.log(`· Música real (Wikimedia Commons): ${hay}/${lista.length} canciones${nuevas ? `, ${nuevas} descargadas ahora` : ''}${fallos ? ` · ${fallos} no se bajaron: vuelve a ejecutar instalar.bat más tarde` : ''}`);
