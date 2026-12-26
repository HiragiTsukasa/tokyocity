// node t_abut.mjs <x> <z> : known answer for abutments across a street (js/spans.js offLine): the abutment nearest to the place, a street
// laid through it along the deck, on ground at the level of the deck (stays) and on ground 2.4 m lower (left out); a path (stays)
import fs from 'fs';
const ROOT = process.env.ROOT || '/tmp/claude-0/s/543019230490/scratchpad/wt/struct-shapes/';
for (const f of ['structdata', 'structlevels', 'structshapes', 'walldata', 'stationdata']) await import(ROOT + 'js/' + f + '.js');
const TW = globalThis.TWStruct;
const disk = p => Promise.resolve(fs.existsSync(p) ? new Uint8Array(fs.readFileSync(p)) : null);
const store = new TW.Store({ base: ROOT + 'data/struct/', fetch: disk, keep: 30 });
const [X, Z] = process.argv.slice(2).map(Number), tt = TW.tileAt(X, Z), tx = Math.floor(tt[0]), ty = Math.floor(tt[1]);
const t = await store.load(tx, ty), T = t.shapes;
const { planSpans } = await import(ROOT + 'js/spans.js?v=7');
const { setupSurfaces } = await import(ROOT + 'js/surfaces.js?v=7'); setupSurfaces(true);
let best = null; for (const i of T.inBox(X - 60, Z - 60, X + 60, Z + 60).bents) { const b = T.bent(i); if (b.kind !== 'abutment' || !b.cols.length) continue; const d = Math.hypot(b.x - X, b.z - Z); if (!best || d < best.d) best = { b, d }; }
if (!best) { console.log('no abutment here'); process.exit(0); }
const b = best.b, head = b.y - b.depth;
console.log('abutment at', b.x.toFixed(1), b.z.toFixed(1), 'deck', b.y.toFixed(2), 'head', head.toFixed(2), 'foot', b.cols[0].foot.toFixed(2), 'width', b.width.toFixed(1));
const run = (roads, ground) => { const cell = { tx, ty, x0: b.x - 124, z0: b.z - 124, x1: b.x + 124, z1: b.z + 124, ox: b.x, oz: b.z, roads, columns: [], barriers: [], buildings: [], water: [], lat: { heightAt: (x, z) => (Math.hypot(x - b.x, z - b.z) < 1 ? ground : (x - b.x) * b.dx + (z - b.z) * b.dz > 0 ? ground : b.cols[0].foot) } }; for (const _ of planSpans({ struct: { tile: () => ({ shapes: T }), deckAt: () => null } }, cell)); return cell.columns.some((c) => Math.hypot(c.x - b.x, c.z - b.z) < 0.05); };
const along = [b.x - b.dx * 30, b.z - b.dz * 30, b.x, b.z];
for (const [name, roads, ground] of [['no street, ground low', [], head - 2], ['street, ground at the deck', [{ cls: 'secondary', width: 6, oneway: false, pts: along }], b.y], ['street, ground 2.4 m below the deck', [{ cls: 'secondary', width: 6, oneway: false, pts: along }], b.y - 2.4], ['path, ground 2.4 m below', [{ cls: 'path', width: 2, pts: along }], b.y - 2.4]])
  console.log(' ', name, ': box', run(roads, ground) ? 'there' : 'none');
