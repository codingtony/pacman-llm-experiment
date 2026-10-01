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

const COLS = 19;
const ROWS = 21;
const TILE = 24;
const HOUSE_X = 9;
const HOUSE_Y = 8;

function canMove(grid, tileX, tileY) {
  const w = grid[0].length;
  const wrappedX = ((tileX % w) + w) % w;
  if (tileY < 0 || tileY >= grid.length) return false;
  return grid[tileY][wrappedX] !== '#';
}

function euclidean(x1, y1, x2, y2) {
  return Math.sqrt((x1 - x2) * (x1 - x2) + (y1 - y2) * (y1 - y2));
}

function findSpawns() {
  let pacStart = null;
  const ghostSpawns = [];
  for (let r = 0; r < MAZE.length; r++) {
    for (let c = 0; c < MAZE[r].length; c++) {
      if (MAZE[r][c] === 'P') pacStart = { x: c * TILE, y: r * TILE };
      if (MAZE[r][c] === '=') ghostSpawns.push({ x: c * TILE, y: r * TILE });
    }
  }
  return { pacStart, ghostSpawns };
}

function newGame() {
  const grid = [];
  let dots = 0;
  const { pacStart, ghostSpawns } = findSpawns();

  for (let r = 0; r < MAZE.length; r++) {
    const row = [];
    for (let c = 0; c < MAZE[r].length; c++) {
      const ch = MAZE[r][c];
      row.push(ch);
      if (ch === '.' || ch === 'O') dots++;
    }
    grid.push(row);
  }

  const ghostColors = ['#ff0000', '#ffb8ff', '#00ffff', '#ffb852'];
  const ghosts = [];
  for (let i = 0; i < 4; i++) {
    const spawn = ghostSpawns[0];
    ghosts.push({
      x: spawn.x,
      y: spawn.y,
      dx: 0,
      dy: -1,
      speed: 2,
      color: ghostColors[i],
      state: 'house',
      releaseTimer: i * 1000,
    });
  }

  return {
    grid,
    pac: {
      x: pacStart.x,
      y: pacStart.y,
      dx: 0,
      dy: 0,
      wantedDx: 0,
      wantedDy: -1,
      speed: 2,
    },
    ghosts,
    score: 0,
    lives: 3,
    dots,
    mode: 'playing',
    frightenedTimer: 0,
    gameTimer: 0,
    deadGhostTimers: [0, 0, 0, 0],
    soundOn: false,
    won: false,
  };
}

