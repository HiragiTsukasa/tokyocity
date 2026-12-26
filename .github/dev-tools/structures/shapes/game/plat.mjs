// node plat.mjs x z [r] : the platforms of the shipped data around a place
import fs from 'fs';
const ROOT = process.env.ROOT || '/tmp/claude-0/s/543019230490/scratchpad/wt/struct-shapes/';
for (const f of ['structdata', 'structlevels', 'structshapes', 'walldata', 'stationdata']) await import(ROOT + 'js/' + f + '.js');
const S = globalThis.TWStruct, disk = p => Promise.resolve(fs.existsSync(p) ? new Uint8Array(fs.readFileSync(p)) : null), store = new S.Store({ base: ROOT + 'data/struct/', fetch: disk, keep: 30 });
const [x, z, r = 150] = process.argv.slice(2).map(Number), a = S.tileAt(x, z), t = await store.load(Math.floor(a[0]), Math.floor(a[1]));
if (!t || !t.stations) { console.log('no stations'); process.exit(0); }
const ST = globalThis.TWStations;
for (const p of t.stations.platforms) {
  if (Math.hypot(p.x - x, p.z - z) > r) continue;
  const q = p.at(p.length / 2), bed = q.y - ST.HEIGHT[p.kind], d = t.shapes ? t.shapes.deckAt ? 1 : 0 : 0;
  console.log(p.id, p.name, p.ref, ST.KIND[p.kind], 'len', p.length, 'y', q.y.toFixed(2), 'a', q.a.toFixed(1), 'b', q.b.toFixed(1), 'made', p.made, 'closed', p.closed, 'rings', p.rings.map(g => (g.hole ? 'h' : 'o') + g.x.length).join(','), 'tracks', p.tracks.map(k => k.ref + ':' + k.door + ':' + k.side).join(' '), 'roofs', p.roofs.map(k => `${k.v0}-${k.v1} w${k.w} n${k.u.length} [${Array.from(k.u).map(v => v.toFixed(1)).join(' ')}] [${Array.from(k.h).map(v => v.toFixed(1)).join(' ')}]`).join(' | '), 'back', p.back, 'states', Array.from(new Set(p.states)).join(''));
}
