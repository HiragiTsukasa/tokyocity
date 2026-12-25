// peaks.mjs lat,lon|x,z radius [min m]: nodes of the drawn ground that stand above all their neighbours 4 m away, against the data there (small pyramids)
import { makeWorld, geo } from './wn.mjs';
const pt = (s) => { const [u, v] = s.split(',').map(Number); return Math.abs(u) < 90 && v > 100 && v < 180 ? geo.lonLatToWorld(v, u) : { x: u, z: v }; };
const p = pt(process.argv[2]), R = +(process.argv[3] || 100), MIN = +(process.argv[4] || 0.8), M = await makeWorld(), ll = geo.worldToLonLat(p.x, p.z); await M.at(ll.lat, ll.lon, 1); const W = M.W;
const c0 = { ...W._cellCoord(p.x - R - 5, p.z - R - 5) }, c1 = { ...W._cellCoord(p.x + R + 5, p.z + R + 5) };
for (let gy = Math.min(c0.gy, c1.gy); gy <= Math.max(c0.gy, c1.gy); gy++) for (let gx = c0.gx; gx <= c1.gx; gx++) W.cells.set(gx * 1048576 + gy, M.cell(gx, gy));
const rs = new Set(); for (const c of W.cells.values()) for (const r of c.roads) if (!r.tunnel) rs.add(r);
const near = (x, z) => { let b = 1e9, w = null; for (const r of rs) { const q = r.pts; for (let i = 0; i + 3 < q.length; i += 2) { const ex = q[i + 2] - q[i], ez = q[i + 3] - q[i + 1], l2 = ex * ex + ez * ez || 1, t = Math.max(0, Math.min(1, ((x - q[i]) * ex + (z - q[i + 1]) * ez) / l2)), d = Math.hypot(q[i] + ex * t - x, q[i + 1] + ez * t - z) - r.width / 2; if (d < b) { b = d; w = r; } } } return w ? `${w.cls} L${w.di} ${w.name || ''} ${b.toFixed(1)} m` : ''; };
const out = [];
for (const c of W.cells.values()) { const l = c.lat; if (!l) continue; const n = l.n, N1 = n + 1; for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++) {
  const x = l.nodeX(i), z = l.nodeZ(j); if (Math.hypot(x - p.x, z - p.z) > R) continue; const y = l.h[j * N1 + i];
  let lo = -1e9, dlo = -1e9; const y5 = M.t.heightAt(x, z); for (let a = 0; a < 8; a++) { const X = x + 4 * Math.cos(a * Math.PI / 4), Z = z + 4 * Math.sin(a * Math.PI / 4); lo = Math.max(lo, W.terrainY(X, Z)); dlo = Math.max(dlo, M.t.heightAt(X, Z)); }
  if (y - lo > MIN * 0.5 && y - y5 > MIN) out.push([y - lo, x, z, y, y5, y5 - dlo]);
} }
out.sort((a, b) => b[0] - a[0]); const seen = [];
for (const o of out) { if (seen.some((s) => Math.hypot(s[1] - o[1], s[2] - o[2]) < 2)) continue; seen.push(o); if (seen.length > 30) break; console.log(`(${o[1].toFixed(1)}, ${o[2].toFixed(1)}) y ${o[3].toFixed(2)} data ${o[4].toFixed(2)} | above all 4 m around by ${o[0].toFixed(2)} (data ${o[5].toFixed(2)}) | ${near(o[1], o[2])}`); }
console.log('peaks', out.length); process.exit(0);
