// Atajos de teclado (Actividad 18). Solo datos: los usa la ventana de ayuda (App.astro) y src/scripts/atajos.ts.
export const MODULOS: [string, string][] = [['/', 'Cabina'], ['/musica', 'Música'], ['/parrilla', 'Parrilla'], ['/sonido', 'Sonido'], ['/oyentes', 'Oyentes']];

/** Lista de atajos; `donde` indica en qué pantalla funcionan. */
export const ATAJOS: { tecla: string; accion: string; donde: string }[] = [
  { tecla: 'M', accion: 'Hablar al aire / cerrar micrófono', donde: 'Todas' },
  { tecla: 'N', accion: 'Siguiente canción', donde: 'Cabina' },
  { tecla: 'A', accion: 'Volver al AutoDJ', donde: 'Cabina' },
  { tecla: 'I', accion: 'Lanzar identificación de emisora', donde: 'Cabina' },
  { tecla: '1 … 6', accion: 'Lanzar el cartucho de la pauta', donde: 'Cabina' },
  { tecla: '/', accion: 'Ir al buscador', donde: 'Música · Parrilla' },
  { tecla: 'Alt + 1 … 5', accion: 'Ir a Cabina, Música, Parrilla, Sonido u Oyentes', donde: 'Todas' },
  { tecla: 'Alt + C', accion: 'Activar o quitar el alto contraste', donde: 'Todas' },
  { tecla: 'Alt + V', accion: 'Dar una orden por voz (o escribirla)', donde: 'Todas' },
  { tecla: '?', accion: 'Ver esta lista de atajos', donde: 'Todas' },
  { tecla: 'Esc', accion: 'Cerrar ventanas y avisos', donde: 'Todas' },
];


/** Órdenes por voz de ejemplo (ventana «Órdenes por voz» y src/scripts/ordenes.ts). */
export const EJEMPLOS: [string, string][] = [
  ['«ir a música» · «abrir parrilla»', 'Cambia de módulo'],
  ['«siguiente canción»', 'Pasa a la siguiente (cabina)'],
  ['«abrir micrófono» · «cerrar micrófono»', 'Hablar al aire'],
  ['«nivel básico / intermedio / avanzado»', 'Cambia el nivel'],
  ['«alto contraste» · «modo claro / oscuro»', 'Cambia la vista'],
  ['«silenciar» · «activar sonido»', 'Sonidos de la interfaz'],
  ['«leer en voz» · «dejar de leer»', 'Lectura de los avisos'],
  ['«quechua» · «español»', 'Idioma de la interfaz'],
];

