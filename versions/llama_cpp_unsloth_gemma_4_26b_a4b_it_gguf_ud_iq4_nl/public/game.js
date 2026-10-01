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

const TILE_SIZE = 24;
const WIDTH_TILES = 19;
const HEIGHT_TILES = 21;

function newGame() {
  const grid = MAZE.map(row => row.split(''));
  let dots = 0;
  let pacSpawn = { x: 0, y: 0 };
  let ghostSpawns = [];

  for (let y = 0; y < HEIGHT_TILES; y++) {
    for (let x = 0; x < WIDTH_TILES; x++) {
      const cell = grid[y][x];
      if (cell === '.') dots++;
      if (cell === 'O') dots++;
      if (cell === 'P') pacSpawn = { x: x * TILE_SIZE, y: y * TILE_SIZE };
      if (cell === '=') ghostSpawns.push({ x: x * TILE_SIZE, y: y * TILE_SIZE });
    }
  }

  const ghosts = [];
  for (let i = 0; i < 4; i++) {
    ghosts.push({
      x: ghostSpawns[0].x,
      y: ghostSpawns[0].y,
      dx: 0,
      dy: 0,
      state: 'normal',
      timer: 0,
      spawnPos: ghostSpawns[0],
      released: false
    });
  }

  return {
    grid,
    pac: { x: pacSpawn.x, y: pacSpawn.y, dx: 0, dy: 0, wanted: { dx: 0, dy: 0 }, spawnPos: { ...pacSpawn } },
    ghosts,
    score: 0,
    lives: 3,
    dots,
    mode: 'playing',
    soundOn: false,
    frightenedTimer: 0,
    ghostReleaseTimer: 0,
    ghostsReleasedCount: 0,
    respawnTimer: 0,
    respawnGhosts: []
  };
}

function canMove(grid, x, y) {
  const tx = Math.floor(x / TILE_SIZE);
  const ty = Math.floor(y / TILE_SIZE);
  if (ty < 0 || ty >= HEIGHT_TILES) return false;
  const wrappedX = (tx + WIDTH_TILES) % WIDTH_TILES;
  return grid[ty][wrappedX] !== '#';
}

function getDist(x1, y1, x2, y2) {
  return Math.sqrt((x1 - x2) ** 2 + (y1 - y2) ** 2);
}

function tick(state, dtMs) {
  if (state.mode !== 'playing') return;

  if (state.ghostsReleasedCount < 4) {
    state.ghostReleaseTimer += dtMs;
    if (state.ghostReleaseTimer >= 1000) {
      state.ghosts[state.ghostsReleasedCount].released = true;
      state.ghostsReleasedCount++;
      state.ghostReleaseTimer = 0;
    }
  }

  if (state.frightenedTimer > 0) {
    state.frightenedTimer -= dtMs;
    if (state.frightenedTimer <= 0) {
      for (const g of state.ghosts) {
        if (g.state === 'frightened') g.state = 'normal';
      }
    }
  }

  // Pac-Man
  if (state.pac.x % TILE_SIZE === 0 && state.pac.y % TILE_SIZE === 0) {
    const tx = state.pac.x / TILE_SIZE;
    const ty = state.pac.y / TILE_SIZE;
    const wtx = (tx + state.pac.wanted.dx + WIDTH_TILES) % WIDTH_TILES;
    const wty = ty + state.pac.wanted.dy;
    if (canMove(state.grid, wtx * TILE_SIZE, wty * TILE_SIZE)) {
      state.pac.dx = state.pac.wanted.dx;
      state.pac.dy = state.pac.wanted.dy;
    } else if (!canMove(state.grid, ((tx + state.pac.dx + WIDTH_TILES) % WIDTH_TILES) * TILE_SIZE, (ty + state.pac.dy) * TILE_SIZE)) {
      state.pac.dx = 0;
      state.pac.dy = 0;
    }
  }
  state.pac.x += state.pac.dx * 2;
  state.pac.y += state.pac.dy * 2;
  if (state.pac.x < 0) state.pac.x += WIDTH_TILES * TILE_SIZE;
  if (state.pac.x >= WIDTH_TILES * TILE_SIZE) state.pac.x -= WIDTH_TILES * TILE_SIZE;

  // Ghosts
  for (const g of state.ghosts) {
    if (!g.released || g.state === 'respawning') continue;
    if (g.x % TILE_SIZE === 0 && g.y % TILE_SIZE === 0) {
      const tx = g.x / TILE_SIZE;
      const ty = g.y / TILE_SIZE;
      const dirs = [{ dx: 1, dy: 0 }, { dx: -1, dy: 0 }, { dx: 0, dy: 1 }, { dx: 0, dy: -1 }];
      const valid = dirs.filter(d => {
        if (d.dx === -g.dx && d.dy === -g.dy) return false;
        return canMove(state.grid, ((tx + d.dx) + WIDTH_TILES) % WIDTH_TILES * TILE_SIZE, (ty + d.dy) * TILE_SIZE);
      });
      const chosen = valid.length > 0 ? valid.sort((a, b) => {
        const da = getDist(((tx + a.dx) + WIDTH_TILES) % WIDTH_TILES * TILE_SIZE, (ty + a.dy) * TILE_SIZE, state.pac.x, state.pac.y);
        const db = getDist(((tx + b.dx) + WIDTH_TILES) % WIDTH_TILES * TILE_SIZE, (ty + b.dy) * TILE_SIZE, state.pac.x, state.pac.y);
        return g.state === 'frightened' ? db - da : da - db;
      })[0] : { dx: 0, dy: 0 };
      if (chosen.dx !== 0 || chosen.dy !== 0) { g.dx = chosen.dx; g.dy = chosen.dy; }
      else { g.dx = -g.dx; g.dy = -g.dy; }
    }
    g.x += g.dx * (g.state === 'frightened' ? 1 : 2);
    g.y += g.dy * (g.state === 'frightened' ? 1 : 2);
    if (g.x < 0) g.x += WIDTH_TILES * TILE_SIZE;
    if (g.x >= WIDTH_TILES * TILE_SIZE) g.x -= WIDTH_TILES * TILE_SIZE;
  }

  // Collisions
  const pitx = Math.floor(state.pac.x / TILE_SIZE);
  const pity = Math.floor(state.pac.y / TILE_SIZE);
  const wrappedPitx = (pitx + WIDTH_TILES) % WIDTH_TILES;
  if (state.grid[pity][wrappedPitx] === '.' || state.grid[pity][wrappedPitx] === 'O') {
    if (state.grid[pity][wrappedPitx] === '.') state.score += 10;
    else { state.score += 50; state.frightenedTimer = 6000; for (const g of state.ghosts) if (g.state !== 'respawning') g.state = 'frightened'; }
    state.dots--;
    state.grid[pity][wrappedPitx] = ' ';
  }

  for (const g of state.ghosts) {
    if (!g.released || g.state === 'respawning') continue;
    if (Math.abs(state.pac.x - g.x) < TILE_SIZE && Math.abs(state.pac.y - g.y) < TILE_SIZE) {
      if (g.state === 'frightened') {
        state.score += 200; g.state = 'respawning'; g.timer = 5000;
      } else {
        state.lives--;
        if (state.lives > 0) {
          state.pac.x = state.pac.spawnPos.x;
          state.pac.y = state.pac.spawnPos.y;
          state.pac.dx = 0; state.pac.dy = 0;
          for (const gh of state.ghosts) {
            gh.x = gh.spawnPos.x; gh.y = gh.spawnPos.y;
            gh.dx = 0; gh.dy = 0; gh.state = 'normal';
          }
        } else { state.mode = 'gameover'; }
      }
    }
  }

  for (const g of state.ghosts) {
    if (g.state === 'respawning') {
      g.timer -= dtMs;
      if (g.timer <= 0) {
        g.state = 'normal';
        g.x = g.spawnPos.x;
        g.y = g.spawnPos.y;
        g.dx = 0; g.dy = 0;
      }
    }
  }

  if (state.dots === 0) state.mode = 'youwin';
  if (state.lives <= 0) state.mode = 'gameover';
}

