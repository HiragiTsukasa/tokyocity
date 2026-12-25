// Level of the water drawn at places named in the README.  usage: node levels.mjs name=lat,lon …
import { rig, tileOf } from './nodeworld.mjs';
const R = await rig();
for (const a of process.argv.slice(2)) {
  const [name, ll] = a.split('='), [lat, lon] = ll.split(',').map(Number), { tx, ty, cx, cy } = tileOf(lat, lon);
  try {
    const { W } = await R.build(tx, ty, { cells: (a, b) => Math.abs(a - cx) <= 1 && Math.abs(b - cy) <= 1 }), p = R.geo.lonLatToWorld(lon, lat), c = W._cellAt(p.x, p.z), t = W._tiles.get(c.tx * R.KEYM + c.ty), tw = W.hydro.of(t);
    // nearest open water to the point
    let best = null; for (let r = 0; r <= 120 && !best; r += 4) for (let k = 0; k < 16 && !best; k++) { const x = p.x + Math.cos(k * Math.PI / 8) * r, z = p.z + Math.sin(k * Math.PI / 8) * r, d = W._cellAt(x, z); if (!d) continue; for (let b = 0; b < d.water.length; b++) { const q = d.water[b]; let h = false; for (let i = 0, n = q.length >> 1, j = n - 1; i < n; j = i++) if ((q[i * 2 + 1] > z) !== (q[j * 2 + 1] > z) && x < (q[j * 2] - q[i * 2]) * (z - q[i * 2 + 1]) / (q[j * 2 + 1] - q[i * 2 + 1]) + q[i * 2]) h = !h; if (h) { best = { r, y: tw.level(d.waterBody[b], x, z) }; break; } } }
    console.log(name, ll, best ? 'water level ' + best.y.toFixed(2) + ' (' + best.r + ' m from the point)' : 'no water within 120 m', 'terrain', W.terrainY(p.x, p.z).toFixed(2));
  } catch (e) { console.log(name, ll, 'EXC', e.message.slice(0, 160)); }
}
