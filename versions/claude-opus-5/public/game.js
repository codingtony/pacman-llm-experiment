const MAZE = [
  "###################",
  "#........#........#",
  "#O##.###.#.###.##O#",
  "#.................#",
  "#.##.#.#####.#.##.#",
  "#....#...#...#....#",
  "####.###.#.###.####",
  "####.#.......#.####",
  "####.#.##=##.#.####",
  "........#...#......",
  "####.#.#####.#.####",
  "####.#.......#.####",
  "####.#.#####.#.####",
  "#........#........#",
  "#.##.###.#.###.##.#",
  "#O.#.....P.....#.O#",
  "##.#.#.#####.#.#.##",
  "#....#...#...#....#",
  "#.######.#.######.#",
  "#.................#",
  "###################",
];

const TILE = 24;
const COLS = MAZE[0].length;
const ROWS = MAZE.length;
const WIDTH = COLS * TILE;
const HEIGHT = ROWS * TILE;
const PAC_SPEED = 2;
const GHOST_SPEED = 2;
const FRIGHT_SPEED = 1;
const FRIGHT_MS = 6000;
const RESPAWN_MS = 5000;
const RELEASE_MS = 1000;
const DIRS = [
  { dx: 1, dy: 0 },
  { dx: -1, dy: 0 },
  { dx: 0, dy: 1 },
  { dx: 0, dy: -1 },
];
const GHOST_COLORS = ['#ff0000', '#ffb8ff', '#00ffff', '#ffb852'];

function wrapCol(tx) {
  return ((tx % COLS) + COLS) % COLS;
}

function canMove(grid, tx, ty) {
  if (ty < 0 || ty >= ROWS) return false;
  return grid[ty][wrapCol(tx)] !== '#';
}

function newGame() {
  const grid = [];
  let dots = 0;
  let pacSpawn = { x: 0, y: 0 };
  let houseSpawn = { x: 0, y: 0 };
  for (let y = 0; y < ROWS; y++) {
    const row = MAZE[y].split('');
    for (let x = 0; x < COLS; x++) {
      const c = row[x];
      if (c === '.' || c === 'O') dots++;
      if (c === 'P') { pacSpawn = { x: x * TILE, y: y * TILE }; row[x] = ' '; }
      if (c === '=') { houseSpawn = { x: x * TILE, y: y * TILE }; }
    }
    grid.push(row);
  }
  const ghosts = [];
  for (let i = 0; i < 4; i++) {
    ghosts.push({
      x: houseSpawn.x,
      y: houseSpawn.y,
      dx: 0,
      dy: -1,
      frightened: false,
      dead: false,
      respawnAt: 0,
      releaseAt: i * RELEASE_MS,
      color: GHOST_COLORS[i],
    });
  }
  return {
    grid: grid,
    pac: { x: pacSpawn.x, y: pacSpawn.y, dx: 0, dy: 0, wantDx: 0, wantDy: 0 },
    pacSpawn: pacSpawn,
    houseSpawn: houseSpawn,
    ghosts: ghosts,
    score: 0,
    lives: 3,
    dots: dots,
    mode: 'play',
    time: 0,
    frightUntil: 0,
  };
}

function centered(e) {
  return e.x % TILE === 0 && e.y % TILE === 0;
}

function resetPositions(state) {
  state.pac.x = state.pacSpawn.x;
  state.pac.y = state.pacSpawn.y;
  state.pac.dx = 0;
  state.pac.dy = 0;
  state.pac.wantDx = 0;
  state.pac.wantDy = 0;
  for (let i = 0; i < state.ghosts.length; i++) {
    const g = state.ghosts[i];
    g.x = state.houseSpawn.x;
    g.y = state.houseSpawn.y;
    g.dx = 0;
    g.dy = -1;
    g.frightened = false;
    g.dead = false;
    g.respawnAt = 0;
    g.releaseAt = state.time + i * RELEASE_MS;
  }
  state.frightUntil = 0;
}

