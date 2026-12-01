import { seguro, json, error, cuerpo } from '../../../lib/http';
import { ejecutar } from '../../../lib/db';
export const PATCH = seguro(async ({ params, request }) => {
  const { activa } = await cuerpo<{ activa?: boolean }>(request);
  const r = await ejecutar('UPDATE listas SET activa = ? WHERE id = ?', [activa ? 1 : 0, Number(params.id)]);
  return r.affectedRows ? json({ ok: true }) : error(404, 'No encontramos esa lista');
});
