// Every water polygon around the Imperial Palace: void share inside, waterAt levels, and what the single layers hold inside.
import { makeTerrain, load, geo } from './tnode.mjs';
import { createRequire } from 'module'; const require = createRequire(import.meta.url); const O = require('./ofm.cjs'), L = require('./lib.cjs');
const t = await makeTerrain(); const lat = 35.6850, lon = 139.7530, half = 1100, c = geo.lonLatToWorld(lon, lat);
await load(t, c.x - half - 500, c.z - half - 500, c.x + half + 500, c.z + half + 500);
const pct = (a, p) => { if (!a.length) return NaN; const s = Float64Array.from(a).sort(), k = (s.length - 1) * p, i = Math.floor(k); return s[i] + (s[Math.min(s.length - 1, i + 1)] - s[i]) * (k - i); };
const f1 = (v) => (v === v ? v.toFixed(1) : 'n/a');
const pip = (rings, x, z) => { let cc = false; for (const r of rings) for (let i = 0, j = r.length - 1; i < r.length; j = i++) { const a = r[i], b = r[j]; if ((a.z > z) !== (b.z > z) && x < (b.x - a.x) * (z - a.z) / (b.z - a.z) + a.x) cc = !cc; } return cc; };
const wa = await O.layerFeatures('water', lon - 0.014, lat - 0.011, lon + 0.014, lat + 0.011); const polys = [];
for (const f of wa) { if (f.type !== 3 || f.props.brunnel === 'tunnel') continue; let cur = null; for (const g of f.geom) { if (g.length < 6) continue; let a = 0; for (let i = 0, j = g.length - 2; i < g.length; j = i, i += 2) a += g[j] * g[i + 1] - g[i] * g[j + 1];
  const r = O.ringLL(g, f.tx, f.ty, f.ext).map((p) => { const w = geo.lonLatToWorld(p[0], p[1]); w.lon = p[0]; w.lat = p[1]; return w; }); if (a > 0) { cur = { cls: f.props.class, rings: [r] }; polys.push(cur); } else if (cur) cur.rings.push(r); } }
console.log('centre lat,lon | class | area m² | void % | waterAt r=300 p10 (ground-method %) | inside: merged p05/p50 | dem1a valid % p05 | dem5a valid % p05/p50 | banks(8..16 m out) p50');
for (const p of polys) {
  const R = p.rings[0]; let x0 = 1e18, x1 = -1e18, z0 = 1e18, z1 = -1e18, sl = 0, sa = 0; for (const v of R) { x0 = Math.min(x0, v.x); x1 = Math.max(x1, v.x); z0 = Math.min(z0, v.z); z1 = Math.max(z1, v.z); sl += v.lon; sa += v.lat; }
  if (x1 < c.x - half || x0 > c.x + half || z1 < c.z - half || z0 > c.z + half) continue;
  const a = t.worldToPixel(x0, z0), b = t.worldToPixel(x1, z1); let n = 0, nv = 0; const mer = [], d1 = [], d5 = []; let n1 = 0, n5 = 0;
  for (let j = a.j; j <= b.j; j++) for (let i = a.i; i <= b.i; i++) { const w = t.pixelToWorld(i, j); if (!pip(p.rings, w.x, w.z)) continue; n++; if (t.isVoid(w.x, w.z)) nv++; else mer.push(t.heightAt(w.x, w.z));
    const l1 = await L.demTile('dem1a_png', 15, i >> 8, j >> 8), l5 = await L.demTile('dem5a_png', 15, i >> 8, j >> 8), q = (j & 255) * 256 + (i & 255); if (l1 && l1[q] === l1[q]) { n1++; d1.push(l1[q]); } if (l5 && l5[q] === l5[q]) { n5++; d5.push(l5[q]); } }
  if (n < 25) continue;
  const lv = [], bank = []; let gm = 0; for (const v of R) { const w = t.waterAt(v.x, v.z, { radius: 300 }); if (w.method === 'ground') gm++; if (w.level === w.level) lv.push(w.level); }
  for (let i = 0; i + 1 < R.length; i++) { const u = R[i], v = R[i + 1], l = Math.hypot(v.x - u.x, v.z - u.z); if (l < 1) continue; const nx = (v.z - u.z) / l, nz = -(v.x - u.x) / l, mx = (u.x + v.x) / 2, mz = (u.z + v.z) / 2, sgn = pip(p.rings, mx + nx * 2, mz + nz * 2) ? -1 : 1; for (const d of [8, 12, 16]) bank.push(t.heightAt(mx + sgn * nx * d, mz + sgn * nz * d)); }
  console.log(`${(sa / R.length).toFixed(4)},${(sl / R.length).toFixed(4)} | ${p.cls} | ${(n * 15.06).toFixed(0)} | ${(100 * nv / n).toFixed(0)} | ${f1(pct(lv, 0.1))} (${(100 * gm / R.length).toFixed(0)}%) | ${f1(pct(mer, 0.05))}/${f1(pct(mer, 0.5))} | ${(100 * n1 / n).toFixed(0)}% ${f1(pct(d1, 0.05))} | ${(100 * n5 / n).toFixed(0)}% ${f1(pct(d5, 0.05))}/${f1(pct(d5, 0.5))} | ${f1(pct(bank, 0.5))}`);
}
