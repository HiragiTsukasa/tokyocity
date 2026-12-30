// test-units.mjs: the rooms one can walk into, on the real pack and the real walls (node only)
//   DENSE_DUMP=<dump.json> DENSE_INVENTORY=<inventory.json> DENSE_SHEETS=<folder> [DENSE_PACK=<pack.json>] node .github/dev-tools/dense/test-units.mjs
import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { load, apply, applyAll, polygon, grounds, sources, line } from './units.mjs';
import { open } from '../../../js/densemake.js';
import { rooms, room, floorAt, free, inside, lay, DOOR_N, SOLID_N, LEAF_N, PAT } from '../../../js/denseplan.js';

const here = path.dirname(fileURLToPath(import.meta.url)), read = (f) => JSON.parse(fs.readFileSync(f, 'utf8'));
const raw = () => read(process.env.DENSE_PACK || path.join(here, '../../../data/dense/16_58199_25811.json'));
const table = load(), all = structuredClone(table); for (const u of all.units) u.later = false;      // the ones for later are tested as well
const U = new Map(all.units.map((u) => [u.id, u])), pack = applyAll(raw(), all), recs = open(pack), R = rooms(recs, false, true), L = rooms(recs, true);
const near = (a, b, e, t) => assert.ok(Math.abs(a - b) <= e, `${t}: ${a} against ${b}`), fails = (f, re, t) => assert.throws(f, re, t);
const pairs = (P) => { const o = []; for (let i = 0; i < P.length; i += 2) o.push([P[i], P[i + 1]]); return o; };
const area = (P) => P.reduce((s, p, i) => { const q = P[(i + 1) % P.length]; return s + p[0] * q[1] - p[1] * q[0]; }, 0) / 2;
const convex = (P) => P.every((p, i) => { const q = P[(i + 1) % P.length], r = P[(i + 2) % P.length]; return (q[0] - p[0]) * (r[1] - q[1]) - (q[1] - p[1]) * (r[0] - q[0]) > 1e-6; });
const from = (P, x, z) => Math.min(...P.map((p, i) => { const q = P[(i + 1) % P.length], l = Math.hypot(q[0] - p[0], q[1] - p[1]); return ((z - p[1]) * (q[0] - p[0]) - (x - p[0]) * (q[1] - p[1])) / l; }));      // inside: distance from the nearest edge
const edges = (P) => P.map((p, i) => { const q = P[(i + 1) % P.length], l = Math.hypot(q[0] - p[0], q[1] - p[1]); return { p, q, l, m: [-(q[1] - p[1]) / l, (q[0] - p[0]) / l], to: (x, z) => ((z - p[1]) * (q[0] - p[0]) - (x - p[0]) * (q[1] - p[1])) / l }; });
const said = [], ok = (t) => { said.push(t); console.log('ok  ' + t); };

assert.deepEqual(R.errors, []); assert.deepEqual(L.errors, []); assert.equal(R.length, all.units.length); assert.equal(table.units.filter((u) => !u.later).length, 15);

