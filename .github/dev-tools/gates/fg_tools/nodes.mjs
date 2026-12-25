// nodes.mjs lat,lon|x,z [half]: a small map of the lattice nodes around a place: height, free or hanging, block size, and what the rule wants there
import { makeWorld, geo, ROOT } from './wn.mjs';
const { Streets } = await import(ROOT + '/js/streets.js?' + (globalThis.VQ || 'v=4'));
const pt = (s) => { const [u, v] = s.split(',').map(Number); return Math.abs(u) < 90 && v > 100 && v < 180 ? geo.lonLatToWorld(v, u) : { x: u, z: v }; };
const p = pt(process.argv[2]), M = await makeWorld(), ll = geo.worldToLonLat(p.x, p.z); await M.at(ll.lat, ll.lon, 1); const W = M.W;
let S = null; const d0 = Streets.prototype.divide, a0 = Streets.prototype.adjust; Streets.prototype.divide = function (m) { S = this; return d0.call(this, m); };
let want = null; Streets.prototype.adjust = function* (lat) { yield* a0.call(this, lat); want = new Float64Array((lat.n + 1) ** 2); const q = this.F / lat.n, A = this.F + 33; for (let j = 0; j <= lat.n; j++) for (let i = 0; i <= lat.n; i++) want[j * (lat.n + 1) + i] = this._ground((j * q + 16) * A + i * q + 16); };
const c0 = { ...W._cellCoord(p.x, p.z) }, c = M.cell(c0.gx, c0.gy), n = c.lat.n, s = (c.x1 - c.x0) / n, i0 = Math.floor((p.x - c.x0) / s), j0 = Math.floor((p.z - c.z0) / s), H = +(process.argv[3] || 6);
console.log('cell', c0.gx, c0.gy, 'n', n, 'side', s.toFixed(2), 'at node', i0, j0, '(each: height, * = hanging, want if different)');
for (let j = Math.max(0, j0 - H); j <= Math.min(n, j0 + H + 1); j++) { let l = String(j).padStart(4) + ' '; for (let i = Math.max(0, i0 - H); i <= Math.min(n, i0 + H + 1); i++) { const k = j * (n + 1) + i, h = c.lat.h[k], w = want ? want[k] : h; l += h.toFixed(1).padStart(6) + (c.lat.free[k] ? ' ' : '*') + (Math.abs(h - w) > 0.15 ? '(' + w.toFixed(1) + ')' : '      '); } console.log(l); }
const L = c.lat; console.log('levels (block side in units of n)', L.lv ? 'yes' : Object.keys(L).join(' '));
process.exit(0);
