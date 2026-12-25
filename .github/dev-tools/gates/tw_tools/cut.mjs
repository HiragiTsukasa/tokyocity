// js/opening.js on the water cells of some map tiles: time, points at edges that no shore explains, and how far from the
// true edge the interpolated distance changes its sign (random points within 1 m of the shores)
import { make, WT } from './hy.mjs';
import { surface } from './surf.mjs';
import { cutMask, openBlocks, CUT_SIZE } from '/home/user/tokyocity/js/opening.js';
const only = (process.argv[2] || '').split(',').filter(Boolean), K = 8, S = CUT_SIZE;
const inR = (r, n, x, z) => { let c = false; for (let i = 0, j = n - 1; i < n; j = i++) { if ((r[i*2+1] > z) !== (r[j*2+1] > z) && x < (r[j*2]-r[i*2])*(z-r[i*2+1])/(r[j*2+1]-r[i*2+1])+r[i*2]) c = !c; } return c; };
let cells = 0, ms = 0, worst = 0, loose = 0, looseCells = 0, pts = 0, tri = 0, triOpen = 0, noLand = 0; const err = [], bad = [], where = [];
for (const p of WT.list.filter((p) => !only.length || only.includes(p.name))) {
  const { t, H, at } = await make(); const tile = await at(p.lat, p.lon, 0), d = tile.data, tw = H.of(tile);
  for (let cy = 0; cy < K; cy++) for (let cx = 0; cx < K; cx++) {
    const ib = (cy * K + cx) * d.kinds * 2, ls = (k) => d.nums.subarray(d.idx[ib + k * 2], d.idx[ib + k * 2] + d.idx[ib + k * 2 + 1]);
    const cell = { x0: d.xb[cx], x1: d.xb[cx + 1], z0: d.zb[cy], z1: d.zb[cy + 1] };
    const g = tw.fill(cell, ls(3), ls(4)); while (!g.next().done);
    if (!cell.opening) continue;
    cells++;
    const a = performance.now(), m = cutMask(cell.opening, cell), e = performance.now() - a; ms += e; if (cells > 3 && e > worst) worst = e;
    if (!m.land) noLand++;
    if (m.loose) { looseCells++; loose += m.loose; where.push([m.loose, p.name, cx, cy]); }
    if (only.length) { const { lat } = surface(H, t, tile.tx * K + cx, tile.ty * K + cy), o = openBlocks(lat, m.open); for (let j = 0; j < lat.n; j++) for (let i = 0; i < lat.n; i++) { const z = lat.lv[j * lat.n + i]; if ((i & (z - 1)) || (j & (z - 1))) continue; tri += 2; if (o[j * lat.n + i]) triOpen += 2; } }
    const f = (x, z) => { const u = (x - cell.x0) / (cell.x1 - cell.x0) * (S - 1), v = (z - cell.z0) / (cell.z1 - cell.z0) * (S - 1), i = Math.min(S - 2, Math.floor(u)), j = Math.min(S - 2, Math.floor(v)), fu = u - i, fv = v - j, D = m.data, q = j * S + i; return (D[q] * (1 - fu) * (1 - fv) + D[q + 1] * fu * (1 - fv) + D[q + S] * (1 - fu) * fv + D[q + S + 1] * fu * fv - 128) / 127; };
    const wet = (x, z) => cell.opening.rings.some((r) => inR(r, r.length >> 1, x, z)) || cell.opening.quads.some((q) => inR(q.p, 4, x, z));
    for (const s of cell.opening.edges) for (let k = 0; k + 1 < s.n; k++) {
      const ax = s.p[k*2], az = s.p[k*2+1], ex = s.p[k*2+2]-ax, ez = s.p[k*2+3]-az, l = Math.hypot(ex, ez); if (l < 0.02) continue;
      for (let q = 0; q < Math.min(6, 1 + l / 4); q++) {
        const o = (Math.random() - 0.5) * 1.6, r = Math.random(), x = ax + ex * r + ez / l * o, z = az + ez * r - ex / l * o;
        if (x < cell.x0 || x > cell.x1 || z < cell.z0 || z > cell.z1) continue;
        // true distance to the union of the edges
        let dm = Infinity; for (const w of cell.opening.edges) for (let i = 0; i + 1 < w.n; i++) { const bx = w.p[i*2], bz = w.p[i*2+1], fx = w.p[i*2+2]-bx, fz = w.p[i*2+3]-bz, l2 = fx*fx+fz*fz; if (l2 < 1e-9) continue; let t = ((x-bx)*fx+(z-bz)*fz)/l2; t = t<0?0:t>1?1:t; dm = Math.min(dm, Math.hypot(x-bx-fx*t, z-bz-fz*t)); }
        pts++;
        const W = wet(x, z), v = f(x, z); if (W !== v < 0) { err.push(dm * (W ? -1 : 1)); if (dm > 0.3) bad.push([dm.toFixed(2), W ? 'ground over water' : 'land cut away', p.name, cx, cy, x.toFixed(1), z.toFixed(1), v.toFixed(2)]); }
      }
    }
  }
}
const q = (a, f) => a.length ? a[Math.min(a.length - 1, Math.floor(f * a.length))].toFixed(3) : '-', gap = err.filter((x) => x > 0).sort((a, b) => a - b), hang = err.filter((x) => x < 0).map((x) => -x).sort((a, b) => a - b);
console.log(`cells ${cells} (${noLand} without land), ms mean ${(ms / cells).toFixed(2)} worst ${worst.toFixed(1)}; loose ${loose} points in ${looseCells} cells`);
console.log(`points ${pts}: land cut away ${gap.length} (median ${q(gap, 0.5)} m, 95 % ${q(gap, 0.95)}, max ${q(gap, 1)}), ground over water ${hang.length} (median ${q(hang, 0.5)}, 95 % ${q(hang, 0.95)}, max ${q(hang, 1)})`);
if (tri) console.log(`lattice triangles ${tri}, in the open ${triOpen}`);
where.sort((a, b) => b[0] - a[0]); for (const w of where.slice(0, 10)) console.log('loose', w.join(' ')); bad.sort((a, b) => b[0] - a[0]); for (const b of bad.slice(0, 14)) console.log(b.join(' '));
