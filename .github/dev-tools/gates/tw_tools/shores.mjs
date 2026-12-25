// shores of one cell near a place, with full precision: node shores.mjs <tile name | lat,lon> <cx> <cy> <x> <z> <radius>
import { make, WT } from './hy.mjs';
const A = process.argv.slice(2), K = 8, p = WT.list.find((q) => q.name === A[0]) || { lat: +A[0].split(',')[0], lon: +A[0].split(',')[1] }, [cx, cy, x, z, R] = A.slice(1).map(Number);
const { H, at } = await make(); const tile = await at(p.lat, p.lon, 0), d = tile.data, tw = H.of(tile);
const ib = (cy * K + cx) * d.kinds * 2, ls = (k) => d.nums.subarray(d.idx[ib + k * 2], d.idx[ib + k * 2] + d.idx[ib + k * 2 + 1]);
const cell = { x0: d.xb[cx], x1: d.xb[cx + 1], z0: d.zb[cy], z1: d.zb[cy + 1] };
const near = (p, n) => { let m = Infinity; for (let i = 0; i + 1 < n; i++) { const ax = p[i*2], az = p[i*2+1], ex = p[i*2+2]-ax, ez = p[i*2+3]-az, l2 = ex*ex+ez*ez || 1; let t = ((x-ax)*ex+(z-az)*ez)/l2; t = Math.max(0, Math.min(1, t)); m = Math.min(m, Math.hypot(ax+ex*t-x, az+ez*t-z)); } return m; };
const g = tw.fill(cell, ls(3), ls(4)); while (!g.next().done);
const sh = ls(4); console.log('records of the tile worker');
for (let i = 0; i < sh.length; i += 5) { const q = d.coords.subarray(sh[i], sh[i] + sh[i+1]*2); if (near(q, sh[i+1]) < R) console.log('  run', sh[i+2], 'arc', sh[i+3].toFixed(2), 'kind', sh[i+4], 'body', d.water.run[sh[i+2]*8+2], Array.from(q).map((v) => v.toFixed(2)).join(' ')); }
console.log('shores'); for (const s of cell.shores) if (near(s.p, s.n) < R) console.log('  b', s.b, 'face', s.face, s.rail ? 'rail' : '', 's0', s.s0.toFixed(2), 't', s.t0.toFixed(1), s.t1.toFixed(1), Array.from(s.p).map((v) => v.toFixed(2)).join(' '));
console.log('channels'); for (const c of tw.channels(cell.x0, cell.z0, cell.x1, cell.z1)) if (near(c.ring, c.ring.length >> 1) < R) console.log('  b', c.b, 'n', c.n, 'open', c.open0, c.open1, Array.from(c.ring).map((v) => v.toFixed(2)).join(' '));
