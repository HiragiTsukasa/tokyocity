// along.mjs x,z[,reach] …: drawn ground along the centre line of the street nearest to a place, with what lies above
import { rig, tileOf } from './rig.mjs';
const P = process.argv.slice(2).map((s) => s.split(',').map(Number)), R = await rig(), done = new Map();
for (const [x, z, reach = 40] of P) {
  const lat = 35.6812 - z / 110953.1, lon = 139.7671 + x / 90525.2, t = tileOf(lat, lon), key = t.tx + '/' + t.ty;
  if (!done.has(key)) { done.clear(); done.set(key, await R.build(t.tx, t.ty)); }
  const { W } = done.get(key), H = W.hydro, T = W.tracks;
  let b = null; const all = [];
  for (const c of W.cells.values()) for (const r of c.roads) { if (r.tunnel || r.elev || r.cls === 'rail' || r.cls === 'transit' || r.cls === 'path') continue; const p = r.pts; for (let i = 0; i + 3 < p.length; i += 2) { const ex = p[i + 2] - p[i], ez = p[i + 3] - p[i + 1], l = Math.hypot(ex, ez) || 1, u = Math.max(0, Math.min(1, ((x - p[i]) * ex + (z - p[i + 1]) * ez) / l / l)), d = Math.hypot(p[i] + ex * u - x, p[i + 1] + ez * u - z); all.push([p[i], p[i + 1], ex / l, ez / l, l, r]); if (!b || d < b.d) b = { d, x: p[i] + ex * u, z: p[i + 1] + ez * u, tx: ex / l, tz: ez / l, r }; } }
  console.log(`== ${x},${z} ${b.r.cls} ${b.r.name} w ${b.r.width} dir ${b.tx.toFixed(2)},${b.tz.toFixed(2)} bridge ${!!b.r.bridge}`);
  for (let s = -reach; s <= reach; s += 2) {
    // (follow the nearest street of that name)
    let px = b.x + b.tx * s, pz = b.z + b.tz * s, best = 6, q = null;
    for (const [ax, az, tx, tz, l, r] of all) { if (r.name !== b.r.name) continue; const u = Math.max(0, Math.min(l, (px - ax) * tx + (pz - az) * tz)), d = Math.hypot(ax + tx * u - px, az + tz * u - pz); if (d < best) { best = d; q = [ax + tx * u, az + tz * u]; } }
    if (q) [px, pz] = q;
    const y = W.terrainY(px, pz), D = W._nDecks ? W._decksAt(px, pz, undefined, 0) : null, k = W._keep(px, pz, y), tr = T.at(px, pz, 4);
    console.log(`  ${String(s).padStart(4)} ${px.toFixed(1)},${pz.toFixed(1)} drawn ${y.toFixed(2)} raw ${H.groundAt(px, pz).toFixed(2)} ${D && D.top > -Infinity ? 'deck ' + D.top.toFixed(2) : ''} ${D && D.roof < Infinity ? 'roof ' + D.roof.toFixed(2) : ''} ${tr === tr ? 'track ' + tr.toFixed(2) : ''} ${W._walled(px, pz) ? 'walled' : ''} ${k ? (k.stop ? 'STOP' : 'push') : ''}`);
  }
}
process.exit(0);
