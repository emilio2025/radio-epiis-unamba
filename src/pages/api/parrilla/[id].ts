import { seguro, json, error, cuerpo } from '../../../lib/http';
import { uno, ejecutar } from '../../../lib/db';
import { SELECT_HORARIO, validar, idsDe } from '../../../lib/parrilla';
export const PATCH = seguro(async ({ params, request }) => {
  const id = Number(params.id);
  const actual = await uno<any>(`${SELECT_HORARIO} WHERE h.id = ?`, [id]);
  if (!actual) return error(404, 'Ese programa ya no está en la parrilla', 'Recarga la parrilla para ver los cambios de otros usuarios.');
  const b = { ...actual, ...(await cuerpo(request)) };
  const m = await validar(b, id);
  if (m) return error(409, m, 'Lo dejé donde estaba. Suéltalo en un horario libre o acorta el otro programa.');
  const { programa, conductor } = await idsDe(b);
  await ejecutar('UPDATE horarios SET programa_id = ?, dia = ?, hora_ini = ?, hora_fin = ?, conductor_id = ? WHERE id = ?', [programa, Number(b.dia), b.ini, b.fin, conductor, id]);
  return json(await uno(`${SELECT_HORARIO} WHERE h.id = ?`, [id]));
});
export const DELETE = seguro(async ({ params }) => {
  const r = await ejecutar('DELETE FROM horarios WHERE id = ?', [Number(params.id)]);
  return r.affectedRows ? json({ ok: true }) : error(404, 'Ese programa ya no estaba en la parrilla');
});
