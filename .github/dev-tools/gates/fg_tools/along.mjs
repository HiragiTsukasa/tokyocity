// along.mjs x,z [r]: all ways within r m of a place, with their layer / elev / ends, and the drawn ground along the middle of each (every metre of the part within 14 m), its half width to the left and right
import { makeWorld, geo } from './wn.mjs';
const [x, z] = process.argv[2].split(',').map(Number), R = +(process.argv[3] || 6), M = await makeWorld(), ll = geo.worldToLonLat(x, z); await M.at(ll.lat, ll.lon, 1); const W = M.W;
const c0 = { ...W._cellCoord(x - 40, z - 40) }, c1 = { ...W._cellCoord(x + 40, z + 40) };
for (let gy = Math.min(c0.gy, c1.gy); gy <= Math.max(c0.gy, c1.gy); gy++) for (let gx = c0.gx; gx <= c1.gx; gx++) W.cells.set(gx * 1048576 + gy, M.cell(gx, gy));
const rs = new Set(); for (const c of W.cells.values()) for (const r of c.roads) rs.add(r);
for (const r of rs) { const q = r.pts; let d = 1e9; for (let i = 0; i + 3 < q.length; i += 2) { const ex = q[i + 2] - q[i], ez = q[i + 3] - q[i + 1], l2 = ex * ex + ez * ez || 1, t = Math.max(0, Math.min(1, ((x - q[i]) * ex + (z - q[i + 1]) * ez) / l2)); d = Math.min(d, Math.hypot(q[i] + ex * t - x, q[i + 1] + ez * t - z)); }
  if (d > R) continue; const e = q.length - 2;
  console.log(`${d.toFixed(1)} m ${r.cls} ${r.name || ''} L${r.layer} di ${r.di} w ${r.width.toFixed(1)} sw ${r.sidewalk} ${r.elev ? 'ELEV' : ''} ${r.bridge ? 'bridge' : ''} ${r.tunnel ? 'TUNNEL' : ''} cap ${r.cap} (${q[0].toFixed(1)}, ${q[1].toFixed(1)}) → (${q[e].toFixed(1)}, ${q[e + 1].toFixed(1)}) n ${q.length / 2} ${r.ey ? 'ey ' + [...r.ey].map((v) => v.toFixed(1)).join(' ') : ''}`);
  if (r.elev || r.tunnel) continue;
  for (const o of [-0.45, 0, 0.45]) { const Y = []; for (let i = 0; i + 3 < q.length; i += 2) { const ex = q[i + 2] - q[i], ez = q[i + 3] - q[i + 1], l = Math.hypot(ex, ez); for (let s = 0; s < l; s += 1) { const X = q[i] + ex * s / l - ez / l * o * r.width, Z = q[i + 1] + ez * s / l + ex / l * o * r.width; if (Math.hypot(X - x, Z - z) < 14 && W._cellAt(X, Z)) Y.push(W.terrainY(X, Z).toFixed(1)); } } console.log('     ', o.toFixed(2).padStart(5), Y.join(' ')); }
}
process.exit(0);
