const path = require('path');
const { MAZE, WIDTH, HEIGHT, TILE, tick, newGame, canMove } = require(path.join(__dirname, '..', 'public', 'game.js'));

let fail = 0;
function check(name, cond) {
  console.log((cond ? 'ok   ' : 'FAIL ') + name);
  if (!cond) fail++;
}

// 1. All MAZE rows equal length; exactly one P; at least one '='
(function testMazeShape() {
  let equalLengths = true;
  for (let i = 0; i < MAZE.length; i++) {
    if (MAZE[i].length !== MAZE[0].length) equalLengths = false;
  }
  check('all MAZE rows equal length', equalLengths);

  let pCount = 0;
  let eqCount = 0;
  for (let y = 0; y < MAZE.length; y++) {
    for (let x = 0; x < MAZE[y].length; x++) {
      if (MAZE[y][x] === 'P') pCount++;
      if (MAZE[y][x] === '=') eqCount++;
    }
  }
  check('exactly one P', pCount === 1);
  check('at least one =', eqCount >= 1);
})();

// 2. BFS reachability from pac spawn covers every dot/pill tile
(function testReachability() {
  const state = newGame();
  const startX = state.pac.x / TILE;
  const startY = state.pac.y / TILE;
  const visited = [];
  for (let y = 0; y < HEIGHT; y++) visited.push(new Array(WIDTH).fill(false));

  const queue = [];
  queue.push({ x: startX, y: startY });
  visited[startY][startX] = true;
  let head = 0;
  let reachedDots = 0;
  const dirs = [
    { dx: 0, dy: -1 },
    { dx: 0, dy: 1 },
    { dx: -1, dy: 0 },
    { dx: 1, dy: 0 },
  ];
  while (head < queue.length) {
    const cur = queue[head];
    head++;
    const ch = state.grid[cur.y][cur.x];
    if (ch === '.' || ch === 'O') reachedDots++;
    for (let i = 0; i < dirs.length; i++) {
      const nx = ((cur.x + dirs[i].dx) % WIDTH + WIDTH) % WIDTH;
      const ny = cur.y + dirs[i].dy;
      if (ny < 0 || ny >= HEIGHT) continue;
      if (!canMove(state.grid, nx, ny)) continue;
      if (visited[ny][nx]) continue;
      visited[ny][nx] = true;
      queue.push({ x: nx, y: ny });
    }
  }
  check('every dot/pill tile reachable from spawn (BFS)', reachedDots === state.dots);
})();

// 3. Pac-Man cannot walk into a wall
(function testWallBlock() {
  const state = newGame();
  // find an open tile with a wall directly to its right
  let found = null;
  for (let y = 0; y < HEIGHT && !found; y++) {
    for (let x = 0; x < WIDTH && !found; x++) {
      if (state.grid[y][x] !== '#' && state.grid[y][(x + 1) % WIDTH] === '#') {
        found = { x, y };
      }
    }
  }
  check('found open tile beside a wall', !!found);
  state.pac.x = found.x * TILE;
  state.pac.y = found.y * TILE;
  state.pac.dx = 0;
  state.pac.dy = 0;
  state.pac.wantedDx = 1;
  state.pac.wantedDy = 0;
  const before = { x: state.pac.x, y: state.pac.y };
  tick(state, 16);
  check('pac position unchanged when walking into wall', state.pac.x === before.x && state.pac.y === before.y);
})();

// 4. Eating a dot increments score by 10 and decrements remaining-dot count
(function testEatDot() {
  const state = newGame();
  let dotTile = null;
  for (let y = 0; y < HEIGHT && !dotTile; y++) {
    for (let x = 0; x < WIDTH && !dotTile; x++) {
      if (state.grid[y][x] === '.') dotTile = { x, y };
    }
  }
  state.pac.x = dotTile.x * TILE;
  state.pac.y = dotTile.y * TILE;
  state.pac.dx = 0;
  state.pac.dy = 0;
  state.pac.wantedDx = 0;
  state.pac.wantedDy = 0;
  const scoreBefore = state.score;
  const dotsBefore = state.dots;
  tick(state, 16);
  check('score increases by 10 after eating a dot', state.score === scoreBefore + 10);
  check('dot count decrements after eating a dot', state.dots === dotsBefore - 1);
})();

