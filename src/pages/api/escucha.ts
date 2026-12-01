// Latido del reproductor de /escuchar (cada 30 s): cuenta oyentes reales conectados
import { seguro, json, cuerpo } from '../../lib/http';
import { uno, ejecutar } from '../../lib/db';
const DISP = ['Celular', 'Computadora', 'Radio por internet / TV', 'Parlante inteligente'];
export const POST = seguro(async ({ request }) => {
  const b = await cuerpo<{ id?: number; movil?: boolean }>(request);
  if (b.id) {
    const r = await ejecutar('UPDATE escuchas SET ultimo = UTC_TIMESTAMP() WHERE id = ? AND ultimo > UTC_TIMESTAMP() - INTERVAL 10 MINUTE', [Number(b.id)]);
    if (r.affectedRows) return json({ id: Number(b.id) });
  }
  const r = await ejecutar("INSERT INTO escuchas (inicio, ultimo, dispositivo, canal, ciudad) VALUES (UTC_TIMESTAMP(), UTC_TIMESTAMP(), ?, 'Web y app', 'Abancay')", [b.movil ? DISP[0] : DISP[1]]);
  // La hora en curso del agregado refleja el pico real si los oyentes en vivo lo superan
  const n = (await uno<{ n: number }>('SELECT COUNT(*) AS n FROM escuchas WHERE ultimo > UTC_TIMESTAMP() - INTERVAL 60 SECOND'))!.n;
  await ejecutar("INSERT INTO audiencia_hora (momento, oyentes, pico) VALUES (DATE_FORMAT(UTC_TIMESTAMP(), '%Y-%m-%d %H:00:00'), ?, ?) ON DUPLICATE KEY UPDATE pico = GREATEST(pico, VALUES(pico))", [n, n]);
  return json({ id: r.insertId }, 201);
});
