// Levels of all still waters (and moats) of a map tile as drawn.  usage: node stills.mjs tx/ty|lat,lon …
import { rig, tileOf } from './nodeworld.mjs';
const R = await rig();
for (const a of process.argv.slice(2)) {
  let tx, ty; if (a.includes('/')) [tx, ty] = a.split('/').map(Number); else { const [la, lo] = a.split(',').map(Number); ({ tx, ty } = tileOf(la, lo)); }
  const { W } = await R.build(tx, ty), own = W._tiles.get(tx * R.KEYM + ty), tw = W.hydro.of(own), B = own.data.water.body, S = new Map();
  for (const c of W.cells.values()) for (let i = 0; i < c.water.length; i++) { const b = c.waterBody[i], r = c.water[i]; let s = S.get(b); if (!s) S.set(b, s = { lo: Infinity, hi: -Infinity, n: 0 }); for (let k = 0; k < r.length; k += 2 * Math.max(1, Math.floor(r.length / 16))) { const y = tw.level(b, r[k], r[k + 1]); s.lo = Math.min(s.lo, y); s.hi = Math.max(s.hi, y); s.n++; } }
  console.log('tile', tx + '/' + ty);
  for (const [b, s] of [...S].sort((p, q) => B[q[0] * 12 + 10] - B[p[0] * 12 + 10]).slice(0, 14)) { const o = b * 12, ll = R.geo.worldToLonLat((B[o + 5] + B[o + 7]) / 2, (B[o + 6] + B[o + 8]) / 2); console.log('  body', b, 'class', B[o], 'moat', B[o + 1], 'm2', Math.round(B[o + 10]), 'centre', ll.lat.toFixed(5) + ',' + ll.lon.toFixed(5), 'level', s.lo.toFixed(2), s.hi.toFixed(2)); }
}
