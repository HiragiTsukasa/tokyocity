// line.mjs x,z,r …: the drawn line of the tracks within r of a place against level()
import { rig, tileOf } from './rig.mjs';
const P = process.argv.slice(2).map((s) => s.split(',').map(Number)), R = await rig(), done = new Map();
for (const [x, z, r] of P) {
  const lat = 35.6812 - z / 110953.1, lon = 139.7671 + x / 90525.2, t = tileOf(lat, lon), key = t.tx + '/' + t.ty;
  if (!done.has(key)) { done.clear(); done.set(key, await R.build(t.tx, t.ty)); }
  const { W } = done.get(key), T = W.tracks;
  console.log(`== ${x},${z}`);
  for (const c of W.cells.values()) for (const rd of c.roads) { const A = rd.line; if (!A) continue; let s = '';
    for (let k = 0; k < A.y.length; k++) { const X = A.pts[k * 2], Z = A.pts[k * 2 + 1]; if (Math.hypot(X - x, Z - z) > r) continue; const q = Math.min(k, A.y.length - 2), dx = A.pts[q * 2 + 2] - A.pts[q * 2], dz = A.pts[q * 2 + 3] - A.pts[q * 2 + 1], l = Math.hypot(dx, dz) || 1; s += ` ${X.toFixed(1)},${Z.toFixed(1)}:${A.y[k].toFixed(2)}/${T.level(X, Z, dx / l, dz / l).toFixed(2)}/${W.terrainY(X, Z).toFixed(2)}`; }
    if (s) console.log(`  cell ${c.gx % 8},${c.gy % 8} ${rd.sub} di ${rd.di} br ${!!rd.bridge} len ${A.y.length}:${s}`); }
}
process.exit(0);
