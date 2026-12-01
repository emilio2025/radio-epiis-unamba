// Semana actual en hora de Perú (UTC−5): lunes a domingo, con la fecha de cada día y cuál es hoy.
const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
const CORTOS = ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom'];
const LARGOS = ['Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado', 'Domingo'];
export function semana() {
  const ahora = new Date(Date.now() - 5 * 3600e3);
  const hoy = (ahora.getUTCDay() + 6) % 7;
  const lunes = new Date(Date.UTC(ahora.getUTCFullYear(), ahora.getUTCMonth(), ahora.getUTCDate() - hoy));
  const fechas = Array.from({ length: 7 }, (_, i) => new Date(lunes.getTime() + i * 86400e3));
  const f0 = fechas[0], f6 = fechas[6];
  const titulo = f0.getUTCMonth() === f6.getUTCMonth()
    ? `Semana del ${f0.getUTCDate()} al ${f6.getUTCDate()} de ${MESES[f6.getUTCMonth()]}`
    : `Semana del ${f0.getUTCDate()} de ${MESES[f0.getUTCMonth()]} al ${f6.getUTCDate()} de ${MESES[f6.getUTCMonth()]}`;
  return {
    hoy, titulo,
    dias: fechas.map((f, i) => `${CORTOS[i]} ${f.getUTCDate()}`),
    iso: fechas.map((f) => f.toISOString().slice(0, 10).replace(/-/g, '')),
    hoyLargo: `${LARGOS[hoy]} ${ahora.getUTCDate()} de ${MESES[ahora.getUTCMonth()]}`,
    minutoHoy: ahora.getUTCHours() * 60 + ahora.getUTCMinutes(),
  };
}
