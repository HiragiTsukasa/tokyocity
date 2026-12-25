// Coverage survey: for every z15 tile of out/tokyo_z15.json fetch dem1a / dem5a / dem5b / dem5c (z15) and the z14 parent of dem (10 m).
// Everything is cached on disk (404s as markers) so a second run makes no request. <= 6 concurrent.
const fs = require('fs'), L = require('./lib.cjs');
const T = JSON.parse(fs.readFileSync(L.ROOT + '/out/tokyo_z15.json', 'utf8'));
const LAYERS = ['dem1a_png', 'dem5a_png', 'dem5b_png', 'dem5c_png'];
const res = { z15: {}, z14: {} };
function summarise(buf) {
  if (!buf) return null;
  const png = L.pngDecode(buf), t = L.demFromRgb(png.rgb, 65536);
  let nn = 0, mn = Infinity, mx = -Infinity;
  for (let i = 0; i < 65536; i++) { const v = t[i]; if (Number.isNaN(v)) nn++; else { if (v < mn) mn = v; if (v > mx) mx = v; } }
  return { bytes: buf.length, nodata: nn, min: nn === 65536 ? null : +mn.toFixed(2), max: nn === 65536 ? null : +mx.toFixed(2), ct: png.ct };
}
(async () => {
  const jobs = []; let done = 0; const t0 = Date.now();
  for (const [x, y] of T.tiles) for (const layer of LAYERS) jobs.push(L.gsiTile(layer, 15, x, y).then(buf => { (res.z15[x + '/' + y] = res.z15[x + '/' + y] || {})[layer] = summarise(buf); done++; if (done % 500 === 0) console.log('done', done, '/', T.tiles.length * 4, ((Date.now() - t0) / 1000).toFixed(0) + 's', JSON.stringify(L.net())); }));
  const z14 = new Set(T.tiles.map(t => (t[0] >> 1) + '/' + (t[1] >> 1)));
  for (const k of z14) { const [x, y] = k.split('/').map(Number); jobs.push(L.gsiTile('dem_png', 14, x, y).then(buf => { res.z14[k] = summarise(buf); })); }
  await Promise.all(jobs);
  fs.writeFileSync(L.ROOT + '/out/survey.json', JSON.stringify(res));
  console.log('finished', ((Date.now() - t0) / 1000).toFixed(0) + 's', JSON.stringify(L.net()));
})().catch(e => { console.error('FAILED', e); process.exit(1); });
