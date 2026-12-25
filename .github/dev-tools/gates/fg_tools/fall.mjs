// fall.mjs name:lat,lon …: cross fall of all carriageways on the ground (no paths, stairs, tunnels, bridges) in the 9 cells around a place: median / p90 / share over 8 %, 20 %
import { makeWorld, geo, ROOT } from './wn.mjs';
for (const a of process.argv.slice(2)) {
  const [nm, ll] = a.split(':'), [lat, lon] = ll.split(',').map(Number), M = await makeWorld(), W = M.W, tl = await M.at(lat, lon, 1), p0 = geo.lonLatToWorld(lon, lat), g0 = { ...W._cellCoord(p0.x, p0.z) }, V = [], C = [];
  for (let j = -2; j <= 2; j++) for (let i = -2; i <= 2; i++) { let c; try { c = M.cell(g0.gx + i, g0.gy + j); } catch (e) { continue; } W.cells.set(c.gx * 1048576 + c.gy, c); C.push(c); }
  const seen = new Set();
  for (const c of C) for (const r of c.roads) {
    if (r.tunnel || r.elev || r.di >= 0 || r.layer > 0 || ['path', 'rail', 'transit'].includes(r.cls) || r.sub === 'steps') continue;
    const p = r.pts, key = [p[0], p[1], p[p.length - 2], p[p.length - 1]].map((v) => v.toFixed(1)).join(); if (seen.has(key)) continue; seen.add(key);
    for (let i = 0; i + 3 < p.length; i += 2) { const ex = p[i + 2] - p[i], ez = p[i + 3] - p[i + 1], l = Math.hypot(ex, ez), e = r.width / 2 - 0.3; for (let s = 2; s < l; s += 4) { const x = p[i] + ex * s / l, z = p[i + 1] + ez * s / l, tx = ex / l, tz = ez / l, c1 = W._cellAt(x + tz * e, z - tx * e), c2 = W._cellAt(x - tz * e, z + tx * e); if (!c1 || !c2) continue; V.push(Math.abs(W.terrainY(x + tz * e, z - tx * e) - W.terrainY(x - tz * e, z + tx * e)) / (2 * e)); } }
  }
  V.sort((a, b) => a - b); const q = (f) => (V[Math.floor(f * V.length)] * 100).toFixed(1), o = (t) => (V.filter((v) => v > t).length / V.length * 100).toFixed(1);
  console.log(`${nm}: ${V.length} stations, cross fall median ${q(0.5)} p90 ${q(0.9)} p99 ${q(0.99)} %, over 8 %: ${o(0.08)} %, over 20 %: ${o(0.2)} %`);
}
process.exit(0);
