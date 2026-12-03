# Sistema de Control y Operación Radial · Radio Sol Andino

Grupo 1 (G1 NOOBMASTER) · Interacción Humano Computador · UNAMBA
Jhosep Emilio Paniagua Ferrel · Jeancarlos David Barauna Lucana

Sistema web completo de una radio: AutoDJ real, biblioteca de 1000 canciones en MySQL, parrilla, pedidos de oyentes y estadísticas. Interfaz de tres niveles (básico, intermedio y avanzado) con el diseño «V8» del prototipo en Figma. Instalable como app (PWA) y funciona sin conexión.

## Tecnologías

| Herramienta | Versión |
|---|---|
| Astro | 6 |
| Tailwind CSS | 4 (plugin de Vite, sin `tailwind.config.js`) |
| Node.js | 24 |
| Flowbite | 4 (ventanas modales y menús) |
| MySQL | 8 · base `g1_radio` |

## Puertos

| Servicio | Puerto | Dirección |
|---|---|---|
| Frontend (Astro + PWA) | **4321** | http://localhost:4321 |
| Backend (API REST Node.js) | **3001** | http://localhost:3001/api/salud |
| MySQL | **3306** | base `g1_radio` |

El navegador solo usa el 4321; las llamadas a `/api/*` se reenvían al backend del 3001 (proxy inverso en `server.mjs`).
Los puertos se cambian en `.env` (`PORT`, `API_PORT`, `DB_PORT`).

## Cómo instalarlo (Windows)

Requisitos: **Node.js 24** y **MySQL 8** (MySQL Installer, XAMPP o Laragon) encendido.

1. Doble clic en **`instalar.bat`**. La primera vez abre el archivo `.env`: escribe la contraseña de tu MySQL en `DB_PASSWORD`, guarda y cierra.
   El instalador hace `npm install`, crea la base `g1_radio` con **1000 canciones** y datos de 30 días, y construye la app.
2. Doble clic en **`iniciar.bat`** → se abre http://localhost:4321

Usuarios de prueba:

| Rol | Correo | Contraseña |
|---|---|---|
| Administrador | admin@solandino.pe | Admin2026! |
| Operador | operador@solandino.pe | Operador2026! |

Página pública para oyentes (sin cuenta): http://localhost:4321/escuchar

### Por consola (cualquier sistema)

```bash
cp .env.example .env      # y completa DB_PASSWORD
npm install
npm run db:instalar       # crea la base y carga los datos (o importa database/g1_radio.sql en phpMyAdmin)
npm run build
npm start                 # http://localhost:4321
```

### Despliegue en Railway

El archivo `railway.json` ya trae el comando de inicio (`npm run start:railway`: instala la base si está vacía y arranca)
y el chequeo de salud `/api/salud`. En el servicio de la app hay que agregar la variable `MYSQL_URL = ${{MySQL.MYSQL_URL}}`.

## Arquitectura

- **Frontend**: Astro 6 (SSR) + Tailwind CSS 4 + Flowbite. Islas de script por página en `src/scripts/`.
- **Backend / API REST**: endpoints en `src/pages/api/` (Node.js 24), servidos por `server.mjs` en el puerto 3001 (Express + gzip); el frontend en el 4321 los reenvía.
- **Base de datos**: MySQL 8, base `g1_radio` (`database/schema.sql`, 21 tablas). Datos generados por `database/generar_seed.mjs`.
- **En vivo (WebSocket `/api/vivo`, backend 3001)**: «Hablar al aire» abre el micrófono real, envía la voz (PCM 16 kHz, trozos de 100 ms) y el backend la reenvía al instante a todos los oyentes; la música baja mientras se habla. Solo un usuario con sesión puede transmitir.
- **Pautas con audio**: 16 cuñas y avisos, el ID de la emisora y la hora exacta (armada con la hora real de Perú) con voces generadas en ElevenLabs y música de fondo (`public/audio/pautas`, `public/audio/hora`). Al lanzarlas desde la cabina suenan para todos los oyentes.
- **AutoDJ**: `src/lib/radio.ts` decide qué suena y desde qué segundo, igual para todos; cada canción queda en `emisiones`.
- **Audio**: 41 pistas propias en `public/audio/` (generadas con `database/generar_audios.py`, sin derechos de terceros).
- **PWA**: `public/manifest.webmanifest` + `public/sw.js` (caché de páginas, API y audio) + cola sin red en IndexedDB (`src/scripts/api.ts`).
- **Seguridad**: contraseñas con bcrypt, sesión con token aleatorio en cookie httpOnly, roles en `src/middleware.ts`, SQL siempre con parámetros.

