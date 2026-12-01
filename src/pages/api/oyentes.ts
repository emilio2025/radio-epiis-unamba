// Estadísticas de audiencia: oyentes por hora (agregado), en vivo (latidos de /escuchar) y reparto por ciudad, dispositivo y canal
import { seguro, json, error } from '../../lib/http';
import { sql, uno } from '../../lib/db';
export const GET = seguro(async ({ url }) => {
  const rango = url.searchParams.get('rango') ?? 'hoy';
  let desde: string, hasta: string;
  const hoyPe = new Date(Date.now() - 5 * 3600e3).toISOString().slice(0, 10);
  const menos = (d: number) => new Date(Date.parse(hoyPe) - d * 86400e3).toISOString().slice(0, 10);
  if (rango === 'hoy') { desde = hoyPe; hasta = hoyPe; }
  else if (rango === '7d') { desde = menos(6); hasta = hoyPe; }
  else if (rango === '30d') { desde = menos(29); hasta = hoyPe; }
  else {
    desde = url.searchParams.get('desde') ?? ''; hasta = url.searchParams.get('hasta') ?? '';
    if (!/^\d{4}-\d\d-\d\d$/.test(desde) || !/^\d{4}-\d\d-\d\d$/.test(hasta)) return error(400, 'Elige las dos fechas del rango');
    if (hasta < desde) return error(400, 'La fecha «Hasta» es anterior a «Desde»', 'Elige una fecha igual o posterior.');
  }
  const R = [desde, hasta]; // en hora de Perú
  const WA = 'a.momento >= ? + INTERVAL 5 HOUR AND a.momento < ? + INTERVAL 29 HOUR';
  const WE = 'e.inicio >= ? + INTERVAL 5 HOUR AND e.inicio < ? + INTERVAL 29 HOUR';
  const t = Date.now();
  const porHora = await sql<{ h: number; oyentes: number }>(`SELECT HOUR(a.momento - INTERVAL 5 HOUR) AS h, ROUND(AVG(a.oyentes)) AS oyentes FROM audiencia_hora a WHERE ${WA} GROUP BY h ORDER BY h`, R);
  const pico = await uno<{ pico: number; hora: string; fecha: string }>(`SELECT a.pico, DATE_FORMAT(a.momento - INTERVAL 5 HOUR, '%H:%i') AS hora, DATE_FORMAT(a.momento - INTERVAL 5 HOUR, '%d/%m') AS fecha FROM audiencia_hora a WHERE ${WA} ORDER BY a.pico DESC LIMIT 1`, R);
  const prom = await uno<{ p: number }>(`SELECT ROUND(AVG(a.oyentes)) AS p FROM audiencia_hora a WHERE ${WA}`, R);
  const media = await uno<{ m: number }>(`SELECT ROUND(AVG(TIMESTAMPDIFF(SECOND, e.inicio, e.ultimo)) / 60) AS m FROM escuchas e WHERE ${WE}`, R);
  const reparto = async (col: string) => {
    const f = await sql<{ nombre: string; n: number }>(`SELECT e.${col} AS nombre, COUNT(*) AS n FROM escuchas e WHERE ${WE} GROUP BY e.${col} ORDER BY n DESC`, R);
    const tot = f.reduce((s, x) => s + x.n, 0) || 1;
    return f.map((x) => ({ nombre: x.nombre, pct: Math.round((x.n / tot) * 100) }));
  };
  const enVivo = (await uno<{ n: number }>('SELECT COUNT(*) AS n FROM escuchas WHERE ultimo > UTC_TIMESTAMP() - INTERVAL 60 SECOND'))!.n;
  const horas = Array.from({ length: 24 }, (_, h) => porHora.find((x) => x.h === h)?.oyentes ?? 0);
  return json({ desde, hasta, ahora: enVivo, pico: pico ?? null, promedio: prom?.p ?? 0, escucha_media: media?.m ?? 0, horas,
    ciudades: await reparto('ciudad'), dispositivos: await reparto('dispositivo'), canales: await reparto('canal'), ms: Date.now() - t });
});
