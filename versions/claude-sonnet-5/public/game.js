// Pac-Man game logic. Works in browser and under node (see module.exports at bottom).

const TILE = 24;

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

const WIDTH = MAZE[0].length;
const HEIGHT = MAZE.length;

const PAC_SPEED = 2;
const GHOST_SPEED = 2;
const GHOST_FRIGHT_SPEED = 1;
const FRIGHT_MS = 6000;
const GHOST_RESPAWN_MS = 5000;
const GHOST_COLORS = ['#ff0000', '#ffb8ff', '#00ffff', '#ffb852'];

const DIRS = [
  { dx: 0, dy: -1 },
  { dx: 0, dy: 1 },
  { dx: -1, dy: 0 },
  { dx: 1, dy: 0 },
];

function parseMaze() {
  const grid = [];
  let dots = 0;
  let pacTile = null;
  let ghostTile = null;
  for (let y = 0; y < HEIGHT; y++) {
    const row = MAZE[y].split('');
    for (let x = 0; x < WIDTH; x++) {
      const ch = row[x];
      if (ch === '.' || ch === 'O') dots++;
      if (ch === 'P') {
        pacTile = { x, y };
        row[x] = ' ';
      }
      if (ch === '=') {
        ghostTile = { x, y };
      }
    }
    grid.push(row);
  }
  return { grid, dots, pacTile, ghostTile };
}

function wrapTileX(x) {
  return ((x % WIDTH) + WIDTH) % WIDTH;
}

function canMove(grid, tileX, tileY) {
  const wx = wrapTileX(tileX);
  if (tileY < 0 || tileY >= HEIGHT) return false;
  return grid[tileY][wx] !== '#';
}

function canMoveDir(grid, tileX, tileY, dx, dy) {
  return canMove(grid, tileX + dx, tileY + dy);
}

function isCentered(entity) {
  return entity.x % TILE === 0 && entity.y % TILE === 0;
}

function tileOf(entity) {
  return { tx: wrapTileX(Math.round(entity.x / TILE)), ty: Math.round(entity.y / TILE) };
}

function moveWithSpeed(entity, speed) {
  entity.x += entity.dx * speed;
  entity.y += entity.dy * speed;
  const totalWidth = WIDTH * TILE;
  entity.x = ((entity.x % totalWidth) + totalWidth) % totalWidth;
}

function newGame() {
  const { grid, dots, pacTile, ghostTile } = parseMaze();
  const pac = {
    x: pacTile.x * TILE,
    y: pacTile.y * TILE,
    dx: 0,
    dy: 0,
    wantedDx: 0,
    wantedDy: 0,
  };
  const ghosts = [];
  for (let i = 0; i < 4; i++) {
    ghosts.push({
      id: i,
      x: ghostTile.x * TILE,
      y: ghostTile.y * TILE,
      dx: 0,
      dy: 0,
      frightened: false,
      dead: false,
      released: false,
      releaseTime: (i + 1) * 1000,
      respawnTimer: 0,
      spawnX: ghostTile.x * TILE,
      spawnY: ghostTile.y * TILE,
      color: GHOST_COLORS[i],
    });
  }
  return {
    grid,
    dots,
    pac,
    pacSpawn: { x: pacTile.x * TILE, y: pacTile.y * TILE },
    ghosts,
    ghostSpawn: { x: ghostTile.x * TILE, y: ghostTile.y * TILE },
    score: 0,
    lives: 3,
    mode: 'playing',
    frightTimer: 0,
    elapsed: 0,
    soundOn: false,
    message: '',
  };
}

function decidePacDirection(state) {
  const pac = state.pac;
  if (!isCentered(pac)) return;
  const { tx, ty } = tileOf(pac);
  if ((pac.wantedDx !== 0 || pac.wantedDy !== 0) && canMoveDir(state.grid, tx, ty, pac.wantedDx, pac.wantedDy)) {
    pac.dx = pac.wantedDx;
    pac.dy = pac.wantedDy;
  } else if (!canMoveDir(state.grid, tx, ty, pac.dx, pac.dy)) {
    pac.dx = 0;
    pac.dy = 0;
  }
}

