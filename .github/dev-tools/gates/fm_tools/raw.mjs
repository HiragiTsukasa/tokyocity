// wall triangles of a cut model near a point, as they came and as they are now: node raw.mjs place tile#i x,z [r]
import { bench, ROOT } from './pbench.mjs';
import { PL } from './places.mjs';
const [lat, lon] = PL[process.argv[2]], B = await bench({ lat, lon }), { pl, W } = B, [key, n] = process.argv[3].split('#'), i = +n, t = pl.tiles.get(key), [x, z] = process.argv[4].split(',').map(Number), r = +(process.argv[5] || 0.3), C = t.cut.get(i);
const show = (name, P, tri) => { const p = tri.map((v) => [P[v * 3] + t.ox, P[v * 3 + 1], P[v * 3 + 2] + t.oz]); const ux = p[1].map((a, j) => a - p[0][j]), uv = p[2].map((a, j) => a - p[0][j]), N = [ux[1] * uv[2] - ux[2] * uv[1], ux[2] * uv[0] - ux[0] * uv[2], ux[0] * uv[1] - ux[1] * uv[0]], l = Math.hypot(...N) || 1;
  // distance of the point from the triangle's horizontal trace
  if (Math.abs(N[1] / l) > 0.5) return; let d = 1e9; for (let e = 0; e < 3; e++) { const a = p[e], b = p[(e + 1) % 3], ex = b[0] - a[0], ez = b[2] - a[2], l2 = ex * ex + ez * ez; const u = l2 ? Math.max(0, Math.min(1, ((x - a[0]) * ex + (z - a[2]) * ez) / l2)) : 0; d = Math.min(d, Math.hypot(a[0] + ex * u - x, a[2] + ez * u - z)); }
  if (d > r) return; console.log(name, 'n', N.map((a) => (a / l).toFixed(3)).join(' '), 'p', ((p[0][0] - t.ox) * N[0] / l + (p[0][2] - t.oz) * N[2] / l).toFixed(3), 'y', Math.min(...p.map((q) => q[1])).toFixed(2), '…', Math.max(...p.map((q) => q[1])).toFixed(2), p.map((q) => '(' + q.map((a) => a.toFixed(1)).join(' ') + ')').join(' ')); };
for (let k = 0; k < t.meshes.length; k++) { const X = pl._tris(t, k), g = t.meshes[k].geometry, P = g.attributes.position.array;
  for (let u = X.off[i]; u < X.off[i + 1]; u++) { const f = X.list[u] * 3; show('raw  m' + k, P, [0, 1, 2].map((e) => X.I ? X.I[f + e] : f + e)); }
  const ix = g.index ? g.index.array : null, cnt = ix ? g.index.count : t.bids[k].length; for (let f = 0; f < cnt; f += 3) { const v = [0, 1, 2].map((e) => (ix ? ix[f + e] : f + e)); if (t.bids[k][v[0]] === i) show('now  m' + k, P, v); } }
console.log('seat', t.seat[i], 'lines here'); for (const L of C.walls.values()) for (const w of L) { const lx = x - t.ox, lz = z - t.oz, d = Math.abs(lx * w.nx + lz * w.nz - w.p), s = lz * w.nx - lx * w.nz; if (d < 0.6 && s > w.s0 - 0.5 && s < w.s1 + 0.5) console.log('   line n', w.nx.toFixed(4), w.nz.toFixed(4), 'p', w.p.toFixed(3), 'd', d.toFixed(3), 's', s.toFixed(1), 'of', w.s0.toFixed(1), w.s1.toFixed(1), JSON.stringify(w.cuts.map((c) => c.map((v) => +v.toFixed(1))))); }
process.exit(0);
