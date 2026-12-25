import { make, WT } from './hy.mjs';
const { H, at } = await make();
for (const nm of process.argv[2].split(',')) {
  const p = WT.list.find((q) => q.name === nm), tl = await at(p.lat, p.lon, 1, 420), tw = H.of(tl), D = tw.w.deck, N = tw.w.node; tw._graph();
  for (const cp of tw.comps.keys()) tw._solve(cp);
  for (let i = 0; i < tw.nn; i++) if (N[i * 5 + 2] === 2 && tw.ends[i].length) {
    const q = tw._partner(i); if (!q) { console.log(nm, i, 'no partner'); continue; }
    const a = tw._cut(i), b = q.tw._cut(q.k), da = tw.ends[i][0], db = q.tw.ends[q.k][0], f = (t, e) => { const M = t._beside(e.d), P = t.deck(e.d), L = t.cum[e.d][t.cum[e.d].length - 1]; return 'd ' + e.d + (e.e ? ' end' : ' start') + ' cls ' + t.w.deck[e.d * 13 + 8] + ' L ' + L.toFixed(0) + ' mate ' + (M ? M.of + '(' + M.e[e.e ? M.s.length - 1 : 0] + ') half ' + M.half.toFixed(2) : '-') + ' y ' + t.constructor.yAt(P, e.e ? L : 0).toFixed(3); };
    const px = (t, e) => { const M = t._beside(e.d), k = e.e ? (M ? M.s.length - 1 : 0) : 0; if (!M) { const a = t.w.deck[e.d * 13] + (e.e ? (t.w.deck[e.d * 13 + 1] - 1) * 2 : 0); return [t.C[a], t.C[a + 1]]; } return [M.p[k * 2], M.p[k * 2 + 1]]; };
    const u = px(tw, da), v = px(q.tw, db), off = Math.hypot(u[0] - v[0], u[1] - v[1]);
    if (Math.abs(a.y - b.y) > 0.004 || off > 0.3 || (process.argv[3] && D[da.d * 13 + 8] === 7)) console.log(nm, i, 'at', N[i * 5].toFixed(1) + ',' + N[i * 5 + 1].toFixed(1), 'cut', a.y.toFixed(3), b.y.toFixed(3), a.final, b.final, '|', f(tw, da), '|', f(q.tw, db), 'apart', off.toFixed(2));
  }
}
process.exit(0);
