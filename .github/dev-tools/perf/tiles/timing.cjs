// The tile worker (js/tileworker.js) when requests cross each other or fail, in Node: node timing.cjs <checkout> [case]      TILES=directory of cached map tiles
//   ghost-file, ghost-once, ghost-busy   a tile is cancelled while only its structure data is missing, and wanted again: the second answer must have that data
//   down-early, down-late                the map host fails for the first 3 s (2.8 s), while the page's own early request is made; the cell worker asks after 4 s (1.2 s): it must get the tile
//   down                                 the map host never answers: the failure must be told
//   spare                                a second worker that lacks a script: it must fail, and answer nothing
//   lame                                 the first worker lacks a script: it goes on, and says so
const fs = require('fs'), vm = require('vm'), { spawnSync } = require('child_process'), [root, V] = process.argv.slice(2), js = root + '/js/', TD = (process.env.TILES || 'tiles').replace(/\/?$/, '/');
if (!fs.existsSync(TD) || !fs.readdirSync(TD).some((f) => /^14_.*\.pbf$/.test(f))) { console.error('no map tiles in ' + TD + ': set TILES'); process.exit(2); }
const CASES = ['ghost-file', 'ghost-once', 'ghost-busy', 'down-early', 'down-late', 'down', 'spare', 'lame'];
if (!V) { let bad = 0; for (const v of CASES) { const r = spawnSync(process.execPath, [__filename, root, v], { encoding: 'utf8' }); process.stdout.write(r.stdout + r.stderr.slice(0, 500)); if (r.status) bad++; } console.log(bad ? bad + ' of ' + CASES.length + ' WRONG' : 'all ' + CASES.length + ' right'); process.exit(bad ? 1 : 0); }
const X = [14552, 6451], Y = [14549, 6452], T0 = Date.now(), wait = (ms) => new Promise((r) => setTimeout(r, ms)), said = [];
globalThis.self = globalThis;
globalThis.importScripts = (...a) => { for (const u of a) { const f = u.replace(/\?.*/, ''); if ((V === 'spare' || V === 'lame') && f === 'waysplit.js') throw new Error('503'); vm.runInThisContext(fs.readFileSync(js + f, 'utf8'), { filename: js + f }); } };
const mk = (b) => (b ? new Response(b, { status: 200 }) : new Response(null, { status: 204 })), down = { 'down-early': 3000, 'down-late': 2800, down: 1e9 }[V] || 0;
let nf = 0;
globalThis.fetch = async (u) => {
  if (/tilejson/.test(u)) return Date.now() - T0 < down ? new Response(null, { status: 503 }) : mk(JSON.stringify({ tiles: ['T/{z}/{x}/{y}'] }));
  if (u.startsWith('T/')) { const [, , x, y] = u.split('/'); return mk(fs.readFileSync(TD + `14_${x}_${y}.pbf`)); }
  const f = u.replace(/\?.*/, ''); if (f.includes(FX + '.bin') && (V === 'ghost-file' || (V.startsWith('ghost') && !nf++))) await wait(1000);
  return fs.existsSync(f) ? mk(fs.readFileSync(f)) : new Response(null, { status: 404 });
};
globalThis.postMessage = (m) => { if (m.type === 'tile' || m.type === 'lame') said.push({ type: m.type, id: m.id, ok: m.ok, late: !!m.late, owed: m.owed, struct: !!m.struct, t: Date.now() - T0 }); };
vm.runInThisContext(fs.readFileSync(js + 'tileworker.js', 'utf8'), { filename: 'tileworker.js' });
globalThis.FX = globalThis.TWStruct ? TWStruct.fileOf(...X) : '-';
const S = (d) => onmessage({ data: d }), load = (id, [tx, ty]) => S({ type: 'load', id, tx, ty });
(async () => {
  let threw = false, right;
  if (V === 'spare') try { S({ type: 'spare' }); } catch (e) { threw = true; }
  S({ type: 'init', tilejson: 'tilejson', CELLS: 8, LON0: 139.7671, LAT0: 35.6812, WORLD_SCALE: 1, structBase: root + '/data/struct/' });
  if (V.startsWith('ghost')) {
    load(1, X); await wait(200);
    if (V === 'ghost-busy') { load(2, Y); await wait(30); }
    S({ type: 'cancel', id: 1, tx: X[0], ty: X[1] }); await wait(V === 'ghost-busy' ? 0 : 20);
    load(3, X); await wait(8000);
    right = said.some((m) => m.id === 3 && m.struct) && !said.some((m) => m.id === 1 && m.ok);
  } else if (V.startsWith('down')) {
    S({ type: 'ahead', tx: X[0], ty: X[1] }); await wait(V === 'down-late' ? 1200 : 4000); load(1, X); await wait(V === 'down' ? 5000 : 7000);
    right = said.length === 1 && said[0].id === 1 && said[0].ok === (V !== 'down');
  } else { load(1, X); await wait(5000); right = V === 'spare' ? threw && !said.length : said.some((m) => m.type === 'lame') && said.some((m) => m.ok && !m.struct); }
  console.log((right ? 'right ' : 'WRONG ') + V + ' ' + JSON.stringify(said)); process.exit(right ? 0 : 1);
})();
