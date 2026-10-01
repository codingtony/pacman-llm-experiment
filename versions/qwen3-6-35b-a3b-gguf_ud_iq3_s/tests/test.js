const { MAZE, tick, newGame, canMove, euclidean, findSpawns, resetPositions } = require('../public/game.js');

let fail = 0;
function check(name, cond) {
  console.log((cond ? 'ok   ' : 'FAIL ') + name);
  if (!cond) fail++;
}

// Test 1: All MAZE rows have equal length; exactly one P and at least one =
check('maze rows equal length', MAZE.every(r => r.length === MAZE[0].length));
let pCount = 0, eqCount = 0;
for (const row of MAZE) {
  for (const ch of row) {
    if (ch === 'P') pCount++;
    if (ch === '=') eqCount++;
  }
}
check('exactly one P', pCount === 1);
check('at least one =', eqCount >= 1);

// Test 2: Every dot/pill tile is reachable from Pac-Man spawn (BFS, explicit queue, tunnel wrap on row 9)
{
  const grid = [];
  let dotCount = 0;
  let pacSX = 0, pacSY = 0;
  for (let r = 0; r < MAZE.length; r++) {
    const row = [];
    for (let c = 0; c < MAZE[r].length; c++) {
      const ch = MAZE[r][c];
      row.push(ch);
      if (ch === '.' || ch === 'O') dotCount++;
      if (ch === 'P') { pacSX = c; pacSY = r; }
    }
    grid.push(row);
  }
  const visited = [];
  const queue = [{ x: pacSX, y: pacSY }];
  visited.push(pacSX + ',' + pacSY);
  let count = 0;
  const dirs = [{ dx: 0, dy: -1 }, { dx: 1, dy: 0 }, { dx: 0, dy: 1 }, { dx: -1, dy: 0 }];
  while (queue.length > 0) {
    const cur = queue.shift();
    if (grid[cur.y][cur.x] === '.' || grid[cur.y][cur.x] === 'O') count++;
    for (const d of dirs) {
      let nx = cur.x + d.dx;
      let ny = cur.y + d.dy;
      // Honor tunnel wrap on row 9 only
      if (cur.y === 9 && (nx < 0 || nx >= MAZE[0].length)) {
        if (nx < 0) nx = MAZE[0].length - 1;
        if (nx >= MAZE[0].length) nx = 0;
      }
      if (ny < 0 || ny >= MAZE.length || nx < 0 || nx >= MAZE[0].length) continue;
      const key = nx + ',' + ny;
      if (!visited.includes(key) && grid[ny][nx] !== '#') {
        visited.push(key);
        queue.push({ x: nx, y: ny });
      }
    }
  }
  check('all dots reachable from P', count === dotCount);
}

// Test 3: Pac-Man cannot walk into a wall
{
  const state = newGame();
  // Find a wall tile and place Pac-Man beside it
  let wallX = -1, wallY = -1;
  for (let r = 0; r < MAZE.length; r++) {
    for (let c = 0; c < MAZE[r].length; c++) {
      if (MAZE[r][c] === '#') {
        const nx = ((c + 1) % 19 + 19) % 19;
        if (MAZE[r][nx] !== '#') {
          wallX = nx;
          wallY = r;
          break;
        }
      }
    }
    if (wallX >= 0) break;
  }
  if (wallX >= 0) {
    state.pac.x = wallX * 24;
    state.pac.y = wallY * 24;
    state.pac.dx = 0;
    state.pac.dy = 0;
    state.pac.wantedDx = -1; // Try to move left into the wall
    state.pac.wantedDy = 0;
    tick(state, 16);
    check('pacman blocked by wall', state.pac.x === wallX * 24 && state.pac.y === wallY * 24);
  } else {
    check('pacman blocked by wall', false);
  }
}

