// Editar metadatos (operador o administrador) y quitar de la biblioteca (solo administrador, borrado lógico)
import { seguro, json, error, cuerpo } from '../../../lib/http';
import { uno, ejecutar } from '../../../lib/db';
export const PATCH = seguro(async ({ params, request }) => {
  const id = Number(params.id), b = await cuerpo<{ titulo?: string; artista?: string; genero?: string }>(request);
  const c = await uno('SELECT id FROM canciones WHERE id = ? AND activa = 1', [id]);
  if (!c) return error(404, 'No encontramos esa canción', 'Puede que otra persona la haya quitado. Recarga la lista.');
  if (b.titulo !== undefined) { const t = String(b.titulo).trim(); if (!t) return error(400, 'Falta el título de la canción'); await ejecutar('UPDATE canciones SET titulo = ? WHERE id = ?', [t.slice(0, 90), id]); }
  if (b.artista !== undefined) {
    const n = String(b.artista).trim(); if (!n) return error(400, 'Falta el artista');
    await ejecutar('INSERT IGNORE INTO artistas (nombre) VALUES (?)', [n.slice(0, 80)]);
    await ejecutar('UPDATE canciones SET artista_id = (SELECT id FROM artistas WHERE nombre = ?) WHERE id = ?', [n.slice(0, 80), id]);
  }
  if (b.genero) {
    const g = await uno<{ id: number }>('SELECT id FROM generos WHERE nombre = ?', [b.genero]);
    if (!g) return error(400, 'Ese género no existe'); await ejecutar('UPDATE canciones SET genero_id = ? WHERE id = ?', [g.id, id]);
  }
  return json(await uno('SELECT c.id, c.titulo, a.nombre AS artista, g.nombre AS genero FROM canciones c JOIN artistas a ON a.id = c.artista_id JOIN generos g ON g.id = c.genero_id WHERE c.id = ?', [id]));
});
export const DELETE = seguro(async ({ params }) => {
  const r = await ejecutar('UPDATE canciones SET activa = 0 WHERE id = ? AND activa = 1', [Number(params.id)]);
  if (!r.affectedRows) return error(404, 'Esa canción ya no está en la biblioteca');
  await ejecutar('DELETE FROM cola WHERE cancion_id = ?', [Number(params.id)]);
  return json({ ok: true });
});
// Restaurar (deshacer el borrado)
export const PUT = seguro(async ({ params }) => { await ejecutar('UPDATE canciones SET activa = 1 WHERE id = ?', [Number(params.id)]); return json({ ok: true }); });
