-- =====================================================================
-- Radio Sol Andino · Sistema de Control y Operación Radial (G1 · IHC)
-- Esquema MySQL 8 (utf8mb4). Normalizado a 3FN.
--   Catálogo musical : generos, artistas, audios, canciones, listas, lista_canciones
--   Programación     : conductores, programas, horarios
--   Operación al aire: estado_radio, cola, emisiones, anunciantes, pautas
--   Audiencia        : pedidos, escuchas
--   Seguridad        : roles, usuarios, sesiones, perfiles_eq
-- =====================================================================
SET NAMES utf8mb4;
SET FOREIGN_KEY_CHECKS = 0;
DROP TABLE IF EXISTS audiencia_hora, perfiles_eq, sesiones, usuarios, roles, escuchas, pedidos, emisiones, cola, estado_radio,
  pautas, anunciantes, horarios, programas, conductores, lista_canciones, listas, canciones, audios, artistas, generos;
SET FOREIGN_KEY_CHECKS = 1;

CREATE TABLE generos (
  id        TINYINT UNSIGNED PRIMARY KEY AUTO_INCREMENT,
  nombre    VARCHAR(40) NOT NULL UNIQUE,
  tono      VARCHAR(10) NOT NULL DEFAULT 'mint'          -- token de color de la interfaz
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE artistas (
  id        SMALLINT UNSIGNED PRIMARY KEY AUTO_INCREMENT,
  nombre    VARCHAR(80) NOT NULL UNIQUE,
  procedencia VARCHAR(60) NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Archivos de audio reales que suenan en la emisora (public/audio/*.mp3)
CREATE TABLE audios (
  id         SMALLINT UNSIGNED PRIMARY KEY AUTO_INCREMENT,
  archivo    VARCHAR(80) NOT NULL UNIQUE,
  duracion_s SMALLINT UNSIGNED NOT NULL,
  bpm        SMALLINT UNSIGNED NOT NULL,
  lufs       DECIMAL(4,1) NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE canciones (
  id          INT UNSIGNED PRIMARY KEY AUTO_INCREMENT,
  titulo      VARCHAR(90) NOT NULL,
  artista_id  SMALLINT UNSIGNED NOT NULL,
  genero_id   TINYINT UNSIGNED NOT NULL,
  audio_id    SMALLINT UNSIGNED NOT NULL,
  anio        SMALLINT UNSIGNED NULL,
  intro_s     TINYINT UNSIGNED NOT NULL DEFAULT 0,       -- segundos hablables antes de la voz
  activa      BOOLEAN NOT NULL DEFAULT TRUE,
  creada      DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_can_art FOREIGN KEY (artista_id) REFERENCES artistas(id),
  CONSTRAINT fk_can_gen FOREIGN KEY (genero_id)  REFERENCES generos(id),
  CONSTRAINT fk_can_aud FOREIGN KEY (audio_id)   REFERENCES audios(id),
  INDEX ix_can_genero (genero_id, titulo),
  FULLTEXT INDEX ft_can_titulo (titulo)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE listas (
  id        SMALLINT UNSIGNED PRIMARY KEY AUTO_INCREMENT,
  nombre    VARCHAR(60) NOT NULL UNIQUE,
  tono      VARCHAR(10) NOT NULL DEFAULT 'mint',
  hora_ini  TIME NOT NULL,
  hora_fin  TIME NOT NULL,
  activa    BOOLEAN NOT NULL DEFAULT TRUE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE lista_canciones (
  lista_id   SMALLINT UNSIGNED NOT NULL,
  cancion_id INT UNSIGNED NOT NULL,
  orden      SMALLINT UNSIGNED NOT NULL,
  PRIMARY KEY (lista_id, cancion_id),
  INDEX ix_lc_orden (lista_id, orden),
  CONSTRAINT fk_lc_lista FOREIGN KEY (lista_id)   REFERENCES listas(id)    ON DELETE CASCADE,
  CONSTRAINT fk_lc_can   FOREIGN KEY (cancion_id) REFERENCES canciones(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE conductores (
  id       SMALLINT UNSIGNED PRIMARY KEY AUTO_INCREMENT,
  nombre   VARCHAR(60) NOT NULL UNIQUE,
  telefono VARCHAR(15) NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE programas (
  id           SMALLINT UNSIGNED PRIMARY KEY AUTO_INCREMENT,
  nombre       VARCHAR(60) NOT NULL,
  tipo         VARCHAR(20) NOT NULL,                     -- Magazine, Noticias, Música, Deportes…
  tono         VARCHAR(10) NOT NULL DEFAULT 'mint',
  lista_id     SMALLINT UNSIGNED NULL,                   -- lista que suena con el AutoDJ
  CONSTRAINT fk_pro_lis FOREIGN KEY (lista_id)     REFERENCES listas(id)      ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Parrilla semanal: un programa puede repetirse en varios días (dia 0 = lunes … 6 = domingo).
-- El conductor va en el horario porque cambia según el día. Conductor NULL + lista = AutoDJ;
-- conductor NULL sin lista = «Sin conductor» (caso que la interfaz debe resolver).
CREATE TABLE horarios (
  id           INT UNSIGNED PRIMARY KEY AUTO_INCREMENT,
  programa_id  SMALLINT UNSIGNED NOT NULL,
  dia          TINYINT UNSIGNED NOT NULL CHECK (dia <= 6),
  hora_ini     TIME NOT NULL,
  hora_fin     TIME NOT NULL,
  conductor_id SMALLINT UNSIGNED NULL,
  CHECK (hora_fin > hora_ini),
  INDEX ix_hor_dia (dia, hora_ini),
  CONSTRAINT fk_hor_pro FOREIGN KEY (programa_id)  REFERENCES programas(id)   ON DELETE CASCADE,
  CONSTRAINT fk_hor_con FOREIGN KEY (conductor_id) REFERENCES conductores(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE anunciantes (
  id       SMALLINT UNSIGNED PRIMARY KEY AUTO_INCREMENT,
  nombre   VARCHAR(80) NOT NULL UNIQUE,
  contacto VARCHAR(80) NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE pautas (
  id            SMALLINT UNSIGNED PRIMARY KEY AUTO_INCREMENT,
  anunciante_id SMALLINT UNSIGNED NULL,
  nombre        VARCHAR(80) NOT NULL,
  tipo          ENUM('CUÑA','JINGLE','AVISO','AUTO') NOT NULL,
  duracion_s    TINYINT UNSIGNED NOT NULL,
  audio         VARCHAR(120) NULL,                        -- archivo en public/audio/ ('HORA' = hora exacta armada al momento)
  tarifa        DECIMAL(7,2) NOT NULL DEFAULT 0,          -- soles por emisión
  vigente_hasta DATE NULL,
  CONSTRAINT fk_pau_anu FOREIGN KEY (anunciante_id) REFERENCES anunciantes(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE roles (
  id     TINYINT UNSIGNED PRIMARY KEY,
  nombre VARCHAR(20) NOT NULL UNIQUE                     -- administrador, operador
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE usuarios (
  id           SMALLINT UNSIGNED PRIMARY KEY AUTO_INCREMENT,
  nombre       VARCHAR(60) NOT NULL,
  correo       VARCHAR(80) NOT NULL UNIQUE,
  clave_hash   CHAR(60) NOT NULL,                        -- bcrypt
  rol_id       TINYINT UNSIGNED NOT NULL,
  conductor_id SMALLINT UNSIGNED NULL,
  activo       BOOLEAN NOT NULL DEFAULT TRUE,
  creado       DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_usu_rol FOREIGN KEY (rol_id) REFERENCES roles(id),
  CONSTRAINT fk_usu_con FOREIGN KEY (conductor_id) REFERENCES conductores(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE sesiones (
  token      CHAR(64) PRIMARY KEY,                       -- aleatorio; la cookie guarda solo esto
  usuario_id SMALLINT UNSIGNED NOT NULL,
  expira     DATETIME NOT NULL,
  CONSTRAINT fk_ses_usu FOREIGN KEY (usuario_id) REFERENCES usuarios(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE perfiles_eq (
  id         SMALLINT UNSIGNED PRIMARY KEY AUTO_INCREMENT,
  nombre     VARCHAR(40) NOT NULL,
  bandas     JSON NOT NULL,                              -- [{f,g,q,on} × 5]
  al_aire    BOOLEAN NOT NULL DEFAULT FALSE,
  usuario_id SMALLINT UNSIGNED NULL,
  creado     DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_peq_usu FOREIGN KEY (usuario_id) REFERENCES usuarios(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- Registro de emisión: todo lo que salió al aire (tabla transaccional principal)
CREATE TABLE emisiones (
  id          INT UNSIGNED PRIMARY KEY AUTO_INCREMENT,
  tipo        ENUM('cancion','pauta','paso','silencio') NOT NULL,
  cancion_id  INT UNSIGNED NULL,
  pauta_id    SMALLINT UNSIGNED NULL,
  programa_id SMALLINT UNSIGNED NULL,
  usuario_id  SMALLINT UNSIGNED NULL,                    -- NULL = AutoDJ
  inicio      DATETIME NOT NULL,
  duracion_s  SMALLINT UNSIGNED NOT NULL DEFAULT 0,
  INDEX ix_emi_inicio (inicio),
  INDEX ix_emi_cancion (cancion_id),
  CONSTRAINT fk_emi_can FOREIGN KEY (cancion_id)  REFERENCES canciones(id) ON DELETE SET NULL,
  CONSTRAINT fk_emi_pau FOREIGN KEY (pauta_id)    REFERENCES pautas(id)    ON DELETE SET NULL,
  CONSTRAINT fk_emi_pro FOREIGN KEY (programa_id) REFERENCES programas(id) ON DELETE SET NULL,
  CONSTRAINT fk_emi_usu FOREIGN KEY (usuario_id)  REFERENCES usuarios(id)  ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- AutoDJ: qué suena ahora (una sola fila) y la cola de lo que viene
CREATE TABLE estado_radio (
  id          TINYINT UNSIGNED PRIMARY KEY CHECK (id = 1),
  cancion_id  INT UNSIGNED NULL,
  inicio      DATETIME(3) NOT NULL,
  lista_id    SMALLINT UNSIGNED NULL,
  en_silencio BOOLEAN NOT NULL DEFAULT FALSE,
  CONSTRAINT fk_est_can FOREIGN KEY (cancion_id) REFERENCES canciones(id) ON DELETE SET NULL,
  CONSTRAINT fk_est_lis FOREIGN KEY (lista_id)   REFERENCES listas(id)    ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE cola (
  id         INT UNSIGNED PRIMARY KEY AUTO_INCREMENT,
  cancion_id INT UNSIGNED NOT NULL,
  origen     ENUM('autodj','pedido','operador') NOT NULL DEFAULT 'autodj',
  pedido_id  INT UNSIGNED NULL,
  CONSTRAINT fk_col_can FOREIGN KEY (cancion_id) REFERENCES canciones(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- Saludos y pedidos de los oyentes (WhatsApp, Facebook, web, llamada)
CREATE TABLE pedidos (
  id         INT UNSIGNED PRIMARY KEY AUTO_INCREMENT,
  oyente     VARCHAR(60) NOT NULL,
  ciudad     VARCHAR(40) NULL,
  canal      ENUM('whatsapp','facebook','web','llamada') NOT NULL,
  mensaje    VARCHAR(280) NOT NULL,
  cancion_id INT UNSIGNED NULL,
  estado     ENUM('nuevo','leido','descartado') NOT NULL DEFAULT 'nuevo',
  creado     DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX ix_ped_estado (estado, creado),
  CONSTRAINT fk_ped_can FOREIGN KEY (cancion_id) REFERENCES canciones(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Sesiones de escucha (de la web /escuchar y del histórico): base de las estadísticas de Oyentes
CREATE TABLE escuchas (
  id          INT UNSIGNED PRIMARY KEY AUTO_INCREMENT,
  inicio      DATETIME NOT NULL,
  ultimo      DATETIME NOT NULL,                         -- último latido; «escuchando ahora» = hace < 60 s
  dispositivo ENUM('Celular','Computadora','Radio por internet / TV','Parlante inteligente') NOT NULL,
  canal       ENUM('Web y app','Radio FM (estimado)','Facebook Live','Otros') NOT NULL,
  ciudad      VARCHAR(40) NOT NULL,
  INDEX ix_esc_inicio (inicio),
  INDEX ix_esc_ultimo (ultimo)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Oyentes simultáneos por hora (histórico agregado, como lo reporta Icecast). La hora en curso se actualiza en vivo.
CREATE TABLE audiencia_hora (
  momento DATETIME PRIMARY KEY,                          -- inicio de la hora
  oyentes SMALLINT UNSIGNED NOT NULL,                    -- promedio simultáneo
  pico    SMALLINT UNSIGNED NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
