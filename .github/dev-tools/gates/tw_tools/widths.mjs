// widths of the channels fitted to waterway lines: node widths.mjs <names>
import { make, WT } from './hy.mjs';
const A = process.argv.slice(2), { H, at } = await make();
for (const nm of A) { const p = WT.list.find((q) => q.name === nm), tile = await at(p.lat, p.lon, 0), d = tile.data, tw = H.of(tile), L = d.water.line, C = d.coords, w = [], h = []; let wall = 0;
  for (let l = 0; l < tw.nl; l++) { const o = l * 9, a = L[o], n = L[o + 1]; for (let q = 0; q < n; q++) { const x = C[a + q * 2], z = C[a + q * 2 + 1]; if (x < tw.x0 || x > tw.x1 || z < tw.z0 || z > tw.z1) continue; w.push(tw._halfWidth(l, q, 0) + tw._halfWidth(l, q, 1)); const t = tw._top(l, q, 0); if (t[2]) wall++; h.push(t[0] - tw._channel(l, q, 0).W); } }
  const Q = (v, f) => v[Math.floor(f * (v.length - 1))]?.toFixed(1); w.sort((a, b) => a - b); h.sort((a, b) => a - b);
  console.log(nm, 'points', w.length, 'width 10 %', Q(w, 0.1), 'median', Q(w, 0.5), '90 %', Q(w, 0.9), 'max', Q(w, 1), '| bank above water 10 %', Q(h, 0.1), 'median', Q(h, 0.5), '90 %', Q(h, 0.9), 'max', Q(h, 1), '| walls', (wall / Math.max(1, w.length) * 100).toFixed(0) + ' %'); }
process.exit(0);