// ---- 1. where the rooms are
{
  const G = grounds(), inv = read(process.env.DENSE_INVENTORY).buildings, dump = [];
  const overlap = (P, Q) => { let n = 0; const xs = P.map((p) => p[0]), zs = P.map((p) => p[1]); for (let x = Math.min(...xs); x < Math.max(...xs); x += 0.2) for (let z = Math.min(...zs); z < Math.max(...zs); z += 0.2) if (from(P, x, z) > 0.02 && from(Q, x, z) > 0.02) n++; return n; };
  const world = (r) => pairs(r.poly).map(([x, z]) => [x + recs[r.rec].at[0], z + recs[r.rec].at[1]]);
  for (const r of R) {
    const u = U.get(r.id), b = recs[r.rec], P = pairs(r.poly), I = inv.find((q) => q.building_id === b.id), W = world(r), S = G.seat(b);
    assert.ok(convex(P), r.id + ' convex'); assert.ok(area(P) >= 20, r.id + ' area');
    polygon(b, u.cut).forEach((p, i) => near(Math.hypot(p[0] - u.poly[i][0], p[1] - u.poly[i][1]), 0, 0.02, r.id + ' polygon of the table'));
    // the footprint of the model
    const in_ = (x, z) => { let k = false; for (const ring of I.footprint) for (let i = 0; i < ring.length; i++) { const a = ring[i], c = ring[(i + 1) % ring.length]; if ((a[1] > z) !== (c[1] > z) && x < a[0] + (z - a[1]) / (c[1] - a[1]) * (c[0] - a[0])) k = !k; } return k; };
    W.forEach((p, i) => { const q = W[(i + 1) % W.length]; for (let t = 0; t < 1; t += 0.02) assert.ok(in_(p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t), `${r.id}: outside its footprint at ${t} of side ${i}`); });
    // no wall of the model in the room, from the floor to the ceiling
    let hit = 0; for (const m of S.t.parts) { const X = m.index, n = X ? X.length : m.bid.length; for (let f = 0; f < n; f += 3) {
      const v = [0, 1, 2].map((k) => (X ? X[f + k] : f + k)); if (v[0] < m.skip || m.bid[v[0]] !== S.i) continue;
      const T = v.map((k) => [m.pos[k * 3] + S.t.ox, m.pos[k * 3 + 1], m.pos[k * 3 + 2] + S.t.oz]);
      for (let a = 0; a <= 12; a++) for (let c = 0; c <= 12 - a; c++) { const [x, y, z] = [0, 1, 2].map((k) => T[0][k] + (T[1][k] - T[0][k]) * a / 12 + (T[2][k] - T[0][k]) * c / 12); if (y > r.v + 0.1 && y < r.v + r.h - 0.02 && from(W, x, z) > 0.05) hit++; }
    } }
    assert.equal(hit, 0, r.id + ': a wall of the model stands in the room');
    // floor and ceiling
    let hi = -9; const [x0, z0, x1, z1] = [Math.min(...W.map((p) => p[0])), Math.min(...W.map((p) => p[1])), Math.max(...W.map((p) => p[0])), Math.max(...W.map((p) => p[1]))];
    for (let x = x0; x <= x1; x += 0.25) for (let z = z0; z <= z1; z += 0.25) if (from(W, x, z) > 0) hi = Math.max(hi, G.y(x, z) - S.y);
    near(hi, u.ground, 0.02, r.id + ' ground'); assert.ok(r.v - hi > 0.03 && r.v - hi < 0.09, `${r.id}: floor ${r.v} over the ground ${hi}`); assert.ok(r.h >= 2.6 && r.h <= 5.5, r.id + ' clear height');
    dump.push([r, W]);
  }
  for (let i = 0; i < dump.length; i++) for (let j = 0; j < i; j++) assert.equal(overlap(dump[i][1], dump[j][1]), 0, `${dump[i][0].id} and ${dump[j][0].id} lie over each other`);
  assert.ok(overlap(dump[0][1], dump[0][1]) > 0);
  ok(`${R.length} rooms: convex, inside their footprints, no wall of the model in them, none over another; floor 3 to 9 cm over the highest ground, 2.6 to 5.5 m high`);
  const src = sources(all, (l) => read(path.join(process.env.DENSE_SHEETS, l + '.json')), { buildings: inv }, raw()); let low = 0;
  for (const s of src) { const storey = s.storey ?? (s.u.key === 'magnet' ? null : 4.1); if (storey != null) assert.ok(s.u.h <= storey - 0.35 + 1e-6, s.u.id + ' is higher than its storey'); if (storey != null && s.u.h < storey - 0.36) low++; }
  const odd = structuredClone(all); odd.units[0].k = 'toys'; fails(() => sources(odd, (l) => read(path.join(process.env.DENSE_SHEETS, l + '.json')), { buildings: inv }, raw()), /B18 ground_floor/);
  odd.units[0].k = 'drugstore'; odd.units[0].n = 'ABC'; fails(() => sources(odd, (l) => read(path.join(process.env.DENSE_SHEETS, l + '.json')), { buildings: inv }, raw()), /on no sign/);
  ok(`trade and name of every room found again in sheet, sign or map; none higher than its storey - 0.35 m (${low} lower, reasons in the contract)`);
}

