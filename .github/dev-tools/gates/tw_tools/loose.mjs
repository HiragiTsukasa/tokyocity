// where outlines of an opening have no shore record: node loose.mjs <tile name> <cx> <cy>
import { make, WT } from './hy.mjs';
const [name, cx, cy] = [process.argv[2], +process.argv[3], +process.argv[4]], K = 8, p = WT.list.find((q) => q.name === name);
const { H, at } = await make(); const tile = await at(p.lat, p.lon, 0), d = tile.data, tw = H.of(tile);
const ib = (cy * K + cx) * d.kinds * 2, ls = (k) => d.nums.subarray(d.idx[ib + k * 2], d.idx[ib + k * 2] + d.idx[ib + k * 2 + 1]);
const cell = { x0: d.xb[cx], x1: d.xb[cx + 1], z0: d.zb[cy], z1: d.zb[cy + 1] };
const g = tw.fill(cell, ls(3), ls(4)); while (!g.next().done);
const O = cell.opening, B = d.water.body, E = 0.01;
console.log('cell', cell.x0.toFixed(1), cell.x1.toFixed(1), cell.z0.toFixed(1), cell.z1.toFixed(1), 'rings', O.rings.length, 'quads', O.quads.length, 'edges', O.edges.length);
O.rings.forEach((r, q) => {
  const b = cell.waterBody[q]; let miss = 0, L = 0; const n = r.length >> 1, out = [];
  for (let i = 0, j = n - 1; i < n; j = i++) {
    const ax = r[j*2], az = r[j*2+1], bx = r[i*2], bz = r[i*2+1], l = Math.hypot(bx-ax, bz-az), mx = (ax+bx)/2, mz = (az+bz)/2; if (l < 0.05) continue; L += l;
    if ((Math.abs(ax-bx) < E && (Math.abs(ax-cell.x0) < E || Math.abs(ax-cell.x1) < E)) || (Math.abs(az-bz) < E && (Math.abs(az-cell.z0) < E || Math.abs(az-cell.z1) < E))) continue;
    let dm = Infinity; for (const w of O.edges) for (let k = 0; k + 1 < w.n; k++) { const cx0 = w.p[k*2], cz0 = w.p[k*2+1], fx = w.p[k*2+2]-cx0, fz = w.p[k*2+3]-cz0, l2 = fx*fx+fz*fz; if (l2 < 1e-9) continue; let t = ((mx-cx0)*fx+(mz-cz0)*fz)/l2; t = t<0?0:t>1?1:t; dm = Math.min(dm, Math.hypot(mx-cx0-fx*t, mz-cz0-fz*t)); }
    if (dm > 0.05) { miss += l; out.push([ax.toFixed(1), az.toFixed(1), '→', bx.toFixed(1), bz.toFixed(1), 'l', l.toFixed(1), 'nearest shore', dm.toFixed(2)].join(' ')); }
  }
  console.log('ring', q, 'body', b, 'cls', B[b*12], 'moat', B[b*12+1], 'area', B[b*12+10].toFixed(0), 'id', B[b*12+11], 'points', n, 'length', L.toFixed(0), 'without shore', miss.toFixed(1)); for (const o of out.slice(0, 8)) console.log('    ', o);
});
