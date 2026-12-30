// Are ALL cells of many map tiles the same in two checkouts? (no browser, nothing from outside: tiles and elevation data out of the local caches)
//   ROOT=<checkout> node sweep.mjs <tx/ty,…> <rows|back|nine>[+rest] > a.txt        one line per cell: tile, order, cell, sums of its record, height surface, houses, mask, meshes; compare the lines of two checkouts (DROP=faces: fields of the record left out, that only one of them has)
//   node sweep.mjs pick <file with [[tx, ty], …]> <seed>                                chooses the tiles: all of Tokyo in strips from west to east, and tiles at the edge of the elevation data
// Orders: rows (north to south), back (the other way round), nine (the nine cells round a middle one first, then outwards, as an arrival does); +rest: CellBuilder.rest() after each cell, where there is one.
// The triangles of the bodies of 'elevated' and 'roads' count without their order (js/cellmesh.js: byQuarters sorts them by quarters), all else exactly. A line ends with what is wrong
// in itself: pieces (m.split) that do not cover a body, triangles outside their sphere or box, roofs that do not lie one behind the other at the head (js/structures.js: reorder relies on it).
import fs from 'fs'; import crypto from 'crypto'; import { createRequire } from 'module';
const [what, how = 'rows', seed0] = process.argv.slice(2);
if (what === 'pick') {
  const D = JSON.parse(fs.readFileSync(new URL('../../../data/dem.json', import.meta.url))), L = JSON.parse(fs.readFileSync(how)); let s = +(seed0 || 1) * 7919 + 17; const rnd = () => (s = (s * 48271) % 2147483647) / 2147483647;
  const inside = ([x, y]) => { let n = 0; for (let k = 0; k < 4; k++) { const i = 2 * x + (k & 1) - D.x0, j = 2 * y + (k >> 1) - D.y0; if (i >= 0 && j >= 0 && i < D.w && j < D.h && D.tiles[j][i] !== '-') n++; } return n; }, out = [];
  const take = (n, f) => { const l = L.filter((t) => f(t) && !out.includes(t)); while (n-- > 0 && l.length) out.push(l.splice(Math.floor(rnd() * l.length), 1)[0]); };
  take(10, (t) => inside(t) < 4); for (const [a, b, n] of [[14515, 14524, 14], [14525, 14534, 14], [14535, 14544, 12], [14545, 14551, 16], [14552, 14559, 20]]) take(n, (t) => t[0] >= a && t[0] <= b);
  console.log(out.map((t) => t.join('/')).join('\n')); process.exit(0);
}
const require = createRequire(import.meta.url), S = '/tmp/claude-0/s/543019230490/scratchpad/', ROOT = process.env.ROOT; if (!ROOT) throw new Error('ROOT');
globalThis.fetch = () => Promise.reject(new Error('not in the local cache'));
const M0 = require(S + 'fl/tools/rig/mosaic.cjs'), T0 = require(S + 'sfl/tools/tw.cjs'), V = /\?v=(\d+)/.exec(fs.readFileSync(ROOT + '/js/cellbuilder.js', 'utf8'))[1], imp = (f) => import(ROOT + '/js/' + f + '.js?v=' + V);
const { CellBuilder } = await imp('cellbuilder'), { Terrain } = await imp('terrain'), { packCell } = await imp('cellpack'), step = await imp('step'); (await imp('surfaces')).setupSurfaces(true);
const KEYM = 1048576, K = 8, tw = T0.load(ROOT), st = (u) => { u = u.replace(/\?.*/, ''); return Promise.resolve(fs.existsSync(u) ? new Uint8Array(fs.readFileSync(u)) : null); };
const hash = (o) => { const h = crypto.createHash('sha1'), seen = new Map(); (function f(o, d) { if (o === null || o === undefined) return h.update('n'); if (typeof o !== 'object') { if (typeof o !== 'function') h.update(typeof o + String(Object.is(o, -0) ? '-0' : o) + ';'); return; } if (seen.has(o)) return h.update('@' + seen.get(o)); seen.set(o, seen.size); if (d > 14) throw new Error('deep'); if (ArrayBuffer.isView(o)) { h.update(o.constructor.name + o.length); return h.update(new Uint8Array(o.buffer, o.byteOffset, o.byteLength)); } if (Array.isArray(o)) { h.update('[' + o.length); return o.forEach((v) => f(v, d + 1)); } if (o instanceof Map || o instanceof Set) return f([...o], d + 1); for (const k of Object.keys(o).sort()) if (!/^(ms|buildMs|id)$/.test(k)) { h.update(k); f(o[k], d + 1); } })(o, 0); return h.digest('hex').slice(0, 12); };
const sorted = (I, from, to) => { let top = 0; for (let k = from; k < to; k++) if (I[k] > top) top = I[k]; const n = (to - from) / 3; if (top >= 131072) { const l = []; for (let k = from; k < to; k += 3) l.push(I[k] + ',' + I[k + 1] + ',' + I[k + 2]); return l.sort(); } const F = new Float64Array(n); for (let t = 0, k = from; t < n; t++, k += 3) F[t] = (I[k] * 131072 + I[k + 1]) * 131072 + I[k + 2]; return F.sort(); };
function meshes(c, wrong) {
  return c.meshes.map((m) => {
    const I = m.a.index, P = m.a.position, from = m.roofEnd || 0, to = m.near === undefined ? I.length : m.near, body = m.name === 'elevated' || m.name === 'roads', a = Object.assign({}, m.a); delete a.index;
    if (m.roofs) { let at = 0; for (let k = 0; k < m.roofs.length; k += 6) { wrong.roofs++; if (m.roofs[k + 2] !== at || m.roofs[k + 3] < at) wrong.gaps++; at = m.roofs[k + 3]; } if (at !== (m.roofEnd || 0)) wrong.gaps++; }
    if (m.split) { let at = from; for (let q = 0; q < m.split.length; q += 11) { const [f, n, x, y, z, r, x0, z0, x1, z1, top] = m.split.slice(q, q + 11); wrong.pieces++; if (f !== at) wrong.bad++; at += n; for (let k = f; k < f + n; k++) { const o = I[k] * 3; if (Math.hypot(P[o] - x, P[o + 1] - y, P[o + 2] - z) > r + 0.01 || P[o] < x0 || P[o] > x1 || P[o + 2] < z0 || P[o + 2] > z1 || P[o + 1] > top) wrong.bad++; } } if (at !== to) wrong.bad++; }
    if (m.quadB) { let k = m.near; for (let q = 0; q < m.quads.length; q++) for (let e = k + m.quads[q]; k < e; k++) { const o = I[k] * 3; if (Math.hypot(P[o] - m.quadB[q * 4], P[o + 1] - m.quadB[q * 4 + 1], P[o + 2] - m.quadB[q * 4 + 2]) > m.quadB[q * 4 + 3] + 0.01) wrong.bad++; } if (k !== I.length) wrong.bad++; }
    return [m.name, hash([m.name, m.mat, m.receive, m.cast, m.order, a, I.constructor.name, I.slice(0, from), body ? sorted(I, from, to) : I.slice(from, to), I.slice(to), m.near, m.quads, m.roofEnd, m.roofs])];
  });
}
const [order, rest] = how.split('+');
for (const name of what.split(',')) {
  const [tx, ty] = name.split('/').map(Number), terr = new Terrain({ memoryMB: 4096 }); await terr.init({ index: M0.D, worker: false });
  const page = globalThis.TWStruct ? globalThis.TWStruct.page({ base: ROOT + '/data/struct/', keep: 400, marks: 12, fetch: st }) : null, B = new CellBuilder({ send: (m) => { if (m.type === 'cell') B.got = m.cell; }, wake: null, terrain: terr, tiles: null }); if (page) B.struct = page;
  let me = null;
  for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) { const x = tx + a, y = ty + b, d = await tw.tile(x, y), t = tw.store ? await tw.store.load(x, y) : null; if (t && page) page.store.put(t); const o = { key: x * KEYM + y, tx: x, ty: y, state: 'ready', data: d, used: 0, walls: t ? t.walls : null }; B._tiles.set(o.key, o); if (!a && !b) me = o; }
  const d = me.data, r = terr._tileRange(d.xb[0] - 900, d.zb[0] - 900, d.xb[K] + 900, d.zb[K] + 900); let gone = 0;
  for (let y = r.ty0; y <= r.ty1; y++) for (let x = r.tx0; x <= r.tx1; x++) { try { const e = await M0.tile(x, y); terr._setTile(x, y, e.h ? e.h : e, e.q); } catch (e) { gone++; } }
  if (gone) console.error(name, 'elevation tiles not in the cache:', gone);
  const L = []; for (let j = 0; j < K; j++) for (let i = 0; i < K; i++) L.push([i, j]);
  if (order === 'back') L.reverse(); if (order === 'nine') L.sort((p, q) => Math.max(Math.abs(p[0] - 3), Math.abs(p[1] - 4)) - Math.max(Math.abs(q[0] - 3), Math.abs(q[1] - 4)) || Math.hypot(p[0] - 3, p[1] - 4) - Math.hypot(q[0] - 3, q[1] - 4));
  for (const [i, j] of L) {
    B._begin(me, tx * K + i, ty * K + j, false); const b = B._builder; let q, line; const wrong = { pieces: 0, bad: 0, roofs: 0, gaps: 0 };
    try { do { step.begin(); q = b.gen.next(); } while (!q.done); B._finishBuild(b); const c = B.got, p = packCell(c); p.data.meshes = null; for (const k of (process.env.DROP || '').split(',')) if (k) delete p.data[k]; line = [hash(p.data), hash(p.lats), hash(B.cells.get(c.key).buildings), hash(c.mask), ...meshes(c, wrong).map((m) => m.join(':'))].join(' '); }
    catch (e) { B._builder = null; line = 'ERROR ' + String(e.message).slice(0, 120); }
    B.got = null; if (rest && B.rest) B.rest(); console.log(name, how, i + ',' + j, line, '|', Object.values(wrong).join(' '));
  }
}
