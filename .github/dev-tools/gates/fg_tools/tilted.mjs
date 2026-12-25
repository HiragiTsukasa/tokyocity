// tilted.mjs lat,lon [min %]: carriageways in the 25 cells around a place that lie tilted, clustered, with the ways and levels around the worst station
import { makeWorld, geo, ROOT } from './wn.mjs';
const { Streets } = await import(ROOT + '/js/streets.js?' + (globalThis.VQ || 'v=4'));
const [lat, lon] = process.argv[2].split(',').map(Number), min = +(process.argv[3] || 20) / 100, M = await makeWorld(), W = M.W; await M.at(lat, lon, 1); const p0 = geo.lonLatToWorld(lon, lat), g0 = { ...W._cellCoord(p0.x, p0.z) }, C = [];
let st = null; const d0 = Streets.prototype.divide; Streets.prototype.divide = function (m) { st = this; return d0.call(this, m); };
for (let j = -2; j <= 2; j++) for (let i = -2; i <= 2; i++) { st = null; let c; try { c = M.cell(g0.gx + i, g0.gy + j); } catch (e) { continue; } c.st = st; W.cells.set(c.gx * 1048576 + c.gy, c); C.push(c); }
const H = [], seen = new Set();
for (const c of C) for (const r of c.roads) {
  if (r.tunnel || r.elev || r.di >= 0 || r.layer > 0 || ['path', 'rail', 'transit'].includes(r.cls) || r.sub === 'steps') continue;
  const p = r.pts, key = [p[0], p[1], p[p.length - 2], p[p.length - 1]].map((v) => v.toFixed(1)).join(); if (seen.has(key)) continue; seen.add(key);
  for (let i = 0; i + 3 < p.length; i += 2) { const ex = p[i + 2] - p[i], ez = p[i + 3] - p[i + 1], l = Math.hypot(ex, ez), e = r.width / 2 - 0.3; for (let s = 2; s < l; s += 4) { const x = p[i] + ex * s / l, z = p[i + 1] + ez * s / l, tx = ex / l, tz = ez / l, c1 = W._cellAt(x + tz * e, z - tx * e), c2 = W._cellAt(x - tz * e, z + tx * e); if (!c1 || !c2) continue; const a = W.terrainY(x + tz * e, z - tx * e), b = W.terrainY(x - tz * e, z + tx * e), f = Math.abs(a - b) / (2 * e); if (f > min) H.push({ f, r, x, z, a, b, y: W.terrainY(x, z), c: W._cellAt(x, z) }); } }
}
H.sort((a, b) => b.f - a.f); const L = [];
for (const h of H) { const n = L.find((q) => Math.hypot(q.x - h.x, q.z - h.z) < 30); if (n) { n.n++; continue; } h.n = 1; L.push(h); }
console.log(H.length * 4 + ' m tilted > ' + min * 100 + ' % in ' + L.length + ' places'); L.sort((a, b) => b.n - a.n);
for (const h of L.slice(0, +(process.argv[4] || 14))) {
  const g = geo.worldToLonLat(h.x, h.z), s = h.c.st, O = [];
  if (s) for (const w of s.list) { let b = 1e9, bs = 0; for (let q = 0; q <= w.len; q += 1) { const v = s._place(w, q), d = Math.hypot(v.x - h.x, v.z - h.z); if (d < b) { b = d; bs = q; } } if (b < w.hw + 6) O.push(`${w.rd.cls} w${w.rd.width.toFixed(1)} d${b.toFixed(1)} lev ${s.level(w, bs).toFixed(1)}${w.cap ? ' cap' + w.cap : ''}`); }
  const tr = []; for (const c of [h.c]) for (const l of c.rails || []) for (let i = 0; i + 3 < l.pts.length; i += 2) { const ex = l.pts[i + 2] - l.pts[i], ez = l.pts[i + 3] - l.pts[i + 1], t = Math.max(0, Math.min(1, ((h.x - l.pts[i]) * ex + (h.z - l.pts[i + 1]) * ez) / (ex * ex + ez * ez || 1))), d = Math.hypot(l.pts[i] + ex * t - h.x, l.pts[i + 1] + ez * t - h.z); if (d < 14) { tr.push(d.toFixed(0)); break; } }
  console.log(`${h.n * 4} m up to ${(h.f * 100).toFixed(0)} % ${h.r.cls} w${h.r.width.toFixed(1)} (${h.x.toFixed(1)},${h.z.toFixed(1)}) ${g.lat.toFixed(5)},${g.lon.toFixed(5)}: left ${h.a.toFixed(1)} mid ${h.y.toFixed(1)} right ${h.b.toFixed(1)} | ${O.join(' | ')}${tr.length ? ' | tracks at ' + tr.join(' ') + ' m' : ''}`);
}
process.exit(0);
