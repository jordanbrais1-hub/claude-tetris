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

let gridColor = '#22222e';

let board, current, next, score, lines, level, paused, gameOver, lastTime, dropAccum, dropInterval, animId;
let powerupPending, singlePending, freezeLeft, effects;
let combo, backToBack, lastRotated, popup;
let audioCtx = null, muted = false;
let mode = MODES.classic;  // sobrevive a init(): reiniciar repite el mismo modo
let elapsed, garbageLeft, menuOpen;
let energy, abilityMenuOpen, previewLeft, slowLeft;
let queue;     // tipos de las piezas que siguen a next
let held;      // tipo de la pieza reservada, o null
let holdUsed;  // true tras reservar/intercambiar hasta que la pieza se asiente
let lastMove;  // estado previo a la última colocación, o null
let maxCombo;  // combo más largo de la partida
let records = emptyRecords(); // copia en memoria de lo guardado
let recordEntry = null;       // entrada de la partida recién acabada, si entró en el top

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
  return (mode.startLevel ?? 1) + Math.floor(totalLines / 10);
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
    score, lines, level, dropInterval, combo, backToBack,
    powerupPending, singlePending, freezeLeft, previewLeft,
    held, holdUsed, maxCombo,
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
  ({ board, queue, score, lines, level, dropInterval, combo, backToBack,
    powerupPending, singlePending, freezeLeft, previewLeft, held, holdUsed, maxCombo } = lastMove);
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

