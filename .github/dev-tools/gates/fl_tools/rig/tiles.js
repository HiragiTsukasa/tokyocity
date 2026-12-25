// Disk cache of OpenFreeMap z14 tiles for offline analysis. usage: require('./tiles').get(tx,ty) -> Buffer|null
// (sequential curl downloads with a generic User-Agent; cached under ../tiles)
const fs = require('fs'), path = require('path'), { execFileSync } = require('child_process');
const DIR = '/tmp/claude-0/s/543019230490/scratchpad/ts/tiles';
let tpl = null;
function template() {
  if (tpl) return tpl;
  const f = path.join(DIR, 'tpl.json');
  if (fs.existsSync(f) && Date.now() - fs.statSync(f).mtimeMs < 6 * 3600e3) return (tpl = JSON.parse(fs.readFileSync(f, 'utf8')).tiles[0]);
  const s = execFileSync('curl', ['-sS', '-A', 'tokyo-walk-dev-tool/1.0', '--retry', '2', 'https://tiles.openfreemap.org/planet']).toString();
  fs.writeFileSync(f, s);
  return (tpl = JSON.parse(s).tiles[0]);
}
exports.get = function (tx, ty) {
  const f = path.join(DIR, `14_${tx}_${ty}.pbf`);
  if (!fs.existsSync(f)) {
    const url = template().replace('{z}', '14').replace('{x}', tx).replace('{y}', ty);
    const code = execFileSync('curl', ['-sS', '-A', 'tokyo-walk-dev-tool/1.0', '--compressed', '--retry', '2', '-o', f, '-w', '%{http_code}', url]).toString();
    if (code !== '200') { try { fs.unlinkSync(f); } catch (e) {} if (code === '204' || code === '404') return null; throw new Error('tile ' + tx + '/' + ty + ' HTTP ' + code); }
    execFileSync('sleep', ['0.3']);
  }
  const b = fs.readFileSync(f);
  return b.length ? b : null;
};
const N = 16384, D2R = Math.PI / 180;
exports.tileOf = function (lon, lat) { const r = lat * D2R; return [Math.floor((lon + 180) / 360 * N), Math.floor((1 - Math.log(Math.tan(r) + 1 / Math.cos(r)) / Math.PI) / 2 * N)]; };
exports.PLACES = {
  marunouchi: [139.7640, 35.6815], ginza: [139.7650, 35.6717], kabukicho: [139.7030, 35.6950], dogenzaka: [139.6975, 35.6580],
  setagaya: [139.6500, 35.6600], hachioji: [139.3390, 35.6560], okutama: [139.0966, 35.8094], tokyo: [139.76555, 35.68140], shibuya: [139.7005, 35.6590],
};
if (require.main === module) {
  // node tiles.js  → make sure the tiles around every place (700 m) are cached
  const MXd = 111319.49 * Math.cos(35.6812 * D2R), MZd = 110946;
  for (const k in exports.PLACES) {
    const [lon, lat] = exports.PLACES[k], seen = new Set();
    for (const dx of [-700, 0, 700]) for (const dz of [-700, 0, 700]) { const t = exports.tileOf(lon + dx / MXd, lat + dz / MZd), key = t.join('/'); if (seen.has(key)) continue; seen.add(key); const b = exports.get(t[0], t[1]); console.log(k, key, b ? b.length : 'empty'); }
  }
}
