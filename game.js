'use strict';

const COLS = 10;
const ROWS = 20;
const BLOCK = 30;

const COLORS = [
  null,
  '#4dd0e1', // I - cyan
  '#ffd54f', // O - yellow
  '#ba68c8', // T - purple
  '#81c784', // S - green
  '#e57373', // Z - red
  '#90caf9', // J - azul pálido
  '#ffb74d', // L - orange
  '#9e9e9e', // Tuerca - gris metálico
  '#aed581', // + - lima
  '#4db6ac', // U - verde azulado
  '#7986cb', // Y - índigo
  '#f48fb1', // Single - rosa
  '#cfd8dc', // Comodín - plata
  '#ff8a65', // Bomba
  '#5e35b1', // Rayo
  '#ec407a', // Tinte
  '#8d6e63', // Gravedad
  '#29b6f6', // Congelar
  '#78909c', // Bloque fijo (desafíos)
  '#616161', // Basura (desafíos)
];

// Paletas alternativas: mismos índices que COLORS
const NEON_COLORS = [
  null,
  '#00f0ff', '#fff200', '#d94bff', '#39ff6a', '#ff3860', '#3d8bff', '#ff9f1c',
  '#c8d6ff', '#b6ff00', '#00ffc3', '#7a6bff', '#ff4fd8', '#f5f7ff',
  '#ff6a3d', '#a259ff', '#ff2e93', '#ffab5e', '#38c8ff', '#8fa3c7', '#6f7488',
];

const PASTEL_COLORS = [
  null,
  '#a8e6ef', '#ffeaa7', '#d9b8f0', '#bfe8c0', '#f7b2b2', '#b8d4fa', '#ffd3a8',
  '#d5d5de', '#dcedb5', '#a9ded6', '#bcc3ef', '#f9c4d9', '#e8eef2',
  '#ffc1ad', '#c3b1ee', '#f6a9c4', '#d3bcb2', '#aedcf7', '#bccbd4', '#b9b4bc',
];

const STANDARD_TYPES = [1, 2, 3, 4, 5, 6, 7, 8];
const PENTOMINO_TYPES = [9, 10, 11];
const PENTOMINO_CHANCE = 0.1; // probabilidad de que la siguiente pieza sea un pentominó
const SINGLE = 12;            // 1×1: solo como recompensa tras un Tetris
const TETRIS_LINES = 4;

// Índices sin entrada en PIECES: randomPiece() nunca los genera
const WILD = 13;
const POWERUPS = {
  14: { id: 'bomb', name: 'Bomba', icon: '💣' },
  15: { id: 'bolt', name: 'Rayo', icon: '⚡' },
  16: { id: 'dye', name: 'Tinte', icon: '🎨' },
  17: { id: 'gravity', name: 'Gravedad', icon: '⬇️' },
  18: { id: 'freeze', name: 'Congelar', icon: '❄️' },
};
const POWERUP_EVERY = 5;   // líneas entre piezas especiales
const FREEZE_MS = 5000;
const FLASH_MS = 250;
const CELL_SCORE = 10;     // por bloque destruido con Bomba o Rayo

// Habilidades cargables
const ENERGY_MAX = 5;          // líneas para llenar la barra
const PREVIEW_COUNT = 5;       // piezas visibles con Visión, incluida la de NEXT
const PREVIEW_TURNS = 5;       // colocaciones que dura Visión
const SLOW_MS = 10000;
const SLOW_FACTOR = 3;

// Celdas propias de los desafíos
const STONE = 19;
const GARBAGE = 20;

// Más allá de este nivel la caída ya no acelera
const MAX_START_LEVEL = 11;

const SPRINT_LINES = 40;
const SPRINT_MS = 120000;
const GARBAGE_EVERY_MS = 10000;
const SURVIVE_MS = 120000;
const INVISIBLE_LINES = 10;
const REVERSE_LINES = 30;
const REVERSE_START_LEVEL = 4;
const REVERSE_FROM_LEVEL = 5;  // desde este nivel la rotación es antihoraria
const MAX_TICK_MS = 250;       // con la pestaña oculta el cronómetro no salta

// Disposición de los bloques fijos, apoyada en el fondo ('#' = bloque)
const STONE_LAYOUT = [
  '#........#',
  '##......##',
  '#.##..##.#',
  '##.####.##',
];

// available() indica si la habilidad tiene sentido ahora; use() la aplica
const ABILITIES = [
  {
    name: 'Visión',
    description: `Ver las siguientes ${PREVIEW_COUNT} piezas durante ${PREVIEW_TURNS} colocaciones`,
    available: () => true,
    use: () => { previewLeft = PREVIEW_TURNS; },
  },
  {
    name: 'Intercambio',
    description: 'Cambia la pieza actual por otra al azar',
    available: () => swapCandidates().length > 0,
    use: swapPiece,
  },
  {
    name: 'Cámara lenta',
    description: `La pieza cae ${SLOW_FACTOR} veces más despacio durante ${SLOW_MS / 1000} s`,
    available: () => true,
    use: () => { slowLeft = SLOW_MS; },
  },
  {
    name: 'Deshacer',
    description: 'Retira la última pieza colocada y la devuelve arriba',
    available: () => canUndo(),
    use: undoLastMove,
  },
];

// goal() indica si se ha cumplido el objetivo; status() es el texto del panel
const MODES = {
  classic: {
    name: 'Clásico',
    description: 'Partida sin fin',
  },
  sprint: {
    name: 'Contrarreloj',
    description: `Limpia ${SPRINT_LINES} líneas en ${SPRINT_MS / 60000} minutos`,
    timeLimit: SPRINT_MS,
    goal: () => lines >= SPRINT_LINES,
    status: () => `${lines}/${SPRINT_LINES} líneas · ${formatTime(SPRINT_MS - elapsed)}`,
  },
  garbage: {
    name: 'Basura',
    description: `Sobrevive ${SURVIVE_MS / 60000} minutos: sube basura cada ${GARBAGE_EVERY_MS / 1000} s`,
    garbageEvery: GARBAGE_EVERY_MS,
    goal: () => elapsed >= SURVIVE_MS,
    status: () => `${formatTime(SURVIVE_MS - elapsed)} · basura en ${Math.ceil(garbageLeft / 1000)} s`,
  },
  stones: {
    name: 'Bloques fijos',
    description: 'Elimina todos los bloques pre-colocados',
    layout: STONE_LAYOUT,
    goal: () => countCells(STONE) === 0,
    status: () => `quedan ${countCells(STONE)} bloques`,
  },
  invisible: {
    name: 'Invisible',
    description: `Limpia ${INVISIBLE_LINES} líneas: las piezas desaparecen al fijarse`,
    invisible: true,
    goal: () => lines >= INVISIBLE_LINES,
    status: () => `${lines}/${INVISIBLE_LINES} líneas`,
  },
  reverse: {
    name: 'Rotación inversa',
    description: `Limpia ${REVERSE_LINES} líneas: desde el nivel ${REVERSE_FROM_LEVEL} se gira al revés`,
    startLevel: REVERSE_START_LEVEL,
    reverseFrom: REVERSE_FROM_LEVEL,
    goal: () => lines >= REVERSE_LINES,
    status: () => `${lines}/${REVERSE_LINES} líneas · giro ${isReversed() ? '↺ invertido' : '↻ normal'}`,
  },
};

