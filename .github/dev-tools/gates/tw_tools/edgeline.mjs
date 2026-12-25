// node edgeline.mjs <name> <x> <z> <half length>: drawn height along the shore near a place, the wanted bank height, and the ground 3, 6 and 9 m inland
import { makeWorld, WT } from './wn.mjs';
const [nm, X, Z, R] = [process.argv[2], +process.argv[3], +process.argv[4], +process.argv[5]], p = WT.P[nm] || nm.split(',').map(Number), M = await makeWorld(), tl = await M.at(p[0], p[1], 1), tw = M.W.hydro.of(tl);
let best = null; for (let r = 0; r < tw.nr; r++) { const S = tw.shores[r]; if (!S) continue; for (let k = 0; k < S.n; k++) { const d = Math.hypot(S.p[k * 2] - X, S.p[k * 2 + 1] - Z); if (!best || d < best.d) best = { d, r, k, S }; } }
if (!best) { for (let cy = 0; cy < 8; cy++) for (let cx = 0; cx < 8; cx++) { const c = M.cell(tl.tx * 8 + cx, tl.ty * 8 + cy); if (X >= c.x0 && X <= c.x1 && Z >= c.z0 && Z <= c.z1) break; } }
for (let cy = 0; cy < 8; cy++) for (let cx = 0; cx < 8; cx++) {
  const r = M.W._cellRect(tl.tx * 8 + cx, tl.ty * 8 + cy); if (X < r.x0 || X > r.x1 || Z < r.z0 || Z > r.z1) continue;
  const c = M.cell(tl.tx * 8 + cx, tl.ty * 8 + cy); for (const _ of M.W._tracks(c, tl));
  best = null; for (let r = 0; r < tw.nr; r++) { const S = tw.shores[r]; if (!S) continue; for (let k = 0; k < S.n; k++) { const d = Math.hypot(S.p[k * 2] - X, S.p[k * 2 + 1] - Z); if (!best || d < best.d) best = { d, r, k, S }; } }
  const { S, k: k0 } = best; console.log('cell', cx, cy, 'run', best.r, 'body', S.b, 'cls', tw.cls(S.b), 'moat', tw.moat(S.b));
  for (let k = Math.max(0, k0 - Math.round(R / 3)); k <= Math.min(S.n - 1, k0 + Math.round(R / 3)); k++) {
    const i = Math.max(0, k - 1), j = Math.min(S.n - 1, k + 1), dx = S.p[j * 2] - S.p[i * 2], dz = S.p[j * 2 + 1] - S.p[i * 2 + 1], l = Math.hypot(dx, dz) || 1, nx = dz / l, nz = -dx / l, x = S.p[k * 2], z = S.p[k * 2 + 1], h = (d) => c.lat.heightAt(x + nx * d, z + nz * d).toFixed(1).padStart(5);
    console.log(x.toFixed(1).padStart(9), z.toFixed(1).padStart(9), 'drawn', c.lat.heightAt(x, z).toFixed(2), 'want', S.T[k].toFixed(2), 'wall', S.wall[k], 'D', S.D[k].toFixed(1), 'L', S.L[k].toFixed(2), 'E', S.E[k].toFixed(2), '| -6 -3', h(-6), h(-3), ' +3 +6 +9 +12', h(3), h(6), h(9), h(12), '| data', [0, 2, 4, 6, 8, 10, 12].map((d) => { const v = tw._raw(x + nx * d, z + nz * d); return v.toFixed(1); }).join(' '));
  }
}
process.exit(0);
