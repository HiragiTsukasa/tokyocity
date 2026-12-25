// node mates.mjs <names> [--list]: footway bridges that run beside a street bridge: how far apart, how far off its height
import { makeWorld, WT } from './wn.mjs';
const LIST = process.argv.includes('--list'), PL = { shinagawa: [35.6285, 139.7387], ueno: [35.7138, 139.7773], shibuya: [35.6585, 139.7013], oji: [35.7528, 139.7378], shinjuku: [35.6896, 139.7006] };
const q = (a, p) => a.length ? a[Math.min(a.length - 1, Math.floor(a.length * p))].toFixed(2) : '-';
for (const nm of process.argv.slice(2).filter((a) => !a.startsWith('--'))) {
  const p = PL[nm] || WT.P[nm] || nm.split(',').map(Number), M = await makeWorld(), tl = await M.at(p[0], p[1], 1), tw = M.W.hydro.of(tl); tw._graph();
  const D = tw.w.deck, C = tw.C, rows = [], gaps = [], dh = []; let paths = 0, mated = 0, inside = 0;
  for (let d = 0; d < tw.nd; d++) {
    const o = d * 13; if (D[o + 8] !== 7) continue; paths++;
    const a = D[o], n = D[o + 1], c = tw.cum[d], L = c[n - 1], m = Math.max(2, Math.ceil(L / 4)); let k = 0, hit = 0; const G = [], H = []; let who = new Set();
    const P = tw.deck(d);
    for (let i = 0; i <= m; i++) {
      const s = L * i / m; while (k < n - 2 && c[k + 1] < s) k++;
      const f = (s - c[k]) / (c[k + 1] - c[k] || 1), x = C[a + k * 2] + (C[a + k * 2 + 2] - C[a + k * 2]) * f, z = C[a + k * 2 + 1] + (C[a + k * 2 + 3] - C[a + k * 2 + 1]) * f, l = c[k + 1] - c[k] || 1, tx = (C[a + k * 2 + 2] - C[a + k * 2]) / l, tz = (C[a + k * 2 + 3] - C[a + k * 2 + 1]) / l;
      let b = null;
      for (let e = 0; e < tw.nd; e++) { const q = e * 13; if (D[q + 8] > 6) continue; const A = D[q], N = D[q + 1], ce = tw.cum[e];
        for (let j = 0; j + 1 < N; j++) { const ex = C[A + j * 2 + 2] - C[A + j * 2], ez = C[A + j * 2 + 3] - C[A + j * 2 + 1], ll = Math.hypot(ex, ez) || 1, t = ((x - C[A + j * 2]) * ex + (z - C[A + j * 2 + 1]) * ez) / ll / ll; if (t < -0.5 / ll || t > 1 + 0.5 / ll) continue; if (Math.abs(ex * tx + ez * tz) / ll < 0.94) continue; const dist = Math.abs((x - C[A + j * 2]) * ez - (z - C[A + j * 2 + 1]) * ex) / ll, gap = dist - D[q + 4] - D[q + 5] - D[o + 4]; if (gap < 4 && (!b || gap < b.gap)) b = { gap, e, s: ce[j] + ll * Math.max(0, Math.min(1, t)) }; } }
      if (!b) continue; hit++; G.push(b.gap); who.add(b.e); const y = tw.lifted(d, s), y2 = tw.lifted(b.e, b.s); if (y === y && y2 === y2) H.push(y - y2);
    }
    if (hit < 0.6 * (m + 1)) continue;
    mated++; G.sort((u, v) => u - v); H.sort((u, v) => u - v); gaps.push(G[G.length >> 1]); if (H.length) dh.push(H[H.length >> 1]); if (G[G.length - 1] < -D[o + 4] * 2 + 0.6) inside++;
    rows.push([d, 'at', C[a].toFixed(0) + ',' + C[a + 1].toFixed(0), 'len', L.toFixed(0), 'half', D[o + 4], 'beside', [...who].join('/'), 'gap', q(G, 0), q(G, .5), q(G, .99), 'height off', H.length ? q(H, 0) + ' ' + q(H, .5) + ' ' + q(H, .99) : '-'].join(' '));
  }
  gaps.sort((a, b) => a - b); dh.sort((a, b) => a - b);
  console.log(nm, 'decks', tw.nd, 'footways', paths, 'beside a street', mated, 'wholly on its pavement', inside, 'gap 5/50/95', q(gaps, .05), q(gaps, .5), q(gaps, .95), 'height off 5/50/95', q(dh, .05), q(dh, .5), q(dh, .95));
  if (LIST) for (const r of rows) console.log('   ', r);
}
process.exit(0);
