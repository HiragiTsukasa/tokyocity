// under.mjs [names|lat,lon …] [--list]: ways on the ground that pass below a deck: room there, and what the walking rule says
import { makeWorld, WT } from './wn.mjs';
const args = process.argv.slice(2), list = args.includes('--list'), names = args.filter((a) => !a.startsWith('--')), use = names.length ? names : WT.list.map((p) => p.name);
const PL = { ueno: [35.7138, 139.7773], shinagawa: [35.6285, 139.7387], meguro: [35.6338, 139.7155], hachioji: [35.6553, 139.3386], nerima: [35.7365, 139.6528], oji: [35.7526, 139.738], shinjuku: [35.6896, 139.7006], shibuya: [35.6595, 139.7005], tokyo: [35.6812, 139.7671] };
const T = { n: 0, ok: 0, low: 0, slab: 0 }; const per = [];
for (const nm of use) {
  const lp = WT.list.find((q) => q.name === nm), p = PL[nm] || (lp ? [lp.lat, lp.lon] : WT.P && WT.P[nm]) || nm.split(',').map(Number), M = await makeWorld(), tl = await M.at(p[0], p[1], 1), K = 8;
  const S = { n: 0, ok: 0, low: 0, slab: 0 }, seen = new Set(), rows = [];
  for (let cy = 0; cy < K; cy++) for (let cx = 0; cx < K; cx++) {
    const c = M.cell(tl.tx * K + cx, tl.ty * K + cy);
    for (const _ of M.W._tracks(c, tl));
    M.W.cells.clear(); M.W.cells.set(c.gx * 1048576 + c.gy, c); M.W._nDecks = c.decks.length;
    for (const rd of c.roads) {
      if (rd.tunnel || rd.elev || rd.cls === 'rail' || rd.cls === 'transit' || rd.cls === 'motorway') continue;
      for (const q of rd.parts || [rd]) {
        if (q.ey) continue;
        for (let i = 0; i + 3 < q.pts.length; i += 2) {
          const ax = q.pts[i], az = q.pts[i + 1], bx = q.pts[i + 2], bz = q.pts[i + 3];
          for (const d of c.decks) {
            if (d.ring || Math.max(ax, bx) < d.x0 || Math.min(ax, bx) > d.x1 || Math.max(az, bz) < d.z0 || Math.min(az, bz) > d.z1) continue;
            for (let k = 0; k + 3 < d.pts.length; k += 2) {
              const cx0 = d.pts[k], cz0 = d.pts[k + 1], ex = d.pts[k + 2] - cx0, ez = d.pts[k + 3] - cz0, rx = bx - ax, rz = bz - az, det = rx * ez - rz * ex; if (Math.abs(det) < 1e-9) continue;
              const t = ((cx0 - ax) * ez - (cz0 - az) * ex) / det, u = ((cx0 - ax) * rz - (cz0 - az) * rx) / det; if (t < 0 || t > 1 || u < 0 || u > 1) continue;
              const x = ax + rx * t, z = az + rz * t, h = d.ey[k / 2] + (d.ey[k / 2 + 1] - d.ey[k / 2]) * u, g = c.lat.heightAt(x, z), key = Math.round(x) + ',' + Math.round(z); if (seen.has(key)) continue; seen.add(key);
              const room = h - d.th - g; S.n++;
              if (room >= 1.9) S.ok++; else if (h - g > 0.65) { S.low++; rows.push(['low', x.toFixed(0), z.toFixed(0), rd.cls, rd.sub || '', rd.name || '', 'under', d.rail ? 'rail' : 'way', 'top-ground', (h - g).toFixed(2), 'room', room.toFixed(2)]); } else if (d.rail && h - g > 0.35) { S.slab++; rows.push(['slab', x.toFixed(0), z.toFixed(0), rd.cls, rd.sub || '', rd.name || '', 'rail', (h - g).toFixed(2)]); } else S.ok++;
            }
          }
        }
      }
    }
  }
  for (const k in T) T[k] += S[k]; per.push([nm, S, rows]);
  if (S.low + S.slab) { console.log(nm.padEnd(18), 'ways below decks', S.n, 'room >= 1.9 or level', S.ok, 'low', S.low, 'slab', S.slab); if (list) for (const r of rows.slice(0, 30)) console.log('    ', r.join(' ')); }
}
console.log(T); process.exit(0);
