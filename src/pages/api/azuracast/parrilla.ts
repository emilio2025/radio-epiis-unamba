// Parrilla → AzuraCast: cada programa de la parrilla se vuelve una lista «Programa · <nombre>» con su
// horario y días, y con las canciones de los géneros que le tocan. Fuera de esos horarios suena la rotación general.
import { seguro, json, error } from '../../../lib/http';
import { sql } from '../../../lib/db';
import { azuraConfigurado, archivosAzura, listaProgramada, fijarListasArchivo, reiniciarAzura } from '../../../lib/azuracast';

// La parrilla se armó con géneros andinos; la música de AzuraCast (Jamendo) tiene otros: equivalencias
const EQUIV: Record<string, string[]> = { Andina: ['Latina', 'Balada'], Huayno: ['Latina'], Criolla: ['Balada', 'Salsa'], Cumbia: ['Cumbia', 'Salsa'], Chicha: ['Cumbia'], Tropical: ['Cumbia', 'Salsa'] };
// Programas hablados (sin lista): música de fondo según el tipo
const POR_TIPO: Record<string, string[]> = { Noticias: ['Balada'], Magazine: ['Pop', 'Balada'], Deportes: ['Rock', 'Reggaetón'], 'En vivo': ['Pop', 'Latina'], Especial: ['Balada'], Música: ['Pop', 'Latina'] };
const hhmm = (t: string) => Number(t.slice(0, 2)) * 100 + Number(t.slice(3, 5));

export const POST = seguro(async ({ locals }) => {
  if (locals.usuario.rol !== 'administrador') return error(403, 'Solo un administrador puede programar AzuraCast');
  if (!azuraConfigurado()) return error(409, 'AzuraCast no está configurado');
  const programas = await sql<{ id: number; nombre: string; tipo: string; generos: string | null }>(
    `SELECT p.id, p.nombre, p.tipo, (SELECT GROUP_CONCAT(DISTINCT g.nombre) FROM lista_canciones lc JOIN canciones x ON x.id = lc.cancion_id
       JOIN generos g ON g.id = x.genero_id WHERE lc.lista_id = p.lista_id) AS generos FROM programas p`);
  const horas = await sql<{ programa_id: number; dia: number; ini: string; fin: string }>(
    "SELECT programa_id, dia, TIME_FORMAT(hora_ini, '%H:%i') AS ini, TIME_FORMAT(hora_fin, '%H:%i') AS fin FROM horarios");
  const archivos = (await archivosAzura(true)).filter((f) => f.genre && f.genre !== 'Publicidad');
  const disponibles = new Set(archivos.map((f) => f.genre!));
  const deseadas = new Map<number, Set<number>>(); // archivo → listas de programa que le tocan
  const resumen = [];
  for (const p of programas) {
    const bloques = new Map<string, number[]>();
    for (const h of horas.filter((x) => x.programa_id === p.id)) {
      const k = `${h.ini}-${h.fin}`; bloques.set(k, [...(bloques.get(k) ?? []), h.dia + 1]); // AzuraCast: 1 = lunes … 7 = domingo
    }
    if (!bloques.size) continue;
    const propios = (p.generos ?? '').split(',').filter(Boolean);
    let generos = [...new Set(propios.flatMap((g) => (disponibles.has(g) ? [g] : EQUIV[g] ?? [])))].filter((g) => disponibles.has(g));
    if (!generos.length) generos = (POR_TIPO[p.tipo] ?? ['Pop']).filter((g) => disponibles.has(g));
    const horarios = [...bloques].map(([k, dias]) => { const [ini, fin] = k.split('-'); return { ini: hhmm(ini), fin: Math.min(hhmm(fin), 2359), dias: [...new Set(dias)].sort() }; });
    const listaId = await listaProgramada(`Programa · ${p.nombre}`, horarios);
    const canciones = archivos.filter((f) => generos.includes(f.genre!));
    for (const f of canciones) deseadas.set(f.id, (deseadas.get(f.id) ?? new Set()).add(listaId));
    resumen.push({ programa: p.nombre, generos, horarios: [...bloques].map(([k, d]) => `${'LMXJVSD'.split('').filter((_, i) => d.includes(i + 1)).join('')} ${k}`), canciones: canciones.length });
  }
  // A cada canción: sus listas de siempre (género, publicidad…) + las de los programas que le tocan
  let cambios = 0;
  for (const f of archivos) {
    const base = (f.playlists ?? []).filter((l) => !l.name.startsWith('Programa · ')).map((l) => l.id);
    const nuevas = [...new Set([...base, ...(deseadas.get(f.id) ?? [])])];
    const antes = (f.playlists ?? []).map((l) => l.id).sort().join(',');
    if (antes !== [...nuevas].sort().join(',')) { await fijarListasArchivo(f.id, nuevas); cambios++; }
  }
  await reiniciarAzura();
  return json({ ok: true, programas: resumen, canciones_actualizadas: cambios });
});
