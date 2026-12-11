// ¿El archivo de una canción está de verdad en este servidor?
// En Railway el disco se borra en cada despliegue: la base de datos puede seguir recordando canciones
// (traídas de Jamendo o subidas mientras la app corría) cuyo .mp3 ya no existe. El motor propio solo
// debe tocar lo que puede servir; si no, el oyente recibe un 404 y no escucha nada.
// Las canciones «azuracast/…» viven en el disco de AzuraCast (la laptop), nunca aquí.
import fs from 'node:fs';
import path from 'node:path';

const cache = new Map<string, { ok: boolean; t: number }>();

export function audioDisponible(archivo: string | null | undefined): boolean {
  if (!archivo) return false;
  if (archivo.startsWith('azuracast/')) return false;
  const c = cache.get(archivo);
  if (c && Date.now() - c.t < 60_000) return c.ok;
  const rutas = archivo.startsWith('subidas/')
    ? [path.resolve('subidas', archivo.slice('subidas/'.length))]
    : [path.resolve('public', 'audio', archivo), path.resolve('dist', 'client', 'audio', archivo)];
  const ok = rutas.some((r) => { try { return fs.statSync(r).size > 0; } catch { return false; } });
  cache.set(archivo, { ok, t: Date.now() });
  return ok;
}