// ---- 2. doors and openings: the same as on the outside
const hits = (M, A, B, ends = [0, 1]) => {                       // where a stretch A → B goes through triangles of a mesh → [part of the way, triangle, sign]
  const o = [], p = M.pos, d = [0, 1, 2].map((k) => B[k] - A[k]);
  for (let i = 0; i < M.index.length; i += 3) {
    const [a, b, c] = [0, 1, 2].map((k) => M.index[i + k] * 3), e = [p[b] - p[a], p[b + 1] - p[a + 1], p[b + 2] - p[a + 2]], f = [p[c] - p[a], p[c + 1] - p[a + 1], p[c + 2] - p[a + 2]];
    const h = [d[1] * f[2] - d[2] * f[1], d[2] * f[0] - d[0] * f[2], d[0] * f[1] - d[1] * f[0]], q = e[0] * h[0] + e[1] * h[1] + e[2] * h[2]; if (Math.abs(q) < 1e-10) continue;
    const s = [A[0] - p[a], A[1] - p[a + 1], A[2] - p[a + 2]], u = (s[0] * h[0] + s[1] * h[1] + s[2] * h[2]) / q; if (u < 0 || u > 1) continue;
    const g = [s[1] * e[2] - s[2] * e[1], s[2] * e[0] - s[0] * e[2], s[0] * e[1] - s[1] * e[0]], v = (d[0] * g[0] + d[1] * g[1] + d[2] * g[2]) / q; if (v < 0 || u + v > 1) continue;
    const t = (f[0] * g[0] + f[1] * g[1] + f[2] * g[2]) / q; if (t >= ends[0] && t <= ends[1]) o.push([t, i / 3, q > 0 ? 1 : -1]);
  }
  return o;
};
const fronts = (r) => recs[r.rec].faces.map((f, i) => ({ f, i, zones: f.zones.filter((z) => z.u === r.unit) })).filter((q) => q.zones.length).map((q) => {
  const s = line(recs[r.rec], q.i), holes = q.zones.flatMap((z) => { const w = z.win, W = (z.x[1] - z.x[0]) / z.cols, H = z.v[1] - z.v[0]; return Array.from({ length: z.cols }, (_, c) => [z.x[0] + (c + (1 - w.w[0]) / 2) * W, z.x[0] + (c + (1 + w.w[0]) / 2) * W, z.v[0] + w.sill * H, z.v[0] + (w.sill + w.w[1]) * H]); });
  const doors = (q.f.doors || []).filter((d) => q.zones.some((z) => d.x >= z.x[0] && d.x <= z.x[1])).map((d) => { const g = q.f.foot[0] + (q.f.foot[1] - q.f.foot[0]) * d.x / s.l; return { ...d, a: d.x - d.w / 2, b: d.x + d.w / 2, top: g + d.h }; });
  const E = edges(pairs(r.poly)).find((e) => { const o = (e.p[0] - s.at(0)[0]) * s.n[0] + (e.p[1] - s.at(0)[1]) * s.n[1]; return -(e.m[0] * s.n[0] + e.m[1] * s.n[1]) > 0.998 && o < -0.02 && o > -0.8; }), on = (p) => (p[0] - s.at(0)[0]) * s.d[0] + (p[1] - s.at(0)[1]) * s.d[1];
  return { ...q, s, holes, doors, u0: on(E.q), u1: on(E.p) };
});
{
  let n = 0, sides = 0, open_ = 0, boards = 0;
  for (const r of R) {
    const F = fronts(r), u = U.get(r.id), ceil = r.v + r.h; let k = 0;
    for (const f of F) {
      const [, x0, x1] = u.fronts.find((q) => q[0] === f.i);
      for (const d of f.doors) {
        const D = r.doors.subarray(k * DOOR_N, ++k * DOOR_N), [px, pz] = f.s.at(d.x); near(Math.hypot(D[0] - px, D[1] - pz), 0, 0.02, `${r.id} door on its face`);
        assert.ok(d.a >= x0 - 0.01 && d.b <= x1 + 0.01, `${r.id}: door ${d.x} within ${x0} to ${x1}`); assert.ok(D[4] >= 0.9 && D[5] >= 2, r.id + ' door size'); near(D[4], d.w, 0.01, r.id + ' width');
        const [ix, iz] = f.s.at(d.x, -D[8]); assert.ok(d.top - floorAt(r, ix, iz) >= 2, `${r.id}: head room under the door ${d.top - floorAt(r, ix, iz)}`); n++;
      }
      // straight through the front at both sides of every edge of an opening, 1 cm away from it
      const way = (x, y) => { const a = f.s.at(x, 0.05), b = f.s.at(x, -0.33); return [[a[0], y, a[1]], [b[0], y, b[1]]]; };
      const inHole = (x, y) => f.holes.some((h) => x > h[0] && x < h[1] && y > h[2] && y < h[3]), inDoor = (x, y) => f.doors.some((d) => x > d.a && x < d.b && y < d.top);
      const post = (x, y) => f.doors.some((d) => (x > d.a - 0.07 && x < d.a) || (x > d.b && x < d.b + 0.07) || (x > d.a && x < d.b && y >= d.top && y < d.top + 0.09) || (d.k === 'open' && x > d.a - 0.06 && x < d.b + 0.06 && y > d.top && y < d.top + 0.3));
      const xs = [...f.holes.flatMap((h) => [h[0], h[1]]), ...f.doors.flatMap((d) => [d.a, d.b]), f.u0 + 0.02].flatMap((x) => [x - 0.01, x + 0.01]).filter((x) => x > f.u0 + 0.002 && x < f.u1 - 0.002);
      const ys = [...new Set([...f.holes.flatMap((h) => [h[2], h[3]]), ...f.doors.map((d) => d.top)].map((y) => Math.round(y * 1e4) / 1e4))].flatMap((y) => [y - 0.01, y + 0.01]).filter((y) => y > r.v + 0.015 && y < ceil - 0.06);
      for (const x of xs) for (const y of ys) {
        if (post(x, y)) continue;
        const all_ = hits(r, ...way(x, y)).filter((q) => r.index[q[1] * 3] < r.part[1]), board = (q) => { const c = r.index[q[1] * 3] * 4; return r.col[c] === 91 && r.col[c + 1] === 95 && r.col[c + 2] === 98; }, h = all_.filter((q) => !board(q)), clear = inHole(x, y) || inDoor(x, y); sides++;
        assert.equal(h.length > 0, !clear, `${r.id} F${f.i}: at ${x.toFixed(3)}, ${y.toFixed(3)} the outside is ${clear ? 'open' : 'closed'}, the inside is not: ` + h.map((q) => `${q[0].toFixed(3)} [${[0, 1, 2].map((k) => [...r.pos.subarray(r.index[q[1] * 3 + k] * 3, r.index[q[1] * 3 + k] * 3 + 3)].map((v) => v.toFixed(2)).join(" ")).join(" | ")}]`).join("; "));
        if (all_.length > h.length) { boards++; assert.ok(!inDoor(x, y), `${r.id} F${f.i}: the back of a board in the doorway at ${x}, ${y}`); }
        const g = hits(r.pane, ...way(x, y)).filter((q) => r.pane.leaf[r.pane.index[q[1] * 3]] === 0);
        if (inDoor(x, y)) assert.equal(g.length, 0, r.id + ': fixed glass in a doorway'); else if (inHole(x, y)) assert.ok(g.length > 0, `${r.id}: no glass at ${x}, ${y}`);
      }
    }
    assert.equal(k * DOOR_N, r.doors.length, r.id + ' number of doors'); assert.equal(k, u.doors.length, r.id + ' doors of the table');
    // nothing sticks out, and nothing is open that should not be: looking around from many places one sees a side that is drawn, or the street through glass or a door
    const C = r.pos.length / 3, P = pairs(r.poly); for (const M of [r, r.pane]) for (let i = 0; i < M.pos.length; i += 3) { const x = M.pos[i], z = M.pos[i + 2]; if (from(P, x, z) > -0.012) continue; const s = F.find((f) => { const a = f.s.at(0), o = (x - a[0]) * f.s.n[0] + (z - a[1]) * f.s.n[1], q = (x - a[0]) * f.s.d[0] + (z - a[1]) * f.s.d[1]; return o < 0.001 && o > -0.32 && q > -0.01 && q < f.s.l + 0.01; }); assert.ok(s, `${r.id}: a corner outside the room at ${x}, ${z}`); }
    let rnd = 7; const rand = () => (rnd = (rnd * 48271) % 2147483647) / 2147483647, [bx0, bz0, bx1, bz1] = r.box; let t = 0;
    for (let tries = 0; t < 250 && tries < 9000; tries++) {
      const x = bx0 + (bx1 - bx0) * rand(), z = bz0 + (bz1 - bz0) * rand(); if (!free(r, x, z, 0.35, 0) || !inside(r, x, z, 0.02)) continue; t++;
      const a = rand() * 6.2832, s = (rand() - 0.5) * 2.4, A = [x, r.v + 1.6, z], B = [x + Math.cos(a) * 40, r.v + 1.6 + s * 20, z + Math.sin(a) * 40], seen = hits(r, A, B).filter((h) => h[2] > 0);
      if (seen.length) continue; open_++;
      const g = hits(r.pane, A, B).length || F.some((f) => f.doors.some((d) => { const o = f.s.at(0, -0.05), da = (A[0] - o[0]) * f.s.n[0] + (A[2] - o[1]) * f.s.n[1], db = (B[0] - o[0]) * f.s.n[0] + (B[2] - o[1]) * f.s.n[1], k2 = da / (da - db), q = (A[0] + (B[0] - A[0]) * k2 - o[0]) * f.s.d[0] + (A[2] + (B[2] - A[2]) * k2 - o[1]) * f.s.d[1], y = A[1] + (B[1] - A[1]) * k2; return da < 0 && db > 0 && q > d.a - 0.01 && q < d.b + 0.01 && y < d.top + 0.01; }));
      assert.ok(g, `${r.id}: one looks out through a gap from ${x.toFixed(2)}, ${z.toFixed(2)} towards ${a.toFixed(2)}, ${s.toFixed(2)}`);
    }
    assert.ok(t >= 200, r.id + ' places'); assert.ok(C > 0);
  }
  ok(`${n} doors on their faces, within their fronts, at least 0.9 by 2 m; openings compared at ${sides} places 1 cm beside their edges: the same inside and outside, ${boards} of them behind the back of a board or screen; no gap in any shell (${open_} looks went out, all through glass or a door)`);
}

