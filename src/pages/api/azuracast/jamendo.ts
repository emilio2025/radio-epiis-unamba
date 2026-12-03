// Trae música de Jamendo (en español, con voz, popular) y la sube a AzuraCast. Corre en segundo plano.
import { seguro, json, error } from '../../../lib/http';
import { subirAzura, azuraConfigurado } from '../../../lib/azuracast';
import { buscarJamendo, bajarJamendo, guardarCreditos, creditosJamendo, registrarJamendo, jamendoConfigurado } from '../../../lib/jamendo';

const avance = { corriendo: false, fase: '', hechas: 0, total: 0, fallos: [] as string[], fin: 0 };

export const GET = seguro(async () => json({ ...avance, configurado: jamendoConfigurado(), creditos: creditosJamendo() }));
export const POST = seguro(async ({ locals }) => {
  if (locals.usuario.rol !== 'administrador') return error(403, 'Solo un administrador puede traer música');
  if (!azuraConfigurado()) return error(409, 'AzuraCast no está configurado', 'Agrega AZURACAST_URL y AZURACAST_KEY al archivo .env.');
  if (!jamendoConfigurado()) return error(409, 'Falta la clave de Jamendo', 'Agrega JAMENDO_CLIENT_ID al archivo .env (devportal.jamendo.com).');
  if (avance.corriendo) return json(avance);
  Object.assign(avance, { corriendo: true, fase: 'Buscando canciones en Jamendo…', hechas: 0, total: 0, fallos: [], fin: 0 });
  (async () => {
    try {
      const lista = await buscarJamendo();
      Object.assign(avance, { total: lista.length, fase: 'Bajando y subiendo a AzuraCast…' });
      const ok = [];
      for (const p of lista) {
        try { await subirAzura(`${p.id}.mp3`, await bajarJamendo(p), p); await registrarJamendo(p); ok.push(p); }
        catch (e) { avance.fallos.push(`${p.titulo}: ${(e as Error).message}`); }
        avance.hechas++;
      }
      guardarCreditos(ok);
      avance.fase = `Listo: ${ok.length} canciones nuevas en AzuraCast`;
    } catch (e) { avance.fallos.push((e as Error).message); avance.fase = 'No se pudo completar'; }
    avance.corriendo = false; avance.fin = Date.now();
  })();
  return json(avance, 202);
});
