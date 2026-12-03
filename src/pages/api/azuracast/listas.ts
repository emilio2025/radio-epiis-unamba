// Listas de reproducción de AzuraCast: verlas y activarlas/desactivarlas desde la cabina (solo administradores)
import { seguro, json, error, cuerpo } from '../../../lib/http';
import { listasAzura, alternarListaAzura } from '../../../lib/azuracast';
export const GET = seguro(async () => json(await listasAzura()));
export const PUT = seguro(async ({ request, locals }) => {
  if (locals.usuario.rol !== 'administrador') return error(403, 'Solo un administrador puede cambiar las listas de AzuraCast');
  const b = await cuerpo<{ id?: number }>(request);
  if (!b.id) return error(400, 'Falta la lista');
  await alternarListaAzura(Number(b.id));
  return json(await listasAzura());
});
