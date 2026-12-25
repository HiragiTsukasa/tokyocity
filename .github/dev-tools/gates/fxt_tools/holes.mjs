// holes.mjs place …: walls beside and at the ends of beds (js/beds.js) whose foot hangs above the ground in front of them: open area (m2) and the largest ones
import { rig, tileOf, PLACES } from './rig.mjs';
const R = await rig(), done = new Set(); let sum = 0, nn = 0;
for (const nm of process.argv.slice(2)) { const p = PLACES[nm] || nm.split(',').map(Number), t = tileOf(p[0], p[1]), key = t.tx + '/' + t.ty; if (done.has(key)) continue; done.add(key);
  const { W } = await R.build(t.tx, t.ty, {}), H = []; let area = 0;
  for (const c of W.cells.values()) { const B = c.beds; if (!B || !B.walls) continue; const at = (x, z) => { if (x < c.x0 || x > c.x1 || z < c.z0 || z > c.z1) return NaN; return W.terrainY(x, z); };
    for (const w of B.walls) { const a = w.a, b = w.b, L = Math.hypot(b[0] - a[0], b[1] - a[1]); if (L < 0.3) continue; let h = 0, m = Math.max(2, Math.ceil(L / 0.25)), mx = 0;
      for (let i = 0; i < m; i++) { const u = (i + 0.5) / m, x = a[0] + (b[0] - a[0]) * u + w.nx * 0.12, z = a[1] + (b[1] - a[1]) * u + w.nz * 0.12, foot = a[2] + (b[2] - a[2]) * u, top = a[3] + (b[3] - a[3]) * u, g = at(x, z); if (g === g && foot - g > 0.3) { const q = foot - g; h += q * L / m; mx = Math.max(mx, q); } }
      if (h > 0.2) { area += h; H.push([+h.toFixed(1), +((a[0] + b[0]) / 2).toFixed(1), +((a[1] + b[1]) / 2).toFixed(1), +mx.toFixed(1)]); } } }
  H.sort((u, v) => v[0] - u[0]); sum += area; nn += H.length; console.log(nm, 'holes', H.length, 'area', area.toFixed(0), 'm2', JSON.stringify(H.slice(0, 5))); }
console.log('all', nn, sum.toFixed(0), 'm2'); process.exit(0);
