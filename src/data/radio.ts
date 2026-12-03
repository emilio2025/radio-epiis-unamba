// Datos de demostración de Radio EPIIS (los mismos que aparecen en el prototipo de Figma).
// Cuando se conecte AzuraCast, estos valores salen de su API (Now Playing, Schedule, Listeners).

export const ESTACION = { nombre: 'RADIO EPIIS', lema: 'INFORMÁTICA Y SISTEMAS · UNAMBA', oyentes: 128, variacion: '▲12 %' };

// Publicidad del día (formatos regionales: fecha, hora y soles)
export const PUBLICIDAD = { emitidas: 18, programadas: 24, tarifa: 70, ultima: '10:38', proxima: '10:45' };

export const SONANDO = { titulo: 'Valicha', artista: 'Los Hermanos Ayala', genero: 'Huayno', lista: 'Mañanas andinas', duracion: 232, transcurrido: 108 };
export const SIGUIENTE = { titulo: 'Adiós pueblo de Ayacucho' };

export type Tono = 'mint' | 'aqua' | 'amber' | 'coral' | 'violet' | 'faint';

export const PAUTA: { nombre: string; tipo: string; dur: number; tono: Tono }[] = [
  { nombre: 'Ferretería El Sol', tipo: 'CUÑA', dur: 30, tono: 'amber' },
  { nombre: 'Pollería Don Lucho', tipo: 'CUÑA', dur: 20, tono: 'amber' },
  { nombre: 'ID «La radio de la EPIIS»', tipo: 'JINGLE', dur: 10, tono: 'mint' },
  { nombre: 'Municipalidad de Abancay', tipo: 'AVISO', dur: 45, tono: 'aqua' },
  { nombre: 'Farmacia Salud+', tipo: 'CUÑA', dur: 30, tono: 'amber' },
  { nombre: 'Hora exacta', tipo: 'AUTO', dur: 10, tono: 'violet' },
];

export const HOY: { hora: string; texto: string; estado: string; tono: Tono }[] = [
  { hora: '06:00', texto: 'Mañanas andinas · Ana López', estado: 'Al aire', tono: 'coral' },
  { hora: '11:00', texto: 'Noticiero regional · Lucía Ccahuana', estado: 'En 18 min', tono: 'amber' },
  { hora: '12:00', texto: 'Música criolla · AutoDJ', estado: 'Programado', tono: 'mint' },
];

export const MENSAJES = [
  { de: 'Rosa · WhatsApp (Tamburco)', texto: '¡Saludos a toda mi familia en Curahuasi! Pido Valicha 🎶' },
  { de: 'Juan P. · Facebook', texto: '¿Pueden pasar el aviso de la feria de Abancay?' },
];

export const GENERO_TONO: Record<string, Tono> = { Huayno: 'mint', Criolla: 'aqua', Cumbia: 'violet', Cuñas: 'amber', Jingles: 'mint' };

export const CANCIONES = [
  { titulo: 'Valicha', artista: 'Los Hermanos Ayala', genero: 'Huayno', dur: '3:52', sonando: true },
  { titulo: 'Adiós pueblo de Ayacucho', artista: 'Trío Ayacucho', genero: 'Huayno', dur: '3:12' },
  { titulo: 'Flor de retama', artista: 'Martina Portocarrero', genero: 'Huayno', dur: '4:05' },
  { titulo: 'Vírgenes del Sol', artista: 'Jorge Bravo de Rueda', genero: 'Criolla', dur: '3:48' },
  { titulo: 'Ojos azules', artista: 'Dúo Ayacucho', genero: 'Huayno', dur: '3:41' },
  { titulo: 'La flor de la canela', artista: 'Chabuca Granda', genero: 'Criolla', dur: '3:20' },
  { titulo: 'Cariñito', artista: 'Los Hijos del Sol', genero: 'Cumbia', dur: '3:05' },
  { titulo: 'Ferretería El Sol', artista: 'Cuña comercial · 30 s', genero: 'Cuñas', dur: '0:30' },
  { titulo: 'ID «La radio de la EPIIS»', artista: 'Identificación de emisora', genero: 'Jingles', dur: '0:10' },
];

