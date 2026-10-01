const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const DIST = path.join(ROOT, 'dist');

function build() {
  fs.rmSync(DIST, { recursive: true, force: true });
  fs.mkdirSync(path.join(DIST, 'versions'), { recursive: true });
  const vdir = path.join(ROOT, 'versions');
  const ids = fs.existsSync(vdir)
    ? fs.readdirSync(vdir, { withFileTypes: true })
        .filter((d) => d.isDirectory() && fs.existsSync(path.join(vdir, d.name, 'public', 'index.html')))
        .map((d) => d.name).sort()
    : [];
  if (!ids.length) throw new Error('no versions found in versions/');
  for (const id of ids)
    fs.cpSync(path.join(vdir, id, 'public'), path.join(DIST, 'versions', id), { recursive: true });
  fs.copyFileSync(path.join(ROOT, 'site', 'index.html'), path.join(DIST, 'index.html'));
  fs.writeFileSync(path.join(DIST, 'versions.js'), `window.VERSIONS = ${JSON.stringify(ids, null, 2)};\n`);
  console.log(`built dist/ with ${ids.length} versions: ${ids.join(', ')}`);
}

module.exports = { build };
if (require.main === module) build();
