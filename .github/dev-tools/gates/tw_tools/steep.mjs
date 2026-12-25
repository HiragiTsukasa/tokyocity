// node steep.mjs <tile names> [g]: pieces of decks steeper than g (default 0.2)
import { make, WT } from './hy.mjs';
const { H, at } = await make(), G = +(process.argv[3] || 0.2);
for (const nm of process.argv[2].split(',')) {
  const p = WT.list.find((q) => q.name === nm), tl = await at(p.lat, p.lon, 1, 420), tw = H.of(tl), D = tw.w.deck; tw._graph();
  for (const cp of tw.comps.keys()) tw._solve(cp);
  for (let d = 0; d < tw.nd; d++) { const P = tw.prof[d], o = d * 13, u = tw._under(d), M = D[o + 8] === 7 ? tw._beside(d) : null;
    for (let i = 1; i < P.s.length; i++) { const l = P.s[i] - P.s[i - 1], g = Math.abs(P.y[i] - P.y[i - 1]) / l; if (l > 0.5 && g > G) { const mid = (P.s[i] + P.s[i - 1]) / 2; let k = 0; while (k < u.s.length - 2 && u.s[k + 1] < mid) k++; let on = false; for (let q = 0; q < P.spans.length; q += 4) if (mid > P.spans[q] && mid < P.spans[q + 1]) on = true;
      const c = tw.C, a = D[o], cu = tw.cum[d]; let j = 0; while (j < cu.length - 2 && cu[j + 1] < mid) j++; const f = (mid - cu[j]) / (cu[j + 1] - cu[j] || 1);
      console.log(nm, d, 'cls', D[o + 8], 'mate', M ? M.of : '-', 'at', (c[a + j * 2] + (c[a + j * 2 + 2] - c[a + j * 2]) * f).toFixed(1) + ',' + (c[a + j * 2 + 1] + (c[a + j * 2 + 3] - c[a + j * 2 + 1]) * f).toFixed(1), 's', P.s[i - 1].toFixed(1), P.s[i].toFixed(1), 'y', P.y[i - 1].toFixed(2), P.y[i].toFixed(2), 'g', g.toFixed(2), on ? 'BRIDGE' : 'ground', 'under', u.g[k].toFixed(2), u.g[k + 1].toFixed(2), 'tie', u.tie[k], u.tie[k + 1], 'L', cu[cu.length - 1].toFixed(0)); } } }
}
process.exit(0);
