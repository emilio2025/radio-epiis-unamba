// Deja AzuraCast listo para una radio real: acepta pedidos de canciones y tiene la cuenta del locutor
// (Web DJ) con la que la cabina transmite su micrófono al stream. Reinicia la estación al final.
import { seguro, json, error } from '../../../lib/http';
import { prepararAzura, azuraConfigurado } from '../../../lib/azuracast';
export const POST = seguro(async ({ locals }) => {
  if (locals.usuario.rol !== 'administrador') return error(403, 'Solo un administrador puede preparar AzuraCast');
  if (!azuraConfigurado()) return error(409, 'AzuraCast no está configurado');
  return json(await prepararAzura());
});