const PIECES = [
  null,
  [[0,0,0,0],[1,1,1,1],[0,0,0,0],[0,0,0,0]], // I
  [[2,2],[2,2]],                               // O
  [[0,3,0],[3,3,3],[0,0,0]],                  // T
  [[0,4,4],[4,4,0],[0,0,0]],                  // S
  [[5,5,0],[0,5,5],[0,0,0]],                  // Z
  [[6,0,0],[6,6,6],[0,0,0]],                  // J
  [[0,0,7],[7,7,7],[0,0,0]],                  // L
  [[8,8,8],[8,0,8],[8,8,8]],                  // Tuerca (agujero en el centro)
  [[0,9,0],[9,9,9],[0,9,0]],                  // +
  [[10,0,10],[10,10,10],[0,0,0]],             // U
  [[0,0,0,0],[11,11,11,11],[0,11,0,0],[0,0,0,0]], // Y
  [[12]],                                      // Single
];

const LINE_SCORES = [0, 100, 300, 500, 800];
const EXTRA_LINE_SCORE = 200; // por cada línea a partir de la quinta

const T_TYPE = 3;
const TSPIN_SCORES = [400, 800, 1200, 1600];          // por 0, 1, 2 o 3 líneas
const PERFECT_CLEAR_SCORES = [0, 800, 1200, 1800, 2000];
const B2B_MULTIPLIER = 1.5;
const POPUP_MS = 1200;
const CLEAR_NAMES = ['', 'SINGLE', 'DOUBLE', 'TRIPLE', 'TETRIS'];

const RECORDS_KEY = 'tetris-records';
const TOP_SIZE = 5;
const DEFAULT_NAME = 'Anónimo';

const canvas = document.getElementById('board');
const ctx = canvas.getContext('2d');
const nextCanvas = document.getElementById('next-canvas');
const nextCtx = nextCanvas.getContext('2d');
const scoreEl = document.getElementById('score');
const linesEl = document.getElementById('lines');
const levelEl = document.getElementById('level');
const overlay = document.getElementById('overlay');
const overlayTitle = document.getElementById('overlay-title');
const overlayScore = document.getElementById('overlay-score');
const restartBtn = document.getElementById('restart-btn');
const themeToggle = document.getElementById('theme-toggle');
const skinMenu = document.getElementById('skin-menu');
const powerupEl = document.getElementById('powerup');
const comboEl = document.getElementById('combo');
const soundToggle = document.getElementById('sound-toggle');
const objectiveSection = document.getElementById('objective-section');
const objectiveName = document.getElementById('objective-name');
const objectiveEl = document.getElementById('objective');
const modeMenu = document.getElementById('mode-menu');
const menuBtn = document.getElementById('menu-btn');
const abilityMenuEl = document.getElementById('ability-menu');
const abilityBtn = document.getElementById('ability-btn');
const energyBar = document.getElementById('energy');
const energyFill = document.getElementById('energy-fill');
const slowEl = document.getElementById('slow');
const holdSection = document.getElementById('hold-section');
const holdCanvas = document.getElementById('hold-canvas');
const holdCtx = holdCanvas.getContext('2d');
const queueSection = document.getElementById('queue-section');
const queueCanvas = document.getElementById('queue-canvas');
const queueCtx = queueCanvas.getContext('2d');
const pauseMenuEl = document.getElementById('pause-menu');
const pauseMainEl = document.getElementById('pause-main');
const pauseControlsEl = document.getElementById('pause-controls');
const resumeBtn = document.getElementById('resume-btn');
const pauseRestartBtn = document.getElementById('pause-restart-btn');
const controlsBtn = document.getElementById('controls-btn');
const backBtn = document.getElementById('back-btn');
const startLevelSelect = document.getElementById('start-level');
const startLevelNote = document.getElementById('start-level-note');
const recordsEl = document.getElementById('records');
const recordsList = document.getElementById('records-list');
const recordsEmpty = document.getElementById('records-empty');
const bestComboEl = document.getElementById('best-combo');
const maxLinesEl = document.getElementById('max-lines');
const resetRecordsBtn = document.getElementById('reset-records-btn');
const recordForm = document.getElementById('record-form');
const recordRank = document.getElementById('record-rank');
const recordName = document.getElementById('record-name');

let gridColor = '#22222e';
let skin;  // entrada activa de SKINS; sobrevive a init()

let board, current, next, score, lines, level, paused, gameOver, lastTime, dropAccum, dropInterval, animId;
let powerupPending, singlePending, freezeLeft, effects;
let combo, backToBack, lastRotated, popup;
let audioCtx = null, muted = false;
let mode = MODES.classic;  // sobrevive a init(): reiniciar repite el mismo modo
let elapsed, garbageLeft, menuOpen;
let nextStartLevel = 1;  // elegido en la pausa; sobrevive a init()
let baseLevel;           // nivel inicial de la partida en curso
const playKeys = new Set();  // teclas pulsadas durante el juego desde la última interrupción
let energy, abilityMenuOpen, previewLeft, slowLeft;
let queue;     // tipos de las piezas que siguen a next
let held;      // tipo de la pieza reservada, o null
let holdUsed;  // true tras reservar/intercambiar hasta que la pieza se asiente
let lastMove;  // estado previo a la última colocación, o null
let maxCombo;  // mejor cadena de la partida en curso
let records;           // sobrevive a init(): copia en memoria de localStorage
let lastEntry = null;  // entrada del top creada por la partida recién terminada
let beaten = {};       // marcas sueltas superadas en esa partida

function createBoard() {
  return Array.from({ length: ROWS }, () => new Array(COLS).fill(0));
}

function applyLayout(layout) {
  layout.forEach((row, i) => {
    const y = ROWS - layout.length + i;
    for (let c = 0; c < COLS; c++) if (row[c] === '#') board[y][c] = STONE;
  });
}

function countCells(value) {
  return board.reduce((total, row) => total + row.filter(v => v === value).length, 0);
}

function createPiece(type) {
  const shape = PIECES[type].map(row => [...row]);
  return { type, shape, x: Math.floor(COLS / 2) - Math.floor(shape[0].length / 2), y: 0 };
}

function pieceOfType(type) {
  if (!POWERUPS[type]) return createPiece(type);
  return { type, shape: [[type]], x: Math.floor(COLS / 2), y: 0 };
}

function randomType() {
  const pool = Math.random() < PENTOMINO_CHANCE ? PENTOMINO_TYPES : STANDARD_TYPES;
  return pool[Math.floor(Math.random() * pool.length)];
}

// Siguiente tipo de la cola, que se mantiene siempre con PREVIEW_COUNT - 1 o más
function takeFromQueue() {
  const type = queue.shift();
  while (queue.length < PREVIEW_COUNT - 1) queue.push(randomType());
  return type;
}

function randomPowerup() {
  const types = Object.keys(POWERUPS);
  const type = Number(types[Math.floor(Math.random() * types.length)]);
  return pieceOfType(type);
}

function collide(shape, ox, oy) {
  for (let r = 0; r < shape.length; r++) {
    for (let c = 0; c < shape[r].length; c++) {
      if (!shape[r][c]) continue;
      const nx = ox + c;
      const ny = oy + r;
      if (nx < 0 || nx >= COLS || ny >= ROWS) return true;
      if (ny >= 0 && board[ny][nx]) return true;
    }
  }
  return false;
}

