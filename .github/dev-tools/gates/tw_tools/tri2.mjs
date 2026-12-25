// tri2.mjs [names]: the game's own ear clipping on the water outlines of every cell: how many need the fallback?
import { createRequire } from 'module'; import fs from 'fs';
const require = createRequire(import.meta.url), { list } = require('./watertiles.js'), w = require('./w.js').load(), only = process.argv[2] ? process.argv[2].split(',') : null;
const src = fs.readFileSync('/home/user/tokyocity/js/meshers.js', 'utf8'), a0 = src.indexOf('function ENode'), a1 = src.indexOf('export function triangulate');
const body = src.slice(a0, a1) + src.slice(a1 + 7, src.indexOf('\n}', a1) + 2), tri = new Function('data', body + '\nreturn triangulate(data, null);');
let n = 0, bad = 0, tris = 0, extra = 0, ms = 0; const per = {};
for (const p of list) {
  if (only && !only.includes(p.name)) continue;
  const d = w.tile(p.tx, p.ty), C = d.coords;
  for (let c = 0; c < 64; c++) {
    const ib = c * d.kinds * 2, a = d.nums.subarray(d.idx[ib + 6], d.idx[ib + 6] + d.idx[ib + 7]);
    for (let i = 0; i < a.length; i += 3) {
      const r = C.subarray(a[i], a[i] + a[i + 1] * 2), D = []; n++;
      for (let k = 0; k < r.length; k += 2) D.push(r[k] - d.xb[c & 7], r[k + 1] - d.zb[c >> 3]);
      const t0 = performance.now(), t = tri(D.slice()); ms += performance.now() - t0;
      let A = 0, S = 0; for (let i = 0, m = D.length / 2, j = m - 1; i < m; j = i++) A += D[j * 2] * D[i * 2 + 1] - D[i * 2] * D[j * 2 + 1]; A = Math.abs(A);
      for (let i = 0; i < t.length; i += 3) { const a = t[i] * 2, b = t[i + 1] * 2, e = t[i + 2] * 2; S += Math.abs((D[b] - D[a]) * (D[e + 1] - D[a + 1]) - (D[e] - D[a]) * (D[b + 1] - D[a + 1])); }
      tris += t.length / 3;
      if (Math.abs(S - A) > 0.01 + 1e-6 * A) { bad++; const q = per[p.name] || (per[p.name] = []); q.push([c, D.length / 2, +(A / 2).toFixed(0), +((S - A) / 2).toFixed(2)].join('/')); }
    }
  }
}
console.log('outlines', n, 'ear clipping fails', bad, 'tris', tris, 'ms', ms.toFixed(0)); for (const k in per) console.log('  ', k, per[k].slice(0, 6).join('  '));
