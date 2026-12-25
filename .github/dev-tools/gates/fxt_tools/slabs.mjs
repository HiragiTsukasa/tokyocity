// slabs.mjs x,z …: the railway decks over a place, their thickness and what limits it
import { rig, tileOf } from './rig.mjs';
const P = process.argv.slice(2).map((s) => s.split(',').map(Number)), R = await rig(), done = new Map();
for (const [x, z] of P) {
  const lat = 35.6812 - z / 110953.1, lon = 139.7671 + x / 90525.2, t = tileOf(lat, lon), key = t.tx + '/' + t.ty;
  if (!done.has(key)) { done.clear(); done.set(key, await R.build(t.tx, t.ty)); }
  const { W } = done.get(key), c = W._cellAt(x, z), T = W.tracks, S = T._samples(c.gx, c.gy);
  console.log('==', x, z, 'cell', c.gx % 8, c.gy % 8, 'open', T.open);
  for (const d of c.decks) if (d.rail && x > d.x0 && x < d.x1 && z > d.z0 && z < d.z1) console.log('  deck', d.rd.di, 'th', d.th.toFixed(2), 'slab()', c.tw.slab(d.rd.di).toFixed(2));
  for (const l of S.over.values()) for (const q of l) if (Math.hypot(q.x - x, q.z - z) < 14) console.log('  crossing', q.x.toFixed(1), q.z.toFixed(1), 'y', q.y.toFixed(2), 'room', q.room, 'br', q.br);
}
process.exit(0);
