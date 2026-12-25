// keysat.mjs <name|lat,lon> <x> <z>: the level points of the flowing group at a place: distance, reading, method, tidal
import { make, WT } from './hy.mjs';
const [n, X, Z] = process.argv.slice(2), x = +X, z = +Z, BODY = 12;
const { H, t, at } = await make(), p = WT.list.find((q) => q.name === n) || { lat: +n.split(',')[0], lon: +n.split(',')[1] };
const A = await at(p.lat, p.lon, 1);
for (const T of [...H.w._tiles.values()].map((r) => H.of(r)).filter(Boolean)) {
  const B = T.w.body, W = T.w.key, rows = [];
  for (let b = 0; b < T.nb; b++) { if (B[b * BODY] !== 0) continue; for (let k = B[b * BODY + 3]; k < B[b * BODY + 3] + B[b * BODY + 4]; k++) { const d = Math.hypot(W[k * 3] - x, W[k * 3 + 1] - z); if (d < 700) { const o = t.waterAt(W[k * 3], W[k * 3 + 1], { radius: 100 }); rows.push([d, [T.tx, T.ty, 'b' + b, 'g' + B[b * BODY + 9], 'ref' + W[k * 3 + 2], d.toFixed(0) + ' m', o.method, o.level === undefined ? '-' : (+o.level).toFixed(2), o.tidal ? 'tidal' : 'no', 'key ' + (+T._key(k, b)).toFixed(2)].join(' ')]); } } }
  rows.sort((a, b) => a[0] - b[0]); for (const r of rows.slice(0, 9)) console.log(r[1]);
}
for (const r of [100, 300, 1000]) { const o = t.waterAt(x, z, { radius: r }); console.log('at the place, radius', r, JSON.stringify(o)); }
process.exit(0);
