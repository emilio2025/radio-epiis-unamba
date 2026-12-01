import { seguro, json, error, cuerpo } from '../../../lib/http';
import { iniciarSesion } from '../../../lib/auth';
export const POST = seguro(async ({ request, cookies, url }) => {
  const { correo = '', clave = '' } = await cuerpo<{ correo?: string; clave?: string }>(request);
  if (!correo || !clave) return error(400, 'Escribe tu correo y tu contraseña');
  const ok = await iniciarSesion(String(correo), String(clave), cookies, url.protocol === 'https:');
  if (!ok) return error(401, 'El correo o la contraseña no coinciden', 'Revisa que estén bien escritos (la contraseña distingue mayúsculas).');
  return json({ ok: true });
});
