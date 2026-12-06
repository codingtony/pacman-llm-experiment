'use strict';

// ---------------------------------------------------------------------------
// Constants
// ---------------------------------------------------------------------------
const TILE = 24;
const COLS = 19;
const ROWS = 21;
const WIDTH = COLS * TILE; // 456
const HEIGHT = ROWS * TILE; // 504

const DIRS = [
  { dx: 1, dy: 0 },
  { dx: -1, dy: 0 },
  { dx: 0, dy: 1 },
  { dx: 0, dy: -1 },
];

// Hardcoded maze. '#' wall, '.' dot, 'O' power pill, 'P' Pac-Man spawn,
// '=' ghost house / ghost spawn, ' ' empty. Row 9 is the tunnel row.
const MAZE = [
  '###################',
  '#........#........#',
  '#O##.###.#.###.##O#',
  '#.................#',
  '#.##.#.#####.#.##.#',
  '#....#...#...#....#',
  '####.###.#.###.####',
  '####.#.......#.####',
  '####.#.##=##.#.####',
  '........#...#......',
  '####.#.#####.#.####',
  '####.#.......#.####',
  '####.#.#####.#.####',
  '#........#........#',
  '#.##.###.#.###.##.#',
  '#O.#.....P.....#.O#',
  '##.#.#.#####.#.#.##',
  '#....#...#...#....#',
  '#.######.#.######.#',
  '#.................#',
  '###################',
];

// Speeds are px per tick; integer divisors of TILE so tile-centering is exact.
const PAC_SPEED = 2;
const GHOST_SPEED = 2;
const GHOST_FRIGHT_SPEED = 1;
const FRIGHT_MS = 6000;
const RESPAWN_MS = 5000;
const RELEASE_MS = 1000; // one ghost released per second

// ---------------------------------------------------------------------------
// Helpers (pure, no DOM)
// ---------------------------------------------------------------------------
function wrapX(x) {
  return ((x % WIDTH) + WIDTH) % WIDTH;
}

function tileX(x) {
  return Math.floor(wrapX(x) / TILE);
}

function tileY(y) {
  return Math.floor(y / TILE);
}

function canMove(grid, tx, ty) {
  if (ty < 0 || ty >= ROWS) return false;
  const wx = ((tx % COLS) + COLS) % COLS;
  return grid[ty][wx] !== '#';
}

function dist2(ax, ay, bx, by) {
  const dx = ax - bx;
  const dy = ay - by;
  return dx * dx + dy * dy;
}

// Move an entity `speed` px along its direction, wrapping the tunnel row.
function advance(ent, speed) {
  ent.x += ent.dx * speed;
  ent.y += ent.dy * speed;
  if (ent.x < 0) ent.x += WIDTH;
  else if (ent.x >= WIDTH) ent.x -= WIDTH;
}

// Eat the dot/pill under an entity's current tile, if any.
function eatAt(state, ent) {
  const tx = tileX(ent.x);
  const ty = tileY(ent.y);
  const c = state.grid[ty][tx];
  if (c === '.') {
    state.grid[ty][tx] = ' ';
    state.dots--;
    state.score += 10;
    state.events.push({ type: 'dot' });
  } else if (c === 'O') {
    state.grid[ty][tx] = ' ';
    state.dots--;
    state.score += 50;
    state.frightenedMs = FRIGHT_MS;
    for (const g of state.ghosts) {
      if (!g.dead) g.frightened = true;
    }
    state.events.push({ type: 'pill' });
  }
}

