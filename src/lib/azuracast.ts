// Conector con AzuraCast (https://www.azuracast.com), el servidor de radio open source que la interfaz
// de Radio Sol Andino hace usable. Cuando está configurado (.env: AZURACAST_URL, AZURACAST_KEY,
// AZURACAST_ESTACION), AzuraCast es el MOTOR de la radio:
//   · su AutoDJ (Liquidsoap) elige y mezcla la música y su Icecast la transmite (stream real);
//   · la cabina lee de su API lo que suena, lo que sigue, el historial y los oyentes;
//   · la cabina le da órdenes: saltar canción, activar/desactivar listas, subir canciones.
// Si no está configurado o no responde (p. ej. en Railway), la radio sigue con el motor propio (radio.ts).
const env = (k: string) => (import.meta.env?.[k] as string | undefined) ?? process.env[k];
const BASE = (env('AZURACAST_URL') ?? '').replace(/\/$/, '');
const KEY = env('AZURACAST_KEY') ?? '';
const ESTACION = env('AZURACAST_ESTACION') ?? 'radio_sol_andino';
/** Dirección del stream que verán los navegadores (si AzuraCast está en otra máquina, p. ej. http://192.168.1.5:8080) */
const PUBLICA = (env('AZURACAST_PUBLICO') ?? '').replace(/\/$/, '');

export const azuraConfigurado = () => !!BASE;

let caidaHasta = 0;
async function pedir<T>(ruta: string, opciones: RequestInit = {}, ms = 2500): Promise<T> {
  if (!BASE) throw new Error('AzuraCast no está configurado');
  if (Date.now() < caidaHasta) throw new Error('AzuraCast no responde');
  try {
    const r = await fetch(`${BASE}/api${ruta}`, {
      ...opciones,
      headers: { Accept: 'application/json', ...(KEY ? { 'X-API-Key': KEY } : {}), ...(opciones.body ? { 'Content-Type': 'application/json' } : {}), ...opciones.headers },
      signal: AbortSignal.timeout(ms),
    });
    if (!r.ok) throw new Error(`AzuraCast respondió ${r.status} en ${ruta}`);
    return (await r.json()) as T;
  } catch (e) {
    if ((e as Error).name === 'TimeoutError' || /fetch failed|ECONNREFUSED/.test(String((e as Error).cause ?? e))) caidaHasta = Date.now() + 15000;
    throw e;
  }
}

/* ---------- Tipos de la API de AzuraCast (lo que usamos) ---------- */
type Song = { id: string; text: string; artist: string; title: string; album?: string; genre?: string; art?: string };
type Pasada = { sh_id?: number; played_at: number; duration: number; playlist?: string; is_request?: boolean; song: Song };
export type NowPlaying = {
  station: { id: number; name: string; shortcode: string; listen_url: string };
  listeners: { current: number; unique: number; total: number };
  live: { is_live: boolean; streamer_name: string };
  now_playing: (Pasada & { elapsed: number; remaining: number }) | null;
  playing_next: (Pasada & { cued_at: number }) | null;
  song_history: Pasada[];
  is_online: boolean;
};

let cacheNp: { t: number; np: NowPlaying } | null = null;
/** Lo que suena en AzuraCast (se guarda 4 s para no saturarlo con cada oyente). null si no responde. */
export async function npAzura(): Promise<NowPlaying | null> {
  if (!BASE) return null;
  if (cacheNp && Date.now() - cacheNp.t < 4000) return cacheNp.np;
  try {
    const np = await pedir<NowPlaying>(`/nowplaying/${ESTACION}`);
    cacheNp = { t: Date.now(), np };
    return np;
  } catch { return null; }
}
export const olvidarNp = () => { cacheNp = null; };

/** URL del stream de Icecast que deben abrir los oyentes */
export function streamDe(np: NowPlaying) {
  const u = np.station.listen_url;
  return PUBLICA ? u.replace(/^https?:\/\/[^/]+/, PUBLICA) : u;
}

/** Id numérico estable para una canción de AzuraCast (su id es un hash hexadecimal) */
export const idDe = (s: Song) => parseInt(s.id.slice(0, 7), 16) || 1;

/* ---------- Órdenes desde la cabina (necesitan AZURACAST_KEY) ---------- */
const exigirKey = () => { if (!KEY) throw new Error('Falta AZURACAST_KEY en el archivo .env para dar órdenes a AzuraCast'); };
export async function saltarAzura() {
  exigirKey();
  await pedir(`/station/${ESTACION}/backend/skip`, { method: 'POST' }, 8000);
  olvidarNp();
}
export type ListaAzura = { id: number; name: string; is_enabled: boolean; num_songs: number; total_length: number; type: string };
export async function listasAzura() { exigirKey(); return pedir<ListaAzura[]>(`/station/${ESTACION}/playlists`); }
export async function alternarListaAzura(id: number) { exigirKey(); await pedir(`/station/${ESTACION}/playlist/${id}/toggle`, { method: 'PUT' }); }
/** Lista «Sol Andino · <género>» en AzuraCast (la crea si no existe): ahí entra la música que le subimos */
async function listaDeGenero(genero: string) {
  const nombre = `Sol Andino · ${genero}`;
  const ya = (await listasAzura()).find((l) => l.name === nombre);
  if (ya) return ya.id;
  const r = await pedir<{ id: number }>(`/station/${ESTACION}/playlists`, { method: 'POST', body: JSON.stringify({ name: nombre, type: 'default', source: 'songs', order: 'shuffle', is_enabled: true, weight: 3 }) });
  return r.id;
}
/** Sube una canción a la biblioteca de AzuraCast con sus datos y la deja en la lista de su género (el AutoDJ ya la toca) */
export async function subirAzura(nombre: string, datos: Buffer, m: { titulo: string; artista: string; genero: string }) {
  exigirKey();
  const f = await pedir<{ id: number }>(`/station/${ESTACION}/files`,
    { method: 'POST', body: JSON.stringify({ path: `sol-andino/${nombre}`, file: datos.toString('base64') }) }, 180000);
  const lista = await listaDeGenero(m.genero);
  await pedir(`/station/${ESTACION}/file/${f.id}`, { method: 'PUT', body: JSON.stringify({ title: m.titulo, artist: m.artista, genre: m.genero, playlists: [{ id: lista }] }) });
  olvidarNp();
  return f.id;
}
/** Estado para la cabina: ¿está configurado?, ¿responde?, ¿la clave sirve? */
export async function estadoAzura() {
  if (!BASE) return { configurado: false } as const;
  const np = await npAzura();
  let clave: boolean | null = null;
  if (np && KEY) { try { await pedir(`/station/${ESTACION}/playlists`); clave = true; } catch { clave = false; } }
  return { configurado: true, conectado: !!np, en_linea: !!np?.is_online, clave, estacion: np?.station.name ?? ESTACION, panel: `${PUBLICA || BASE}/station/${np?.station.id ?? ''}`, stream: np ? streamDe(np) : null } as const;
}
