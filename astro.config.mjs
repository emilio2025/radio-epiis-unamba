// @ts-check
import { defineConfig } from 'astro/config';
import tailwindcss from '@tailwindcss/vite';
import node from '@astrojs/node';

// Astro 6 + Tailwind CSS 4. Salida «server» con el adaptador de Node: un solo proceso sirve
// las páginas, la API REST (src/pages/api) y los audios (public/audio), conectado a MySQL.
export default defineConfig({
  output: 'server',
  adapter: node({ mode: 'middleware' }),
  security: { checkOrigin: true },
  vite: { plugins: [tailwindcss()] },
});
