// node plat2.mjs x z [r] : the heights along the platforms of the shipped data around a place (slope of the floor)
import fs from 'fs';
const ROOT = process.env.ROOT || '/tmp/claude-0/s/543019230490/scratchpad/wt/struct-shapes/';
for (const f of ['structdata', 'structlevels', 'structshapes', 'walldata', 'stationdata']) await import(ROOT + 'js/' + f + '.js');
const S = globalThis.TWStruct, disk = p => Promise.resolve(fs.existsSync(p) ? new Uint8Array(fs.readFileSync(p)) : null), store = new S.Store({ base: ROOT + 'data/struct/', fetch: disk, keep: 30 });
const [x, z, r = 150] = process.argv.slice(2).map(Number), a = S.tileAt(x, z), t = await store.load(Math.floor(a[0]), Math.floor(a[1]));
for (const p of t.stations.platforms) {
  if (Math.hypot(p.x - x, p.z - z) > r) continue;
  const row = []; let worst = 0, prev = null;
  for (let v = 0; v <= p.length + 1e-6; v += p.length / 10) { const q = p.at(Math.min(p.length, v)); row.push(q.y.toFixed(2)); if (prev) worst = Math.max(worst, Math.abs(q.y - prev.y) / (p.length / 10)); prev = q; }
  console.log(p.name, p.ref, 'len', p.length.toFixed(0), 'y along', row.join(' '), 'steepest', (worst * 100).toFixed(1) + ' %');
}
