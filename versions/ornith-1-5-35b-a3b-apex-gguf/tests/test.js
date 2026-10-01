// Plain Node tests. No framework. Run with: node tests/test.js
const { MAZE, tick, newGame } = require('../public/game.js');

const TILE = 24;
let fail = 0;
function check(name, cond) {
  console.log((cond ? 'ok   ' : 'FAIL ') + name);
  if (!cond) fail++;
}

// 1. All MAZE rows equal length; exactly one P; at least one '='.
{
  const len = MAZE[0].length;
  const allSame = MAZE.every(function (r) { return r.length === len; });
  let p = 0, eq = 0;
  for (const r of MAZE) for (const c of r) {
    if (c === 'P') p++;
    if (c === '=') eq++;
  }
  check('all MAZE rows equal length', allSame);
  check('exactly one P', p === 1);
  check('at least one = (ghost house)', eq >= 1);
}

// 2. Every dot/pill tile reachable from Pac-Man spawn via non-wall tiles (with tunnel wrap).
{
  const grid = MAZE.map(function (r) { return r.split(''); });
  let sx = 0, sy = 0;
  let total = 0;
  for (let y = 0; y < grid.length; y++) {
    for (let x = 0; x < grid[y].length; x++) {
      const c = grid[y][x];
      if (c === 'P') { sx = x; sy = y; }
      if (c === '.' || c === 'O') total++;
    }
  }
  const seen = grid.map(function (row) { return row.map(function () { return false; }); });
  const queue = [[sx, sy]];
  seen[sy][sx] = true;
  let reached = 0;
  const DIRS = [[0, -1], [0, 1], [-1, 0], [1, 0]];
  while (queue.length) {
    const cur = queue.shift();
    const x = cur[0], y = cur[1];
    if (grid[y][x] === '.' || grid[y][x] === 'O') reached++;
    for (let i = 0; i < DIRS.length; i++) {
      const dx = DIRS[i][0], dy = DIRS[i][1];
      const nx = ((x + dx) % grid[0].length + grid[0].length) % grid[0].length; // wrap x
      const ny = y + dy;
      if (ny < 0 || ny >= grid.length) continue;
      if (grid[ny][nx] === '#') continue;
      if (!seen[ny][nx]) { seen[ny][nx] = true; queue.push([nx, ny]); }
    }
  }
  check('all dots/pills reachable from spawn', reached === total);
}

// 3. Pac-Man cannot walk into a wall: place beside wall, feed that dir, tick -> unchanged.
{
  const s = newGame();
  s.pac.x = 1 * TILE; s.pac.y = 1 * TILE;   // tile (1,1); row 0 is all '#' (a wall)
  s.pac.dir = { dx: 0, dy: -1 }; s.pac.wanted = { dx: 0, dy: -1 };   // heading into the wall
  const bx = s.pac.x, by = s.pac.y;
  tick(s, 16);
  check('pac-man cannot walk into wall', s.pac.x === bx && s.pac.y === by);
}

// 4. Eating a dot: score +10, remaining-dot count decremented.
{
  const s = newGame();
  s.pac.x = 1 * TILE; s.pac.y = 1 * TILE;   // tile (1,1) is a dot
  s.pac.dir = { dx: 0, dy: 0 }; s.pac.wanted = { dx: 0, dy: 0 };
  const beforeScore = s.score;
  const beforeDots = s.dots;
  tick(s, 0);
  check('eating a dot: score +10', s.score === beforeScore + 10);
  check('eating a dot: dots decremented', s.dots === beforeDots - 1);
}

// 5. Eating a power pill frightens ghosts; ghost collision during fright = +200, no life lost.
{
  const s = newGame();
  // make ghosts "out" so the power pill actually frightens them
  s.ghosts.forEach(function (g) { g.mode = 'normal'; g.active = true; g.frightened = false; g.speed = 2; });
  s.pac.x = 1 * TILE; s.pac.y = 2 * TILE;   // tile (1,2) is a power pill
  s.pac.dir = { dx: 0, dy: 0 }; s.pac.wanted = { dx: 0, dy: 0 };
  tick(s, 0);
  check('power pill sets frightened mode', s.ghosts.every(function (g) { return g.mode === 'frightened' && g.frightened === true; }));

  const gh = s.ghosts[0];
  gh.mode = 'frightened'; gh.active = true; gh.frightened = true; gh.x = s.pac.x; gh.y = s.pac.y;
  const beforeLives = s.lives;
  const beforeScore = s.score;
  tick(s, 0);
  check('ghost eaten while frightened: score +200', s.score === beforeScore + 200);
  check('ghost eaten while frightened: no life lost', s.lives === beforeLives);
  check('ghost becomes eaten', s.ghosts[0].mode === 'eaten');
}

// 6. Collision with a normal ghost: lives decremented, positions reset.
{
  const s = newGame();
  const gh = s.ghosts[0];
  gh.mode = 'normal'; gh.active = true; gh.frightened = false; gh.speed = 2;
  gh.x = s.pac.x; gh.y = s.pac.y;   // ghost on Pac-Man
  const beforeLives = s.lives;
  tick(s, 0);
  check('normal ghost collision: life decremented', s.lives === beforeLives - 1);
  check('normal ghost collision: pac reset to spawn', s.pac.x === s.pacSpawn.x && s.pac.y === s.pacSpawn.y);
  check('normal ghost collision: ghost reset to house', gh.x === gh.spawn.x && gh.y === gh.spawn.y);
}

// 7. Lives reaching 0 -> mode gameover; further ticks do not move Pac-Man.
{
  const s = newGame();
  s.lives = 1;
  const gh = s.ghosts[0];
  gh.mode = 'normal'; gh.active = true; gh.x = s.pac.x; gh.y = s.pac.y;
  tick(s, 0);
  check('lives 0 -> gameover', s.mode === 'gameover');
  const px = s.pac.x, py = s.pac.y;
  tick(s, 1000);
  check('no pac movement after gameover', s.pac.x === px && s.pac.y === py);
}

// 8. A dead ghost is back at its spawn and not frightened 5 seconds later.
{
  const s = newGame();
  const gh = s.ghosts[0];
  // a ghost that has just been eaten: sits at its house spawn, awaiting respawn
  gh.mode = 'eaten';
  gh.active = false;
  gh.frightened = false;
  gh.x = gh.spawn.x;
  gh.y = gh.spawn.y;
  gh.respawnAt = s.time + 5000;
  const homeX = gh.spawn.x, homeY = gh.spawn.y;
  tick(s, 0);
  check('eaten ghost schedules respawn', s.ghosts[0].mode === 'eaten' && s.ghosts[0].respawnAt > 0);
  tick(s, 5000);
  const g2 = s.ghosts[0];
  check('dead ghost back at spawn', g2.x === homeX && g2.y === homeY);
  check('dead ghost not frightened 5s later', g2.mode !== 'frightened');
}

process.exit(fail ? 1 : 0);
