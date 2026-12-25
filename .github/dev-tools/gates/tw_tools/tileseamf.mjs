// tileseam.mjs [names]: the level of the water on both sides of the borders between map tiles (every 4 m along the border)
import { make, WT } from './hyf.mjs';
const only = process.argv.slice(2), K = 8;
const inR = (r, x, z) => { let c = false; for (let i = 0, n = r.length >> 1, j = n - 1; i < n; j = i++) { if ((r[i*2+1] > z) !== (r[j*2+1] > z) && x < (r[j*2]-r[i*2])*(z-r[i*2+1])/(r[j*2+1]-r[i*2+1])+r[i*2]) c = !c; } return c; };
const all = [], big = [], seen = new Set();
const { t, H, at, tile } = await make();
for (const p of WT.list.filter((p) => !only.length || only.includes(p.name))) {
  const A = await at(p.lat, p.lon, 1), Ts = H.w && H.w._tiles ? H.w._tiles : null, KEYM = 1048576;
  const get = (tx, ty) => H.at(tx, ty);
  const wat = (T, x, z) => { const d = T.data, cx = Math.max(0, Math.min(K - 1, Math.floor((x - d.xb[0]) / (d.xb[K] - d.xb[0]) * K))), cy = Math.max(0, Math.min(K - 1, Math.floor((z - d.zb[0]) / (d.zb[K] - d.zb[0]) * K)));
    const ib = (cy * K + cx) * d.kinds * 2, L = d.nums.subarray(d.idx[ib + 6], d.idx[ib + 6] + d.idx[ib + 7]);
    for (let i = 0; i + 2 < L.length + 1; i += 3) { const off = L[i], n = L[i + 1], b = L[i + 2]; if (inR(d.coords.subarray(off, off + n * 2), x, z)) return T.level(b, x, z); } return NaN; };
  for (const [dx, dy] of [[1, 0], [0, 1], [-1, 0], [0, -1]]) {
    const a = get(A.tx, A.ty), b = get(A.tx + dx, A.ty + dy); if (!a || !b) continue;
    const key = [Math.min(A.tx, A.tx + dx), Math.min(A.ty, A.ty + dy), dx !== 0].join(); if (seen.has(key)) continue; seen.add(key);
    const d = A.data; let w = null;
    for (let q = 2; q < (dx ? d.zb[K] - d.zb[0] : d.xb[K] - d.xb[0]) - 2; q += 4) {
      const x = dx ? (dx > 0 ? d.xb[K] : d.xb[0]) : d.xb[0] + q, z = dy ? (dy > 0 ? d.zb[K] : d.zb[0]) : d.zb[0] + q;
      const ya = wat(a, x - dx * 0.05, z - dy * 0.05), yb = wat(b, x + dx * 0.05, z + dy * 0.05); if (ya !== ya || yb !== yb) continue;
      const e = Math.abs(ya - yb); all.push(e); if (!w || e > w[0]) w = [e, x, z, ya, yb];
    }
    if (w && w[0] > 0.02) big.push([p.name, dx, dy, ...w.map((v) => +v.toFixed(2))]);
  }
}
all.sort((a, b) => a - b); console.log('points', all.length, 'median', all[all.length >> 1], '99 %', all[Math.floor(all.length * 0.99)], 'max', all[all.length - 1], 'borders with a step > 2 cm', big.length);
for (const b of big.sort((a, b) => b[3] - a[3]).slice(0, 30)) console.log(...b);
process.exit(0);