function decideGhostDirection(state, ghost) {
  if (!isCentered(ghost)) return;
  const { tx, ty } = tileOf(ghost);
  const reverse = { dx: -ghost.dx, dy: -ghost.dy };
  let candidates = DIRS.filter((d) => canMoveDir(state.grid, tx, ty, d.dx, d.dy));
  const nonReverse = candidates.filter((d) => !(d.dx === reverse.dx && d.dy === reverse.dy));
  if (nonReverse.length > 0) candidates = nonReverse;
  if (candidates.length === 0) {
    ghost.dx = reverse.dx;
    ghost.dy = reverse.dy;
    return;
  }
  let best = candidates[0];
  let bestDist = null;
  for (let i = 0; i < candidates.length; i++) {
    const d = candidates[i];
    const nx = (tx + d.dx) * TILE;
    const ny = (ty + d.dy) * TILE;
    const dist = Math.hypot(nx - state.pac.x, ny - state.pac.y);
    const better = ghost.frightened
      ? bestDist === null || dist > bestDist
      : bestDist === null || dist < bestDist;
    if (better) {
      best = d;
      bestDist = dist;
    }
  }
  ghost.dx = best.dx;
  ghost.dy = best.dy;
}

function eatAtPac(state) {
  if (!isCentered(state.pac)) return;
  const { tx, ty } = tileOf(state.pac);
  const ch = state.grid[ty][tx];
  if (ch === '.') {
    state.grid[ty][tx] = ' ';
    state.dots--;
    state.score += 10;
  } else if (ch === 'O') {
    state.grid[ty][tx] = ' ';
    state.dots--;
    state.score += 50;
    state.frightTimer = FRIGHT_MS;
    for (let i = 0; i < state.ghosts.length; i++) {
      const g = state.ghosts[i];
      if (!g.dead) g.frightened = true;
    }
  }
}

function collides(a, b) {
  return Math.abs(a.x - b.x) < TILE && Math.abs(a.y - b.y) < TILE;
}

function resetPositions(state) {
  state.pac.x = state.pacSpawn.x;
  state.pac.y = state.pacSpawn.y;
  state.pac.dx = 0;
  state.pac.dy = 0;
  state.pac.wantedDx = 0;
  state.pac.wantedDy = 0;
  state.frightTimer = 0;
  for (let i = 0; i < state.ghosts.length; i++) {
    const g = state.ghosts[i];
    g.x = g.spawnX;
    g.y = g.spawnY;
    g.dx = 0;
    g.dy = 0;
    g.frightened = false;
    g.dead = false;
    g.respawnTimer = 0;
  }
}

function tick(state, dtMs) {
  if (state.mode !== 'playing') return state;

  state.elapsed += dtMs;

  for (let i = 0; i < state.ghosts.length; i++) {
    const g = state.ghosts[i];
    if (!g.released && state.elapsed >= g.releaseTime) {
      g.released = true;
    }
  }

  if (state.frightTimer > 0) {
    state.frightTimer -= dtMs;
    if (state.frightTimer <= 0) {
      state.frightTimer = 0;
      for (let i = 0; i < state.ghosts.length; i++) {
        if (!state.ghosts[i].dead) state.ghosts[i].frightened = false;
      }
    }
  }

  decidePacDirection(state);
  moveWithSpeed(state.pac, PAC_SPEED);
  eatAtPac(state);

  if (state.dots <= 0) {
    state.mode = 'win';
    state.message = 'YOU WIN';
    return state;
  }

  for (let i = 0; i < state.ghosts.length; i++) {
    const g = state.ghosts[i];
    if (!g.released) continue;
    if (g.dead) {
      g.respawnTimer -= dtMs;
      if (g.respawnTimer <= 0) {
        g.dead = false;
        g.frightened = false;
        g.x = g.spawnX;
        g.y = g.spawnY;
        g.dx = 0;
        g.dy = 0;
      }
      continue;
    }
    decideGhostDirection(state, g);
    moveWithSpeed(g, g.frightened ? GHOST_FRIGHT_SPEED : GHOST_SPEED);
  }

  for (let i = 0; i < state.ghosts.length; i++) {
    const g = state.ghosts[i];
    if (!g.released || g.dead) continue;
    if (collides(state.pac, g)) {
      if (g.frightened) {
        g.dead = true;
        g.frightened = false;
        g.respawnTimer = GHOST_RESPAWN_MS;
        state.score += 200;
      } else {
        state.lives--;
        if (state.lives <= 0) {
          state.mode = 'gameover';
          state.message = 'GAME OVER';
        } else {
          resetPositions(state);
        }
        break;
      }
    }
  }

  return state;
}