// Test 4: Eating a dot increments score by 10 and decrements dot count
{
  const state = newGame();
  // Place Pac-Man on a dot tile (4, 15) which is '.'
  state.pac.x = 4 * 24;
  state.pac.y = 15 * 24;
  state.pac.dx = 0;
  state.pac.dy = 0;
  const initialDots = state.dots;
  const initialScore = state.score;
  tick(state, 16);
  check('eat dot score +10', state.score === initialScore + 10);
  check('eat dot dots -1', state.dots === initialDots - 1);
}

// Test 5: Eating a power pill sets frightened mode; ghost collision kills ghost
{
  const state = newGame();
  // Move Pac-Man to a power pill at (1, 2)
  state.pac.x = 1 * 24;
  state.pac.y = 2 * 24;
  state.pac.wantedDx = 0;
  state.pac.wantedDy = 0;
  state.grid[2][1] = 'O';
  state.dots = state.dots + 1;
  tick(state, 16);
  check('power pill sets frightened', state.mode === 'frightened');

  // Place a frightened ghost on the same tile as Pac-Man
  state.ghosts[0].x = 1 * 24;
  state.ghosts[0].y = 2 * 24;
  state.ghosts[0].state = 'frightened';
  state.ghosts[0].dx = 0;
  state.ghosts[0].dy = 0;
  const scoreBefore = state.score;
  const livesBefore = state.lives;
  tick(state, 16);
  check('frightened ghost collision +200 score', state.score === scoreBefore + 200);
  check('frightened ghost killed, no life lost', state.lives === livesBefore);
}

// Test 6: Collision with a normal ghost decrements lives and resets positions
{
  const state = newGame();
  const { pacStart } = findSpawns();
  // Place Pac-Man and a normal ghost on the same tile
  state.pac.x = pacStart.x;
  state.pac.y = pacStart.y;
  state.ghosts[0].x = pacStart.x;
  state.ghosts[0].y = pacStart.y;
  state.ghosts[0].state = 'normal';
  state.ghosts[0].dx = 0;
  state.ghosts[0].dy = 0;
  const livesBefore = state.lives;
  tick(state, 16);
  check('normal ghost collision -1 life', state.lives === livesBefore - 1);
}

// Test 7: Lives reaching 0 sets mode === 'gameover', further ticks don't move Pac-Man
{
  const state = newGame();
  const { pacStart } = findSpawns();
  state.pac.x = pacStart.x;
  state.pac.y = pacStart.y;
  state.lives = 1;
  state.ghosts[0].x = pacStart.x;
  state.ghosts[0].y = pacStart.y;
  state.ghosts[0].state = 'normal';
  state.ghosts[0].dx = 0;
  state.ghosts[0].dy = 0;
  const pacXBefore = state.pac.x;
  tick(state, 16);
  check('gameover mode at 0 lives', state.mode === 'gameover');
  tick(state, 16);
  check('no movement in gameover', state.pac.x === pacXBefore);
}

// Test 8: A dead ghost is back at its spawn and not frightened 5 seconds later
{
  const state = newGame();
  const { pacStart } = findSpawns();
  // Move Pac-Man to a power pill at (1, 2)
  state.pac.x = 1 * 24;
  state.pac.y = 2 * 24;
  state.pac.wantedDx = 0;
  state.pac.wantedDy = 0;
  state.grid[2][1] = 'O';
  state.dots = state.dots + 1;
  tick(state, 16);
  check('power pill eaten', state.mode === 'frightened');

  // Place a frightened ghost on the same tile as Pac-Man
  state.ghosts[0].x = 1 * 24;
  state.ghosts[0].y = 2 * 24;
  state.ghosts[0].state = 'frightened';
  state.ghosts[0].dx = 0;
  state.ghosts[0].dy = 0;
  tick(state, 16);
  check('ghost killed by frightened pac', state.ghosts[0].state === 'dead');

  // Advance 5 seconds
  tick(state, 5000);
  const spawn = findSpawns().ghostSpawns[0];
  check('dead ghost back at spawn after 5s',
    state.ghosts[0].x === spawn.x && state.ghosts[0].y === spawn.y);
  check('dead ghost not frightened after 5s', state.ghosts[0].state !== 'frightened');
}

process.exit(fail ? 1 : 0);
