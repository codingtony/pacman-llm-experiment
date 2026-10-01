// Pac-Man game logic. Works in the browser and under Node (see module.exports at end).
// Pure w.r.t. the DOM: tick() never touches document, window, Audio, or requestAnimationFrame.

const TILE = 24;

// 19 columns x 21 rows. Hardcoded — never generated. Never mutated at runtime.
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

const W = 19; // columns
const H = 21; // rows
const CW = W * TILE; // canvas width
const CH = H * TILE; // canvas height

const DIRS = [
  { dx: 0, dy: -1 }, // up
  { dx: 0, dy: 1 },  // down
  { dx: -1, dy: 0 }, // left
  { dx: 1, dy: 0 },  // right
];

function reverse(d) {
  return { dx: -d.dx, dy: -d.dy };
}

// Walkable? Non-wall tile. x wraps modulo width (tunnel row).
function canMove(grid, tx, ty) {
  if (ty < 0 || ty >= H) return false;
  const hx = ((tx % W) + W) % W;
  return grid[ty][hx] !== '#';
}

function newGame() {
  const grid = MAZE.map(function (row) {
    return row.split('');
  });

  let dots = 0;
  let pacX = 0, pacY = 0;
  let houseX = 0, houseY = 0;
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const c = grid[y][x];
      if (c === '.' || c === 'O') dots++;
      if (c === 'P') { pacX = x; pacY = y; }
      if (c === '=') { houseX = x; houseY = y; } // first house tile
    }
  }

  const pacSpawn = { x: pacX * TILE, y: pacY * TILE };
  const houseSpawn = { x: houseX * TILE, y: houseY * TILE };

  const pac = {
    x: pacSpawn.x,
    y: pacSpawn.y,
    dir: { dx: 1, dy: 0 },   // start moving right
    wanted: { dx: 1, dy: 0 },
    speed: 2,
  };

  const ghosts = [];
  for (let i = 0; i < 4; i++) {
    ghosts.push({
      spawn: { x: houseSpawn.x, y: houseSpawn.y },
      x: houseSpawn.x,
      y: houseSpawn.y,
      dir: { dx: 0, dy: -1 },
      mode: 'waiting',      // waiting | normal | frightened | eaten
      active: false,        // false => stays put (in house or respawned at home)
      speed: 2,
      releaseAt: i * 1000,  // ms; released one per second
      frightenedUntil: 0,   // ms deadline
      respawnAt: 0,         // ms deadline
      frightened: false,
    });
  }

  return {
    grid: grid,
    dots: dots,
    pac: pac,
    ghosts: ghosts,
    score: 0,
    lives: 3,
    mode: 'playing',      // playing | gameover | win
    time: 0,              // accumulated ms clock (deadlines stored on state)
    soundOn: false,
    pacSpawn: pacSpawn,
  };
}

// --- Pac-Man movement (grid-locked) ---
function movePac(pac, grid) {
  const tx = Math.floor(pac.x / TILE);
  const ty = Math.floor(pac.y / TILE);
  if (pac.x % TILE === 0 && pac.y % TILE === 0) {
    if (canMove(grid, tx + pac.wanted.dx, ty + pac.wanted.dy)) {
      pac.dir = { dx: pac.wanted.dx, dy: pac.wanted.dy };
    } else if (!canMove(grid, tx + pac.dir.dx, ty + pac.dir.dy)) {
      // current direction blocked -> stop
      pac.dir = { dx: 0, dy: 0 };
    }
  }
  let nx = pac.x + pac.dir.dx * pac.speed;
  let ny = pac.y + pac.dir.dy * pac.speed;
  const WW = W * TILE;
  if (nx < 0) nx += WW;                 // wrap tunnel left -> right
  if (nx >= WW) nx -= WW;
  pac.x = nx;
  pac.y = ny;
}