// ---- 3. walking and furniture
const D = 0.1, flood = (r, rad, starts, slant = false) => {
  const [x0, z0, x1, z1] = [r.box[0] - 1, r.box[1] - 1, r.box[2] + 1, r.box[3] + 1], w = Math.ceil((x1 - x0) / D), h = Math.ceil((z1 - z0) / D), can = new Uint8Array(w * h), part = new Int32Array(w * h).fill(-1);
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) can[j * w + i] = free(r, x0 + i * D, z0 + j * D, rad, 0.9) ? 1 : 0;
  const run = (q, id) => { const S = [q]; part[q] = id; while (S.length) { const c = S.pop(), i = c % w; for (const n of [c - w, c + w, i ? c - 1 : -1, i < w - 1 ? c + 1 : -1, ...(slant ? [i ? c - w - 1 : -1, i ? c + w - 1 : -1, i < w - 1 ? c - w + 1 : -1, i < w - 1 ? c + w + 1 : -1] : [])]) if (n >= 0 && n < w * h && can[n] && part[n] < 0) { part[n] = id; S.push(n); } } };
  const at = (x, z) => { let b = -1, bd = 0.3; for (let c = 0; c < w * h; c++) if (can[c]) { const q = Math.hypot(x0 + (c % w) * D - x, z0 + Math.floor(c / w) * D - z); if (q < bd) { bd = q; b = c; } } return b; };
  const s = starts.map(([x, z]) => at(x, z)); s.forEach((c, k) => { if (c >= 0 && part[c] < 0) run(c, k); });
  let sizes = []; for (let c = 0; c < w * h; c++) if (can[c] && part[c] < 0) { const id = 100 + sizes.length; run(c, id); sizes.push(part.reduce((a, b) => a + (b === id), 0)); }
  return { part, s, w, h, x0, z0, other: sizes };
};
function layout(r, F) {                                           // the rules of the contract; throws
  const P = pairs(r.poly), E = edges(P), S = [], v = r.v;
  for (let o = 0; o < r.solids.length; o += SOLID_N) S.push(r.solids.subarray(o, o + SOLID_N));
  const box = (s) => [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => [s[0] + s[2] * s[4] * a - s[3] * s[5] * b, s[1] + s[3] * s[4] * a + s[2] * s[5] * b]), dist = (s, x, z) => { const a = Math.abs((x - s[0]) * s[2] + (z - s[1]) * s[3]) - s[4], b = Math.abs((z - s[1]) * s[2] - (x - s[0]) * s[3]) - s[5]; return a > 0 && b > 0 ? Math.hypot(a, b) : Math.max(a, b); };
  const doors = []; for (let o = 0; o < r.doors.length; o += DOOR_N) doors.push(r.doors.subarray(o, o + DOOR_N));
  // 1. from every door 1.2 m wide to within 1.5 m of the back wall, and to every other door
  const out = doors.map((d) => [d[0] + d[2] * 0.6, d[1] + d[3] * 0.6]), A = flood(r, 0.6 - D / 2, out, true);      // (half a step of the search grid less: an aisle of exactly 1.2 m lies between two of its lines; the 1.2 m themselves are measured below)
  const back = E.reduce((a, e) => { const m = [(e.p[0] + e.q[0]) / 2, (e.p[1] + e.q[1]) / 2], q = -((m[0] - doors[0][0]) * doors[0][2] + (m[1] - doors[0][1]) * doors[0][3]) * Math.abs(e.m[0] * doors[0][2] + e.m[1] * doors[0][3]); return !a || q > a.q ? { e, q } : a; }, null).e;
  A.s.forEach((c, k) => assert.ok(c >= 0 && A.part[c] === A.part[A.s[0]], `${r.id}: no way 1.2 m wide from door ${k} to door 0`));
  let best = 9; A.part.forEach((p, c) => { if (p === A.part[A.s[0]]) { const x = A.x0 + (c % A.w) * D, z = A.z0 + Math.floor(c / A.w) * D, t = ((x - back.p[0]) * (back.q[0] - back.p[0]) + (z - back.p[1]) * (back.q[1] - back.p[1])) / back.l; if (t > -0.1 && t < back.l + 0.1) best = Math.min(best, back.to(x, z)); } });
  assert.ok(best <= 1.5, `${r.id}: the way ends ${best.toFixed(2)} m before the back wall`);
  // 4. nobody gets stuck: all places are one
  const B = flood(r, 0.35, out); assert.ok(B.other.every((n) => n < 2), `${r.id}: ${B.other.length} places without a way out (${B.other})`);
  const apart = (a, b) => { const A = box(a), B = box(b); return Math.min(...A.map(([x, z]) => dist(b, x, z)), ...B.map(([x, z]) => dist(a, x, z))); }, filled = (s, to) => S.some((q) => q !== s && apart(q, s) < 0.3 && to(q) < 0.6);      // the gap is filled by the next piece of the same row
  S.forEach((s, i) => {
    const what = r.names ? r.names[i] : i, leaf = Math.min(s[4], s[5]) < 0.031 && s[6] > v + 1.5, C = box(s);
    // 5. inside, at a wall or a way from it
    for (const e of E) { const d = Math.min(...C.map(([x, z]) => e.to(x, z))); assert.ok(d > -0.012, `${r.id} ${what}: through the wall`); if (!leaf) assert.ok(d < 0.6 || d > 1.199 || filled(s, (q) => Math.min(...box(q).map(([x, z]) => e.to(x, z)))), `${r.id} ${what}: ${d.toFixed(2)} m from a wall`); }
    if (leaf) return;
    // 2. nothing on a slope or just inside a door
    for (const d of doors) for (let a = -1; a <= 1; a += 0.05) for (let b = -1; b <= 1; b += 0.05) { const x = s[0] + s[2] * s[4] * a - s[3] * s[5] * b, z = s[1] + s[3] * s[4] * a + s[2] * s[5] * b, n = -((x - d[0]) * d[2] + (z - d[1]) * d[3]), q = Math.abs((z - d[1]) * d[2] - (x - d[0]) * d[3]) - d[4] / 2; assert.ok(!(n < d[8] + 1.49 && q < 0.29) && !(n < d[7] - 0.01 && q < d[7] - 0.01), `${r.id} ${what}: in the way of a door`); }
    // 3. nothing high at the glass
    if (s[6] > v + 0.901) for (const f of F) for (const h of f.holes) for (let t = 0; t <= 1; t += 0.05) { const [x, z] = f.s.at(h[0] + (h[1] - h[0]) * t, -0.05); assert.ok(dist(s, x, z) >= 0.6, `${r.id} ${what}: ${(s[6] - v).toFixed(2)} m high at the glass`); }
    // aisles
    S.forEach((q, j) => { if (j >= i || Math.min(q[4], q[5]) < 0.031) return; const d = apart(s, q); assert.ok(d < 0.6 || d > 1.19 || filled(s, (w) => (w === q ? 9 : apart(w, q))), `${r.id}: ${d.toFixed(2)} m between ${what} and ${r.names ? r.names[j] : j}`); });
  });
  // what is drawn stands in a solid, so nothing is walked through
  for (let c = r.part[1]; c < r.part[2]; c++) { const [x, y, z] = r.pos.subarray(c * 3, c * 3 + 3); if (from(P, x, z) < 0.03) continue; assert.ok(S.some((s) => dist(s, x, z) < 0.045 && y <= s[6] + 2.5), `${r.id}: something at ${x.toFixed(2)}, ${z.toFixed(2)} (${(y - v).toFixed(2)} m) that is not solid`); }
  return best;
}
{
  for (const r of R) layout(r, fronts(r));
  const kinds = new Set(R.map((r) => r.kind)); assert.equal(kinds.size, 12);
  const has = (id, ...n) => { const r = R.find((q) => q.id === id); for (const w of n) assert.ok(r.names.includes(w), `${id}: no ${w}`); };
  has('1695-1', 'till', 'shelf'); has('1695-2', 'till', 'case', 'table'); has('1695-3', 'booth', 'desk'); has('1695-4', 'till', 'shelf'); has('1695-5', 'till', 'books', 'table', 'rack'); has('2102-1', 'till', 'gondola', 'shelf'); has('2102-2', 'till', 'gondola'); has('2102-3', 'till', 'island', 'shelf'); has('2102-4', 'till', 'island');
  has('223-1', 'till', 'books', 'plinth', 'partition'); has('223-2', 'bar', 'set'); has('1314-1', 'till', 'rail', 'cubicles', 'figure'); has('1314-2', 'escalator', 'lifts', 'desk'); has('1314-3', 'till', 'shelf', 'island'); has('1314-4', 'case', 'worktop');
  // each check once with something that must fail
  const bad = (id, s, re) => { const r = { ...R.find((q) => q.id === id) }; r.solids = Float32Array.from([...r.solids, ...s]); r.names = [...r.names, 'added']; fails(() => layout(r, fronts(r)), re); };
  const q = R.find((x) => x.id === '1695-2'), d = q.doors, inn = (n, s) => [d[0] - d[2] * n + d[3] * s, d[1] - d[3] * n - d[2] * s];
  bad('1695-2', [...inn(1, 0), 1, 0, 0.2, 0.2, q.v + 1, 0], /in the way of a door|no way|between|wall/); bad('1695-2', [...inn(6, 0), d[3], -d[2], 5, 0.1, q.v + 1, 0], /no way|before the back|wall/); bad('1695-2', [...inn(-3, 0), 1, 0, 0.3, 0.3, q.v + 1, 0], /wall/);
  ok('furniture: a way of 1.2 m from every door to the back and between the doors, no pocket, nothing on a slope or within 1.5 m of a door, nothing over 0.9 m at the glass, aisles 1.2 m, everything drawn is solid');
}
{ // doors elsewhere: another photograph may move one, and the rules must still hold
  const pockets = []; let n = 0, left = 0;
  for (const by of [-1.5, -0.7, 0.7, 1.5]) for (const u of all.units) {
    const t = structuredClone(all), w = t.units.find((q) => q.id === u.id), p = raw(); for (const d of w.doors) d.x += by;
    let q; try { q = open(applyAll(p, t)); } catch { left++; continue; }
    const k = q.findIndex((b) => u.id.startsWith(b.id.split('-')[2] + '-')), i = q[k].units.findIndex((x) => x.id === u.id), r = room(q[k], k, i); if (!r) { left++; continue; }
    const keep = recs.splice(k, 1, q[k]); r.names = null; try { layout(r, fronts(r)); } catch (err) { if (!/places without a way out/.test(err.message)) throw err; pockets.push(`${u.id} ${by}`); } finally { recs.splice(k, 1, keep[0]); } n++;
  }
  assert.ok(n > 25 && pockets.length < 5); ok(`the same with doors moved by 0.7 and 1.5 m: ${n} rooms (${left} moves do not fit the front and are refused; a closed pocket somewhere in ${pockets.length}: ${pockets.join(', ')}, this test must be run after every change of the table)`);
}

