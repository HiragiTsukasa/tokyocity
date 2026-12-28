// Do the look-ups of js/world.js that go through 8 m squares give the answers of the version without them, in made-up surroundings that are nastier than real ones?
//   BASE=<checkout without them> ROOT=<checkout> node lookups.mjs [layouts 200] [places 5000] [seed 1]
// Cells with two to all of their neighbours (now and then the walker's own is missing), and in a small area across their borders fences, retaining walls, closed rooms,
// decks, stairs, plates, tunnels, columns and walls of real models, some longer than one square or than a cell; far and negative places, too. Between the questions
// piers come and go and cells are built again or taken away, counted as js/structures.js and World._take / _disposeCell count them.
import { V } from './ver.mjs';
const { BASE, ROOT } = process.env, [layouts = 200, places = 5000, seed0 = 1] = process.argv.slice(2).map(Number);
const { cellCoord, cellRect, KEYM } = await import(ROOT + '/js/grid.js?v=' + V(ROOT)), { Traffic } = await import(ROOT + '/js/traffic.js?v=' + V(ROOT));
const mk = async (root) => (await import(root + '/js/world.js?v=' + V(root))).World, WA = await mk(BASE), WB = await mk(ROOT);
let s = seed0 * 7919 + 13; const rnd = () => (s = (s * 48271) % 2147483647) / 2147483647, R = (a, b) => a + rnd() * (b - a), one = (...l) => l[Math.floor(rnd() * l.length)], yes = (p) => rnd() < p;
const line = (cx, cz, n, step) => { const p = []; let x = cx, z = cz, a = R(0, 6.283); for (let i = 0; i < n; i++) { p.push(x, z); a += R(-0.7, 0.7); x += Math.cos(a) * step * R(0.3, 1.5); z += Math.sin(a) * step * R(0.3, 1.5); } if (yes(0.1)) p.push(p[p.length - 2], p[p.length - 1]); return p; };
const box = (p, m = 0) => { let x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity; for (let k = 0; k < p.length; k += 2) { x0 = Math.min(x0, p[k]); x1 = Math.max(x1, p[k]); z0 = Math.min(z0, p[k + 1]); z1 = Math.max(z1, p[k + 1]); } return { x0: x0 - m, z0: z0 - m, x1: x1 + m, z1: z1 + m }; };
const ground = (x, z) => Math.sin(x / 23) * 1.5 + Math.cos(z / 31) * 1.5;
const fbb = (fs) => { if (!fs.length) return null; const a = new Float64Array(fs.length * 4); fs.forEach((f, i) => { const b = box(f.pts, f.run || 0); a.set([b.x0, b.z0, b.x1, b.z1], i * 4); }); return a; };
const cbb = (C) => { if (!C.length) return null; const cb = [Infinity, Infinity, -Infinity, -Infinity]; for (const c of C) { const e = c.a + c.w; cb[0] = Math.min(cb[0], c.x - e); cb[1] = Math.min(cb[1], c.z - e); cb[2] = Math.max(cb[2], c.x + e); cb[3] = Math.max(cb[3], c.z + e); } return cb; };
const rot = (cx, cz, w, h, a) => { const c = Math.cos(a), t = Math.sin(a), p = []; for (const [u, v] of [[-w, -h], [w, -h], [w, h], [-w, h]]) p.push(cx + u * c - v * t, cz + u * t + v * c); return p; };
const pier = (x, z) => { const a = R(0, 6.283); return { x, z, ux: Math.cos(a), uz: Math.sin(a), a: yes(0.1) ? R(4, 14) : R(0.2, 1.5), w: R(0.2, 1.5), y1: ground(x, z) + R(-2, 7) }; };
function content(X, Z, D) {                       // what one cell holds, in the area X ± D, Z ± D (it may lie outside its cell: things cross the borders)
  const at = () => [X + R(-D, D), Z + R(-D, D)], B = [], K = [], C = [];
  for (let i = 0, n = Math.floor(R(0, 9)); i < n; i++) {
    const [x, z] = at(), p = line(x, z, 2 + Math.floor(R(0, 4)), one(2, 6, 14, 40)), m = p.length / 2, f = { pts: p }, lv = R(-1, 6), kind = Math.floor(R(0, 6));
    if (kind < 2) { f.top = []; f.y = []; for (let k = 0; k < m; k++) { const y = ground(p[k * 2], p[k * 2 + 1]) + R(-0.5, 0.5); f.y.push(y); f.top.push(y + R(0.5, 5)); } f.run = one(0, 0.1, 0.6, 2.2, 5); }
    else if (kind === 2) { f.y = p.filter((q, k) => k % 2 === 0).map((q, k) => ground(q, p[k * 2 + 1]) + lv); if (yes(0.4)) f.low = 1; }
    else if (kind === 3) f.di = 1; else if (kind === 4) f.di = one(-1, 0);
    B.push(f);
  }
  for (let i = 0, n = Math.floor(R(0, 3)); i < n; i++) { const [x, z] = at(), r = rot(x, z, R(1, 9), R(1, 9), R(0, 6.283)); for (let k = 0; k < 4; k++) if (yes(0.8)) { const j = (k + 1) % 4; B.push({ pts: [r[k * 2], r[k * 2 + 1], r[j * 2], r[j * 2 + 1]], shut: r }); } }
  for (let i = 0, n = Math.floor(R(0, 7)); i < n; i++) {
    const [x, z] = at(), under = yes(0.2);
    if (yes(0.25)) { const ring = rot(x, z, R(1, 12), R(1, 12), R(0, 6.283)), y = ground(x, z) + R(0, 5); K.push(Object.assign(box(ring), { ring, pts: null, ey: null, y, h: y, px: [y, 0, 0], th: 0.5, l: 0, r: 0, plate: [y, 0, 0], lid: yes(0.1) ? 1 : 0 })); continue; }
    const p = line(x, z, 2 + Math.floor(R(0, 4)), one(3, 8, 20, 50)), l = R(0.6, 7), r = R(0.6, 7), y0 = ground(x, z) + (under ? R(-6, -1) : R(-0.3, 7)), d = Object.assign(box(p, Math.max(l, r)), { pts: p, l, r, th: R(0.3, 1.5), ey: [] }); let y = y0; for (let k = 0; k < p.length / 2; k++) { d.ey.push(y); y += R(-1.5, 1.5); }
    const t = Math.floor(R(0, 8)); if (t === 0) d.rail = 1; if (t === 1) d.motor = 1; if (t === 2 || t === 3) d.stair = 1; if (t === 4) d.path = 1; if (t === 5) d.lid = 1; if (under) { d.under = 1; d.low = one(1, 1, 2); d.clear = one(0, 2.5); } else if (yes(0.1)) d.low = 1;
    K.push(d);
  }
  for (let i = 0, n = Math.floor(R(0, 12)); i < n; i++) C.push(pier(...at()));
  return { barriers: B, decks: K, columns: C };
}
let id = 1;
function cell(gx, gy, c) {                         // → the same cell for each of the two (they share the outlines only)
  const make = () => ({ ...cellRect(gx, gy), gx, gy, key: gx * KEYM + gy, id, barriers: c.barriers, decks: c.decks, columns: c.columns.slice(), _fbb: fbb(c.barriers), _cbb: cbb(c.columns), _col: null, buildings: [], roads: [], patches: [], patchesUp: [], plats: [], platforms: [], water: [], covered: [], shores: [], beds: null, lat: { heightAt: ground }, group: { parent: null, clear() {} }, meshes: null, tileRect: { x0: 0, z0: 0, x1: 0, z1: 0 } });
  id++; return [make(), make()];
}
const mkWorld = (W) => new W({ config: { q: { viewRadius: 280 } }, terrain: { heightAt: ground } }, {});
function add(W, c) { const old = W.cells.get(c.key); if (old) { old.next = c; W._disposeCell(old); } W.cells.set(c.key, c); if (W._rev !== undefined) { W._rev++; W._bars++; } W._nDecks += c.decks.length; }
function models(X, Z, D) {
  const n = Math.floor(R(1, 25)), it = new Float64Array(n * 6), sg = []; let x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity;
  for (let i = 0; i < n; i++) { const p = rot(R(-D, D), R(-D, D), one(0.3, 3, 9, 30), one(1, 4, 12), R(0, 6.283)), b = box(p), first = sg.length / 4; for (let k = 0; k < 4; k++) { const j = (k + 1) % 4; sg.push(p[k * 2], p[k * 2 + 1], p[j * 2], p[j * 2 + 1]); } it.set([b.x0 + X - 0.01, b.z0 + Z - 0.01, b.x1 + X + 0.01, b.z1 + Z + 0.01, first, 4], i * 6); x0 = Math.min(x0, it[i * 6]); z0 = Math.min(z0, it[i * 6 + 1]); x1 = Math.max(x1, it[i * 6 + 2]); z1 = Math.max(z1, it[i * 6 + 3]); }
  return { x0, z0, x1, z1, ox: X, oz: Z, items: it, segs: new Float32Array(sg) };
}
const P = (o) => (o && o !== true ? o.x + ',' + o.z + (o.stop ? ' stop' : '') : String(o)), Dk = (d) => [d.top, d.street, d.roof, d.slab, d.low, d.open, d.low > -Infinity ? d.clear : ''].join();
const Q = {
  decks: (W, x, z, y, r) => { const d = W._decksAt(x, z, y, r); return [Dk(d), d.deck, d.over]; }, decksRails: (W, x, z, y, r) => { const d = W._decksAt(x, z, y, r, true); return [Dk(d), d.deck, d.over]; },
  fence: (W, x, z, y, r) => P(W._fencePush(x, z, r, y)), column: (W, x, z, y, r) => P(W._columnPush(x, z, r, y)), columnHit: (W, x, z, y, r) => P(W._columnPush(x, z, r, y, true)),
  wall: (W, x, z, y, r) => W.wallAt(x, z, r, y === undefined ? ground(x, z) + 1 : y), shut: (W, x, z, y) => W._inShut(x, z, y), model: (W, x, z, y, r) => P(W._wallPush(x, z, r)), modelHit: (W, x, z, y, r) => !!W._wallPush(x, z, r, true),
  barred: (W, x, z, y, r) => W.barred(x, z, r, y), blocked: (W, x, z, y, r) => W.isBlocked(x, z, r, false, y), collide: (W, x, z, y, r) => P(W.collide(x, z, r, y)), floor: (W, x, z, y) => W.floorY(x, z, y), roof: (W, x, z, y) => W.roofY(x, z, y),
};
const names = Object.keys(Q), often = [...names, 'fence', 'fence', 'fence', 'collide', 'collide', 'column'], diff = Object.fromEntries(names.map((k) => [k, 0])), asked = { ...diff }, yesses = { ...diff }; let shown = 0, bars = 0, missed = 0, changes = 0, pushedOut = 0;
for (let L = 0; L < layouts; L++) {
  const far = one([0, 0], [-60000, -20000], [-60000, 15000], [30000, 28000], [-8000, 6000]), o = cellRect(...(({ gx, gy }) => [gx, gy])(cellCoord(far[0] + R(-3000, 3000), far[1] + R(-3000, 3000), {}))), g = cellCoord((o.x0 + o.x1) / 2, (o.z0 + o.z1) / 2, {});
  // (the area lies on a corner, on a side, or anywhere in the middle cell)
  const X = one(o.x0, o.x1, R(o.x0, o.x1)), Z = one(o.z0, o.z1, R(o.z0, o.z1)), D = one(6, 15, 30, 60), A = mkWorld(WA), B = mkWorld(WB), all = [];
  for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) all.push([g.gx + dx, g.gy + dy]);
  const some = yes(0.3) ? all : all.filter(([gx, gy]) => (gx === g.gx && gy === g.gy ? yes(0.9) : yes(0.45)));
  const put = (gx, gy) => { const [a, b] = cell(gx, gy, content(X, Z, D)); add(A, a); add(B, b); };
  for (const [gx, gy] of some) put(gx, gy);
  let lm = [];
  const setM = () => { const k = one('p', 'q'), m = yes(0.25) ? null : models(X + R(-D, D), Z + R(-D, D), D); A.setWalls(k, m); B.setWalls(k, m); };
  setM(); if (yes(0.5)) setM();
  let x = X, z = Z, y;
  for (let i = 0; i < places; i++) {
    if (i % 250 === 249) { changes++; const what = Math.floor(R(0, 5));
      if (what === 0) { for (const W of [A, B]) W.update === undefined; const p = pier(X + R(-D, D), Z + R(-D, D)); for (const W of [A, B]) for (const c of W.cells.values()) if (p.x >= c.x0 && p.x < c.x1 && p.z >= c.z0 && p.z < c.z1) { c.columns.push(p); if (W._bars !== undefined) W._bars++; const cb = c._cbb || (c._cbb = [Infinity, Infinity, -Infinity, -Infinity]), n = cbb(c.columns); for (let k = 0; k < 4; k++) cb[k] = n[k]; } lm.push(p); }
      else if (what === 1 && lm.length) { const p = lm.pop(); for (const W of [A, B]) { if (W._bars !== undefined) W._bars++; for (const c of W.cells.values()) { const n = c.columns.length; c.columns = c.columns.filter((q) => q !== p); if (c.columns.length !== n && !c.columns.length) c._cbb = null; } } }
      else if (what === 2) put(...one(...all));
      else if (what === 3) { const k = one(...all), key = k[0] * KEYM + k[1]; if (A.cells.size > 2 && A.cells.has(key)) { A._disposeCell(A.cells.get(key)); B._disposeCell(B.cells.get(key)); } }
      else setM(); }
    if (!yes(0.3)) { x = X + R(-D, D) * 1.15; z = Z + R(-D, D) * 1.15; if (yes(0.25)) x = one(o.x0, o.x1) + R(-0.4, 0.4); if (yes(0.25)) z = one(o.z0, o.z1) + R(-0.4, 0.4); if (yes(0.02)) x = one(o.x0, o.x1); }      // (else the same place once more)
    if (yes(0.6)) y = yes(0.2) ? undefined : ground(x, z) + (yes(0.5) ? 0 : R(-6, 8));
    const k = often[Math.floor(rnd() * often.length)], r = k.startsWith('decks') ? one(0, 0.3) : one(0.05, 0.2, 0.35, 0.35, 1.05, 1.3, 1.68, 1.75, 2.5), u = Q[k](A, x, z, y, r), v = Q[k](B, x, z, y, r); asked[k]++;
    if (Array.isArray(u) ? u[0] !== '-Infinity,-Infinity,Infinity,-Infinity,-Infinity,false,' : u !== 'null' && u !== false && u !== Infinity) yesses[k]++;
    if (k === 'fence' && u !== 'null') { const c = B._cellAt(x, z); if (c) { const [a, b] = u.split(',').map(Number); if (a < c.x0 - r || a > c.x1 + r || b < c.z0 - r || b > c.z1 + r) pushedOut++; } }
    if (Array.isArray(u) ? u[0] !== v[0] || u[1] !== v[1] || u[2] !== v[2] : u !== v && !(u !== u && v !== v)) { diff[k]++; if (shown++ < 8) console.log('DIFFERENT', k, 'layout', L, 'question', i, { x: x - o.x0, z: z - o.z0, y, r }, Array.isArray(u) ? [u[0], v[0]] : [u, v]); }
    // where anyBar says that nothing is near a piece of a way, nothing bars a car on it (js/traffic.js: _narrow, _dodge)
    if (i % 5 === 0) { const w = R(3, 14), l = R(1, 30), a = R(0, 6.283), seg = { n: 2, width: w, px: [x, x + Math.cos(a) * l], pz: [z, z + Math.sin(a) * l], bars: null, bRev: -1 }; bars++;
      if (!Traffic.prototype._narrow.call({ G: { world: B } }, seg, 0)) for (let j = 0; j < 8; j++) { const t = rnd() * l, q = R(-w, w), hx = Math.cos(a), hz = Math.sin(a); if (A.barred(x + hx * t + hz * q, z + hz * t - hx * q, 1.37, y === undefined ? ground(x, z) : y)) { missed++; if (shown++ < 8) console.log('MISSED by anyBar', { x: x - o.x0, z: z - o.z0 }, w, l); } } }
  }
}
let bad = missed; for (const k of names) { bad += diff[k]; console.log(k.padEnd(11), 'asked', asked[k], 'with something there', yesses[k], 'different', diff[k]); }
console.log('anyBar      ways', bars, 'missed', missed, '| changes between the questions', changes, '| pushed out of his own cell', pushedOut);
console.log(bad ? 'DIFFERENT ' + bad : 'all the same', 'of', layouts * places); process.exit(bad ? 1 : 0);
