// recs.mjs x,z,r …: the ways within r of a place as the map has them
import { rig, tileOf } from './rig.mjs';
const P = process.argv.slice(2).map((s) => s.split(',').map(Number)), R = await rig(), done = new Map();
for (const [x, z, r] of P) {
  const lat = 35.6812 - z / 110953.1, lon = 139.7671 + x / 90525.2, t = tileOf(lat, lon), key = t.tx + '/' + t.ty;
  if (!done.has(key)) { done.clear(); done.set(key, await R.build(t.tx, t.ty)); }
  const { W } = done.get(key), g = W._cellCoord(x, z), K = 8;
  console.log('==', x, z, 'cell', g.gx % 8, g.gy % 8);
  for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const gx = g.gx + dx, gy = g.gy + dy, T = W._tiles.get(Math.floor(gx / K) * 1048576 + Math.floor(gy / K)); if (!T || T.state !== 'ready') { console.log('no tile', dx, dy); continue; }
    for (const q of W._records(T, gx, gy).roads) { const p = q.pts; let d = 1e9; for (let i = 0; i + 3 < p.length; i += 2) { const ex = p[i + 2] - p[i], ez = p[i + 3] - p[i + 1], l = ex * ex + ez * ez || 1, u = Math.max(0, Math.min(1, ((x - p[i]) * ex + (z - p[i + 1]) * ez) / l)); d = Math.min(d, Math.hypot(p[i] + ex * u - x, p[i + 1] + ez * u - z)); }
      if (d < r) console.log(`  ${d.toFixed(1).padStart(5)} m ${q.cls}/${q.sub || ''} ${q.name || ''} w ${q.width} layer ${q.layer} bridge ${!!q.bridge} tunnel ${!!q.tunnel} elev ${!!q.elev} di ${q.di} ${p[0].toFixed(1)},${p[1].toFixed(1)} … ${p[p.length - 2].toFixed(1)},${p[p.length - 1].toFixed(1)} (${p.length / 2})`); } }
}
process.exit(0);
