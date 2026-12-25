// plan pictures of opened models: own cells, opened cells, wall lines, streets, map footprints → JSON for plan.py
import fs from 'fs';
import { bench, S } from './pbench.mjs';
import { PL } from './places.mjs';
const names = (process.argv[2] || 'shibuya').split(','), tag = process.argv[3] || 'plan', want = process.argv[4] ? process.argv[4].split(',').map(Number) : [3];
for (const n of names) {
  const [lat, lon] = PL[n], B = await bench({ lat, lon });
  const { pl, geo, W } = B, out = [];
  for (const t of pl._shown) { if (!t.cv || !t.open) continue; const h = t.hm, b = t.bld;
    for (let i = 0; i < t.cv.length; i++) { if (!want.includes(t.cv[i])) continue; const o = i * 12, pad = 8, x0 = b[o] - pad, z0 = b[o + 1] - pad, x1 = b[o + 2] + pad, z1 = b[o + 3] + pad;
      const c0 = Math.max(0, Math.floor((x0 - h.x0) / h.res)), c1 = Math.min(h.nx - 1, Math.floor((x1 - h.x0) / h.res)), r0 = Math.max(0, Math.floor((z0 - h.z0) / h.res)), r1 = Math.min(h.nz - 1, Math.floor((z1 - h.z0) / h.res));
      const cells = []; for (let r = r0; r <= r1; r++) { const row = []; for (let c = c0; c <= c1; c++) { const q = r * h.nx + c; row.push([h.data[q] & 32767, t.open[q], h.data[q] >> 15]); } cells.push(row); }
      const segs = []; for (let j = 0; j < t.bld.length / 12; j++) { const p = j * 12; if (b[p] > x1 || b[p + 2] < x0 || b[p + 1] > z1 || b[p + 3] < z0) continue; for (let k = b[p + 8] * 4, e = k + b[p + 9] * 4; k < e; k += 4) segs.push([j === i ? 1 : 0, t.segs[k] + t.ox, t.segs[k + 1] + t.oz, t.segs[k + 2] + t.ox, t.segs[k + 3] + t.oz]); }
      const ways = pl._ways(t), W2 = []; for (let k = 0; k < ways.length; k += 7) W2.push(ways.slice(k, k + 7));
      const fps = []; for (const c of W.cells.values()) for (const f of c.buildings) if (f.cx + f.rad > x0 && f.cx - f.rad < x1 && f.cz + f.rad > z0 && f.cz - f.rad < z1) fps.push(Array.from(f.ring).map((v) => +v.toFixed(2)));
      out.push({ n, key: t.key + '#' + i, cv: t.cv[i], x0: h.x0 + c0 * h.res, z0: h.z0 + r0 * h.res, res: h.res, top: b[o + 4], y0: t.y0[i], seat: t.seat[i], cells, segs, ways: W2, fps }); } }
  fs.writeFileSync(S + 'fm/out/' + tag + '_' + n + '.json', JSON.stringify(out)); console.log(n, out.length);
}
process.exit(0);
