// Instala la base de datos de Radio Sol Andino en el MySQL configurado (.env, o DATABASE_URL / MYSQL_URL en Railway).
//   node database/importar.mjs              → regenera los datos con la fecha de hoy y los carga (borra lo que hubiera)
//   node database/importar.mjs --si-vacia   → solo si la base aún no tiene tablas (lo usa el arranque en Railway)
// Equivale a importar database/g1_radio.sql en phpMyAdmin o MySQL Workbench.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';
import mysql from 'mysql2/promise';

const DIR = path.dirname(fileURLToPath(import.meta.url));
const env = process.env, urlCruda = env.DATABASE_URL ?? env.MYSQL_URL;
const ssl = /ssl-mode=required/i.test(urlCruda ?? '') || env.DB_SSL === '1' ? { rejectUnauthorized: false } : undefined;
const url = urlCruda?.replace(/\?.*$/, '');
const soloSiVacia = process.argv.includes('--si-vacia');

const base = url ? new URL(url).pathname.slice(1) : env.DB_NAME ?? 'g1_radio';
const conexion = url
  ? { uri: url.replace(/\/[^/]*$/, '/'), ssl, multipleStatements: true, charset: 'utf8mb4', allowPublicKeyRetrieval: true }
  : { host: env.DB_HOST ?? '127.0.0.1', port: Number(env.DB_PORT ?? 3306), user: env.DB_USER ?? 'root', password: env.DB_PASSWORD ?? '', ssl, multipleStatements: true, charset: 'utf8mb4', allowPublicKeyRetrieval: true };

let c;
try { c = await mysql.createConnection(conexion); }
catch (e) {
  console.error(`\n✗ No pude conectarme a MySQL (${e.code ?? e.message}).`);
  console.error('  Revisa que MySQL esté encendido y que usuario y contraseña del archivo .env sean correctos.\n');
  process.exit(1);
}
await c.query("SET time_zone = '+00:00'");
await c.query(`CREATE DATABASE IF NOT EXISTS \`${base}\` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci`);
await c.query(`USE \`${base}\``);

// Actualiza una base ya instalada sin borrar sus datos (p. ej. la de Railway): audio de las pautas
async function actualizar() {
  const [col] = await c.query("SELECT COUNT(*) AS n FROM information_schema.columns WHERE table_schema = ? AND table_name = 'pautas' AND column_name = 'audio'", [base]);
  if (!col[0].n) await c.query('ALTER TABLE pautas ADD COLUMN audio VARCHAR(120) NULL AFTER duracion_s');
  const ruta = path.join(DIR, 'pautas_audio.json');
  if (fs.existsSync(ruta)) for (const [id, a] of Object.entries(JSON.parse(fs.readFileSync(ruta, 'utf8'))))
    await c.query('UPDATE pautas SET audio = ?, duracion_s = ? WHERE id = ?', [a.audio, a.dur, Number(id)]);
  // Las canciones «Ana María» pasaron a llamarse «Emilio» (y los pedidos de oyentes que las mencionan)
  await c.query("UPDATE canciones SET titulo = REPLACE(titulo, 'Ana María', 'Emilio') WHERE titulo LIKE '%Ana María%'");
  await c.query("UPDATE pedidos SET mensaje = REPLACE(mensaje, 'Ana María', 'Emilio') WHERE mensaje LIKE '%Ana María%'");
}

if (soloSiVacia) {
  const [t] = await c.query("SELECT COUNT(*) AS n FROM information_schema.tables WHERE table_schema = ? AND table_name = 'canciones'", [base]);
  if (t[0].n) { await actualizar(); console.log(`✓ La base «${base}» ya tiene datos: no se borran (solo se actualizó el audio de las pautas).`); await c.end(); process.exit(0); }
}

// Datos frescos: el historial (emisiones, audiencia, pedidos) termina en la hora actual
console.log('· Generando los datos (1000 canciones, 30 días de emisiones y audiencia)…');
execFileSync(process.execPath, [path.join(DIR, 'generar_seed.mjs')], { stdio: 'inherit' });

const t0 = Date.now();
console.log(`· Creando las tablas en «${base}»…`);
await c.query(fs.readFileSync(path.join(DIR, 'schema.sql'), 'utf8'));
console.log('· Cargando los datos…');
await c.query(fs.readFileSync(path.join(DIR, 'seed.sql'), 'utf8'));
const [r] = await c.query(`SELECT (SELECT COUNT(*) FROM canciones) AS canciones, (SELECT COUNT(*) FROM emisiones) AS emisiones,
  (SELECT COUNT(*) FROM pedidos) AS pedidos, (SELECT COUNT(*) FROM escuchas) AS escuchas, (SELECT COUNT(*) FROM usuarios) AS usuarios`);
console.log(`\n✓ Base «${base}» lista en ${((Date.now() - t0) / 1000).toFixed(1)} s:`, r[0]);
console.log('  Usuarios de prueba: admin@solandino.pe / Admin2026!  ·  operador@solandino.pe / Operador2026!\n');
await c.end();
