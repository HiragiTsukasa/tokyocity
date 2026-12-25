// seam2.mjs [names]: like tileseam, but the level as drawn (exactly on the border), with class, area and id of the water on both sides
import { make, WT } from './hy.mjs';
const only = process.argv.slice(2), K = 8, BODY = 12, CL = ['RIVER', 'STILL', 'SEA', 'POOL', 'LINEW'];
const inR = (r, x, z) => { let c = false; for (let i = 0, n = r.length >> 1, j = n - 1; i < n; j = i++) { if ((r[i*2+1] > z) !== (r[j*2+1] > z) && x < (r[j*2]-r[i*2])*(z-r[i*2+1])/(r[j*2+1]-r[i*2+1])+r[i*2]) c = !c; } return c; };
const { H, at } = await make(), seen = new Set(), all = [], big = [];
const wat = (T, x, z, X, Z) => { const d = T.data, cx = Math.max(0, Math.min(K - 1, Math.floor((x - d.xb[0]) / (d.xb[K] - d.xb[0]) * K))), cy = Math.max(0, Math.min(K - 1, Math.floor((z - d.zb[0]) / (d.zb[K] - d.zb[0]) * K)));
  const ib = (cy * K + cx) * d.kinds * 2, L = d.nums.subarray(d.idx[ib + 6], d.idx[ib + 6] + d.idx[ib + 7]);
  for (let i = 0; i + 2 < L.length + 1; i += 3) { const off = L[i], n = L[i + 1], b = L[i + 2]; if (inR(d.coords.subarray(off, off + n * 2), x, z)) return [T.level(b, X, Z), b]; } return null; };
const info = (T, b) => { const B = T.w.body, o = b * BODY; return CL[B[o]] + ' m' + B[o + 1] + ' w' + B[o + 2].toFixed(0) + ' a' + B[o + 10].toFixed(0) + ' id' + B[o + 11] + ' st' + T.L.bst[b]; };
for (const p of WT.list.filter((p) => !only.length || only.includes(p.name))) {
  const A = await at(p.lat, p.lon, 1);
  for (const [dx, dy] of [[1, 0], [0, 1], [-1, 0], [0, -1]]) {
    const a = H.at(A.tx, A.ty), b = H.at(A.tx + dx, A.ty + dy); if (!a || !b) continue;
    const key = [Math.min(A.tx, A.tx + dx), Math.min(A.ty, A.ty + dy), dx !== 0].join(); if (seen.has(key)) continue; seen.add(key);
    const d = A.data; let w = null;
    for (let q = 2; q < (dx ? d.zb[K] - d.zb[0] : d.xb[K] - d.xb[0]) - 2; q += 4) {
      const x = dx ? (dx > 0 ? d.xb[K] : d.xb[0]) : d.xb[0] + q, z = dy ? (dy > 0 ? d.zb[K] : d.zb[0]) : d.zb[0] + q;
      const ya = wat(a, x - dx * 0.05, z - dy * 0.05, x, z), yb = wat(b, x + dx * 0.05, z + dy * 0.05, x, z); if (!ya || !yb || ya[0] !== ya[0] || yb[0] !== yb[0]) continue;
      const e = Math.abs(ya[0] - yb[0]); all.push(e); if (!w || e > w[0]) w = [e, x, z, ya[0], yb[0], info(a, ya[1]), info(b, yb[1])];
    }
    if (w && w[0] > 0.02) big.push([p.name, dx, dy, ...w.map((v) => typeof v === 'number' ? +v.toFixed(2) : v)]);
  }
}
all.sort((a, b) => a - b); console.log('drawn: points', all.length, 'median', all[all.length >> 1], '99 %', all[Math.floor(all.length * 0.99)], 'max', all[all.length - 1], 'borders with a step > 2 cm', big.length);
for (const b of big.sort((a, b) => b[3] - a[3]).slice(0, 40)) console.log(...b);
process.exit(0);
