// Perfiles de ecualización: guardados en MySQL; «al_aire» marca el que escuchan los oyentes
import { seguro, json, error, cuerpo } from '../../lib/http';
import { sql, ejecutar } from '../../lib/db';
export const GET = seguro(async () => json(await sql('SELECT id, nombre, bandas, al_aire FROM perfiles_eq ORDER BY id')));
export const POST = seguro(async ({ request, locals }) => {
  const b = await cuerpo<{ nombre?: string; bandas?: unknown; al_aire?: boolean }>(request);
  if (!Array.isArray(b.bandas) || b.bandas.length !== 5) return error(400, 'El perfil necesita las 5 bandas');
  if (b.al_aire) await ejecutar('UPDATE perfiles_eq SET al_aire = 0');
  const r = await ejecutar('INSERT INTO perfiles_eq (nombre, bandas, al_aire, usuario_id) VALUES (?, ?, ?, ?)', [String(b.nombre ?? 'Al aire').slice(0, 40), JSON.stringify(b.bandas), b.al_aire ? 1 : 0, locals.usuario.id]);
  return json({ id: r.insertId }, 201);
});
