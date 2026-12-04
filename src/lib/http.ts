// Respuestas JSON y errores humanizados comunes a toda la API.
export const json = (datos: unknown, status = 200, extra: Record<string, string> = {}) =>
  new Response(JSON.stringify(datos), { status, headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', ...extra } });

export const error = (status: number, mensaje: string, detalle?: string) => json({ error: mensaje, detalle }, status);

export async function cuerpo<T = Record<string, unknown>>(req: Request): Promise<T> {
  try { return (await req.json()) as T; } catch { return {} as T; }
}

/** Envuelve un endpoint: si MySQL falla, responde 503 con un mensaje claro en lugar de una pantalla rota. */
export const seguro = (fn: (ctx: any) => Promise<Response>) => async (ctx: any) => {
  try { return await fn(ctx); }
  catch (e: any) {
    console.error('[API]', ctx.request.method, new URL(ctx.request.url).pathname, e?.code ?? '', e?.message);
    if (['ECONNREFUSED', 'PROTOCOL_CONNECTION_LOST', 'ER_ACCESS_DENIED_ERROR', 'ER_BAD_DB_ERROR', 'ETIMEDOUT'].includes(e?.code))
      return error(503, 'La base de datos no responde', 'Revisa que MySQL esté encendido y que la configuración (.env) sea correcta.');
    if (e?.claro) return error(409, e.message, e.detalle ?? 'Revisa el panel de AzuraCast o inténtalo otra vez.');
    return error(500, 'Algo falló en el servidor', 'El error quedó registrado. Intenta de nuevo en unos segundos.');
  }
};
