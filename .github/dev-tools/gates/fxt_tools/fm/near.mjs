// ROOT=… node near.mjs place x,z[,r] …   walls (triangles) that stand in the way 0.5 m over the ground near a point: building, foot over its lowest vertex, and the distance to the nearest wall line
import { bench, triIndex } from './pbench.mjs';
import { PL } from './places.mjs';
const at = PL[process.argv[2]] || process.argv[2].split(':').map(Number), B = await bench({ lat: at[0], lon: at[1], R: 300 }), W = B.W, idx = triIndex(B.pl, B.X, B.Z, 280), D = idx.D, n = D.length / 9, low = new Map();
for (let k = 0; k < n; k++) { const [t, i] = idx.own(k); if (i < 0 || i >= 65535) continue; const key = t.key + '#' + i, m = Math.min(D[k * 9 + 1], D[k * 9 + 4], D[k * 9 + 7]); if (!(low.get(key) <= m)) low.set(key, m); }
const dl = (x, z) => { let m = 9; for (const w of W._walls.values()) { const S = w.segs, it = w.items; for (let i = 0; i < it.length; i += 6) for (let k = it[i + 4] * 4, e = k + it[i + 5] * 4; k < e; k += 4) { const ax = S[k] + w.ox, az = S[k + 1] + w.oz, ex = S[k + 2] - S[k], ez = S[k + 3] - S[k + 1], l2 = ex * ex + ez * ez; let u = l2 ? ((x - ax) * ex + (z - az) * ez) / l2 : 0; u = Math.max(0, Math.min(1, u)); m = Math.min(m, Math.hypot(ax + ex * u - x, az + ez * u - z)); } } return m; };
for (const a of process.argv.slice(3)) { const [X, Z, r = 2] = a.split(',').map(Number), y = W.terrainY(X, Z), seen = new Set(); console.log(`== ${a}: ground ${y.toFixed(2)}`);
  for (let k = 0; k < n; k++) { const v = [0, 1, 2].map((j) => [D[k * 9 + j * 3], D[k * 9 + j * 3 + 1], D[k * 9 + j * 3 + 2]]), ys = v.map((p) => p[1]); if (Math.min(...ys) > y + 1.2 || Math.max(...ys) < y + 0.5) continue;
    const xs = v.map((p) => p[0]), zs = v.map((p) => p[2]); if (Math.min(...xs) > X + r || Math.max(...xs) < X - r || Math.min(...zs) > Z + r || Math.max(...zs) < Z - r) continue;
    const u = [v[1][0] - v[0][0], v[1][1] - v[0][1], v[1][2] - v[0][2]], w = [v[2][0] - v[0][0], v[2][1] - v[0][1], v[2][2] - v[0][2]], N = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]], l = Math.hypot(...N); if (Math.abs(N[1]) > 0.1 * l) continue;
    let p = 0, q = 1, best = -1; for (const [a, b] of [[0, 1], [1, 2], [2, 0]]) { const m = Math.hypot(v[a][0] - v[b][0], v[a][2] - v[b][2]); if (m > best) { best = m; p = a; q = b; } }
    const [t, i] = idx.own(k), key = t.key + '#' + i, s = `${key} [${v[p][0].toFixed(2)},${v[p][2].toFixed(2)} – ${v[q][0].toFixed(2)},${v[q][2].toFixed(2)}]`; if (seen.has(s)) continue; seen.add(s);
    const mx = (v[p][0] + v[q][0]) / 2, mz = (v[p][2] + v[q][2]) / 2; console.log('  ', s, 'long', best.toFixed(2), 'foot over the lowest floor', (Math.min(...ys) - low.get(key)).toFixed(2), 'line at', dl(mx, mz).toFixed(2), 'lines', i >= 0 ? t.bld[i * 12 + 9] : ''); } }
process.exit(0);