function moveEntity(state, entity, dtMs) {
  if (entity.state === 'house') return;

  const speed = entity.state === 'frightened' ? 1 : entity.speed;
  entity.x += entity.dx * speed;
  entity.y += entity.dy * speed;

  // Tunnel wrap
  const tileX = Math.round(entity.x / TILE);
  const tileY = Math.round(entity.y / TILE);
  if (tileX < 0) { entity.x = (COLS - 1) * TILE; entity.y = tileY * TILE; }
  if (tileX >= COLS) { entity.x = 0; entity.y = tileY * TILE; }

  // Check tile center
  const atCenter = (entity.x % TILE === 0) && (entity.y % TILE === 0);
  if (atCenter) {
    const tcx = ((tileX % COLS) + COLS) % COLS;
    const tcy = ((tileY % ROWS) + ROWS) % ROWS;

    if (entity === state.pac) {
      const nwx = tcx + entity.wantedDx;
      const nwy = tcy + entity.wantedDy;
      if (canMove(state.grid, nwx, nwy)) {
        entity.dx = entity.wantedDx;
        entity.dy = entity.wantedDy;
      } else if (!canMove(state.grid, tcx + entity.dx, tcy + entity.dy)) {
        entity.dx = 0;
        entity.dy = 0;
      }
    } else {
      // Ghost AI
      const dirs = [
        { dx: 0, dy: -1 },
        { dx: 1, dy: 0 },
        { dx: 0, dy: 1 },
        { dx: -1, dy: 0 },
      ];
      const reverseDx = -entity.dx;
      const reverseDy = -entity.dy;

      let validDirs = [];
      for (const d of dirs) {
        if (d.dx === reverseDx && d.dy === reverseDy) continue;
        if (canMove(state.grid, tcx + d.dx, tcy + d.dy)) {
          validDirs.push(d);
        }
      }

      if (validDirs.length === 0) {
        if (canMove(state.grid, tcx + reverseDx, tcy + reverseDy)) {
          entity.dx = reverseDx;
          entity.dy = reverseDy;
        }
      } else {
        const pacTileX = Math.round(state.pac.x / TILE);
        const pacTileY = Math.round(state.pac.y / TILE);

        if (entity.state === 'dead') {
          let best = null;
          let bestDist = Infinity;
          for (const d of validDirs) {
            const nx = tcx + d.dx;
            const ny = tcy + d.dy;
            const dist = euclidean(nx, ny, HOUSE_X, HOUSE_Y);
            if (dist < bestDist) { bestDist = dist; best = d; }
          }
          entity.dx = best.dx;
          entity.dy = best.dy;
        } else if (entity.state === 'frightened') {
          let best = null;
          let bestDist = -Infinity;
          for (const d of validDirs) {
            const nx = tcx + d.dx;
            const ny = tcy + d.dy;
            const dist = euclidean(nx, ny, pacTileX, pacTileY);
            if (dist > bestDist) { bestDist = dist; best = d; }
          }
          entity.dx = best.dx;
          entity.dy = best.dy;
        } else {
          let best = null;
          let bestDist = Infinity;
          for (const d of validDirs) {
            const nx = tcx + d.dx;
            const ny = tcy + d.dy;
            const dist = euclidean(nx, ny, pacTileX, pacTileY);
            if (dist < bestDist) { bestDist = dist; best = d; }
          }
          entity.dx = best.dx;
          entity.dy = best.dy;
        }
      }
    }
  }
}

function eatDot(state) {
  const pac = state.pac;
  const tileX = Math.round(pac.x / TILE);
  const tileY = Math.round(pac.y / TILE);
  const wrappedX = ((tileX % COLS) + COLS) % COLS;

  if (tileY < 0 || tileY >= state.grid.length) return;
  if (wrappedX < 0 || wrappedX >= state.grid[0].length) return;
  const ch = state.grid[tileY][wrappedX];
  if (ch === '.') {
    state.grid[tileY][wrappedX] = ' ';
    state.score += 10;
    state.dots--;
  } else if (ch === 'O') {
    state.grid[tileY][wrappedX] = ' ';
    state.score += 50;
    state.dots--;
    state.mode = 'frightened';
    state.frightenedTimer = 6000;
    for (const g of state.ghosts) {
      if (g.state === 'normal') g.state = 'frightened';
    }
  }

  if (state.dots <= 0) {
    state.mode = 'win';
    state.won = true;
  }
}

function resetPositions(state) {
  const { pacStart, ghostSpawns } = findSpawns();
  const spawn = ghostSpawns[0];
  state.pac.x = pacStart.x;
  state.pac.y = pacStart.y;
  state.pac.dx = 0;
  state.pac.dy = 0;
  state.pac.wantedDx = 0;
  state.pac.wantedDy = -1;
  for (const g of state.ghosts) {
    g.x = spawn.x;
    g.y = spawn.y;
    g.state = 'house';
    g.dx = 0;
    g.dy = -1;
  }
}

function checkCollisions(state) {
  const pac = state.pac;
  for (let i = 0; i < state.ghosts.length; i++) {
    const g = state.ghosts[i];
    if (g.state === 'house') continue;
    if (g.state === 'dead') continue;

    if (Math.abs(pac.x - g.x) < TILE && Math.abs(pac.y - g.y) < TILE) {
      if (g.state === 'frightened') {
        state.score += 200;
        g.state = 'dead';
        state.deadGhostTimers[i] = 0;
      } else {
        state.lives--;
        if (state.lives <= 0) {
          state.mode = 'gameover';
          return;
        }
        resetPositions(state);
        return;
      }
    }
  }
}

