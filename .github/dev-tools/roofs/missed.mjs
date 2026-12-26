// Models the game leaves standing although they lie over a street or over tracks:  node missed.mjs <lat,lon> [name]
// Every real model within 260 m that is NOT opened (t.cv < 2), is lower than 14 m and has at least 40 % of its cells (of the
// height map) on a street, a footway or tracks of the map: size, height, the shares, and how many of its cells the map shows
// as a building. (An arcade that is missed stands on its street as a block.)
import { bench, ROOT, VQ } from './rig.mjs';
const { stamp, fill } = await import(ROOT + '/js/cutout.js?' + VQ);
const [lat, lon] = process.argv[2].split(',').map(Number);
const B = await bench({ lat, lon, R: 300, pr: 260 }), { pl, X, Z } = B;
for (const t of pl._shown) {
  if (!t.cv) continue;
  const ways = pl._ways(t), h = t.hm, d = h.data, res = h.res, Bd = t.bld;
  for (let i = 0; i < t.cv.length; i++) {
    if (t.cv[i] >= 2) continue;
    const o = i * 12, bx0 = Bd[o], bz0 = Bd[o + 1], bx1 = Bd[o + 2], bz1 = Bd[o + 3], top = Bd[o + 4] - (t.dip ? t.dip[i] : 0);
    if (top >= 14 || top < 2.2 || Math.hypot((bx0 + bx1) / 2 - X, (bz0 + bz1) / 2 - Z) > 260) continue;
    const c0 = Math.max(0, Math.floor((bx0 - h.x0) / res)), r0 = Math.max(0, Math.floor((bz0 - h.z0) / res)), w = { x0: h.x0 + c0 * res, z0: h.z0 + r0 * res, res, nx: Math.min(h.nx - 1, Math.floor((bx1 - h.x0) / res)) - c0 + 1, nz: Math.min(h.nz - 1, Math.floor((bz1 - h.z0) / res)) - r0 + 1 };
    if (!(w.nx > 0 && w.nz > 0)) continue;
    const F = new Uint8Array(w.nx * w.nz), lim = Math.round((Bd[o + 4] + 0.3) * 10) + 1;
    for (let k = 0; k < ways.length; k += 7) { const hw = ways[k + 4]; if (Math.max(ways[k], ways[k + 2]) < bx0 - hw || Math.min(ways[k], ways[k + 2]) > bx1 + hw || Math.max(ways[k + 1], ways[k + 3]) < bz0 - hw || Math.min(ways[k + 1], ways[k + 3]) > bz1 + hw) continue;
      stamp(F, w, ways[k], ways[k + 1], ways[k + 2], ways[k + 3], hw, ways[k + 5] === 1 ? 2 : 1); if (ways[k + 5] === 0) stamp(F, w, ways[k], ways[k + 1], ways[k + 2], ways[k + 3], ways[k + 6], 4); }
    for (const b of ways.houses) if (b.cx + b.rad > bx0 && b.cx - b.rad < bx1 && b.cz + b.rad > bz0 && b.cz - b.rad < bz1) fill(F, w, [b.ring], 0, 0, 32);
    let ns = 0, nRoad = 0, nRail = 0, nWay = 0, nMap = 0, sx = 0, sz = 0, sxx = 0, szz = 0, sxz = 0;
    for (let r = 0, q = 0; r < w.nz; r++) for (let c = 0, p = (r + r0) * h.nx + c0; c < w.nx; c++, p++, q++) { const v = d[p] & 32767, f = F[q]; if (!v || v > lim) continue; ns++; if (f & 1) nRoad++; if (f & 2) nRail++; if (f & 4) nWay++; if (f & 32) nMap++; sx += c; sz += r; sxx += c * c; szz += r * r; sxz += c * r; }
    if (ns < 10 || (nRoad + nRail) < ns * 0.4) continue;
    const mx = sx / ns, mz = sz / ns, a = sxx / ns - mx * mx, c = szz / ns - mz * mz, b = sxz / ns - mx * mz, m = (a + c) / 2, e = Math.sqrt(Math.max(0, (a - c) * (a - c) / 4 + b * b));
    console.log(t.key + '#' + i, 'cv', t.cv[i], 'top', top.toFixed(1), 'cells', ns, 'm2', Math.round(ns * res * res), 'len', (Math.sqrt(12 * (m + e)) * res).toFixed(0), 'wid', (Math.sqrt(12 * Math.max(0.01, m - e)) * res).toFixed(0), 'road', (nRoad / ns).toFixed(2), 'way', (nWay / ns).toFixed(2), 'rail', (nRail / ns).toFixed(2), 'map', (nMap / ns).toFixed(2), 'at', ((bx0 + bx1) / 2).toFixed(0), ((bz0 + bz1) / 2).toFixed(0));
  }
}
process.exit(0);
