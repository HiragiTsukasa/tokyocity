// profiles of the tracks as they are drawn: node rails.mjs <names or lat,lon …> [--list]
// per track record (cut at cell borders): height every metre on its centre line (deck height on decks);
// g10 = steepest gradient over 10 m, wave = largest distance from the straight line fitted over ±20 m, cant = tilt across the rails
import { makeWorld, WT, K } from './wn.mjs';
import { deckAt } from '/home/user/tokyocity/js/water.js?v=4';
const PL = { yotsuya: [35.6862, 139.7305], ueno: [35.7138, 139.7773], shinagawa: [35.6285, 139.7387], meguro: [35.6338, 139.7155], hachioji: [35.6553, 139.3386], okutama: [35.8095, 139.0967], nerima: [35.7365, 139.6528], shinjuku: [35.6892, 139.7004], shibuya: [35.6585, 139.7013], tokyo: [35.6812, 139.7671], oji: [35.7528, 139.7378], tama: [35.6365, 139.4460], ome: [35.7905, 139.2580] };
const A = process.argv.slice(2).filter((a) => !a.startsWith('--')), LIST = process.argv.includes('--list');
const MISS = { n: 0 };
const q = (a, f) => a.length ? a[Math.min(a.length - 1, Math.floor(f * a.length))] : NaN, f2 = (v) => v.toFixed(2);
for (const nm of A) {
  const p = PL[nm] ? { name: nm, lat: PL[nm][0], lon: PL[nm][1] } : nm.includes(',') ? { name: nm, lat: +nm.split(',')[0], lon: +nm.split(',')[1] } : WT.list.find((q) => q.name === nm);
  const { W, at, cell } = await makeWorld(), tile = await at(p.lat, p.lon, 1);
  const KN = ['ground', 'bridge', 'viaduct'], BY = [0, 1, 2].map(() => ({ G: [], WV: [], CT: [], len: 0 })); const G = [], WV = [], CT = [], rows = []; let len = 0;
  for (let cy = 0; cy < K; cy++) for (let cx = 0; cx < K; cx++) {
    const c = cell(tile.tx * K + cx, tile.ty * K + cy); for (const _ of W._tracks(c, tile));
    const DO = {}, drawn = (rd, x, z) => { let y = NaN, e = 0.3; for (const t of c.tracks || []) if (t.rd === rd) { const h = deckAt(t.pts, t.y, x, z, DO); if (DO.e < e) { e = DO.e; y = h; } } return y; };
    for (const rd of c.roads) {
      if ((rd.cls !== 'rail' && rd.cls !== 'transit') || rd.tunnel) continue;
      const pt = rd.pts, n = pt.length >> 1, S = [], H = [], C = [], X = [], Z = [], D = []; let s0 = 0;
      for (let i = 0; i + 1 < n; i++) {
        const ax = pt[i * 2], az = pt[i * 2 + 1], dx = pt[i * 2 + 2] - ax, dz = pt[i * 2 + 3] - az, L = Math.hypot(dx, dz); if (L < 1e-6) continue;
        for (let s = Math.ceil(s0) - s0; s < L; s++) {
          const f = s / L, x = ax + dx * f, z = az + dz * f; if (x < c.x0 || x > c.x1 || z < c.z0 || z > c.z1) continue;
          const up = rd.elev ? rd.elev[i] + (rd.elev[i + 1] - rd.elev[i]) * f : rd.on && rd.on[i] ? rd.ey[i] + (rd.ey[i + 1] - rd.ey[i]) * f : NaN;
          const nx = -dz / L * 0.72, nz = dx / L * 0.72;
          S.push(s0 + s); X.push(x); Z.push(z); D.push(up === up ? (rd.elev ? 2 : 1) : 0); { const v = up === up ? up : drawn(rd, x, z); if (v !== v) MISS.n++; H.push(v === v ? v : c.lat.heightAt(x, z)); } C.push(0);
        }
        s0 += L;
      }
      const m = S.length; if (m < 12) continue; len += m;
      let g = 0, w = 0, ct = 0, gi = 0, wi = 0;
      for (let i = 0; i < m; i++) {
        if (i + 10 < m && S[i + 10] - S[i] < 11) { const v = Math.abs(H[i + 10] - H[i]) / 10; G.push(v); BY[D[i + 5]].G.push(v); if (v > g) { g = v; gi = i + 5; } }
        let n0 = 0, a = 0, b = 0, aa = 0, ab = 0; for (let j = Math.max(0, i - 20); j <= Math.min(m - 1, i + 20); j++) { const d = S[j] - S[i]; n0++; a += d; b += H[j]; aa += d * d; ab += d * H[j]; }
        const det = n0 * aa - a * a, y = det > 1e-6 ? (b * aa - a * ab) / det : H[i], v = Math.abs(H[i] - y); WV.push(v); BY[D[i]].WV.push(v); BY[D[i]].len++; if (v > w) { w = v; wi = i; }
        CT.push(Math.abs(C[i])); BY[D[i]].CT.push(Math.abs(C[i])); ct = Math.max(ct, Math.abs(C[i]));
      }
      rows.push({ g, w, ct, cx, cy, m, w0: rd.width, br: rd.bridge, el: !!rd.elev, di: rd.di, at: [X[wi], Z[wi]].map(f2).join(','), gat: [X[gi], Z[gi]].map(f2).join(','), d: D[wi], sub: rd.sub, cls: rd.cls });
    }
  }
  for (const a of [G, WV, CT]) a.sort((x, y) => x - y);
  console.log(nm, 'not drawn', MISS.n, 'tracks', rows.length, 'length', len, 'm | gradient 10 m: median', (q(G, 0.5) * 100).toFixed(1), '95 %', (q(G, 0.95) * 100).toFixed(1), 'max', (q(G, 1) * 100).toFixed(1), '% | wave: median', f2(q(WV, 0.5)), '95 %', f2(q(WV, 0.95)), 'max', f2(q(WV, 1)), 'm | cant: median', (q(CT, 0.5) * 100).toFixed(1), '95 %', (q(CT, 0.95) * 100).toFixed(1), 'max', (q(CT, 1) * 100).toFixed(1), '%');
  BY.forEach((b, k) => { if (!b.len) return; for (const a of [b.G, b.WV, b.CT]) a.sort((x, y) => x - y); console.log('   ', KN[k].padEnd(8), String(b.len).padStart(6), 'm  gradient 95 %', (q(b.G, 0.95) * 100).toFixed(1).padStart(5), 'max', (q(b.G, 1) * 100).toFixed(1).padStart(5), ' wave 95 %', f2(q(b.WV, 0.95)), 'max', f2(q(b.WV, 1)), ' cant 95 %', (q(b.CT, 0.95) * 100).toFixed(1).padStart(5), 'max', (q(b.CT, 1) * 100).toFixed(1)); });
  if (LIST) { rows.sort((a, b) => b.w - a.w); for (const r of rows.slice(0, 14)) console.log('  ', JSON.stringify(r)); }
}
process.exit(0);
