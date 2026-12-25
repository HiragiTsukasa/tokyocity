// node rlen.mjs <names>: metres of railing along the water per tile (records of the tile worker, kind 1), and time of the worker
import { make, WT } from './hy.mjs';
const { H, at } = await make();
for (const nm of process.argv.slice(2)) { const p = WT.list.find((q) => q.name === nm), a = performance.now(), tl = await at(p.lat, p.lon, 0), d = tl.data; let L = 0, n = 0;
  for (let c = 0; c < 64; c++) { const ib = c * d.kinds * 2, sh = d.nums.subarray(d.idx[ib + 8], d.idx[ib + 8] + d.idx[ib + 9]); for (let i = 0; i < sh.length; i += 5) if (sh[i + 4] === 1) { n++; const q = d.coords.subarray(sh[i], sh[i] + sh[i + 1] * 2); for (let k = 2; k < q.length; k += 2) L += Math.hypot(q[k] - q[k - 2], q[k + 1] - q[k - 1]); } }
  console.log(nm, 'railing', L.toFixed(0), 'm in', n, 'pieces'); }
process.exit(0);