function setDirection(state) {
  const pac = state.pac;
  const tx = pac.x / TILE;
  const ty = pac.y / TILE;
  if ((pac.wantDx !== 0 || pac.wantDy !== 0) && canMove(state.grid, tx + pac.wantDx, ty + pac.wantDy)) {
    pac.dx = pac.wantDx;
    pac.dy = pac.wantDy;
  }
  if ((pac.dx !== 0 || pac.dy !== 0) && !canMove(state.grid, tx + pac.dx, ty + pac.dy)) {
    pac.dx = 0;
    pac.dy = 0;
  }
}

function eat(state) {
  const tx = state.pac.x / TILE;
  const ty = state.pac.y / TILE;
  const c = state.grid[ty][tx];
  if (c === '.') {
    state.grid[ty][tx] = ' ';
    state.score += 10;
    state.dots--;
  } else if (c === 'O') {
    state.grid[ty][tx] = ' ';
    state.score += 50;
    state.dots--;
    state.frightUntil = state.time + FRIGHT_MS;
    for (let i = 0; i < state.ghosts.length; i++) {
      const g = state.ghosts[i];
      if (!g.dead) g.frightened = true;
    }
  }
  if (state.dots === 0) state.mode = 'win';
}

function chooseGhostDir(state, g) {
  const tx = g.x / TILE;
  const ty = g.y / TILE;
  const options = [];
  for (let i = 0; i < DIRS.length; i++) {
    const d = DIRS[i];
    if (d.dx === -g.dx && d.dy === -g.dy) continue;
    if (canMove(state.grid, tx + d.dx, ty + d.dy)) options.push(d);
  }
  if (options.length === 0) {
    if (canMove(state.grid, tx - g.dx, ty - g.dy)) {
      g.dx = -g.dx;
      g.dy = -g.dy;
    } else {
      g.dx = 0;
      g.dy = 0;
    }
    return;
  }
  let best = options[0];
  let bestScore = null;
  for (let i = 0; i < options.length; i++) {
    const d = options[i];
    const nx = (tx + d.dx) * TILE;
    const ny = (ty + d.dy) * TILE;
    const dist = Math.sqrt((nx - state.pac.x) * (nx - state.pac.x) + (ny - state.pac.y) * (ny - state.pac.y));
    const value = g.frightened ? -dist : dist;
    if (bestScore === null || value < bestScore) {
      bestScore = value;
      best = d;
    }
  }
  g.dx = best.dx;
  g.dy = best.dy;
}

function hits(a, b) {
  return Math.abs(a.x - b.x) < TILE && Math.abs(a.y - b.y) < TILE;
}

function handleCollisions(state) {
  for (let i = 0; i < state.ghosts.length; i++) {
    const g = state.ghosts[i];
    if (g.dead) continue;
    if (!hits(state.pac, g)) continue;
    if (g.frightened) {
      g.dead = true;
      g.frightened = false;
      g.x = state.houseSpawn.x;
      g.y = state.houseSpawn.y;
      g.dx = 0;
      g.dy = -1;
      g.respawnAt = state.time + RESPAWN_MS;
      state.score += 200;
    } else {
      state.lives--;
      if (state.lives <= 0) {
        state.lives = 0;
        state.mode = 'gameover';
      }
      resetPositions(state);
      return;
    }
  }
}

function tick(state, dtMs) {
  if (state.mode !== 'play') return state;
  state.time += dtMs;

  if (state.frightUntil !== 0 && state.time >= state.frightUntil) {
    state.frightUntil = 0;
    for (let i = 0; i < state.ghosts.length; i++) state.ghosts[i].frightened = false;
  }

  const pac = state.pac;
  if (centered(pac)) {
    setDirection(state);
    eat(state);
    if (state.mode !== 'play') return state;
  }
  pac.x = (pac.x + pac.dx * PAC_SPEED + WIDTH) % WIDTH;
  pac.y += pac.dy * PAC_SPEED;

  for (let i = 0; i < state.ghosts.length; i++) {
    const g = state.ghosts[i];
    if (g.dead) {
      if (state.time >= g.respawnAt) {
        g.dead = false;
        g.frightened = false;
        g.x = state.houseSpawn.x;
        g.y = state.houseSpawn.y;
        g.dx = 0;
        g.dy = -1;
      }
      continue;
    }
    if (state.time < g.releaseAt) continue;
    if (centered(g)) chooseGhostDir(state, g);
    const speed = g.frightened ? FRIGHT_SPEED : GHOST_SPEED;
    g.x = (g.x + g.dx * speed + WIDTH) % WIDTH;
    g.y += g.dy * speed;
  }

  handleCollisions(state);
  return state;
}