function rotateCW(shape) {
  const rows = shape.length, cols = shape[0].length;
  const result = Array.from({ length: cols }, () => new Array(rows).fill(0));
  for (let r = 0; r < rows; r++)
    for (let c = 0; c < cols; c++)
      result[c][rows - 1 - r] = shape[r][c];
  return result;
}

function isReversed() {
  return Boolean(mode.reverseFrom) && level >= mode.reverseFrom;
}

function tryRotate() {
  // Tres giros horarios equivalen a uno antihorario
  const rotated = isReversed() ? rotateCW(rotateCW(rotateCW(current.shape))) : rotateCW(current.shape);
  const kicks = [0, -1, 1, -2, 2];
  for (const kick of kicks) {
    if (!collide(rotated, current.x + kick, current.y)) {
      current.shape = rotated;
      current.x += kick;
      lastRotated = true;
      return;
    }
  }
}

function merge() {
  for (let r = 0; r < current.shape.length; r++)
    for (let c = 0; c < current.shape[r].length; c++)
      if (current.shape[r][c])
        board[current.y + r][current.x + c] = current.shape[r][c];
}

// Cada comodín de una fila compensa un hueco
function isRowComplete(row) {
  let holes = 0, wilds = 0;
  for (const v of row) {
    if (!v) holes++;
    else if (v === WILD) wilds++;
  }
  return holes < row.length && holes <= wilds;
}

function removeRow(r) {
  board.splice(r, 1);
  board.unshift(new Array(COLS).fill(0));
}

function lineScore(cleared) {
  const max = LINE_SCORES.length - 1;
  if (cleared <= max) return LINE_SCORES[cleared];
  return LINE_SCORES[max] + (cleared - max) * EXTRA_LINE_SCORE;
}

// Regla de las 3 esquinas: la T quedó fijada tras un giro con al menos
// 3 de las 4 esquinas de su caja 3×3 ocupadas (paredes y suelo cuentan)
function isTSpin() {
  if (current.type !== T_TYPE || !lastRotated) return false;
  const { x, y } = current;
  const corners = [[x, y], [x + 2, y], [x, y + 2], [x + 2, y + 2]];
  return corners.filter(([cx, cy]) => collide([[1]], cx, cy)).length >= 3;
}

// Elimina las filas completas y devuelve cuántas eran
function clearLines() {
  let cleared = 0;
  const cells = [];
  for (let r = ROWS - 1; r >= 0; r--) {
    if (isRowComplete(board[r])) {
      // r - cleared es la posición que la fila ocupaba en pantalla
      for (let c = 0; c < COLS; c++) cells.push([c, r - cleared]);
      removeRow(r);
      cleared++;
      r++;
    }
  }
  if (cleared) flash(cells);
  return cleared;
}

// Puntúa el turno: líneas, T-spin, combo, Back-to-Back y Perfect Clear
function scoreTurn(cleared, tspin, isPowerup) {
  if (!cleared) {
    // Las piezas especiales no rompen el combo
    if (!isPowerup) combo = 0;
    if (tspin) {
      const points = TSPIN_SCORES[0] * level;
      score += points;
      announce(['T-SPIN'], points);
      playSound({ tspin });
    }
    return;
  }

  combo++;
  maxCombo = Math.max(maxCombo, combo);
  const wasCharged = energy >= ENERGY_MAX;
  energy = Math.min(ENERGY_MAX, energy + cleared);
  const difficult = tspin || cleared >= TETRIS_LINES;
  const isB2B = difficult && backToBack;
  backToBack = difficult;

  let base = tspin ? TSPIN_SCORES[Math.min(cleared, TSPIN_SCORES.length - 1)] : lineScore(cleared);
  if (isB2B) base *= B2B_MULTIPLIER;

  const perfect = board.every(row => row.every(v => !v));
  const bonus = perfect ? PERFECT_CLEAR_SCORES[Math.min(cleared, PERFECT_CLEAR_SCORES.length - 1)] : 0;
  const points = Math.round(base * combo + bonus) * level;
  score += points;

  const labels = [];
  const name = CLEAR_NAMES[Math.min(cleared, CLEAR_NAMES.length - 1)];
  if (tspin) labels.push(`T-SPIN ${name}`);
  else if (cleared >= TETRIS_LINES) labels.push(name);
  if (isB2B) labels.push('BACK-TO-BACK');
  if (combo > 1) labels.push(`COMBO x${combo}`);
  if (perfect) labels.push('PERFECT CLEAR');
  if (labels.length) announce(labels, points);
  if (!wasCharged && energy >= ENERGY_MAX) announceText(['¡ENERGÍA LISTA!']);
  if (perfect || isB2B) shake();
  playSound({ tspin, isB2B, perfect, combo });

  const before = lines;
  lines += cleared;
  const wasReversed = isReversed();
  level = levelFor(lines);
  dropInterval = speedFor(level);
  if (!wasReversed && isReversed()) announceText(['ROTACIÓN', 'INVERSA']);
  if (Math.floor(lines / POWERUP_EVERY) > Math.floor(before / POWERUP_EVERY)) {
    powerupPending = true;
  }
  if (cleared >= TETRIS_LINES) singlePending = true;
}

// ---- Efectos visuales y de sonido ----

function announce(labels, points) {
  announceText([...labels, `+${points.toLocaleString()}`]);
}

// Se acumula con el aviso visible para que uno no pise al otro
function announceText(labels) {
  popup = { labels: [...(popup?.labels ?? []), ...labels], left: POPUP_MS };
}

function shake() {
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  canvas.animate(
    [0, -6, 6, -4, 4, 0].map(x => ({ transform: `translateX(${x}px)` })),
    { duration: 300 },
  );
}

// El navegador solo permite iniciar el audio tras una acción del usuario
function ensureAudio() {
  const AudioContext = window.AudioContext || window.webkitAudioContext;
  if (!AudioContext) return;
  audioCtx ??= new AudioContext();
  if (audioCtx.state === 'suspended') audioCtx.resume();
}

function tone(freq, delay, duration, type = 'square') {
  const start = audioCtx.currentTime + delay;
  const osc = audioCtx.createOscillator();
  const gain = audioCtx.createGain();
  osc.type = type;
  osc.frequency.value = freq;
  gain.gain.setValueAtTime(0.06, start);
  gain.gain.exponentialRampToValueAtTime(0.001, start + duration);
  osc.connect(gain).connect(audioCtx.destination);
  osc.start(start);
  osc.stop(start + duration);
}

// El tono sube un semitono por cada eslabón del combo
function playSound({ tspin, isB2B, perfect, combo: chain = 1 }) {
  if (muted || !audioCtx) return;
  const root = 330 * 2 ** (Math.min(chain - 1, 12) / 12);
  tone(root, 0, 0.12);
  tone(root * 1.5, 0.07, 0.12);
  if (tspin) [1, 1.19, 1.5].forEach((m, i) => tone(root * 2 * m, 0.14 + i * 0.05, 0.1, 'sawtooth'));
  if (isB2B) tone(root / 2, 0, 0.35, 'triangle');
  if (perfect) [1, 1.25, 1.5, 2, 2.5].forEach((m, i) => tone(523 * m, 0.2 + i * 0.09, 0.3, 'triangle'));
}

