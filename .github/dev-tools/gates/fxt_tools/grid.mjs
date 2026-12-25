// grid.mjs x,z[,half[,step]] …: drawn ground minus raw ground, raw ground, and what lies there
import { rig, tileOf } from './rig.mjs';
const P = process.argv.slice(2).map((s) => s.split(',').map(Number)), R = await rig(), done = new Map();
for (const [x, z, h = 12, st = 2] of P) {
  const lat = 35.6812 - z / 110953.1, lon = 139.7671 + x / 90525.2, t = tileOf(lat, lon), key = t.tx + '/' + t.ty;
  if (!done.has(key)) { done.clear(); done.set(key, await R.build(t.tx, t.ty)); }
  const { W } = done.get(key), H = W.hydro;
  console.log(`== ${x},${z} drawn (rows: z from ${z - h}, columns: x from ${x - h}, step ${st})`);
  for (let c = z - h; c <= z + h + 1e-6; c += st) { let s = ''; for (let a = x - h; a <= x + h + 1e-6; a += st) s += W.terrainY(a, c).toFixed(1).padStart(6); s += '  |'; for (let a = x - h; a <= x + h + 1e-6; a += st) s += H.groundAt(a, c).toFixed(1).padStart(6); console.log(c.toFixed(0).padStart(7) + s); }
  const W1 = W._cellCoord(x, z), seen = new Set();
  for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const cell = W.cells.get((W1.gx + dx) + ',' + (W1.gy + dy)) || [...W.cells.values()].find((q) => q.gx === W1.gx + dx && q.gy === W1.gy + dy); if (!cell) continue;
    for (const r of cell.roads) { const p = r.pts; let d = 1e9; for (let i = 0; i + 3 < p.length; i += 2) { const ex = p[i + 2] - p[i], ez = p[i + 3] - p[i + 1], l = ex * ex + ez * ez || 1, u = Math.max(0, Math.min(1, ((x - p[i]) * ex + (z - p[i + 1]) * ez) / l)); d = Math.min(d, Math.hypot(p[i] + ex * u - x, p[i + 1] + ez * u - z)); } if (d < h) console.log(`   ${r.cls}/${r.sub} ${r.name || ''} w ${r.width} layer ${r.layer} bridge ${!!r.bridge} tunnel ${!!r.tunnel} elev ${!!r.elev} di ${r.di} d ${d.toFixed(1)} pts ${p.length / 2}`); } }
}
process.exit(0);
