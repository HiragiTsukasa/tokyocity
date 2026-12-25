// railpt.mjs <lat,lon> <x> <z> <r>: points of the line-mapped channels near a place with their railing data
import { makeWorld, geo } from './wn.mjs';
const [ll, X, Z, R] = process.argv.slice(2);
const { W, at } = await makeWorld();
const [la, lo] = ll.split(',').map(Number), x = +X, z = +Z, r = +R;
const tl = await at(la, lo, 1), tw = W.hydro.of(tl);
for (const c of tw.channels(x - r, z - r, x + r, z + r)) c.sides.forEach((S, k) => {
  for (let i = 0; i < S.n; i++) {
    const px = S.p[i * 2], pz = S.p[i * 2 + 1];
    if (Math.hypot(px - x, pz - z) > r) continue;
    console.log('b', c.b, 'side', k, 'i', i, 'of', S.n, 'open', c.open0, c.open1, 'at', px.toFixed(1), pz.toFixed(1), 'T', S.T[i].toFixed(2), 'W', S.W[i].toFixed(2), 'wall', S.wall[i], 'rail', S.rail[i]);
  }
});
const L = tw.w.line;
for (let l = 0; l < tw.nl; l++) { const o = l * 10; for (let q = 0; q < L[o + 1]; q++) { const a = L[o] + q * 2, px = tw.C[a], pz = tw.C[a + 1]; if (Math.hypot(px - x, pz - z) < r) { const m = L[o + 4] + q * 4; console.log('line', l, 'q', q, 'of', L[o + 1], px.toFixed(1), pz.toFixed(1), 'lim', Array.from(tw.w.lim.subarray(m, m + 4)).map((v) => +v.toFixed(1)).join(' ')); } } }
process.exit(0);