## Módulos

| Ruta | Módulo | Pantalla del Figma |
|---|---|---|
| `/` | Cabina | S02 · Cabina (al aire) y sus estados S02b–S02f |
| `/musica` | Música | S03 · Música y listas |
| `/parrilla` | Parrilla | S04 · Parrilla semanal |
| `/sonido` | Sonido | S05 · Sonido (diseño V8) |
| `/oyentes` | Oyentes | S07 · Oyentes y estadísticas |
| `/pedido` | Pedido de oyente | Actividad Práctica 16: registro por voz o teclado con cambio automático |
| `/estados` | Señales del sistema | Actividades 13 y 14: botón multimodal, banco de firmas (éxito, error, cancelación, progreso) y prueba a ciegas. Se abre desde Cabina → Avisos |

El nivel de interfaz se cambia con el botón de nivel de la barra superior y se recuerda en la PC.

## Niveles

| Nivel | Qué muestra |
|---|---|
| Básico | Pantallas propias y simplificadas: cabina con controles grandes, poner una canción a continuación, programación de hoy en solo lectura y oyentes con sus mensajes. Sin Sonido. |
| Intermedio | Los cinco módulos completos. |
| Avanzado | Lo del intermedio más: cola del AutoDJ con inserción por categorías, datos del servidor, editar y eliminar canciones (con doble confirmación) y compresor/limitador. |

## Estructura

```
src/
  styles/global.css      Tokens del diseño V8 (@theme) y componentes: tarjeta de vidrio, pastillas, botones
  layouts/App.astro      Plantilla a pantalla completa: fondo, barra superior, barra de transporte
  components/            Logo, Navbar, Transporte (barra inferior), Modal
  components/niveles/    Pantallas propias del nivel básico
  data/radio.ts          Datos de demostración (los mismos del Figma)
  pages/*.astro          Una página por módulo
  scripts/comun.ts       Reloj, nivel, avisos, modales, reproductor y micrófono
  scripts/*.ts           Lógica de cada módulo; basico.ts y avanzado.ts, la de esos niveles
public/img/              Foto del estudio y carátula
```

## Modo claro y oscuro

El botón ☀/🌙 de la barra superior cambia entre el tema oscuro (diseño V8) y el claro. La primera vez sigue la configuración del sistema operativo y luego recuerda la elección. Los colores de cada tema son variables en `src/styles/global.css` (`:root` para oscuro y `html[data-tema="claro"]` para claro). El espectro y la curva del ecualizador siguen oscuros en ambos temas, como las pantallas de un equipo de audio.

## Idiomas

El botón 🌐 de la barra superior cambia toda la interfaz entre **Español** y **Runasimi (Quechua)**, sin recargar, y la elección se recuerda en la PC.

- `src/i18n/idioma.ts`: motor de traducción. Recorre la página, cambia cada texto por su traducción y vigila los cambios para traducir también los avisos y estados que aparecen después.
- `src/i18n/es.json`: catálogo fuente. Todos los textos visibles agrupados por pantalla (`navegacion`, `cabina`, `musica`, `parrilla`, `sonido`, `oyentes`, `pedido`, `formatos`, `senales`).
- `src/i18n/qu.json`: las mismas claves traducidas al runasimi (grafía chanka), más `patrones` para textos con datos variables. En `npm run dev` la consola avisa si falta alguna clave.
- `src/i18n/formatos.ts`: formatos regionales del Perú para los dos idiomas: fecha DD/MM/AAAA, hora 24 h o 12 h (se elige en el menú 🌐 o tocando el reloj) y soles `S/ 1,260.00` (PEN).
- No se traducen los nombres propios (canciones, artistas, programas), los mensajes de los oyentes ni las órdenes de voz de la pantalla de pedido, porque el dictado del navegador solo entiende castellano.
- Para agregar otro idioma: copiar `es.json` como `en.json`, traducir los valores y sumarlo a `ARCHIVOS` y `DICC` en `idioma.ts`.

