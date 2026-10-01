const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');

const ROOT = path.resolve(__dirname, '..');
const ESC_LINE = `<script>document.addEventListener('keydown', function (e) { if (e.key === 'Escape') location.href = '../../index.html'; });</script>`;
const TAG = '<script src="game.js"></script>';

function fail(msg) { console.error(msg); process.exit(1); }
function git(args, opts) {
  return execFileSync('git', args, { cwd: ROOT, stdio: ['ignore', 'pipe', 'pipe'], maxBuffer: 64 * 1024 * 1024, ...opts });
}

const branch = process.argv[2];
if (!branch) fail('usage: node scripts/add-version.js <branch> [folder]');
const folder = process.argv[3] || branch;
if (!/^[A-Za-z0-9._-]+$/.test(folder)) fail(`invalid folder name: ${folder}`);
const dest = path.join(ROOT, 'versions', folder);
if (fs.existsSync(dest)) fail(`versions/${folder} already exists`);

let sha;
try { sha = git(['rev-parse', '--verify', '--quiet', `${branch}^{commit}`]).toString().trim(); }
catch { fail(`unknown branch: ${branch}`); }

const files = git(['ls-tree', '-r', '-z', '--name-only', branch]).toString()
  .split('\0').filter((f) => f && f !== 'PACMAN.md' && f !== '.gitignore');
if (!files.includes('public/index.html') || !files.includes('public/game.js'))
  fail(`${branch} has no public/index.html + public/game.js`);

const html = git(['show', `${branch}:public/index.html`]).toString('utf8');
const at = html.indexOf(TAG);
if (at < 0) fail(`cannot find ${TAG} in ${branch}:public/index.html`);
const indent = html.slice(html.lastIndexOf('\n', at - 1) + 1, at);
const patched = html.slice(0, at) + ESC_LINE + '\n' + indent + html.slice(at);

for (const f of files) {
  const out = path.join(dest, f);
  fs.mkdirSync(path.dirname(out), { recursive: true });
  fs.writeFileSync(out, f === 'public/index.html' ? patched : git(['show', `${branch}:${f}`], { encoding: 'buffer' }));
}
console.log(`added versions/${folder} from ${branch} (${sha.slice(0, 7)})`);
