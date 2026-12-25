// fdump.mjs <out.json> <place> …: points every 2 m along every fence drawn beside a track, with height
import { rig, tileOf, PLACES } from './rig.mjs'; import fs from 'fs';
const R = await rig(), out = {};
for (const nm of process.argv.slice(3)) { const p = PLACES[nm], t = tileOf(p[0], p[1]), { W } = await R.build(t.tx, t.ty, {}), a = [], ways = [];
  for (const c of W.cells.values()) for (const f of c.fences) { if (f.guard) continue; const q = f.pts; for (let i = 0; i + 3 < q.length; i += 2) { const L = Math.hypot(q[i + 2] - q[i], q[i + 3] - q[i + 1]); for (let s = 1; s < L; s += 2) { const x = q[i] + (q[i + 2] - q[i]) * s / L, z = q[i + 1] + (q[i + 3] - q[i + 1]) * s / L; a.push([+x.toFixed(2), +z.toFixed(2)]); } } }
  for (const c of W.cells.values()) for (const r of c.roads) if (!r.elev && r.cls !== 'rail' && r.cls !== 'transit' && !(r.tunnel)) ways.push([r.width / 2 + (r.sidewalk || 0), ...r.pts]);
  out[nm] = { a, ways }; }
fs.writeFileSync(process.argv[2], JSON.stringify(out)); process.exit(0);