// --- Ghost movement + AI ---
function chooseToward(g, grid, home) {
  const tx = Math.floor(g.x / TILE);
  const ty = Math.floor(g.y / TILE);
  const hx = home.x / TILE;
  const hy = home.y / TILE;
  let best = null;
  let bestDist = Infinity;
  for (let i = 0; i < DIRS.length; i++) {
    const d = DIRS[i];
    if (d.dx === -g.dir.dx && d.dy === -g.dir.dy) continue; // never reverse
    if (!canMove(grid, tx + d.dx, ty + d.dy)) continue;
    const cx = tx + d.dx;
    const cy = ty + d.dy;
    const dist = (cx - hx) * (cx - hx) + (cy - hy) * (cy - hy);
    if (dist < bestDist) {
      bestDist = dist;
      best = d;
    }
  }
  if (best) {
    g.dir = best;
  } else {
    g.dir = reverse(g.dir);
  }
}

function moveGhost(g, pac, grid) {
  if (!g.active) return; // waiting in house or sitting at home after respawn

  const tx = Math.floor(g.x / TILE);
  const ty = Math.floor(g.y / TILE);
  if (g.x % TILE === 0 && g.y % TILE === 0) {
    if (g.mode === 'eaten') {
      chooseToward(g, grid, g.spawn); // head home
    } else {
      // legal directions, excluding the reverse of the current one
      let opts = [];
      for (let i = 0; i < DIRS.length; i++) {
        const d = DIRS[i];
        if (d.dx === -g.dir.dx && d.dy === -g.dir.dy) continue;
        if (canMove(grid, tx + d.dx, ty + d.dy)) opts.push(d);
      }
      if (opts.length === 0) {
        g.dir = reverse(g.dir);
      } else {
        // pick the direction minimizing (or, when frightened, maximizing)
        // Euclidean distance to Pac-Man.
        let best = opts[0];
        for (let i = 1; i < opts.length; i++) {
          const cand = opts[i];
          const bx = tx + best.dx;
          const by = ty + best.dy;
          const cx = tx + cand.dx;
          const cy = ty + cand.dy;
          const dBest = (bx * TILE - pac.x) * (bx * TILE - pac.x) + (by * TILE - pac.y) * (by * TILE - pac.y);
          const dCand = (cx * TILE - pac.x) * (cx * TILE - pac.x) + (cy * TILE - pac.y) * (cy * TILE - pac.y);
          if (g.mode === 'frightened') {
            if (dCand > dBest) best = cand;
          } else {
            if (dCand < dBest) best = cand;
          }
        }
        g.dir = best;
      }
    }
  }

  // Frightened ghosts move at speed 1, everything else at speed 2.
  g.speed = (g.mode === 'frightened') ? 1 : 2;
  g.x += g.dir.dx * g.speed;
  g.y += g.dir.dy * g.speed;
}

// --- Ghost state machine (timer transitions) ---
function updateGhosts(state) {
  const t = state.time;
  for (let i = 0; i < state.ghosts.length; i++) {
    const g = state.ghosts[i];
    if (g.mode === 'waiting' && t >= g.releaseAt) {
      g.mode = 'normal';
      g.active = true;
    } else if (g.mode === 'frightened' && t >= g.frightenedUntil) {
      g.mode = 'normal';
      g.frightened = false;
      g.active = true;
      g.speed = 2;
    } else if (g.mode === 'eaten' && t >= g.respawnAt) {
      // back at home after the deadline; not frightened, sits until re-released
      g.mode = 'normal';
      g.frightened = false;
      g.active = false;
    }
  }
}

// --- Eating + collisions ---
function eatUnderPac(pac, grid, state) {
  const tx = Math.floor(pac.x / TILE);
  const ty = Math.floor(pac.y / TILE);
  if (ty < 0 || ty >= H || tx < 0 || tx >= W) return;
  const c = grid[ty][tx];
  if (c === '.') {
    grid[ty][tx] = ' ';
    state.score += 10;
    state.dots -= 1;
  } else if (c === 'O') {
    grid[ty][tx] = ' ';
    state.score += 50;
    state.dots -= 1;
    // all running ghosts become frightened for 6 seconds
    for (let i = 0; i < state.ghosts.length; i++) {
      const g = state.ghosts[i];
      if (g.active && g.mode === 'normal') {
        g.mode = 'frightened';
        g.frightened = true;
        g.speed = 1;
        g.frightenedUntil = state.time + 6000;
      }
    }
  }
}

