// node t_line.mjs <x> <z> : known answer for the rule "no column on the line a street is walked along" (js/spans.js offLine):
// the columns of a fake cell without streets, then a street laid through one of them (one way; both ways and narrow; both ways and wide)
import fs from 'fs';
const ROOT = process.env.ROOT || '/tmp/claude-0/s/543019230490/scratchpad/wt/struct-shapes/';
for (const f of ['structdata', 'structlevels', 'structshapes', 'walldata', 'stationdata']) await import(ROOT + 'js/' + f + '.js');
const TW = globalThis.TWStruct;
const disk = p => Promise.resolve(fs.existsSync(p) ? new Uint8Array(fs.readFileSync(p)) : null);
const store = new TW.Store({ base: ROOT + 'data/struct/', fetch: disk, keep: 30 });
const [X, Z] = process.argv.slice(2).map(Number), tt = TW.tileAt(X, Z), tx = Math.floor(tt[0]), ty = Math.floor(tt[1]);
const t = await store.load(tx, ty);
const { planSpans } = await import(ROOT + 'js/spans.js?v=7');
const { setupSurfaces } = await import(ROOT + 'js/surfaces.js?v=7'); setupSurfaces(true);
const run = (roads) => { const cell = { tx, ty, x0: X - 124, z0: Z - 124, x1: X + 124, z1: Z + 124, ox: X, oz: Z, roads, columns: [], barriers: [], buildings: [], water: [], lat: { heightAt: () => 3 } }; for (const _ of planSpans({ struct: { tile: () => ({ shapes: t.shapes }), deckAt: () => null } }, cell)); return cell.columns; };
const base = run([]);
// a column that is not a wall (small box), nearest to the middle
const small = base.filter((c) => c.a < 1.6 && c.w < 1.6).sort((p, q) => Math.hypot(p.x - X, p.z - Z) - Math.hypot(q.x - X, q.z - Z))[0];
if (!small) { console.log('no small column here'); process.exit(0); }
console.log('columns', base.length, 'picked', small.x.toFixed(2), small.z.toFixed(2), 'half', small.a, small.w);
const dist = (C, x, z) => Math.min(...C.map((c) => Math.hypot(c.x - x, c.z - z)));
// the street runs along the deck axis through the column (so moving across the deck clears it)
const along = (len) => [small.x - small.ux * len, small.z - small.uz * len, small.x + small.ux * len, small.z + small.uz * len];
for (const [name, rd] of [['one way, 9 m', { cls: 'trunk', width: 9, oneway: true, pts: along(60) }], ['both ways, 5 m', { cls: 'minor', width: 5, oneway: false, pts: along(60) }], ['both ways, 20 m', { cls: 'trunk', width: 20, oneway: false, pts: along(60) }], ['one way, tunnel', { cls: 'trunk', width: 9, oneway: true, tunnel: true, pts: along(60) }]]) {
  const C = run([rd]);
  // every box against the line: how near is the nearest box edge to the line (negative = on it)
  let worst = 1e9, n = 0; for (const c of C) { const dx = c.x - small.x, dz = c.z - small.z, o = Math.abs(dz * small.ux - dx * small.uz), s = Math.abs(dx * small.ux + dz * small.uz); if (s > 60 || c.a > 1.6 || c.w > 1.6) continue; const e = o - Math.max(c.a, c.w); if (e < worst) worst = e; if (e < 0.35) n++; }
  console.log(' ', name, ': columns', C.length, 'nearest to the old place', dist(C, small.x, small.z).toFixed(2), 'm, small boxes within 0.35 m of the line', n, 'nearest edge', worst.toFixed(2));
}
