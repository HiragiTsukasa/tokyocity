// extend the survey by one ring of tiles around the municipalities (the view radius reaches across the boundary)
const fs = require('fs'), L = require('./lib.cjs');
const T = JSON.parse(fs.readFileSync(L.ROOT + '/out/tokyo_z15.json', 'utf8'));
const have = new Set(T.tiles.map(t => t[0] + '/' + t[1])), ring = new Map();
for (const [x, y] of T.tiles) for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const k = (x + dx) + '/' + (y + dy); if (!have.has(k)) ring.set(k, [x + dx, y + dy]); }
console.log('ring tiles', ring.size);
const LAYERS = ['dem1a_png', 'dem5a_png', 'dem5b_png', 'dem5c_png'];
function summarise(buf) { if (!buf) return null; const png = L.pngDecode(buf), t = L.demFromRgb(png.rgb, 65536); let nn = 0, mn = Infinity, mx = -Infinity; for (let i = 0; i < 65536; i++) { const v = t[i]; if (Number.isNaN(v)) nn++; else { if (v < mn) mn = v; if (v > mx) mx = v; } } return { bytes: buf.length, nodata: nn, min: nn === 65536 ? null : +mn.toFixed(2), max: nn === 65536 ? null : +mx.toFixed(2), ct: png.ct }; }
(async () => {
  const res = { z15: {}, z14: {} }, jobs = [];
  for (const [x, y] of ring.values()) for (const layer of LAYERS) jobs.push(L.gsiTile(layer, 15, x, y).then(buf => { (res.z15[x + '/' + y] = res.z15[x + '/' + y] || {})[layer] = summarise(buf); }));
  const z14 = new Set([...ring.values()].map(t => (t[0] >> 1) + '/' + (t[1] >> 1)));
  for (const k of z14) { const [x, y] = k.split('/').map(Number); jobs.push(L.gsiTile('dem_png', 14, x, y).then(buf => { res.z14[k] = summarise(buf); })); }
  await Promise.all(jobs);
  fs.writeFileSync(L.ROOT + '/out/survey_ring.json', JSON.stringify({ tiles: [...ring.values()], ...res }));
  const c = {}; for (const r of Object.values(res.z15)) { const k = LAYERS.filter(l => r[l]).map(l => l.slice(3, 5)).join('+') || 'none'; c[k] = (c[k] || 0) + 1; }
  console.log('ring combos', c, 'z14', Object.values(res.z14).filter(Boolean).length, '/', z14.size, JSON.stringify(L.net()));
})().catch(e => { console.error('FAILED', e); process.exit(1); });
