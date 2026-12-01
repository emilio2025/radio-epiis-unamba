import { seguro, json } from '../../../lib/http';
import { cerrarSesion } from '../../../lib/auth';
export const POST = seguro(async ({ cookies }) => { await cerrarSesion(cookies); return json({ ok: true }); });
