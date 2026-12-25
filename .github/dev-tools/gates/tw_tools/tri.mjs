// water rings of every cell: triangulated area against the area of the ring
import { createRequire } from 'module';
const require = createRequire(import.meta.url), { list } = require('./watertiles.js'), w = require('./w.js').load();
const T = await import('/home/user/tokyocity/lib/three.module.js').catch(async () => import('/home/user/tokyocity/lib/three.module.min.js'));
const { ShapeUtils, Vector2 } = T;
let n = 0, bad = 0, worst = [], tris = 0, ms = 0, big = 0;
for (const p of list) {
  const d = w.tile(p.tx, p.ty), C = d.coords, B = d.water.body;
  for (let c = 0; c < 64; c++) {
    const ib = c * d.kinds * 2, a = d.nums.subarray(d.idx[ib + 6], d.idx[ib + 6] + d.idx[ib + 7]);
    for (let i = 0; i < a.length; i += 3) {
      const r = C.subarray(a[i], a[i] + a[i + 1] * 2), v = []; n++;
      for (let k = 0; k < r.length; k += 2) v.push(new Vector2(r[k] - r[0], r[k + 1] - r[1]));
      const t0 = performance.now(), F = ShapeUtils.triangulateShape(v, []), e = performance.now() - t0; ms += e; if (e > big) big = e;
      let s = 0; for (let k = 0, j = v.length - 1; k < v.length; j = k++) s += v[j].x * v[k].y - v[k].x * v[j].y; s = Math.abs(s / 2);
      let g = 0; for (const f of F) g += Math.abs((v[f[1]].x - v[f[0]].x) * (v[f[2]].y - v[f[0]].y) - (v[f[2]].x - v[f[0]].x) * (v[f[1]].y - v[f[0]].y)) / 2; tris += F.length;
      if (Math.abs(g - s) > 1 + 0.002 * s) { bad++; worst.push([Math.abs(g - s), s, p.name, c, a[i + 2], B[a[i + 2] * 12], r.length / 2]); }
    }
  }
}
worst.sort((x, y) => y[0] - x[0]);
console.log(n, 'rings', tris, 'triangles', bad, 'with a wrong area; ms total', ms.toFixed(0), 'worst', big.toFixed(1)); for (const x of worst.slice(0, 15)) console.log(x.map(v => typeof v === 'number' ? +v.toFixed(1) : v).join(' '));
