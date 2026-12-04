// Instala la base de datos de Radio EPIIS en el MySQL configurado (.env, o DATABASE_URL / MYSQL_URL en Railway).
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
  // La radio pasó a llamarse «Radio EPIIS» (sugerencia de la docente): emisora, jingles, pautas y correos
  await c.query("UPDATE artistas SET nombre = 'Radio EPIIS' WHERE nombre = 'Radio Sol Andino'");
  for (const [viejo, nuevo] of [['ID «La voz de Apurímac»', 'ID «La radio de la EPIIS»'], ['ID «Sol Andino 98.7»', 'ID «Radio EPIIS»']]) {
    await c.query('UPDATE canciones SET titulo = ? WHERE titulo = ?', [nuevo, viejo]);
    await c.query('UPDATE pautas SET nombre = ? WHERE nombre = ?', [nuevo, viejo]);
  }
  // ID nuevo con voz de locutor: «¡Radio EPIIS! La voz de Ingeniería Informática y Sistemas… ¡de la UNAMBA!»
  await c.query("UPDATE pautas SET nombre = 'ID «Radio EPIIS»' WHERE audio = 'pautas/p03.mp3' AND nombre <> 'ID «Radio EPIIS»'");
  await c.query("UPDATE usuarios SET correo = REPLACE(correo, '@solandino.pe', '@epiis.pe') WHERE correo LIKE '%@solandino.pe'");
  // Las grabaciones antiguas de Wikimedia se retiraron (no se entendían las voces): quedan desactivadas
  await c.query("UPDATE canciones c JOIN audios au ON au.id = c.audio_id SET c.activa = 0 WHERE au.archivo LIKE 'libre/%'");
  await registrarMusicaReal();
  await registrarJamendoLocal();
}

// Música real y legal (database/musica_libre.json, bajada a public/audio/libre por descargar_musica.mjs):
// cada pieza descargada entra como canción con su audio propio y en las listas de su género.
/** Música de respaldo bajada de Jamendo al construir (Railway): public/audio/jamendo/catalogo.json */
async function registrarJamendoLocal() {
  const cat = path.join(DIR, '..', 'public', 'audio', 'jamendo', 'catalogo.json');
  if (!fs.existsSync(cat)) return;
  let n = 0;
  for (const p of JSON.parse(fs.readFileSync(cat, 'utf8'))) {
    const archivo = `jamendo/${p.id}.mp3`;
    const [[ya]] = await c.query('SELECT id FROM audios WHERE archivo = ?', [archivo]); if (ya) continue;
    await c.query('INSERT IGNORE INTO generos (nombre) VALUES (?)', [p.genero]);
    const [[g]] = await c.query('SELECT id FROM generos WHERE nombre = ?', [p.genero]);
    await c.query('INSERT IGNORE INTO artistas (nombre) VALUES (?)', [p.artista]);
    const [[a]] = await c.query('SELECT id FROM artistas WHERE nombre = ?', [p.artista]);
    const [au] = await c.query('INSERT INTO audios (archivo, duracion_s, bpm, lufs) VALUES (?, ?, 0, -14)', [archivo, p.duracion]);
    const [can] = await c.query('INSERT INTO canciones (titulo, artista_id, genero_id, audio_id) VALUES (?, ?, ?, ?)', [p.titulo, a.id, g.id, au.insertId]);
    await c.query("INSERT IGNORE INTO listas (nombre, tono, hora_ini, hora_fin, activa) VALUES (?, 'violet', '00:00', '23:59:59', 1)", [`${p.genero} EPIIS`]);
    const [[l]] = await c.query('SELECT id FROM listas WHERE nombre = ?', [`${p.genero} EPIIS`]);
    await c.query('INSERT IGNORE INTO lista_canciones (lista_id, cancion_id, orden) SELECT ?, ?, COALESCE(MAX(orden), 0) + 1 FROM lista_canciones WHERE lista_id = ?', [l.id, can.insertId, l.id]);
    n++;
  }
  if (n) console.log(`· Música de respaldo (Jamendo): ${n} canciones registradas`);
}

