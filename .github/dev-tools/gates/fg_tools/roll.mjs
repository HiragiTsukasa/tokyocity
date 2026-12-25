// How far does a car lean sideways? Along the lanes of all streets that carry cars: difference of the drawn road below the left and the right wheels (a truck: 1.09 m from the middle), as the sine of the lean. ROOT=<checkout> node roll.mjs name:lat,lon[:x,z] …
import { makeWorld, geo } from './wn.mjs';
const K = 8, T = 1.09, tot = [0, 0, 0, 0, 0], all = [];
for (const a of process.argv.slice(2)) {
  const [nm, ll, sp] = a.split(':'), [lat, lon] = ll.split(',').map(Number), M = await makeWorld(), W = M.W, tl = await M.at(lat, lon, 1), cells = [];
  for (let cy = 0; cy < K; cy++) for (let cx = 0; cx < K; cx++) { try { const c = M.cell(tl.tx * K + cx, tl.ty * K + cy); cells.push(c); W.cells.set(c.gx * 1048576 + c.gy, c); } catch (e) { } }
  let m = 0, n1 = 0, n2 = 0, n3 = 0, n4 = 0; const worst = [], at = sp ? sp.split(',').map(Number) : null; let loc = 0;
  for (const c of cells) for (const r of c.roads) {
    if (r.tunnel || r.elev || r.ey || ['path', 'rail', 'transit'].includes(r.cls) || r.width < 3.2) continue;
    const q = r.pts, main = ['trunk', 'primary', 'secondary', 'tertiary', 'motorway'].includes(r.cls);
    if (!main) continue;
    for (const s of [-1, 1]) for (let i = 0; i + 3 < q.length; i += 2) {
      const ex = q[i + 2] - q[i], ez = q[i + 3] - q[i + 1], l = Math.hypot(ex, ez); if (l < 0.5) continue; const ux = ex / l, uz = ez / l, o = s * r.width / 4;
      for (let d = 0.5; d < l; d += 1) { const x = q[i] + ux * d - uz * o, z = q[i + 1] + uz * d + ux * o; if (!W._cellAt(x, z) || !W._cellAt(x + 2, z + 2) || !W._cellAt(x - 2, z - 2)) continue;
        const e = Math.abs(W.terrainY(x - uz * T, z + ux * T) - W.terrainY(x + uz * T, z - ux * T)) / (2 * T); m++;
        if (e > 0.1) n1++; if (e > 0.2) n2++; if (e > 0.3) n3++; if (e > 0.4) n4++; if (e > 0.2) { worst.push([e, x, z, r.cls]); all.push([+e.toFixed(2), +x.toFixed(1), +z.toFixed(1), r.cls, nm]); } if (at && Math.hypot(x - at[0], z - at[1]) < 100) loc = Math.max(loc, e); } }
  }
  worst.sort((p, q) => q[0] - p[0]); const f = worst[0];
  console.log(nm.padEnd(11), (m / 1000).toFixed(1), 'km of lanes of main streets; a truck leans by > 10 / 20 / 30 / 40 %:', n1, n2, n3, n4, 'm', f ? `worst ${f[0].toFixed(2)} at (${f[1].toFixed(1)}, ${f[2].toFixed(1)}) ${f[3]}` : '', at ? `| within 100 m of ${sp}: ${loc.toFixed(2)}` : '');
  [m, n1, n2, n3, n4].forEach((v, i) => { tot[i] += v; });
}
console.log('ALL', (tot[0] / 1000).toFixed(1), 'km', tot.slice(1).join(' '));
if (process.env.OUT) (await import('fs')).writeFileSync(process.env.OUT, JSON.stringify(all)); process.exit(0);