// ---- 4. floor, form, limits
{
  const flat = (r, t, e = 0.01) => { let n = 0, A = 0; for (let i = 0; i < r.index.length; i += 3) { const I = r.index.subarray(i, i + 3); if (I[0] >= r.part[0]) continue; const q = [...I].map((c) => r.pos.subarray(c * 3, c * 3 + 3)); A += Math.abs((q[1][0] - q[0][0]) * (q[2][2] - q[0][2]) - (q[1][2] - q[0][2]) * (q[2][0] - q[0][0])) / 2; for (const [a, b] of [[0.33, 0.33], [0.1, 0.1], [0.8, 0.1], [0.1, 0.8], [0.5, 0.49]]) { const p = [0, 1, 2].map((k) => q[0][k] * (1 - a - b) + q[1][k] * a + q[2][k] * b), y = floorAt(r, p[0], p[2]); near(p[1], y, e, `${r.id} ${t}: floor at ${p[0].toFixed(2)}, ${p[2].toFixed(2)}`); n++; } } return [n, A]; };
  let n = 0, T = 0, B = 0, TL = 0; const list = [];
  for (const r of R) {
    const [k, A] = flat(r, 'as planned'); n += k; let S = area(pairs(r.poly)); for (let o = 0; o < r.doors.length; o += DOOR_N) S += r.doors[o + 4] * r.doors[o + 8]; near(A, S, 0.05, r.id + ' area of the floor');
    for (let o = 0; o < r.doors.length; o += DOOR_N) { const [x, z, nx, nz, w, , g, run] = r.doors.subarray(o, o + 9); near(floorAt(r, x - nx * 0.01, z - nz * 0.01), g + 0.01, 0.012, r.id + ' start of the slope'); assert.ok((r.v - g - 0.01) / run <= 0.1201, r.id + ' slope'); assert.ok(Number.isNaN(floorAt(r, x + nx * 0.2, z + nz * 0.2)) && Number.isNaN(floorAt(r, x + nz * (w / 2 + 0.2) - nx * 0.1, z - nx * (w / 2 + 0.2) - nz * 0.1))); }
    for (let i = 0; i < r.poly.length; i += 2) assert.ok(floorAt(r, (r.poly[i] + r.poly[(i + 2) % r.poly.length]) / 2, (r.poly[i + 1] + r.poly[(i + 3) % r.poly.length]) / 2) <= r.v + 1e-6);
    for (const [M, k2] of [[r, 4], [r.pane, 0]]) {
      const c = M.pos.length / 3; assert.equal(M.nrm.length, c * 4); assert.equal(M.col.length, c * 4); if (k2) assert.equal(M.pat.length, c * 4); else assert.equal(M.leaf.length, c); assert.ok(M.index.every((i) => i < c)); for (const a of [M.pos, M.pat || M.leaf]) assert.ok(a.every(Number.isFinite));
      for (let i = 0; i < M.index.length; i += 3) { const [a, b, d] = [0, 1, 2].map((j) => M.index[i + j]), p = M.pos, u = [0, 1, 2].map((j) => p[b * 3 + j] - p[a * 3 + j]), v = [0, 1, 2].map((j) => p[d * 3 + j] - p[a * 3 + j]), q = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]], l = Math.hypot(...q); if (l < 1e-6) continue; const s = [0, 1, 2].reduce((x, j) => x + q[j] / l * M.nrm[a * 4 + j] / 127, 0); assert.ok(s > 0.97, `${r.id}: a side looks the wrong way (${s.toFixed(2)}) at ${[...p.subarray(a * 3, a * 3 + 3)]}`); }
    }
    assert.ok(Object.values(PAT).length === 12 && r.pat.every((v, i) => i % 4 || v < 12)); for (const a of [r.doors, r.solids, r.leaves, r.lamps, r.box]) assert.ok(a.every(Number.isFinite)); assert.ok(r.lamps.length / 4 >= 1 && r.lamps.length / 4 <= 6);
    const j = r.leaves.length / LEAF_N; assert.ok(r.pane.leaf.every((x) => x <= j)); for (let o = 0; o < r.lamps.length; o += 4) assert.ok(inside(r, r.lamps[o], r.lamps[o + 2]));
    const l = L[R.indexOf(r)], tri = (q) => (q.index.length + q.pane.index.length) / 3, bytes = (q) => [q, q.pane].reduce((s, M) => s + M.pos.byteLength + M.nrm.byteLength + M.col.byteLength + (M.pat || M.leaf).byteLength + M.index.byteLength, 0);
    assert.deepEqual([...l.solids], [...r.solids], r.id + ': low has other solids'); assert.deepEqual([...l.doors], [...r.doors]);
    assert.ok(tri(r) <= 920, `${r.id}: ${tri(r)} triangles`); assert.ok(tri(l) <= 650, `${r.id} low: ${tri(l)} triangles`);
    if (!U.get(r.id).later && !table.units.find((q) => q.id === r.id).later) { T += tri(r); TL += tri(l); B += bytes(r); } list.push([r.id, tri(r), tri(l)]);
  }
  assert.ok(T <= 9000, `${T} triangles`); assert.ok(TL <= 6000); assert.ok(B <= 1.0e6, `${B} bytes`);
  ok(`floor as drawn = floor as walked at ${n} places (1 cm), slopes at most 12 %; all sides look the right way; low has the same solids and doors`);
  ok(`15 rooms: ${T} triangles (limit 9000), low ${TL}, ${(B / 1e6).toFixed(2)} MB of arrays (limit 1.0), most in one room ${Math.max(...list.map((q) => q[1]))}`);
  // the ground is found to be another one in the page
  let m = 0; for (const [lift, g] of [[0, -0.04], [0.12, 0.05], [0.2, 0]]) for (const r of rooms(recs)) { const was = r.v + r.h, gs = []; for (let o = 0; o < r.doors.length; o += DOOR_N) gs.push(r.doors[o + 6] + g); lay(r, gs, lift); near(r.v + r.h, was, 1e-6, 'ceiling'); m += flat(r, 'laid again', 0.025)[0]; }
  ok(`lay(): floor of another height and other pavements, drawn = walked at ${m} places (2.5 cm: where two slopes meet the fold stays where it was)`);
  // the same input gives the same bytes; the seed changes only what it may
  const again = rooms(open(applyAll(raw(), all)), false, true); R.forEach((r, i) => { for (const k in r) if (ArrayBuffer.isView(r[k])) assert.deepEqual(Buffer.from(again[i][k].buffer), Buffer.from(r[k].buffer), r.id + ' ' + k); for (const k in r.pane) assert.deepEqual(Buffer.from(again[i].pane[k].buffer), Buffer.from(r.pane[k].buffer)); });
  const buffers = new Set(); for (const r of R) for (const M of [r, r.pane]) for (const k in M) if (ArrayBuffer.isView(M[k])) { assert.ok(!buffers.has(M[k].buffer)); buffers.add(M[k].buffer); }
  assert.deepEqual(R.map((r) => r.bit), R.map((_, i) => i));
  const t = []; for (let i = 0; i < 25; i++) { const a = performance.now(); rooms(open(applyAll(raw(), table))); const b = performance.now(); const p = open(applyAll(raw(), table)), c = performance.now(); rooms(p); t.push(performance.now() - c); void a; void b; }
  t.sort((a, b) => a - b); console.log(`    time for all 15: ${t[12].toFixed(1)} ms (middle of 25), indication only`); assert.ok(t[12] < 30, `${t[12]} ms`);
  ok('same input, same bytes; no two rooms share a buffer');
}

