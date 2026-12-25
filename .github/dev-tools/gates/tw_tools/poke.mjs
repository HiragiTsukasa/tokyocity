// node poke.mjs <names|lat,lon> [--list]: does the ground stick out of a bridge deck? (real World; every 0.5 m along and across each deck, on land)
import { makeWorld, WT } from './wn.mjs';
import { deckAt } from '/home/user/tokyocity/js/water.js';
const A = process.argv.slice(2), LIST = A.includes('--list');
const PL = { shinagawa: [35.6285, 139.7387], ueno: [35.7138, 139.7773], shibuya: [35.6585, 139.7013], sbg: [35.6556, 139.7050], ocha: [35.7003, 139.7636] };
const inR = (r, x, z) => { let c = false; for (let i = 0, n = r.length >> 1, j = n - 1; i < n; j = i++) { if ((r[i * 2 + 1] > z) !== (r[j * 2 + 1] > z) && x < (r[j * 2] - r[i * 2]) * (z - r[i * 2 + 1]) / (r[j * 2 + 1] - r[i * 2 + 1]) + r[i * 2]) c = !c; } return c; };
for (const nm of A.filter((s) => !s.startsWith('--'))) {
  const p = PL[nm] || WT.P[nm] || nm.split(',').map(Number), M = await makeWorld(), tl = await M.at(p[0], p[1], 1), K = 8, rows = [], O = {}; let pts = 0, bad = 0, decks = 0, badD = 0;
  for (let cy = 0; cy < K; cy++) for (let cx = 0; cx < K; cx++) {
    const c = M.cell(tl.tx * K + cx, tl.ty * K + cy); if (!c || !c.decks) continue;
    for (const d of c.decks) {
      if (d.rail || d.ring) continue; decks++;
      const q = d.pts, n = q.length >> 1; let worst = 0, wx = 0, wz = 0, end = 0, L = 0, tot = 0; for (let i = 0; i + 1 < n; i++) tot += Math.hypot(q[i * 2 + 2] - q[i * 2], q[i * 2 + 3] - q[i * 2 + 1]);
      for (let i = 0; i + 1 < n; i++) { const ax = q[i * 2], az = q[i * 2 + 1], ex = q[i * 2 + 2] - ax, ez = q[i * 2 + 3] - az, l = Math.hypot(ex, ez), m = Math.max(1, Math.ceil(l / 0.5));
        for (let k = 0; k <= m; k++) for (let o = -d.r + 0.2; o <= d.l - 0.2; o += 0.5) { const x = ax + ex * k / m + ez / l * o, z = az + ez * k / m - ex / l * o; if (x < c.x0 || x > c.x1 || z < c.z0 || z > c.z1) continue; if (c.water.some((r) => inR(r, x, z))) continue; if (c.beds && c.beds.cut && M.W.terrainY && c.lat.heightAt(x, z) - 1 > d.ey[i]) continue;
          const y = d.ey[i] + (d.ey[i + 1] - d.ey[i]) * k / m, g = c.lat.heightAt(x, z) - y - (d.path ? 0.02 : 0.03); pts++; if (g > 0.005) { bad++; if (g > worst) { worst = g; wx = x; wz = z; end = Math.min(L + l * k / m, tot - L - l * k / m); } } }
        L += l; }
      if (worst > 0.005) { badD++; rows.push([worst, wx, wz, end, d.path ? 'path' : d.rd.cls, d.rd.di, d.rd.of ? 'mate' : '']); }
    }
  }
  rows.sort((a, b) => b[0] - a[0]);
  console.log(nm, 'deck parts', decks, 'with ground above them', badD, 'points', (bad / pts * 100).toFixed(2) + ' %', 'worst m', rows.length ? rows.slice(0, 5).map((r) => r[0].toFixed(2)).join(' ') : 0);
  if (LIST) for (const r of rows.slice(0, 14)) console.log('   +' + r[0].toFixed(3), 'at', r[1].toFixed(1) + ',' + r[2].toFixed(1), 'from the end', r[3].toFixed(1), r[4], r[5], r[6]);
}
process.exit(0);
