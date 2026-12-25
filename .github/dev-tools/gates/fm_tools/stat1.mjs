// what partly opened models look like: per building the opened cells, how low the model is there, how deep the opened strips are
import { bench } from './pbench.mjs';
import { PL } from './places.mjs';
const names = (process.argv[2] || 'shibuya').split(',');
for (const n of names) {
  const [lat, lon] = PL[n], B = await bench({ lat, lon });
  const { pl, geo, W } = B, rows = [];
  for (const t of pl._shown) { if (!t.cv || !t.open) continue; const h = t.hm, d = h.data, op = t.open, nx = h.nx, nz = h.nz;
    for (let i = 0; i < t.cv.length; i++) { const c = t.cv[i]; if (c < 3) continue; const o = i * 12, b = t.bld, lim = Math.round((b[o + 4] + 0.3) * 10) + 1;
      const c0 = Math.max(0, Math.floor((b[o] - h.x0) / h.res)), c1 = Math.min(nx - 1, Math.floor((b[o + 2] - h.x0) / h.res)), r0 = Math.max(0, Math.floor((b[o + 1] - h.z0) / h.res)), r1 = Math.min(nz - 1, Math.floor((b[o + 3] - h.z0) / h.res));
      let own = 0, on = 0, low = 0, vlow = 0, under = 0; const g = pl._openGround(t, i, false), y0 = t.y0[i], seat = t.seat[i], glo = g.lo, ghi = g.hi;
      // depth of an opened cell: steps to the nearest cell that is not opened model
      for (let r = r0; r <= r1; r++) for (let cc = c0; cc <= c1; cc++) { const q = r * nx + cc, v = d[q] & 32767; if (!v || v > lim) continue; own++; if (!op[q]) continue; on++; const top = seat + (v - 1) / 10; if (top < y0 + 0.05) low++; if (top < y0 + 0.4) under++; if (top < ghi + 2.4) vlow++; }
      const ll = geo.worldToLonLat((b[o] + b[o + 2]) / 2, (b[o + 1] + b[o + 3]) / 2);
      rows.push(`${c} ${t.key}#${i} x ${((b[o] + b[o + 2]) / 2).toFixed(0)} z ${((b[o + 1] + b[o + 3]) / 2).toFixed(0)} ${ll.lat.toFixed(5)},${ll.lon.toFixed(5)} top ${b[o + 4].toFixed(1)} area ${b[o + 7].toFixed(0)} open ${(on * h.res * h.res).toFixed(0)} m² of ${(own * h.res * h.res).toFixed(0)}  res ${h.res.toFixed(2)} ground ${glo.toFixed(1)}..${ghi.toFixed(1)} seat ${seat.toFixed(1)} y0 ${y0.toFixed(1)}  low ${(100 * low / on).toFixed(0)} % <y0+.4 ${(100 * under / on).toFixed(0)} % <2.4 ${(100 * vlow / on).toFixed(0)} %`); } }
  console.log('==', n, rows.length); for (const r of rows.sort()) console.log('  ' + r);
}
process.exit(0);
