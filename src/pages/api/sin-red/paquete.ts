// Canciones para escuchar SIN CONEXIÓN: el oyente las guarda en su equipo (el service worker las conserva)
// y el reproductor las toca cuando no hay red. Solo música real (Jamendo o subidas), variada por género.
import { seguro, json } from '../../../lib/http';
import { sql } from '../../../lib/db';
import { audioDisponible } from '../../../lib/audios';

export const GET = seguro(async ({ url }) => {
  const n = Math.min(20, Math.max(3, Number(url.searchParams.get('n')) || 10));
  const filas = await sql<{ id: number; titulo: string; artista: string; genero: string; tono: string; audio: string; duracion: number }>(
    `SELECT c.id, c.titulo, a.nombre AS artista, g.nombre AS genero, g.tono, au.archivo AS audio, au.duracion_s AS duracion
       FROM canciones c JOIN artistas a ON a.id = c.artista_id JOIN generos g ON g.id = c.genero_id JOIN audios au ON au.id = c.audio_id
      WHERE c.activa = 1 AND (au.archivo LIKE 'jamendo/%' OR au.archivo LIKE 'subidas/%')
      ORDER BY RAND() LIMIT 300`).then((l) => l.filter((f) => audioDisponible(f.audio)).slice(0, 80));
  // Variedad: una por género por vuelta
  const porGenero = new Map<string, typeof filas>();
  for (const f of filas) porGenero.set(f.genero, [...(porGenero.get(f.genero) ?? []), f]);
  const out: typeof filas = [];
  while (out.length < n && [...porGenero.values()].some((l) => l.length)) for (const l of porGenero.values()) { const f = l.shift(); if (f && out.length < n) out.push(f); }
  return json(out, 200, { 'Cache-Control': 'no-store' });
});
