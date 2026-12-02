// Emitir una pauta (cuña/jingle/aviso/hora exacta): queda en el registro de emisión con su tarifa
// y el backend avisa por WebSocket a todos los oyentes conectados para que la escuchen al mismo tiempo.
import { seguro, json, error } from '../../../lib/http';
import { uno, ejecutar } from '../../../lib/db';
import { programaEn } from '../../../lib/radio';

/** «Radio Sol Andino te da la hora exacta» + «son las tres» + «y cuarto» + «de la tarde» (hora de Perú, UTC−5) */
function piezasHora(ms: number) {
  const d = new Date(ms - 5 * 3600e3);
  let h = d.getUTCHours(), m = Math.round(d.getUTCMinutes() / 5) * 5;
  if (m === 60) { m = 0; h = (h + 1) % 24; }
  const h12 = h % 12 || 12, franja = h < 12 ? 'manana' : h < 19 ? 'tarde' : 'noche';
  return ['hora/hora_intro.mp3', `hora/h${String(h12).padStart(2, '0')}.mp3`, `hora/m${String(m).padStart(2, '0')}.mp3`, `hora/${franja}.mp3`];
}

type Vivo = { pauta: (p: { id: number; nombre: string; piezas: string[]; dur: number; inicio: number }) => void };

export const POST = seguro(async ({ params, locals }) => {
  const p = await uno<{ id: number; nombre: string; duracion_s: number; audio: string | null; vigente_hasta: string | null }>(
    'SELECT id, nombre, duracion_s, audio, vigente_hasta FROM pautas WHERE id = ?', [Number(params.id)]);
  if (!p) return error(404, 'Esa pauta no existe');
  if (p.vigente_hasta && p.vigente_hasta < new Date().toISOString().slice(0, 10)) return error(409, `El contrato de «${p.nombre}» venció`, 'Renueva el contrato antes de emitirla.');
  const prog = await programaEn(Date.now());
  await ejecutar("INSERT INTO emisiones (tipo, pauta_id, programa_id, usuario_id, inicio, duracion_s) VALUES ('pauta', ?, ?, ?, UTC_TIMESTAMP(), ?)", [p.id, prog?.programa_id ?? null, locals.usuario.id, p.duracion_s]);
  const piezas = p.audio === 'HORA' ? piezasHora(Date.now()) : p.audio ? [p.audio] : [];
  if (piezas.length) (globalThis as { __radioVivo?: Vivo }).__radioVivo?.pauta({ id: p.id, nombre: p.nombre, piezas, dur: p.duracion_s, inicio: Date.now() });
  return json({ ok: true, dur: p.duracion_s, piezas });
});
