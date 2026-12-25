// wallsat.mjs x,z,r: the wall faces of the beds near a place (js/beds.js: walls), and how the ends of neighbouring faces meet
import { rig, tileOf } from './rig.mjs';
const [x, z, r] = process.argv[2].split(',').map(Number), R = await rig(), lat = 35.6812 - z / 110953.1, lon = 139.7671 + x / 90525.2, t = tileOf(lat, lon), { W } = await R.build(t.tx, t.ty, {});
for (const c of W.cells.values()) { const B = c.beds; if (!B || !B.walls) continue; for (const w of B.walls) { const a = w.a, b = w.b; if (Math.min(Math.hypot(a[0] - x, a[1] - z), Math.hypot(b[0] - x, b[1] - z)) > r) continue;
  console.log('cell', c.gx % 8, c.gy % 8, 'k', w.k, 'a', a.map((v) => v.toFixed(2)).join(' '), '| b', b.map((v) => v.toFixed(2)).join(' '), Object.keys(w).filter((k) => !['a', 'b', 'k'].includes(k)).map((k) => k + '=' + w[k]).join(' ')); } }
process.exit(0);
