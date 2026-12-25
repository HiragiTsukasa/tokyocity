// Do the ends of bridges stand in the streets that pass below them? Along all streets on the ground that pass below a bridge of a street: metres (stations of 2 m, five lines across the carriageway) where the drawn ground is more than 1 m above the centre line of the same street. ROOT=<checkout> node below.mjs name:lat,lon …
import { makeWorld, geo } from './wn.mjs';
const K = 8, tot = [0, 0, 0];
for (const a of process.argv.slice(2)) {
  const [nm, ll] = a.split(':'), [lat, lon] = ll.split(',').map(Number), M = await makeWorld(), W = M.W, tl = await M.at(lat, lon, 1), cells = [];
  for (let cy = 0; cy < K; cy++) for (let cx = 0; cx < K; cx++) { try { const c = M.cell(tl.tx * K + cx, tl.ty * K + cy); cells.push(c); W.cells.set(c.gx * 1048576 + c.gy, c); } catch (e) { } }
  const B = []; for (const c of cells) for (const r of c.roads) if (r.elev || r.ey) B.push(r);
  let n = 0, bad = 0, near = 0; const out = [];
  for (const c of cells) for (const r of c.roads) {
    if (r.tunnel || r.elev || r.ey || ['path', 'rail', 'transit'].includes(r.cls) || r.width < 3.2) continue; const q = r.pts;
    for (let i = 0; i + 3 < q.length; i += 2) { const ex = q[i + 2] - q[i], ez = q[i + 3] - q[i + 1], l = Math.hypot(ex, ez); if (l < 0.5) continue; const ux = ex / l, uz = ez / l;
      for (let d = 1; d < l; d += 2) { const x = q[i] + ux * d, z = q[i + 1] + uz * d; if (!W._cellAt(x, z)) continue; let by = false;
        for (const b of B) { const p = b.pts, m = b.width / 2 + 14; if (x < b.x0 - m || x > b.x1 + m || z < b.z0 - m || z > b.z1 + m) continue; for (let k = 0; k + 3 < p.length && !by; k += 2) { const fx = p[k + 2] - p[k], fz = p[k + 3] - p[k + 1], f2 = fx * fx + fz * fz || 1; let t = ((x - p[k]) * fx + (z - p[k + 1]) * fz) / f2; t = t < 0 ? 0 : t > 1 ? 1 : t; if (Math.hypot(p[k] + fx * t - x, p[k + 1] + fz * t - z) < m) by = true; } if (by) break; }
        if (!by) continue; n++; const y0 = W.terrainY(x, z); let e = 0; for (const o of [-0.8, -0.4, 0.4, 0.8]) { const X = x - uz * o * r.width / 2, Z = z + ux * o * r.width / 2; if (W._cellAt(X, Z)) e = Math.max(e, W.terrainY(X, Z) - y0); }
        if (e > 1) { bad++; out.push([e, x, z, r.cls]); } if (e > 0.5) near++; } }
  }
  out.sort((p, q) => q[0] - p[0]); console.log(nm.padEnd(11), n * 2, 'm of streets near bridges; one side of the carriageway more than 0.5 / 1 m above its middle:', near * 2, bad * 2, 'm', out.slice(0, 3).map((o) => `${o[0].toFixed(1)} m (${o[1].toFixed(0)}, ${o[2].toFixed(0)}) ${o[3]}`).join('; '));
  tot[0] += n * 2; tot[1] += near * 2; tot[2] += bad * 2;
}
console.log('ALL', tot.join(' ')); process.exit(0);
