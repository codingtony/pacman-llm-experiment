# PACMAN.md — one-shot build spec

Build a playable Pac-Man in the browser. Follow this file literally. Do not invent extra
features, files, or frameworks.

## Start of work — do this first

Before writing any code, switch to `main` and make sure it is the current branch, then
create and switch to a git branch named after **your own model name**. Every later commit
happens on that branch; never work on `main`.

```
git checkout main
git checkout -b <model-name>
```

Git refuses branch names containing these characters — replace each one before using the
name:

| Not allowed in a branch name | Use instead |
| --- | --- |
| space | `_` |
| `:` `?` `*` `[` `\` `^` `~` | `_` |
| `/` (creates a namespace) | `-` |
| `.` (also no `..`, no trailing `.`) | `-` |
| `@{`, a lone `@` | `_` |
| leading or trailing `-` | drop it |
| ASCII control chars, `DEL` | drop them |

Lowercase the result. Example: `Qwen3-Coder 30B:A3B (Q4_K_M)` → `qwen3-coder_30b_a3b_q4_k_m`.

Confirm with `git rev-parse --abbrev-ref HEAD` before continuing. If the repo has no
commits yet, `git checkout -b <name>` still works — commit your files on it afterwards.

## 0. Rules of engagement

- Stack: plain Node.js (no npm install, no package.json deps), plain HTML5 canvas + JS.
- Exactly these files. Nothing else:
  - `server.js` — static file server, port 8081
  - `public/index.html` — canvas + script tag
  - `public/game.js` — all game logic
  - `tests/test.js` — runnable with `node tests/test.js`
  - `readme.md` — how to run
  (`PACMAN.md` and `.gitignore` already exist — leave them alone, do not delete them.)
- `public/game.js` MUST work both in the browser and under `node`. End the file with:
  ```js
  if (typeof module !== 'undefined') module.exports = { MAZE, tick, newGame, /* ... */ };
  ```
  and guard browser-only code: `if (typeof document !== 'undefined') { /* canvas, input, loop */ }`
- Write a file once, completely. Do not rewrite the same file five times.
- Never write a recursive function. Use loops and explicit stacks/queues. (Recursion is
  where small models blow the stack.)
- The page title (the `<h1>` in `public/index.html`, and the `<title>` tag) MUST include the
  current git branch name in parentheses, e.g. `Pac-Man (branch-name)`. Read the branch name
  with `git rev-parse --abbrev-ref HEAD` and hardcode it into the markup.

## 1. The maze — DO NOT GENERATE IT

Procedural maze generation is the #1 failure mode. Use a hardcoded map.
`19` columns × `21` rows, array of strings, in `public/game.js`:

```js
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
```

Legend: `#` wall · `.` dot · `O` power pill · `P` Pac-Man spawn · `=` ghost house / ghost
spawn · ` ` empty. Row 9 is the tunnel row: walking off the left edge wraps to the right.

Parse once at startup into a mutable `grid` (array of arrays of chars) plus a `dots`
counter. Never mutate `MAZE` itself.

Every string MUST be the same length as the others. Verify in a test.

## 2. Coordinates and movement

- Tile size 24px. Canvas is `19*24 = 456` wide, `21*24 = 504` high.
- Entities store **pixel** position `{x, y}` and a direction vector `{dx, dy}`.
- Movement is grid-locked: an entity may only change direction when it is centered on a
  tile (`x % 24 === 0 && y % 24 === 0`). Keep speeds as integer divisors of 24
  (Pac-Man `2`, ghosts `2`, frightened ghosts `1`) so centering is exact. Never use floats.
- `canMove(tileX, tileY)` returns `grid[y][x] !== '#'`. Wrap `x` modulo width first.
- Input buffering: arrow keys set `wanted` direction. At each tile center, if `wanted` is
  walkable, adopt it; else keep current direction; if current is blocked, stop.
- `preventDefault()` on arrow keys so the page does not scroll.

## 3. Game rules

- 3 lives. Score: dot `10`, power pill `50`, ghost eaten `200`.
- 4 ghosts, spawn on the `=` tile, released one per second at game start.
- Ghost AI — keep it this simple: at every tile center, list legal directions excluding
  the reverse of the current one (if that list is empty, reverse). Pick the one minimizing
  Euclidean distance to Pac-Man. When frightened, pick the one **maximizing** it.
- Power pill → all ghosts frightened for 6 seconds (blue). Collision while frightened:
  ghost dies, score +200, ghost respawns at the house after 5 seconds and is normal again.
- Collision with a normal ghost: lose a life, reset Pac-Man and all ghosts to spawn
  positions, keep the score and eaten dots. At 0 lives → `GAME OVER`, no further updates
  until a key restarts.
- All dots and pills eaten → `YOU WIN`.
- Collision test: same tile, i.e. `Math.abs(a.x-b.x) < 24 && Math.abs(a.y-b.y) < 24`.
- Sound: **off by default**. A `S` key toggles `soundOn`. Use WebAudio oscillator beeps
  created on demand; if `soundOn` is false, produce no audio object at all. No external
  audio files.

## 4. Structure of game.js

Keep state in one object so tests can drive it:

```js
function newGame() { /* returns {grid, pac, ghosts, score, lives, dots, mode, ...} */ }
function tick(state, dtMs) { /* advances one frame, pure w.r.t. DOM */ }
function draw(state, ctx)  { /* only called in the browser */ }
```

The browser block builds a state with `newGame()`, calls `tick` + `draw` from
`requestAnimationFrame`, and installs the keydown handler. Tests call `newGame()` and
`tick()` directly — this is why `tick` MUST NOT touch `document`, `window`, `Audio`, or
`requestAnimationFrame`.

## 5. server.js

Node `http` + `fs` only. Serve `public/` statically: `/` → `index.html`, map `.html`,
`.js` to their content types, 404 otherwise. `server.listen(8081)`. Block any path
containing `..`. Do not add a framework, websockets, or an API. In the `listen` callback,
print the URL to hit, exactly `http://localhost:8081`, so it is visible at startup.

## 6. tests/test.js

Plain Node, no test framework. A tiny helper is enough:

```js
let fail = 0;
function check(name, cond) { console.log((cond ? 'ok   ' : 'FAIL ') + name); if (!cond) fail++; }
// ... tests ...
process.exit(fail ? 1 : 0);
```

Required tests — each must assert observable behavior, not implementation details:

1. All `MAZE` rows have equal length; there is exactly one `P` and at least one `=`.
2. Every dot/pill tile is reachable from the Pac-Man spawn — BFS over non-wall tiles with
   an explicit queue (no recursion), honoring tunnel wrap. Assert reached count === dot count.
3. Pac-Man cannot walk into a wall: place him beside one, feed that direction, tick, assert
   the position is unchanged.
4. Eating a dot increments score by 10 and decrements the remaining-dot count.
5. Eating a power pill sets frightened mode; ghost collision during it kills the ghost
   (score +200) and does **not** cost a life.
6. Collision with a normal ghost decrements lives and resets positions.
7. Lives reaching 0 sets `state.mode === 'gameover'` and further ticks do not move Pac-Man.
8. A dead ghost is back at its spawn and not frightened 5 seconds later.

Use a fake clock: pass explicit `dtMs` into `tick`. Never use `setTimeout` or real time
inside game logic — store deadlines as accumulated milliseconds on the state.

## 7. readme.md

Five lines: `node server.js`, open `http://localhost:8081`, arrow keys, `S` for sound,
`node tests/test.js`.

## 8. Working with the omp harness

- Create each file with the **Write** tool in one call, full content. Use **Edit** only for
  small targeted fixes afterwards; do not re-Write a file you already wrote.
- Read files with **Read**, search with **Grep**, list with **Glob**. Do not use `ls`,
  `cat`, `find`, `sed`, or shell `grep` — those are blocked or wasteful.
- **Bash** is for one thing only: `node tests/test.js`.
- The web server is a long-running process: start it with **Hub** (`op: "start"`,
  `name: "pacman"`, `application: "node"`, `args: ["server.js"]`, `ready: {"port": 8081}`).
  Never launch it from Bash — it will hang the call. Stop it with `op: "stop"` when done.
- Verify in the browser: `browser.open({name:"pac", url:"http://localhost:8081"})`, then
  `tab.screenshot()`. A screenshot showing the maze is the proof of work.
- Keep a **Todo** list matching section 9 and mark items done as you go. Every todo item
  must have non-empty text.
- Do not spawn subagents. This is a single-agent task.

## 9. Order of work

1. `readme.md`
2. `server.js`
3. `public/index.html`
4. `public/game.js` (maze constant → state → movement → ghosts → scoring/lives → draw → input)
5. `tests/test.js`, then `node tests/test.js` until it prints no `FAIL`
6. Start the server via Hub, screenshot the page, stop the server

## 10. Definition of done

- `node tests/test.js` exits 0 with every check `ok`.
- The server answers on 8081 and the screenshot shows the maze, Pac-Man, and 4 ghosts.
- Arrow keys move Pac-Man; walls block him; dots disappear and the score rises.
- No file outside the five listed. No `TODO`, no stub, no unused function.

## 11. End of work — hand over

When everything in section 10 is satisfied, commit **all** work before handing back to the
human. Leave no uncommitted or untracked changes.

```
git add -A
git commit -m "Pac-Man implementation"
git status --short
```

`git status --short` MUST print nothing. Report the branch name and the commit hash as the
last thing you say.
