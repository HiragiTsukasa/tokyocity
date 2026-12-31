// tabulate matrix results: node tab.js <tag>
const fs = require('fs'), path = require('path');
const tag = process.argv[2] || 'm1', dir = path.join(__dirname, '..', 'out');
const rows = [];
for (const f of fs.readdirSync(dir).filter((f) => f.startsWith(tag + '_') && f.endsWith('.json')).sort()) {
  let j; try { j = JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8')); } catch (e) { rows.push({ name: f, bad: 'unparsable' }); continue; }
  const s = j.stat || {}, pl = s.pl || {}, net = j.net || {};
  const host = (re) => { let n = 0, w = 0; for (const [h, v] of Object.entries(net.hosts || net.host || {})) if (re.test(h)) { n += v.n; w += v.wireMB; } return [n, +w.toFixed(2)]; };
  rows.push({ name: f.replace(/\.json$/, '').replace(tag + '_', ''), boot: j.bootS, settle: j.settleS, calls: s.calls, maxCalls: j.maxCalls, tris: s.tris, maxTris: j.maxTris, heap: s.heapMB, cells: s.cells, bld: s.bld, hid: s.hid,
    plOn: pl.on, lite: pl.lite, r: pl.r, shown: pl.shown, nTex: pl.nTex, nShape: pl.nShape, far: pl.far, plTris: pl.tris, texMB: pl.texMB, gameNet: pl.netMB, plFailed: pl.failed,
    plWire: host(/plateau|reearth/), osmWire: host(/openfreemap/), err: (j.errors || []).length, warn: (j.warns || []).length, failed: (j.failed || []).length, place: (s.ward || '') + ' ' + (s.town || ''), gl: j.ua && j.ua.gl && j.ua.gl.length, fatal: j.fatal });
}
const pad = (v, n) => String(v === undefined || v === null ? '-' : v).padEnd(n);
console.log(['run', 'boot', 'settle', 'calls', 'maxC', 'tris', 'maxTris', 'heap', 'cells', 'bld', 'hid', 'lite', 'R', 'tiles', 'tex/shp', 'far', 'texMB', 'gameMB', 'plWire(n,MB)', 'osm(n,MB)', 'e/w/f', 'place'].join('\t'));
for (const r of rows) {
  if (r.bad) { console.log(r.name, r.bad); continue; }
  console.log([pad(r.name, 18), r.boot, r.settle, r.calls, r.maxCalls, r.tris, r.maxTris, r.heap, r.cells, r.bld, r.hid, r.plOn ? (r.lite ? 'saver' : 'full') : 'off', r.r, r.shown, r.nTex + '/' + r.nShape, r.far, r.texMB, r.gameNet, r.plWire.join(','), r.osmWire.join(','), r.err + '/' + r.warn + '/' + r.failed + (r.fatal ? ' FATAL ' + r.fatal : ''), r.place].join('\t'));
}
