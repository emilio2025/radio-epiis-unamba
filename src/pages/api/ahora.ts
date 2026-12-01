// Público: lo que suena ahora (lo usan la cabina y la página /escuchar de los oyentes)
import { seguro, json } from '../../lib/http';
import { ahora } from '../../lib/radio';
export const GET = seguro(async () => json(await ahora()));
