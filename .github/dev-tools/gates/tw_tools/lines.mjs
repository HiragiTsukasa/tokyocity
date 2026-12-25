// levels of the waterways mapped as a line against the elevation data along them: node lines.mjs <names>
import { make, WT } from './hy.mjs';
const A = process.argv.slice(2), names = A.length ? A : ['okutamako', 'okutama', 'keiryu', 'hachioji', 'ome'];
const { H, at } = await make(); const all = [];
for (const nm of names) {
  const p = WT.list.find((q) => q.name === nm) || (nm.includes(',') ? { lat: +nm.split(',')[0], lon: +nm.split(',')[1], name: nm } : null); if (!p) { console.log(nm, '?'); continue; }
  const tile = await at(p.lat, p.lon, 0), d = tile.data, tw = H.of(tile), L = d.water.line, C = d.coords, v = []; let worst = null, up = 0, seg = 0, nl = 0, len = 0, rises = 0;
  for (let l = 0; l < tw.nl; l++) {
    const o = l * 9, a = L[o], n = L[o + 1]; nl++;
    const W = [], R = [];
    for (let q = 0; q < n; q++) {
      const x = C[a + q * 2], z = C[a + q * 2 + 1]; if (x < tw.x0 || x > tw.x1 || z < tw.z0 || z > tw.z1) { W.push(NaN); R.push(NaN); continue; }
      const q0 = Math.max(0, q - 1), q1 = Math.min(n - 1, q + 1), dx = C[a + q1 * 2] - C[a + q0 * 2], dz = C[a + q1 * 2 + 1] - C[a + q0 * 2 + 1], dl = Math.hypot(dx, dz) || 1;
      let lo = Infinity; for (let e = -5; e <= 5; e++) { const h = tw._raw(x - dz / dl * e, z + dx / dl * e); if (h === h && h < lo) lo = h; }
      W.push(tw._channel(l, q, 0).W); R.push(lo);
    }
    for (let q = 0; q < n; q++) if (W[q] === W[q] && R[q] < Infinity) { const e = W[q] - R[q]; v.push(e); all.push(e); if (!worst || Math.abs(e) > Math.abs(worst[0])) worst = [e, l, q, n, C[a + q * 2].toFixed(0), C[a + q * 2 + 1].toFixed(0), W[q].toFixed(1), R[q].toFixed(1)]; }
  }
  v.sort((x, y) => x - y); const Q = (f) => v.length ? v[Math.floor(f * (v.length - 1))].toFixed(2) : '-';
  console.log(nm, 'rural', d.water.rural, 'lines', nl, 'points', v.length, 'level − lowest ground within 5 m: 5 %', Q(0.05), '25 %', Q(0.25), 'median', Q(0.5), '75 %', Q(0.75), '95 %', Q(0.95), 'worst', worst && worst.map((q) => typeof q === 'number' ? +q.toFixed(2) : q).join(' '));
}
process.exit(0);
