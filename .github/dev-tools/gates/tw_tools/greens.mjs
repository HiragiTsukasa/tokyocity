// greens.mjs <lat,lon> <x> <z> <r>: the green, sand and other areas of the map around a place
import { make, WT } from './hy.mjs';
const [ll, X, Z, R] = process.argv.slice(2), x = +X, z = +Z, r = +R, [lat, lon] = ll.split(',').map(Number);
const { at } = await make(), A = await at(lat, lon, 0), d = A.data, K = 8, T = ['park', 'wood', 'grass', 'farm', 'sand'];
const seen = new Set();
console.log('kinds', d.kinds, Object.keys(d).join(' '));
for (let c = 0; c < K * K; c++) {
  const x0 = d.xb[c % K], x1 = d.xb[c % K + 1], z0 = d.zb[c >> 3], z1 = d.zb[(c >> 3) + 1];
  if (x1 < x - r || x0 > x + r || z1 < z - r || z0 > z + r) continue;
  const o = [];
  for (let k = 0; k < d.kinds; k++) { const s = d.idx[(c * d.kinds + k) * 2], n = d.idx[(c * d.kinds + k) * 2 + 1]; if (n) o.push(k + ':' + n); }
  console.log('cell', c % K, c >> 3, x0.toFixed(0), z0.toFixed(0), o.join(' '));
}
process.exit(0);
