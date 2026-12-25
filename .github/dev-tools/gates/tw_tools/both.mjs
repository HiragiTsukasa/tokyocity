// shores with water on both sides: which bodies, how long, at which levels
import { make, WT } from './hy.mjs';
const only = (process.argv[2] || '').split(',').filter(Boolean), K = 8;
const inR = (r, x, z) => { let c = false; for (let i = 0, n = r.length >> 1, j = n - 1; i < n; j = i++) { if ((r[i*2+1] > z) !== (r[j*2+1] > z) && x < (r[j*2]-r[i*2])*(z-r[i*2+1])/(r[j*2+1]-r[i*2+1])+r[i*2]) c = !c; } return c; };
const acc = new Map();
for (const p of WT.list.filter((p) => !only.length || only.includes(p.name))) {
  const { t, H, at } = await make(), tile = await at(p.lat, p.lon, 0), d = tile.data, tw = H.of(tile);
  for (let cy = 0; cy < K; cy++) for (let cx = 0; cx < K; cx++) {
    const ib = (cy * K + cx) * d.kinds * 2, ls = (k) => d.nums.subarray(d.idx[ib + k * 2], d.idx[ib + k * 2] + d.idx[ib + k * 2 + 1]);
    const cell = { x0: d.xb[cx], x1: d.xb[cx + 1], z0: d.zb[cy], z1: d.zb[cy + 1] };
    for (const _ of tw.fill(cell, ls(3), ls(4)));
    for (const s of cell.shores) for (let k = 0; k + 1 < s.n; k++) {
      if (s.face === 6 || s.face < 0) continue;
      const ax = s.p[k*2], az = s.p[k*2+1], ex = s.p[k*2+2]-ax, ez = s.p[k*2+3]-az, l = Math.hypot(ex, ez); if (l < 0.3) continue;
      const dx = ax+ex/2 + ez/l*0.12, dz = az+ez/2 - ex/l*0.12;
      if (dx < cell.x0 || dx > cell.x1 || dz < cell.z0 || dz > cell.z1) continue;
      const w = cell.water.findIndex((r) => inR(r, dx, dz)); if (w < 0) continue;
      const o = cell.waterBody[w], key = p.name + ' ' + s.b + '>' + o, e = acc.get(key) || { len: 0, n: 0, ca: d.water.body[s.b * 12], cb: d.water.body[o * 12], x: dx.toFixed(0), z: dz.toFixed(0), la: s.lv[k].toFixed(2), lb: tw.level(o, dx, dz).toFixed(2), wa: d.water.body[s.b*12+2].toFixed(0), wb: d.water.body[o*12+2].toFixed(0) };
      e.len += l; e.n++; acc.set(key, e);
    }
  }
}
for (const [k, e] of [...acc].sort((a, b) => b[1].len - a[1].len).slice(0, 60)) console.log(k, 'cls', e.ca, e.cb, 'len', e.len.toFixed(1), 'n', e.n, 'at', e.x, e.z, 'levels', e.la, e.lb, 'widths', e.wa, e.wb);
