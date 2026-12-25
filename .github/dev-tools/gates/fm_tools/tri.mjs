// triangles of real models that a ray hits, before cutting and after: node tri.mjs place x0,z0,x1,z1 [up]
import { bench, triIndex, ROOT } from './pbench.mjs';
import { PL } from './places.mjs';
const [lat, lon] = PL[process.argv[2]], B = await bench({ lat, lon }), { pl, W, X, Z } = B, H = triIndex(pl, X, Z, 380);
const [x0, z0, x1, z1] = process.argv[3].split(',').map(Number), up = +(process.argv[4] || 1.2), y0 = W.terrainY(x0, z0) + up, y1 = W.terrainY(x1, z1) + up;
for (const h of H.hits([x0, y0, z0], [x1, y1, z1], true)) {
  console.log(h.t.key + '#' + h.i, 'mesh', h.k, 'f', h.f.toFixed(3), 'at', h.at.map((v) => v.toFixed(2)).join(' '), 'seat', h.i >= 0 ? h.t.seat[h.i].toFixed(2) : '');
  const near = [];
  if (h.i >= 0) for (let k = 0; k < h.t.meshes.length; k++) { const g = h.t.meshes[k].geometry, P = g.attributes.position.array, ix = g.index ? g.index.array : null, bid = h.t.bids[k], n = ix ? g.index.count : bid.length;
    for (let f = 0; f < n; f += 3) { const v = [0, 1, 2].map((e) => (ix ? ix[f + e] : f + e)); if (bid[v[0]] !== h.i) continue; const p = v.map((e) => [P[e * 3] + h.t.ox, P[e * 3 + 1], P[e * 3 + 2] + h.t.oz]);
      const mx = Math.min(...p.map((q) => q[0])), Mx = Math.max(...p.map((q) => q[0])), mz = Math.min(...p.map((q) => q[2])), Mz = Math.max(...p.map((q) => q[2])); if (mx - 0.3 > h.at[0] || Mx + 0.3 < h.at[0] || mz - 0.3 > h.at[2] || Mz + 0.3 < h.at[2]) continue;
      const ux = p[1].map((a, j) => a - p[0][j]), uv = p[2].map((a, j) => a - p[0][j]), nn = [ux[1] * uv[2] - ux[2] * uv[1], ux[2] * uv[0] - ux[0] * uv[2], ux[0] * uv[1] - ux[1] * uv[0]], l = Math.hypot(...nn) || 1; if (Mx - mx + Mz - mz < 60) near.push('     n ' + nn.map((a) => (a / l).toFixed(2)).join(' ') + '  ' + p.map((q) => '(' + q.map((a) => a.toFixed(1)).join(' ') + ')').join(' ')); } }
  for (const l of near.slice(0, 14)) console.log(l);
}
process.exit(0);
