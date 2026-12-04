// La laptop que tiene AzuraCast avisa aquí su dirección pública (túnel de Cloudflare) cada vez que cambia.
// Solo la acepta si trae la misma clave API de AzuraCast que tiene este servidor y si es un túnel *.trycloudflare.com.
import type { APIRoute } from 'astro';
import { fijarBaseAzura, baseAzura, claveAzura } from '../../../lib/azuracast';

export const POST: APIRoute = async ({ request }) => {
  const clave = claveAzura();
  if (!clave || request.headers.get('x-tunel-clave') !== clave) return new Response(JSON.stringify({ error: 'No autorizado' }), { status: 401 });
  const { url } = (await request.json().catch(() => ({}))) as { url?: string };
  if (!url || !/^https:\/\/[a-z0-9-]+\.trycloudflare\.com\/?$/.test(url)) return new Response(JSON.stringify({ error: 'Dirección no válida' }), { status: 400 });
  const antes = baseAzura();
  if (antes !== url.replace(/\/$/, '')) await fijarBaseAzura(url);
  return new Response(JSON.stringify({ ok: true, cambio: antes !== baseAzura(), url: baseAzura() }), { headers: { 'Content-Type': 'application/json' } });
};