function draw(state, ctx) {
  ctx.fillStyle = 'black';
  ctx.fillRect(0, 0, WIDTH_TILES * TILE_SIZE, HEIGHT_TILES * TILE_SIZE);
  for (let y = 0; y < HEIGHT_TILES; y++) {
    for (let x = 0; x < WIDTH_TILES; x++) {
      const cell = state.grid[y][x];
      if (cell === '#') { ctx.fillStyle = 'blue'; ctx.fillRect(x * TILE_SIZE, y * TILE_SIZE, TILE_SIZE, TILE_SIZE); }
      else if (cell === '.') { ctx.fillStyle = 'white'; ctx.beginPath(); ctx.arc(x * TILE_SIZE + TILE_SIZE/2, y * TILE_SIZE + TILE_SIZE/2, 2, 0, Math.PI*2); ctx.fill(); }
      else if (cell === 'O') { ctx.fillStyle = 'white'; ctx.beginPath(); ctx.arc(x * TILE_SIZE + TILE_SIZE/2, y * TILE_SIZE + TILE_SIZE/2, 6, 0, Math.PI*2); ctx.fill(); }
    }
  }
  ctx.fillStyle = 'yellow';
  ctx.beginPath(); ctx.arc(state.pac.x + TILE_SIZE/2, state.pac.y + TILE_SIZE/2, TILE_SIZE/2 - 2, 0, Math.PI*2); ctx.fill();
  for (const g of state.ghosts) {
    if (!g.released) continue;
    ctx.fillStyle = g.state === 'frightened' ? 'blue' : (g.state === 'respawning' ? 'gray' : 'red');
    ctx.fillRect(g.x + 2, g.y + 2, TILE_SIZE - 4, TILE_SIZE - 4);
  }
}

if (typeof module !== 'undefined') {
  module.exports = { MAZE, newGame, tick, draw };
} else {
  const canvas = document.getElementById('gameCanvas');
  const ctx = canvas.getContext('2d');
  let state = newGame();
  let lastTime = 0;
  function loop(timestamp) {
    const dt = timestamp - lastTime;
    lastTime = timestamp;
    tick(state, dt);
    draw(state, ctx);
    requestAnimationFrame(loop);
  }
  requestAnimationFrame(loop);
  window.addEventListener('keydown', e => {
    if (e.key === 'ArrowUp') state.pac.wanted = { dx: 0, dy: -1 };
    if (e.key === 'ArrowDown') state.pac.wanted = { dx: 0, dy: 1 };
    if (e.key === 'ArrowLeft') state.pac.wanted = { dx: -1, dy: 0 };
    if (e.key === 'ArrowRight') state.pac.wanted = { dx: 1, dy: 0 };
    if (e.key === 's' || e.key === 'S') state.soundOn = !state.soundOn;
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.key)) e.preventDefault();
  });
}
