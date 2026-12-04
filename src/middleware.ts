// Middleware: identifica al usuario en cada petición y protege las rutas privadas.
//  · Páginas privadas sin sesión → /login?vuelta=… · API privada sin sesión → 401 JSON.
//  · Escrituras de administración (parrilla, borrar canciones, usuarios) → solo rol administrador (403).
import { defineMiddleware } from 'astro:middleware';
import { usuarioDe, COOKIE } from './lib/auth';

const PUBLICAS = ['/login', '/escuchar', '/404', '/500', '/sin-red', '/offline.html'];
const API_PUBLICA = ['/api/auth/login', '/api/ahora', '/api/azuracast/tunel', '/api/sin-red/paquete', '/api/escucha', '/api/salud', '/api/canciones/buscar'];
const esPublica = (p: string, m: string) =>
  PUBLICAS.includes(p) || API_PUBLICA.includes(p) || (p === '/api/pedidos' && m === 'POST') || !p.startsWith('/api') && /\.[a-z0-9]+$/i.test(p);
const SOLO_ADMIN: [RegExp, string[]][] = [
  [/^\/api\/parrilla/, ['POST', 'PATCH', 'PUT', 'DELETE']],
  [/^\/api\/canciones\/\d+$/, ['DELETE']],
  [/^\/api\/listas/, ['POST', 'DELETE']],
];

export const onRequest = defineMiddleware(async (ctx, next) => {
  const p = ctx.url.pathname.replace(/\/$/, '') || '/', m = ctx.request.method;
  let usuario = null;
  try { usuario = await usuarioDe(ctx.cookies.get(COOKIE)?.value); } catch { /* sin base de datos: se trata como sin sesión */ }
  ctx.locals.usuario = usuario;
  if (esPublica(p, m)) return next();
  if (!usuario) {
    // Un oyente que abre la dirección principal (o la app instalada) va directo a escuchar la radio;
    // el personal entra a la cabina con el botón «Cabina» de esa página.
    if (p === '/') return ctx.redirect('/escuchar');
    if (p.startsWith('/api')) return new Response(JSON.stringify({ error: 'Tu sesión terminó', detalle: 'Vuelve a ingresar para continuar.' }), { status: 401, headers: { 'Content-Type': 'application/json' } });
    return ctx.redirect(`/login?vuelta=${encodeURIComponent(p)}`);
  }
  if (usuario.rol !== 'administrador' && SOLO_ADMIN.some(([re, ms]) => re.test(p) && ms.includes(m)))
    return new Response(JSON.stringify({ error: 'Esta acción es solo para administradores', detalle: 'Pídele a un administrador que la haga o que te cambie de rol.' }), { status: 403, headers: { 'Content-Type': 'application/json' } });
  return next();
});