function setMuted(value) {
  muted = value;
  try { localStorage.setItem('muted', String(value)); } catch (e) { /* almacenamiento no disponible */ }
  soundToggle.textContent = muted ? '🔇' : '🔊';
  soundToggle.setAttribute('aria-pressed', String(!muted));
}

function loadSound() {
  let saved = null;
  try { saved = localStorage.getItem('muted'); } catch (e) { /* ignorar */ }
  setMuted(saved === 'true');
}

// ---- Power-ups ----

function flash(cells) {
  effects.push({ cells, left: FLASH_MS });
}

function destroyCells(cells) {
  let destroyed = 0;
  for (const [x, y] of cells) {
    if (board[y][x]) destroyed++;
    board[y][x] = 0;
  }
  score += destroyed * CELL_SCORE * level;
  flash(cells);
}

function useBomb(x, y) {
  const cells = [];
  for (let r = Math.max(0, y - 1); r <= Math.min(ROWS - 1, y + 1); r++)
    for (let c = Math.max(0, x - 1); c <= Math.min(COLS - 1, x + 1); c++)
      cells.push([c, r]);
  destroyCells(cells);
}

function useBolt(x, y) {
  const cells = [];
  for (let r = 0; r < ROWS; r++) cells.push([x, r]);
  for (let c = 0; c < COLS; c++) if (c !== x) cells.push([c, y]);
  destroyCells(cells);
  removeRow(y); // lo de arriba baja como con una línea, pero no cuenta como tal
}

function mostCommonColor() {
  const counts = new Array(COLORS.length).fill(0);
  for (const row of board)
    for (const v of row)
      if (v && v !== WILD && v !== STONE) counts[v]++;
  const best = Math.max(...counts);
  return best ? counts.indexOf(best) : 0;
}

function useDye(x, y) {
  let target = y + 1 < ROWS ? board[y + 1][x] : 0;
  if (!target || target === WILD || target === STONE) target = mostCommonColor();
  if (!target) return;
  const cells = [];
  for (let r = 0; r < ROWS; r++)
    for (let c = 0; c < COLS; c++)
      if (board[r][c] === target) {
        board[r][c] = WILD;
        cells.push([c, r]);
      }
  flash(cells);
}

function useGravity() {
  const cells = [];
  for (let c = 0; c < COLS; c++) {
    let write = ROWS - 1;
    for (let r = ROWS - 1; r >= 0; r--) {
      const v = board[r][c];
      if (!v) continue;
      // Los bloques fijos no caen: lo de encima se apoya en ellos
      if (v === STONE) { write = r - 1; continue; }
      if (write !== r) {
        board[write][c] = v;
        board[r][c] = 0;
        cells.push([c, write]);
      }
      write--;
    }
  }
  flash(cells);
}

function applyPowerup() {
  const { x, y } = current;
  switch (POWERUPS[current.type].id) {
    case 'bomb': useBomb(x, y); break;
    case 'bolt': useBolt(x, y); break;
    case 'dye': useDye(x, y); break;
    case 'gravity': useGravity(); break;
    case 'freeze': freezeLeft = FREEZE_MS; break;
  }
  updateHUD();
}

function ghostY() {
  let gy = current.y;
  while (!collide(current.shape, current.x, gy + 1)) gy++;
  return gy;
}

function hardDrop() {
  const gy = ghostY();
  score += (gy - current.y) * 2;
  if (gy > current.y) lastRotated = false;
  current.y = gy;
  lockPiece();
}

function softDrop() {
  if (!collide(current.shape, current.x, current.y + 1)) {
    current.y++;
    lastRotated = false;
    score += 1;
    updateHUD();
  } else {
    lockPiece();
  }
}

function lockPiece() {
  // La pieza especial se consume: nunca se fija en el tablero
  const isPowerup = Boolean(POWERUPS[current.type]);
  // Solo ocurre si la basura empujó la pieza hasta el borde superior
  if (isAboveBoard()) { endGame(); return; }
  const tspin = isTSpin();
  saveMove();
  if (previewLeft > 0) previewLeft--;
  if (isPowerup) applyPowerup();
  else merge();
  scoreTurn(clearLines(), tspin, isPowerup);
  if (mode.goal?.()) { endGame(true); return; }
  holdUsed = false;
  spawn();
}

// ---- Desafíos ----

function levelFor(totalLines) {
  return baseLevel + Math.floor(totalLines / 10);
}

function speedFor(currentLevel) {
  return Math.max(100, 1000 - (currentLevel - 1) * 90);
}

