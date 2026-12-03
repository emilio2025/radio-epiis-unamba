// AutoDJ de Radio Sol Andino: decide qué suena y desde qué segundo, igual para todos los oyentes.
//  · estado_radio guarda la canción actual y su hora de inicio (UTC, con milisegundos).
//  · La cola siempre tiene 3 canciones por delante (así la cabina puede mostrar «lo que viene» sin adivinar).
//  · Cada canción que empieza se anota en emisiones (registro de emisión real).
//  · La lista que se usa depende del programa de la parrilla que está al aire (hora de Perú, UTC−5).
import { sql, uno, ejecutar, pool } from './db';

export type Pista = { id: number; titulo: string; artista: string; genero: string; tono: string; audio: string; duracion: number };
const PISTA = `SELECT c.id, c.titulo, a.nombre AS artista, g.nombre AS genero, g.tono, c.anio, au.archivo AS audio, au.duracion_s AS duracion
                 FROM canciones c JOIN artistas a ON a.id = c.artista_id JOIN generos g ON g.id = c.genero_id JOIN audios au ON au.id = c.audio_id`;
const aUTC = (ms: number) => new Date(ms).toISOString().slice(0, 23).replace('T', ' ');
const deUTC = (s: string) => Date.parse(s.replace(' ', 'T') + 'Z');
const peru = (ms: number) => new Date(ms - 5 * 3600e3);

/** Programa de la parrilla al aire en un instante (o null si no hay nada programado). */
export async function programaEn(ms: number) {
  const l = peru(ms), dia = (l.getUTCDay() + 6) % 7, hora = l.toISOString().slice(11, 19);
  return (await uno<{ horario_id: number; programa_id: number; nombre: string; tipo: string; lista_id: number | null; conductor: string | null; hora_ini: string; hora_fin: string }>(
    `SELECT h.id AS horario_id, p.id AS programa_id, p.nombre, p.tipo, p.lista_id, c.nombre AS conductor, h.hora_ini, h.hora_fin
       FROM horarios h JOIN programas p ON p.id = h.programa_id LEFT JOIN conductores c ON c.id = h.conductor_id
      WHERE h.dia = ? AND h.hora_ini <= ? AND h.hora_fin > ? ORDER BY h.hora_ini DESC LIMIT 1`, [dia, hora, hora])) ?? null;
}

async function elegir(ms: number, excluir: number[]): Promise<number> {
  const prog = await programaEn(ms);
  const listaId = prog?.lista_id ?? (await uno<{ id: number }>('SELECT id FROM listas WHERE activa = 1 ORDER BY id LIMIT 1'))?.id;
  const recientes = (await sql<{ cancion_id: number }>("SELECT cancion_id FROM emisiones WHERE tipo = 'cancion' AND cancion_id IS NOT NULL ORDER BY id DESC LIMIT 15")).map((r) => r.cancion_id);
  const fuera = [...new Set([...excluir, ...recientes, 0])];
  // Música real primero (grabaciones de dominio público / Creative Commons y canciones subidas en la laptop):
  // 85 % de los turnos, preferentemente del mismo género que la lista del programa al aire
  if (Math.random() < 0.85) {
    const real = await uno<{ id: number }>(
      `SELECT c.id FROM canciones c JOIN audios au ON au.id = c.audio_id
        WHERE c.activa = 1 AND (au.archivo LIKE 'libre/%' OR au.archivo LIKE 'subidas/%') AND c.id NOT IN (?)
        ORDER BY c.genero_id IN (SELECT x.genero_id FROM lista_canciones lc JOIN canciones x ON x.id = lc.cancion_id WHERE lc.lista_id = ?) DESC, RAND() LIMIT 1`,
      [fuera, listaId ?? 0]);
    if (real) return real.id;
  }
  const r = await uno<{ id: number }>(
    `SELECT c.id FROM lista_canciones lc JOIN canciones c ON c.id = lc.cancion_id
      WHERE lc.lista_id = ? AND c.activa = 1 AND c.genero_id <> (SELECT id FROM generos WHERE nombre = 'Jingles') AND c.id NOT IN (?)
      ORDER BY RAND() LIMIT 1`, [listaId ?? 0, fuera]);
  if (r) return r.id;
  return (await uno<{ id: number }>("SELECT c.id FROM canciones c JOIN generos g ON g.id = c.genero_id WHERE c.activa = 1 AND g.nombre <> 'Jingles' ORDER BY RAND() LIMIT 1"))!.id;
}

