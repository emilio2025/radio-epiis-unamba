import { seguro, json } from '../../../lib/http';
import { saltar } from '../../../lib/radio';
export const POST = seguro(async ({ locals }) => json(await saltar(locals.usuario.id)));
