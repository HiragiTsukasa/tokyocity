// node plat3.mjs x z [r] : the rings of the platforms around a place: the height of every corner against the height of the axis there
import fs from 'fs';
const ROOT = process.env.ROOT || '/tmp/claude-0/s/543019230490/scratchpad/wt/struct-shapes/';
for (const f of ['structdata', 'structlevels', 'structshapes', 'walldata', 'stationdata']) await import(ROOT + 'js/' + f + '.js');
const S = globalThis.TWStruct, disk = p => Promise.resolve(fs.existsSync(p) ? new Uint8Array(fs.readFileSync(p)) : null), store = new S.Store({ base: ROOT + 'data/struct/', fetch: disk, keep: 30 });
const [x, z, r = 150] = process.argv.slice(2).map(Number), a = S.tileAt(x, z), t = await store.load(Math.floor(a[0]), Math.floor(a[1]));
for (const p of t.stations.platforms) {
  if (Math.hypot(p.x - x, p.z - z) > r) continue;
  for (const g of p.rings) {
    if (g.hole) continue;
    const n = g.x.length; let worst = 0, wi = -1, steep = 0, si = -1;
    for (let i = 0; i < n; i++) {
      // nearest place of the axis
      let bd = 1e9, by = 0; for (let v = 0; v <= p.length; v += 1) { const q = p.at(v), d = Math.hypot(q.x - g.x[i], q.z - g.z[i]); if (d < bd) { bd = d; by = q.y; } }
      const e = Math.abs(g.y[i] - by); if (e > worst) { worst = e; wi = i; }
      const j = (i + 1) % n, l = Math.hypot(g.x[j] - g.x[i], g.z[j] - g.z[i]), s = l > 0.5 ? Math.abs(g.y[j] - g.y[i]) / l : 0; if (s > steep) { steep = s; si = i; }
    }
    console.log(p.name, p.ref, 'ring corners', n, 'y', Math.min(...g.y).toFixed(2), '…', Math.max(...g.y).toFixed(2), 'largest difference to the axis', worst.toFixed(2), 'at', wi >= 0 ? [g.x[wi].toFixed(1), g.z[wi].toFixed(1)] : '', 'steepest edge', (steep * 100).toFixed(1) + ' %', si >= 0 ? [g.x[si].toFixed(1), g.z[si].toFixed(1), g.y[si].toFixed(2), g.y[(si + 1) % n].toFixed(2)] : '');
  }
}
