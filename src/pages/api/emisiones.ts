// Registro de emisión: consulta paginada y exportación CSV (lo exige la normativa de radiodifusión y los anunciantes)
import { seguro, json } from '../../lib/http';
import { sql } from '../../lib/db';
export const GET = seguro(async ({ url }) => {
  const desde = url.searchParams.get('desde'), hasta = url.searchParams.get('hasta'), tipo = url.searchParams.get('tipo');
  const w: string[] = [], p: unknown[] = [];
  // Las fechas llegan en hora de Perú (UTC−5) y se guardan en UTC
  if (desde) { w.push('e.inicio >= ? + INTERVAL 5 HOUR'); p.push(desde); }
  if (hasta) { w.push('e.inicio < ? + INTERVAL 29 HOUR'); p.push(hasta); }
  if (tipo) { w.push('e.tipo = ?'); p.push(tipo); }
  const W = w.length ? `WHERE ${w.join(' AND ')}` : '';
  const SEL = `SELECT e.id, DATE_FORMAT(e.inicio - INTERVAL 5 HOUR, '%Y-%m-%d %H:%i:%s') AS hora, e.tipo, e.duracion_s,
      COALESCE(c.titulo, pa.nombre, pr.nombre) AS titulo, a.nombre AS artista, pr.nombre AS programa, u.nombre AS operador
    FROM emisiones e LEFT JOIN canciones c ON c.id = e.cancion_id LEFT JOIN artistas a ON a.id = c.artista_id
    LEFT JOIN pautas pa ON pa.id = e.pauta_id LEFT JOIN programas pr ON pr.id = e.programa_id LEFT JOIN usuarios u ON u.id = e.usuario_id ${W}`;
  if (url.searchParams.get('formato') === 'csv') {
    const filas = await sql<any>(`${SEL} ORDER BY e.inicio LIMIT 50000`, p);
    const esc = (v: unknown) => `"${String(v ?? '').replace(/"/g, '""')}"`;
    const csv = ['hora;tipo;titulo;artista;programa;operador;duracion_s', ...filas.map((f) => [f.hora, f.tipo, f.titulo, f.artista, f.programa, f.operador ?? 'AutoDJ', f.duracion_s].map(esc).join(';'))].join('\r\n');
    return new Response('﻿' + csv, { headers: { 'Content-Type': 'text/csv; charset=utf-8', 'Content-Disposition': `attachment; filename="registro-emision-${desde ?? 'todo'}.csv"` } });
  }
  const por = Math.min(100, Number(url.searchParams.get('por') ?? 30)), pagina = Math.max(1, Number(url.searchParams.get('pagina') ?? 1));
  const [{ total }] = await sql<{ total: number }>(`SELECT COUNT(*) AS total FROM emisiones e ${W}`, p);
  return json({ total, pagina, items: await sql(`${SEL} ORDER BY e.inicio DESC LIMIT ? OFFSET ?`, [...p, por, (pagina - 1) * por]) });
});
