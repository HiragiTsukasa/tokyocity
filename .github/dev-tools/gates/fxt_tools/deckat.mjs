// deckat.mjs x,z,r: bridge records near a place with the heights of their parts along the line
import { rig, tileOf } from './rig.mjs';
const [x, z, r] = process.argv[2].split(',').map(Number), R = await rig(), lat = 35.6812 - z / 110953.1, lon = 139.7671 + x / 90525.2, t = tileOf(lat, lon), { W } = await R.build(t.tx, t.ty, {});
for (const c of W.cells.values()) for (const rd of c.roads) for (const p of rd.parts || [rd]) { if (!p.ey && !rd.bridge) continue; let near = false; for (let i = 0; i < p.pts.length; i += 2) if (Math.hypot(p.pts[i] - x, p.pts[i + 1] - z) < r) near = true; if (!near) continue;
  console.log('cell', c.gx % 8, c.gy % 8, rd.cls, rd.name || '', 'layer', rd.layer, 'di', p.di, 'touch', p.touch, 'cap', rd.cap, 'th', p.th); for (let i = 0; i < p.pts.length; i += 2) console.log('   ', p.pts[i].toFixed(1), p.pts[i + 1].toFixed(1), 'deck', p.ey ? p.ey[i / 2].toFixed(2) : "none", 'raw', W.hydro.groundAt(p.pts[i], p.pts[i + 1]).toFixed(2), 'drawn', W.terrainY(p.pts[i], p.pts[i + 1]).toFixed(2)); }
process.exit(0);
