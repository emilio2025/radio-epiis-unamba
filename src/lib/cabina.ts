// Datos de la Cabina leídos en el servidor (SSR): llegan ya pintados, sin esperar a otra petición.
import os from 'node:os';
import { sql, uno } from './db';
import { programaEn } from './radio';

const peru = () => new Date(Date.now() - 5 * 3600e3);
const minutos = (t: string) => { const [h, m] = t.split(':').map(Number); return h * 60 + m; };

export async function datosCabina() {
  const ahora = peru(), dia = (ahora.getUTCDay() + 6) % 7, min = ahora.getUTCHours() * 60 + ahora.getUTCMinutes();
  const programa = await programaEn(Date.now());
  const hoy = await sql<{ id: number; ini: string; fin: string; programa: string; conductor: string | null; lista: string | null }>(
    `SELECT h.id, TIME_FORMAT(h.hora_ini, '%H:%i') AS ini, TIME_FORMAT(h.hora_fin, '%H:%i') AS fin, p.nombre AS programa, c.nombre AS conductor, l.nombre AS lista
       FROM horarios h JOIN programas p ON p.id = h.programa_id LEFT JOIN conductores c ON c.id = h.conductor_id LEFT JOIN listas l ON l.id = p.lista_id
      WHERE h.dia = ? ORDER BY h.hora_ini`, [dia]);
  const siguiente = hoy.find((h) => minutos(h.ini) > min) ?? null;
  const agenda = hoy.filter((h) => minutos(h.fin) > min).slice(0, 4).map((h) => {
    const enCurso = minutos(h.ini) <= min, falta = minutos(h.ini) - min;
    return { ...h, quien: h.conductor ?? (h.lista ? 'AutoDJ' : 'Sin conductor'),
      estado: enCurso ? 'Al aire' : falta <= 60 ? `En ${falta} min` : 'Programado', tono: enCurso ? 'coral' : falta <= 60 ? 'amber' : h.conductor || h.lista ? 'mint' : 'amber' };
  });
  const pautas = await sql<{ id: number; nombre: string; tipo: string; dur: number; tarifa: number }>('SELECT id, nombre, tipo, duracion_s AS dur, tarifa FROM pautas ORDER BY id LIMIT 6');
  const mensajes = await sql<{ id: number; oyente: string; ciudad: string | null; canal: string; mensaje: string; cancion_id: number | null }>(
    "SELECT id, oyente, ciudad, canal, mensaje, cancion_id FROM pedidos WHERE estado = 'nuevo' ORDER BY creado DESC LIMIT 4");
  const nuevos = (await uno<{ n: number }>("SELECT COUNT(*) AS n FROM pedidos WHERE estado = 'nuevo'"))!.n;
  const inicioDia = new Date(Date.UTC(ahora.getUTCFullYear(), ahora.getUTCMonth(), ahora.getUTCDate(), 5)).toISOString().slice(0, 19).replace('T', ' ');
  const pub = (await uno<{ emitidas: number; soles: number; ultima: string | null; ultima_utc: string | null }>(
    `SELECT COUNT(*) AS emitidas, COALESCE(SUM(pa.tarifa), 0) AS soles, DATE_FORMAT(MAX(e.inicio) - INTERVAL 5 HOUR, '%H:%i') AS ultima, MAX(e.inicio) AS ultima_utc
       FROM emisiones e JOIN pautas pa ON pa.id = e.pauta_id WHERE e.tipo = 'pauta' AND e.inicio >= ?`, [inicioDia]))!;
  const proxTanda = pub.ultima_utc ? Date.parse(pub.ultima_utc.replace(' ', 'T') + 'Z') + 40 * 60e3 : Date.now() + 10 * 60e3;
  const servidor = {
    encendido: process.uptime(), carga: Math.min(100, Math.round((os.loadavg()[0] / os.cpus().length) * 100)),
    memoria: Math.round((1 - os.freemem() / os.totalmem()) * 100),
    canciones: (await uno<{ n: number }>('SELECT COUNT(*) AS n FROM canciones WHERE activa = 1'))!.n,
    emisiones: (await uno<{ n: number }>('SELECT COUNT(*) AS n FROM emisiones'))!.n,
    mysql: (await uno<{ v: string }>('SELECT VERSION() AS v'))!.v,
  };
  return {
    programa, siguiente, agenda, pautas, mensajes, nuevos, servidor,
    // segundos al aire del programa actual y hasta el siguiente cambio de programa (para las cuentas regresivas)
    alAire: programa ? Math.max(0, min * 60 + ahora.getUTCSeconds() - minutos(programa.hora_ini.slice(0, 5)) * 60) : 0,
    paraSiguiente: siguiente ? Math.max(0, minutos(siguiente.ini) * 60 - (min * 60 + ahora.getUTCSeconds())) : 0,
    publicidad: { emitidas: pub.emitidas, meta: 24, soles: Number(pub.soles), ultima: pub.ultima ?? '—', proxTanda },
  };
}