function drawBlock(context, x, y, colorIndex, size, alpha) {
  if (!colorIndex) return;
  const color = COLORS[colorIndex];
  context.globalAlpha = alpha ?? 1;
  context.fillStyle = color;
  context.fillRect(x * size + 1, y * size + 1, size - 2, size - 2);
  // highlight
  context.fillStyle = 'rgba(255,255,255,0.12)';
  context.fillRect(x * size + 1, y * size + 1, size - 2, 4);
  const icon = colorIndex === WILD ? '★' : colorIndex === STONE ? '▣' : POWERUPS[colorIndex]?.icon;
  if (icon) {
    context.font = `${Math.floor(size * 0.6)}px system-ui, sans-serif`;
    context.textAlign = 'center';
    context.textBaseline = 'middle';
    context.fillStyle = '#37474f';
    context.fillText(icon, x * size + size / 2, y * size + size / 2 + 1);
  }
  context.globalAlpha = 1;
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
          drawBlock(ctx, current.x + c, gy + r, current.shape[r][c], BLOCK, 0.2);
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

const RECORDS_KEY = 'records';
const PLAYER_NAME_KEY = 'playerName';
const TOP_SIZE = 5;
const NAME_MAX = 12;
const DEFAULT_NAME = 'Jugador';
const RESET_LABEL = 'Resetear records';

const recordsEl = document.getElementById('records');
const recordsNotice = document.getElementById('records-notice');
const recordsForm = document.getElementById('records-form');
const recordsName = document.getElementById('records-name');
const recordsList = document.getElementById('records-list');
const recordsEmpty = document.getElementById('records-empty');
const bestComboEl = document.getElementById('best-combo');
const maxLinesEl = document.getElementById('max-lines');
const recordsReset = document.getElementById('records-reset');

let recordsUnsaved = false; // true si falló la última escritura

// Función y no constante: el estado inicial la llama antes de llegar aquí
function emptyRecords() {
  return { top: [], bestCombo: 0, maxLines: 0 };
}

function isCount(value) {
  return Number.isSafeInteger(value) && value >= 0;
}

function isRecordEntry(entry) {
  return Boolean(entry) && typeof entry.name === 'string' && typeof entry.mode === 'string'
    && [entry.score, entry.lines, entry.combo].every(isCount);
}

// Cualquier dato con forma inesperada equivale a una tabla vacía
function parseRecords(text) {
  try {
    const data = JSON.parse(text);
    if (!data || !Array.isArray(data.top) || !data.top.every(isRecordEntry)
      || !isCount(data.bestCombo) || !isCount(data.maxLines)) return emptyRecords();
    const top = [...data.top].sort((a, b) => b.score - a.score).slice(0, TOP_SIZE);
    return { top, bestCombo: data.bestCombo, maxLines: data.maxLines };
  } catch (e) {
    return emptyRecords();
  }
}

function loadRecords() {
  // Si no se pudo escribir, lo guardado está atrasado respecto a la memoria
  if (recordsUnsaved) return records;
  try {
    return parseRecords(localStorage.getItem(RECORDS_KEY));
  } catch (e) {
    return records; // sin almacenamiento, los records duran lo que la página
  }
}

function saveRecords() {
  try {
    localStorage.setItem(RECORDS_KEY, JSON.stringify(records));
    recordsUnsaved = false;
  } catch (e) {
    recordsUnsaved = true;
  }
}

function lastPlayerName() {
  let saved = null;
  try { saved = localStorage.getItem(PLAYER_NAME_KEY); } catch (e) { /* ignorar */ }
  return saved?.trim().slice(0, NAME_MAX) || DEFAULT_NAME;
}

// Guarda la partida acabada y devuelve su entrada si entra en el top
function recordGame() {
  records = loadRecords();
  records.bestCombo = Math.max(records.bestCombo, maxCombo);
  records.maxLines = Math.max(records.maxLines, lines);
  // En empate la entrada antigua queda delante
  let index = records.top.findIndex(other => other.score < score);
  if (index < 0) index = records.top.length;
  let entry = null;
  if (score > 0 && index < TOP_SIZE) {
    entry = { name: lastPlayerName(), score, lines, combo: maxCombo, mode: mode.name };
    records.top.splice(index, 0, entry);
    records.top.splice(TOP_SIZE);
  }
  saveRecords();
  return entry;
}

function formatCombo(value) {
  return value > 1 ? `x${value}` : '—'; // como en el panel COMBO
}

function renderRecords() {
  recordsList.replaceChildren(...records.top.map(entry => {
    const item = document.createElement('li');
    item.classList.toggle('current', entry === recordEntry);
    const [name, points, detail] = ['record-name', 'record-score', 'record-detail'].map(className => {
      const span = document.createElement('span');
      span.className = className;
      return span;
    });
    name.textContent = entry.name;
    points.textContent = entry.score.toLocaleString();
    detail.textContent = `${entry.mode} · ${entry.lines} líneas · combo ${formatCombo(entry.combo)}`;
    item.append(name, points, detail);
    return item;
  }));
  recordsEmpty.hidden = records.top.length > 0;
  bestComboEl.textContent = formatCombo(records.bestCombo);
  maxLinesEl.textContent = records.maxLines;
}

function showRecords(entry = null) {
  recordEntry = entry;
  recordsNotice.hidden = !entry;
  recordsForm.hidden = !entry;
  recordsName.value = '';
  if (entry) recordsName.placeholder = entry.name;
  recordsReset.textContent = RESET_LABEL;
  renderRecords();
  recordsEl.hidden = false;
}

function hideRecords() {
  recordsName.blur(); // un campo oculto no debe seguir tragándose las teclas
  recordsEl.hidden = true;
}

function renameRecord() {
  const name = recordsName.value.trim().slice(0, NAME_MAX);
  // Se relee por si otra pestaña cambió la tabla mientras se escribía
  records = loadRecords();
  const key = JSON.stringify(recordEntry);
  recordEntry = records.top.find(entry => JSON.stringify(entry) === key) ?? null;
  if (name && recordEntry) {
    recordEntry.name = name;
    try { localStorage.setItem(PLAYER_NAME_KEY, name); } catch (e) { /* almacenamiento no disponible */ }
    saveRecords();
  }
  renderRecords();
  recordsName.blur();
  recordsForm.hidden = true;
}

// El primer clic pide confirmación en el propio botón; el segundo borra
function resetRecords() {
  if (recordsReset.textContent === RESET_LABEL) {
    recordsReset.textContent = '¿Seguro? Borrar todo';
    return;
  }
  records = emptyRecords();
  try {
    localStorage.removeItem(RECORDS_KEY);
    localStorage.removeItem(PLAYER_NAME_KEY);
  } catch (e) { /* almacenamiento no disponible */ }
  showRecords();
}

function initRecords() {
  records = loadRecords();
  recordsName.maxLength = NAME_MAX;
  recordsForm.addEventListener('submit', e => {
    e.preventDefault();
    renameRecord();
  });
  recordsReset.addEventListener('click', e => {
    recordsReset.blur();
    // Un doble clic no vale como confirmación
    if (e.detail > 1) return;
    resetRecords();
  });
}

function endGame(won = false, title = 'GAME OVER') {
  gameOver = true;
  cancelAnimationFrame(animId);
  draw();
  updateHUD();
  showOverlay(won ? '¡COMPLETADO!' : title, `Puntuación: ${score.toLocaleString()}`);
  overlayTitle.classList.toggle('won', won);
  showRecords(recordGame());
}

function showOverlay(title, detail) {
  menuOpen = false;
  abilityMenuOpen = false;
  abilityMenuEl.hidden = true;
  overlay.classList.remove('abilities');
  overlayTitle.textContent = title;
  overlayTitle.classList.remove('won');
  overlayScore.textContent = detail;
  modeMenu.hidden = true;
  restartBtn.hidden = false;
  menuBtn.hidden = false;
  hideRecords();
  overlay.classList.remove('hidden');
}

function openMenu() {
  cancelAnimationFrame(animId);
  showOverlay('MODO', '');
  menuOpen = true;
  modeMenu.hidden = false;
  restartBtn.hidden = true;
  menuBtn.hidden = true;
  showRecords();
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
    overlay.classList.add('hidden');
    lastTime = performance.now();
    loop(lastTime);
  } else {
    cancelAnimationFrame(animId);
    showOverlay('PAUSA', '');
  }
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
  gridColor = getComputedStyle(document.documentElement).getPropertyValue('--grid').trim() || gridColor;
  const light = theme === 'light';
  themeToggle.textContent = light ? 'Modo oscuro' : 'Modo claro';
  themeToggle.setAttribute('aria-pressed', String(light));
  // Con el juego en pausa o terminado el bucle no repinta
  if (current && next) { draw(); drawNext(); }
}

