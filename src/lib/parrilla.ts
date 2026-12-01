// Reglas de la parrilla compartidas por la API
import { uno, ejecutar } from './db';

export const SELECT_HORARIO = `SELECT h.id, h.dia, TIME_FORMAT(h.hora_ini, '%H:%i') AS ini, TIME_FORMAT(h.hora_fin, '%H:%i') AS fin,
    p.id AS programa_id, p.nombre AS programa, p.tipo, p.tono, c.nombre AS conductor, l.nombre AS lista
   FROM horarios h JOIN programas p ON p.id = h.programa_id LEFT JOIN conductores c ON c.id = h.conductor_id LEFT JOIN listas l ON l.id = p.lista_id`;

/** Valida datos y que no se cruce con otro programa el mismo día. Devuelve un mensaje humano si algo falla. */
export async function validar(b: any, ignorar = 0): Promise<string | null> {
  const dia = Number(b.dia), ini = String(b.ini ?? ''), fin = String(b.fin ?? '');
  if (!String(b.programa ?? '').trim()) return 'Falta el nombre del programa';
  if (!(dia >= 0 && dia <= 6)) return 'Elige un día de la semana';
  if (!/^\d\d:\d\d$/.test(ini) || !/^\d\d:\d\d$/.test(fin)) return 'Revisa las horas de inicio y fin';
  if (fin <= ini) return `El programa terminaría antes de empezar (${ini} → ${fin})`;
  const choca = await uno<{ programa: string; ini: string; fin: string }>(
    `SELECT p.nombre AS programa, TIME_FORMAT(h.hora_ini, '%H:%i') AS ini, TIME_FORMAT(h.hora_fin, '%H:%i') AS fin FROM horarios h JOIN programas p ON p.id = h.programa_id
      WHERE h.dia = ? AND h.id <> ? AND h.hora_ini < ? AND h.hora_fin > ? LIMIT 1`, [dia, ignorar, fin, ini]);
  return choca ? `Se cruzaría con «${choca.programa}» (${choca.ini} – ${choca.fin})` : null;
}
// Color del bloque según el tipo de programa (los mismos tokens de la interfaz)
const TONO_TIPO: Record<string, string> = { Magazine: 'aqua', Noticias: 'amber', 'Música': 'mint', 'En vivo': 'coral', Deportes: 'violet', Especial: 'amber' };
export async function idsDe(b: any) {
  const nombre = String(b.programa).trim().slice(0, 60);
  let p = await uno<{ id: number }>('SELECT id FROM programas WHERE nombre = ?', [nombre]);
  const tono = TONO_TIPO[String(b.tipo)] ?? 'aqua';
  if (!p) p = { id: (await ejecutar('INSERT INTO programas (nombre, tipo, tono) VALUES (?, ?, ?)', [nombre, String(b.tipo ?? 'Magazine').slice(0, 20), tono])).insertId };
  else if (b.tipo) await ejecutar('UPDATE programas SET tipo = ? WHERE id = ?', [String(b.tipo).slice(0, 20), p.id]);
  let conductor: number | null = null;
  const nc = String(b.conductor ?? '').trim();
  if (nc && nc !== 'AutoDJ') {
    await ejecutar('INSERT IGNORE INTO conductores (nombre) VALUES (?)', [nc.slice(0, 60)]);
    conductor = (await uno<{ id: number }>('SELECT id FROM conductores WHERE nombre = ?', [nc.slice(0, 60)]))!.id;
  }
  return { programa: p.id, conductor };
}

