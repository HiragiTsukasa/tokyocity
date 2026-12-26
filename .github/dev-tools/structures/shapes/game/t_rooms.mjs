// node t_rooms.mjs <x> <z> (POIS='[{"x":..,"z":..,"cls":"parking","sub":"parking","name":".."}]' puts points of interest into the cell) : plans and builds the spans of a fake cell of 248 m around a place from the shipped files, and lists the rooms below (roomsBelow)
import fs from 'fs';
const ROOT = process.env.ROOT || '/tmp/claude-0/s/543019230490/scratchpad/wt/struct-shapes/';
for (const f of ['structdata', 'structlevels', 'structshapes', 'walldata', 'stationdata']) await import(ROOT + 'js/' + f + '.js');
const TW = globalThis.TWStruct;
const disk = p => Promise.resolve(fs.existsSync(p) ? new Uint8Array(fs.readFileSync(p)) : null);
const store = new TW.Store({ base: ROOT + 'data/struct/', fetch: disk, keep: 30 });
const [X, Z] = process.argv.slice(2).map(Number), tt = TW.tileAt(X, Z), tx = Math.floor(tt[0]), ty = Math.floor(tt[1]);
const t = await store.load(tx, ty);
const { planSpans, buildSpans, roomsBelow } = await import(ROOT + 'js/spans.js?v=7');
const { GB } = await import(ROOT + 'js/meshwriter.js?v=7');
const { setupSurfaces } = await import(ROOT + 'js/surfaces.js?v=7'); setupSurfaces(true);
const roads = process.env.ROADS ? JSON.parse(process.env.ROADS) : process.env.WAY ? [{ cls: 'minor', width: 6, sidewalk: 0, pts: [X - 200, Z, X + 200, Z] }] : [];
const cell = { tx, ty, x0: X - 124, z0: Z - 124, x1: X + 124, z1: Z + 124, ox: X, oz: Z, roads, pois: process.env.POIS ? JSON.parse(process.env.POIS) : [], columns: [], barriers: [], buildings: [], water: [], lat: { heightAt: () => 3 } };
const P = { tile: () => ({ shapes: t.shapes, stations: t.stations }), deckAt: () => null };
for (const _ of planSpans({ struct: P }, cell));
const ge = new GB(false, 1024);
for (const _ of buildSpans(ge, cell));
const R = roomsBelow(cell), by = {};
for (const r of R) { const k = r.kind + ' ' + r.state + ' ' + r.cls; by[k] = (by[k] || 0) + 1; for (const f of ['x', 'z', 'dx', 'dz', 'clear', 'depth', 'y0', 'y1']) if (!(r[f] === r[f]) || typeof r[f] !== 'number') throw new Error('bad ' + f + ' ' + JSON.stringify(r)); if (Math.abs(Math.hypot(r.dx, r.dz) - 1) > 1e-6) throw new Error('dir'); if (r.y1 - r.y0 < 0.5 || r.clear < 0.5) throw new Error('size ' + JSON.stringify(r)); }
console.log('barriers', cell.barriers.length, 'carry', (cell.spans.carry || []).length, 'carry cols', (cell.spans.carry || []).reduce((n, c) => n + c.cols.length, 0)); console.log('columns', cell.columns.length, 'tris', ge.ni / 3, 'spans', JSON.stringify(cell.spans.n), 'rooms', R.length, JSON.stringify(by));
for (const r of R) if (r.state === 'parked') console.log('  parked', JSON.stringify(r, (key, v) => typeof v === 'number' ? +v.toFixed(2) : v));
for (const k of ['arch', 'frame', 'girder']) { const r = R.find((q) => q.kind === k); if (r) console.log(' ', JSON.stringify(r, (key, v) => typeof v === 'number' ? +v.toFixed(2) : v)); }