function loadTheme() {
  let saved = null;
  try { saved = localStorage.getItem('theme'); } catch (e) { /* ignorar */ }
  applyTheme(saved === 'light' ? 'light' : 'dark');
}

function init() {
  board = createBoard();
  score = 0;
  lines = 0;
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
  backToBack = false;
  popup = null;
  energy = 0;
  abilityMenuOpen = false;
  previewLeft = 0;
  slowLeft = 0;
  held = null;
  holdUsed = false;
  lastMove = null;
  maxCombo = 0;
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
  // Al escribir en un campo de texto las teclas no son del juego
  if (e.target.matches?.('input:not([type]), input[type="text"], textarea')) return;
  ensureAudio();
  if (e.code === 'KeyM') { setMuted(!muted); return; }
  if (e.code === 'KeyP') { togglePause(); return; }
  if (abilityMenuOpen) {
    const digit = /^(?:Digit|Numpad)([1-9])$/.exec(e.code);
    if (digit) chooseAbility(Number(digit[1]) - 1);
    else if (e.code === 'Escape' || e.code === 'KeyE') closeAbilities();
    return;
  }
  if (paused || gameOver || menuOpen) return;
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

abilityBtn.addEventListener('click', () => {
  ensureAudio();
  abilityBtn.blur();
  openAbilities();
});
restartBtn.addEventListener('click', () => {
  restartBtn.blur();
  init();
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

loadTheme();
loadSound();
buildMenu();
buildAbilityMenu();
initRecords();

init();
openMenu();
