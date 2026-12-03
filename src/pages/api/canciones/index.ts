// Biblioteca: paginación, búsqueda (título o artista) y filtro por género sobre las 1000 canciones
import { seguro, json, error, cuerpo } from '../../../lib/http';
import { sql, uno, ejecutar } from '../../../lib/db';
import fs from 'node:fs';
import { azuraConfigurado, subirAzura } from '../../../lib/azuracast';
import path from 'node:path';

const ORDEN: Record<string, string> = { titulo: 'c.titulo', artista: 'a.nombre, c.titulo', recientes: 'c.id DESC', duracion: 'au.duracion_s DESC' };
export const GET = seguro(async ({ url }) => {
  const q = (url.searchParams.get('q') ?? '').trim().slice(0, 60);
  const genero = url.searchParams.get('genero') ?? '';
  const por = Math.min(100, Math.max(5, Number(url.searchParams.get('por') ?? 25)));
  const pagina = Math.max(1, Number(url.searchParams.get('pagina') ?? 1));
  const orden = ORDEN[url.searchParams.get('orden') ?? 'titulo'] ?? ORDEN.titulo;
  const donde = ['c.activa = 1'], p: unknown[] = [];
  if (q) { donde.push('(c.titulo LIKE ? OR a.nombre LIKE ?)'); p.push(`%${q}%`, `%${q}%`); }
  if (genero && genero !== 'Todo') { donde.push('g.nombre = ?'); p.push(genero); }
  else if (!q) donde.push("g.nombre <> 'Jingles'"); // los jingles de la emisora salen con su filtro o al buscarlos
  const W = `FROM canciones c JOIN artistas a ON a.id = c.artista_id JOIN generos g ON g.id = c.genero_id JOIN audios au ON au.id = c.audio_id WHERE ${donde.join(' AND ')}`;
  const t = Date.now();
  const [{ total }] = await sql<{ total: number }>(`SELECT COUNT(*) AS total ${W}`, p);
  const items = await sql(`SELECT c.id, c.titulo, a.nombre AS artista, g.nombre AS genero, g.tono, au.duracion_s AS duracion, au.bpm, au.lufs, c.intro_s, c.anio, au.archivo AS audio
    ${W} ORDER BY ${orden} LIMIT ? OFFSET ?`, [...p, por, (pagina - 1) * por]);
  return json({ total, pagina, por, paginas: Math.max(1, Math.ceil(total / por)), items, ms: Date.now() - t });
});

// Alta de canción. Con «archivo» (subido antes a /api/archivo) queda con su propio audio y su duración real;
// se agrega a las listas que ya tienen canciones de su género (así el AutoDJ la toca) y se anota en
// subidas/catalogo.json para que sobreviva si se reinstala la base.
export const POST = seguro(async ({ request }) => {
  const b = await cuerpo<{ titulo?: string; artista?: string; genero?: string; archivo?: string; duracion?: number; anio?: number }>(request);
  const titulo = String(b.titulo ?? '').trim().slice(0, 90), artista = String(b.artista ?? '').trim().slice(0, 80);
  if (!titulo || !artista) return error(400, 'Faltan el título o el artista', 'Los dos son necesarios para el registro de emisión.');
  const g = await uno<{ id: number }>('SELECT id FROM generos WHERE nombre = ?', [b.genero ?? 'Huayno']);
  if (!g) return error(400, 'Ese género no existe', 'Elige uno de la lista.');
  await ejecutar('INSERT IGNORE INTO artistas (nombre) VALUES (?)', [artista]);
  const a = await uno<{ id: number }>('SELECT id FROM artistas WHERE nombre = ?', [artista]);
  let audioId: number;
  const archivo = String(b.archivo ?? '');
  if (archivo) {
    if (!/^subidas\/[a-z0-9-]+\.(mp3|ogg|m4a|wav|flac)$/.test(archivo) || !fs.existsSync(path.resolve(archivo))) return error(400, 'No encuentro el archivo subido', 'Vuelve a elegir la canción.');
    const dur = Math.round(Number(b.duracion));
    if (!(dur >= 20 && dur <= 1800)) return error(400, 'No se pudo leer la duración de la canción', 'Prueba con otro archivo (MP3 de preferencia).');
    audioId = (await ejecutar('INSERT INTO audios (archivo, duracion_s, bpm, lufs) VALUES (?, ?, 0, -14)', [archivo, dur])).insertId;
  } else {
    audioId = (await uno<{ audio_id: number }>('SELECT audio_id FROM canciones WHERE genero_id = ? ORDER BY RAND() LIMIT 1', [g.id]))?.audio_id ?? 1;
  }
  const anio = Number(b.anio) >= 1900 && Number(b.anio) <= 2100 ? Number(b.anio) : new Date().getFullYear();
  const r = await ejecutar('INSERT INTO canciones (titulo, artista_id, genero_id, audio_id, anio) VALUES (?, ?, ?, ?, ?)', [titulo, a!.id, g.id, audioId, anio]);
  let listas = 0;
  if (archivo) {
    const ls = await sql<{ lista_id: number; orden: number }>(
      `SELECT lc.lista_id, MAX(lc.orden) AS orden FROM lista_canciones lc JOIN canciones c ON c.id = lc.cancion_id WHERE c.genero_id = ? GROUP BY lc.lista_id`, [g.id]);
    for (const l of ls) await ejecutar('INSERT IGNORE INTO lista_canciones (lista_id, cancion_id, orden) VALUES (?, ?, ?)', [l.lista_id, r.insertId, l.orden + 1]);
    listas = ls.length;
    const cat = path.resolve('subidas', 'catalogo.json');
    const previo = fs.existsSync(cat) ? JSON.parse(fs.readFileSync(cat, 'utf8')) : [];
    previo.push({ archivo, titulo, artista, genero: b.genero, duracion: Math.round(Number(b.duracion)), anio });
    fs.writeFileSync(cat, JSON.stringify(previo, null, 1));
  }
  // Con AzuraCast conectado, la canción también se sube a su biblioteca y a su lista del género
  let azuracast: boolean | string = false;
  if (archivo && azuraConfigurado()) {
    try { await subirAzura(path.basename(archivo), fs.readFileSync(path.resolve(archivo)), { titulo, artista, genero: b.genero ?? 'Huayno' }); azuracast = true; }
    catch (e) { azuracast = (e as Error).message; }
  }
  return json({ id: r.insertId, listas, azuracast }, 201);
});