// 5. Eating a power pill sets frightened mode; ghost collision during it kills the ghost, no life lost
(function testPowerPillAndFrightenedKill() {
  const state = newGame();
  let pillTile = null;
  for (let y = 0; y < HEIGHT && !pillTile; y++) {
    for (let x = 0; x < WIDTH && !pillTile; x++) {
      if (state.grid[y][x] === 'O') pillTile = { x, y };
    }
  }
  state.pac.x = pillTile.x * TILE;
  state.pac.y = pillTile.y * TILE;
  state.pac.dx = 0;
  state.pac.dy = 0;
  state.pac.wantedDx = 0;
  state.pac.wantedDy = 0;
  state.ghosts.forEach((g) => {
    g.released = false;
    g.x = pillTile.x * TILE + WIDTH * TILE; // far away initially (out of range, but wrapped)
  });
  tick(state, 16);
  check('frightened timer set after eating a power pill', state.frightTimer > 0);

  const livesBefore = state.lives;
  const scoreAfterPill = state.score;
  const g = state.ghosts[0];
  g.released = true;
  g.dead = false;
  g.frightened = true;
  g.x = state.pac.x;
  g.y = state.pac.y;
  g.dx = 0;
  g.dy = 0;
  tick(state, 16);
  check('ghost dies when hit while frightened', g.dead === true);
  check('score increases by 200 for eating a frightened ghost', state.score === scoreAfterPill + 200);
  check('no life lost when eating a frightened ghost', state.lives === livesBefore);
})();

// 6. Collision with a normal ghost decrements lives and resets positions
(function testNormalGhostCollision() {
  const state = newGame();
  const livesBefore = state.lives;
  const g = state.ghosts[0];
  g.released = true;
  g.dead = false;
  g.frightened = false;
  g.x = state.pac.x;
  g.y = state.pac.y;
  // move pac away from spawn first so reset is observable
  state.pac.x = (state.pac.x + TILE * 2) % (WIDTH * TILE);
  g.x = state.pac.x;
  g.y = state.pac.y;
  tick(state, 16);
  check('lives decrement on normal ghost collision', state.lives === livesBefore - 1);
  check('pac position reset to spawn after normal ghost collision', state.pac.x === state.pacSpawn.x && state.pac.y === state.pacSpawn.y);
  check('ghost position reset to spawn after normal ghost collision', g.x === g.spawnX && g.y === g.spawnY);
})();

// 7. Lives reaching 0 sets mode 'gameover' and further ticks do not move Pac-Man
(function testGameOver() {
  const state = newGame();
  state.lives = 1;
  const g = state.ghosts[0];
  g.released = true;
  g.dead = false;
  g.frightened = false;
  g.x = state.pac.x;
  g.y = state.pac.y;
  tick(state, 16);
  check('mode is gameover when lives reach 0', state.mode === 'gameover');

  const posBefore = { x: state.pac.x, y: state.pac.y };
  state.pac.wantedDx = 1;
  state.pac.wantedDy = 0;
  state.pac.dx = 1;
  state.pac.dy = 0;
  tick(state, 16);
  check('further ticks do not move pac after game over', state.pac.x === posBefore.x && state.pac.y === posBefore.y);
})();

// 8. A dead ghost is back at its spawn and not frightened 5 seconds later
(function testGhostRespawn() {
  const state = newGame();
  const g = state.ghosts[0];
  g.released = true;
  g.dead = true;
  g.frightened = true;
  g.respawnTimer = 5000;
  g.x = g.spawnX + TILE * 3;
  g.y = g.spawnY;
  tick(state, 5000);
  check('dead ghost returns to spawn after 5 seconds', g.x === g.spawnX && g.y === g.spawnY);
  check('respawned ghost is not frightened', g.frightened === false);
  check('respawned ghost is not dead', g.dead === false);
})();

process.exit(fail ? 1 : 0);
