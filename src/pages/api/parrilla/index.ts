// Parrilla semanal: lectura para todos; crear/editar/borrar solo administrador (lo controla el middleware)
import { seguro, json, error, cuerpo } from '../../../lib/http';
import { sql, uno, ejecutar } from '../../../lib/db';
import { SELECT_HORARIO, validar, idsDe } from '../../../lib/parrilla';

export const GET = seguro(async () => json({
  horarios: await sql(`${SELECT_HORARIO} ORDER BY h.dia, h.hora_ini`),
  conductores: (await sql<{ nombre: string }>('SELECT nombre FROM conductores ORDER BY nombre')).map((c) => c.nombre),
}));

export const POST = seguro(async ({ request }) => {
  const b = await cuerpo(request);
  const m = await validar(b);
  if (m) return error(409, m, 'Elige otro horario o ajusta el programa que se cruza.');
  const { programa, conductor } = await idsDe(b);
  const r = await ejecutar('INSERT INTO horarios (programa_id, dia, hora_ini, hora_fin, conductor_id) VALUES (?, ?, ?, ?, ?)', [programa, Number(b.dia), b.ini, b.fin, conductor]);
  return json(await uno(`${SELECT_HORARIO} WHERE h.id = ?`, [r.insertId]), 201);
});