// ---- 5. the pack
{
  const a = raw(), b = applyAll(raw(), table), of = (id) => b.buildings.find((q) => q.id.endsWith('-' + id)), z = (id, f) => of(id).faces[f].zones.filter((q) => (q.k === 'shop' || q.k === 'open') && q.v[0] < 1.6).map((q) => `${q.x.join('-')}${q.u == null ? '' : ' u' + q.u}`);
  assert.deepEqual(z('1695', 0), ['0-5.1 u0', '5.1-15.2 u1', '15.2-20', '20-23.2 u2', '23.2-26.9 u3', '26.9-31.44 u4']); assert.deepEqual(z('2102', 2), ['1.25-6.15 u1', '6.15-15.66 u2']); assert.deepEqual(z('223', 1), ['0-4.9 u0', '4.9-13 u1', '13-19.19']); assert.deepEqual(z('1314', 4), ['0-2.5 u2', '2.5-4.2', '4.2-10 u3', '11.75-15.73']);
  // a front nobody can walk through shows the dark, empty room behind its glass, whichever building
  for (const q of b.buildings) for (const f of q.faces) for (const z of f.zones) if (z.k === 'shop' && z.v[0] < 1.5 && z.win != null) assert.equal(z.room === 9, z.u == null, `${q.id}: front ${z.x}`);
  const cut = of('1314').faces[0].zones.filter((q) => q.k === 'shop' && q.v[0] < 7).map((q) => [q.x[0], ...q.v, q.u]); assert.deepEqual(cut, [[8.6, 1.03, 5.32, 0], [8.6, 5.32, 9.85, undefined], [31.3, 0.71, 6.63, 1], [31.3, 6.63, 9.85, undefined]]);
  for (const q of b.buildings) { const p = a.buildings.find((x) => x.id === q.id); if (!q.units) { const w = structuredClone(p); delete w.trees; const v = structuredClone(q); delete v.trees; for (const m of [v, w]) for (const f of m.faces) for (const z of f.zones) if (z.k === 'shop' && z.v[0] < 1.5) delete z.room; assert.deepEqual(v, w, q.id + ' untouched'); } else q.faces.forEach((f, i) => { for (const k of ['path', 'foot', 'signs', 'screens', 'parts']) assert.deepEqual(f[k], p.faces[i][k]); }); }
  const size = JSON.stringify(b).length - JSON.stringify(a).length; assert.ok(size < 12288, size + ' bytes');
  const one = (id) => raw().buildings.find((q) => q.id.endsWith('-' + id)), W = () => raw().wins, change = (f) => { const t = structuredClone(table); f(t); return t; }, un = (t, k) => t.units.find((q) => q.key === k);
  fails(() => apply(one('1314'), change((t) => { t.shut = []; }), W()), /1314 F3: an open door without a room/); fails(() => apply(one('1695'), change((t) => { t.split = []; }), W()), /1695 F0 nishimura: the front/); fails(() => apply(one('1695'), change((t) => { un(t, 'monja').doors[0].x = 25; }), W()), /does not lie in one front/);
  fails(() => apply(one('223'), change((t) => { un(t, 'tsutaya').doors[0].w = 2.6; }), W()), /hangs into the door|not lie/); fails(() => apply(one('1695'), change((t) => { un(t, 'monja').k = 'bank'; }), W()), /kind "bank"/); fails(() => apply(one('1695'), change((t) => { un(t, 'monja').doors[0].h = 4; }), W()), /higher than its front/); fails(() => apply(one('1314'), table), /list of windows/);
  const p = open(applyAll(raw(), table)); p[p.findIndex((q) => q.id.endsWith('-1695'))].units[1].k = 'x'; const q = rooms(p); assert.equal(q.length, 14); assert.match(q.errors[0], /1695-2: kind "x"/); assert.equal(new Set(q.map((r) => r.bit)).size, 14); assert.ok(!q.some((r) => r.id === '1695-2')); assert.equal(q[q.length - 1].bit, 14);
  ok(`the pack: fronts cut per tenant and at the ceiling, no open door without a room, signs and other buildings untouched, ${size} bytes more (limit 12288); wrong input stops with building and face`);
}
console.log(`all ${said.length} groups passed`);
