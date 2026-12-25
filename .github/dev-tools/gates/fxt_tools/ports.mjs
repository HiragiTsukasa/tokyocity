// ports.mjs <tag> [tile places…]: stretches of a track that the ground of a street covers (shut), how long they are and whether they are open at both ends
import fs from 'fs';
import { rig, tileOf, PLACES } from './rig.mjs';
const tag = process.argv[2], names = process.argv.slice(3), R = await rig(), done = new Set(), all = [];
for (const n of names.length ? names : Object.keys(PLACES)) {
  const [lat, lon] = PLACES[n] || n.split(',').map(Number), t = tileOf(lat, lon), key = t.tx + '/' + t.ty; if (done.has(key)) continue; done.add(key);
  const { W } = await R.build(t.tx, t.ty); let k = 0;
  for (const c of W.cells.values()) if (c.beds) for (const w of c.beds.walls) if (w.k === 4) { k++; all.push({ n, x: +((w.a[0] + w.b[0]) / 2).toFixed(1), z: +((w.a[1] + w.b[1]) / 2).toFixed(1), nx: +w.nx.toFixed(2), nz: +w.nz.toFixed(2), wd: +Math.hypot(w.b[0] - w.a[0], w.b[1] - w.a[1]).toFixed(1), h: +(w.a[3] - w.a[2]).toFixed(1), y: +w.a[2].toFixed(1) }); }
  console.log(n, 'portal faces', k);
}
// pairs: two faces that look away from each other, less than 30 m apart along their direction
const pairs = []; for (let i = 0; i < all.length; i++) for (let j = i + 1; j < all.length; j++) { const a = all[i], b = all[j], dx = b.x - a.x, dz = b.z - a.z, al = -(dx * a.nx + dz * a.nz), ac = Math.abs(dx * a.nz - dz * a.nx); if (a.nx * b.nx + a.nz * b.nz < -0.8 && al > 0 && al < 40 && ac < 3) pairs.push({ n: a.n, x: a.x, z: a.z, len: +al.toFixed(1), h: a.h, y: a.y, w: a.wd }); }
for (const p of pairs) console.log('  pair', JSON.stringify(p));
fs.writeFileSync(new URL('../out/ports_' + tag + '.json', import.meta.url), JSON.stringify({ all, pairs }));
process.exit(0);
