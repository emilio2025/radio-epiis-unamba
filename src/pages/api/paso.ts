// Dar paso al siguiente programa / registrar un silencio al aire
import { seguro, json, cuerpo } from '../../lib/http';
import { ejecutar } from '../../lib/db';
import { programaEn } from '../../lib/radio';
export const POST = seguro(async ({ request, locals }) => {
  const { tipo = 'paso', duracion_s = 0 } = await cuerpo<{ tipo?: string; duracion_s?: number }>(request);
  const prog = await programaEn(Date.now() + (tipo === 'paso' ? 60 * 60e3 : 0));
  await ejecutar('INSERT INTO emisiones (tipo, programa_id, usuario_id, inicio, duracion_s) VALUES (?, ?, ?, UTC_TIMESTAMP(), ?)',
    [tipo === 'silencio' ? 'silencio' : 'paso', prog?.programa_id ?? null, locals.usuario.id, Math.min(65535, Number(duracion_s) || 0)]);
  return json({ ok: true });
});
