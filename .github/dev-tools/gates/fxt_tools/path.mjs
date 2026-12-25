// path.mjs x0,z0 x1,z1 [step] …: drawn ground, tracks, decks and what stops along a straight line
import { rig, tileOf } from './rig.mjs';
const A = process.argv.slice(2).map((s) => s.split(',').map(Number)), R = await rig(), done = new Map();
for (let q = 0; q + 1 < A.length; q += 2) {
  const [x0, z0] = A[q], [x1, z1] = A[q + 1], L = Math.hypot(x1 - x0, z1 - z0), n = Math.round(L / 2);
  const lat = 35.6812 - (z0 + z1) / 2 / 110953.1, lon = 139.7671 + (x0 + x1) / 2 / 90525.2, t = tileOf(lat, lon), key = t.tx + '/' + t.ty;
  if (!done.has(key)) { done.clear(); done.set(key, await R.build(t.tx, t.ty)); }
  const { W } = done.get(key), T = W.tracks;
  console.log('==', A[q], A[q + 1]);
  for (let i = 0; i <= n; i++) { const x = x0 + (x1 - x0) * i / n, z = z0 + (z1 - z0) * i / n, y = W.terrainY(x, z), D = W._nDecks ? W._decksAt(x, z, undefined, 0) : null, D2 = W._nDecks ? W._decksAt(x, z, y, 0) : null, tr = T.at(x, z, 2.4), k = W._keep(x, z, y), f = W._fencePush(x, z, 0.3, y);
    console.log(`  ${(i * 2).toString().padStart(4)} ${x.toFixed(1)},${z.toFixed(1)} drawn ${y.toFixed(2)} raw ${W.hydro.groundAt(x, z).toFixed(2)} ${D && D.top > -Infinity ? 'deck ' + D.top.toFixed(2) : ''} ${D2 && D2.roof < Infinity ? 'roof ' + D2.roof.toFixed(2) : ''} ${D2 && D2.slab > -Infinity ? 'slab ' + D2.slab.toFixed(2) : ''} ${tr === tr ? 'track ' + tr.toFixed(2) : ''} ${k ? (k.stop ? 'STOP' : 'push') : ''} ${f ? 'FENCE' : ''} ${W.isBlocked(x, z, 0.3, false, y) ? 'BLD' : ''}`); }
}
process.exit(0);
