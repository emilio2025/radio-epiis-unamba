// Cliente de la API REST de Radio EPIIS.
//  · GET: si no hay red, el service worker responde con la última copia guardada (consulta sin conexión).
//  · Escrituras: si no hay red, se guardan en IndexedDB (cola «pendientes») y se envían solas al volver.
//  · 401 → vuelve al login; 400/403/404/409 → error con mensaje humanizado del servidor (ErrorApi).

export class ErrorApi extends Error {
  constructor(public status: number, mensaje: string, public detalle = '') { super(mensaje); }
}

/* ---------- Cola de envíos pendientes (IndexedDB) ---------- */
type Pendiente = { id?: number; ruta: string; metodo: string; datos?: unknown; descripcion: string; creado: number };
const BD = 'radio-epiis', ALMACEN = 'pendientes';
function abrirBD(): Promise<IDBDatabase> {
  return new Promise((ok, mal) => {
    const r = indexedDB.open(BD, 1);
    r.onupgradeneeded = () => r.result.createObjectStore(ALMACEN, { keyPath: 'id', autoIncrement: true });
    r.onsuccess = () => ok(r.result);
    r.onerror = () => mal(r.error);
  });
}
async function almacen<T>(modo: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await abrirBD();
  return new Promise((ok, mal) => {
    const tx = db.transaction(ALMACEN, modo), req = fn(tx.objectStore(ALMACEN));
    tx.oncomplete = () => ok(req.result);
    tx.onerror = () => mal(tx.error);
  });
}
export const pendientes = () => almacen<Pendiente[]>('readonly', (s) => s.getAll() as IDBRequest<Pendiente[]>).catch(() => [] as Pendiente[]);
const guardar = (p: Pendiente) => almacen('readwrite', (s) => s.add(p));
const quitar = (id: number) => almacen('readwrite', (s) => s.delete(id));
const avisar = () => document.dispatchEvent(new CustomEvent('pendientes-cambio'));
async function encolar(p: Pendiente) {
  await guardar(p); avisar();
  document.dispatchEvent(new CustomEvent('pendiente', { detail: p.descripcion })); // el aviso «Guardado en este equipo»
  return { _pendiente: true } as any;
}

/** Envía la cola en orden. Devuelve lo enviado y lo que el servidor rechazó (con su motivo). */
let enviando = false;
export async function enviarPendientes() {
  if (enviando) return { enviados: [] as string[], rechazados: [] as string[] };
  enviando = true;
  const enviados: string[] = [], rechazados: string[] = [];
  try {
    for (const p of await pendientes()) {
      try {
        const r = await fetch(p.ruta, { method: p.metodo, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(p.datos ?? {}) });
        if (r.status === 401) break; // sin sesión: se queda en la cola hasta que vuelva a ingresar
        if (!r.ok) { const d = await r.json().catch(() => ({})); rechazados.push(`${p.descripcion}: ${d.error ?? 'rechazado'}`); }
        else enviados.push(p.descripcion);
        await quitar(p.id!);
      } catch { break; } // la red volvió a caerse: se reintenta luego
    }
  } finally { enviando = false; avisar(); }
  return { enviados, rechazados };
}

/* ---------- Petición ---------- */
type Opciones = { metodo?: string; datos?: unknown; pendiente?: string; senal?: AbortSignal };
export async function api<T = any>(ruta: string, { metodo = 'GET', datos, pendiente, senal }: Opciones = {}): Promise<T & { _pendiente?: boolean }> {
  const escribir = metodo !== 'GET';
  if (escribir && pendiente && !navigator.onLine) {
    return encolar({ ruta, metodo, datos, descripcion: pendiente, creado: Date.now() });
  }
  let r: Response;
  try {
    // Toda escritura va como JSON (aunque no lleve datos): detrás del proxy https de Railway, Astro bloquea como
    // «cross-site» los POST sin tipo de contenido.
    r = await fetch(ruta, { method: metodo, signal: senal, headers: escribir ? { 'Content-Type': 'application/json' } : undefined, body: escribir ? JSON.stringify(datos ?? {}) : undefined });
  } catch (e: any) {
    if (e?.name === 'AbortError') throw e;
    if (escribir && pendiente) return encolar({ ruta, metodo, datos, descripcion: pendiente, creado: Date.now() });
    throw new ErrorApi(0, 'No hay conexión con el servidor', 'Revisa el wifi o los datos móviles. Lo que ya cargaste sigue disponible.');
  }
  if (r.status === 401 && !ruta.startsWith('/api/auth')) {
    location.assign(`/login?vuelta=${encodeURIComponent(location.pathname)}`);
    throw new ErrorApi(401, 'Tu sesión terminó', 'Vuelve a ingresar para continuar.');
  }
  const d = r.headers.get('Content-Type')?.includes('json') ? await r.json().catch(() => ({})) : {};
  if (!r.ok) throw new ErrorApi(r.status, d.error ?? 'Algo falló en el servidor', d.detalle ?? 'Intenta de nuevo en unos segundos.');
  if (r.headers.get('X-Desde-Cache')) (d as any)._cache = true; // copia guardada por el service worker
  return d as any;
}