// Nivel avanzado: metadatos técnicos de cada pista (BPM, sonoridad integrada, intro hablable)
export const TECNICO: Record<string, [number, number, string]> = {
  'Valicha': [118, -13.2, '0:08'], 'Adiós pueblo de Ayacucho': [104, -14.6, '0:11'], 'Flor de retama': [96, -15.1, '0:06'],
  'Vírgenes del Sol': [126, -12.8, '0:09'], 'Ojos azules': [112, -13.9, '0:05'], 'La flor de la canela': [100, -16.2, '0:12'],
  'Cariñito': [132, -11.7, '0:07'], 'Ferretería El Sol': [0, -14.0, '—'], 'ID «La radio de la EPIIS»': [0, -12.5, '—'],
};
// Nivel avanzado: puntos de montaje del servidor Icecast
export const MONTAJES: [string, string, number, string][] = [
  ['/radio.mp3', 'MP3 · 128 kbps', 92, 'Estable'], ['/movil.aac', 'AAC · 64 kbps', 31, 'Estable'], ['/hls', 'HLS · adaptativo', 5, 'Estable'],
];
export const DISPOSITIVOS: [string, number][] = [['Celular', 64], ['Computadora', 22], ['Radio por internet / TV', 9], ['Parlante inteligente', 5]];

export const LISTAS: { nombre: string; detalle: string; tono: Tono; activa: boolean }[] = [
  { nombre: 'Mañanas andinas', detalle: '06:00 – 11:00 · 64 canciones', tono: 'mint', activa: true },
  { nombre: 'Música criolla', detalle: '12:00 – 13:00 · 40 canciones', tono: 'aqua', activa: true },
  { nombre: 'Huaynos de oro', detalle: '16:00 – 18:00 · 88 canciones', tono: 'amber', activa: true },
  { nombre: 'Noche suave', detalle: '22:00 – 06:00 · 120 canciones', tono: 'violet', activa: false },
];
export const ORDEN = ['Valicha', 'Adiós pueblo de Ayacucho', 'Flor de retama', 'ID «La radio de la EPIIS»'];

export const DIAS = ['Lun 19', 'Mar 20', 'Mié 21', 'Jue 22', 'Vie 23', 'Sáb 24', 'Dom 25'];
export const PARRILLA: { ini: string; fin: string; programa: string; conductor: string; tipo: string; tTono: Tono; estado: string; eTono: Tono }[] = [
  { ini: '06:00', fin: '11:00', programa: 'Mañanas andinas', conductor: 'Ana López', tipo: 'Magazine', tTono: 'aqua', estado: 'Al aire', eTono: 'coral' },
  { ini: '11:00', fin: '12:00', programa: 'Noticiero regional', conductor: 'Lucía Ccahuana', tipo: 'Noticias', tTono: 'amber', estado: 'En 18 min', eTono: 'amber' },
  { ini: '12:00', fin: '13:00', programa: 'Música criolla', conductor: 'AutoDJ', tipo: 'Música', tTono: 'mint', estado: 'Programado', eTono: 'mint' },
  { ini: '13:00', fin: '14:00', programa: 'Saludos y dedicatorias', conductor: 'Jhon Palomino', tipo: 'En vivo', tTono: 'coral', estado: 'Programado', eTono: 'mint' },
  { ini: '14:00', fin: '16:00', programa: 'Tarde deportiva', conductor: '', tipo: 'Deportes', tTono: 'violet', estado: 'Sin conductor', eTono: 'amber' },
  { ini: '16:00', fin: '18:00', programa: 'Huaynos de oro', conductor: 'AutoDJ', tipo: 'Música', tTono: 'mint', estado: 'Programado', eTono: 'mint' },
  { ini: '18:00', fin: '19:00', programa: 'La voz de Apurímac', conductor: 'Carlos Huamán', tipo: 'Magazine', tTono: 'aqua', estado: 'Programado', eTono: 'mint' },
];
// Parrilla semanal (calendario). dia: 0 = lunes … 6 = domingo. Lunes a viernes repiten la grilla diaria;
// «Tarde deportiva» del lunes sigue sin conductor (es el caso que la interfaz debe resolver).
export type Programa = { dia: number; ini: string; fin: string; programa: string; conductor: string; tipo: string; tono: Tono };
const DIARIO = (d: number): Programa[] => PARRILLA.map((p) => ({ dia: d, ini: p.ini, fin: p.fin, programa: p.programa,
  conductor: p.programa === 'Tarde deportiva' && d > 0 ? 'Rosa Huamán' : p.conductor, tipo: p.tipo, tono: p.tTono }));
