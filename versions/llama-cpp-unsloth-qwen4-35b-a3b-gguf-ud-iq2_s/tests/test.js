'use strict';

const { MAZE, newGame, tick, TILE, COLS, ROWS } = require('../public/game.js');

let fail = 0;
function check(name, cond) {
  console.log((cond ? 'ok   ' : 'FAIL ') + name);
  if (!cond) fail++;
}

function charAt(grid, x, y) {
  const wx = ((x % COLS) + COLS) % COLS;
  return grid[y][wx];
}

function isWall(grid, x, y) {
  if (y < 0 || y >= ROWS) return true;
  return charAt(grid, x, y) === '#';
}

// --- 1. Maze shape ---------------------------------------------------------
{
  const equal = MAZE.every((r) => r.length === MAZE[0].length);
  check('all MAZE rows equal length', equal && MAZE[0].length === 19);
  let pCount = 0;
  let eqCount = 0;
  for (const row of MAZE) {
    for (const c of row) {
      if (c === 'P') pCount++;
      if (c === '=') eqCount++;
    }
  }
  check('exactly one P spawn', pCount === 1);
  check('at least one ghost house', eqCount >= 1);
}

// --- 2. All dots reachable from spawn (BFS with explicit queue, tunnel wrap) --
{
  const state = newGame();
  const grid = state.grid;
  let spawn = null;
  for (let y = 0; y < ROWS; y++) {
    for (let x = 0; x < COLS; x++) {
      if (MAZE[y][x] === 'P') spawn = { x, y };
    }
  }
  const seen = new Set();
  const queue = [spawn];
  seen.add(spawn.y * COLS + spawn.x);
  let head = 0;
  let reached = 0;
  while (head < queue.length) {
    const t = queue[head++];
    const c = charAt(grid, t.x, t.y);
    if (c === '.' || c === 'O') reached++;
    const neighbors = [
      { x: t.x + 1, y: t.y },
      { x: t.x - 1, y: t.y },
      { x: t.x, y: t.y + 1 },
      { x: t.x, y: t.y - 1 },
    ];
    for (const n of neighbors) {
      if (isWall(grid, n.x, n.y)) continue;
      const key = (((n.y % ROWS) + ROWS) % ROWS) * COLS + (((n.x % COLS) + COLS) % COLS);
      if (seen.has(key)) continue;
      seen.add(key);
      queue.push(n);
    }
  }
  check('every dot/pill reachable from spawn', reached === state.dots);
}

// --- 3. Wall blocks Pac-Man -------------------------------------------------
{
  const state = newGame();
  // Spawn is P at row 15; tile below it (row 14) is a wall.
  const pac = state.pac;
  pac.wanted = { dx: 0, dy: 1 };
  pac.dx = 0;
  pac.dy = 1;
  const before = { x: pac.x, y: pac.y };
  tick(state, 16);
  check('wall stops Pac-Man', pac.x === before.x && pac.y === before.y);
}

// --- 4. Eating a dot ----------------------------------------------------------
{
  const state = newGame();
  const pac = state.pac;
  const scoreBefore = state.score;
  const dotsBefore = state.dots;
  pac.wanted = { dx: -1, dy: 0 }; // dot is directly left of spawn
  pac.dx = -1;
  pac.dy = 0;
  tick(state, 16);
  check('dot eaten: score +10', state.score === scoreBefore + 10);
  check('dot eaten: dots decrement', state.dots === dotsBefore - 1);
}

// --- 5. Power pill frightens; frightened ghost collision kills it -------------
{
  const state = newGame();
  const pac = state.pac;
  // Find a pill and stand on it, moving toward an open neighbor.
  let pill = null;
  let open = null;
  for (let y = 0; y < ROWS && !pill; y++) {
    for (let x = 0; x < COLS; x++) {
      if (MAZE[y][x] !== 'O') continue;
      const dirs = [
        { dx: 1, dy: 0 },
        { dx: -1, dy: 0 },
        { dx: 0, dy: 1 },
        { dx: 0, dy: -1 },
      ];
      for (const d of dirs) {
        const nx = x + d.dx;
        const ny = y + d.dy;
        if (ny >= 0 && ny < ROWS && MAZE[ny][((nx % COLS) + COLS) % COLS] !== '#') {
          pill = { x, y };
          open = d;
          break;
        }
      }
      if (pill) break;
    }
  }
  pac.x = pill.x * TILE;
  pac.y = pill.y * TILE;
  pac.wanted = open;
  pac.dx = open.dx;
  pac.dy = open.dy;
  const livesBefore = state.lives;
  tick(state, 16); // eat the pill
  check('pill sets frightened mode', state.frightenedMs > 0);
  check('pill frightens all ghosts', state.ghosts.every((g) => g.frightened));

  // Put a released ghost on Pac-Man's tile and tick.
  const g = state.ghosts[0];
  g.released = true;
  g.x = pac.x;
  g.y = pac.y;
  const scoreBefore = state.score;
  tick(state, 16);
  check('frightened ghost eaten: score +200', state.score === scoreBefore + 200);
  check('frightened ghost eaten: no life lost', state.lives === livesBefore);
  check('frightened ghost eaten: ghost dead', g.dead === true);

  // --- 8. Dead ghost respawns at house, normal, after 5s ----------------------
  tick(state, 5000);
  check('ghost respawns at house', g.x === state.house.x && g.y === state.house.y);
  check('ghost not frightened after respawn', g.frightened === false && g.dead === false);
}

// --- 6. Normal ghost collision: lose a life, reset ----------------------------
{
  const state = newGame();
  const g = state.ghosts[0];
  g.released = true;
  g.x = state.pac.x;
  g.y = state.pac.y;
  const livesBefore = state.lives;
  tick(state, 16);
  check('normal ghost: life lost', state.lives === livesBefore - 1);
  check('normal ghost: Pac-Man reset to spawn', state.pac.x === state.pacSpawn.x && state.pac.y === state.pacSpawn.y);
  check('normal ghost: ghosts back at house', state.ghosts.every((h) => h.x === state.house.x && h.y === state.house.y));
}

// --- 7. Lives at 0: game over, no further movement -----------------------------
{
  const state = newGame();
  state.lives = 1;
  const g = state.ghosts[0];
  g.released = true;
  g.x = state.pac.x;
  g.y = state.pac.y;
  tick(state, 16);
  check('lives 0 sets gameover', state.mode === 'gameover');
  const before = { x: state.pac.x, y: state.pac.y };
  tick(state, 16);
  tick(state, 16);
  check('gameover freezes Pac-Man', state.pac.x === before.x && state.pac.y === before.y);
}

process.exit(fail ? 1 : 0);
