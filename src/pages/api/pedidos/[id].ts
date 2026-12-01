// Marcar un pedido como leído o descartado; «sonar» además lo pone primero en la cola del AutoDJ
import { seguro, json, error, cuerpo } from '../../../lib/http';
import { uno, ejecutar } from '../../../lib/db';
import { encolar } from '../../../lib/radio';
export const PATCH = seguro(async ({ params, request }) => {
  const id = Number(params.id), { estado, sonar } = await cuerpo<{ estado?: string; sonar?: boolean }>(request);
  const p = await uno<{ cancion_id: number | null }>('SELECT cancion_id FROM pedidos WHERE id = ?', [id]);
  if (!p) return error(404, 'Ese pedido ya no existe');
  if (estado && ['nuevo', 'leido', 'descartado'].includes(estado)) await ejecutar('UPDATE pedidos SET estado = ? WHERE id = ?', [estado, id]);
  if (sonar && p.cancion_id) await encolar(p.cancion_id, 'pedido', id);
  return json({ ok: true });
});
