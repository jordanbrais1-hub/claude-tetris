# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Commands

Vanilla JS Tetris on HTML5 Canvas, with no dependencies, `package.json` or build step. Keep it that way unless asked otherwise.

```bash
python3 -m http.server 8000   # then open http://localhost:8000
xdg-open index.html           # or open the file directly
```

There is no test suite or linter. Verify changes by playing the game in a browser. `node --check game.js` catches syntax errors.

## Architecture

All logic is in `game.js`, a classic (non-module) script loaded at the end of `<body>`. It grabs DOM elements by id from `index.html` at load time and calls `init()` immediately. State lives in top-level `let` variables that `init()` resets, so new per-game state must be reset there too (it is also the restart handler).

- **Color index is the piece identity.** `COLORS` and `PIECES` are parallel arrays (index 0 is `null`), and the non-zero values inside each shape matrix and `board` cell are that same index. Adding a piece means updating both arrays; `randomType()` picks from `STANDARD_TYPES` or, with `PENTOMINO_CHANCE`, `PENTOMINO_TYPES`, so a new piece must be added to one of them. `SINGLE` (12) is in neither: `scoreTurn()` sets `singlePending` after a Tetris. Indices past `PIECES` are in `COLORS` only: `WILD` (13) and the `POWERUPS` table (14–18).
- **Skins are entries in `SKINS`** (`colors` palette + `paint` function, optional `iconColor`/`ghostAlpha`), styled by `[data-skin]` blocks in `style.css`. `NEON_COLORS` and `PASTEL_COLORS` share `COLORS`' indices, so a new color goes in all three. `skin` survives `init()`.
- **Challenges are entries in `MODES`.** A mode with `goal()` is a challenge; `goal`/`status` plus the optional flags (`timeLimit`, `garbageEvery`, `layout`, `invisible`, `startLevel`, `reverseFrom`) define it, and `buildMenu()` lists it automatically. `mode` survives `init()`. `STONE` (19) and `GARBAGE` (20) are board-only color indices.
- **Power-ups are 1×1 pieces** that `lockPiece()` routes to `applyPowerup()` instead of `merge()`. `scoreTurn()` sets `powerupPending`, which `spawn()` consumes when picking `next`.
- **Abilities are entries in `ABILITIES`** (`available`/`use`), spent from the `energy` bar. Upcoming pieces are `next` plus `queue` (type numbers). Undo restores the `saveMove()` snapshot, so new per-game state that a placement changes belongs there too.
- **Two paths move the piece down:** the `requestAnimationFrame` `loop` (gravity) and the `keydown` handler (soft/hard drop). Both end in `lockPiece()` → `merge()` → `clearLines()` → `scoreTurn()` → `spawn()`, and `spawn()` triggers `endGame()` on collision.
- **T-spin detection depends on `lastRotated`.** Any new code that moves the active piece must reset it.
- **Rendering and HUD are separate.** `draw()` repaints the board canvas every frame, `drawNext()` runs only on spawn, and score/lines/level reach the DOM only through `updateHUD()`.
- **One overlay serves the mode menu, pause and game over**, filled by `showOverlay()` and toggled with the `hidden` class.

## Conventions

- User-facing text and `README.md` are in Spanish (HUD labels such as SCORE/LINES/NEXT are in English); code identifiers are in English.
- The board canvas size is hard-coded in `index.html`: if `COLS`, `ROWS` or `BLOCK` change, set `width`/`height` to `COLS × BLOCK` and `ROWS × BLOCK`. `drawNext()` separately assumes a 4×4 preview of 30px cells on the 120×120 `#next-canvas`.
- `README.md` documents controls, scoring, speed formula and tunable constants; update it when changing any of these.
