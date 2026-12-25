import { make, WT } from './hy.mjs';
const { t, at } = await make(), p = WT.list.find((q) => q.name === (process.argv[2] || 'ocha')) || WT.list[0];
await at(p.lat, p.lon, 1); const A = await at(p.lat, p.lon, 1), d = A.data, W = d.water.key, B = d.water.body;
for (const r of [100, 300, 900]) { let n = 0, s = 0, m = 0; for (let k = 0; k < Math.min(60 * 3, W.length); k += 3) { const T = performance.now(); t.waterAt(W[k], W[k + 1], { radius: r }); const e = performance.now() - T; n++; s += e; m = Math.max(m, e); } console.log('radius', r, 'mean', (s / n).toFixed(2), 'max', m.toFixed(2), 'ms', n); }
process.exit(0);