function sameTile(a, b) {
  return Math.abs(a.x - b.x) < TILE && Math.abs(a.y - b.y) < TILE;
}

function resetPositions(state) {
  state.pac.x = state.pacSpawn.x;
  state.pac.y = state.pacSpawn.y;
  state.pac.dir = { dx: 1, dy: 0 };
  for (let i = 0; i < state.ghosts.length; i++) {
    const g = state.ghosts[i];
    g.mode = 'waiting';
    g.active = false;
    g.frightened = false;
    g.frightenedUntil = 0;
    g.respawnAt = 0;
    g.releaseAt = i * 1000;
    g.x = g.spawn.x;
    g.y = g.spawn.y;
  }
}

function handleCollisions(state) {
  const pac = state.pac;
  for (let i = 0; i < state.ghosts.length; i++) {
    const g = state.ghosts[i];
    if (!sameTile(pac, g)) continue;

    if (g.mode === 'frightened') {
      // eaten: ghost dies, score +200, respawn at home after 5s, normal again
      state.score += 200;
      g.mode = 'eaten';
      g.active = false;
      g.frightened = false;
      g.x = g.spawn.x;
      g.y = g.spawn.y;
      g.respawnAt = state.time + 5000;
      return;
    } else if (g.mode === 'normal' && g.active) {
      // normal ghost: lose a life, reset positions, keep score/dots
      state.lives -= 1;
      resetPositions(state);
      if (state.lives <= 0) {
        state.mode = 'gameover';
      }
      return;
    }
    // 'waiting' and 'eaten' ghosts never cause a death
  }
}

function tick(state, dtMs) {
  if (state.mode !== 'playing') return state; // gameover / win: no further updates

  state.time += dtMs;

  movePac(state.pac, state.grid);
  eatUnderPac(state.pac, state.grid, state);
  updateGhosts(state);

  for (let i = 0; i < state.ghosts.length; i++) {
    moveGhost(state.ghosts[i], state.pac, state.grid);
  }

  handleCollisions(state);

  if (state.dots <= 0) state.mode = 'win';

  return state;
}

