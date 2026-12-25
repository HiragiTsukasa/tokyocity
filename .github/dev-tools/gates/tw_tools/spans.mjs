// node spans.mjs <name> <x> <z>: samples, heights and spans of the decks passing within 12 m of a place (real World)
import { makeWorld, WT } from './wn.mjs';
const [nm, X, Z] = [process.argv[2], +process.argv[3], +process.argv[4]], p = WT.P[nm] || nm.split(',').map(Number), M = await makeWorld(), tl = await M.at(p[0], p[1], 1), tw = M.W.hydro.of(tl); tw._graph();
const D = tw.w.deck, C = tw.C;
for (let d = 0; d < tw.nd; d++) { const o = d * 13, a = D[o], n = D[o + 1]; let m = 1e9; for (let k = 0; k + 1 < n; k++) { const ax = C[a + k * 2], az = C[a + k * 2 + 1], ex = C[a + k * 2 + 2] - ax, ez = C[a + k * 2 + 3] - az, l = ex * ex + ez * ez || 1, t = Math.max(0, Math.min(1, ((X - ax) * ex + (Z - az) * ez) / l)); m = Math.min(m, Math.hypot(ax + ex * t - X, az + ez * t - Z)); }
  if (m > 12) continue; const P = tw.deck(d), u = tw._under(d), B = D[o + 8] === 7 ? tw._beside(d) : null, ov = []; for (let q = 0; q < D[o + 12]; q++) ov.push(tw.w.over[D[o + 11] + q].toFixed(1));
  console.log('deck', d, 'cls', D[o + 8], 'L', u.s[u.s.length - 1].toFixed(1), 'mate', B ? B.of : '-', 'spans', P.spans.map((v) => +v.toFixed(1)).join(' '), 'over', ov.join(' '), 'joints', [2, 3].map((e) => tw.w.node[D[o + e] * 5 + 2] + '/' + tw.w.node[D[o + e] * 5 + 3]).join(' '));
  console.log('   ' + Array.from(u.s, (s, i) => s.toFixed(0) + ':' + u.g[i].toFixed(1) + (Math.abs(u.h[i] - u.g[i]) > 0.05 ? '(' + u.h[i].toFixed(1) + ')' : '') + (u.wet[i] ? 'w' : '') + '>' + tw.constructor.yAt(P, s).toFixed(2)).join('  ')); }
process.exit(0);
