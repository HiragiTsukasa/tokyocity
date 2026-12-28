// Does what the map cells build stand on the ground? (no browser: tiles, structure and elevation data out of the local caches, as sweep.mjs)
//   ROOT=<checkout> node seat.mjs <tx/ty,...> [--list n] [--in x,z,r]          one line per kind of fault and tile, with the n largest of each; --in: only round a place
// open:     lower edges of upright faces that end in the air: length in m whose foot is more than 6 cm above whatever lies below it (ground, road, pavement, deck) and touches nothing
// adrift:   whole pieces (bodies of triangles joined at their corners, and all that touches them) which touch neither the ground nor anything that does
// Kinds: a building of the map, stairs, lifts, footbridge, viaduct (js/spans.js), other: by what the cell has at that place.
import fs from 'fs'; import { createRequire } from 'module';
const A = process.argv.slice(2), what = A[0], opt = (k, d) => { const i = A.indexOf('--' + k); return i >= 0 ? A[i + 1] : d; }, LIST = +opt('list', 3), IN = opt('in') ? opt('in').split(',').map(Number) : null;
const require = createRequire(import.meta.url), S = '/tmp/claude-0/s/543019230490/scratchpad/', ROOT = process.env.ROOT; if (!ROOT) throw new Error('ROOT');
globalThis.fetch = () => Promise.reject(new Error('not in the local cache'));
const M0 = require(S + 'fl/tools/rig/mosaic.cjs'), T0 = require(S + 'sfl/tools/tw.cjs'), V = /\?v=(\d+)/.exec(fs.readFileSync(ROOT + '/js/cellbuilder.js', 'utf8'))[1], imp = (f) => import(ROOT + '/js/' + f + '.js?v=' + V);
import { look, tell } from './seatcore.mjs';
const { CellBuilder } = await imp('cellbuilder'), { Terrain } = await imp('terrain'), step = await imp('step'); (await imp('surfaces')).setupSurfaces(true);
const KEYM = 1048576, K = 8, tw = T0.load(ROOT), st = (u) => { u = u.replace(/\?.*/, ''); return Promise.resolve(fs.existsSync(u) ? new Uint8Array(fs.readFileSync(u)) : null); };

