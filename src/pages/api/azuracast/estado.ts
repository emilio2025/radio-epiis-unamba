// Estado de la conexión con AzuraCast (para la cabina y la pantalla /azuracast)
import { seguro, json } from '../../../lib/http';
import { estadoAzura } from '../../../lib/azuracast';
export const GET = seguro(async () => json(await estadoAzura()));
