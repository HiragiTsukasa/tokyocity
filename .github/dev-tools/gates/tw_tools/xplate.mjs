// node xplate.mjs <names> [--list]: metres of track (as drawn) inside carriageways on the ground, with and without a crossing plate over the ballast
import { makeWorld, WT } from './wn.mjs';
const LIST = process.argv.includes('--list');
const PL = { shinagawa: [35.6285, 139.7387], nerima: [35.7365, 139.6528], hachioji: [35.6553, 139.3386], shibuya: [35.6585, 139.7013], oji: [35.7528, 139.7378], tama: [35.6365, 139.4460], ueno: [35.7138, 139.7773], shinjuku: [35.6896, 139.7006], ome: [35.7885, 139.2645] };
const segd = (ax, az, bx, bz, x, z) => { const ex = bx - ax, ez = bz - az, l = ex * ex + ez * ez, t = l > 1e-9 ? Math.max(0, Math.min(1, ((x - ax) * ex + (z - az) * ez) / l)) : 0; return [Math.hypot(ax + ex * t - x, az + ez * t - z), t]; };
for (const nm of process.argv.slice(2).filter((a) => !a.startsWith('--'))) {
  const p = PL[nm] || WT.P[nm] || nm.split(',').map(Number), M = await makeWorld(), tl = await M.at(p[0], p[1], 1), rows = [];
  let pav = 0, npav = 0, odd = 0, inRoad = 0, plate = 0, bare = 0, low = 0, along = 0;
  for (let cy = 0; cy < 8; cy++) for (let cx = 0; cx < 8; cx++) {
    const c = M.cell(tl.tx * 8 + cx, tl.ty * 8 + cy); for (const _ of M.W._tracks(c, tl)); if (!c.tracks || !c.tracks.length) continue;
    // carriageways on the ground: of this cell and the ones around
    const roads = [], pl = [];
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      const gx = tl.tx * 8 + cx + dx, gy = tl.ty * 8 + cy + dy, t2 = M.W._tiles.get(Math.floor(gx / 8) * 1048576 + Math.floor(gy / 8)); if (!t2) continue;
      const R = M.W._split(t2, M.W._records(t2, gx, gy));
      for (const r of R.ground) if (!r.tunnel && !r.elev && !/rail|transit|path/.test(r.cls)) roads.push(r);
      const x = R.flat.plates; for (let i = 0; i + 7 < x.length; i += 8) pl.push(x.slice ? Array.from(x.slice(i, i + 8)) : Array.from(x.subarray(i, i + 8)));
    }
    for (const L of c.tracks) { if (L.kind === 'paved') { let l = 0; for (let i = 0; i + 1 < L.y.length; i++) l += Math.hypot(L.pts[i*2+2]-L.pts[i*2], L.pts[i*2+3]-L.pts[i*2+1]); pav += l; npav++; if (L.k0 !== L.k0 || L.k1 !== L.k1 || Math.abs(L.k0) > 1.9 || Math.abs(L.k1) > 1.9) odd++; continue; }
      const n = L.y.length;
      for (let i = 0; i + 1 < n; i++) {
        const ax = L.pts[i * 2], az = L.pts[i * 2 + 1], bx = L.pts[i * 2 + 2], bz = L.pts[i * 2 + 3], l = Math.hypot(bx - ax, bz - az), m = Math.max(1, Math.round(l));
        for (let k = 0; k < m; k++) {
          const t = (k + 0.5) / m, x = ax + (bx - ax) * t, z = az + (bz - az) * t, y = L.y[i] + (L.y[i + 1] - L.y[i]) * t;
          let r = null, e = 1e9; for (const q of roads) { if (x < q.x0 - 12 || x > q.x1 + 12 || z < q.z0 - 12 || z > q.z1 + 12) continue; for (let j = 0; j + 3 < q.pts.length; j += 2) { const d = segd(q.pts[j], q.pts[j + 1], q.pts[j + 2], q.pts[j + 3], x, z)[0] - q.width / 2; if (d < e) { e = d; r = q; } } }
          if (e > -0.2) continue;
          inRoad += l / m; const h = c.lat.heightAt(x, z);
          if (Math.abs(h - y) > 1) { continue; }
          let on = false; for (const q of pl) { const dx = x - q[0], dz = z - q[1], u = Math.abs(dx * q[2] + dz * q[3]), v = Math.abs(dx * q[3] - dz * q[2]); if (u < q[5] && v < q[4]) { on = true; break; } }
          if (on && y - h < 0.088) plate += l / m; else { const row = [x.toFixed(1), z.toFixed(1), on ? 'plate too low' : 'no plate', 'track-road', (y - h).toFixed(2), r.cls, 'w' + r.width.toFixed(1), 'di', r.di]; if (on) low += l / m; else bare += l / m; rows.push(row.join(' ')); }
        }
      }
    }
  }
  console.log(nm, 'track in carriageways', inRoad.toFixed(0), 'm; plate', plate.toFixed(0), 'no plate', bare.toFixed(0), 'plate below ballast', low.toFixed(0), '| let into the road', pav.toFixed(0), 'm in', npav, 'pieces, odd ends', odd);
  if (LIST) for (let i = 0; i < rows.length && i < 400; i += Math.max(1, Math.floor(rows.length / 30))) console.log('  ', rows[i]);
}
process.exit(0);
