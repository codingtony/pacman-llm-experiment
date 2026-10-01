const game = require('../public/game.js');
const { MAZE, TILE, newGame, tick } = game;

let fail = 0;
function check(name, cond) { console.log((cond ? 'ok   ' : 'FAIL ') + name); if (!cond) fail++; }

// 1. maze shape
let sameLength = true;
let pCount = 0;
let eqCount = 0;
for (let y = 0; y < MAZE.length; y++) {
  if (MAZE[y].length !== MAZE[0].length) sameLength = false;
  for (let x = 0; x < MAZE[y].length; x++) {
    if (MAZE[y][x] === 'P') pCount++;
    if (MAZE[y][x] === '=') eqCount++;
  }
}
check('all maze rows have equal length', sameLength);
check('exactly one Pac-Man spawn', pCount === 1);
check('at least one ghost house tile', eqCount >= 1);

// 2. reachability of every dot via BFS with tunnel wrap
const cols = MAZE[0].length;
const rows = MAZE.length;
let start = null;
let dotTotal = 0;
for (let y = 0; y < rows; y++) {
  for (let x = 0; x < cols; x++) {
    const c = MAZE[y][x];
    if (c === 'P') start = { x: x, y: y };
    if (c === '.' || c === 'O') dotTotal++;
  }
}
const seen = [];
for (let y = 0; y < rows; y++) seen.push(new Array(cols).fill(false));
const queue = [start];
seen[start.y][start.x] = true;
let reachedDots = 0;
let head = 0;
while (head < queue.length) {
  const cur = queue[head++];
  const c = MAZE[cur.y][cur.x];
  if (c === '.' || c === 'O') reachedDots++;
  const steps = [[1, 0], [-1, 0], [0, 1], [0, -1]];
  for (let i = 0; i < steps.length; i++) {
    const ny = cur.y + steps[i][1];
    if (ny < 0 || ny >= rows) continue;
    const nx = ((cur.x + steps[i][0]) % cols + cols) % cols;
    if (seen[ny][nx]) continue;
    if (MAZE[ny][nx] === '#') continue;
    seen[ny][nx] = true;
    queue.push({ x: nx, y: ny });
  }
}
check('every dot is reachable from the spawn', reachedDots === dotTotal && dotTotal > 0);

// 3. walls block Pac-Man
let s = newGame();
s.pac.x = 1 * TILE;
s.pac.y = 1 * TILE;   // corner tile, wall above and to the left
s.pac.wantDx = 0;
s.pac.wantDy = -1;
tick(s, 16);
check('Pac-Man cannot walk into a wall', s.pac.x === 1 * TILE && s.pac.y === 1 * TILE);

// 4. eating a dot
s = newGame();
s.pac.x = 1 * TILE;
s.pac.y = 3 * TILE;
const dotsBefore = s.dots;
tick(s, 16);
check('eating a dot scores 10', s.score === 10);
check('eating a dot decrements the dot count', s.dots === dotsBefore - 1);

// 5. power pill and eating a frightened ghost
s = newGame();
s.pac.x = 1 * TILE;
s.pac.y = 2 * TILE;   // power pill tile
tick(s, 16);
check('power pill scores 50', s.score === 50);
check('power pill frightens ghosts', s.ghosts[0].frightened === true);
const livesBefore = s.lives;
const scoreBefore = s.score;
s.ghosts[0].x = s.pac.x;
s.ghosts[0].y = s.pac.y;
s.ghosts[0].releaseAt = 0;
tick(s, 16);
check('eating a frightened ghost scores 200', s.score === scoreBefore + 200);
check('eating a frightened ghost costs no life', s.lives === livesBefore);
check('eaten ghost is dead', s.ghosts[0].dead === true);

// 8. dead ghost respawns normal after 5 seconds
let elapsed = 0;
while (elapsed < 5000) { tick(s, 100); elapsed += 100; }
check('dead ghost is back at its spawn', s.ghosts[0].x === s.houseSpawn.x && s.ghosts[0].y === s.houseSpawn.y);
check('respawned ghost is alive and not frightened', s.ghosts[0].dead === false && s.ghosts[0].frightened === false);

// 6. normal ghost collision costs a life and resets positions
s = newGame();
s.pac.x = 5 * TILE;
s.pac.y = 9 * TILE;
s.ghosts[0].x = s.pac.x;
s.ghosts[0].y = s.pac.y;
tick(s, 16);
check('normal ghost collision costs a life', s.lives === 2);
check('normal ghost collision resets Pac-Man', s.pac.x === s.pacSpawn.x && s.pac.y === s.pacSpawn.y);
check('normal ghost collision resets ghosts', s.ghosts[0].x === s.houseSpawn.x && s.ghosts[0].y === s.houseSpawn.y);

// 7. zero lives ends the game and freezes Pac-Man
s = newGame();
s.lives = 1;
s.pac.x = 5 * TILE;
s.pac.y = 9 * TILE;
s.ghosts[0].x = s.pac.x;
s.ghosts[0].y = s.pac.y;
tick(s, 16);
check('zero lives sets game over', s.mode === 'gameover' && s.lives === 0);
const frozen = { x: s.pac.x, y: s.pac.y };
s.pac.wantDx = 1;
s.pac.wantDy = 0;
tick(s, 16);
tick(s, 16);
check('game over freezes Pac-Man', s.pac.x === frozen.x && s.pac.y === frozen.y);

process.exit(fail ? 1 : 0);
