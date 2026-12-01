import { seguro, json, error, cuerpo } from '../../../lib/http';
import { sql, ejecutar } from '../../../lib/db';
export const GET = seguro(async () => json(await sql(
  `SELECT l.id, l.nombre, l.tono, TIME_FORMAT(l.hora_ini, '%H:%i') AS ini, TIME_FORMAT(l.hora_fin, '%H:%i') AS fin, l.activa, COUNT(lc.cancion_id) AS canciones
     FROM listas l LEFT JOIN lista_canciones lc ON lc.lista_id = l.id GROUP BY l.id ORDER BY l.hora_ini`)));
export const POST = seguro(async ({ request }) => {
  const b = await cuerpo<{ nombre?: string; ini?: string; fin?: string }>(request);
  const nombre = String(b.nombre ?? '').trim();
  if (!nombre) return error(400, 'Ponle un nombre a la lista');
  try {
    const r = await ejecutar('INSERT INTO listas (nombre, hora_ini, hora_fin, activa) VALUES (?, ?, ?, 0)', [nombre.slice(0, 60), b.ini ?? '00:00', b.fin ?? '23:59']);
    return json({ id: r.insertId }, 201);
  } catch (e: any) { if (e.code === 'ER_DUP_ENTRY') return error(409, `Ya existe una lista llamada «${nombre}»`, 'Usa otro nombre o abre la existente.'); throw e; }
});
