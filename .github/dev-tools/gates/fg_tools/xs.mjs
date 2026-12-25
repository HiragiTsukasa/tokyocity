// xs.mjs lat,lon|x,z half [step] [dir°]: section across the street nearest to a place: ground | data 1 m | data 5 m | way (its height along the centre line)
import { createRequire } from 'module';
import { makeWorld, geo } from './wn.mjs';
const require = createRequire(import.meta.url), L = require('/tmp/claude-0/s/543019230490/scratchpad/terrain/tools/lib.cjs');
const pt = (s) => { const [u, v] = s.split(',').map(Number); return Math.abs(u) < 90 && v > 100 && v < 180 ? geo.lonLatToWorld(v, u) : { x: u, z: v }; };
const p = pt(process.argv[2]), H = +(process.argv[3] || 30), st = +(process.argv[4] || 2), M = await makeWorld(), ll = geo.worldToLonLat(p.x, p.z); await M.at(ll.lat, ll.lon, 1); const W = M.W;
const c0 = { ...W._cellCoord(p.x - H - 5, p.z - H - 5) }, c1 = { ...W._cellCoord(p.x + H + 5, p.z + H + 5) };
for (let gy = Math.min(c0.gy, c1.gy); gy <= Math.max(c0.gy, c1.gy); gy++) for (let gx = c0.gx; gx <= c1.gx; gx++) W.cells.set(gx * 1048576 + gy, M.cell(gx, gy));
let best = 1e9, tx = 1, tz = 0, nm = ''; const rs = new Set(); for (const c of W.cells.values()) for (const r of c.roads) if (!r.tunnel) rs.add(r);
for (const r of rs) { if (['path', 'rail', 'transit'].includes(r.cls) || r.elev) continue; const q = r.pts; for (let i = 0; i + 3 < q.length; i += 2) { const ex = q[i + 2] - q[i], ez = q[i + 3] - q[i + 1], l2 = ex * ex + ez * ez || 1, t = Math.max(0, Math.min(1, ((p.x - q[i]) * ex + (p.z - q[i + 1]) * ez) / l2)), d = Math.hypot(q[i] + ex * t - p.x, q[i + 1] + ez * t - p.z); if (d < best) { best = d; tx = ex / Math.sqrt(l2); tz = ez / Math.sqrt(l2); nm = r.cls + ' ' + (r.name || ''); } } }
if (process.argv[5] !== undefined) { const a = +process.argv[5] * Math.PI / 180; tx = Math.sin(a); tz = -Math.cos(a); }
console.log('across', nm, 'direction', (Math.atan2(tx, -tz) * 180 / Math.PI).toFixed(0), 'at', p.x.toFixed(1), p.z.toFixed(1), '(from left to right)');
const f = (v) => Number.isFinite(v) ? v.toFixed(2).padStart(7) : '     --';
for (let s = -H; s <= H + 1e-6; s += st) {
  const x = p.x - tz * s, z = p.z + tx * s, g = geo.worldToLonLat(x, z), h1 = await L.sampleLayer('dem1a_png', 17, g.lon, g.lat), h5 = M.t.heightAt(x, z); const ws = [];
  for (const r of rs) { const q = r.pts, rail = r.cls === 'rail' || r.cls === 'transit'; if (r.cls === 'path') continue; for (let i = 0; i + 3 < q.length; i += 2) { const ex = q[i + 2] - q[i], ez = q[i + 3] - q[i + 1], l2 = ex * ex + ez * ez; if (l2 < 1e-6) continue; const t = ((x - q[i]) * ex + (z - q[i + 1]) * ez) / l2; if (t < 0 || t > 1) continue; const cr = ((x - q[i]) * ez - (z - q[i + 1]) * ex) / Math.sqrt(l2), hw = r.width / 2, sw = cr > 0 || r.swSide !== 1 ? r.sidewalk : 0; if (Math.abs(cr) <= hw + sw) ws.push((Math.abs(cr) > hw ? 'pavement of ' : '') + r.cls + (r.layer ? ' L' + r.layer : '') + (r.elev ? ' elev' : '') + (r.di >= 0 ? ' deck' + (r.ey ? ' y ' + [...r.ey].filter((v) => v === v).slice(0, 1).map((v) => v.toFixed(1)) : '') : '')); } }
  console.log(s.toFixed(1).padStart(6), f(W.terrainY(x, z)), f(h1), f(h5), W._wetAt(x, z) ? ' WET' : '    ', [...new Set(ws)].join(' + '));
}
process.exit(0);
