// Genera database/seed.sql: datos coherentes con el dominio de una radio regional de Apurímac.
// Determinista (misma semilla → mismos datos), para que la docente pueda regenerarlo y auditarlo.
// Uso: node database/generar_seed.mjs   (requiere database/audios.json, creado por generar_audios.py)
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import bcrypt from 'bcryptjs';

const DIR = path.dirname(fileURLToPath(import.meta.url));
const audios = JSON.parse(fs.readFileSync(path.join(DIR, 'audios.json'), 'utf8'));

/* ---------- Aleatorio con semilla (mulberry32) ---------- */
let s = 20261207;
const rnd = () => { s |= 0; s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const ent = (a, b) => a + Math.floor(rnd() * (b - a + 1));
const uno = (arr) => arr[Math.floor(rnd() * arr.length)];
const q = (v) => (v === null || v === undefined ? 'NULL' : typeof v === 'number' ? String(v) : `'${String(v).replace(/\\/g, '\\\\').replace(/'/g, "''")}'`);
const fecha = (d) => d.toISOString().slice(0, 19).replace('T', ' ');
const out = [];
const insertar = (tabla, cols, filas, lote = 500) => {
  for (let i = 0; i < filas.length; i += lote)
    out.push(`INSERT INTO ${tabla} (${cols.join(',')}) VALUES\n${filas.slice(i, i + lote).map((f) => `(${f.map(q).join(',')})`).join(',\n')};`);
};

/* ---------- Géneros ---------- */
const GENEROS = [['Huayno', 'mint'], ['Criolla', 'aqua'], ['Cumbia', 'violet'], ['Andina', 'amber'], ['Jingles', 'mint']];
const gid = Object.fromEntries(GENEROS.map(([n], i) => [n, i + 1]));
insertar('generos', ['id', 'nombre', 'tono'], GENEROS.map(([n, t], i) => [i + 1, n, t]));

/* ---------- Audios ---------- */
insertar('audios', ['id', 'archivo', 'duracion_s', 'bpm', 'lufs'], audios.map((a, i) => [i + 1, a.archivo, a.duracion_s, a.bpm, a.lufs]));
const audiosDe = (g) => audios.map((a, i) => ({ ...a, id: i + 1 })).filter((a) => a.genero === g);

/* ---------- Artistas (agrupaciones regionales ficticias + intérpretes de los clásicos que ya muestra la app) ---------- */
const LUGARES = ['Abancay', 'Andahuaylas', 'Chalhuanca', 'Curahuasi', 'Tamburco', 'Antabamba', 'Chincheros', 'Cotabambas', 'Aymaraes', 'Huancarama', 'Lambrama', 'Pacucha', 'Kishuará', 'Talavera', 'San Jerónimo', 'Pampachiri', 'Haquira', 'Chuquibambilla', 'Huanta', 'Pichirhua', 'Circa', 'Mara', 'Tambobamba', 'Ocobamba', 'Huaccana', 'Sañayca', 'Colcabamba', 'Pocohuanca', 'Ampay', 'Pachachaca'];
const PALABRAS = ['Ampay', 'Pachachaca', 'Inti', 'Killa', 'Chaska', 'Wayra', 'Qori', 'Sondor', 'Kiswar', 'Ccollpa', 'Apu', 'Pukara', 'Rumi', 'Sumaq', 'Waylla', 'Kuntur', 'Chiwaku', 'Tika', 'Puquio', 'Ñusta'];
const NOMBRES = ['Rosa', 'Martina', 'Delia', 'Flor', 'Yolanda', 'Elena', 'Sonia', 'Nelly', 'Edith', 'Maribel', 'Juan', 'Pedro', 'Víctor', 'Teófilo', 'Julio', 'Wilber', 'Edwin', 'Raúl', 'Fidel', 'Alcides'];
const APELLIDOS = ['Quispe', 'Huamán', 'Ccahuana', 'Chipana', 'Palomino', 'Ayquipa', 'Sotomayor', 'Huillca', 'Pumacayo', 'Contreras', 'Vargas', 'Céspedes', 'Oscco', 'Ttito', 'Llamocca', 'Salcedo', 'Navarro', 'Alarcón', 'Cuadros', 'Pariona'];
const artistas = new Map(); // nombre → {id, procedencia, generos}
const nuevoArtista = (nombre, proc) => { if (!artistas.has(nombre)) artistas.set(nombre, { id: artistas.size + 1, procedencia: proc }); return artistas.get(nombre).id; };
const CLASICOS = [
  ['Valicha', 'Los Hermanos Ayala', 'Huayno'], ['Adiós pueblo de Ayacucho', 'Trío Ayacucho', 'Huayno'], ['Flor de retama', 'Martina Portocarrero', 'Huayno'],
  ['Vírgenes del Sol', 'Jorge Bravo de Rueda', 'Criolla'], ['Ojos azules', 'Dúo Ayacucho', 'Huayno'], ['La flor de la canela', 'Chabuca Granda', 'Criolla'], ['Cariñito', 'Los Hijos del Sol', 'Cumbia'],
];
CLASICOS.forEach(([, a]) => nuevoArtista(a, null));
const grupos = { Huayno: [], Criolla: [], Cumbia: [], Andina: [] };
const crearGrupos = (g, n, fn) => { while (grupos[g].length < n) { const [nom, proc] = fn(); if (!artistas.has(nom)) grupos[g].push(nuevoArtista(nom, proc)); } };
crearGrupos('Huayno', 60, () => { const l = uno(LUGARES); return [uno([`Los Engreídos de ${l}`, `Trío ${uno(PALABRAS)}`, `Dúo ${uno(PALABRAS)} de ${l}`, `${uno(NOMBRES)} ${uno(APELLIDOS)}`, `Conjunto ${uno(PALABRAS)}`, `Los Hermanos ${uno(APELLIDOS)}`, `${uno(NOMBRES)} ${uno(APELLIDOS)} «La voz de ${l}»`]), `${l}, Apurímac`]; });
crearGrupos('Criolla', 28, () => [uno([`${uno(NOMBRES)} ${uno(APELLIDOS)}`, `Trío Los ${uno(['Romanceros', 'Bohemios', 'Morochucos de Abancay', 'Galanes', 'Troveros'])}`, `Dúo ${uno(['Abanquino', 'Del Recuerdo', 'Serenata', 'Bohemia Andina'])}`, `Conjunto Criollo ${uno(APELLIDOS)}`]), uno(['Lima', 'Abancay', 'Arequipa', 'Cusco'])]);
crearGrupos('Cumbia', 34, () => [uno([`${uno(['Grupo', 'Orquesta', 'Agrupación'])} ${uno(['Fuego', 'Sabor', 'Corazón', 'Estrella', 'Ritmo', 'Pasión', 'Lucero'])} ${uno(['Andino', 'de Apurímac', 'Tropical', 'del Sur', 'Abanquino'])}`, `Los ${uno(['Rebeldes', 'Genios', 'Ángeles', 'Destellos', 'Kintos'])} de ${uno(LUGARES)}`]), uno(LUGARES) + ', Apurímac']);
crearGrupos('Andina', 22, () => { const l = uno(LUGARES); return [uno([`Sikuris de ${l}`, `Conjunto ${uno(PALABRAS)} ${uno(PALABRAS)}`, `Orquesta típica de ${l}`, `Banda de músicos de ${l}`, `Los Danzantes de ${l}`]), `${l}, Apurímac`]; });

/* ---------- Canciones (1000 + 3 identificaciones de la emisora) ---------- */
const SUST = ['palomita', 'flor', 'estrella', 'retama', 'cholita', 'paloma', 'clavelina', 'golondrina', 'zorzal', 'picaflor', 'qantu', 'waylla ichu', 'rosa', 'amapola', 'chinchircuma'];
const QUECHUA = ['Munaskay', 'Sonqoy', 'Llaqtay', 'Waylluy', 'Urpichay', 'Ñañay', 'Mamallay', 'Kuyakusqay', 'Chaska ñawi', 'Qori sisa', 'Puka sisa', 'Yana uma', 'Wayra para', 'Sumaq warma', 'Taytallay', 'Kutimuy', 'Pasñacha', 'Purun sisa', 'Wiqi para', 'Rit’i urqu'];
const MUJERES = ['Rosita', 'Carmencita', 'Juanita', 'Marujita', 'Paulina', 'Teresita', 'Victoria', 'Isabel', 'Luzmila', 'Elenita', 'Emilio', 'Graciela'];
const TIT = {
  Huayno: [() => `${cap(uno(SUST))} de ${uno(LUGARES)}`, () => `Adiós ${uno(LUGARES)}`, () => uno(QUECHUA), () => `${uno(LUGARES)} querido`, () => `Mi ${uno(SUST)} ${uno(['querida', 'andina', 'del alma', 'abanquina', 'de mis sueños'])}`, () => `Ay ${uno(MUJERES)}`, () => `${uno(['Lágrimas', 'Recuerdos', 'Penas', 'Amores', 'Caminos'])} de ${uno(LUGARES)}`, () => `${uno(QUECHUA)} ${uno(['niñay', 'sonqoy', 'urpiy', 'mamay'])}`, () => `Río ${uno(['Pachachaca', 'Apurímac', 'Chalhuanca', 'Pampas', 'Mariño'])}`],
  Criolla: [() => uno(MUJERES), () => `Vals de ${uno(['los recuerdos', 'mi barrio', 'la serenata', 'Abancay', 'la juventud', 'las flores'])}`, () => `${uno(['Amor', 'Rosa', 'Lucero', 'Callejón', 'Balcón'])} de ${uno(['mi vida', 'antaño', 'mis sueños', 'la alameda', 'otoño', 'la plaza'])}`, () => `${uno(['Palomita', 'Corazón', 'Alma', 'Mi tierra'])} ${uno(['criolla', 'limeña', 'abanquina', 'serrana', 'querida'])}`, () => `${uno(['Nunca', 'Siempre', 'Todavía', 'Quizás'])} ${uno(['te olvidaré', 'te esperaré', 'volverás', 'me quieras', 'regreses'])}`],
  Cumbia: [() => `${uno(['Amor', 'Corazón', 'Cariño', 'Beso'])} ${uno(['traicionero', 'de verano', 'prohibido', 'sincero', 'andino', 'de madrugada'])}`, () => `${uno(['Baila', 'Llora', 'Canta', 'Vuelve', 'Olvida'])} ${uno(['conmigo', 'por mí', 'mi amor', 'esta noche', 'otra vez'])}`, () => `Noche de ${uno(['luna', 'fiesta', 'carnaval', 'estrellas', 'lluvia'])}`, () => `${uno(['Mi', 'Tu'])} ${uno(['traición', 'castigo', 'recuerdo', 'ilusión', 'locura'])}`, () => `${uno(['Cumbia', 'Fiesta'])} ${uno(['abanquina', 'del Ampay', 'de Apurímac', 'serrana', 'del sur'])}`],
  Andina: [() => `Sikuri de ${uno(LUGARES)}`, () => `Carnaval de ${uno(LUGARES)}`, () => `Yaraví ${uno(['del caminante', 'de la madrugada', 'triste', 'del ausente', 'de la cosecha'])}`, () => `Kacharpari de ${uno(LUGARES)}`, () => `Danza de tijeras · ${uno(LUGARES)}`, () => `Pasacalle ${uno(LUGARES)}`, () => `Qhaswa ${uno(['del Ampay', 'de la luna', 'de los jóvenes', 'de la cosecha'])}`, () => `Toril de ${uno(LUGARES)}`],
};
function cap(t) { return t[0].toUpperCase() + t.slice(1); }
const PLAN = { Huayno: 420, Criolla: 220, Cumbia: 230, Andina: 127 };
const canciones = []; const vistos = new Set();
const agregar = (titulo, artistaId, genero) => {
  const au = uno(audiosDe(genero));
  canciones.push({ id: canciones.length + 1, titulo, artista_id: artistaId, genero, audio_id: au.id, dur: au.duracion_s, anio: genero === 'Jingles' ? 2026 : ent(1972, 2025), intro: genero === 'Jingles' ? 0 : ent(3, 14) });
};
CLASICOS.forEach(([t, a, g]) => { vistos.add(`${t}|${a}`); agregar(t, artistas.get(a).id, g); });
for (const [g, n] of Object.entries(PLAN)) {
  let k = canciones.filter((c) => c.genero === g).length;
  while (k < n) {
    const t = uno(TIT[g])(), a = uno(grupos[g]), clave = `${t}|${a}`;
    if (vistos.has(clave)) continue;
    vistos.add(clave); agregar(t, a, g); k++;
  }
}
const emisora = nuevoArtista('Radio Sol Andino', 'Abancay, Apurímac');
['ID «La voz de Apurímac»', 'ID «Sol Andino 98.7»', 'Hora exacta'].forEach((t) => agregar(t, emisora, 'Jingles'));
insertar('artistas', ['id', 'nombre', 'procedencia'], [...artistas].map(([n, a]) => [a.id, n, a.procedencia]));
insertar('canciones', ['id', 'titulo', 'artista_id', 'genero_id', 'audio_id', 'anio', 'intro_s'], canciones.map((c) => [c.id, c.titulo, c.artista_id, gid[c.genero], c.audio_id, c.anio, c.intro]));

/* ---------- Listas del AutoDJ ---------- */
const LISTAS = [
  ['Mañanas andinas', 'mint', '06:00', '11:00', 1, ['Huayno', 'Andina'], 64],
  ['Música criolla', 'aqua', '12:00', '13:00', 1, ['Criolla'], 40],
  ['Huaynos de oro', 'amber', '16:00', '18:00', 1, ['Huayno'], 88],
  ['Tropical del sábado', 'violet', '15:00', '19:00', 1, ['Cumbia'], 70],
  ['Noche suave', 'violet', '22:00', '23:59', 0, ['Criolla', 'Andina'], 120],
];
insertar('listas', ['id', 'nombre', 'tono', 'hora_ini', 'hora_fin', 'activa'], LISTAS.map((l, i) => [i + 1, l[0], l[1], l[2], l[3], l[4]]));
const lc = [], porLista = {};
LISTAS.forEach((l, i) => {
  const pool = canciones.filter((c) => l[5].includes(c.genero));
  const elegidas = new Set(i === 0 ? [1, 2, 3, 5] : []);
  while (elegidas.size < l[6]) elegidas.add(uno(pool).id);
  porLista[i + 1] = [...elegidas];
  porLista[i + 1].forEach((cid, k) => lc.push([i + 1, cid, k + 1]));
});
insertar('lista_canciones', ['lista_id', 'cancion_id', 'orden'], lc);

/* ---------- Conductores, programas y parrilla ---------- */
const CONDUCTORES = ['Ana López', 'Lucía Ccahuana', 'Jhon Palomino', 'Carlos Huamán', 'Rosa Huamán', 'Emilio Paniagua', 'Jeancarlos Barauna', 'Enlace parroquial'];
const cid = Object.fromEntries(CONDUCTORES.map((c, i) => [c, i + 1]));
insertar('conductores', ['id', 'nombre', 'telefono'], CONDUCTORES.map((c, i) => [i + 1, c, `9${ent(10000000, 99999999)}`]));
const PROGRAMAS = [
  ['Mañanas andinas', 'Magazine', 'aqua', 1], ['Noticiero regional', 'Noticias', 'amber', null], ['Música criolla', 'Música', 'mint', 2],
  ['Saludos y dedicatorias', 'En vivo', 'coral', null], ['Tarde deportiva', 'Deportes', 'violet', null], ['Huaynos de oro', 'Música', 'mint', 3],
  ['La voz de Apurímac', 'Magazine', 'aqua', null], ['Sábado en familia', 'Magazine', 'aqua', null], ['Fútbol regional en vivo', 'Deportes', 'violet', null],
  ['Misa dominical', 'Especial', 'amber', null], ['Domingo andino', 'Magazine', 'aqua', 1], ['Tropical del sábado', 'Música', 'mint', 4], ['Noche suave', 'Música', 'mint', 5],
];
const pid = Object.fromEntries(PROGRAMAS.map((p, i) => [p[0], i + 1]));
insertar('programas', ['id', 'nombre', 'tipo', 'tono', 'lista_id'], PROGRAMAS.map((p, i) => [i + 1, p[0], p[1], p[2], p[3]]));
const H = [];
const hor = (dia, ini, fin, prog, cond) => H.push([pid[prog], dia, ini, fin, cond ? cid[cond] : null]);
for (let d = 0; d < 5; d++) {
  hor(d, '06:00', '11:00', 'Mañanas andinas', 'Ana López');
  hor(d, '11:00', '12:00', 'Noticiero regional', 'Lucía Ccahuana');
  hor(d, '12:00', '13:00', 'Música criolla', null);
  hor(d, '13:00', '14:00', 'Saludos y dedicatorias', 'Jhon Palomino');
  hor(d, '14:00', '16:00', 'Tarde deportiva', d === 0 ? null : 'Rosa Huamán');
  hor(d, '16:00', '18:00', 'Huaynos de oro', null);
  hor(d, '18:00', '19:00', 'La voz de Apurímac', 'Carlos Huamán');
  hor(d, '22:00', '23:59', 'Noche suave', null);
}
hor(5, '06:00', '10:00', 'Huaynos de oro', null); hor(5, '10:00', '13:00', 'Sábado en familia', 'Ana López');
// El sábado de 16:00 a 18:00 queda libre a propósito: es la tarea 2 de las pruebas con usuarios (Act. 26)
hor(5, '13:00', '15:00', 'Saludos y dedicatorias', 'Jhon Palomino'); hor(5, '15:00', '16:00', 'Huaynos de oro', null); hor(5, '18:00', '21:00', 'Tropical del sábado', null);
hor(6, '07:00', '09:00', 'Misa dominical', 'Enlace parroquial'); hor(6, '09:00', '13:00', 'Domingo andino', 'Rosa Huamán'); hor(6, '13:00', '19:00', 'Huaynos de oro', null);
insertar('horarios', ['programa_id', 'dia', 'hora_ini', 'hora_fin', 'conductor_id'], H);

/* ---------- Anunciantes y pautas ---------- */
const ANUNCIANTES = ['Ferretería El Sol', 'Pollería Don Lucho', 'Municipalidad de Abancay', 'Farmacia Salud+', 'Botica Santa Rosa', 'Panadería La Abanquina', 'Transportes Señor de Animas', 'Ópticas Visión Andina', 'Cooperativa Los Andes', 'Mueblería El Carpintero', 'Academia Pre UNAMBA', 'Restaurante El Mirador del Ampay', 'Agroveterinaria Pachachaca', 'Hostal Imperial Abancay', 'Librería El Estudiante', 'Grifo Santa Catalina'];
insertar('anunciantes', ['id', 'nombre', 'contacto'], ANUNCIANTES.map((a, i) => [i + 1, a, `${uno(NOMBRES)} ${uno(APELLIDOS)} · 9${ent(10000000, 99999999)}`]));
const PAUTAS = [
  [1, 'Ferretería El Sol', 'CUÑA', 30, 70], [2, 'Pollería Don Lucho', 'CUÑA', 20, 50], [null, 'ID «La voz de Apurímac»', 'JINGLE', 10, 0], [3, 'Municipalidad de Abancay', 'AVISO', 45, 0],
  [4, 'Farmacia Salud+', 'CUÑA', 30, 70], [null, 'Hora exacta', 'AUTO', 10, 0],
  ...ANUNCIANTES.slice(4).map((a, i) => [i + 5, a, 'CUÑA', uno([20, 30, 30, 45]), uno([50, 60, 70, 80])]),
];
// Audio de cada pauta (voces de ElevenLabs con música de fondo); la duración real sale de pautas_audio.json
const AUDIO_PAUTAS = fs.existsSync(path.join(DIR, 'pautas_audio.json')) ? JSON.parse(fs.readFileSync(path.join(DIR, 'pautas_audio.json'), 'utf8')) : {};
insertar('pautas', ['id', 'anunciante_id', 'nombre', 'tipo', 'duracion_s', 'audio', 'tarifa', 'vigente_hasta'], PAUTAS.map((p, i) => {
  const a = AUDIO_PAUTAS[i + 1];
  return [i + 1, p[0], p[1], p[2], a ? a.dur : p[3], a ? a.audio : null, p[4], p[2] === 'CUÑA' ? '2027-03-31' : null];
}));

/* ---------- Roles y usuarios de prueba ---------- */
insertar('roles', ['id', 'nombre'], [[1, 'administrador'], [2, 'operador']]);
const USUARIOS = [
  ['Emilio Paniagua', 'admin@solandino.pe', 'Admin2026!', 1, 'Emilio Paniagua'],
  ['Jeancarlos Barauna', 'jeancarlos@solandino.pe', 'Admin2026!', 1, 'Jeancarlos Barauna'],
  ['Ana López', 'operador@solandino.pe', 'Operador2026!', 2, 'Ana López'],
  ['Lucía Ccahuana', 'lucia@solandino.pe', 'Operador2026!', 2, 'Lucía Ccahuana'],
];
insertar('usuarios', ['id', 'nombre', 'correo', 'clave_hash', 'rol_id', 'conductor_id'], USUARIOS.map((u, i) => [i + 1, u[0], u[1], bcrypt.hashSync(u[2], 10), u[3], cid[u[4]]]));

/* ---------- Registro de emisión: 30 días continuos del AutoDJ + pautas + pasos de programa ---------- */
// El historial termina en la hora en que se genera la base y el servidor continúa desde aquí
const _p = new Date(Date.now() - 5 * 3600e3);
const AHORA = new Date(Math.floor(Date.now() / 3600e3) * 3600e3); // hora en punto actual: el histórico llega hasta hoy
const PERU = (d) => new Date(d.getTime() - 5 * 3600e3);  // para saber la hora local
const slot = (d) => { const l = PERU(d), dia = (l.getUTCDay() + 6) % 7, m = l.getUTCHours() * 60 + l.getUTCMinutes();
  return H.find(([, dd, i, f]) => dd === dia && m >= mm(i) && m < mm(f)); };
function mm(t) { const [h, m] = t.split(':').map(Number); return h * 60 + m; }
const emis = [];
let t = new Date(AHORA.getTime() - 30 * 86400e3), ultimaPauta = t.getTime(), ultimoSlot = null;
const todas = canciones.filter((c) => c.genero !== 'Jingles');
while (t < AHORA) {
  const sl = slot(t);
  if (sl !== ultimoSlot && sl) emis.push(['paso', null, null, sl[0], null, fecha(t), 0]);
  ultimoSlot = sl;
  const prog = sl ? PROGRAMAS[sl[0] - 1] : null;
  const lista = prog && prog[3] ? porLista[prog[3]] : null;
  const c = lista ? canciones[uno(lista) - 1] : uno(todas);
  const usuario = sl && sl[4] ? (USUARIOS.findIndex((u) => cid[u[4]] === sl[4]) + 1 || null) : null;
  emis.push(['cancion', c.id, null, sl ? sl[0] : null, usuario, fecha(t), c.dur]);
  t = new Date(t.getTime() + c.dur * 1000);
  const hl = PERU(t).getUTCHours();
  if (hl >= 6 && hl < 22 && t.getTime() - ultimaPauta > 40 * 60e3) {
    const p = uno(PAUTAS), id = PAUTAS.indexOf(p) + 1;
    emis.push(['pauta', null, id, sl ? sl[0] : null, usuario, fecha(t), p[3]]);
    t = new Date(t.getTime() + p[3] * 1000); ultimaPauta = t.getTime();
  }
}
insertar('emisiones', ['tipo', 'cancion_id', 'pauta_id', 'programa_id', 'usuario_id', 'inicio', 'duracion_s'], emis, 1000);

/* ---------- Pedidos y saludos de oyentes (60 días) ---------- */
const CANALES_P = ['whatsapp', 'whatsapp', 'whatsapp', 'facebook', 'facebook', 'web', 'llamada'];
const CIUDADES = ['Abancay', 'Abancay', 'Abancay', 'Tamburco', 'Andahuaylas', 'Curahuasi', 'Chalhuanca', 'Lima', 'Cusco', 'Chincheros', 'Huancarama', 'Lambrama'];
const SALUDO = ['¡Saludos a toda mi familia en {c}!', 'Un saludo a mi mamita que está de cumpleaños 🎂', 'Saludos a los compañeros del mercado de {c}.', 'Para mi esposa con todo cariño desde {c}.', 'Saludos a los profesores del colegio de {c}.', 'Un saludo a la gente de la chacra, que trabaja desde temprano.', 'Saludos desde {c} a todos los paisanos en Lima.', 'Para mi abuelita que nos escucha en {c}.', 'Saludos a los choferes de la ruta {r} – Abancay.', 'Felicito a la radio por su aniversario.'];
const PIDO = [' Pido «{s}» 🎶', ' ¿Pueden pasar «{s}»?', ' Quisiera escuchar «{s}», por favor', '', ''];
const ped = [];
for (let i = 0; i < 1240; i++) {
  const d = new Date(AHORA.getTime() - rnd() ** 1.4 * 60 * 86400e3), c = uno(CIUDADES), song = rnd() < 0.62 ? uno(todas) : null;
  const msg = uno(SALUDO).replace('{c}', c).replace('{r}', uno(LUGARES.filter((x) => x !== 'Abancay'))) + (song ? uno(PIDO.slice(0, 3)).replace('{s}', song.titulo) : '');
  ped.push([`${uno(NOMBRES)} ${uno(APELLIDOS)[0]}.`, c, uno(CANALES_P), msg.slice(0, 280), song ? song.id : null, rnd() < 0.86 ? 'leido' : 'descartado', fecha(d)]);
}
ped.sort((a, b) => (a[6] < b[6] ? -1 : 1));
ped.slice(-6).forEach((p) => (p[5] = 'nuevo'));
insertar('pedidos', ['oyente', 'ciudad', 'canal', 'mensaje', 'cancion_id', 'estado', 'creado'], ped);

/* ---------- Audiencia: sesiones de escucha (30 días) y oyentes por hora derivados de ellas ---------- */
const CURVA = [18, 12, 9, 8, 14, 40, 96, 180, 216, 170, 140, 120, 110, 96, 90, 96, 130, 150, 127, 100, 82, 69, 48, 30];
const DISPO = [['Celular', 64], ['Computadora', 22], ['Radio por internet / TV', 9], ['Parlante inteligente', 5]];
const CANAL = [['Web y app', 52], ['Radio FM (estimado)', 31], ['Facebook Live', 12], ['Otros', 5]];
const CIUD = [['Abancay', 61], ['Tamburco', 14], ['Andahuaylas', 9], ['Lima', 8], ['Cusco', 5], ['Curahuasi', 3]];
const pond = (arr) => { let r = rnd() * arr.reduce((s2, x) => s2 + x[1], 0); for (const [v, w] of arr) { if ((r -= w) < 0) return v; } return arr[0][0]; };
const esc = [], conc = new Map();
const ini0 = AHORA.getTime() - 30 * 86400e3;
for (let h = 0; h < 30 * 24; h++) {
  const base = ini0 + h * 3600e3, hl = PERU(new Date(base)).getUTCHours(), dow = (PERU(new Date(base)).getUTCDay() + 6) % 7;
  const nivel = CURVA[hl] * (dow >= 5 ? 0.85 : 1) * (0.88 + rnd() * 0.24);
  const llegadas = Math.round((nivel * 60) / 38 / 4); // 1 de cada 4 sesiones se guarda como registro (muestra); el agregado usa la escala real
  for (let k = 0; k < llegadas; k++) {
    const i = base + rnd() * 3600e3, dur = Math.max(2, -Math.log(1 - rnd()) * 38) * 60e3;
    esc.push([fecha(new Date(i)), fecha(new Date(Math.min(i + dur, AHORA.getTime() - 120e3))), pond(DISPO), pond(CANAL), pond(CIUD)]);
  }
  conc.set(base, [Math.round(nivel), Math.round(nivel * (1.12 + rnd() * 0.18))]);
}
insertar('escuchas', ['inicio', 'ultimo', 'dispositivo', 'canal', 'ciudad'], esc, 1000);
insertar('audiencia_hora', ['momento', 'oyentes', 'pico'], [...conc].map(([m, [o, p]]) => [fecha(new Date(m)), o, p]), 1000);

/* ---------- Estado inicial del AutoDJ y perfiles de ecualización ---------- */
out.push(`INSERT INTO estado_radio (id, cancion_id, inicio, lista_id) VALUES (1, 1, '${fecha(AHORA)}.000', 1);`);
const B = (g) => JSON.stringify([60, 250, 1000, 4000, 12000].map((f, i) => ({ f, g: g[i], q: [0.7, 0.9, 1, 1.2, 0.7][i], on: true })));
insertar('perfiles_eq', ['nombre', 'bandas', 'al_aire'], [['Música', B([4, 2, 0, 3, -1]), 1], ['Voz clara', B([-2, 0, 3, 4, 1]), 0], ['Noticias', B([-3, 1, 2, 2, -1]), 0], ['Noche suave', B([3, 2, 0, -2, -4]), 0]]);

const cab = `-- Datos de Radio Sol Andino generados por database/generar_seed.mjs (semilla fija).\n-- canciones: ${canciones.length} · emisiones: ${emis.length} · pedidos: ${ped.length} · escuchas: ${esc.length} · audiencia_hora: ${conc.size}\nSET NAMES utf8mb4;\nSET FOREIGN_KEY_CHECKS = 0;\n`;
fs.writeFileSync(path.join(DIR, 'seed.sql'), cab + out.join('\n') + '\nSET FOREIGN_KEY_CHECKS = 1;\n');
// Un solo archivo para importar en phpMyAdmin / MySQL Workbench: crea la base, las tablas y los datos
const schema = fs.readFileSync(path.join(DIR, 'schema.sql'), 'utf8');
fs.writeFileSync(path.join(DIR, 'g1_radio.sql'), `CREATE DATABASE IF NOT EXISTS g1_radio CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;\nUSE g1_radio;\n${schema}\n${cab}${out.join('\n')}\nSET FOREIGN_KEY_CHECKS = 1;\n`);
console.log(`canciones ${canciones.length}, artistas ${artistas.size}, emisiones ${emis.length}, pedidos ${ped.length}, escuchas ${esc.length}, audiencia ${conc.size}`);
