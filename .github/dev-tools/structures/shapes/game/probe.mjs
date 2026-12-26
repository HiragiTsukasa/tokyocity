// node probe.mjs <x> <z> [r]  : what the shipped structure files hold around a place (world metres)
import fs from 'fs';
const ROOT = process.env.ROOT || '/tmp/claude-0/s/543019230490/scratchpad/wt/struct-shapes/';
for (const f of ['structdata', 'structlevels', 'structshapes', 'walldata', 'stationdata']) await import(ROOT + 'js/' + f + '.js');
const S = globalThis.TWStruct, SH = globalThis.TWShapes;
const disk = p => Promise.resolve(fs.existsSync(p) ? new Uint8Array(fs.readFileSync(p)) : null);
const store = new S.Store({ base: ROOT + 'data/struct/', fetch: disk, keep: 30 });
const [X, Z, R = 120] = process.argv.slice(2).map(Number);
const a = S.tileAt(X - R, Z - R), b = S.tileAt(X + R, Z + R);
const F = SH.FLAG, fl = v => Object.keys(F).filter(k => v & F[k]).join('+');
for (let ty = Math.floor(a[1]); ty <= Math.floor(b[1]); ty++) for (let tx = Math.floor(a[0]); tx <= Math.floor(b[0]); tx++) {
  const t = await store.load(tx, ty); console.log('tile', tx, ty, t ? Object.keys(t).filter(k => t[k] && typeof t[k] === 'object').join(',') : t);
  if (!t || !t.shapes) continue; const T = t.shapes, it = T.inBox(X - R, Z - R, X + R, Z + R);
  console.log(' bents', it.bents.length, 'stairs', it.stairs.length, 'lifts', it.lifts.length, 'names', it.names.length, 'meshes', it.meshes.length, 'count', JSON.stringify(T.count));
  const byDeck = new Map(); for (const i of it.bents) { const bt = T.bent(i); let d = -1; for (let k = 0; k < T.count.decks; k++) { const D = T.deck(k); if (i >= D.first && i < D.first + D.count) { d = k; break; } } if (!byDeck.has(d)) byDeck.set(d, []); byDeck.get(d).push([i, bt]); }
  for (const [d, list] of byDeck) { const D = T.deck(d); console.log('  deck', d, D.cls, D.name || '-', 'slab', D.slab, 'steel', D.steel, 'rail', D.rail, 'roof', D.roof, D.color, 'bents', D.count, 'here', list.length);
    for (const [i, bt] of list.slice(0, +process.env.N || 4)) console.log('    ', i, bt.kind, bt.material, bt.src, 'xz', bt.x.toFixed(1), bt.z.toFixed(1), 'y', bt.y.toFixed(2), 'w', bt.width.toFixed(1), 'depth', bt.depth, 'cap', bt.capLeft, bt.capRight, bt.capRoot, bt.capTip, 'par', bt.parLeft, bt.parRight, 'up', bt.upLeft, bt.upRight, 'open', bt.openLeft, bt.openRight, 'sag', bt.sag, 'tilt', bt.tilt, fl(bt.flags), 'cols', bt.cols.map(c => `${c.o.toFixed(1)}:${c.a}x${c.b}${c.shape.slice(0,2)}@${c.foot.toFixed(1)}${c.flags ? '/' + fl(c.flags) : ''}`).join(' '), 'next', T.next(i)); }
  for (const i of it.names) { const n = T.name(i); console.log('  name', n.kind, n.text, n.ref || '', n.x.toFixed(0), n.z.toFixed(0), n.y); }
  for (const i of it.meshes) { const M = T.meshes[i]; console.log('  mesh', i, M.id || M.key || '', M.name || '', M.x.toFixed(0), M.z.toFixed(0), 'r', M.r, 'parts', M.parts.map(p => p.role + ':' + p.index.length / 3).join(' ')); }
  if (t.stations) { t.stations.each(X - R, Z - R, X + R, Z + R, p => console.log('  platform', p.name, p.ref, p.kind, 'closed', p.closed, 'tracks', p.tracks.length, 'rings', p.rings.length, 'roofs', p.roofs && p.roofs.length, 'y', p.rings[0] && p.rings[0].y && p.rings[0].y[0])); }
}
