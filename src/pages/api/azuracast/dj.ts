// Credenciales del Web DJ para que la cabina mande el micrófono al stream de AzuraCast (solo con sesión)
import { seguro, json, error } from '../../../lib/http';
import { djAzura, azuraConfigurado, npAzura } from '../../../lib/azuracast';
export const GET = seguro(async () => {
  if (!azuraConfigurado() || !(await npAzura())) return error(409, 'AzuraCast no está disponible');
  return json(djAzura(), 200, { 'Cache-Control': 'no-store' });
});
