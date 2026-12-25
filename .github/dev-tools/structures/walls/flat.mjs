// slope of the ground beside every part: fl from 1.5 to 7 m beyond the foot, fh from 1.5 to 7 m beyond the head (median over places every 4 m); added to the parts of work/w2
//   node flat.mjs [x_y ...]      (all tiles: about 2 minutes)
import fs from 'fs'; import * as G from './geo.mjs';
const med = (a) => { if (!a.length) return 9; a.sort((x, y) => x - y); return a[a.length >> 1]; }; const T0 = Date.now(); let n = 0;
for (const [tx, ty] of process.argv[2] ? process.argv.slice(2).map((s) => s.split('_').map(Number)) : G.TILES) { const f = `${G.ME}/work/w2/${tx}_${ty}.json`; if (!fs.existsSync(f)) continue; const D = JSON.parse(fs.readFileSync(f, 'utf8')), g = G.readGrid(tx, ty); if (!g) continue;
  for (const q of D.parts) { const lo = [], hi = [], r = Math.max(0, q.w - 1.25) / 2, m = q.f.length; let S = 0, next = Math.min(2, q.L / 2); for (let j = 1; j < m; j++) { const ax = q.p[j * 2 - 2], az = q.p[j * 2 - 1], ex = q.p[j * 2] - ax, ez = q.p[j * 2 + 1] - az, l = Math.hypot(ex, ez); if (!l) continue; const nx = ez / l, nz = -ex / l; while (next <= S + l) { const t = (next - S) / l, x = ax + ex * t, z = az + ez * t, a = r + 1.5, b = r + 7, L0 = g.at(x - nx * a, z - nz * a), L1 = g.at(x - nx * b, z - nz * b), H0 = g.at(x + nx * a, z + nz * a), H1 = g.at(x + nx * b, z + nz * b); if (L0 === L0 && L1 === L1) lo.push(Math.abs(L0 - L1) / 5.5); if (H0 === H0 && H1 === H1) hi.push(Math.abs(H1 - H0) / 5.5); next += 4; } S += l; }
    q.fl = +med(lo).toFixed(2); q.fh = +med(hi).toFixed(2); }
  fs.writeFileSync(f, JSON.stringify(D)); if (!(++n % 50)) console.log(n, ((Date.now() - T0) / 1000).toFixed(0) + ' s'); }
console.log('tiles', n, ((Date.now() - T0) / 1000).toFixed(0) + ' s');