## Sonidos

Los botones principales y los avisos suenan (`src/scripts/sonidos.ts`, generados con Web Audio, sin archivos):

| Sonido | Cuándo |
|---|---|
| Clic corto | Al pulsar un botón principal, un cartucho o una pestaña |
| Dos notas que suben | Confirmación: guardado, aplicado al aire, añadido |
| Nota repetida | Advertencia: datos por revisar, acción que conviene mirar |
| Dos notas graves que bajan | Error: cruce de horarios, acción no permitida |
| Tres notas que suben / bajan | Micrófono abierto / cerrado |
| Alarma | La emisora quedó en silencio |

El botón 🔊 de la barra superior los silencia; la elección se recuerda en la PC.

### Firmas de estado (Actividades 13 y 14)

`src/scripts/firmas.ts` reúne en un solo lugar la firma visual, sonora y táctil de cada estado; la pantalla `/estados` la dibuja y la reproduce, y `src/components/BotonConfirmar.astro` es el botón multimodal reutilizable.

| Estado | Sonido | Vibración (ms) |
|---|---|---|
| Éxito | Dos notas que suben una quinta, 0,30 s | `[40]` |
| Error | Dos notas graves disonantes que bajan, 0,50 s | `[120, 60, 120, 60, 120]` |
| Cancelación | Dos notas suaves que bajan una tercera, 0,39 s | `[25, 120, 25]` |
| Progreso | Cuatro ticks iguales, 0,93 s | `[10, 290, 10, 290, 10, 290, 10]` |

La vibración solo funciona en celulares Android (Chrome). Para probarla: `npm run dev -- --host` y abrir en el celular la dirección *Network* que muestra la consola (misma red Wi-Fi). La prueba a ciegas guarda las respuestas en el navegador y arma sola la matriz de confusión.

## Datos

Los datos son de demostración. La conexión con AzuraCast (Now Playing, parrilla y oyentes) reemplaza a `src/data/radio.ts`.

## Diseño inclusivo (Actividad 18)

- **Alto contraste:** botón ◐ de la barra superior o `Alt + C`. Se activa solo si Windows o el navegador piden más contraste (`prefers-contrast: more`). Con el tema claro es negro sobre blanco, pensado para transmitir al sol; con el oscuro, blanco sobre negro. Usa colores planos, texto en negrita, bordes de 2 px y un foco de 3 px. Los estilos están al final de `src/styles/global.css`.
- **Atajos para una sola mano:** `M` micrófono, `N` siguiente canción, `A` AutoDJ, `I` identificación de emisora, `1`–`6` cartuchos, `/` buscador, `Alt + 1…5` módulos, `?` lista de atajos. No se activan mientras se escribe en un campo. Código: `src/scripts/atajos.ts` y `src/data/atajos.ts`.
- **Saltar al contenido:** el primer `Tab` de cada pantalla muestra el enlace.
- **Minimalismo funcional:** se quitaron la foto de fondo, el desenfoque de vidrio, las carátulas genéricas, los degradados y los brillos de neón.

## Conexión con AzuraCast (motor de la radio)

La app es la interfaz de cabina de **AzuraCast** (servidor de radio open source). Con estas variables en `.env`:

```
AZURACAST_URL=http://localhost:8080
AZURACAST_ESTACION=radio_sol_andino
AZURACAST_KEY=<clave API creada en AzuraCast → Mi cuenta → Claves API>
```

- El AutoDJ (Liquidsoap) e Icecast de AzuraCast emiten la música; `/escuchar` reproduce su stream real.
- La cabina lee de `/api/nowplaying` lo que suena, lo que sigue, el historial y los oyentes, y lo registra en MySQL.
- La cabina da órdenes: saltar canción, activar/desactivar listas y subir canciones (página **⚙ AzuraCast**).
- Si AzuraCast no está configurado o no responde (p. ej. en Railway), la radio sigue con su motor propio.