async function registrarMusicaReal() {
  const lista = JSON.parse(fs.readFileSync(path.join(DIR, 'musica_libre.json'), 'utf8'));
  let n = 0;
  for (const m of lista) {
    const archivo = `libre/${m.id}.mp3`;
    if (!fs.existsSync(path.join(DIR, '..', 'public', 'audio', archivo))) continue;
    const [[ya]] = await c.query('SELECT id FROM audios WHERE archivo = ?', [archivo]); if (ya) continue;
    await c.query('INSERT IGNORE INTO generos (nombre) VALUES (?)', [m.genero]);
    const [[g]] = await c.query('SELECT id FROM generos WHERE nombre = ?', [m.genero]); if (!g) continue;
    await c.query('INSERT IGNORE INTO artistas (nombre) VALUES (?)', [m.artista]);
    const [[a]] = await c.query('SELECT id FROM artistas WHERE nombre = ?', [m.artista]);
    const [au] = await c.query('INSERT INTO audios (archivo, duracion_s, bpm, lufs) VALUES (?, ?, 0, -16)', [archivo, m.duracion]);
    const [can] = await c.query('INSERT INTO canciones (titulo, artista_id, genero_id, audio_id, anio) VALUES (?, ?, ?, ?, ?)', [m.titulo, a.id, g.id, au.insertId, m.anio]);
    await c.query(`INSERT IGNORE INTO lista_canciones (lista_id, cancion_id, orden)
      SELECT lc.lista_id, ?, MAX(lc.orden) + 1 FROM lista_canciones lc JOIN canciones x ON x.id = lc.cancion_id WHERE x.genero_id = ? GROUP BY lc.lista_id`, [can.insertId, g.id]);
    // Géneros nuevos (rock, electrónica, hip hop…): sin lista propia todavía → se crea «<Género> EPIIS» todo el día
    const [[enLista]] = await c.query('SELECT COUNT(*) AS n FROM lista_canciones WHERE cancion_id = ?', [can.insertId]);
    if (!enLista.n) {
      await c.query("INSERT IGNORE INTO listas (nombre, tono, hora_ini, hora_fin, activa) VALUES (?, 'violet', '00:00', '23:59:59', 1)", [`${m.genero} EPIIS`]);
      const [[l]] = await c.query('SELECT id FROM listas WHERE nombre = ?', [`${m.genero} EPIIS`]);
      await c.query('INSERT IGNORE INTO lista_canciones (lista_id, cancion_id, orden) SELECT ?, ?, COALESCE(MAX(orden), 0) + 1 FROM lista_canciones WHERE lista_id = ?', [l.id, can.insertId, l.id]);
    }
    n++;
  }
  if (n) console.log(`· ${n} canciones reales (Wikimedia Commons) registradas`);
}

if (soloSiVacia) {
  const [t] = await c.query("SELECT COUNT(*) AS n FROM information_schema.tables WHERE table_schema = ? AND table_name = 'canciones'", [base]);
  if (t[0].n) { await actualizar(); console.log(`✓ La base «${base}» ya tiene datos: no se borran (solo se actualizaron las pautas y la música real).`); await c.end(); process.exit(0); }
}

// Datos frescos: el historial (emisiones, audiencia, pedidos) termina en la hora actual
console.log('· Generando los datos (1000 canciones, 30 días de emisiones y audiencia)…');
execFileSync(process.execPath, [path.join(DIR, 'generar_seed.mjs')], { stdio: 'inherit' });

const t0 = Date.now();
console.log(`· Creando las tablas en «${base}»…`);
await c.query(fs.readFileSync(path.join(DIR, 'schema.sql'), 'utf8'));
console.log('· Cargando los datos…');
await c.query(fs.readFileSync(path.join(DIR, 'seed.sql'), 'utf8'));
// Canciones que el personal subió en esta laptop (carpeta subidas/): se vuelven a registrar
const cat = path.join(DIR, '..', 'subidas', 'catalogo.json');
if (fs.existsSync(cat)) {
  let n = 0;
  for (const s of JSON.parse(fs.readFileSync(cat, 'utf8'))) {
    if (!fs.existsSync(path.join(DIR, '..', s.archivo))) continue;
    const [[g]] = await c.query('SELECT id FROM generos WHERE nombre = ?', [s.genero]); if (!g) continue;
    await c.query('INSERT IGNORE INTO artistas (nombre) VALUES (?)', [s.artista]);
    const [[a]] = await c.query('SELECT id FROM artistas WHERE nombre = ?', [s.artista]);
    const [au] = await c.query('INSERT INTO audios (archivo, duracion_s, bpm, lufs) VALUES (?, ?, 0, -14)', [s.archivo, s.duracion]);
    const [can] = await c.query('INSERT INTO canciones (titulo, artista_id, genero_id, audio_id, anio) VALUES (?, ?, ?, ?, ?)', [s.titulo, a.id, g.id, au.insertId, s.anio]);
    await c.query(`INSERT IGNORE INTO lista_canciones (lista_id, cancion_id, orden)
      SELECT lc.lista_id, ?, MAX(lc.orden) + 1 FROM lista_canciones lc JOIN canciones x ON x.id = lc.cancion_id WHERE x.genero_id = ? GROUP BY lc.lista_id`, [can.insertId, g.id]);
    n++;
  }
  if (n) console.log(`· ${n} ${n === 1 ? 'canción subida' : 'canciones subidas'} en esta laptop se volvieron a registrar`);
}
await registrarMusicaReal();
await registrarJamendoLocal();
const [r] = await c.query(`SELECT (SELECT COUNT(*) FROM canciones) AS canciones, (SELECT COUNT(*) FROM emisiones) AS emisiones,
  (SELECT COUNT(*) FROM pedidos) AS pedidos, (SELECT COUNT(*) FROM escuchas) AS escuchas, (SELECT COUNT(*) FROM usuarios) AS usuarios`);
console.log(`\n✓ Base «${base}» lista en ${((Date.now() - t0) / 1000).toFixed(1)} s:`, r[0]);
console.log('  Usuarios de prueba: admin@epiis.pe / Admin2026!  ·  operador@epiis.pe / Operador2026!\n');
await c.end();
