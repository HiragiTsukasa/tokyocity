// the level of the tracks (js/tracks.js) by itself: node tlevel.mjs <names or lat,lon …> [--list]
import { makeWorld, WT, K } from './wn.mjs';
const { Tracks, isTrack } = await import('/home/user/tokyocity/js/tracks.js?' + (globalThis.VQ || 'v=4'));
const A = process.argv.slice(2).filter((a) => !a.startsWith('--')), LIST = process.argv.includes('--list');
const q = (a, f) => a.length ? a[Math.min(a.length - 1, Math.floor(f * a.length))] : NaN, f2 = (v) => v.toFixed(2);
for (const nm of A) {
  const p = nm.includes(',') ? { name: nm, lat: +nm.split(',')[0], lon: +nm.split(',')[1] } : WT.list.find((q) => q.name === nm);
  const { W, at } = await makeWorld(), tile = await at(p.lat, p.lon, 1), T = new Tracks(W);
  const G = [], WV = [], DF = [], CV = [], rows = []; let nan = 0, len = 0, ms = 0, ev = 0, worst = 0;
  for (let cy = 0; cy < K; cy++) for (let cx = 0; cx < K; cx++) {
    const gx = tile.tx * K + cx, gy = tile.ty * K + cy, t0 = performance.now(); let cell = 0;
    for (const rd of W._records(tile, gx, gy).roads) {
      if (!isTrack(rd)) continue;
      const pt = rd.pts, n = pt.length >> 1, H = [], X = [], Z = [], B = [];
      let s0 = 0;
      for (let i = 0; i + 1 < n; i++) { const ax = pt[i * 2], az = pt[i * 2 + 1], dx = pt[i * 2 + 2] - ax, dz = pt[i * 2 + 3] - az, L = Math.hypot(dx, dz); if (L < 1e-6) continue; for (let s = Math.ceil(s0) - s0; s < L; s += 1) { const f = s / L, x = ax + dx * f, z = az + dz * f; if (Math.round(s0 + s) % 2) continue; const a = performance.now(); H.push(T.level(x, z, dx / L, dz / L)); cell += performance.now() - a; ev++; X.push(x); Z.push(z); B.push(W.hydro.groundAt(x, z)); } s0 += L; }
      const m = H.length; if (m < 6) continue; len += m * 2;
      let g = 0, w = 0, gi = 0, wi = 0;
      for (let i = 0; i < m; i++) {
        if (i + 5 < m) { const v = Math.abs(H[i + 5] - H[i]) / 10; if (!rd.bridge) G.push(v); if (v > g) { g = v; gi = i; } }
        if (i + 10 < m) CV.push(Math.abs(H[i + 10] - 2 * H[i + 5] + H[i]) / 10);
        let n0 = 0, a = 0, b = 0, aa = 0, ab = 0; for (let j = Math.max(0, i - 10); j <= Math.min(m - 1, i + 10); j++) { const d = (j - i) * 2; n0++; a += d; b += H[j]; aa += d * d; ab += d * H[j]; }
        const det = n0 * aa - a * a, y = det > 1e-6 ? (b * aa - a * ab) / det : H[i], v = Math.abs(H[i] - y); WV.push(v); if (v > w) { w = v; wi = i; }
        if (!rd.bridge) DF.push(H[i] - B[i]);
      }
      if (H.some((v) => v !== v)) nan += H.filter((v) => v !== v).length * 2;
      rows.push({ g, w, cx, cy, m: m * 2, br: rd.bridge, sub: rd.sub, gat: X[gi].toFixed(1) + ',' + Z[gi].toFixed(1), wat: X[wi].toFixed(1) + ',' + Z[wi].toFixed(1) });
    }
    ms += cell; worst = Math.max(worst, cell);
  }
  for (const a of [G, WV, DF, CV]) { for (let i = a.length - 1; i >= 0; i--) if (a[i] !== a[i]) { a[i] = a[a.length - 1]; a.pop(); } a.sort((x, y) => x - y); }
  console.log(nm.padEnd(18), String(len).padStart(6), 'm | gradient 10 m: median', (q(G, 0.5) * 100).toFixed(1), '95 %', (q(G, 0.95) * 100).toFixed(1), '99 %', (q(G, 0.99) * 100).toFixed(1), 'max', (q(G, 1) * 100).toFixed(1), '% | wave 95 %', f2(q(WV, 0.95)), 'max', f2(q(WV, 1)), 'm | bend/10 m 99 %', (q(CV, 0.99) * 100).toFixed(1), '% max', (q(CV, 1) * 100).toFixed(1), '| level - ground: 5 %', f2(q(DF, 0.05)), 'median', f2(q(DF, 0.5)), '95 %', f2(q(DF, 0.95)), '| ms', ms.toFixed(0), 'worst cell', worst.toFixed(1), 'evals', ev, 'unknown', nan, 'm');
  if (LIST) { rows.sort((a, b) => b.g - a.g); for (const r of rows.slice(0, 8)) console.log('   steep', JSON.stringify(r)); rows.sort((a, b) => b.w - a.w); for (const r of rows.slice(0, 5)) console.log('   wave', JSON.stringify(r)); }
}
process.exit(0);
