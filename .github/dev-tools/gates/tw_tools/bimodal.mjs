import { make, geo, WT } from './hy.mjs';
const { t, H, at } = await make();
let n = 0, nk = 0;
for (const p of WT.list) {
  const tl = await at(p.lat, p.lon, 0, 330), tw = H.of(tl), W = tl.data.water, B = W.body;
  for (let b = 0; b < tw.nb; b++) {
    if (B[b * 12] !== 1) continue; n++;
    const v = []; for (let k = 0; k < B[b * 12 + 4]; k++) v.push([tw._key(B[b * 12 + 3] + k, b), W.key[(B[b * 12 + 3] + k) * 3], W.key[(B[b * 12 + 3] + k) * 3 + 1]]);
    v.sort((a, c) => a[0] - c[0]);
    let gap = 0, gi = 0; for (let i = 1; i < v.length; i++) if (v[i][0] - v[i - 1][0] > gap) { gap = v[i][0] - v[i - 1][0]; gi = i; }
    if (gap > 1.0 && gi >= 2 && v.length - gi >= 2) {
      nk++; const x = (B[b * 12 + 5] + B[b * 12 + 7]) / 2, z = (B[b * 12 + 6] + B[b * 12 + 8]) / 2;
      // spatial separation: nearest distance between clusters, and share of keys whose nearest other key is of the same cluster
      let near = 1e9, same = 0; for (let i = 0; i < v.length; i++) { let e = 1e9, c = -1; for (let j = 0; j < v.length; j++) if (j !== i) { const d = Math.hypot(v[i][1] - v[j][1], v[i][2] - v[j][2]); if (d < e) { e = d; c = j; } if ((i < gi) !== (j < gi) && d < near) near = d; } if ((i < gi) === (c < gi)) same++; }
      console.log(p.name.padEnd(18), 'b' + b, 'area', B[b * 12 + 10].toFixed(0).padStart(8), 'moat', B[b * 12 + 1], (35.6812 - z / 110946).toFixed(4), (139.7671 + x / 90425).toFixed(4), 'low', v[0][0].toFixed(2), '…', v[gi - 1][0].toFixed(2), 'n', gi, 'high', v[gi][0].toFixed(2), '…', v[v.length - 1][0].toFixed(2), 'n', v.length - gi, 'near', near.toFixed(0), 'same', (same / v.length).toFixed(2));
    }
  }
}
console.log(n, 'still bodies,', nk, 'with a gap');
