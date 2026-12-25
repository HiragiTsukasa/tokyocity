// clear.mjs x,z …: street height and level of the track above it, free height below the 0.6 m slab
import { rig, tileOf } from './rig.mjs';
const R = await rig(), done = new Map();
for (const a of process.argv.slice(2)) { const [x, z] = a.split(',').map(Number), lat = 35.6812 - z / 110953.1, lon = 139.7671 + x / 90525.2, t = tileOf(lat, lon), key = t.tx + '/' + t.ty; let W = done.get(key); if (!W) { ({ W } = await R.build(t.tx, t.ty, {})); done.set(key, W); }
  let y = NaN, best = 9; for (let dx = -3; dx <= 3; dx++) for (let dz = -3; dz <= 3; dz++) { const v = W.tracks.at(x + dx, z + dz, 1.9), d = Math.hypot(dx, dz); if (v === v && d < best) { best = d; y = v; } }
  const g = W.terrainY(x, z); console.log(a, 'street', g.toFixed(2), 'track', y.toFixed(2), 'free', (y - 0.6 - g).toFixed(2)); }
process.exit(0);
