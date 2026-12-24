# Tetris

Implementación del clásico **Tetris** en JavaScript vanilla, usando HTML5 Canvas y CSS. Sin dependencias externas, sin frameworks, sin proceso de build: solo abrir y jugar.

![Tech](https://img.shields.io/badge/HTML5-Canvas-orange)
![Tech](https://img.shields.io/badge/CSS3-blueviolet)
![Tech](https://img.shields.io/badge/JavaScript-Vanilla-yellow)

---

## Tabla de contenidos

- [Tetris](#tetris)
  - [Tabla de contenidos](#tabla-de-contenidos)
  - [Qué hace el proyecto](#qué-hace-el-proyecto)
  - [Cómo ejecutar el juego](#cómo-ejecutar-el-juego)
    - [Opción 1: abrir el archivo directamente](#opción-1-abrir-el-archivo-directamente)
    - [Opción 2: servidor local (recomendado)](#opción-2-servidor-local-recomendado)
  - [Controles](#controles)
  - [Skins](#skins)
  - [Modos y desafíos](#modos-y-desafíos)
  - [Piezas especiales](#piezas-especiales)
  - [Power-ups](#power-ups)
  - [Habilidades](#habilidades)
  - [Combos y bonificaciones](#combos-y-bonificaciones)
  - [Tabla de records](#tabla-de-records)
  - [Cómo funciona](#cómo-funciona)
    - [1. `index.html`](#1-indexhtml)
    - [2. `style.css`](#2-stylecss)
    - [3. `game.js`](#3-gamejs)
    - [Flujo del juego](#flujo-del-juego)
  - [Tecnologías](#tecnologías)
  - [Estructura del proyecto](#estructura-del-proyecto)
  - [Personalización](#personalización)
  - [Licencia](#licencia)

---

## Qué hace el proyecto

Es una versión jugable del Tetris clásico con todas las mecánicas que esperarías:

- Tablero de **10 × 20** celdas.
- Las **7 piezas estándar** (I, O, T, S, Z, J, L) con colores diferenciados, más la **tuerca**: una pieza de 3 × 3 con un agujero en el centro.
- **Pentominós** (piezas de 5 bloques) ocasionales y una pieza **1 × 1** de recompensa (ver [Piezas especiales](#piezas-especiales)).
- **Rotación** con _wall kicks_ básicos (pequeños desplazamientos para que la pieza pueda rotar pegada a la pared).
- **Soft drop** (bajada acelerada) y **hard drop** (caída instantánea).
- **Pieza fantasma** (_ghost piece_): muestra dónde aterrizará la pieza actual.
- **Vista previa** de la siguiente pieza.
- **Sistema de puntuación** clásico de Tetris (100 / 300 / 500 / 800 multiplicado por nivel).
- **Combos, T-spins, Back-to-Back y Perfect Clear** con efectos visuales y sonoros (ver [Combos y bonificaciones](#combos-y-bonificaciones)).
- **Niveles** que aumentan cada 10 líneas y aceleran la caída.
- [**Menú de pausa**](#menú-de-pausa) y **Game Over** con opción de reinicio.
- **Power-ups aleatorios**: cada 5 líneas aparece una pieza especial (ver [Power-ups](#power-ups)).
- **Habilidades cargables**: las líneas llenan una barra de energía (ver [Habilidades](#habilidades)).
- **Tabla de records** local (ver [Tabla de records](#tabla-de-records)).
- **Modo oscuro / claro** con un botón en el panel lateral. Por defecto es oscuro y la elección se guarda en `localStorage`.
- **Skins visuales** seleccionables en el panel lateral (ver [Skins](#skins)).

---

## Cómo ejecutar el juego

No hay nada que instalar ni compilar. Tienes dos opciones:

### Opción 1: abrir el archivo directamente

```bash
open index.html        # macOS
xdg-open index.html    # Linux
start index.html       # Windows
```

### Opción 2: servidor local (recomendado)

Cualquier servidor estático funciona. Algunos ejemplos:

```bash
# Con Python 3
python3 -m http.server 8000

# Con Node.js (npx)
npx serve .

# Con PHP
php -S localhost:8000
```

Después abre `http://localhost:8000` en el navegador.

---

## Controles

| Tecla     | Acción                            |
| --------- | --------------------------------- |
| `←` / `→` | Mover la pieza horizontalmente    |
| `↑` o `X` | Rotar en sentido horario (ver [Modos](#modos-y-desafíos)) |
| `↓`       | Soft drop (bajar más rápido)      |
| `Espacio` | Hard drop (caída instantánea)     |
| `P` o `Esc` | Abrir el menú de pausa / reanudar |
| `M`       | Activar / silenciar el sonido     |
| `E`       | Abrir el menú de habilidades (con la barra llena) |
| `1`–`4`   | Elegir habilidad (`Esc` o `E` cierra el menú) |
| `C` / `Shift` | Reservar la pieza (hold) o intercambiarla con la reservada; una vez por pieza |

### Menú de pausa

- **Reanudar:** vuelve a la partida.
- **Reiniciar:** empieza de nuevo en el mismo modo, sin recargar la página.
- **Ver controles:** muestra las teclas dentro del menú (`Esc` o `Volver` regresan).
- **Nivel inicial:** de 1 a 11; se aplica a la próxima partida, no a la actual. Rotación inversa empieza siempre en el nivel 4.
- **Cambiar modo:** vuelve al menú de modos.

Mientras el menú está abierto el juego ignora los controles, y una tecla mantenida al reanudar no actúa hasta que se vuelve a pulsar.

---

## Skins

El selector `SKIN` del panel izquierdo cambia la apariencia al instante, sin recargar ni reiniciar la partida. La elección se guarda en `localStorage`.

| Skin | Apariencia |
| ---- | ---------- |
| Retro | Bloques cuadrados de colores planos (por defecto) |
| Neon | Fondo negro y bloques con borde brillante (`shadowBlur`). Desactiva el modo claro/oscuro |
| Pastel | Colores suaves y bordes redondeados |
| Pixel art | Textura de píxeles sobre cada bloque, tipografía monoespaciada |

Cada skin es una entrada de `SKINS` en `game.js` (paleta `colors` y función `paint`) más, si hace falta, un bloque `[data-skin="..."]` en `style.css`. Una paleta nueva debe tener los mismos índices que `COLORS`.

---

## Modos y desafíos

Al abrir el juego se elige un modo. Desde el [menú de pausa](#menú-de-pausa) o el final de la partida, `Cambiar modo` vuelve a ese menú y `Reiniciar` repite el actual.

| Modo | Objetivo | Reglas |
| ---- | -------- | ------ |
| Clásico | Sin objetivo | Partida sin fin |
| Contrarreloj | Limpiar 40 líneas en 2 minutos | Se pierde si se agota el tiempo |
| Basura | Sobrevivir 2 minutos | Cada 10 s sube una fila gris con un hueco al azar |
| Bloques fijos | Eliminar todos los bloques ▣ | Empiezan colocados. Caen con las líneas, pero Gravedad no los mueve y Tinte no los tiñe |
| Invisible | Limpiar 10 líneas | Las piezas fijadas no se ven y no hay pieza fantasma |
| Rotación inversa | Limpiar 30 líneas | Empieza en el nivel 4; desde el nivel 5 la rotación es antihoraria |

El panel `OBJETIVO` muestra el progreso. En los desafíos siguen activos los combos y power-ups.

---

## Piezas especiales

| Pieza | Bloques | Cuándo aparece |
| ----- | ------- | -------------- |
| +     | 5       | Ocasionalmente |
| U     | 5       | Ocasionalmente |
| Y     | 5       | Ocasionalmente |
| 1 × 1 | 1       | Recompensa tras un Tetris (4 líneas o más a la vez) |

Cada pieza nueva tiene un 10 % de probabilidad de ser un pentominó (+, U o Y). La pieza 1 × 1 nunca sale al azar: aparece en `NEXT` tras hacer un Tetris y se fija como un bloque normal. Si a la vez toca un power-up, este llega justo después.

---

## Power-ups

Cada vez que se cruza un múltiplo de 5 líneas, en `NEXT` aparece una pieza especial de 1 × 1 con un efecto al azar. Se activa al fijarse y se consume. El panel `POWER-UP` muestra cuántas líneas faltan.

| Pieza       | Efecto al fijarse |
| ----------- | ----------------- |
| 💣 Bomba    | Destruye el área 3 × 3 a su alrededor |
| ⚡ Rayo     | Limpia su columna y su fila (lo de arriba baja) |
| 🎨 Tinte    | Convierte en comodines todos los bloques del color que tiene debajo (o del más abundante, si no hay ninguno) |
| ⬇️ Gravedad | Compacta las columnas y elimina los huecos |
| ❄️ Congelar | Detiene la caída automática durante 5 s; se puede seguir jugando |

**Comodines (★):** cada comodín compensa un hueco de su fila. Una fila con 2 comodines se elimina aunque le falten hasta 2 celdas.

**Puntuación:** Bomba y Rayo dan 10 puntos × nivel por bloque destruido (no cuentan como líneas). Las líneas que se completen tras un efecto puntúan con normalidad.

---

## Habilidades

Cada línea eliminada suma 1 punto de energía, hasta 5. Con la barra llena, `E` (o el botón `Activar`) detiene la partida para elegir una habilidad, que consume toda la energía.

| Habilidad | Efecto |
| --------- | ------ |
| 1. Visión | Muestra las siguientes 5 piezas durante 5 colocaciones. Los premios (1 × 1 y power-ups) se cuelan delante |
| 2. Intercambio | Cambia la pieza actual por otra distinta al azar, que sale desde arriba. No sirve con la 1 × 1 ni los power-ups |
| 3. Cámara lenta | La caída automática va 3 veces más despacio durante 10 s. No afecta al cronómetro de los desafíos |
| 4. Deshacer | Retira la última pieza colocada, con sus líneas y puntos, y la devuelve arriba. Solo un paso |

---

## Combos y bonificaciones

| Jugada | Puntos (antes de multiplicar por el nivel) |
| ------ | ------------------------------------------ |
| Combo | Los puntos de las líneas se multiplican por la cadena: x1, x2, x3, x4… |
| T-spin | 400 sin líneas, 800 / 1200 / 1600 con 1, 2 o 3 líneas (sustituye a la puntuación normal) |
| Back-to-Back | × 1,5 al encadenar Tetris o T-spins con líneas |
| Perfect Clear | + 800 / 1200 / 1800 / 2000 por dejar el tablero vacío con 1, 2, 3 o 4+ líneas |

`puntos = (base × B2B × combo + Perfect Clear) × nivel`

- **Combo:** cuenta los turnos consecutivos que eliminan líneas. Una pieza fijada sin líneas lo reinicia; las piezas especiales de power-up no lo rompen.
- **T-spin:** la T debe fijarse justo después de un giro, con al menos 3 de las 4 esquinas de su caja 3 × 3 ocupadas. No se distingue el T-spin mini.
- **Back-to-Back:** la cadena solo se rompe al eliminar líneas sin Tetris ni T-spin; las piezas sin líneas no la afectan.
- **Efectos:** texto flotante, destello de las filas, sacudida en Back-to-Back y Perfect Clear (se omite con movimiento reducido) y sonidos generados con Web Audio, cuyo tono sube con el combo.

---

## Tabla de records

La pantalla de inicio y el final de la partida muestran las 5 mejores puntuaciones, el mejor combo y el máximo de líneas conseguidas en una partida. La tabla es común a todos los modos y cada entrada indica en cuál se logró.

- Si la puntuación entra en el top, se resalta y aparece un campo para escribir el nombre (12 caracteres como máximo). La entrada se guarda aunque no se escriba nada, con el último nombre usado o `Anónimo`.
- Solo cuentan las partidas terminadas: reiniciar o cambiar de modo desde la pausa no registra nada.
- `Borrar records` elimina la tabla y las marcas, previa confirmación.

Todo se guarda en `localStorage`, así que es propio de cada navegador.

---

## Cómo funciona

El juego se compone de tres archivos que cooperan:

### 1. `index.html`

Define la estructura visual:

- Un `<canvas id="board">` de **300 × 600** píxeles donde se renderiza el tablero.
- Un panel lateral con `SCORE`, `LINES`, `LEVEL`, vista de la siguiente pieza y la lista de controles.
- Un overlay para los estados **PAUSA** y **GAME OVER**.

### 2. `style.css`

Aporta el aspecto visual con estética _dark / retro arcade_ (y un tema claro alternativo definido con variables CSS en `:root` y `[data-theme="light"]`): fondo oscuro, tipografía monoespaciada para los marcadores y _backdrop blur_ en los overlays.

### 3. `game.js`

Contiene toda la lógica del juego. A grandes rasgos:

- **Modelo del tablero**: una matriz `ROWS × COLS` donde cada celda guarda `0` (vacía) o un índice de color: 1–12 identifica la pieza, 13 es un comodín, 14–18 son los power-ups (solo en la pieza activa), 19 es un bloque fijo y 20 es basura.
- **Piezas**: definidas como matrices cuadradas (la 1 × 1 incluida). Para rotar se calcula la transposición + reverso de filas (`rotateCW`).
- **Detección de colisiones** (`collide`): comprueba que ninguna celda de la pieza salga del tablero ni se solape con bloques ya fijados.
- **Wall kicks** (`tryRotate`): si la rotación choca, intenta desplazar la pieza ±1 y ±2 columnas antes de descartar el giro.
- **Game loop** (`loop`): basado en `requestAnimationFrame`, acumula el tiempo transcurrido y baja la pieza una fila cuando se supera `dropInterval`.
- **Limpieza de líneas** (`clearLines`): recorre el tablero de abajo hacia arriba; cada fila completa se elimina y se inserta una vacía en la cima.
- **Puntuación** (`scoreTurn`): aplica los [combos y bonificaciones](#combos-y-bonificaciones) sobre la tabla clásica `[0, 100, 300, 500, 800]` multiplicada por el nivel actual (a partir de la quinta línea simultánea, +200 por línea); el hard drop suma 2 puntos por celda recorrida y el soft drop 1 punto por fila.
- **Nivel y velocidad**: el nivel parte del inicial elegido y sube cada 10 líneas; la velocidad de caída se calcula como `max(100, 1000 − (level − 1) × 90)` milisegundos.
- **Ghost piece** (`ghostY`): proyecta la posición final de la pieza actual hacia abajo y la dibuja con `globalAlpha = 0.2`.

### Flujo del juego

```
init()
  ├─ createBoard()                  → matriz vacía
  ├─ next = randomPiece()
  ├─ spawn()                        → mueve next a current y genera nueva next
  └─ requestAnimationFrame(loop)
        ↓
   loop(timestamp)
     ├─ acumula dt
     ├─ si dt ≥ dropInterval → baja la pieza o llama a lockPiece()
     ├─ draw()  (grid + tablero + ghost + pieza actual)
     └─ requestAnimationFrame(loop)

   keydown → mover / rotar / soft-drop / hard-drop / pausa
```

Cuando una pieza recién generada ya colisiona al aparecer (`spawn`), se dispara `endGame()` y se muestra el overlay de **Game Over**.

---

## Tecnologías

- **HTML5** — marcado y dos elementos `<canvas>` (tablero y vista previa).
- **CSS3** — _flexbox_, variables de color (temas oscuro y claro), `backdrop-filter` y `box-shadow`.
- **JavaScript (ES6+) vanilla** — `const`/`let`, _arrow functions_, _spread operator_, `Array.from`, _template literals_…
- **Canvas 2D API** — para todo el renderizado del juego.
- **`requestAnimationFrame`** — para el bucle de juego sincronizado con el navegador.

**Sin dependencias.** No hay `package.json`, ni bundler, ni transpilador.

---

## Estructura del proyecto

```
03-tetris/
├── index.html      # Estructura del DOM y canvas
├── style.css       # Estilos del juego (temas dark y light)
├── game.js         # Toda la lógica del Tetris (~500 líneas)
└── README.md
```

---

## Personalización

Algunos parámetros fáciles de tunear en `game.js`:

| Constante      | Significado                              | Por defecto           |
| -------------- | ---------------------------------------- | --------------------- |
| `COLS`         | Columnas del tablero                     | `10`                  |
| `ROWS`         | Filas del tablero                        | `20`                  |
| `BLOCK`        | Tamaño en píxeles de cada celda          | `30`                  |
| `COLORS`       | Paleta de colores por tipo de celda      | 20 colores            |
| `NEON_COLORS` / `PASTEL_COLORS` | Paletas de los skins Neon y Pastel | 20 colores |
| `LINE_SCORES`  | Puntos por 1, 2, 3 o 4 líneas eliminadas | `[0,100,300,500,800]` |
| `dropInterval` | Velocidad inicial de caída en ms         | `1000`                |
| `TOP_SIZE`     | Puntuaciones que guarda la tabla (el título `TOP 5` está en `index.html`) | `5` |
| `POWERUP_EVERY` | Líneas entre piezas especiales          | `5`                   |
| `FREEZE_MS`    | Duración de Congelar en ms               | `5000`                |
| `ENERGY_MAX`   | Líneas para llenar la barra de energía   | `5`                   |
| `PREVIEW_COUNT` / `PREVIEW_TURNS` | Piezas y duración de Visión | `5` / `5` |
| `SLOW_MS` / `SLOW_FACTOR` | Duración y factor de Cámara lenta | `10000` / `3` |
| `MAX_START_LEVEL` | Nivel inicial más alto seleccionable | `11`            |
| `CELL_SCORE`   | Puntos por bloque destruido              | `10`                  |
| `PENTOMINO_CHANCE` | Probabilidad de que salga un pentominó | `0.1`              |
| `SPRINT_LINES` / `SPRINT_MS` | Objetivo y tiempo de Contrarreloj | `40` / `120000` |
| `GARBAGE_EVERY_MS` / `SURVIVE_MS` | Frecuencia de la basura y tiempo a sobrevivir | `10000` / `120000` |
| `STONE_LAYOUT` | Disposición de los bloques fijos         | 4 filas               |
| `INVISIBLE_LINES` | Objetivo de Invisible                 | `10`                  |
| `REVERSE_LINES` / `REVERSE_FROM_LEVEL` | Objetivo y nivel de la rotación inversa | `30` / `5` |

> Si cambias `COLS`, `ROWS` o `BLOCK`, recuerda ajustar también `width` y `height` del `<canvas id="board">` en `index.html` para que coincida (`COLS × BLOCK` × `ROWS × BLOCK`).

---

## Licencia

Proyecto de uso libre con fines educativos y de práctica.
