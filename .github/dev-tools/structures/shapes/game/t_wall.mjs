// node t_wall.mjs : known answer for wall piers that reach into a street (js/spans.js offLine): the measured wall of 新宿大ガード
// (1.65 x 50.5 m), without a street, with a street through its last metres at one end, with a street through its middle
import fs from 'fs';
const ROOT = process.env.ROOT || '/tmp/claude-0/s/543019230490/scratchpad/wt/struct-shapes/';
for (const f of ['structdata', 'structlevels', 'structshapes', 'walldata', 'stationdata']) await import(ROOT + 'js/' + f + '.js');
const TW = globalThis.TWStruct;
const disk = p => Promise.resolve(fs.existsSync(p) ? new Uint8Array(fs.readFileSync(p)) : null);
const store = new TW.Store({ base: ROOT + 'data/struct/', fetch: disk, keep: 30 });
const X = -6084.8, Z = -1364.7, tt = TW.tileAt(X, Z), tx = Math.floor(tt[0]), ty = Math.floor(tt[1]);
const t = await store.load(tx, ty), T = t.shapes;
const { planSpans } = await import(ROOT + 'js/spans.js?v=7');
const { setupSurfaces } = await import(ROOT + 'js/surfaces.js?v=7'); setupSurfaces(true);
const run = (roads) => { const cell = { tx, ty, x0: X - 124, z0: Z - 124, x1: X + 124, z1: Z + 124, ox: X, oz: Z, roads, columns: [], water: [], lat: { heightAt: () => 31 } }; for (const _ of planSpans({ struct: { tile: () => ({ shapes: T }), deckAt: () => null } }, cell)); return cell.columns.filter((c) => c.w > 22 && c.a > 0.75 && Math.hypot(c.x - X, c.z - Z) < 12).map((c) => ({ x: +c.x.toFixed(1), z: +c.z.toFixed(1), halfAlong: +c.a.toFixed(2), halfAcross: +c.w.toFixed(2), ux: +c.ux.toFixed(2), uz: +c.uz.toFixed(2) })); };
const w0 = run([])[0]; console.log('no street     ', JSON.stringify(w0));
const ax = -w0.uz, az = w0.ux, at = (o, s) => [w0.x + ax * o + w0.ux * s, w0.z + az * o + w0.uz * s];      // across, along
for (const [name, o] of [['2 m inside the + end', w0.halfAcross - 2], ['2 m inside the - end', -(w0.halfAcross - 2)], ['through the middle', 0.5]]) { const p = at(o, -15), q = at(o, 15); console.log(name.padEnd(22), JSON.stringify(run([{ cls: 'primary', width: 8.5, oneway: true, pts: [p[0], p[1], q[0], q[1]] }]))); }
