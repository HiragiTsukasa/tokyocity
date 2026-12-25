// How badly can a car stand on the road? Along the lanes of all streets that carry cars: height of the drawn road below the middle of a car and below its two axles (1.35 m before and behind). ROOT=<checkout> node kink.mjs name:lat,lon[:x,z] …
import { makeWorld, geo } from './wn.mjs';
const K = 8, A = 1.35, tot = [0, 0, 0, 0, 0];
for (const a of process.argv.slice(2)) {
  const [nm, ll, sp] = a.split(':'), [lat, lon] = ll.split(',').map(Number), M = await makeWorld(), W = M.W, tl = await M.at(lat, lon, 1), cells = [];
  for (let cy = 0; cy < K; cy++) for (let cx = 0; cx < K; cx++) { try { const c = M.cell(tl.tx * K + cx, tl.ty * K + cy); cells.push(c); W.cells.set(c.gx * 1048576 + c.gy, c); } catch (e) { } }
  const EK = new Set(), key = (x, z) => Math.round(x * 2) + '/' + Math.round(z * 2); for (const c of cells) for (const r of c.roads) if ((r.elev || r.ey) && !['rail', 'transit', 'path'].includes(r.cls)) { const p = r.pts, e = p.length - 2; for (const k of [0, e]) for (let u = -1; u <= 1; u++) for (let v = -1; v <= 1; v++) EK.add((Math.round(p[k] * 2) + u) + '/' + (Math.round(p[k + 1] * 2) + v)); }
  const capOf = (r) => { const p = r.pts, e = p.length - 2; return (EK.has(key(p[0], p[1])) ? 1 : 0) | (EK.has(key(p[e], p[e + 1])) ? 2 : 0); };
  let m = 0, n1 = 0, n2 = 0, n3 = 0, n4 = 0; const worst = [], at = sp ? sp.split(',').map(Number) : null; let loc = 0;
  for (const c of cells) for (const r of c.roads) {
    if (r.tunnel || r.elev || r.ey || ['path', 'rail', 'transit'].includes(r.cls) || r.width < 3.2) continue;
    const q = r.pts, cap = capOf(r);
    for (const s of r.oneway ? [0] : [-1, 1]) for (let i = 0; i + 3 < q.length; i += 2) {
      const ex = q[i + 2] - q[i], ez = q[i + 3] - q[i + 1], l = Math.hypot(ex, ez); if (l < 0.5) continue; const ux = ex / l, uz = ez / l, o = s * r.width / 4, k0 = cap & 1 && i === 0 ? 1.5 : 0, k1 = cap & 2 && i + 4 === q.length ? 1.5 : 0;
      for (let d = 0.5 + k0; d < l - k1; d += 1) { const x = q[i] + ux * d - uz * o, z = q[i + 1] + uz * d + ux * o; if (!W._cellAt(x, z) || !W._cellAt(x + ux * 2, z + uz * 2) || !W._cellAt(x - ux * 2, z - uz * 2)) continue;
        const y0 = W.terrainY(x, z), y1 = W.terrainY(x + ux * A, z + uz * A), y2 = W.terrainY(x - ux * A, z - uz * A), e = Math.abs(y0 - (y1 + y2) / 2); m++;
        if (e > 0.05) n1++; if (e > 0.1) n2++; if (e > 0.2) n3++; if (e > 0.4) n4++; if (e > 0.1) worst.push([e, x, z, r.cls]); if (at && Math.hypot(x - at[0], z - at[1]) < 40) loc = Math.max(loc, e); } }
  }
  worst.sort((p, q) => q[0] - p[0]); const f = worst[0];
  console.log(nm.padEnd(11), (m / 1000).toFixed(1), 'km of lanes; road under the middle of a car off the line between its axles by > 0.05 / 0.1 / 0.2 / 0.4 m:', n1, n2, n3, n4, 'm', f ? `worst ${f[0].toFixed(2)} at (${f[1].toFixed(1)}, ${f[2].toFixed(1)}) ${f[3]}` : '', at ? `| within 40 m of ${sp}: ${loc.toFixed(2)}` : '');
  [m, n1, n2, n3, n4].forEach((v, i) => { tot[i] += v; });
}
console.log('ALL', (tot[0] / 1000).toFixed(1), 'km', tot.slice(1).join(' ')); process.exit(0);