for (const name of what.split(',')) {
  const [tx, ty] = name.split('/').map(Number), terr = new Terrain({ memoryMB: 4096 }); await terr.init({ index: M0.D, worker: false });
  const page = globalThis.TWStruct ? globalThis.TWStruct.page({ base: ROOT + '/data/struct/', keep: 400, marks: 12, fetch: st }) : null, B = new CellBuilder({ send: (m) => { if (m.type === 'cell') B.got = m.cell; }, wake: null, terrain: terr, tiles: null }); if (page) B.struct = page;
  let me = null;
  for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) { const x = tx + a, y = ty + b, d = await tw.tile(x, y), t = tw.store ? await tw.store.load(x, y) : null; if (t && page) page.store.put(t); const o = { key: x * KEYM + y, tx: x, ty: y, state: 'ready', data: d, used: 0, walls: t ? t.walls : null }; B._tiles.set(o.key, o); if (!a && !b) me = o; }
  const d = me.data, r = terr._tileRange(d.xb[0] - 900, d.zb[0] - 900, d.xb[K] + 900, d.zb[K] + 900); let gone = 0;
  for (let y = r.ty0; y <= r.ty1; y++) for (let x = r.tx0; x <= r.tx1; x++) { try { const e = await M0.tile(x, y); terr._setTile(x, y, e.h ? e.h : e, e.q); } catch (e) { gone++; } }
  if (gone) console.error(name, 'elevation tiles not in the cache:', gone);
  const L = []; for (let j = 0; j < K; j++) for (let i = 0; i < K; i++) L.push([i, j]);
  const cells = [];
  for (const [i, j] of L) { if (IN && (d.xb[i] > IN[0] + IN[2] || d.xb[i + 1] < IN[0] - IN[2] || d.zb[j] > IN[1] + IN[2] || d.zb[j + 1] < IN[1] - IN[2])) continue; B._begin(me, tx * K + i, ty * K + j, false); const b = B._builder; let q; try { do { step.begin(); q = b.gen.next(); } while (!q.done); B._finishBuild(b); cells.push(B.got); } catch (e) { B._builder = null; console.error(name, i, j, e.message); } B.got = null; }
  const M = []; cells.forEach((c, i) => { for (const m of c.meshes) if (m.name !== 'water') M.push({ k: m.name === 'elevated' ? 1 : m.name === 'buildings' ? 2 : 0, P: m.a.position, I: m.a.index, from: 0, to: m.a.index.length, near: m.near === undefined ? -1 : m.near, ox: c.ox, oy: 0, oz: c.oz, cell: i }); });
  const ok = (x, z) => x > d.xb[0] + 25 && x < d.xb[8] - 25 && z > d.zb[0] + 25 && z < d.zb[8] - 25 && (!IN || Math.hypot(x - IN[0], z - IN[1]) < IN[2]);
  if (A.includes('--boxes')) {      // the houses of the map under a deck: how far their roof lies below its underside (at the middle of the house)
    const G = 4, H = new Map(), add = (q, k, t) => { for (let i = Math.floor(Math.min(t[0], t[3], t[6]) / G); i <= Math.max(t[0], t[3], t[6]) / G; i++) for (let j = Math.floor(Math.min(t[2], t[5], t[8]) / G); j <= Math.max(t[2], t[5], t[8]) / G; j++) { const c = i * 65536 + j; let l = H.get(c); if (!l) H.set(c, l = []); l.push([k, t]); } };
    for (const m of M) if (m.k) for (let i = 0; i < m.I.length; i += 3) { const t = []; for (let v = 0; v < 3; v++) { const o = m.I[i + v] * 3; t.push(m.P[o] + m.ox, m.P[o + 1], m.P[o + 2] + m.oz); } if (Math.abs((t[3] - t[0]) * (t[8] - t[2]) - (t[6] - t[0]) * (t[5] - t[2])) > 0.02) add(0, m.k, t); }
    const D = {}, W = [];
    for (const c of cells) for (const b of c.buildings) {
      if (!ok(b.cx, b.cz)) continue;
      let roof = -1e9, under = 1e9; const Y = [];
      for (const [k, t] of H.get(Math.floor(b.cx / G) * 65536 + Math.floor(b.cz / G)) || []) { const x = b.cx - t[0], z = b.cz - t[2], ax = t[3] - t[0], az = t[5] - t[2], bx = t[6] - t[0], bz = t[8] - t[2], d = ax * bz - az * bx, u = (x * bz - z * bx) / d, v = (ax * z - az * x) / d; if (u >= 0 && v >= 0 && u + v <= 1) { const y = t[1] + u * (t[4] - t[1]) + v * (t[7] - t[1]); if (k === 2) roof = Math.max(roof, y); else Y.push(y); } }
      for (const y of Y) if (y > roof - 0.05) under = Math.min(under, y);
      const g = under - roof; if (!(roof > -1e8) || g > 9) { if (Y.length && roof > -1e8) D.inside = (D.inside || 0) + 1; continue; }
      const n = (b.at ? 'fitted' : b.estimated ? 'guess' : 'given') + (g < 0.1 ? ' 0' : g < 0.5 ? ' 0.1-0.5' : g < 1 ? ' 0.5-1' : g < 2 ? ' 1-2' : g < 3 ? ' 2-3' : ' 3-9'); D[n] = (D[n] || 0) + 1; if (g > 0.1 && g < 3) W.push(`${n} ${b.cx.toFixed(1)},${roof.toFixed(1)},${b.cz.toFixed(1)}`);
    }
    console.log(name, 'boxes', JSON.stringify(D), W.slice(0, LIST).join(' ; ')); continue;
  }
  const all = look({ M, R: [d.xb[0], d.zb[0], d.xb[8], d.zb[8]], ok, GAP: 0.06, G: 3, cells });
  tell(all, LIST).forEach((l) => console.log(name, l));
  console.log(name, 'done', cells.length);
}