// ---------------------------------------------------------------------------
// Browser-only rendering + input. Never runs under Node.
// ---------------------------------------------------------------------------
if (typeof document !== 'undefined') {
  const canvas = document.getElementById('game');
  const ctx = canvas.getContext('2d');

  let state = newGame();
  let lastTime = 0;

  function playBeep(freq, durMs) {
    if (!state.soundOn) return; // produce no audio object at all when sound off
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      const ac = new AC();
      const osc = ac.createOscillator();
      const gain = ac.createGain();
      osc.frequency.value = freq;
      gain.gain.value = 0.1;
      osc.connect(gain);
      gain.connect(ac.destination);
      osc.start();
      osc.stop(ac.currentTime + durMs / 1000);
    } catch (e) {
      // ignore audio failures
    }
  }

  window.addEventListener('keydown', function (e) {
    if (e.key === 'ArrowUp') { state.pac.wanted = { dx: 0, dy: -1 }; e.preventDefault(); }
    else if (e.key === 'ArrowDown') { state.pac.wanted = { dx: 0, dy: 1 }; e.preventDefault(); }
    else if (e.key === 'ArrowLeft') { state.pac.wanted = { dx: -1, dy: 0 }; e.preventDefault(); }
    else if (e.key === 'ArrowRight') { state.pac.wanted = { dx: 1, dy: 0 }; e.preventDefault(); }
    else if (e.key === 's' || e.key === 'S') {
      state.soundOn = !state.soundOn;
      playBeep(state.soundOn ? 440 : 220, 100);
    } else if (state.mode === 'gameover' && e.key) {
      // restart on any key after game over
      state = newGame();
    }
  }, false);

  function wrapPixel(v) {
    return ((v % CW) + CW) % CW;
  }

  function draw(state, ctx) {
    ctx.fillStyle = '#000';
    ctx.fillRect(0, 0, CW, CH);

    // walls, dots, pills
    for (let y = 0; y < H; y++) {
      for (let x = 0; x < W; x++) {
        const c = state.grid[y][x];
        const px = x * TILE;
        const py = y * TILE;
        if (c === '#') {
          ctx.fillStyle = '#1c1cff';
          ctx.fillRect(px + 2, py + 2, TILE - 4, TILE - 4);
        } else if (c === '.') {
          ctx.fillStyle = '#ffffaa';
          ctx.beginPath();
          ctx.arc(px + TILE / 2, py + TILE / 2, 3, 0, Math.PI * 2);
          ctx.fill();
        } else if (c === 'O') {
          ctx.fillStyle = '#ffff55';
          ctx.beginPath();
          ctx.arc(px + TILE / 2, py + TILE / 2, 8, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }

    drawPac(ctx, state.pac);

    for (let i = 0; i < state.ghosts.length; i++) {
      drawGhost(ctx, state.ghosts[i]);
    }

    // HUD
    ctx.fillStyle = '#fff';
    ctx.font = '14px monospace';
    ctx.fillText('Score: ' + state.score, 4, CH - 6);
    ctx.fillText('Lives: ' + state.lives, CW - 80, CH - 6);
    if (state.mode === 'gameover') {
      ctx.fillStyle = '#ff3030';
      ctx.font = '24px monospace';
      ctx.fillText('GAME OVER', CW / 2 - 70, CH / 2);
    } else if (state.mode === 'win') {
      ctx.fillStyle = '#30ff30';
      ctx.font = '24px monospace';
      ctx.fillText('YOU WIN', CW / 2 - 55, CH / 2);
    }
  }

  function mouthFor(dir) {
    switch (dir.dx) { case 1: return 0.15; case -1: return Math.PI - 0.15; default: return Math.PI / 2; }
  }

  function drawPac(ctx, pac) {
    const rx = wrapPixel(pac.x);
    const cx = rx + TILE / 2;
    const cy = pac.y + TILE / 2;
    const mouth = mouthFor(pac.dir);
    const open = 0.22 + 0.06 * (Math.sin(state.time / 90) + 1);
    ctx.fillStyle = '#ffff00';
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.arc(cx, cy, TILE / 2 - 2, mouth * Math.PI + open * Math.PI, mouth * Math.PI + (2 - open) * Math.PI);
    ctx.fill();
  }

  function drawGhost(ctx, g) {
    const cx = wrapPixel(g.x) + TILE / 2;
    const cy = g.y + TILE / 2;
    const blue = (g.mode === 'frightened');
    ctx.fillStyle = blue ? '#2121ff' : '#ff1010';
    ctx.beginPath();
    ctx.arc(cx, cy - 3, TILE / 2 - 4, Math.PI, 0);
    ctx.rect(cx - (TILE / 2 - 4), cy - 3, (TILE - 8), TILE / 2 - 1);
    ctx.fill();
    ctx.fillStyle = '#fff';
    ctx.beginPath();
    ctx.arc(cx - 4, cy - 5, 3, 0, Math.PI * 2);
    ctx.arc(cx + 4, cy - 5, 3, 0, Math.PI * 2);
    ctx.fill();
  }

  function frame(now) {
    if (lastTime === 0) lastTime = now;
    const dt = now - lastTime;
    lastTime = now;
    tick(state, dt);
    draw(state, ctx);
    requestAnimationFrame(frame);
  }

  requestAnimationFrame(frame);
}

if (typeof module !== 'undefined') module.exports = { MAZE, tick, newGame, canMove };
