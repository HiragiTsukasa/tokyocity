// node waysat.mjs <name> <x> <z> <r>: street, path and pavement records near a place, with their parts
import { makeWorld, WT } from './wn.mjs';
const [nm, X, Z, R] = [process.argv[2], +process.argv[3], +process.argv[4], +process.argv[5]], p = WT.P[nm] || nm.split(',').map(Number), M = await makeWorld(), tl = await M.at(p[0], p[1], 1), tw = M.W.hydro.of(tl);
const segd = (p, x, z) => { let m = 1e9; for (let i = 0; i + 3 < p.length; i += 2) { const ex = p[i + 2] - p[i], ez = p[i + 3] - p[i + 1], l = ex * ex + ez * ez || 1, t = Math.max(0, Math.min(1, ((x - p[i]) * ex + (z - p[i + 1]) * ez) / l)); m = Math.min(m, Math.hypot(p[i] + ex * t - x, p[i + 1] + ez * t - z)); } return m; };
const f = (p) => { const o = []; for (let i = 0; i < p.length; i += 2) o.push(p[i].toFixed(1) + ',' + p[i + 1].toFixed(1)); return o.length > 6 ? o.slice(0, 3).join(' ') + ' … ' + o.slice(-3).join(' ') : o.join(' '); };
for (let cy = 0; cy < 8; cy++) for (let cx = 0; cx < 8; cx++) {
  const r = M.W._cellRect(tl.tx * 8 + cx, tl.ty * 8 + cy); if (X < r.x0 - 20 || X > r.x1 + 20 || Z < r.z0 - 20 || Z > r.z1 + 20) continue;
  const rec = M.W._records(tl, tl.tx * 8 + cx, tl.ty * 8 + cy);
  for (const q of rec.roads) { const d = segd(q.pts, X, Z); if (d > R + q.width / 2) continue; console.log('road', cx, cy, q.cls, q.sub || '', 'w', q.width.toFixed(1), 'sw', q.sidewalk.toFixed(1), 'side', q.swSide, 'bridge', q.bridge, 'layer', q.layer, 'di', q.di, 'd', d.toFixed(1), 'pts', f(q.pts)); if (q.di >= 0) for (const c of tw.cut(q)) console.log('     part', c.ey ? 'DECK' : 'ground', f(c.pts), c.ey ? Array.from(c.ey).map((v) => v.toFixed(2)).slice(0, 8).join(' ') : ''); }
  for (const q of rec.walks) { const d = segd(q.pts, X, Z); if (d > R + q.hw + q.sw) continue; console.log('walk', cx, cy, 'hw', q.hw.toFixed(2), 'sw', q.sw.toFixed(2), 'side', q.side, 'di', q.di, 'd', d.toFixed(1), 'pts', f(q.pts)); if (q.di >= 0) for (const c of tw.cut(q)) console.log('     part', c.ey ? 'DECK' : 'ground', f(c.pts)); }
}
process.exit(0);
