// quads.mjs x,z …: the pieces of beds over a place, and the lines of the tracks around it (section by section)
import { rig, tileOf } from './rig.mjs';
const P = process.argv.slice(2).map((s) => s.split(',').map(Number)), R = await rig(), done = new Map();
for (const [x, z] of P) {
  const lat = 35.6812 - z / 110953.1, lon = 139.7671 + x / 90525.2, t = tileOf(lat, lon), key = t.tx + '/' + t.ty;
  if (!done.has(key)) { done.clear(); done.set(key, await R.build(t.tx, t.ty)); }
  const { W } = done.get(key), c = W._cellAt(x, z), B = c.beds;
  console.log('==', x, z, 'cell', c.gx % 8, c.gy % 8, 'rect', c.x0.toFixed(1), c.z0.toFixed(1), c.x1.toFixed(1), c.z1.toFixed(1));
  const inq = (p) => { for (let t = 0; t < 2; t++) { const b = t ? 4 : 2, d = t ? 6 : 4, ax = p[0], az = p[1], ux = p[b] - ax, uz = p[b + 1] - az, wx = p[d] - ax, wz = p[d + 1] - az, det = ux * wz - uz * wx; if (Math.abs(det) < 1e-9) continue; const qx = x - ax, qz = z - az, u = (qx * wz - qz * wx) / det, v = (ux * qz - uz * qx) / det; if (u >= 0 && v >= 0 && u + v <= 1) return true; } return false; };
  for (const q of B.quads) if (inq(q.p)) console.log('  quad', JSON.stringify({ ...q, p: Array.from(q.p).map((v) => +v.toFixed(1)), y: Array.from(q.y).map((v) => +v.toFixed(2)) }).slice(0, 300));
}
process.exit(0);
