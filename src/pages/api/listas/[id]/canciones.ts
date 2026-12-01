// Orden de una lista: ver, añadir al final, reordenar (arrastrar) y quitar
import { seguro, json, error, cuerpo } from '../../../../lib/http';
import { sql, uno, ejecutar, pool } from '../../../../lib/db';
export const GET = seguro(async ({ params }) => json(await sql(
  `SELECT c.id, c.titulo, a.nombre AS artista, au.duracion_s AS duracion, lc.orden FROM lista_canciones lc
     JOIN canciones c ON c.id = lc.cancion_id JOIN artistas a ON a.id = c.artista_id JOIN audios au ON au.id = c.audio_id
    WHERE lc.lista_id = ? ORDER BY lc.orden LIMIT 200`, [Number(params.id)])));
export const POST = seguro(async ({ params, request }) => {
  const { cancion_id } = await cuerpo<{ cancion_id?: number }>(request), l = Number(params.id);
  const ya = await uno('SELECT 1 FROM lista_canciones WHERE lista_id = ? AND cancion_id = ?', [l, Number(cancion_id)]);
  if (ya) return error(409, 'Esa canción ya está en la lista');
  await ejecutar('INSERT INTO lista_canciones (lista_id, cancion_id, orden) SELECT ?, ?, COALESCE(MAX(orden), 0) + 1 FROM lista_canciones WHERE lista_id = ?', [l, Number(cancion_id), l]);
  return json({ ok: true }, 201);
});
export const PUT = seguro(async ({ params, request }) => {
  const { ids = [] } = await cuerpo<{ ids?: number[] }>(request), l = Number(params.id);
  const c = await pool.getConnection();
  try {
    await c.beginTransaction();
    for (let i = 0; i < ids.length; i++) await c.query('UPDATE lista_canciones SET orden = ? WHERE lista_id = ? AND cancion_id = ?', [i + 1, l, Number(ids[i])]);
    await c.commit();
  } catch (e) { await c.rollback(); throw e; } finally { c.release(); }
  return json({ ok: true });
});
export const DELETE = seguro(async ({ params, url }) => {
  await ejecutar('DELETE FROM lista_canciones WHERE lista_id = ? AND cancion_id = ?', [Number(params.id), Number(url.searchParams.get('cancion_id'))]);
  return json({ ok: true });
});
