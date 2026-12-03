// Sesiones: la cookie solo guarda un token aleatorio; el usuario y su rol se leen de MySQL.
import { randomBytes } from 'node:crypto';
import bcrypt from 'bcryptjs';
import type { AstroCookies } from 'astro';
import { uno, ejecutar } from './db';

export type Usuario = { id: number; nombre: string; correo: string; rol: 'administrador' | 'operador'; conductor_id: number | null };
const DIAS = 7;
export const COOKIE = 'sid';

export async function iniciarSesion(correo: string, clave: string, cookies: AstroCookies, segura: boolean) {
  const u = await uno<{ id: number; clave_hash: string; activo: number }>('SELECT id, clave_hash, activo FROM usuarios WHERE correo = ?', [correo.trim().toLowerCase().replace(/@solandino\.pe$/, '@epiis.pe')]); // los correos de antes (@solandino.pe) siguen sirviendo
  if (!u || !u.activo || !(await bcrypt.compare(clave, u.clave_hash))) return false;
  const token = randomBytes(32).toString('hex');
  await ejecutar('INSERT INTO sesiones (token, usuario_id, expira) VALUES (?, ?, UTC_TIMESTAMP() + INTERVAL ? DAY)', [token, u.id, DIAS]);
  await ejecutar('DELETE FROM sesiones WHERE expira < UTC_TIMESTAMP()');
  cookies.set(COOKIE, token, { path: '/', httpOnly: true, sameSite: 'lax', secure: segura, maxAge: DIAS * 86400 });
  return true;
}

export async function usuarioDe(token: string | undefined): Promise<Usuario | null> {
  if (!token || !/^[a-f0-9]{64}$/.test(token)) return null;
  const u = await uno<Usuario>(
    `SELECT u.id, u.nombre, u.correo, r.nombre AS rol, u.conductor_id
       FROM sesiones s JOIN usuarios u ON u.id = s.usuario_id JOIN roles r ON r.id = u.rol_id
      WHERE s.token = ? AND s.expira > UTC_TIMESTAMP() AND u.activo = 1`, [token]);
  return u ?? null;
}

export async function cerrarSesion(cookies: AstroCookies) {
  const t = cookies.get(COOKIE)?.value;
  if (t) await ejecutar('DELETE FROM sesiones WHERE token = ?', [t]);
  cookies.delete(COOKIE, { path: '/' });
}
