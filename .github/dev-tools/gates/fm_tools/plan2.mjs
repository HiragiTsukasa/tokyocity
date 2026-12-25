// plan pictures of cut models (new code): cells of the window, outlines of the ways, standing wall lines, closing walls → JSON for plan2.py
//   node plan2.mjs place[,place] tag [tile#bld,…]
import fs from 'fs';
import { bench, S } from './pbench.mjs';
import { PL } from './places.mjs';
const names = (process.argv[2] || 'shibuya').split(','), tag = process.argv[3] || 'plan2', only = process.argv[4] ? process.argv[4].split(',') : null;
for (const n of names) {
  const [lat, lon] = PL[n], B = await bench({ lat, lon }), { pl, W } = B, out = [];
  for (const t of pl._shown) { if (!t.cut) continue; const b = t.bld;
    for (const [i, C] of t.cut) { if (!C.plan || (only && !only.includes(t.key + '#' + i))) continue; const o = i * 12, w = C.w, ox = t.ox, oz = t.oz, x0 = w.x0 + ox, z0 = w.z0 + oz, x1 = x0 + w.nx * w.res, z1 = z0 + w.nz * w.res;
      const segs = []; for (let j = 0; j < b.length / 12; j++) { const p = j * 12; if (b[p] > x1 || b[p + 2] < x0 || b[p + 1] > z1 || b[p + 3] < z0) continue; for (let k = b[p + 8] * 4, e = k + b[p + 9] * 4; k < e; k += 4) segs.push([j === i ? 1 : 0, t.segs[k] + ox, t.segs[k + 1] + oz, t.segs[k + 2] + ox, t.segs[k + 3] + oz]); }
      const ways = pl._ways(t), W2 = []; for (let k = 0; k < ways.length; k += 7) W2.push(ways.slice(k, k + 7));
      const fps = []; for (const f of ways.houses) if (f.cx + f.rad > x0 && f.cx - f.rad < x1 && f.cz + f.rad > z0 && f.cz - f.rad < z1) fps.push(Array.from(f.ring).map((v) => +v.toFixed(2)));
      const L = []; for (let j = 0; j < C.lines.length; j += 4) L.push([j / 4 < C.nStand ? 1 : 2, C.lines[j] + ox, C.lines[j + 1] + oz, C.lines[j + 2] + ox, C.lines[j + 3] + oz]);
      out.push({ n, key: t.key + '#' + i, cv: t.cv[i], x0, z0, res: w.res, nx: w.nx, nz: w.nz, top: b[o + 4], seat: t.seat[i], lab: Array.from(C.plan.lab), loops: C.plan.ways.map((q) => q.loops.map((l) => l.map((v, j) => +(v + (j & 1 ? oz : ox)).toFixed(2)))), lv: C.plan.ways.map((q) => [q.lo, q.hi, q.y0].map((v) => +v.toFixed(1))), segs, lines: L, ways: W2, fps }); } }
  fs.writeFileSync(S + 'fm/out/' + tag + '_' + n + '.json', JSON.stringify(out)); console.log(n, out.length);
}
process.exit(0);
