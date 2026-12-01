// Biblioteca: paginación, búsqueda (título o artista) y filtro por género sobre las 1000 canciones
import { seguro, json, error, cuerpo } from '../../../lib/http';
import { sql, uno, ejecutar } from '../../../lib/db';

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

// Alta de canción (sube los metadatos; el audio se elige de los archivos disponibles del mismo género)
export const POST = seguro(async ({ request }) => {
  const b = await cuerpo<{ titulo?: string; artista?: string; genero?: string }>(request);
  const titulo = String(b.titulo ?? '').trim(), artista = String(b.artista ?? '').trim();
  if (!titulo || !artista) return error(400, 'Faltan el título o el artista', 'Los dos son necesarios para el registro de emisión.');
  const g = await uno<{ id: number }>('SELECT id FROM generos WHERE nombre = ?', [b.genero ?? 'Huayno']);
  if (!g) return error(400, 'Ese género no existe', 'Elige uno de la lista.');
  await ejecutar('INSERT IGNORE INTO artistas (nombre) VALUES (?)', [artista]);
  const a = await uno<{ id: number }>('SELECT id FROM artistas WHERE nombre = ?', [artista]);
  const au = await uno<{ audio_id: number }>('SELECT audio_id FROM canciones WHERE genero_id = ? ORDER BY RAND() LIMIT 1', [g.id]);
  const r = await ejecutar('INSERT INTO canciones (titulo, artista_id, genero_id, audio_id, anio) VALUES (?, ?, ?, ?, YEAR(CURDATE()))', [titulo, a!.id, g.id, au?.audio_id ?? 1]);
  return json({ id: r.insertId }, 201);
});
