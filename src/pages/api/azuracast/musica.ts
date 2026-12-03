// Carga en AzuraCast la música legal de la radio (database/musica_libre.json → public/audio/libre/):
// cada pieza entra a la lista «Sol Andino · <género>» con su título y artista. Corre en segundo plano.
import fs from 'node:fs';
import path from 'node:path';
import { seguro, json, error } from '../../../lib/http';
import { subirAzura, azuraConfigurado } from '../../../lib/azuracast';

type Pieza = { id: string; titulo: string; artista: string; genero: string };
const avance = { corriendo: false, hechas: 0, total: 0, fallos: [] as string[], fin: 0 };

export const GET = seguro(async () => json(avance));
export const POST = seguro(async ({ locals }) => {
  if (locals.usuario.rol !== 'administrador') return error(403, 'Solo un administrador puede cargar música en AzuraCast');
  if (!azuraConfigurado()) return error(409, 'AzuraCast no está configurado', 'Agrega AZURACAST_URL y AZURACAST_KEY al archivo .env.');
  if (avance.corriendo) return json(avance);
  const lista: Pieza[] = JSON.parse(fs.readFileSync(path.resolve('database', 'musica_libre.json'), 'utf8'));
  const hay = lista.filter((m) => fs.existsSync(path.resolve('public', 'audio', 'libre', `${m.id}.mp3`)));
  if (!hay.length) return error(409, 'La música todavía no se descargó', 'Ejecuta instalar.bat con internet para bajarla de Wikimedia Commons.');
  Object.assign(avance, { corriendo: true, hechas: 0, total: hay.length, fallos: [], fin: 0 });
  (async () => {
    for (const m of hay) {
      try { await subirAzura(`${m.id}.mp3`, fs.readFileSync(path.resolve('public', 'audio', 'libre', `${m.id}.mp3`)), m); }
      catch (e) { avance.fallos.push(`${m.titulo}: ${(e as Error).message}`); }
      avance.hechas++;
    }
    avance.corriendo = false; avance.fin = Date.now();
  })();
  return json(avance, 202);
});