async function rellenarCola(desdeMs: number) {
  const cola = await sql<{ cancion_id: number }>('SELECT cancion_id FROM cola ORDER BY id');
  const actual = await uno<{ cancion_id: number }>('SELECT cancion_id FROM estado_radio WHERE id = 1');
  const usados = [actual?.cancion_id ?? 0, ...cola.map((c) => c.cancion_id)];
  for (let i = cola.length; i < 3; i++) {
    const id = await elegir(desdeMs + i * 150e3, usados);
    usados.push(id);
    await ejecutar("INSERT INTO cola (cancion_id, origen) VALUES (?, 'autodj')", [id]);
  }
}

async function empezar(cancionId: number, inicioMs: number, usuarioId: number | null = null) {
  const prog = await programaEn(inicioMs);
  const d = await uno<{ duracion: number }>('SELECT au.duracion_s AS duracion FROM canciones c JOIN audios au ON au.id = c.audio_id WHERE c.id = ?', [cancionId]);
  await ejecutar('UPDATE estado_radio SET cancion_id = ?, inicio = ?, lista_id = ?, en_silencio = 0 WHERE id = 1', [cancionId, aUTC(inicioMs), prog?.lista_id ?? null]);
  await ejecutar("INSERT INTO emisiones (tipo, cancion_id, programa_id, usuario_id, inicio, duracion_s) VALUES ('cancion', ?, ?, ?, ?, ?)",
    [cancionId, prog?.programa_id ?? null, usuarioId, aUTC(inicioMs).slice(0, 19), d?.duracion ?? 0]);
}

async function sacarDeCola(ms: number) {
  const s = await uno<{ id: number; cancion_id: number; pedido_id: number | null }>('SELECT id, cancion_id, pedido_id FROM cola ORDER BY id LIMIT 1');
  if (!s) return elegir(ms, []);
  await ejecutar('DELETE FROM cola WHERE id = ?', [s.id]);
  return s.cancion_id;
}

// Un solo avance a la vez dentro del proceso (evita que dos peticiones simultáneas salten dos canciones)
let enCurso: Promise<void> | null = null;
export function avanzar() {
  enCurso ??= (async () => {
    try {
      const ahora = Date.now();
      let e = await uno<{ cancion_id: number | null; inicio: string; duracion: number | null }>(
        'SELECT e.cancion_id, e.inicio, au.duracion_s AS duracion FROM estado_radio e LEFT JOIN canciones c ON c.id = e.cancion_id LEFT JOIN audios au ON au.id = c.audio_id WHERE e.id = 1');
      if (!e) { await ejecutar('INSERT INTO estado_radio (id, inicio) VALUES (1, ?)', [aUTC(ahora)]); e = { cancion_id: null, inicio: aUTC(ahora), duracion: 0 }; }
      let ini = deUTC(e.inicio), dur = (e.duracion ?? 0) * 1000;
      // Si el servidor estuvo apagado mucho tiempo, no se reconstruye todo: la radio retoma ahora
      if (!e.cancion_id || ahora - (ini + dur) > 6 * 3600e3) {
        await empezar(await sacarDeCola(ahora), ahora);
      } else {
        for (let n = 0; ini + dur <= ahora && n < 300; n++) {
          ini += dur;
          const id = await sacarDeCola(ini);
          await empezar(id, ini);
          dur = ((await uno<{ d: number }>('SELECT au.duracion_s AS d FROM canciones c JOIN audios au ON au.id = c.audio_id WHERE c.id = ?', [id]))?.d ?? 120) * 1000;
        }
      }
      await rellenarCola(ahora);
    } finally { enCurso = null; }
  })();
  return enCurso;
}

