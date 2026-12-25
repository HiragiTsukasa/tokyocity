// node nodes.mjs <name|lat,lon> <x> <z> <r>: heights of the lattice nodes around a place after each step of _bedOf
import { makeWorld, WT } from './wn.mjs';
const [nm, X, Z, R] = process.argv.slice(2), x0 = +X, z0 = +Z, r0 = +(R || 12);
const p = WT.P[nm] || nm.split(',').map(Number);
const M = await makeWorld(), tl = await M.at(p[0], p[1], 1), c0 = { ...M.W._cellCoord(x0, z0) }, W = M.W;
const snap = [];
const take = (lat, tag) => snap.push([tag, Float64Array.from(lat.h)]);
const sb = W._streetBeds, tb = W._trackBeds;
W._streetBeds = function (lat, ...a) { take(lat, 'raw'); sb.call(this, lat, ...a); take(lat, 'street'); W._ways = a[0]; };
W._trackBeds = function (lat, ...a) { tb.call(this, lat, ...a); take(lat, 'track'); };
const c = M.cell(c0.gx, c0.gy), lat = c.lat, n = lat.n;
take(lat, 'final');
console.log('cell', c.cx, c.cy, 'water', c.water.length);
for (const w of W._ways) { let d = Infinity; for (let i = 0; i < w.pts.length; i += 2) d = Math.min(d, Math.hypot(w.pts[i] - x0, w.pts[i + 1] - z0)); if (d < 30) console.log('way', w.cls, 'w', w.width.toFixed(1), 'cap', w.cap, 'from', w.pts[0].toFixed(1), w.pts[1].toFixed(1), 'to', w.pts[w.pts.length - 2].toFixed(1), w.pts[w.pts.length - 1].toFixed(1)); }
for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++) { const x = lat.nodeX(i), z = lat.nodeZ(j), d = Math.hypot(x - x0, z - z0); if (d > r0) continue; const k = j * (n + 1) + i; console.log(x.toFixed(1), z.toFixed(1), 'd', d.toFixed(1), 'free', lat.free ? lat.free[k] : '-', snap.map(([t, h]) => t + ' ' + h[k].toFixed(2)).join('  ')); }
