// Pedidos y saludos: los oyentes envían (público); la cabina los lee y marca (con sesión)
import { seguro, json, error, cuerpo } from '../../../lib/http';
import { sql, uno, ejecutar } from '../../../lib/db';
import { encolar } from '../../../lib/radio';

export const GET = seguro(async ({ url }) => {
  const estado = url.searchParams.get('estado'), por = Math.min(50, Number(url.searchParams.get('por') ?? 20)), pagina = Math.max(1, Number(url.searchParams.get('pagina') ?? 1));
  const w = estado ? 'WHERE p.estado = ?' : '', prm = estado ? [estado] : [];
  const [{ total }] = await sql<{ total: number }>(`SELECT COUNT(*) AS total FROM pedidos p ${w}`, prm);
  const items = await sql(`SELECT p.id, p.oyente, p.ciudad, p.canal, p.mensaje, p.estado, p.creado, c.titulo AS cancion FROM pedidos p LEFT JOIN canciones c ON c.id = p.cancion_id ${w} ORDER BY p.creado DESC LIMIT ? OFFSET ?`, [...prm, por, (pagina - 1) * por]);
  const nuevos = (await uno<{ n: number }>("SELECT COUNT(*) AS n FROM pedidos WHERE estado = 'nuevo'"))!.n;
  return json({ total, nuevos, items });
});
export const POST = seguro(async ({ request, locals }) => {
  const b = await cuerpo<{ oyente?: string; ciudad?: string; mensaje?: string; cancion_id?: number; cancion?: string; canal?: string; cuando?: string }>(request);
  const oyente = String(b.oyente ?? '').trim(), mensaje = String(b.mensaje ?? '').trim();
  if (!oyente) return error(400, 'Falta tu nombre', 'Así el locutor sabe a quién saludar.');
  if (mensaje.length < 3) return error(400, 'Escribe tu saludo o pedido', 'Por ejemplo: «Saludos a mi familia en Curahuasi».');
  let cancion: number | null = b.cancion_id ? Number(b.cancion_id) : null;
  if (!cancion && b.cancion) cancion = (await uno<{ id: number }>('SELECT id FROM canciones WHERE activa = 1 AND titulo LIKE ? ORDER BY CHAR_LENGTH(titulo) LIMIT 1', [`%${String(b.cancion).trim()}%`]))?.id ?? null;
  const canal = ['whatsapp', 'facebook', 'web', 'llamada'].includes(String(b.canal)) ? b.canal : 'web';
  const r = await ejecutar('INSERT INTO pedidos (oyente, ciudad, canal, mensaje, cancion_id) VALUES (?, ?, ?, ?, ?)', [oyente.slice(0, 60), String(b.ciudad ?? '').slice(0, 40) || null, canal, mensaje.slice(0, 280), cancion]);
  // Registrado por la cabina (con sesión): «a continuación» o «al final» lo pone en la cola del AutoDJ
  if (locals.usuario && cancion && (b.cuando === 'continuacion' || b.cuando === 'final')) {
    await encolar(cancion, 'pedido', r.insertId, b.cuando === 'final');
    await ejecutar("UPDATE pedidos SET estado = 'leido' WHERE id = ?", [r.insertId]);
  } else {
    // Llega al instante a las cabinas abiertas (WebSocket del backend)
    (globalThis as { __radioVivo?: { aCabinas: (d: unknown) => void } }).__radioVivo?.aCabinas({
      t: 'saludo', id: r.insertId, oyente: oyente.slice(0, 60), ciudad: String(b.ciudad ?? '').slice(0, 40) || null, canal, mensaje: mensaje.slice(0, 280), cancion_id: cancion,
    });
  }
  return json({ id: r.insertId, cancion_encontrada: !!cancion }, 201);
});
