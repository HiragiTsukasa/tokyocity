// nodes.mjs x,z,r: the free nodes of the ground lattice around a place: raw data, after the streets, after the track beds, final
import { rig, tileOf, ROOT } from './rig.mjs';
const [x, z, r] = process.argv[2].split(',').map(Number), R = await rig(), lat = 35.6812 - z / 110953.1, lon = 139.7671 + x / 90525.2, t = tileOf(lat, lon);
const { World } = await import(ROOT + '/js/world.js?' + (globalThis.VQ || 'v=4')), o = World.prototype._trackBeds, rec = new Map();
World.prototype._trackBeds = function* (L, rails, cell, S) { const a = L.h.slice(); yield* o.call(this, L, rails, cell, S); rec.set(cell.key, [a, L.h.slice(), S]); };
const cx = (q) => Math.floor(q), { W } = await R.build(t.tx, t.ty, {});
const c = W._cellAt(x, z), L = c.lat, q = rec.get(c.key), N1 = L.n + 1;
console.log('cell', c.gx % 8, c.gy % 8, 'n', L.n, 'step', ((c.x1 - c.x0) / L.n).toFixed(2));
for (let j = 0; j <= L.n; j++) for (let i = 0; i <= L.n; i++) { const X = L.nodeX(i), Z = L.nodeZ(j); if (Math.hypot(X - x, Z - z) > r) continue; const k = j * N1 + i; if (!L.free[k]) continue;
  const raw = W.hydro.groundAt(X, Z), tr = W.tracks.at(X, Z, 17), near = W.tracks.at(X, Z, 2.4), hold = q && q[2] ? q[2].holds(i, j, L.n) : null;
  console.log(X.toFixed(1), Z.toFixed(1), 'raw', raw.toFixed(2), 'streets', q ? q[0][k].toFixed(2) : '-', 'beds', q ? q[1][k].toFixed(2) : '-', 'final', L.h[k].toFixed(2), 'track<17m', tr === tr ? tr.toFixed(2) : '-', near === near ? 'ON' : '', hold ? 'held' : '', Math.abs(L.h[k] - raw) > 0.6 ? ' <<<' : ''); }
process.exit(0);
