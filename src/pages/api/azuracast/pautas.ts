// Tanda comercial dentro del stream de AzuraCast: sube las cuñas y avisos vigentes a «EPIIS · Publicidad»
// (suena sola cada 4 canciones) y el ID de la emisora a «EPIIS · Identificación» (cada 6). Así la publicidad
// se escucha en el stream aunque nadie esté en la cabina; la cabina sigue pudiendo lanzar cualquier pauta al momento.
import fs from 'node:fs';
import path from 'node:path';
import { seguro, json, error } from '../../../lib/http';
import { sql } from '../../../lib/db';
import { subirPautaAzura, azuraConfigurado } from '../../../lib/azuracast';

export const POST = seguro(async ({ locals }) => {
  if (locals.usuario.rol !== 'administrador') return error(403, 'Solo un administrador puede programar la tanda comercial');
  if (!azuraConfigurado()) return error(409, 'AzuraCast no está configurado');
  const pautas = await sql<{ id: number; nombre: string; tipo: string; audio: string }>(
    `SELECT id, nombre, tipo, audio FROM pautas WHERE audio IS NOT NULL AND audio <> 'HORA' AND (vigente_hasta IS NULL OR vigente_hasta >= CURDATE())`);
  const hechas: string[] = [], fallos: string[] = [];
  for (const p of pautas) {
    const archivo = path.resolve('public', 'audio', p.audio);
    if (!fs.existsSync(archivo)) { fallos.push(`${p.nombre}: falta el audio`); continue; }
    const esId = p.tipo === 'JINGLE' || /^ID /.test(p.nombre);
    try {
      await subirPautaAzura(path.basename(p.audio), fs.readFileSync(archivo), { titulo: p.nombre, lista: esId ? 'EPIIS · Identificación' : 'EPIIS · Publicidad', cada: esId ? 6 : 4 });
      hechas.push(p.nombre);
    } catch (e) { fallos.push(`${p.nombre}: ${(e as Error).message}`); }
  }
  return json({ ok: true, subidas: hechas.length, hechas, fallos });
});