// ---------------------------------------------------------------------------
// State
// ---------------------------------------------------------------------------
function newGame() {
  const grid = MAZE.map((row) => row.split(''));
  let dots = 0;
  let pacSpawn = { x: 0, y: 0 };
  let house = { x: 0, y: 0 };
  for (let y = 0; y < ROWS; y++) {
    for (let x = 0; x < COLS; x++) {
      const c = grid[y][x];
      if (c === '.' || c === 'O') dots++;
      else if (c === 'P') pacSpawn = { x: x * TILE, y: y * TILE };
      else if (c === '=') house = { x: x * TILE, y: y * TILE };
    }
  }
  const colors = ['#ff0000', '#ffb8ff', '#00ffff', '#ffb851'];
  const ghosts = [];
  for (let i = 0; i < 4; i++) {
    ghosts.push({
      x: house.x,
      y: house.y,
      dx: 0,
      dy: -1,
      released: false,
      releaseAt: (i + 1) * RELEASE_MS,
      frightened: false,
      dead: false,
      respawnMs: 0,
      color: colors[i],
    });
  }
  return {
    grid,
    dots,
    score: 0,
    lives: 3,
    mode: 'play', // 'play' | 'gameover' | 'win'
    timeMs: 0,
    frightenedMs: 0,
    pac: { x: pacSpawn.x, y: pacSpawn.y, dx: -1, dy: 0, wanted: { dx: -1, dy: 0 } },
    ghosts,
    pacSpawn,
    house,
    events: [], // consumed by the browser for sound; plain data only
  };
}

function resetPositions(state) {
  const pac = state.pac;
  pac.x = state.pacSpawn.x;
  pac.y = state.pacSpawn.y;
  pac.dx = -1;
  pac.dy = 0;
  pac.wanted = { dx: -1, dy: 0 };
  state.frightenedMs = 0;
  state.timeMs = 0; // restart the ghost release schedule
  for (const g of state.ghosts) {
    g.x = state.house.x;
    g.y = state.house.y;
    g.dx = 0;
    g.dy = -1;
    g.released = false;
    g.frightened = false;
    g.dead = false;
    g.respawnMs = 0;
  }
}

// ---------------------------------------------------------------------------
// Decisions at tile centers
// ---------------------------------------------------------------------------
function pacDecide(state) {
  const pac = state.pac;
  const tx = tileX(pac.x);
  const ty = tileY(pac.y);
  const w = pac.wanted;
  if (canMove(state.grid, tx + w.dx, ty + w.dy)) {
    pac.dx = w.dx;
    pac.dy = w.dy;
  } else if (!canMove(state.grid, tx + pac.dx, ty + pac.dy)) {
    pac.dx = 0;
    pac.dy = 0;
  }
}

function ghostDecide(state, g) {
  const tx = tileX(g.x);
  const ty = tileY(g.y);
  const options = [];
  for (const d of DIRS) {
    if (d.dx === -g.dx && d.dy === -g.dy) continue; // no reversing
    if (canMove(state.grid, tx + d.dx, ty + d.dy)) options.push(d);
  }
  if (options.length === 0) {
    g.dx = -g.dx;
    g.dy = -g.dy;
    return;
  }
  const pac = state.pac;
  let best = options[0];
  let bestScore = Infinity;
  let worstScore = -Infinity;
  let worst = options[0];
  for (const o of options) {
    const d2 = dist2((tx + o.dx) * TILE, (ty + o.dy) * TILE, pac.x, pac.y);
    if (d2 < bestScore) {
      bestScore = d2;
      best = o;
    }
    if (d2 > worstScore) {
      worstScore = d2;
      worst = o;
    }
  }
  const pick = g.frightened ? worst : best;
  g.dx = pick.dx;
  g.dy = pick.dy;
}

