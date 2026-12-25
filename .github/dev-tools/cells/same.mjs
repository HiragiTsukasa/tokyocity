// Same results? Builds the cells around places with the published code (OLD, texture averages as in a browser: cw/basec) and with the
// checkout under test (NEW: js/cellbuilder.js, through js/cellpack.js and a structured clone, mounted by js/meshers.js) and compares
// everything that the main thread gets. usage: OLD=… NEW=… R=300 node same.mjs name|lat,lon …
import { createRequire } from 'module';
import { createHash } from 'crypto';
const require = createRequire(import.meta.url), S = '/tmp/claude-0/s/543019230490/scratchpad/';
const OLD = process.env.OLD || S + 'cw/basec', NEW = process.env.NEW || S + 'wt/cell-worker', VO = process.env.VO || '?v=5', VN = process.env.VN || '?v=5';
process.env.ROOT = NEW;
export const PL = { tokyo: [35.681236, 139.767125], shibuya: [35.6580, 139.7016], nishishinjuku: [35.6896, 139.6917], kabukicho: [35.6950, 139.7030], ueno: [35.7138, 139.7773], ochanomizu: [35.6995, 139.7650], ichigaya: [35.6920, 139.7365],
  nakameguro: [35.6443, 139.6990], asakusa: [35.7106, 139.7975], odaiba: [35.6290, 139.7750], shinagawa: [35.6285, 139.7388], setagaya: [35.6464, 139.6533], hachioji: [35.6560, 139.3390], okutama: [35.8092, 139.0962], ginza: [35.6717, 139.7650], takao: [35.6320, 139.2700] };
