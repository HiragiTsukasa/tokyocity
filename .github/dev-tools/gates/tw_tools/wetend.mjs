// node wetend.mjs <names>: ends of decks on land (a way on the ground goes on) that count as over water
import { make, WT } from './hy.mjs';
const { H, at } = await make();
for (const nm of process.argv.slice(2)) { const p = WT.list.find((q) => q.name === nm), tl = await at(p.lat, p.lon, 1, 420), tw = H.of(tl), D = tw.w.deck, N = tw.w.node; tw._graph(); let n = 0, w = 0; const off = [];
  for (let d = 0; d < tw.nd; d++) { const o = d * 13, u = tw._under(d), P = tw.deck(d); if (D[o + 8] >= 8) continue; for (let e = 0; e < 2; e++) { const nd = D[o + 2 + e]; if (N[nd * 5 + 2] !== 0 || !(N[nd * 5 + 3] & 1)) continue; n++; const i = e ? u.s.length - 1 : 0; if (u.wet[i]) { w++; off.push([+(tw.constructor.yAt(P, u.s[i]) - u.g[i]).toFixed(2), Math.round(N[nd * 5]), Math.round(N[nd * 5 + 1])]); } } }
  off.sort((a, b) => a[0] - b[0]); console.log(nm, 'ends on land', n, 'counted as wet', w, 'deck − ground:', JSON.stringify(off.length > 12 ? off.slice(0, 6).concat(off.slice(-6)) : off)); }
process.exit(0);
