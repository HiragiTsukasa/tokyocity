// ROOT=… node why.mjs place tile#i,x,z …   the walls of a building near a point (from its triangles) and its wall lines
import { bench, triIndex } from './pbench.mjs';
import { PL } from './places.mjs';
const at = PL[process.argv[2]] || process.argv[2].split(":").map(Number), B = await bench({ lat: at[0], lon: at[1], R: 300 }), W = B.W, idx = triIndex(B.pl, B.X, B.Z, 280), D = idx.D, n = D.length / 9;
for (const a of process.argv.slice(3)) { const [ki, x, z] = a.split(','), [key, i] = ki.split('#'), X = +x, Z = +z, t = B.pl._shown.find((t) => t.key === key), o = i * 12; let lo = 1e9, hi = -1e9; const near = [];
  // every triangle of the building
  for (let k = 0; k < n; k++) { const e = [0, 1, 2].map((j) => [D[k * 9 + j * 3], D[k * 9 + j * 3 + 1], D[k * 9 + j * 3 + 2]]); const h = idx.own ? idx.own(k) : null; if (h && (h[0] !== t || h[1] !== +i)) continue; if (!h) break; for (const v of e) { lo = Math.min(lo, v[1]); hi = Math.max(hi, v[1]); }
    if (e.every((v) => Math.hypot(v[0] - X, v[2] - Z) > 6)) continue; const ny = (e[1][2] - e[0][2]) * (e[2][0] - e[0][0]) - (e[1][0] - e[0][0]) * (e[2][2] - e[0][2]), nx = (e[1][1] - e[0][1]) * (e[2][2] - e[0][2]) - (e[1][2] - e[0][2]) * (e[2][1] - e[0][1]), nz = (e[1][0] - e[0][0]) * (e[2][1] - e[0][1]) - (e[1][1] - e[0][1]) * (e[2][0] - e[0][0]), l = Math.hypot(nx, ny, nz); if (Math.abs(ny / l) < 0.05) near.push([Math.min(...e.map((v) => v[1])), Math.max(...e.map((v) => v[1])), e.map((v) => v[0].toFixed(2) + ',' + v[2].toFixed(2)).join(' ')]); }
  console.log(`== ${a}: lowest ${lo.toFixed(2)} highest ${hi.toFixed(2)}, ground ${W.terrainY(X, Z).toFixed(2)}, seat y ${t.bld[o + 10]}, lines ${t.bld[o + 9]}`); const lim = lo + 1;
  for (const v of near.sort((p, q) => p[0] - q[0]).slice(0, 26)) console.log('   ', v[0].toFixed(2), '..', v[1].toFixed(2), v[0] < lim ? '' : 'NOT ON ITS LOWEST FLOOR', v[2]); }
process.exit(0);
