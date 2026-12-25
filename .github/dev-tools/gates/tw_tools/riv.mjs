// levels of rivers mapped as areas: against the lowest ground at their shore, and from bank to bank: node riv.mjs <names>
import { make, WT } from './hy.mjs';
const A = process.argv.slice(2), { H, at } = await make();
for (const nm of A) { const p = WT.list.find((q) => q.name === nm) || { lat: +nm.split(',')[0], lon: +nm.split(',')[1], name: nm }, tile = await at(p.lat, p.lon, 0), d = tile.data, tw = H.of(tile), R = d.water.run, C = d.coords, e = [], x = [], g = []; let worst = [0], wx = [0];
  for (let r = 0; r < tw.nr; r++) { const o = r * 8, b = R[o + 2]; if (!R[o + 1] || tw.cls(b) !== 0) continue; const S = tw._shore(r);
    for (let k = 1; k + 1 < S.n; k += 2) { const px = S.p[k * 2], pz = S.p[k * 2 + 1]; if (px < tw.x0 || px > tw.x1 || pz < tw.z0 || pz > tw.z1) continue;
      const dx = S.p[k * 2 + 2] - S.p[k * 2 - 2], dz = S.p[k * 2 + 3] - S.p[k * 2 - 1], l = Math.hypot(dx, dz) || 1, nx = dz / l, nz = -dx / l, W = tw.level(b, px, pz); let lo = Infinity;
      for (let q = -4; q <= 6; q++) { const h = tw._raw(px + nx * q, pz + nz * q); if (h === h && h < lo) lo = h; }
      if (lo < Infinity) { e.push(W - lo); if (Math.abs(W - lo) > Math.abs(worst[0])) worst = [W - lo, px, pz, W, lo]; }
      // straight across the water
      for (let q = 4; q < 60; q += 2) if (!tw.inWater(px - nx * q, pz - nz * q)) { const w2 = tw.level(b, px - nx * (q - 1), pz - nz * (q - 1)); x.push(Math.abs(w2 - W)); if (Math.abs(w2 - W) > Math.abs(wx[0])) wx = [w2 - W, px, pz, q]; break; } } }
  const Q = (v, f) => v.length ? v[Math.floor(f * (v.length - 1))].toFixed(2) : '-'; e.sort((a, b) => a - b); x.sort((a, b) => a - b);
  console.log(nm, 'rural', d.water.rural, 'shore points', e.length, '| level − lowest ground at the shore 5 %', Q(e, 0.05), '25 %', Q(e, 0.25), 'median', Q(e, 0.5), '75 %', Q(e, 0.75), '95 %', Q(e, 0.95), '| across: median', Q(x, 0.5), '95 %', Q(x, 0.95), 'max', Q(x, 1), '| worst', worst.map((v) => +v.toFixed(1)).join(' '), '/', wx.map((v) => +v.toFixed(1)).join(' ')); }
process.exit(0);
