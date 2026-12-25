import { make, geo, WT, load } from './hy.mjs';
const only = process.argv[2] ? process.argv[2].split(',') : null, V = process.argv[3];
const { t, H, at, tile } = await make();
let n = 0, sp = 0, up = 0, bad = 0, maxGap = 0, grades = [], temp = 0, cutN = 0, cutBad = 0, ms = 0, worst = 0;
for (const p of WT.list) {
  if (only && !only.includes(p.name)) continue;
  const tl = await at(p.lat, p.lon, 1, 420), tw = H.of(tl), W = tl.data.water, D = W.deck; 
  tw._graph();
  for (const cp of tw.comps.keys()) { const a = performance.now(); tw._solve(cp); const e = performance.now() - a; ms += e; if (e > worst) worst = e; }
  for (let d = 0; d < tw.nd; d++) {
    const P = tw.prof[d], o = d * 13, u = tw._under(d); n++; if (!P) { console.log('no profile', p.name, d); bad++; continue; }
    if (!P.final) temp++;
    for (const y of P.y) if (!(y > -30 && y < 3000)) { bad++; break; }
    for (let q = 0; q < P.spans.length; q += 4) { sp++; up += P.spans[q + 1] - P.spans[q]; }
    for (let i = 1; i < P.s.length; i++) { const l = P.s[i] - P.s[i - 1]; if (l > 3) grades.push(Math.abs(P.y[i] - P.y[i - 1]) / l); }
    if (V && P.spans.length) { let g = 0; for (let i = 0; i < u.s.length; i++) { const Y = tw.constructor.yAt(P, u.s[i]); if (Y - u.g[i] > g) g = Y - u.g[i]; }
      const c = tl.data.coords, x = c[D[o]], z = c[D[o] + 1]; if (g > +V) console.log(p.name, 'deck', d, 'kind', D[o + 7], 'cls', D[o + 8], 'at', (35.6812 - z / 110946).toFixed(5), (139.7671 + x / 90425).toFixed(5), 'len', tw.cum[d][D[o + 1] - 1].toFixed(0), 'hw', D[o + 4].toFixed(1), 'gap', g.toFixed(1), 'y', P.y.map(v => v.toFixed(1)).slice(0, 8).join(' '), 'spans', P.spans.map(v => v.toFixed(0)).join(' ')); }
  }
  // border nodes: the neighbour finds the same height
  const N = W.node;
  for (let i = 0; i < tw.nn; i++) if (N[i * 5 + 2] === 2) {
    const a = tw._cut(i), x = N[i * 5], z = N[i * 5 + 1], sx = Math.abs(x - tw.x0) < 1e-3 ? -1 : Math.abs(x - tw.x1) < 1e-3 ? 1 : 0, sz = Math.abs(z - tw.z0) < 1e-3 ? -1 : Math.abs(z - tw.z1) < 1e-3 ? 1 : 0, nt = H.at(tl.tx + sx, tl.ty + sz); if (!nt) continue; nt._graph(); cutN++;
    let f = -1; for (let j = 0; j < nt.nn && f < 0; j++) if (Math.abs(nt.w.node[j * 5] - x) < 0.9 && Math.abs(nt.w.node[j * 5 + 1] - z) < 0.9 && nt.ends[j].length && nt.w.deck[nt.ends[j][0].d * 13 + 8] === tw.w.deck[tw.ends[i][0].d * 13 + 8]) f = j;
    if (f < 0) { cutBad++; if (V) console.log('no partner', p.name, i, x.toFixed(1), z.toFixed(1)); continue; }
    const b = nt._cut(f); if (a.final && b.final && Math.abs(a.y - b.y) > 0.005) { cutBad++; if (cutBad < 12) console.log('cut differs', p.name, i, a.y.toFixed(3), b.y.toFixed(3)); }
  }
  if (H.levels.size > 60) { for (const k of [...H.w._tiles.keys()]) H.w._tiles.delete(k); }
}
grades.sort((a, b) => a - b);
console.log('decks', n, 'bad', bad, 'not final', temp, 'spans', sp, 'mean span', (up / sp).toFixed(1), 'grade p50/p95/p99/max', [0.5, 0.95, 0.99, 1].map(f => grades[Math.min(grades.length - 1, Math.floor(f * grades.length))].toFixed(3)).join(' '), 'border nodes', cutN, 'differ', cutBad, 'ms total', ms.toFixed(0), 'worst component', worst.toFixed(1));