function tick(state, dtMs) {
  if (state.mode === 'gameover' || state.mode === 'win') return;

  state.gameTimer += dtMs;

  // Release ghosts
  for (let i = 0; i < state.ghosts.length; i++) {
    const g = state.ghosts[i];
    if (g.state === 'house' && state.gameTimer >= g.releaseTimer) {
      g.state = 'normal';
      g.dx = 0;
      g.dy = -1;
    }
  }

  // Move Pac-Man
  moveEntity(state, state.pac, dtMs);

  // Move ghosts
  for (let i = 0; i < state.ghosts.length; i++) {
    moveEntity(state, state.ghosts[i], dtMs);
  }

  // Eat dots
  eatDot(state);

  // Update frightened timer
  if (state.mode === 'frightened') {
    state.frightenedTimer -= dtMs;
    if (state.frightenedTimer <= 0) {
      state.mode = 'playing';
      for (const g of state.ghosts) {
        if (g.state === 'frightened') g.state = 'normal';
      }
    }
  }

  // Update dead ghost timers
  for (let i = 0; i < state.ghosts.length; i++) {
    if (state.ghosts[i].state === 'dead') {
      state.deadGhostTimers[i] += dtMs;
      if (state.deadGhostTimers[i] >= 5000) {
        state.ghosts[i].state = 'normal';
        state.ghosts[i].x = HOUSE_X * TILE;
        state.ghosts[i].y = HOUSE_Y * TILE;
        state.ghosts[i].dx = 0;
        state.ghosts[i].dy = -1;
        state.deadGhostTimers[i] = 0;
      }
    }
  }

  // Check collisions
  checkCollisions(state);
}

