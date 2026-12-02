// Conexión a MySQL (pool). Lee la configuración de variables de entorno:
//   DATABASE_URL / MYSQL_URL  (mysql://usuario:clave@host:puerto/base)  — así la entrega Railway
//   o DB_HOST, DB_PORT, DB_USER, DB_PASSWORD, DB_NAME                    — instalación local (.env)
import mysql from 'mysql2/promise';

const env = (k: string) => process.env[k] ?? (import.meta.env as Record<string, string | undefined>)[k];
const urlCruda = env('DATABASE_URL') ?? env('MYSQL_URL');
// Bases en la nube como Aiven exigen SSL: llegan con ?ssl-mode=REQUIRED en la URL (o DB_SSL=1)
const conSSL = /ssl-mode=required/i.test(urlCruda ?? '') || env('DB_SSL') === '1';
const url = urlCruda?.replace(/\?.*$/, '');
const ssl = conSSL ? { rejectUnauthorized: false } : undefined;

export const pool = url
  ? mysql.createPool({ uri: url, ssl, connectionLimit: 10, timezone: 'Z', dateStrings: true, charset: 'utf8mb4', decimalNumbers: true, allowPublicKeyRetrieval: true })
  : mysql.createPool({
      host: env('DB_HOST') ?? '127.0.0.1', port: Number(env('DB_PORT') ?? 3306),
      user: env('DB_USER') ?? 'root', password: env('DB_PASSWORD') ?? '', database: env('DB_NAME') ?? 'radio_sol_andino',
      ssl, connectionLimit: 10, timezone: 'Z', dateStrings: true, charset: 'utf8mb4', decimalNumbers: true, allowPublicKeyRetrieval: true,
    });

// Todas las fechas se guardan en UTC (la interfaz las muestra en hora de Perú, UTC−5).
// Así no importa la zona horaria del MySQL donde se instale (laptop de la docente o Railway).
pool.on('connection', (c: any) => { c.query("SET time_zone = '+00:00'"); });

/** Consulta con parámetros (?): nunca se concatena texto del usuario en el SQL. */
export async function sql<T = any>(consulta: string, params: unknown[] = []): Promise<T[]> {
  const [filas] = await pool.query(consulta, params);
  return filas as T[];
}
export async function uno<T = any>(consulta: string, params: unknown[] = []): Promise<T | undefined> {
  return (await sql<T>(consulta, params))[0];
}
export async function ejecutar(consulta: string, params: unknown[] = []) {
  const [r] = await pool.execute(consulta, params as any[]);
  return r as mysql.ResultSetHeader;
}