// ---------------------------------------------------------------------------
// Tick — pure w.r.t. DOM. Movement is per-tick px; dtMs drives timers only.
// ---------------------------------------------------------------------------
function tick(state, dtMs) {
  state.events.length = 0;
  if (state.mode !== 'play') return;

  state.timeMs += dtMs;

  if (state.frightenedMs > 0) {
    state.frightenedMs -= dtMs;
    if (state.frightenedMs <= 0) {
      state.frightenedMs = 0;
      for (const g of state.ghosts) g.frightened = false;
    }
  }

  for (const g of state.ghosts) {
    if (!g.released && state.timeMs >= g.releaseAt) g.released = true;
  }

  const pac = state.pac;
  if (pac.x % TILE === 0 && pac.y % TILE === 0) pacDecide(state);
  if (pac.dx !== 0 || pac.dy !== 0) advance(pac, PAC_SPEED);
  eatAt(state, pac);

  for (const g of state.ghosts) {
    if (g.dead) {
      g.respawnMs -= dtMs;
      if (g.respawnMs <= 0) {
        g.dead = false;
        g.frightened = false;
        g.x = state.house.x;
        g.y = state.house.y;
        g.dx = 0;
        g.dy = -1;
      }
      continue;
    }
    if (!g.released) continue;
    if (g.x % TILE === 0 && g.y % TILE === 0) ghostDecide(state, g);
    advance(g, g.frightened ? GHOST_FRIGHT_SPEED : GHOST_SPEED);
  }

  for (const g of state.ghosts) {
    if (g.dead || !g.released) continue;
    if (Math.abs(g.x - pac.x) < TILE && Math.abs(g.y - pac.y) < TILE) {
      if (g.frightened) {
        g.dead = true;
        g.frightened = false;
        g.respawnMs = RESPAWN_MS;
        state.score += 200;
        state.events.push({ type: 'ghost' });
      } else {
        state.lives--;
        state.events.push({ type: 'death' });
        if (state.lives <= 0) {
          state.mode = 'gameover';
          return;
        }
        resetPositions(state);
        return;
      }
    }
  }

  if (state.dots === 0) {
    state.mode = 'win';
    state.events.push({ type: 'win' });
  }
}

