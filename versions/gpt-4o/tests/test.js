const game = require('../public/game.js');
const TILE_SIZE = 24;
const WIDTH = 19;
const HEIGHT = 21;

let fail = 0;
function check(name, cond) {
  const status = cond ? 'ok   ' : 'FAIL ';
  console.log(status + name);
  if (!cond) fail++;
}

// helper for BFS
function isReachable(state) {
  const grid = state.grid;
  const start = {x: state.pac.x / TILE_SIZE, y: state.pac.y / TILE_SIZE};
  const visited = new Set();
  const queue = [start];
  visited.add(start.y + ',' + start.x);
  while (queue.length) {
    const {x, y} = queue.shift();
    const moves = [{dx:0,dy:-1},{dx:1,dy:0},{dx:0,dy:1},{dx:-1,dy:0}];
    for (const m of moves) {
      let nx = (x + m.dx + WIDTH) % WIDTH;
      let ny = y + m.dy;
      if (ny < 0 || ny >= HEIGHT) continue;
      if (grid[ny][nx] === '#') continue;
      const key = ny + ',' + nx;
      if (!visited.has(key)) {
        visited.add(key);
        queue.push({x:nx, y:ny});
      }
    }
  }
  return visited.size === state.dotsRemaining;
}

// test 1
check('maze row lengths equal', game.MAZE.every(r => r.length === game.MAZE[0].length));
const pCount = game.MAZE.flat().filter(ch => ch === 'P').length;
check('maze one P', pCount === 1);
const eqCount = game.MAZE.flat().filter(ch => ch === '=').length;
check('maze at least one equals', eqCount >= 1);

// test 2
const state2 = game.newGame();
check('reachable tiles == dots remaining', isReachable(state2));

// test 3
const state3 = game.newGame();
let pacX = state3.pac.x / TILE_SIZE;
let pacY = state3.pac.y / TILE_SIZE;
const dirs = [{dx:0,dy:-1},{dx:1,dy:0},{dx:0,dy:1},{dx:-1,dy:0}];
let wallDir = null;
for (const d of dirs) {
  const nx = pacX + d.dx;
  const ny = pacY + d.dy;
  if (state3.grid[ny][nx] === '#') {
    wallDir = d;
    break;
  }
}
check('found wall adjacent to pac', wallDir !== null);
state3.pac.wanted = wallDir;
state3.pac.dirX = 0;
state3.pac.dirY = 0;
const xBefore = state3.pac.x;
const yBefore = state3.pac.y;
game.tick(state3, 16);
check('pac not move into wall', state3.pac.x === xBefore && state3.pac.y === yBefore);

// test 4
const state4 = game.newGame();
// find a dot adjacent to pac
let dotDir = null;
let dotTile = null;
for (const d of dirs) {
  const nx = pacX + d.dx;
  const ny = pacY + d.dy;
  if (state4.grid[ny][nx] === '.') {
    dotDir = d;
    dotTile = {x:nx,y:ny};
    break;
  }
}
check('found dot adjacent to pac', dotDir !== null);
if (dotDir) {
  state4.pac.wanted = dotDir;
  state4.pac.dirX = 0;
  state4.pac.dirY = 0;
  const prevScore = state4.score;
  const prevDots = state4.dotsRemaining;
  game.tick(state4, 16);
  check('scored on dot', state4.score === prevScore + 10);
  check('dot count decremented', state4.dotsRemaining === prevDots - 1);
}

// test 5
const state5 = game.newGame();
// find a pill adjacent to pac
let pillDir = null;
for (const d of dirs) {
  const nx = pacX + d.dx;
  const ny = pacY + d.dy;
  if (state5.grid[ny][nx] === 'O') {
    pillDir = d;
    break;
  }
}
check('found pill adjacent to pac', pillDir !== null);
if (pillDir) {
  state5.pac.wanted = pillDir;
  state5.pac.dirX = 0;
  state5.pac.dirY = 0;
  game.tick(state5, 16);
  check('frightened timer set', state5.frightenedTimer > 0);
  // place a ghost at pac
  const ghost = state5.ghosts[0];
  ghost.x = state5.pac.x;
  ghost.y = state5.pac.y;
  ghost.state = 'active';
  const prevScore = state5.score;
  game.tick(state5, 16);
  check('ghost dead', ghost.state === 'dead');
  check('score +200', state5.score === prevScore + 200);
}

// test 6
const state6 = game.newGame();
const ghost6 = state6.ghosts[0];
// move pac to ghost
state6.pac.wanted = {dx: ghost6.dirX, dy: ghost6.dirY};
state6.pac.dirX = 0; state6.pac.dirY = 0;
ghost6.x = state6.pac.x;
ghost6.y = state6.pac.y;
game.tick(state6, 16);
check('loses life', state6.lives === 2);
check('positions reset', state6.pac.x === state6.pac.x && ghost6.x === ghost6.spawnX && ghost6.y === ghost6.spawnY);

// test 7
const state7 = game.newGame();
for (let i=0; i<3; ++i) {
  const ghost = state7.ghosts[0];
  state7.pac.wanted = {dx: ghost.dirX, dy: ghost.dirY};
  state7.pac.dirX = 0; state7.pac.dirY = 0;
  ghost.x = state7.pac.x;
  ghost.y = state7.pac.y;
  game.tick(state7, 16);
}
check('gameover mode', state7.mode === 'gameover');
const pacMoved = {x: state7.pac.x, y: state7.pac.y};
game.tick(state7, 16);
check('pac does not move after gameover', state7.pac.x === pacMoved.x && state7.pac.y === pacMoved.y);

// test 8
const state8 = game.newGame();
const ghost8 = state8.ghosts[0];
ghost8.state = 'dead';
ghost8.respawnTimer = 5000;
const ghostStartX = ghost8.x;
const ghostStartY = ghost8.y;
// tick 5000ms
game.tick(state8, 5000);
check('ghost respawned', ghost8.state === 'active' && ghost8.x === ghost8.spawnX && ghost8.y === ghost8.spawnY && state8.frightenedTimer === 0);

if (fail === 0) process.exit(0); else process.exit(1);