function draw(state, ctx) {
  ctx.fillStyle = '#000';
  ctx.fillRect(0, 0, WIDTH * TILE, HEIGHT * TILE);

  for (let y = 0; y < HEIGHT; y++) {
    for (let x = 0; x < WIDTH; x++) {
      const ch = state.grid[y][x];
      const px = x * TILE;
      const py = y * TILE;
      if (ch === '#') {
        ctx.fillStyle = '#2121ff';
        ctx.fillRect(px + 2, py + 2, TILE - 4, TILE - 4);
      } else if (ch === '.') {
        ctx.fillStyle = '#ffb897';
        ctx.beginPath();
        ctx.arc(px + TILE / 2, py + TILE / 2, 2, 0, Math.PI * 2);
        ctx.fill();
      } else if (ch === 'O') {
        ctx.fillStyle = '#ffb897';
        ctx.beginPath();
        ctx.arc(px + TILE / 2, py + TILE / 2, 6, 0, Math.PI * 2);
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
    if (g.dead) continue;
    ctx.fillStyle = g.frightened ? '#2121ff' : g.color;
    ctx.beginPath();
    ctx.arc(g.x + TILE / 2, g.y + TILE / 2 - 2, TILE / 2 - 2, Math.PI, 0);
    ctx.lineTo(g.x + TILE - 2, g.y + TILE - 2);
    ctx.lineTo(g.x + 2, g.y + TILE - 2);
    ctx.closePath();
    ctx.fill();
  }

  ctx.fillStyle = '#fff';
  ctx.font = '16px monospace';
  ctx.fillText('Score: ' + state.score, 8, HEIGHT * TILE - 8);
  ctx.fillText('Lives: ' + state.lives, WIDTH * TILE - 100, HEIGHT * TILE - 8);

  if (state.mode !== 'playing') {
    ctx.fillStyle = '#fff';
    ctx.font = '32px monospace';
    const w = ctx.measureText(state.message).width;
    ctx.fillText(state.message, (WIDTH * TILE - w) / 2, (HEIGHT * TILE) / 2);
  }
}

if (typeof document !== 'undefined') {
  const canvas = document.getElementById('canvas');
  const ctx = canvas.getContext('2d');
  let state = newGame();
  let audioCtx = null;

  function beep(freq, durationMs) {
    if (!state.soundOn) return;
    if (!audioCtx) audioCtx = new (window.AudioContext || window.webkitAudioContext)();
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    osc.frequency.value = freq;
    osc.connect(gain);
    gain.connect(audioCtx.destination);
    osc.start();
    gain.gain.setValueAtTime(0.1, audioCtx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + durationMs / 1000);
    osc.stop(audioCtx.currentTime + durationMs / 1000);
  }

  document.addEventListener('keydown', (e) => {
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].indexOf(e.key) !== -1) {
      e.preventDefault();
    }
    if (e.key === 's' || e.key === 'S') {
      state.soundOn = !state.soundOn;
      return;
    }
    if (state.mode !== 'playing') {
      state = newGame();
      return;
    }
    if (e.key === 'ArrowUp') {
      state.pac.wantedDx = 0;
      state.pac.wantedDy = -1;
    } else if (e.key === 'ArrowDown') {
      state.pac.wantedDx = 0;
      state.pac.wantedDy = 1;
    } else if (e.key === 'ArrowLeft') {
      state.pac.wantedDx = -1;
      state.pac.wantedDy = 0;
    } else if (e.key === 'ArrowRight') {
      state.pac.wantedDx = 1;
      state.pac.wantedDy = 0;
    }
  });

  let lastTime = null;
  function loop(time) {
    if (lastTime === null) lastTime = time;
    const dt = time - lastTime;
    lastTime = time;
    const prevScore = state.score;
    const prevDots = state.dots;
    tick(state, dt);
    if (state.score > prevScore && state.dots < prevDots) beep(440, 50);
    draw(state, ctx);
    requestAnimationFrame(loop);
  }
  requestAnimationFrame(loop);
}

if (typeof module !== 'undefined') {
  module.exports = {
    MAZE,
    WIDTH,
    HEIGHT,
    TILE,
    tick,
    newGame,
    draw,
    parseMaze,
    canMove,
  };
}