// a canvas that writes down what is painted on it (rectangles and text with everything that decides how they look)
const ctx2d = (cv) => {
  const st = { fillStyle: '#000', strokeStyle: '#000', lineWidth: 1, font: '10px x', globalAlpha: 1, textAlign: 'start', textBaseline: 'alphabetic', m: [1, 0, 0, 1, 0, 0] }, stack = [], ops = cv.ops = [];
  const mul = (a, b) => [a[0] * b[0] + a[2] * b[1], a[1] * b[0] + a[3] * b[1], a[0] * b[2] + a[2] * b[3], a[1] * b[2] + a[3] * b[3], a[0] * b[4] + a[2] * b[5] + a[4], a[1] * b[4] + a[3] * b[5] + a[5]], R = (v) => Math.round(v * 1e4) / 1e4;
  const F = { save: () => { stack.push({ ...st, m: st.m.slice() }); }, restore: () => { Object.assign(st, stack.pop()); }, translate: (x, y) => { st.m = mul(st.m, [1, 0, 0, 1, x, y]); }, scale: (x, y) => { st.m = mul(st.m, [x, 0, 0, y, 0, 0]); },
    rotate: (t) => { const c = Math.cos(t), q = Math.sin(t); st.m = mul(st.m, [c, q, -q, c, 0, 0]); },
    fillRect: (...a) => { ops.push(['rect', ...a.map(R), st.fillStyle, st.globalAlpha, ...st.m.map(R)].join(' ')); }, strokeRect: (...a) => { ops.push(['frame', ...a.map(R), st.strokeStyle, st.lineWidth, ...st.m.map(R)].join(' ')); },
    fillText: (t, ...a) => { ops.push(['text', t, ...a.map(R), st.fillStyle, st.font, st.textAlign, st.textBaseline, ...st.m.map(R)].join(' ')); },
    measureText: (t) => { const px = +(/(\d+)px/.exec(st.font) || [0, 10])[1]; let w = 0; for (const c of t) { const k = c.codePointAt(0); w += px * ((k < 0x2000 ? 0.55 : 1) + (k % 7) * 0.013); } return { width: w }; } };
  return new Proxy({}, { get(t, k) {
    if (k in F) return F[k]; if (k in st) return st[k];
    if (k === 'getImageData' || k === 'createImageData') return (a, b, c, d) => { const w = k === 'getImageData' ? c : (a.width || a), h = k === 'getImageData' ? d : (a.height || b); return { width: w, height: h, data: new Uint8ClampedArray(w * h * 4).fill(128) }; };
    if (/Gradient$|createPattern/.test(String(k))) return () => ({ addColorStop() {} });
    if (k in t) return t[k]; return () => undefined; }, set(t, k, v) { if (k in st) st[k] = v; else t[k] = v; return true; } });
};
globalThis.document = { createElement: () => { const c = { width: 1, height: 1, getContext: () => (c._c || (c._c = ctx2d(c))), style: {} }; return c; }, createElementNS: () => ({ style: {} }) };
if (!globalThis.navigator) globalThis.navigator = { userAgent: 'node', maxTouchPoints: 0 };
console.warn = () => {};
const M0 = require(S + 'fl/tools/rig/mosaic.cjs');
const renderer = { capabilities: { isWebGL2: true, getMaxAnisotropy: () => 4, maxTextureSize: 4096 }, getContext: () => ({ getContextAttributes: () => ({ antialias: true }) }), initTexture() {}, extensions: { has: () => true, get: () => null } };
const imp = (root, f, v) => import(root + '/js/' + f + '.js' + v);
const o = { W: (await imp(OLD, 'world', VO)).World, M: await imp(OLD, 'meshers', VO), T: (await imp(OLD, 'terrain', VO)).Terrain, geo: await imp(OLD, 'geo', VO) };
const n = { W: (await imp(NEW, 'world', VN)).World, B: (await imp(NEW, 'cellbuilder', VN)).CellBuilder, P: await imp(NEW, 'cellpack', VN), M: await imp(NEW, 'meshers', VN), T: (await imp(NEW, 'terrain', VN)).Terrain, E: (await imp(NEW, 'elevation', VN)).Elevation };
o.P = (await imp(OLD, 'props', VO)).Props; n.Pr = (await imp(NEW, 'props', VN)).Props;
o.M.initMeshers(renderer); n.M.initMeshers(renderer);
const rig = S + 'fl/tools/rig/tw.js', two = require(rig).load({ root: OLD }), twn = require(rig).load({ root: NEW });
const KEYM = 1048576, K = 8;
const mk = async (T) => { const t = new T({ memoryMB: 4096 }); await t.init({ index: M0.D, worker: false }); return t; };
const load = async (t, x0, z0, x1, z1) => { const r = t._tileRange(x0, z0, x1, z1); for (let ty = r.ty0; ty <= r.ty1; ty++) for (let tx = r.tx0; tx <= r.tx1; tx++) { if (t.tiles.has(t._key(tx, ty))) continue; const d = await M0.tile(tx, ty); t._setTile(tx, ty, d.h, d.flags); } };
export const tileOf = (lat, lon) => { const n = 16384, r = lat * Math.PI / 180, fx = (lon + 180) / 360 * n, fy = (1 - Math.log(Math.tan(r) + 1 / Math.cos(r)) / Math.PI) / 2 * n; return { tx: Math.floor(fx), ty: Math.floor(fy) }; };
// ---- comparison
const stat = {}, miss = new Map(), bad = [];
const note = (cat, num, same, d, where) => { const s = stat[cat] || (stat[cat] = { n: 0, diff: 0, max: 0, at: '' }); s.n += num; if (!same) { s.diff += same === false ? 1 : 0; if (d > s.max) { s.max = d; s.at = where; } } };
const arr = (cat, a, b, where) => {
  if (!a || !b || a.length !== b.length) { if (!a && !b) return; note(cat, 1, false, Infinity, where + ' length ' + (a && a.length) + ' / ' + (b && b.length)); return; }
  let c = 0, m = 0;
  for (let i = 0; i < a.length; i++) { if (a[i] === b[i] || (a[i] !== a[i] && b[i] !== b[i])) continue; c++; const d = Math.abs(a[i] - b[i]); m = Math.max(m, d === d ? d : Infinity); }
  note(cat, a.length, true, 0, where);
  if (c) { stat[cat].diff += c; if (m > stat[cat].max) { stat[cat].max = m; stat[cat].at = where; } }
};
// everything a record holds, field by field (a: old, b: new)
const deep = (cat, a, b, where, seen) => {
  if (a === b || (a !== a && b !== b)) { note(cat, 1, true, 0, where); return; }
  if (typeof a === 'number' && typeof b === 'number') { note(cat, 1, false, Math.abs(a - b), where); return; }
  if (a === null || b === null || typeof a !== 'object' || typeof b !== 'object') { note(cat, 1, false, Infinity, where + ' ' + String(a).slice(0, 40) + ' / ' + String(b).slice(0, 40)); return; }
  if (seen.has(b)) return; seen.add(b);
  if (Array.isArray(a) || ArrayBuffer.isView(a)) {
    if (!b || a.length !== b.length) { note(cat, 1, false, Infinity, where + ' length ' + a.length + ' / ' + (b && b.length)); return; }
    if (ArrayBuffer.isView(a)) { if (a.constructor.name !== b.constructor.name) note(cat, 1, false, Infinity, where + ' ' + a.constructor.name + ' / ' + b.constructor.name); arr(cat, a, b, where); return; }
    for (let i = 0; i < a.length; i++) deep(cat, a[i], b[i], where + '[' + i + ']', seen);
    return;
  }
  for (const k in b) if (k !== 'rd' || !where.includes('decks')) { if (k in a) deep(cat, a[k], b[k], where + '.' + k, seen); else if (b[k] !== null && b[k] !== undefined) miss.set(cat + '.' + k + ' (new only)', (miss.get(cat + '.' + k + ' (new only)') || 0) + 1); }
  for (const k in a) if (!(k in b) && a[k] !== null && a[k] !== undefined) miss.set(cat + '.' + k, (miss.get(cat + '.' + k) || 0) + 1);
};
const REC = ['buildings', 'roads', 'nodes', 'pois', 'places', 'green', 'landuse', 'areas', 'walks', 'junctionBoxes', 'patches', 'patchesUp', 'stopLines', 'stopLinesUp', 'railCrossings', 'railCrossingsUp', 'fences', 'barriers', 'columns', 'water', 'waterBody', 'covered', 'shores', 'decks', 'tracks', 'tileRect', '_col', '_fbb', '_cbb', 'overMissing', 'settled', 'terrainQuality', 'demScore', 'key', 'tx', 'ty', 'cx', 'cy', 'gx', 'gy', 'x0', 'z0', 'x1', 'z1', 'ox', 'oz'];
let roundMax = 0; let seed = 1; const rnd = () => { seed = (Math.imul(seed, 1103515245) + 12345) & 0x7fffffff; return seed / 0x7fffffff; };
const rad = +(process.env.R || 300);
let time = [0, 0], timeP = [0, 0], cellsN = 0; const md = createHash('md5');
for (const nm of process.argv.slice(2)) {
  const p = PL[nm] || nm.split(',').map(Number), w = o.geo.lonLatToWorld(p[1], p[0]), t0 = tileOf(p[0], p[1]);
  const To = await mk(o.T), Tn = await mk(n.T), cfg = { q: { viewRadius: 380 }, quality: 'mid', WALK: 1.4, RUN: 4.2 };
  const Go = { terrain: To, config: cfg, renderer, scene: { add() {} } }, Wo = new o.W(Go); Go.world = Wo;
  const Gn = { config: cfg, renderer, scene: { add() {} } }, Wn = new n.W(Gn); Gn.world = Wn; Gn.terrain = new n.E(Gn);
  let sent = null; const B = new n.B({ send: (m) => { if (m.type === 'cell') sent = m; }, wake: null, terrain: Tn, tiles: null });
  for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const x = t0.tx + dx, y = t0.ty + dy, k = x * KEYM + y;
    for (const [T, t] of [[Wo._tiles, two], [B._tiles, twn]]) { let d = null; try { d = t.tile(x, y); } catch (e) { /* not cached */ } T.set(k, { key: k, tx: x, ty: y, state: d ? 'ready' : 'failed', data: d, used: 0 }); } }
  for (const T of [To, Tn]) await load(T, w.x - rad - 900, w.z - rad - 900, w.x + rad + 900, w.z + rad + 900);
  const list = [], g0 = { ...Wo._cellCoord(w.x - rad, w.z - rad) }, g1 = { ...Wo._cellCoord(w.x + rad, w.z + rad) };
  for (let gy = g0.gy; gy <= g1.gy; gy++) for (let gx = g0.gx; gx <= g1.gx; gx++) { const r = Wo._cellRect(gx, gy), dx = Math.max(r.x0 - w.x, 0, w.x - r.x1), dz = Math.max(r.z0 - w.z, 0, w.z - r.z1), d = Math.hypot(dx, dz); if (d <= rad) list.push([d, gx, gy]); }
  list.sort((a, b) => a[0] - b[0]);
  for (const [d, gx, gy] of list) {
    const tk = Math.floor(gx / K) * KEYM + Math.floor(gy / K), ta = Wo._tiles.get(tk), tb = B._tiles.get(tk);
    if (!ta || ta.state !== 'ready') continue;
    let r, q0 = performance.now();
    const ca = Wo._makeCell(ta, gx, gy), ga = Wo._buildGen(ca, ta); do r = ga.next(); while (!r.done);
    Wo._buildCollision(ca); Wo.cells.set(ca.key, ca); Wo._nDecks += ca.decks.length;
    time[0] += performance.now() - q0; q0 = performance.now();
    const cb0 = B._makeCell(tb, gx, gy), gb = B._buildGen(cb0, tb); do r = gb.next(); while (!r.done);
    const N = cb0.lat.nrm; let dgap = null;                                                   // (the smooth normals stay with the builder)
    arr('lat.nrm', ca.lat.nrm, N, 'nrm');
    B._builder = { cell: cb0, gen: gb, ms: 1, failed: false }; B._finishBuild(B._builder);
    time[1] += performance.now() - q0;
    const pk = n.P.packCell(sent.cell), cl = structuredClone({ data: pk.data, lats: pk.lats }, { transfer: pk.transfer }), cb = n.P.unpack(cl);
    n.M.mountCell(cb, renderer); Wn.cells.set(cb.key, cb); Wn._nDecks += cb.decks.length; cellsN++;
    const at = nm + ' ' + gx + ',' + gy;
    for (const f of ['h', 'lv', 'dg']) arr('lat.' + f, ca.lat[f], cb.lat[f], at);
    for (const f of ['n', 'x0', 'z0', 'x1', 'z1', 'sx', 'sz', 'ix', 'iz', 'turned', 'ymin', 'ymax', 'quality', 'q', 'blocks']) deep('lat.rest', ca.lat[f], cb.lat[f], at + ' ' + f, new Set());
    md.update(Buffer.from(cb.lat.h.buffer, cb.lat.h.byteOffset, cb.lat.h.byteLength));
    // meshes
    const ma = ca.group.children, mb = cb.group.children;
    deep('mesh list', ma.map((m) => [m.name, m.renderOrder, m.castShadow, m.receiveShadow]), mb.map((m) => [m.name, m.renderOrder, m.castShadow, m.receiveShadow]), at, new Set());
    for (const x of ma) {
      const y = mb.find((m) => m.name === x.name); if (!y) continue;
      const A = x.geometry.attributes, C = y.geometry.attributes;
      deep('mesh attrs', Object.keys(A).sort(), Object.keys(C).sort(), at + ' ' + x.name, new Set());
      for (const k in A) if (C[k]) { arr('mesh.' + k, A[k].array, C[k].array, at + ' ' + x.name); md.update(Buffer.from(C[k].array.buffer, C[k].array.byteOffset, C[k].array.byteLength)); if (A[k].array.constructor.name !== C[k].array.constructor.name || A[k].normalized !== C[k].normalized || A[k].itemSize !== C[k].itemSize) note('mesh attrs', 1, false, Infinity, at + ' ' + x.name + '.' + k); }
      arr('mesh.index', x.geometry.index.array, y.geometry.index.array, at + ' ' + x.name);
      const s = x.geometry.boundingSphere, t = y.geometry.boundingSphere; if (s && t) arr('mesh.sphere', [s.center.x, s.center.y, s.center.z, s.radius], [t.center.x, t.center.y, t.center.z, t.radius], at + ' ' + x.name); else note('mesh.sphere', 1, !s === !t, Infinity, at);
      const mat = (M, i) => (i === M.ground ? 'ground' : i === M.flat ? 'flat' : i === M.elevated ? 'elevated' : i === M.water ? 'water' : i === M.building ? 'building' : 'cut');
      const Mo = o.M.initMeshers(renderer), Mn = n.M.initMeshers(renderer); deep('mesh material', mat(Mo, x.material), mat(Mn, y.material), at + ' ' + x.name, new Set());
    }
    const qa = ca.cutMat && ca.cutMat.cut, qb = cb.cutMat && cb.cutMat.cut;
    deep('mask', !!qa, !!qb, at, new Set());
    if (qa && qb) { arr('mask', qa.tex.value.image.data, qb.tex.value.image.data, at); arr('mask', qa.map.value.toArray(), qb.map.value.toArray(), at); }
    for (const f of REC) deep(f[0] === '_' || f.length > 3 ? f : 'rest', ca[f], cb[f], at + ' ' + f, new Set());
    deep('beds.cut', !!(ca.beds && ca.beds.cut), !!(cb.beds && cb.beds.cut), at, new Set());
    // what is asked of it
    for (let i = 0; i < 400; i++) { const x = ca.x0 + (ca.x1 - ca.x0) * rnd(), z = ca.z0 + (ca.z1 - ca.z0) * rnd(); deep('waterAt', Wo.waterAt(ca, x, z), Wn.waterAt(cb, x, z), at + ' ' + x + ',' + z, new Set()); if (cb.terrainQuality === 3) { const d = Math.abs(To.heightAt(x, z) - Gn.terrain.heightAt(x, z)); note('elevation', 1, d < 1e-6, d, at); roundMax = Math.max(roundMax, d); }; }
  }
  for (const c of Wo.cells.values()) {
    for (let i = 0; i < 300; i++) {
      const x = c.x0 + (c.x1 - c.x0) * rnd(), z = c.z0 + (c.z1 - c.z0) * rnd(), g = Wo.terrainY(x, z), y = i & 1 ? Wo.floorY(x, z) : g, at = nm + ' ' + x.toFixed(2) + ',' + z.toFixed(2), D = (cat, f) => deep('query ' + cat, f(Wo), f(Wn), at, new Set());
      D('terrainY', (W) => W.terrainY(x, z)); D('floorY', (W) => W.floorY(x, z, i & 1 ? undefined : y)); D('kerbAt', (W) => W.kerbAt(x, z, y)); D('roofY', (W) => W.roofY(x, z, y)); D('bridgeOver', (W) => W.bridgeOver(x, z, 1.5));
      D('isBlocked', (W) => W.isBlocked(x, z, 0.35, true, y)); D('collide', (W) => { const q = W.collide(x, z, 0.35, y); return [q.x, q.z, !!q.stop]; }); D('isWater', (W) => W.isWater(x, z)); D('shoreDist', (W) => W.shoreDist(x, z, 20)); D('isAstray', (W) => W.isAstray(x, z, y));
      D('inFootprint', (W) => W.inFootprint(x, z, 1)); D('normal', (W) => { const q = W.surfaceNormal(x, z, {}); return [q.x, q.y, q.z, q.slope]; });
      if (i < 40) { D('standing', (W) => { const s = W.standing(x, z, y); return [s.ground, s.above, W.floorOf(x, z, s)]; }); const r = [x, z, x + 9, z + 2, x + 7, z + 11, x - 3, z + 8]; D('range', (W) => { const q = W.surfaceRange(r, {}); return [Math.round(q.min * 1e5) || 0, Math.round(q.max * 1e5) || 0]; }); D('drape', (W) => W.drape(r, 0.05, [])); }
    }
  }
  // the props of all these cells, made in the same order
  const Po = new o.P(Go), Pn = new n.Pr(Gn), sorted = Array.from(Wo.cells.keys()).sort((x, y) => x - y);
  for (const [P, W, X] of [[Po, Wo, 0], [Pn, Wn, 1]]) {
    P._ensureMats(); const q0 = performance.now();
    for (const k of sorted) P._markSignals(W.cells.get(k));
    for (const k of sorted) { P._start(W.cells.get(k)); while (P._job) P._step(Infinity); }
    for (let q = 0; P.queue.length && q < 60; q++) { P._start(P.queue.pop()); while (P._job) P._step(Infinity); }
    timeP[X] += performance.now() - q0;
  }
  for (const k of sorted) {
    const ra = Po.recs.get(k), rb = Pn.recs.get(k), at = nm + ' ' + k; if (!ra || !rb) { deep('props', !!ra, !!rb, at, new Set()); continue; }
    const r5 = (a) => a && (a.length !== undefined ? Array.from(a, (v) => Number.isFinite(v) ? Math.round(v * 1e5) || 0 : v) : a);
    for (const f of ['items', 'wires', 'occ', 'signs', 'dens']) deep('props ' + f, r5(ra[f]), r5(rb[f]), at + ' ' + f, new Set());
    for (const f of ['solid', 'lamps', 'boards', 'wire']) { const a = ra[f], b = rb[f]; deep('props', !!a, !!b, at + ' ' + f, new Set()); if (a && b) for (const q in a.geometry.attributes) arr('props ' + f, a.geometry.attributes[q].array, b.geometry.attributes[q].array, at + ' ' + f + '.' + q); }
    const pa = ra.paint && ra.paint.mesh, pb = rb.paint && rb.paint.mesh; deep('props', !!pa, !!pb, at + ' paint', new Set()); if (pa && pb) arr('props paint', pa.geometry.attributes.position.array, pb.geometry.attributes.position.array, at);
    if (ra.boards && rb.boards) { const x = ra.boards.material.map.image, y = rb.boards.material.map.image; deep('props pictures', [x.width, x.height, x.ops], [y.width, y.height, y.ops], at, new Set()); }
  }
  console.log(nm, 'cells', Wo.cells.size, 'open', Array.from(Wn.cells.values()).filter((c) => c.cutMat).length, 'decks', Wn._nDecks, 'beds', Array.from(Wn.cells.values()).filter((c) => c.beds && c.beds.cut).length);
}
let ok = true;
for (const k in stat) { const s = stat[k]; if (s.diff) ok = false; if (s.diff || process.env.ALL) console.log((s.diff ? 'DIFFERENT ' : 'same      ') + k.padEnd(18), 'values', s.n, 'different', s.diff, 'max', s.max, s.at); }
console.log('elevation facade: rounding at most', roundMax);
console.log('fields only on one side:', JSON.stringify(Object.fromEntries(miss)));
console.log(ok ? 'SAME' : 'NOT THE SAME', cellsN, 'cells,', Object.values(stat).reduce((a, s) => a + s.n, 0), 'values; ms old', Math.round(time[0]), 'new', Math.round(time[1]), 'props old', Math.round(timeP[0]), 'new', Math.round(timeP[1]), 'hash', md.digest('hex').slice(0, 12));
process.exit(ok ? 0 : 1);
