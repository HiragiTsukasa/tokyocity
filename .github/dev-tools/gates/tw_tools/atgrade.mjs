// node atgrade.mjs <names>: places where a track is drawn on a street surface that is off its own level, and what way that is
import { makeWorld, WT } from './wn.mjs';
const PL = { yotsuya: [35.6862, 139.7305], ueno: [35.7138, 139.7773], shinagawa: [35.6285, 139.7387], meguro: [35.6338, 139.7155], hachioji: [35.6553, 139.3386], okutama: [35.8095, 139.0967], nerima: [35.7365, 139.6528], shinjuku: [35.6892, 139.7004], shibuya: [35.6585, 139.7013], tokyo: [35.6812, 139.7671], oji: [35.7528, 139.7378], tama: [35.6365, 139.4460], ome: [35.7905, 139.2580] };
const near = (p, x, z) => { let b = 1e9; for (let i = 0; i + 3 < p.length; i += 2) { const ex = p[i + 2] - p[i], ez = p[i + 3] - p[i + 1], l = ex * ex + ez * ez || 1; let t = ((x - p[i]) * ex + (z - p[i + 1]) * ez) / l; t = t < 0 ? 0 : t > 1 ? 1 : t; b = Math.min(b, Math.hypot(x - p[i] - ex * t, z - p[i + 1] - ez * t)); } return b; };
for (const nm of process.argv.slice(2)) {
  const p = PL[nm] || WT.P[nm] || nm.split(',').map(Number), M = await makeWorld(), tl = await M.at(p[0], p[1], 1), out = [];
  for (let cy = 0; cy < 8; cy++) for (let cx = 0; cx < 8; cx++) {
    const c = M.cell(tl.tx * 8 + cx, tl.ty * 8 + cy); for (const _ of M.W._tracks(c, tl));
    for (const t of c.tracks || []) {
      const P = M.W.tracks.profile(M.W._records(tl, c.gx, c.gy).roads[c.roads.indexOf(t.rd)], M.W.hydro.of(tl));
      for (let i = 0; i < t.y.length; i++) {
        const x = t.pts[i * 2], z = t.pts[i * 2 + 1]; let b = 1e9, py = NaN;
        for (let q = 0; q + 1 < P.n; q++) { const ax = P.p[q * 2], az = P.p[q * 2 + 1], ex = P.p[q * 2 + 2] - ax, ez = P.p[q * 2 + 3] - az, l = ex * ex + ez * ez || 1; let u = ((x - ax) * ex + (z - az) * ez) / l; u = u < 0 ? 0 : u > 1 ? 1 : u; const d = Math.hypot(x - ax - ex * u, z - az - ez * u); if (d < b) { b = d; py = P.y[q] + (P.y[q + 1] - P.y[q]) * u; } }
        const d = t.y[i] - py; if (!(Math.abs(d) > 0.2)) continue;
        let w = null, wd = 1e9; for (const r of c.roads) if (r.cls !== 'rail' && r.cls !== 'transit' && !r.tunnel) for (const q of r.parts || [r]) if (!q.ey) { const e = near(q.pts, x, z) - r.width / 2 - r.sidewalk; if (e < wd) { wd = e; w = r; } }
        const plate = c.railCrossings && [...c.railCrossings].some((q) => { const r = q.ring || q; return false; });
        out.push({ x, z, d, cls: w && w.cls, sub: w && w.sub, name: w && w.name, wd, sv: t.rd.service, tc: t.rd.cls });
      }
    }
  }
  const G = []; for (const o of out) { let g = G.find((h) => Math.hypot(h.x - o.x, h.z - o.z) < 25); if (!g) G.push(g = { ...o, n: 0, m: 0 }); g.n++; if (Math.abs(o.d) > Math.abs(g.m)) g.m = o.d; }
  console.log(nm, 'places', G.length); for (const g of G.sort((a, b) => Math.abs(b.m) - Math.abs(a.m)).slice(0, 14)) console.log('  ', g.x.toFixed(1), g.z.toFixed(1), 'n', g.n, 'max', g.m.toFixed(2), g.tc, '|', g.cls, g.sub, g.name || '', g.wd.toFixed(1));
}
process.exit(0);