export const SEMANA: Programa[] = [
  ...[0, 1, 2, 3, 4].flatMap(DIARIO),
  { dia: 5, ini: '06:00', fin: '10:00', programa: 'Huaynos de oro', conductor: 'AutoDJ', tipo: 'Música', tono: 'mint' },
  { dia: 5, ini: '10:00', fin: '13:00', programa: 'Sábado en familia', conductor: 'Ana López', tipo: 'Magazine', tono: 'aqua' },
  { dia: 5, ini: '13:00', fin: '15:00', programa: 'Saludos y dedicatorias', conductor: 'Jhon Palomino', tipo: 'En vivo', tono: 'coral' },
  { dia: 5, ini: '15:00', fin: '19:00', programa: 'Fútbol regional en vivo', conductor: 'Carlos Huamán', tipo: 'Deportes', tono: 'violet' },
  { dia: 6, ini: '07:00', fin: '09:00', programa: 'Misa dominical', conductor: 'Enlace parroquial', tipo: 'Especial', tono: 'amber' },
  { dia: 6, ini: '09:00', fin: '13:00', programa: 'Domingo andino', conductor: 'Rosa Huamán', tipo: 'Magazine', tono: 'aqua' },
  { dia: 6, ini: '13:00', fin: '19:00', programa: 'Huaynos de oro', conductor: 'AutoDJ', tipo: 'Música', tono: 'mint' },
];

export const CONDUCTORES = ['Ana López', 'Lucía Ccahuana', 'Jhon Palomino', 'Carlos Huamán', 'Rosa Huamán', 'Emilio Paniagua', 'Jeancarlos Barauna'];

export const BANDAS = [
  { n: 1, nombre: 'Graves', tipo: 'Low shelf', f: 60, g: 4, q: 0.7, color: '#22d3ee', tono: 'aqua' },
  { n: 2, nombre: 'Cuerpo', tipo: 'Campana', f: 250, g: 2, q: 0.9, color: '#10f5a0', tono: 'mint' },
  { n: 3, nombre: 'Medios', tipo: 'Campana', f: 1000, g: 0, q: 1.0, color: '#b4f548', tono: 'lime' },
  { n: 4, nombre: 'Presencia', tipo: 'Campana', f: 4000, g: 3, q: 1.2, color: '#ffc24b', tono: 'amber' },
  { n: 5, nombre: 'Brillo', tipo: 'High shelf', f: 12000, g: -1, q: 0.7, color: '#ff7a6b', tono: 'salmon' },
];
export const PERFILES = [
  { nombre: 'Música', detalle: 'Graves y brillo realzados', g: [4, 2, 0, 3, -1] },
  { nombre: 'Voz clara', detalle: 'Resalta al locutor', g: [-2, 0, 3, 4, 1] },
  { nombre: 'Noticias', detalle: 'Voz firme, música baja', g: [-3, 1, 2, 2, -1] },
  { nombre: 'Noche suave', detalle: 'Cálido, sin agudos', g: [3, 2, 0, -2, -4] },
];
export const FUENTES = [
  { nombre: 'Música', db: -3.1, color: '#22d3ee' },
  { nombre: 'Micrófono', db: -6.0, color: '#10f5a0' },
  { nombre: 'Jingles', db: -1.2, color: '#ffc24b' },
];

export const STATS = [
  { label: 'Oyentes ahora', valor: '128', nota: '▲ 12 % vs ayer', ok: true },
  { label: 'Pico del día', valor: '216', nota: '08:15 a. m.', ok: false },
  { label: 'Promedio semanal', valor: '94', nota: '19 – 25 oct', ok: false },
  { label: 'Escucha media', valor: '38 min', nota: '▲ 4 min', ok: true },
];
// Oyentes por hora (0 h a 23 h) para cada rango
export const HORAS: Record<string, number[]> = {
  'Hoy': [14, 9, 6, 5, 12, 44, 96, 150, 216, 168, 140, 118, 110, 96, 88, 97, 128, 0, 0, 0, 0, 0, 0, 0],
  '7 días': [18, 12, 9, 8, 14, 40, 96, 180, 216, 170, 140, 120, 110, 96, 90, 96, 130, 150, 127, 100, 82, 69, 48, 30],
  '30 días': [16, 11, 8, 8, 12, 36, 88, 160, 198, 162, 138, 124, 112, 100, 92, 94, 122, 141, 120, 98, 80, 62, 44, 28],
};
export const CANALES: { nombre: string; pct: number; tono: Tono }[] = [
  { nombre: 'Web y app', pct: 52, tono: 'mint' },
  { nombre: 'Radio FM (estimado)', pct: 31, tono: 'aqua' },
  { nombre: 'Facebook Live', pct: 12, tono: 'violet' },
  { nombre: 'Otros', pct: 5, tono: 'amber' },
];
export const CIUDADES = [['Abancay', 61], ['Tamburco', 14], ['Andahuaylas', 9], ['Lima', 8], ['Cusco', 5]] as const;
