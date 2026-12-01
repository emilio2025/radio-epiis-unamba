// El operador adelanta una canción: entra antes que lo elegido por el AutoDJ
import { seguro, json, error, cuerpo } from '../../../lib/http';
import { encolar, ahora } from '../../../lib/radio';
import { uno } from '../../../lib/db';
export const POST = seguro(async ({ request }) => {
  const { cancion_id } = await cuerpo<{ cancion_id?: number }>(request);
  const c = await uno('SELECT id FROM canciones WHERE id = ? AND activa = 1', [Number(cancion_id)]);
  if (!c) return error(404, 'No encontramos esa canción', 'Puede que la hayan quitado de la biblioteca.');
  await encolar(Number(cancion_id), 'operador');
  return json(await ahora());
});