// ---------------------------------------------------------------------------
// Draw — browser only
// ---------------------------------------------------------------------------
function draw(state, ctx) {
  ctx.fillStyle = '#000';
  ctx.fillRect(0, 0, WIDTH, HEIGHT);

  for (let y = 0; y < ROWS; y++) {
    for (let x = 0; x < COLS; x++) {
      const c = state.grid[y][x];
      if (c === '#') {
        ctx.fillStyle = '#2121de';
        ctx.fillRect(x * TILE + 1, y * TILE + 1, TILE - 2, TILE - 2);
      } else if (c === '.') {
        ctx.fillStyle = '#ffb851';
        ctx.fillRect(x * TILE + 10, y * TILE + 10, 4, 4);
      } else if (c === 'O') {
        ctx.fillStyle = '#ffb851';
        ctx.beginPath();
        ctx.arc(x * TILE + 12, y * TILE + 12, 6, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  const pac = state.pac;
  const px = pac.x + TILE / 2;
  const py = pac.y + TILE / 2;
  const mouth = Math.floor(state.timeMs / 150) % 2 === 0 ? 0.08 * Math.PI : 0.35 * Math.PI;
  const ang = Math.atan2(pac.dy, pac.dx);
  ctx.fillStyle = '#ffff00';
  ctx.beginPath();
  ctx.moveTo(px, py);
  ctx.arc(px, py, 11, ang + mouth, ang + Math.PI * 2 - mouth);
  ctx.closePath();
  ctx.fill();

  for (const g of state.ghosts) {
    if (g.dead) continue;
    const gx = g.x + TILE / 2;
    const gy = g.y + TILE / 2;
    ctx.fillStyle = g.frightened ? '#2121de' : g.color;
    ctx.beginPath();
    ctx.arc(gx, gy - 2, 10, Math.PI, 0);
    ctx.lineTo(gx + 10, gy + 10);
    ctx.lineTo(gx - 10, gy + 10);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#fff';
    ctx.fillRect(gx - 8, gy - 8, 6, 7);
    ctx.fillRect(gx + 2, gy - 8, 6, 7);
    ctx.fillStyle = g.frightened ? '#fff' : '#2121de';
    ctx.fillRect(gx - 6 + g.dx * 2, gy - 6 + g.dy * 2, 3, 3);
    ctx.fillRect(gx + 4 + g.dx * 2, gy - 6 + g.dy * 2, 3, 3);
  }

  ctx.fillStyle = '#fff';
  ctx.font = '12px monospace';
  ctx.fillText('SCORE ' + state.score, 4, 16);
  const livesText = 'LIVES ' + state.lives;
  ctx.fillText(livesText, WIDTH - ctx.measureText(livesText).width - 4, 16);

  if (state.mode === 'gameover' || state.mode === 'win') {
    const text = state.mode === 'gameover' ? 'GAME OVER - PRESS ANY KEY' : 'YOU WIN - PRESS ANY KEY';
    ctx.font = '20px monospace';
    ctx.fillStyle = '#000';
    ctx.fillRect(0, HEIGHT / 2 - 24, WIDTH, 40);
    ctx.fillStyle = state.mode === 'gameover' ? '#ff0000' : '#ffff00';
    ctx.fillText(text, (WIDTH - ctx.measureText(text).width) / 2, HEIGHT / 2 + 4);
  }
}

// ---------------------------------------------------------------------------
// Browser: canvas, input, loop, sound
// ---------------------------------------------------------------------------
if (typeof document !== 'undefined') {
  const canvas = document.getElementById('game');
  const ctx = canvas.getContext('2d');
  let state = newGame();
  let soundOn = false;
  let audioCtx = null;

  // Beeps created on demand; no audio object at all when sound is off.
  function beep(freq, ms) {
    if (!soundOn) return;
    if (typeof AudioContext === 'undefined' && typeof webkitAudioContext === 'undefined') return;
    if (!audioCtx) {
      const AC = typeof AudioContext !== 'undefined' ? AudioContext : webkitAudioContext;
      audioCtx = new AC();
    }
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    osc.type = 'square';
    osc.frequency.value = freq;
    gain.gain.value = 0.04;
    osc.connect(gain);
    gain.connect(audioCtx.destination);
    osc.start();
    osc.stop(audioCtx.currentTime + ms / 1000);
  }

  function playEvents(events) {
    for (const e of events) {
      if (e.type === 'dot') beep(440, 60);
      else if (e.type === 'pill') beep(880, 200);
      else if (e.type === 'ghost') beep(220, 300);
      else if (e.type === 'death') beep(150, 500);
    }
  }

  document.addEventListener('keydown', (e) => {
    if (
      e.key === 'ArrowLeft' ||
      e.key === 'ArrowRight' ||
      e.key === 'ArrowUp' ||
      e.key === 'ArrowDown'
    ) {
      e.preventDefault();
    }
    if (state.mode !== 'play') {
      state = newGame();
      return;
    }
    if (e.key === 'ArrowLeft') state.pac.wanted = { dx: -1, dy: 0 };
    else if (e.key === 'ArrowRight') state.pac.wanted = { dx: 1, dy: 0 };
    else if (e.key === 'ArrowUp') state.pac.wanted = { dx: 0, dy: -1 };
    else if (e.key === 'ArrowDown') state.pac.wanted = { dx: 0, dy: 1 };
    else if (e.key === 's' || e.key === 'S') soundOn = !soundOn;
  });

  let last = performance.now();
  function frame(now) {
    const dtMs = Math.min(now - last, 100);
    last = now;
    tick(state, dtMs);
    playEvents(state.events);
    draw(state, ctx);
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
}

// ---------------------------------------------------------------------------
// Exports for Node (tests)
// ---------------------------------------------------------------------------
if (typeof module !== 'undefined') {
  module.exports = {
    MAZE,
    TILE,
    COLS,
    ROWS,
    WIDTH,
    HEIGHT,
    newGame,
    tick,
    draw,
    canMove,
    wrapX,
  };
}
