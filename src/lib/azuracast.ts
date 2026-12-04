import { createHash } from 'node:crypto';
// Conector con AzuraCast (https://www.azuracast.com), el servidor de radio open source que la interfaz
// de Radio EPIIS hace usable. Cuando está configurado (.env: AZURACAST_URL, AZURACAST_KEY,
// AZURACAST_ESTACION), AzuraCast es el MOTOR de la radio:
//   · su AutoDJ (Liquidsoap) elige y mezcla la música y su Icecast la transmite (stream real);
//   · la cabina lee de su API lo que suena, lo que sigue, el historial y los oyentes;
//   · la cabina le da órdenes: saltar canción, activar/desactivar listas, subir canciones.
// Si no está configurado o no responde (p. ej. en Railway), la radio sigue con el motor propio (radio.ts).
const env = (k: string) => (import.meta.env?.[k] as string | undefined) ?? process.env[k];
const BASE_ENV = (env('AZURACAST_URL') ?? '').replace(/\/$/, '');
/** Dirección vigente de AzuraCast. En el servidor público (Railway) la actualiza sola la laptop que tiene
 *  AzuraCast cuando cambia su túnel de Cloudflare (ver /api/azuracast/tunel y server.mjs). */
let BASE = BASE_ENV, cargadaDeBd = false;
async function cargarBase() {
  if (cargadaDeBd) return; cargadaDeBd = true;
  try {
    const { uno } = await import('./db');
    const f = await uno<{ valor: string }>("SELECT valor FROM ajustes WHERE clave = 'azuracast_url'");
    if (f?.valor && /\.trycloudflare\.com/.test(BASE_ENV)) BASE = f.valor; // solo en modo túnel de Cloudflare: una dirección fija (Tailscale) manda siempre
  } catch { /* la tabla aún no existe */ }
}
export async function fijarBaseAzura(url: string) {
  BASE = url.replace(/\/$/, ''); cargadaDeBd = true; caidaHasta = 0; cacheNp = null;
  const { ejecutar } = await import('./db');
  await ejecutar('CREATE TABLE IF NOT EXISTS ajustes (clave VARCHAR(60) PRIMARY KEY, valor VARCHAR(500) NOT NULL)');
  await ejecutar('INSERT INTO ajustes (clave, valor) VALUES (?, ?) ON DUPLICATE KEY UPDATE valor = VALUES(valor)', ['azuracast_url', BASE]);
}
export const baseAzura = () => BASE;
export const claveAzura = () => KEY;
const KEY = env('AZURACAST_KEY') ?? '';
const ESTACION = env('AZURACAST_ESTACION') ?? 'radio_epiis';
/** Dirección del stream que verán los navegadores (si AzuraCast está en otra máquina, p. ej. http://192.168.1.5:8080) */
const PUBLICA = (env('AZURACAST_PUBLICO') ?? '').replace(/\/$/, '');

export const azuraConfigurado = () => !!BASE;
/** Error con mensaje para mostrar tal cual en la cabina */
const claro = (m: string, detalle?: string) => Object.assign(new Error(m), { claro: true, detalle });

