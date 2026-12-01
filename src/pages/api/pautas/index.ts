import { seguro, json } from '../../../lib/http';
import { sql, uno } from '../../../lib/db';
export const GET = seguro(async () => {
  const pautas = await sql(`SELECT p.id, p.nombre, p.tipo, p.duracion_s AS dur, p.tarifa FROM pautas p ORDER BY p.id LIMIT 12`);
  const hoy = await uno(`SELECT COUNT(*) AS emitidas, COALESCE(SUM(pa.tarifa), 0) AS soles, DATE_FORMAT(MAX(e.inicio) - INTERVAL 5 HOUR, '%H:%i') AS ultima
      FROM emisiones e JOIN pautas pa ON pa.id = e.pauta_id WHERE e.tipo = 'pauta' AND e.inicio >= (UTC_DATE() + INTERVAL 5 HOUR) - INTERVAL (HOUR(UTC_TIMESTAMP()) < 5) DAY`);
  return json({ pautas, hoy });
});
