// Estado del servicio (Railway lo usa para saber si la app está viva)
import { seguro, json } from '../../lib/http';
import { uno } from '../../lib/db';
export const GET = seguro(async () => {
  const t = Date.now();
  const r = await uno<{ canciones: number }>('SELECT COUNT(*) AS canciones FROM canciones');
  return json({ ok: true, mysql: 'conectado', canciones: r!.canciones, ms: Date.now() - t });
});