function formatTime(ms) {
  const total = Math.max(0, Math.ceil(ms / 1000));
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, '0')}`;
}

function isAboveBoard() {
  return current.shape.some((row, r) => current.y + r < 0 && row.some(Boolean));
}

// Sube todo el tablero una fila; la partida acaba si algo se sale por arriba
function addGarbage() {
  if (board[0].some(Boolean)) { endGame(); return; }
  const row = new Array(COLS).fill(GARBAGE);
  row[Math.floor(Math.random() * COLS)] = 0;
  board.shift();
  board.push(row);
  addGarbageToLastMove(row);
  if (collide(current.shape, current.x, current.y)) {
    current.y--;
    lastRotated = false;
    if (isAboveBoard()) endGame();
  }
}

// Avanza el cronómetro y la basura del desafío activo
function updateChallenge(dt) {
  if (!mode.goal) return;
  const step = Math.min(dt, MAX_TICK_MS);
  elapsed += step;
  if (mode.goal()) {
    endGame(true);
  } else if (mode.timeLimit && elapsed >= mode.timeLimit) {
    endGame(false, 'TIEMPO AGOTADO');
  } else if (mode.garbageEvery && (garbageLeft -= step) <= 0) {
    garbageLeft += mode.garbageEvery;
    addGarbage();
  }
  updateObjectiveHUD();
}

function updateObjectiveHUD() {
  objectiveSection.hidden = !mode.goal;
  if (!mode.goal) return;
  if (objectiveName.textContent !== mode.name) objectiveName.textContent = mode.name;
  const text = mode.status();
  if (objectiveEl.textContent !== text) objectiveEl.textContent = text;
}

function spawn() {
  current = next;
  lastRotated = false;
  // La recompensa del Tetris va primero; un power-up pendiente espera su turno
  if (singlePending) {
    next = createPiece(SINGLE);
    singlePending = false;
  } else if (powerupPending) {
    next = randomPowerup();
    powerupPending = false;
  } else {
    next = pieceOfType(takeFromQueue());
  }
  if (collide(current.shape, current.x, current.y)) {
    endGame();
  }
  drawNext();
  updateHUD();
}

// ---- Habilidades ----

function fits(piece) {
  return !collide(piece.shape, piece.x, piece.y);
}

// Las especiales (1×1 y power-ups) no se pueden cambiar por otra
function swapCandidates() {
  const pool = [...STANDARD_TYPES, ...PENTOMINO_TYPES];
  if (!pool.includes(current.type)) return [];
  return pool.filter(type => type !== current.type && fits(createPiece(type)));
}

// Sustituye la pieza activa por una nueva en la posición de salida
function replaceCurrent(type) {
  current = pieceOfType(type);
  lastRotated = false;
  dropAccum = 0;
}

function swapPiece() {
  const candidates = swapCandidates();
  replaceCurrent(candidates[Math.floor(Math.random() * candidates.length)]);
}

// Solo las piezas normales se pueden reservar (no la 1×1 ni los power-ups)
function canHold() {
  return !holdUsed && [...STANDARD_TYPES, ...PENTOMINO_TYPES].includes(current.type);
}

// Reserva la pieza actual o la intercambia con la reservada (una vez por pieza)
function holdPiece() {
  if (!canHold()) return;
  if (held === null) {
    held = current.type;
    holdUsed = true;
    dropAccum = 0;
    spawn();
    return;
  }
  if (!fits(pieceOfType(held))) return;
  const type = current.type;
  replaceCurrent(held);
  held = type;
  holdUsed = true;
  drawHold();
}

function saveMove() {
  lastMove = {
    board: board.map(row => [...row]),
    queue: [...queue],
    type: current.type,
    nextType: next.type,
    score, lines, level, dropInterval, combo, maxCombo, backToBack,
    powerupPending, singlePending, freezeLeft, previewLeft,
    held, holdUsed,
  };
}

// La basura que sube después también forma parte del estado al que se vuelve
function addGarbageToLastMove(row) {
  if (!lastMove) return;
  if (lastMove.board[0].some(Boolean)) { lastMove = null; return; }
  lastMove.board.shift();
  lastMove.board.push([...row]);
}

function canUndo() {
  if (!lastMove) return false;
  const piece = pieceOfType(lastMove.type);
  return piece.shape.every((row, r) =>
    row.every((v, c) => !v || !lastMove.board[piece.y + r][piece.x + c]));
}

// El cronómetro del desafío y la energía no retroceden
function undoLastMove() {
  ({ board, queue, score, lines, level, dropInterval, combo, maxCombo, backToBack,
    powerupPending, singlePending, freezeLeft, previewLeft, held, holdUsed } = lastMove);
  next = pieceOfType(lastMove.nextType);
  replaceCurrent(lastMove.type);
  lastMove = null;
  effects = [];
  popup = null;
  drawNext();
}

function openAbilities() {
  if (paused || gameOver || menuOpen || abilityMenuOpen || energy < ENERGY_MAX) return;
  cancelAnimationFrame(animId);
  playKeys.clear();
  showOverlay('HABILIDAD', 'Elige con 1-4 · Esc para volver');
  abilityMenuOpen = true;
  overlay.classList.add('abilities');
  abilityMenuEl.hidden = false;
  restartBtn.hidden = true;
  menuBtn.hidden = true;
  [...abilityMenuEl.children].forEach((button, i) => { button.disabled = !ABILITIES[i].available(); });
}

function closeAbilities() {
  abilityMenuOpen = false;
  overlay.classList.add('hidden');
  lastTime = performance.now();
  loop(lastTime);
}

function chooseAbility(index) {
  const ability = ABILITIES[index];
  if (!ability?.available()) return;
  energy = 0;
  ability.use();
  updateHUD();
  if (gameOver) return;
  drawNext(); // Visión debe mostrar el panel PRÓXIMAS de inmediato
  announceText([ability.name.toUpperCase()]);
  closeAbilities();
}

function buildAbilityMenu() {
  ABILITIES.forEach((ability, i) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'mode-btn';
    const name = document.createElement('strong');
    name.textContent = `${i + 1}. ${ability.name}`;
    const description = document.createElement('span');
    description.textContent = ability.description;
    button.append(name, description);
    button.addEventListener('click', () => {
      button.blur();
      chooseAbility(i);
    });
    abilityMenuEl.append(button);
  });
}

function updateAbilityHUD() {
  const ready = energy >= ENERGY_MAX;
  energyFill.style.width = `${(energy / ENERGY_MAX) * 100}%`;
  energyBar.classList.toggle('ready', ready);
  energyBar.setAttribute('aria-valuenow', String(energy));
  abilityBtn.disabled = !ready;
  const label = ready ? 'Activar (E)' : `${energy}/${ENERGY_MAX} líneas`;
  if (abilityBtn.textContent !== label) abilityBtn.textContent = label;
  const slow = slowLeft > 0 ? `🐢 ${Math.ceil(slowLeft / 1000)} s` : '';
  if (slowEl.textContent !== slow) slowEl.textContent = slow;
}

function updateHUD() {
  scoreEl.textContent = score.toLocaleString();
  linesEl.textContent = lines;
  levelEl.textContent = level;
  comboEl.textContent = (combo > 1 ? `x${combo}` : '—') + (backToBack ? ' · B2B' : '');
  updatePowerupHUD();
  updateObjectiveHUD();
  updateAbilityHUD();
}

function updatePowerupHUD() {
  const special = POWERUPS[current?.type] || POWERUPS[next?.type];
  let text;
  if (freezeLeft > 0) {
    text = `❄️ ${Math.ceil(freezeLeft / 1000)} s`;
  } else if (special) {
    text = `${special.icon} ${special.name}`;
  } else {
    const left = POWERUP_EVERY - (lines % POWERUP_EVERY);
    text = `en ${left} ${left === 1 ? 'línea' : 'líneas'}`;
  }
  if (powerupEl.textContent !== text) powerupEl.textContent = text;
}

// ---- Skins ----
// Cada paint* dibuja una celda cuya esquina superior izquierda es (px, py).
// drawBlock() las envuelve en save/restore, así que pueden cambiar el contexto.

function paintRetro(context, px, py, size, color) {
  context.fillStyle = color;
  context.fillRect(px + 1, py + 1, size - 2, size - 2);
  // highlight
  context.fillStyle = 'rgba(255,255,255,0.12)';
  context.fillRect(px + 1, py + 1, size - 2, 4);
}

// Interior translúcido y borde brillante con resplandor
function paintNeon(context, px, py, size, color) {
  const alpha = context.globalAlpha;
  context.fillStyle = color;
  context.globalAlpha = alpha * 0.25;
  context.fillRect(px + 3, py + 3, size - 6, size - 6);
  context.globalAlpha = alpha;
  context.shadowColor = color;
  context.shadowBlur = size * 0.45;
  context.strokeStyle = color;
  context.lineWidth = 2;
  context.strokeRect(px + 3, py + 3, size - 6, size - 6);
}

function paintPastel(context, px, py, size, color) {
  const radius = size * 0.28;
  context.fillStyle = color;
  context.beginPath();
  context.roundRect(px + 1, py + 1, size - 2, size - 2, radius);
  context.fill();
  // contorno para que no se pierdan sobre el fondo claro
  context.strokeStyle = 'rgba(0,0,0,0.18)';
  context.lineWidth = 1;
  context.stroke();
  // brillo suave en la mitad superior
  context.fillStyle = 'rgba(255,255,255,0.35)';
  context.beginPath();
  context.roundRect(px + size * 0.18, py + size * 0.14, size * 0.64, size * 0.22, size * 0.11);
  context.fill();
}

// Textura sobre una rejilla de 8×8: '+' aclara y '-' oscurece
const PIXEL_PATTERN = [
  '+++++++-',
  '+......-',
  '+.++...-',
  '+.+..-.-',
  '+....-.-',
  '+..-...-',
  '+.....+-',
  '--------',
];
const PIXEL_SHADES = { '+': 'rgba(255,255,255,0.4)', '-': 'rgba(0,0,0,0.35)' };

function paintPixel(context, px, py, size, color) {
  context.fillStyle = color;
  context.fillRect(px, py, size, size);
  // Bordes redondeados a píxeles enteros para que no queden costuras
  const edge = i => Math.round((i * size) / PIXEL_PATTERN.length);
  PIXEL_PATTERN.forEach((row, r) => {
    for (let c = 0; c < row.length; c++) {
      const shade = PIXEL_SHADES[row[c]];
      if (!shade) continue;
      context.fillStyle = shade;
      context.fillRect(px + edge(c), py + edge(r), edge(c + 1) - edge(c), edge(r + 1) - edge(r));
    }
  });
}

const SKINS = {
  retro: { name: 'Retro', colors: COLORS, paint: paintRetro },
  // ghostAlpha mayor: sobre negro, el borde fino casi no se ve con 0.2
  neon: { name: 'Neon', colors: NEON_COLORS, paint: paintNeon, iconColor: '#ffffff', ghostAlpha: 0.35 },
  pastel: { name: 'Pastel', colors: PASTEL_COLORS, paint: paintPastel, ghostAlpha: 0.5 },
  pixel: { name: 'Pixel art', colors: COLORS, paint: paintPixel },
};

function drawBlock(context, x, y, colorIndex, size, alpha) {
  if (!colorIndex) return;
  context.save();
  context.globalAlpha = alpha ?? 1;
  skin.paint(context, x * size, y * size, size, skin.colors[colorIndex]);
  const icon = colorIndex === WILD ? '★' : colorIndex === STONE ? '▣' : POWERUPS[colorIndex]?.icon;
  if (icon) {
    context.shadowBlur = 0;
    context.font = `${Math.floor(size * 0.6)}px system-ui, sans-serif`;
    context.textAlign = 'center';
    context.textBaseline = 'middle';
    context.fillStyle = skin.iconColor ?? '#37474f';
    context.fillText(icon, x * size + size / 2, y * size + size / 2 + 1);
  }
  context.restore();
}

function drawGrid() {
  ctx.strokeStyle = gridColor;
  ctx.lineWidth = 0.5;
  for (let c = 1; c < COLS; c++) {
    ctx.beginPath();
    ctx.moveTo(c * BLOCK, 0);
    ctx.lineTo(c * BLOCK, ROWS * BLOCK);
    ctx.stroke();
  }
  for (let r = 1; r < ROWS; r++) {
    ctx.beginPath();
    ctx.moveTo(0, r * BLOCK);
    ctx.lineTo(COLS * BLOCK, r * BLOCK);
    ctx.stroke();
  }
}

function draw() {
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  drawGrid();

  // En Invisible el tablero se revela al terminar
  const hidden = mode.invisible && !gameOver;

  // board
  if (!hidden) {
    for (let r = 0; r < ROWS; r++)
      for (let c = 0; c < COLS; c++)
        drawBlock(ctx, c, r, board[r][c], BLOCK);
  }

  // ghost (en Invisible delataría la altura de la pila)
  if (!mode.invisible) {
    const gy = ghostY();
    for (let r = 0; r < current.shape.length; r++)
      for (let c = 0; c < current.shape[r].length; c++)
        if (current.shape[r][c])
          drawBlock(ctx, current.x + c, gy + r, current.shape[r][c], BLOCK, skin.ghostAlpha ?? 0.2);
  }

  // current piece
  for (let r = 0; r < current.shape.length; r++)
    for (let c = 0; c < current.shape[r].length; c++)
      drawBlock(ctx, current.x + c, current.y + r, current.shape[r][c], BLOCK);

  drawEffects();
  drawPopup();
}

function drawPopup() {
  if (!popup) return;
  const progress = 1 - popup.left / POPUP_MS;
  ctx.globalAlpha = Math.min(1, (1 - progress) * 3);
  ctx.font = '800 24px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineWidth = 5;
  ctx.lineJoin = 'round';
  ctx.strokeStyle = '#0f0f17';
  ctx.fillStyle = '#ffd54f';
  popup.labels.forEach((label, i) => {
    const y = canvas.height / 3 + i * 30 - progress * 40;
    ctx.strokeText(label, canvas.width / 2, y);
    ctx.fillText(label, canvas.width / 2, y);
  });
  ctx.globalAlpha = 1;
}

function drawEffects() {
  for (const effect of effects) {
    ctx.globalAlpha = Math.max(0, effect.left / FLASH_MS) * 0.7;
    ctx.fillStyle = '#ffca28';
    for (const [x, y] of effect.cells) ctx.fillRect(x * BLOCK, y * BLOCK, BLOCK, BLOCK);
  }
  ctx.globalAlpha = 1;
  if (freezeLeft > 0) {
    ctx.fillStyle = 'rgba(41,182,246,0.12)';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
  }
}

function drawNext() {
  const NB = 30;
  nextCtx.clearRect(0, 0, nextCanvas.width, nextCanvas.height);
  const shape = next.shape;
  const offX = Math.floor((4 - shape[0].length) / 2);
  const offY = Math.floor((4 - shape.length) / 2);
  for (let r = 0; r < shape.length; r++)
    for (let c = 0; c < shape[r].length; c++)
      drawBlock(nextCtx, offX + c, offY + r, shape[r][c], NB);
  drawHold();
  drawQueue();
}

// Dibuja la pieza centrada en una franja horizontal del canvas
function drawMini(context, type, top, height, size) {
  const { shape } = pieceOfType(type);
  const cells = [];
  shape.forEach((row, r) => row.forEach((v, c) => { if (v) cells.push([c, r, v]); }));
  const xs = cells.map(cell => cell[0]), ys = cells.map(cell => cell[1]);
  const minX = Math.min(...xs), minY = Math.min(...ys);
  const offX = (context.canvas.width / size - (Math.max(...xs) - minX + 1)) / 2;
  const offY = top / size + (height / size - (Math.max(...ys) - minY + 1)) / 2;
  for (const [c, r, v] of cells) drawBlock(context, offX + c - minX, offY + r - minY, v, size);
}

function drawHold() {
  holdSection.classList.toggle('locked', holdUsed);
  holdCtx.clearRect(0, 0, holdCanvas.width, holdCanvas.height);
  if (held !== null) drawMini(holdCtx, held, 0, holdCanvas.height, 16);
}

function drawQueue() {
  queueSection.hidden = previewLeft === 0;
  queueCtx.clearRect(0, 0, queueCanvas.width, queueCanvas.height);
  if (!previewLeft) return;
  const slot = queueCanvas.height / PREVIEW_COUNT;
  [next.type, ...queue.slice(0, PREVIEW_COUNT - 1)]
    .forEach((type, i) => drawMini(queueCtx, type, i * slot, slot, 14));
}

// ---- Records ----

function emptyRecords() {
  return { top: [], bestCombo: 0, maxLines: 0, lastName: '' };
}

// Lo guardado puede faltar, estar corrupto o haberse editado a mano
function loadRecords() {
  const result = emptyRecords();
  try {
    const saved = JSON.parse(localStorage.getItem(RECORDS_KEY));
    if (Array.isArray(saved?.top)) {
      result.top = saved.top
        .filter(e => e && typeof e.name === 'string' && Number.isFinite(e.score))
        .sort((a, b) => b.score - a.score)
        .slice(0, TOP_SIZE);
    }
    if (Number.isFinite(saved?.bestCombo)) result.bestCombo = saved.bestCombo;
    if (Number.isFinite(saved?.maxLines)) result.maxLines = saved.maxLines;
    if (typeof saved?.lastName === 'string') result.lastName = saved.lastName;
  } catch (e) { /* sin almacenamiento o con datos ilegibles: se empieza de cero */ }
  return result;
}

function saveRecords() {
  try { localStorage.setItem(RECORDS_KEY, JSON.stringify(records)); } catch (e) { /* almacenamiento no disponible */ }
}

// Anota las marcas de la partida terminada y, si entra, su puesto en el top
function registerGame() {
  beaten = { combo: maxCombo > records.bestCombo, lines: lines > records.maxLines };
  records.bestCombo = Math.max(records.bestCombo, maxCombo);
  records.maxLines = Math.max(records.maxLines, lines);

  // A igualdad de puntos conserva el puesto quien llegó antes
  let rank = records.top.findIndex(entry => score > entry.score);
  if (rank === -1) rank = records.top.length;
  lastEntry = null;
  if (score > 0 && rank < TOP_SIZE) {
    // Se guarda ya, para no perderla si no se escribe el nombre
    lastEntry = { name: records.lastName || DEFAULT_NAME, score, mode: mode.name };
    records.top.splice(rank, 0, lastEntry);
    records.top.length = Math.min(records.top.length, TOP_SIZE);
  }
  saveRecords();
}

function renderRecords() {
  recordsList.replaceChildren(...records.top.map(entry => {
    const item = document.createElement('li');
    item.classList.toggle('current', entry === lastEntry);
    const name = document.createElement('span');
    name.className = 'record-player';
    name.textContent = entry.name;
    const detail = document.createElement('small');
    detail.textContent = entry.mode ?? '';
    name.append(detail);
    const points = document.createElement('strong');
    points.textContent = entry.score.toLocaleString();
    item.append(points, name); // el float va primero para quedar en la línea del nombre
    return item;
  }));
  recordsEmpty.hidden = records.top.length > 0;
  bestComboEl.textContent = records.bestCombo ? `x${records.bestCombo}` : '—';
  bestComboEl.classList.toggle('current', Boolean(beaten.combo));
  maxLinesEl.textContent = records.maxLines;
  maxLinesEl.classList.toggle('current', Boolean(beaten.lines));
}

function showRecordForm() {
  recordRank.textContent = `¡Entras en el top! Puesto ${records.top.indexOf(lastEntry) + 1}`;
  recordName.value = records.lastName;
  recordForm.hidden = false;
  recordName.focus();
  recordName.select();
}

function renameLastEntry() {
  if (!lastEntry) return;
  records.lastName = recordName.value.trim();
  lastEntry.name = records.lastName || DEFAULT_NAME;
  saveRecords();
  renderRecords();
}

function resetRecords() {
  if (!window.confirm('¿Borrar todos los records? No se puede deshacer.')) return;
  records = emptyRecords();
  lastEntry = null;
  beaten = {};
  recordForm.hidden = true;
  saveRecords();
  renderRecords();
}

function endGame(won = false, title = 'GAME OVER') {
  if (gameOver) return;
  gameOver = true;
  cancelAnimationFrame(animId);
  draw();
  updateHUD();
  showOverlay(won ? '¡COMPLETADO!' : title, `Puntuación: ${score.toLocaleString()}`);
  overlayTitle.classList.toggle('won', won);
  registerGame();
  renderRecords();
  recordsEl.hidden = false;
  if (lastEntry) showRecordForm();
}

function showOverlay(title, detail) {
  menuOpen = false;
  abilityMenuOpen = false;
  abilityMenuEl.hidden = true;
  pauseMenuEl.hidden = true;
  overlay.classList.remove('abilities');
  overlayTitle.textContent = title;
  overlayTitle.classList.remove('won');
  overlayScore.textContent = detail;
  modeMenu.hidden = true;
  recordsEl.hidden = true;
  recordForm.hidden = true;
  restartBtn.hidden = false;
  menuBtn.hidden = false;
  overlay.classList.remove('hidden');
}

function openMenu() {
  cancelAnimationFrame(animId);
  showOverlay('MODO', '');
  menuOpen = true;
  modeMenu.hidden = false;
  lastEntry = null;
  beaten = {};
  renderRecords();
  recordsEl.hidden = false;
  restartBtn.hidden = true;
  menuBtn.hidden = true;
}

function buildMenu() {
  for (const option of Object.values(MODES)) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'mode-btn';
    const name = document.createElement('strong');
    name.textContent = option.name;
    const description = document.createElement('span');
    description.textContent = option.description;
    button.append(name, description);
    button.addEventListener('click', () => {
      ensureAudio();
      button.blur(); // evita que Space repita el clic
      mode = option;
      init();
    });
    modeMenu.append(button);
  }
}

function togglePause() {
  if (gameOver || menuOpen || abilityMenuOpen) return;
  paused = !paused;
  if (!paused) {
    document.activeElement?.blur(); // las teclas vuelven a ser del juego
    overlay.classList.add('hidden');
    lastTime = performance.now();
    loop(lastTime);
  } else {
    cancelAnimationFrame(animId);
    playKeys.clear();
    openPauseMenu();
  }
}

function openPauseMenu() {
  showOverlay('PAUSA', '');
  restartBtn.hidden = true; // el menú de pausa trae el suyo
  pauseMenuEl.hidden = false;
  startLevelSelect.value = String(nextStartLevel);
  startLevelNote.textContent = mode.startLevel
    ? `${mode.name} empieza siempre en el nivel ${mode.startLevel}`
    : 'Se aplica a la próxima partida';
  showControls(false);
}

// Alterna entre las opciones de pausa y la lista de teclas
function showControls(show) {
  pauseMainEl.hidden = show;
  pauseControlsEl.hidden = !show;
  menuBtn.hidden = show;
}

function buildStartLevelSelect() {
  for (let n = 1; n <= MAX_START_LEVEL; n++) startLevelSelect.add(new Option(String(n), String(n)));
}

function loop(ts) {
  const dt = ts - lastTime;
  lastTime = ts;
  for (const effect of effects) effect.left -= dt;
  effects = effects.filter(effect => effect.left > 0);
  if (popup && (popup.left -= dt) <= 0) popup = null;
  if (freezeLeft > 0) {
    freezeLeft = Math.max(0, freezeLeft - dt);
    dropAccum = 0;
    updatePowerupHUD();
  } else if (slowLeft > 0) {
    // Congelar detiene también este contador
    slowLeft = Math.max(0, slowLeft - dt);
    dropAccum += dt / SLOW_FACTOR;
    updateAbilityHUD();
  } else {
    dropAccum += dt;
  }
  updateChallenge(dt);
  if (!gameOver && dropAccum >= dropInterval) {
    dropAccum = 0;
    if (!collide(current.shape, current.x, current.y + 1)) {
      current.y++;
      lastRotated = false;
    } else {
      lockPiece();
    }
  }
  // endGame() no puede cancelar el frame en curso: hay que salir sin pedir otro
  if (gameOver) return;
  draw();
  animId = requestAnimationFrame(loop);
}

function applyTheme(theme) {
  document.documentElement.dataset.theme = theme;
  try { localStorage.setItem('theme', theme); } catch (e) { /* almacenamiento no disponible */ }
  const light = theme === 'light';
  themeToggle.textContent = light ? 'Modo oscuro' : 'Modo claro';
  themeToggle.setAttribute('aria-pressed', String(light));
  repaint();
}

// Tras cambiar de tema o de skin: relee el color de la rejilla y redibuja
function repaint() {
  gridColor = getComputedStyle(document.documentElement).getPropertyValue('--grid').trim() || gridColor;
  // Con el juego en pausa o terminado el bucle no repinta
  if (current && next) { draw(); drawNext(); }
}

function applySkin(id) {
  skin = SKINS[id];
  document.documentElement.dataset.skin = id;
  try { localStorage.setItem('skin', id); } catch (e) { /* almacenamiento no disponible */ }
  for (const button of skinMenu.children) {
    button.setAttribute('aria-pressed', String(button.dataset.option === id));
  }
  // Neon impone fondo negro: el modo claro/oscuro no tiene efecto
  themeToggle.disabled = id === 'neon';
  themeToggle.title = themeToggle.disabled ? 'Neon usa siempre fondo negro' : '';
  repaint();
}

function loadSkin() {
  let saved = null;
  try { saved = localStorage.getItem('skin'); } catch (e) { /* ignorar */ }
  applySkin(Object.hasOwn(SKINS, saved) ? saved : 'retro');
}

function buildSkinMenu() {
  for (const [id, option] of Object.entries(SKINS)) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'toggle';
    button.dataset.option = id;
    button.textContent = option.name;
    button.addEventListener('click', () => {
      button.blur(); // evita que Space repita el clic
      applySkin(id);
    });
    skinMenu.append(button);
  }
}

function loadTheme() {
  let saved = null;
  try { saved = localStorage.getItem('theme'); } catch (e) { /* ignorar */ }
  applyTheme(saved === 'light' ? 'light' : 'dark');
}

function init() {
  playKeys.clear();
  board = createBoard();
  score = 0;
  lines = 0;
  baseLevel = mode.startLevel ?? nextStartLevel;
  level = levelFor(0);
  elapsed = 0;
  garbageLeft = mode.garbageEvery ?? 0;
  menuOpen = false;
  if (mode.layout) applyLayout(mode.layout);
  paused = false;
  gameOver = false;
  dropInterval = speedFor(level);
  dropAccum = 0;
  powerupPending = false;
  singlePending = false;
  freezeLeft = 0;
  effects = [];
  combo = 0;
  maxCombo = 0;
  backToBack = false;
  popup = null;
  energy = 0;
  abilityMenuOpen = false;
  previewLeft = 0;
  slowLeft = 0;
  held = null;
  holdUsed = false;
  lastMove = null;
  current = null;
  lastTime = performance.now();
  queue = Array.from({ length: PREVIEW_COUNT - 1 }, randomType);
  next = pieceOfType(randomType());
  spawn();
  updateHUD();
  overlay.classList.add('hidden');
  cancelAnimationFrame(animId);
  animId = requestAnimationFrame(loop);
}

document.addEventListener('keydown', e => {
  ensureAudio();
  // Al escribir el nombre, M, P o Espacio son texto y no atajos
  if (e.target === recordName) {
    // La tecla que se mantenía pulsada al perder no debe borrar el nombre
    if (e.repeat && e.code === 'Space') e.preventDefault();
    return;
  }
  if (e.code === 'KeyM') { setMuted(!muted); return; }
  // Con el menú de habilidades abierto, Esc solo lo cierra
  if (e.code === 'KeyP' || (e.code === 'Escape' && !abilityMenuOpen)) {
    e.preventDefault();
    if (e.repeat) return;
    const inControls = paused && !menuOpen && !pauseControlsEl.hidden;
    if (e.code === 'Escape' && inControls) showControls(false);
    else togglePause();
    return;
  }
  if (abilityMenuOpen) {
    const digit = /^(?:Digit|Numpad)([1-9])$/.exec(e.code);
    if (digit) chooseAbility(Number(digit[1]) - 1);
    else if (e.code === 'Escape' || e.code === 'KeyE') closeAbilities();
    return;
  }
  if (paused || gameOver || menuOpen) return;
  // Una tecla mantenida desde un menú no actúa hasta volver a pulsarla
  if (!e.repeat) playKeys.add(e.code);
  else if (!playKeys.has(e.code)) { e.preventDefault(); return; }
  if (e.code === 'KeyE') { openAbilities(); return; }
  switch (e.code) {
    case 'KeyC':
    case 'ShiftLeft':
    case 'ShiftRight':
      holdPiece();
      break;
    case 'ArrowLeft':
      if (!collide(current.shape, current.x - 1, current.y)) { current.x--; lastRotated = false; }
      break;
    case 'ArrowRight':
      if (!collide(current.shape, current.x + 1, current.y)) { current.x++; lastRotated = false; }
      break;
    case 'ArrowDown':
      softDrop();
      break;
    case 'ArrowUp':
    case 'KeyX':
      tryRotate();
      break;
    case 'Space':
      e.preventDefault();
      hardDrop();
      break;
  }
  updateHUD();
});

recordName.addEventListener('input', renameLastEntry);
recordForm.addEventListener('submit', e => {
  e.preventDefault();
  renameLastEntry();
  recordName.blur();
  recordForm.hidden = true;
});
resetRecordsBtn.addEventListener('click', () => {
  resetRecordsBtn.blur();
  resetRecords();
});
abilityBtn.addEventListener('click', () => {
  ensureAudio();
  abilityBtn.blur();
  openAbilities();
});
restartBtn.addEventListener('click', () => {
  restartBtn.blur();
  init();
});
resumeBtn.addEventListener('click', () => {
  ensureAudio();
  togglePause();
});
pauseRestartBtn.addEventListener('click', () => {
  ensureAudio();
  pauseRestartBtn.blur();
  init();
});
controlsBtn.addEventListener('click', () => {
  controlsBtn.blur();
  showControls(true);
});
backBtn.addEventListener('click', () => {
  backBtn.blur();
  showControls(false);
});
startLevelSelect.addEventListener('change', () => {
  nextStartLevel = Number(startLevelSelect.value);
  startLevelSelect.blur();
});
menuBtn.addEventListener('click', () => {
  menuBtn.blur();
  openMenu();
});
soundToggle.addEventListener('click', () => {
  ensureAudio();
  setMuted(!muted);
  soundToggle.blur();
});
themeToggle.addEventListener('click', () => {
  applyTheme(document.documentElement.dataset.theme === 'light' ? 'dark' : 'light');
  themeToggle.blur(); // evita que Space/P actúen sobre el botón enfocado
});

buildSkinMenu();
loadSkin();
loadTheme();
loadSound();
records = loadRecords();
buildMenu();
buildAbilityMenu();
buildStartLevelSelect();

init();
openMenu();
