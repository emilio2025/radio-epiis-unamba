// Música de Jamendo (https://developer.jamendo.com): artistas independientes que publican con licencias
// Creative Commons. La radio pide canciones con voz EN ESPAÑOL, ordenadas por popularidad, de varios géneros;
// las baja, las etiqueta (ID3) y las sube a AzuraCast en la lista «EPIIS · <género>».
// Se guarda el crédito y la licencia de cada una en subidas/jamendo.json (obligatorio en CC BY).
import fs from 'node:fs';
import path from 'node:path';
import { uno, ejecutar } from './db';

const env = (k: string) => (import.meta.env?.[k] as string | undefined) ?? process.env[k];
export const jamendoConfigurado = () => !!env('JAMENDO_CLIENT_ID');

/** Género que verá la radio → etiquetas de Jamendo y cuántas canciones traer */
export const GENEROS_JAMENDO: [string, string, number][] = [
  ['Pop', 'pop', 12], ['Rock', 'rock', 10], ['Latina', 'latin', 8], ['Cumbia', 'cumbia', 8], ['Salsa', 'salsa', 6],
  ['Reggaetón', 'reggaeton', 6], ['Balada', 'ballad', 6], ['Reggae', 'reggae', 4], ['Hip hop', 'hiphop', 4], ['Electrónica', 'electronic', 4],
];
const sinEntidades = (t: string) => t.replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#0?39;|&apos;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>');
const NO = /\b(sex|porn|anal|fuck|puta|mierda|droga|coca[ií]na|marihuana)/i;

export type PistaJamendo = { id: string; titulo: string; artista: string; genero: string; duracion: number; licencia: string; url: string; fuente: string };

export async function buscarJamendo(): Promise<PistaJamendo[]> {
  const cid = env('JAMENDO_CLIENT_ID');
  if (!cid) throw new Error('Falta JAMENDO_CLIENT_ID en el archivo .env');
  const vistos = new Set<string>(), porArtista = new Map<string, number>(), out: PistaJamendo[] = [];
  for (const [genero, tag, cuantas] of GENEROS_JAMENDO) {
    const q = new URLSearchParams({ client_id: cid, format: 'json', limit: '60', lang: 'es', vocalinstrumental: 'vocal', tags: tag,
      boost: 'popularity_total', include: 'licenses', audiodlformat: 'mp32' });
    const r = await fetch(`${env('JAMENDO_API') ?? 'https://api.jamendo.com'}/v3.0/tracks/?${q}`, { signal: AbortSignal.timeout(20000) });
    const j = (await r.json()) as { headers: { status: string; error_message: string }; results: any[] };
    if (j.headers?.status !== 'success') throw new Error(`Jamendo: ${j.headers?.error_message || r.status}`);
    let n = 0;
    for (const t of j.results) {
      if (n >= cuantas) break;
      const artista = sinEntidades(String(t.artist_name)).trim(), titulo = sinEntidades(String(t.name)).replace(/\s*-\s*$/, '').trim();
      if (vistos.has(t.id) || !t.audiodownload_allowed || !t.audiodownload || NO.test(`${titulo} ${artista}`)) continue;
      if (t.duration < 100 || t.duration > 420 || (porArtista.get(artista) ?? 0) >= 2) continue;
      vistos.add(t.id); porArtista.set(artista, (porArtista.get(artista) ?? 0) + 1); n++;
      const cc = String(t.license_ccurl ?? '').match(/licenses\/([a-z-]+)\/([\d.]+)/);
      out.push({ id: `jamendo-${t.id}`, titulo: titulo.slice(0, 90), artista: artista.slice(0, 80), genero, duracion: Math.round(t.duration),
        licencia: cc ? `CC ${cc[1].toUpperCase()} ${cc[2]}` : 'Creative Commons', url: t.audiodownload, fuente: t.shareurl ?? `https://www.jamendo.com/track/${t.id}` });
    }
  }
  return out;
}

export async function bajarJamendo(p: PistaJamendo) {
  const destino = path.resolve('public', 'audio', 'jamendo', `${p.id}.mp3`);
  if (fs.existsSync(destino) && fs.statSync(destino).size > 50_000) return fs.readFileSync(destino);
  const r = await fetch(p.url, { signal: AbortSignal.timeout(120000) });
  if (!r.ok) throw new Error(`descarga HTTP ${r.status}`);
  const b = Buffer.from(await r.arrayBuffer());
  fs.mkdirSync(path.dirname(destino), { recursive: true });
  fs.writeFileSync(destino, b);
  return b;
}

/** Créditos de lo traído (se muestran en /azuracast y sirven para el informe) */
const CREDITOS = path.resolve('subidas', 'jamendo.json');
export function guardarCreditos(lista: PistaJamendo[]) {
  const ya: PistaJamendo[] = fs.existsSync(CREDITOS) ? JSON.parse(fs.readFileSync(CREDITOS, 'utf8')) : [];
  const ids = new Set(ya.map((x) => x.id));
  fs.mkdirSync(path.dirname(CREDITOS), { recursive: true });
  fs.writeFileSync(CREDITOS, JSON.stringify([...ya, ...lista.filter((x) => !ids.has(x.id))].map(({ url, ...r }) => r), null, 1));
}
export const creditosJamendo = (): Omit<PistaJamendo, 'url'>[] => (fs.existsSync(CREDITOS) ? JSON.parse(fs.readFileSync(CREDITOS, 'utf8')) : []);

/** Registra la canción en el catálogo de MySQL (motor propio, página Música, estadísticas) con su audio local */
export async function registrarJamendo(p: PistaJamendo) {
  const archivo = `jamendo/${p.id}.mp3`;
  if (await uno('SELECT id FROM audios WHERE archivo = ?', [archivo])) return;
  await ejecutar('INSERT IGNORE INTO generos (nombre) VALUES (?)', [p.genero]);
  const g = await uno<{ id: number }>('SELECT id FROM generos WHERE nombre = ?', [p.genero]);
  await ejecutar('INSERT IGNORE INTO artistas (nombre) VALUES (?)', [p.artista]);
  const a = await uno<{ id: number }>('SELECT id FROM artistas WHERE nombre = ?', [p.artista]);
  const au = await ejecutar('INSERT INTO audios (archivo, duracion_s, bpm, lufs) VALUES (?, ?, 0, -14)', [archivo, p.duracion]);
  const c = await ejecutar('INSERT INTO canciones (titulo, artista_id, genero_id, audio_id) VALUES (?, ?, ?, ?)', [p.titulo, a!.id, g!.id, au.insertId]);
  await ejecutar("INSERT IGNORE INTO listas (nombre, tono, hora_ini, hora_fin, activa) VALUES (?, 'violet', '00:00', '23:59:59', 1)", [`${p.genero} EPIIS`]);
  const l = await uno<{ id: number }>('SELECT id FROM listas WHERE nombre = ?', [`${p.genero} EPIIS`]);
  await ejecutar('INSERT IGNORE INTO lista_canciones (lista_id, cancion_id, orden) SELECT ?, ?, COALESCE(MAX(orden), 0) + 1 FROM lista_canciones WHERE lista_id = ?', [l!.id, c.insertId, l!.id]);
}
