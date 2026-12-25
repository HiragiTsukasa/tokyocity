// node railover.mjs <names>: street bridges over tracks: room between rail and road surface, and how far the ends are from the outermost tracks
import { makeWorld, WT } from './wn.mjs';
const PL = { yotsuya: [35.6862, 139.7305], ueno: [35.7138, 139.7773], shinagawa: [35.6285, 139.7387], meguro: [35.6338, 139.7155], hachioji: [35.6553, 139.3386], nerima: [35.7365, 139.6528], shinjuku: [35.6892, 139.7004], shibuya: [35.6585, 139.7013], tokyo: [35.6812, 139.7671], oji: [35.7528, 139.7378], tama: [35.6365, 139.4460], ikebukuro: [35.7295, 139.7109], tabata: [35.7381, 139.7608], osaki: [35.6197, 139.7284] };
for (const nm of process.argv.slice(2)) {
  const p = PL[nm] || WT.P[nm] || nm.split(',').map(Number), M = await makeWorld(), tl = await M.at(p[0], p[1], 1), W = M.W, tw = W.hydro.of(tl), D = tw.w.deck, T = W.tracks, X = tw.w.cross, C = tw.C;
  tw._graph();
  // tracks under street decks: from the crossing table  cross [x, z, deck of the track, arc, deck of the way, arc]
  const by = new Map();
  for (let i = 0; i < X.length; i += 6) { if (!(X[i + 4] >= 0) || X[i + 2] >= 0) continue; const d = X[i + 4]; if (!by.has(d)) by.set(d, []); by.get(d).push([X[i + 5], T.at(X[i], X[i + 1], 3), X[i], X[i + 1]]); }
  const rows = [];
  for (const [d, L] of by) {
    const o = d * 13, P = tw.deck(d), c = tw.cum[d], len = c[c.length - 1], Y = (s) => tw.constructor.yAt(P, s);
    L.sort((a, b) => a[0] - b[0]);
    const room = L.map((q) => Y(q[0]) - q[1]), mn = Math.min(...room), mx = Math.max(...room);
    rows.push({ d, ci: D[o + 8], w: +(D[o + 4] * 2).toFixed(1), len: +len.toFixed(0), n: L.length, from: +L[0][0].toFixed(0), to: +(len - L[L.length - 1][0]).toFixed(0), room: mn.toFixed(1) + '…' + mx.toFixed(1), ends: Y(0).toFixed(1) + ' ' + Y(len).toFixed(1), rail: L[0][1].toFixed(1) + ' ' + L[L.length - 1][1].toFixed(1), t0: tw.w.node[D[o + 2] * 5 + 2], t1: tw.w.node[D[o + 3] * 5 + 2], sp: P.spans.length / 4, at: L[0][2].toFixed(0) + ',' + L[0][3].toFixed(0), mn });
  }
  const low = rows.filter((r) => r.mn < 4.5);
  console.log(nm, 'street decks over tracks', rows.length, 'with less than 4.5 m', low.length, 'streets (not paths)', rows.filter((r) => r.ci < 7).length, low.filter((r) => r.ci < 7).length);
  for (const r of low.sort((a, b) => a.mn - b.mn).slice(0, 18)) { delete r.mn; console.log('  ', JSON.stringify(r)); }
}
process.exit(0);