/** Lo que está sonando: pista, segundo exacto, lo que viene, programa al aire y oyentes conectados. */
export async function ahora() {
  await avanzar();
  const e = await uno<{ cancion_id: number; inicio: string; en_silencio: number; lista: string | null }>(
    'SELECT e.cancion_id, e.inicio, e.en_silencio, l.nombre AS lista FROM estado_radio e LEFT JOIN listas l ON l.id = e.lista_id WHERE e.id = 1');
  const actual = (await uno<Pista>(`${PISTA} WHERE c.id = ?`, [e!.cancion_id]))!;
  const siguientes = await sql<Pista & { origen: string }>(`${PISTA} JOIN cola q ON q.cancion_id = c.id ORDER BY q.id`);
  // «Sonó hace poco»: las últimas canciones emitidas antes de la actual
  const anteriores = (await sql<Pista & { inicio_e: string }>(
    `${PISTA.replace('au.duracion_s AS duracion', 'au.duracion_s AS duracion, e.inicio AS inicio_e')} JOIN (SELECT cancion_id, inicio FROM emisiones WHERE tipo = 'cancion' AND cancion_id IS NOT NULL ORDER BY id DESC LIMIT 7) e ON e.cancion_id = c.id ORDER BY e.inicio DESC`))
    .filter((p, i) => !(i === 0 && p.id === e!.cancion_id)).slice(0, 6).map(({ inicio_e, ...p }) => ({ ...p, sono: deUTC(inicio_e) }));
  const ms = Date.now();
  const prog = await programaEn(ms);
  const proximo = await programaEn(ms + ((prog ? Date.parse(`1970-01-01T${prog.hora_fin}Z`) - Date.parse(`1970-01-01T${peru(ms).toISOString().slice(11, 19)}Z`) : 0) + 1000));
  const oyentes = (await uno<{ n: number }>('SELECT COUNT(*) AS n FROM escuchas WHERE ultimo > UTC_TIMESTAMP() - INTERVAL 60 SECOND'))!.n;
  return {
    servidor: ms,
    actual: { ...actual, lista: e!.lista, inicio: deUTC(e!.inicio), transcurrido: Math.max(0, (ms - deUTC(e!.inicio)) / 1000) },
    siguientes, anteriores,
    programa: prog, proximo: proximo && proximo.horario_id !== prog?.horario_id ? proximo : null,
    oyentes, en_silencio: !!e!.en_silencio,
  };
}

/** El operador pasa a la siguiente canción: la actual se registra con lo que realmente sonó. */
export async function saltar(usuarioId: number) {
  await avanzar();
  const ms = Date.now();
  const e = await uno<{ inicio: string }>('SELECT inicio FROM estado_radio WHERE id = 1');
  await ejecutar("UPDATE emisiones SET duracion_s = ? WHERE tipo = 'cancion' ORDER BY id DESC LIMIT 1", [Math.round((ms - deUTC(e!.inicio)) / 1000)]);
  await empezar(await sacarDeCola(ms), ms, usuarioId);
  await rellenarCola(ms);
  return ahora();
}

/** Pone una canción al frente de la cola (pedido de un oyente o decisión del operador). */
export async function encolar(cancionId: number, origen: 'pedido' | 'operador', pedidoId: number | null = null, alFinal = false) {
  const c = await pool.getConnection();
  try {
    await c.beginTransaction();
    const [filas] = await c.query('SELECT id, cancion_id, origen, pedido_id FROM cola ORDER BY id');
    await c.query('DELETE FROM cola');
    const resto = (filas as any[]).filter((f) => f.cancion_id !== cancionId);
    const delante = resto.filter((f) => f.origen !== 'autodj'), autodj = resto.filter((f) => f.origen === 'autodj');
    const item = { cancion_id: cancionId, origen, pedido_id: pedidoId };
    // «Al final de la cola»: después de lo ya programado; si no, antes que lo elegido por el AutoDJ
    const nueva = (alFinal ? [...delante, ...autodj, item] : [...delante, item, ...autodj]).slice(0, 6);
    for (const f of nueva) await c.query('INSERT INTO cola (cancion_id, origen, pedido_id) VALUES (?, ?, ?)', [f.cancion_id, f.origen, f.pedido_id]);
    await c.commit();
  } catch (e) { await c.rollback(); throw e; } finally { c.release(); }
}