let caidaHasta = 0;
async function pedir<T>(ruta: string, opciones: RequestInit = {}, ms = 2500): Promise<T> {
  await cargarBase();
  if (!BASE) throw new Error('AzuraCast no está configurado');
  if (Date.now() < caidaHasta) throw new Error('AzuraCast no responde');
  try {
    const r = await fetch(`${BASE}/api${ruta}`, {
      ...opciones,
      headers: { Accept: 'application/json', ...(KEY ? { 'X-API-Key': KEY } : {}), ...(opciones.body ? { 'Content-Type': 'application/json' } : {}), ...opciones.headers },
      signal: AbortSignal.timeout(ms),
    });
    if (!r.ok) throw claro(`AzuraCast respondió ${r.status} (${ruta.split('?')[0]})`, r.status === 403 ? 'La clave API no tiene permiso: créala con una cuenta administradora de AzuraCast.' : undefined);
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
  // Detrás de un túnel https (Cloudflare) AzuraCast cree que lo visitan por http: el stream se sirve por la
  // misma dirección pública con la que la app le habla (si no, el navegador lo bloquearía por contenido mixto).
  const publica = PUBLICA || (BASE.startsWith('https://') ? BASE : '');
  return publica ? u.replace(/^https?:\/\/[^/]+/, publica) : u;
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
/** Lista «EPIIS · <género>» en AzuraCast (la crea si no existe): ahí entra la música que le subimos */
async function listaDeGenero(genero: string) {
  const nombre = `EPIIS · ${genero}`;
  const ya = (await listasAzura()).find((l) => l.name === nombre);
  if (ya) return ya.id;
  const r = await pedir<{ id: number }>(`/station/${ESTACION}/playlists`, { method: 'POST', body: JSON.stringify({ name: nombre, type: 'default', source: 'songs', order: 'shuffle', is_enabled: true, weight: 3 }) });
  return r.id;
}
/** Etiquetas ID3v2.3 (título, artista, género, álbum): Liquidsoap las anuncia en el stream; sin ellas
 *  AzuraCast mostraría el nombre del archivo. Si el mp3 ya traía una etiqueta, se reemplaza. */
export function conEtiquetas(mp3: Buffer, m: { titulo: string; artista: string; genero: string }) {
  let audio = mp3;
  if (mp3.subarray(0, 3).toString('latin1') === 'ID3') {
    const t = ((mp3[6] & 127) << 21) | ((mp3[7] & 127) << 14) | ((mp3[8] & 127) << 7) | (mp3[9] & 127);
    audio = mp3.subarray(10 + t + (mp3[5] & 0x10 ? 10 : 0));
  }
  const marco = (id: string, texto: string) => {
    const datos = Buffer.concat([Buffer.from([1, 0xff, 0xfe]), Buffer.from(texto, 'utf16le')]);
    const cab = Buffer.alloc(10); cab.write(id, 0, 'latin1'); cab.writeUInt32BE(datos.length, 4);
    return Buffer.concat([cab, datos]);
  };
  const cuerpo = Buffer.concat([marco('TIT2', m.titulo), marco('TPE1', m.artista), marco('TCON', m.genero)]);
  const n = cuerpo.length, cab = Buffer.from([0x49, 0x44, 0x33, 3, 0, 0, (n >> 21) & 127, (n >> 14) & 127, (n >> 7) & 127, n & 127]);
  return Buffer.concat([cab, cuerpo, audio]);
}
/** Sube una canción a la biblioteca de AzuraCast con sus datos y la deja en la lista de su género (el AutoDJ ya la toca) */
export async function subirAzura(nombre: string, datos: Buffer, m: { titulo: string; artista: string; genero: string }) {
  exigirKey();
  const f = await pedir<{ id: number }>(`/station/${ESTACION}/files`,
    { method: 'POST', body: JSON.stringify({ path: `epiis/${nombre}`, file: conEtiquetas(datos, m).toString('base64') }) }, 180000);
  const lista = await listaDeGenero(m.genero);
  await pedir(`/station/${ESTACION}/file/${f.id}`, { method: 'PUT', body: JSON.stringify({ title: m.titulo, artist: m.artista, genre: m.genero, playlists: [{ id: lista }] }) });
  olvidarNp();
  return f.id;
}
/** Lista de rotación de AzuraCast («EPIIS · Publicidad», «EPIIS · Identificación»): suena sola cada N canciones,
 *  como la tanda comercial de una radio real. La crea si no existe y ajusta su frecuencia. */
async function listaRotacion(nombre: string, cadaCanciones: number) {
  const ya = (await listasAzura()).find((l) => l.name === nombre);
  const cuerpo = { name: nombre, type: 'once_per_x_songs', play_per_songs: cadaCanciones, source: 'songs', order: 'shuffle', is_enabled: true, weight: 3 };
  if (ya) { await pedir(`/station/${ESTACION}/playlist/${ya.id}`, { method: 'PUT', body: JSON.stringify(cuerpo) }); return ya.id; }
  return (await pedir<{ id: number }>(`/station/${ESTACION}/playlists`, { method: 'POST', body: JSON.stringify(cuerpo) })).id;
}
/** Sube una pauta (cuña, aviso o ID) a AzuraCast dentro de su lista de rotación */
export async function subirPautaAzura(nombre: string, datos: Buffer, m: { titulo: string; lista: string; cada: number }) {
  exigirKey();
  const f = await pedir<{ id: number }>(`/station/${ESTACION}/files`,
    { method: 'POST', body: JSON.stringify({ path: `epiis-pautas/${nombre}`, file: conEtiquetas(datos, { titulo: m.titulo, artista: 'Radio EPIIS', genero: 'Publicidad' }).toString('base64') }) }, 60000);
  const lista = await listaRotacion(m.lista, m.cada);
  await pedir(`/station/${ESTACION}/file/${f.id}`, { method: 'PUT', body: JSON.stringify({ title: m.titulo, artist: 'Radio EPIIS', genre: 'Publicidad', playlists: [{ id: lista }] }) });
  return f.id;
}
/* ---------- Preparar la estación: pedidos de oyentes y locutor en vivo (Web DJ) ---------- */
export const DJ_USUARIO = 'cabina';
/** Clave del locutor en AzuraCast: se deriva de la clave API, así la tienen igual la laptop y Railway */
export const claveDj = () => createHash('sha256').update(`${KEY}·dj-epiis`).digest('hex').slice(0, 20);
type Lista<T> = T[] | { rows: T[] };
const filas = <T>(x: Lista<T>) => (Array.isArray(x) ? x : x?.rows ?? []);
export async function prepararAzura() {
  exigirKey();
  const np = await npAzura();
  if (!np) throw claro('AzuraCast no responde', 'Revisa que Docker esté encendido en la laptop.');
  const id = np.station.id;
  await pedir(`/admin/station/${id}`, { method: 'PUT', body: JSON.stringify({ enable_requests: true, request_delay: 0, request_threshold: 15, enable_streamers: true }) }, 15000);
  const djs = filas(await pedir<Lista<{ id: number; streamer_username: string }>>(`/station/${ESTACION}/streamers`));
  const cuerpo = { streamer_username: DJ_USUARIO, streamer_password: claveDj(), display_name: 'Cabina Radio EPIIS', is_active: true, enforce_schedule: false };
  const ya = djs.find((d) => d.streamer_username === DJ_USUARIO);
  if (ya) await pedir(`/station/${ESTACION}/streamer/${ya.id}`, { method: 'PUT', body: JSON.stringify(cuerpo) });
  else await pedir(`/station/${ESTACION}/streamers`, { method: 'POST', body: JSON.stringify(cuerpo) });
  await pedir(`/station/${ESTACION}/restart`, { method: 'POST' }, 30000);
  olvidarNp();
  return { pedidos: true, locutor: DJ_USUARIO };
}
/** Datos para que la cabina transmita su micrófono al stream (protocolo «webcast» del Web DJ de AzuraCast) */
export function djAzura() {
  const base = PUBLICA || BASE;
  return { url: `${base.replace(/^http/, 'ws')}/webdj/${ESTACION}/`, usuario: DJ_USUARIO, clave: claveDj() };
}

/* ---------- Pedidos: la canción entra a la cola de AzuraCast (suena después de la actual) ---------- */
type Archivo = { id: number; path: string; song_id?: string; unique_id?: string; genre?: string; title?: string; artist?: string; playlists?: { id: number; name: string }[] };
let cacheArchivos: { t: number; a: Archivo[] } | null = null;
export async function archivosAzura(fresco = false) {
  if (!fresco && cacheArchivos && Date.now() - cacheArchivos.t < 60000) return cacheArchivos.a;
  const a = filas(await pedir<Lista<Archivo>>(`/station/${ESTACION}/files?rowCount=1000&flat=true`, {}, 15000)).filter((f) => f.path && !(f as any).is_dir);
  cacheArchivos = { t: Date.now(), a };
  return a;
}
/** archivo del catálogo propio → canción de AzuraCast → su request_id → la pide */
export async function pedirEnAzura(archivo: string, titulo: string, artista: string) {
  exigirKey();
  let songId: string | undefined;
  if (archivo.startsWith('azuracast/')) songId = archivo.slice(10);
  else {
    const nombre = archivo.split('/').pop()!;
    const f = (await archivosAzura()).find((x) => x.path.endsWith(`/${nombre}`) || x.path === nombre)
      ?? (await archivosAzura()).find((x) => x.title?.toLowerCase() === titulo.toLowerCase() && x.artist?.toLowerCase() === artista.toLowerCase());
    songId = f?.song_id;
  }
  if (!songId) throw claro(`«${titulo}» no está en la biblioteca de AzuraCast`);
  const pedibles = filas(await pedir<Lista<{ request_id: string; song: { id: string } }>>(`/station/${ESTACION}/requests?rowCount=1000`, {}, 15000));
  const r = pedibles.find((x) => x.song?.id === songId);
  if (!r) throw claro(`«${titulo}» no se puede pedir ahora (AzuraCast no la ofrece para pedidos o sonó hace poco)`);
  const res = await fetch(`${BASE}/api/station/${ESTACION}/request/${r.request_id}`, { method: 'POST', headers: { 'X-API-Key': KEY, Accept: 'application/json' }, signal: AbortSignal.timeout(10000) });
  const d = (await res.json().catch(() => ({}))) as { success?: boolean; message?: string };
  if (!res.ok || d.success === false) throw claro(d.message || `AzuraCast no aceptó el pedido (${res.status})`);
  olvidarNp();
  return true;
}

/* ---------- Parrilla: cada programa es una lista con horario en AzuraCast ---------- */
export async function listaProgramada(nombre: string, horarios: { ini: number; fin: number; dias: number[] }[]) {
  const cuerpo = {
    name: nombre, type: 'default', source: 'songs', order: 'shuffle', is_enabled: true, weight: 5,
    schedule_items: horarios.map((h) => ({ start_time: h.ini, end_time: h.fin, days: h.dias, start_date: null, end_date: null, loop_once: false })),
  };
  const ya = (await listasAzura()).find((l) => l.name === nombre);
  if (ya) { await pedir(`/station/${ESTACION}/playlist/${ya.id}`, { method: 'PUT', body: JSON.stringify(cuerpo) }); return ya.id; }
  return (await pedir<{ id: number }>(`/station/${ESTACION}/playlists`, { method: 'POST', body: JSON.stringify(cuerpo) })).id;
}
export async function fijarListasArchivo(fileId: number, listas: number[]) {
  await pedir(`/station/${ESTACION}/file/${fileId}`, { method: 'PUT', body: JSON.stringify({ playlists: listas.map((id) => ({ id })) }) });
}
export async function reiniciarAzura() { exigirKey(); await pedir(`/station/${ESTACION}/restart`, { method: 'POST' }, 30000); olvidarNp(); }

/** Estado para la cabina: ¿está configurado?, ¿responde?, ¿la clave sirve? */
export async function estadoAzura() {
  if (!BASE) return { configurado: false } as const;
  const np = await npAzura();
  let clave: boolean | null = null;
  if (np && KEY) { try { await pedir(`/station/${ESTACION}/playlists`); clave = true; } catch { clave = false; } }
  return { configurado: true, conectado: !!np, en_linea: !!np?.is_online, clave, estacion: np?.station.name ?? ESTACION, panel: `${PUBLICA || BASE}/station/${np?.station.id ?? ''}`, stream: np ? streamDe(np) : null } as const;
}