function draw(state, ctx) {
  ctx.fillStyle = '#000';
  ctx.fillRect(0, 0, WIDTH, HEIGHT);
  for (let y = 0; y < ROWS; y++) {
    for (let x = 0; x < COLS; x++) {
      const c = state.grid[y][x];
      if (c === '#') {
        ctx.fillStyle = '#2121de';
        ctx.fillRect(x * TILE + 2, y * TILE + 2, TILE - 4, TILE - 4);
      } else if (c === '.') {
        ctx.fillStyle = '#ffb897';
        ctx.fillRect(x * TILE + TILE / 2 - 2, y * TILE + TILE / 2 - 2, 4, 4);
      } else if (c === 'O') {
        ctx.fillStyle = '#ffb897';
        ctx.beginPath();
        ctx.arc(x * TILE + TILE / 2, y * TILE + TILE / 2, 6, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  ctx.fillStyle = '#ffff00';
  ctx.beginPath();
  ctx.arc(state.pac.x + TILE / 2, state.pac.y + TILE / 2, TILE / 2 - 2, 0.25 * Math.PI, 1.75 * Math.PI);
  ctx.lineTo(state.pac.x + TILE / 2, state.pac.y + TILE / 2);
  ctx.fill();

  for (let i = 0; i < state.ghosts.length; i++) {
    const g = state.ghosts[i];
    ctx.fillStyle = g.frightened ? '#2121ff' : g.color;
    ctx.beginPath();
    ctx.arc(g.x + TILE / 2, g.y + TILE / 2 - 2, TILE / 2 - 3, Math.PI, 0);
    ctx.lineTo(g.x + TILE - 3, g.y + TILE - 3);
    ctx.lineTo(g.x + 3, g.y + TILE - 3);
    ctx.fill();
    ctx.fillStyle = '#fff';
    ctx.fillRect(g.x + 7, g.y + 8, 4, 4);
    ctx.fillRect(g.x + 14, g.y + 8, 4, 4);
  }

  ctx.fillStyle = '#fff';
  ctx.font = '16px monospace';
  ctx.fillText('SCORE ' + state.score, 8, 16);
  ctx.fillText('LIVES ' + state.lives, WIDTH - 90, 16);
  if (state.mode === 'gameover' || state.mode === 'win') {
    ctx.font = '32px monospace';
    ctx.fillText(state.mode === 'win' ? 'YOU WIN' : 'GAME OVER', WIDTH / 2 - 90, HEIGHT / 2);
  }
}

if (typeof document !== 'undefined') {
  const canvas = document.getElementById('screen');
  const ctx = canvas.getContext('2d');
  let state = newGame();
  let soundOn = false;
  let lastScore = 0;
  let last = 0;

  function beep() {
    if (!soundOn) return;
    const Ctor = window.AudioContext || window.webkitAudioContext;
    if (!Ctor) return;
    const ac = new Ctor();
    const osc = ac.createOscillator();
    osc.type = 'square';
    osc.frequency.value = 520;
    osc.connect(ac.destination);
    osc.start();
    osc.stop(ac.currentTime + 0.05);
  }

  document.addEventListener('keydown', function (e) {
    const keys = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
    if (keys[e.key]) {
      e.preventDefault();
      state.pac.wantDx = keys[e.key][0];
      state.pac.wantDy = keys[e.key][1];
      return;
    }
    if (e.key === 's' || e.key === 'S') {
      soundOn = !soundOn;
      return;
    }
    if (state.mode !== 'play') {
      state = newGame();
      lastScore = 0;
    }
  });

  function frame(now) {
    const dt = last === 0 ? 16 : Math.min(50, now - last);
    last = now;
    tick(state, dt);
    if (state.score !== lastScore) {
      lastScore = state.score;
      beep();
    }
    draw(state, ctx);
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
}

if (typeof module !== 'undefined') module.exports = { MAZE, TILE, COLS, ROWS, DIRS, canMove, wrapCol, newGame, tick, draw };
