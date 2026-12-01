import { seguro, json } from '../../lib/http';
import { sql } from '../../lib/db';
export const GET = seguro(async () => json(await sql(
  'SELECT g.id, g.nombre, g.tono, COUNT(c.id) AS canciones FROM generos g LEFT JOIN canciones c ON c.genero_id = g.id AND c.activa = 1 GROUP BY g.id ORDER BY g.id'), 200, { 'Cache-Control': 'max-age=60' }));
