// Emitir una pauta (cuña/jingle/aviso): queda en el registro de emisión con su tarifa
import { seguro, json, error } from '../../../lib/http';
import { uno, ejecutar } from '../../../lib/db';
import { programaEn } from '../../../lib/radio';
export const POST = seguro(async ({ params, locals }) => {
  const p = await uno<{ id: number; nombre: string; duracion_s: number; vigente_hasta: string | null }>('SELECT id, nombre, duracion_s, vigente_hasta FROM pautas WHERE id = ?', [Number(params.id)]);
  if (!p) return error(404, 'Esa pauta no existe');
  if (p.vigente_hasta && p.vigente_hasta < new Date().toISOString().slice(0, 10)) return error(409, `El contrato de «${p.nombre}» venció`, 'Renueva el contrato antes de emitirla.');
  const prog = await programaEn(Date.now());
  await ejecutar("INSERT INTO emisiones (tipo, pauta_id, programa_id, usuario_id, inicio, duracion_s) VALUES ('pauta', ?, ?, ?, UTC_TIMESTAMP(), ?)", [p.id, prog?.programa_id ?? null, locals.usuario.id, p.duracion_s]);
  return json({ ok: true, dur: p.duracion_s });
});