function draw(state, ctx) {
  const w = COLS * TILE;
  const h = ROWS * TILE;
  ctx.fillStyle = '#000';
  ctx.fillRect(0, 0, w, h);

  // Draw maze
  for (let r = 0; r < ROWS; r++) {
    for (let c = 0; c < COLS; c++) {
      const ch = state.grid[r][c];
      const x = c * TILE;
      const y = r * TILE;

      if (ch === '#') {
        ctx.fillStyle = '#2121de';
        ctx.fillRect(x, y, TILE, TILE);
      } else if (ch === '.') {
        ctx.fillStyle = '#fff';
        ctx.beginPath();
        ctx.arc(x + TILE / 2, y + TILE / 2, 2, 0, Math.PI * 2);
        ctx.fill();
      } else if (ch === 'O') {
        ctx.fillStyle = '#fff';
        ctx.beginPath();
        ctx.arc(x + TILE / 2, y + TILE / 2, 6, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  // Draw Pac-Man
  const pac = state.pac;
  const pacX = pac.x + TILE / 2;
  const pacY = pac.y + TILE / 2;
  ctx.fillStyle = '#ffff00';
  ctx.beginPath();
  const mouthAngle = 0.3 * Math.abs(Math.sin(state.gameTimer / 100)) + 0.05;
  let startAngle = mouthAngle * Math.PI;
  let endAngle = (2 - mouthAngle) * Math.PI;
  if (pac.dx === 1) { /* default */ }
  else if (pac.dx === -1) { startAngle += Math.PI; endAngle += Math.PI; }
  else if (pac.dy === -1) { startAngle -= Math.PI / 2; endAngle -= Math.PI / 2; }
  else if (pac.dy === 1) { startAngle += Math.PI / 2; endAngle += Math.PI / 2; }
  ctx.arc(pacX, pacY, TILE / 2 - 2, startAngle, endAngle);
  ctx.fill();

  // Draw ghosts
  for (const g of state.ghosts) {
    if (g.state === 'house') continue;
    const gx = g.x + TILE / 2;
    const gy = g.y + TILE / 2;

    if (g.state === 'dead') {
      ctx.fillStyle = '#fff';
      ctx.beginPath();
      ctx.arc(gx - 4, gy - 2, 3, 0, Math.PI * 2);
      ctx.arc(gx + 4, gy - 2, 3, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#00f';
      ctx.beginPath();
      ctx.arc(gx - 3, gy - 2, 1.5, 0, Math.PI * 2);
      ctx.arc(gx + 5, gy - 2, 1.5, 0, Math.PI * 2);
      ctx.fill();
    } else if (g.state === 'frightened') {
      ctx.fillStyle = '#2121de';
      ctx.beginPath();
      ctx.arc(gx, gy - 3, TILE / 2 - 2, Math.PI, 0);
      ctx.lineTo(gx + TILE / 2 - 2, gy + TILE / 2 - 2);
      for (let i = 0; i < 3; i++) {
        const bx = gx + TILE / 2 - 2 - (i + 1) * ((TILE - 4) / 3);
        const by = gy + TILE / 2 - 2 + ((i % 2 === 0) ? -4 : 0);
        ctx.lineTo(bx, by);
      }
      ctx.lineTo(gx - TILE / 2 + 2, gy + TILE / 2 - 2);
      ctx.fill();
      ctx.fillStyle = '#fff';
      ctx.beginPath();
      ctx.arc(gx - 4, gy - 3, 3, 0, Math.PI * 2);
      ctx.arc(gx + 4, gy - 3, 3, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#f00';
      ctx.beginPath();
      ctx.arc(gx - 3, gy - 3, 1.5, 0, Math.PI * 2);
      ctx.arc(gx + 5, gy - 3, 1.5, 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.fillStyle = g.color;
      ctx.beginPath();
      ctx.arc(gx, gy - 3, TILE / 2 - 2, Math.PI, 0);
      ctx.lineTo(gx + TILE / 2 - 2, gy + TILE / 2 - 2);
      for (let i = 0; i < 3; i++) {
        const bx = gx + TILE / 2 - 2 - (i + 1) * ((TILE - 4) / 3);
        const by = gy + TILE / 2 - 2 + ((i % 2 === 0) ? -4 : 0);
        ctx.lineTo(bx, by);
      }
      ctx.lineTo(gx - TILE / 2 + 2, gy + TILE / 2 - 2);
      ctx.fill();
      ctx.fillStyle = '#fff';
      ctx.beginPath();
      ctx.arc(gx - 4, gy - 3, 3, 0, Math.PI * 2);
      ctx.arc(gx + 4, gy - 3, 3, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#00f';
      ctx.beginPath();
      ctx.arc(gx - 3, gy - 3, 1.5, 0, Math.PI * 2);
      ctx.arc(gx + 5, gy - 3, 1.5, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // Draw score and lives
  ctx.fillStyle = '#fff';
  ctx.font = '14px sans-serif';
  ctx.fillText('Score: ' + state.score, 10, 20);
  ctx.fillText('Lives: ' + state.lives, w - 100, 20);

  if (state.mode === 'gameover') {
    ctx.fillStyle = '#f00';
    ctx.font = '24px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('GAME OVER', w / 2, h / 2);
    ctx.textAlign = 'left';
  } else if (state.mode === 'win') {
    ctx.fillStyle = '#0f0';
    ctx.font = '24px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('YOU WIN', w / 2, h / 2);
    ctx.textAlign = 'left';
  }
}

if (typeof document !== 'undefined') {
  const canvas = document.getElementById('game');
  const ctx = canvas.getContext('2d');
  canvas.width = COLS * TILE;
  canvas.height = ROWS * TILE;

  const state = newGame();
  let lastTime = 0;

  function gameLoop(timestamp) {
    const dt = timestamp - lastTime;
    lastTime = timestamp;
    tick(state, dt);
    draw(state, ctx);
    requestAnimationFrame(gameLoop);
  }

  requestAnimationFrame(gameLoop);

  document.addEventListener('keydown', (e) => {
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.key)) {
      e.preventDefault();
    }
    if (e.key === 'ArrowUp') { state.pac.wantedDx = 0; state.pac.wantedDy = -1; }
    if (e.key === 'ArrowDown') { state.pac.wantedDx = 0; state.pac.wantedDy = 1; }
    if (e.key === 'ArrowLeft') { state.pac.wantedDx = -1; state.pac.wantedDy = 0; }
    if (e.key === 'ArrowRight') { state.pac.wantedDx = 1; state.pac.wantedDy = 0; }
    if (e.key === 's' || e.key === 'S') {
      state.soundOn = !state.soundOn;
    }
  });
}

if (typeof module !== 'undefined') module.exports = { MAZE, tick, newGame, draw, canMove, euclidean, findSpawns, resetPositions };
