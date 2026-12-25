// steps.mjs <lat,lon | name> …: the longest uninterrupted steps of the cell build, by phase (Node; without the meshes)
import { makeWorld, WT } from './wn.mjs';
const PL = { tokyo: [35.6812, 139.7671], shinagawa: [35.6285, 139.7387], ueno: [35.7138, 139.7773], shinjuku: [35.6896, 139.7006], shibuya: [35.6595, 139.7005], oji: [35.7526, 139.738] };
const names = process.argv.slice(2), K = 8;
for (const nm of names) {
  const lp = WT.list.find((q) => q.name === nm), p = PL[nm] || (lp ? [lp.lat, lp.lon] : nm.split(',').map(Number)), M = await makeWorld(), W = M.W, tl = await M.at(p[0], p[1], 1), rows = [], tot = {}, cellMs = [];
  const ST = () => { const h = W.hydro.stats, k = W.tracks.stats; return [h.cookMs, h.deckMs, h.levelMs, k.sampleMs, k.levelMs, h.cooks, k.cells]; }; const run = (name, g, c) => { let i = 0, sum = 0; for (;;) { const a = ST(), t0 = performance.now(), r = g.next(), ms = performance.now() - t0; sum += ms; const b = ST(); rows.push([ms, name, i++, c.gx - tl.tx * K, c.gy - tl.ty * K, 'cook ' + (b[0] - a[0]).toFixed(0) + '/' + (b[5] - a[5]) + ' deck ' + (b[1] - a[1]).toFixed(0) + ' lv ' + (b[2] - a[2]).toFixed(0) + ' smp ' + (b[3] - a[3]).toFixed(0) + '/' + (b[6] - a[6]) + ' tl ' + (b[4] - a[4]).toFixed(0)]); if (r.done) break; } tot[name] = (tot[name] || 0) + sum; return sum; };
  for (let cy = 0; cy < K; cy++) for (let cx = 0; cx < K; cx++) {
    let ms = 0; const t0 = performance.now(), c = W._makeCell(tl, tl.tx * K + cx, tl.ty * K + cy), mk = performance.now() - t0; rows.push([mk, 'makeCell', 0, cx, cy]); tot.makeCell = (tot.makeCell || 0) + mk; ms += mk;
    c.tw = W.hydro.of(tl); c.settled = true;
    ms += run('heights', W._heights(c), c); ms += run('surface', W._surface(c), c); ms += run('openWater', W._openWater(c, tl), c); ms += run('decks', W._decks(c, tl), c);
    { const t1 = performance.now(); W._levels(c, tl); const v = performance.now() - t1; rows.push([v, 'levels', 0, cx, cy]); tot.levels = (tot.levels || 0) + v; ms += v; }
    ms += run('tracks', W._tracks(c, tl), c);
    cellMs.push(ms);
  }
  rows.sort((a, b) => b[0] - a[0]); cellMs.sort((a, b) => a - b);
  console.log(nm, 'ms per cell: median', cellMs[32].toFixed(1), 'mean', (cellMs.reduce((a, b) => a + b, 0) / 64).toFixed(1), 'worst', cellMs[63].toFixed(1), JSON.stringify(Object.fromEntries(Object.entries(tot).map(([k, v]) => [k, +(v / 64).toFixed(2)]))));
  console.log('   ', rows.slice(0, 14).map((r) => r[0].toFixed(1) + ' ' + r[1] + '#' + r[2] + '@' + r[3] + ',' + r[4] + ' (' + (r[5] || '') + ')').join('\n    '), ' steps > 8 ms:', rows.filter((r) => r[0] > 8).length, 'of', rows.length);
}
process.exit(0);
