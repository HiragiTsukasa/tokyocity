// test-make.mjs: js/densemake.js on the real walls of the buildings of a pack (node only).
//   DENSE_DUMP=<dump.json> [DENSE_PACK=<pack.json>] node .github/dev-tools/dense/test-make.mjs
// DENSE_PACK: default the published one, data/dense/16_58199_25811.json. The faces are compared with block-shibuya.json beside this file.
import fs from 'node:fs';
import assert from 'node:assert/strict';
import { tiles } from './walls.mjs';
import * as D from '../../../js/densemake.js';

const here = new URL('.', import.meta.url), read = (f) => JSON.parse(fs.readFileSync(f, 'utf8'));
const pack = read(process.env.DENSE_PACK || new URL('../../../data/dense/16_58199_25811.json', here)), block = read(new URL('block-shibuya.json', here));
const recs = D.open(pack), key = (P, o) => P[o] + ' ' + P[o + 1] + ' ' + P[o + 2];
const cross = (P, a, b, c) => { const u = [0, 1, 2].map((i) => P[b + i] - P[a + i]), v = [0, 1, 2].map((i) => P[c + i] - P[a + i]); return [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]]; };
const area = (P, n) => { let s = 0; for (let f = 0; f < n; f++) s += Math.hypot(...cross(P, f * 9, f * 9 + 3, f * 9 + 6)) / 2; return s; };
const near = (a, b, d, what) => assert.ok(Math.abs(a - b) <= d, `${what}: ${a} against ${b}`);
/** Is point p strictly inside the side a → b (0.02 mm)? */
const inside = (p, a, b) => { const d = b.map((x, i) => x - a[i]), l2 = d[0] ** 2 + d[1] ** 2 + d[2] ** 2, t = d.reduce((s, x, i) => s + x * (p[i] - a[i]), 0) / l2, l = Math.sqrt(l2); return t * l > 4e-3 && (1 - t) * l > 4e-3 && Math.hypot(...d.map((x, i) => a[i] + x * t - p[i])) < 2e-5; };
let found = 0, tests = 0;
const ok = (what) => { tests++; console.log('  ok  ' + what); };

for (const path of [undefined, [], [[0, 0]], [[0, 0], [null, 1]], [[1, 1], [1, 1]]]) assert.deepEqual(D.open({ ...pack, buildings: pack.buildings.map((r, i) => (i ? r : { ...r, faces: [{ ...r.faces[0], path }, ...r.faces.slice(1)] })) }).map((r) => r.id), recs.slice(1).map((r) => r.id));
ok('a record with a face that cannot be placed is left out, the others stay');
for (const t of tiles().values()) {
  const at = D.match(t.bld, recs), mine = recs.filter((r, k) => at[k] >= 0), want = new Int16Array(t.bld.length / D.BST).fill(-1);
  if (!mine.length) continue;
  let q = 0; for (const i of at) if (i >= 0) want[i] = q++;
  found += mine.length;
  recs.forEach((r, k) => { if (at[k] >= 0) { const b = block.buildings.find((x) => x.id === r.id); assert.equal(at[k], b.number, r.id + ': the right building of the tile'); } });
  console.log(t.key + ': ' + mine.map((r) => r.id).join(' ')); ok('each record finds its own building');
  // 2 m off on one side, or 2.5 m higher: refused
  for (const j of [0, 1, 2, 3]) assert.ok(D.match(t.bld, mine.map((r) => ({ ...r, box: r.box.map((x, i) => (i === j ? x + 2 : x)) }))).every((i) => i === -1), 'a box 2 m off is refused');
  assert.ok(D.match(t.bld, mine.map((r) => ({ ...r, h: r.h + 2.5 }))).every((i) => i === -1)); ok('a box 2 m off, a height 2.5 m off: refused');

  const W = D.collect(t.parts, want);
  t.parts.forEach((p, k) => { if (W.keep[k]) assert.equal(W.keep[k].length + W.gone[k].length, (p.index || p.bid).length); }); ok('no triangle lost or doubled when the walls are taken out (' + W.n + ')');
  // the walls are not where the record says: named, and the others can be made without it
  const all = { ox: t.ox, oz: t.oz, n: W.n, pos: W.pos, own: W.own, recs: mine, low: true }, part = mine.map((r, k) => D.found(Array.from(W.own).flatMap((o, f) => (o === k ? [W.pos.subarray(f * 9, f * 9 + 9)] : [])), D.facesOf(r, t.ox, t.oz)));
  console.log('      described wall that is there: ' + part.map((x) => x.toFixed(2)).join(' '));
  mine.forEach((r, k) => { for (const faces of [[], r.faces.map((f) => ({ ...f, path: f.path.map((p) => [p[0] + 40, p[1]]) }))]) assert.deepEqual(D.make({ ...all, recs: mine.map((q, i) => (i === k ? { ...q, faces } : q)) }), { bad: [k] }); });
  ok('faces 40 m away, or none: the building is named');
  for (const low of [false, true]) {
    const job = { ox: t.ox, oz: t.oz, n: W.n, pos: W.pos, own: W.own, recs: mine, low, px: low ? [1024, 1024] : [2048, 1024] }, t0 = performance.now(), R = D.make(job), ms = performance.now() - t0, B = R.body, T = R.table;
    // the walls come first for each building; what follows belongs to its parts
    const bare = D.make({ ...job, recs: mine.map((r) => ({ ...r, faces: r.faces.map((f) => ({ ...f, parts: [], signs: [], screens: [] })), roof: [], sheds: [], ring: [] })) }).body;
    const whole = D.make({ ...job, recs: mine.map((r) => ({ ...r, rest: {}, faces: r.faces.map((f) => ({ ...f, zones: [], parts: [], signs: [], screens: [] })), roof: [], sheds: [], ring: [] })) }).body;
    mine.forEach((r, k) => {
      const part = (P, own) => { const o = []; for (let f = 0; f < own.length; f++) if (own[f] === k) for (let i = 0; i < 9; i++) o.push(P[f * 9 + i]); return o; };
      const own3 = (b) => Array.from({ length: b.n / 3 }, (_, f) => b.own[f * 3]);
      const I = part(W.pos, W.own), O = part(bare.pos, own3(bare)), a = area(I, I.length / 9), b = area(O, O.length / 9);
      near(b / a, 1, 1e-3, r.id + ' wall area');
      // each triangle keeps its own area: nothing lost here and doubled there. A piece belongs to the triangle of the input that holds its middle and faces the same way
      if (!low) console.log(`      ${r.id}: ${a.toFixed(1)} m2 before, ${b.toFixed(1)} after, ${I.length / 9} → ${O.length / 9} triangles`);
      if (low) return;
      // shared points: along every side of the input that two triangles share, both sides of it have the same points; and no corner lies inside a side
      const pts = new Map(), grid = new Map(), cell = (x, y, z) => Math.floor(x / 2) + ' ' + Math.floor(y / 2) + ' ' + Math.floor(z / 2);
      for (let o = 0; o < O.length; o += 3) pts.set(key(O, o), [O[o], O[o + 1], O[o + 2]]);
      for (const p of pts.values()) { const c = cell(...p); if (!grid.has(c)) grid.set(c, []); grid.get(c).push(p); }
      const old = new Set(); for (let o = 0; o < I.length; o += 3) old.add(key(I, o));
      let gaps = 0, before = 0;
      // which triangles of the input a piece can come from (the model has walls lying in one another: then there are several, and nothing can be said)
      const from = new Map(), nI = Array.from({ length: I.length / 9 }, (_, f) => D.normal(I.slice(f * 9, f * 9 + 9)));
      const owners = (f) => { if (from.has(f)) return from.get(f); const n = D.normal(O.slice(f * 9, f * 9 + 9)), out = []; from.set(f, out); if (n) nI.forEach((m, i) => { if (!m || n[0] * m[0] + n[1] * m[1] + n[2] * m[2] < 0.9999) return; for (let c = 0; c < 9; c += 3) { const p = [0, 1, 2].map((x) => O[f * 9 + c + x]); if (Math.abs([0, 1, 2].reduce((s, x) => s + (p[x] - I[i * 9 + x]) * m[x], 0)) > 3e-3) return; for (let e = 0; e < 3; e++) { const A = i * 9 + e * 3, B = i * 9 + (e + 1) % 3 * 3, E = [0, 1, 2].map((x) => I[B + x] - I[A + x]), q = p.map((v, x) => v - I[A + x]), k = [E[1] * q[2] - E[2] * q[1], E[2] * q[0] - E[0] * q[2], E[0] * q[1] - E[1] * q[0]]; if (k.reduce((s, v, x) => s + v * m[x], 0) < -3e-3 * Math.hypot(...E)) return; } } out.push(i); }); return out; };
      const corners = new Map(); for (let f = 0; f < O.length / 9; f++) for (let c = 0; c < 9; c += 3) { const h = key(O, f * 9 + c); if (!corners.has(h)) corners.set(h, []); corners.get(h).push(f); }
      const keysI = nI.map((_, i) => [0, 3, 6].map((c) => key(I, i * 9 + c))), touch = (i, j) => i === j || keysI[i].filter((x) => keysI[j].includes(x)).length > 1;
      const rim = (p, i) => [0, 1, 2].some((e) => inside(p, I.slice(i * 9 + e * 3, i * 9 + e * 3 + 3), I.slice(i * 9 + (e + 1) % 3 * 3, i * 9 + (e + 1) % 3 * 3 + 3)));
      const look = (P) => { const hits = []; for (let f = 0; f < P.length; f += 9) for (let e = 0; e < 3; e++) {
        const a = Array.from(P.slice(f + e * 3, f + e * 3 + 3)), b = Array.from(P.slice(f + (e + 1) % 3 * 3, f + (e + 1) % 3 * 3 + 3)), lo = a.map((x, i) => Math.floor((Math.min(x, b[i]) - 1e-3) / 2)), hi = a.map((x, i) => Math.floor((Math.max(x, b[i]) + 1e-3) / 2));
        for (let x = lo[0]; x <= hi[0]; x++) for (let y = lo[1]; y <= hi[1]; y++) for (let z = lo[2]; z <= hi[2]; z++) for (const p of grid.get(x + ' ' + y + ' ' + z) || []) if (inside(p, a, b)) {
          const A = owners(f / 9), B = corners.get(p.join(' ')).map(owners);
          hits.push([p, a, b, A.length !== 1 || !B.some((o) => o.length === 1 && (o[0] === A[0] || touch(o[0], A[0]) && rim(p, A[0])))]);
        }
      } return hits; };
      // points of the city model's own that lie in a side of a neighbour are there before: only new ones count, unless they lie on such an old seam
      const sides = new Map(); for (let f = 0; f < I.length; f += 9) for (let e = 0; e < 3; e++) { const x = key(I, f + e * 3), y = key(I, f + (e + 1) % 3 * 3), s = x < y ? x + '|' + y : y + '|' + x; sides.set(s, (sides.get(s) || 0) + 1); }
      const seam = [...sides].filter(([, n]) => n === 1).map(([s]) => s.split('|').map((x) => x.split(' ').map(Number)));
      for (const [p, a, b, other] of look(O)) { if (other || old.has(p.join(' ')) || seam.some(([x, y]) => inside(p, x, y))) before++; else { gaps++; if (gaps < 4) console.log("      gap", p, a, b); } }
      assert.equal(gaps, 0, r.id + ': points in the side of a neighbour');
      if (before) console.log(`      (${before} places where the city model's own triangles do not share their corners or lie in one another)`);
    });
    if (!low) ok('wall area before = after within 0.1 %; every cut point is used by both neighbours');
    // u runs to the right as seen from outside, v up, triangles counter-clockwise, normals as the corners say
    for (let f = 0; f < B.n; f += 3) {
      const P = B.pos, o = f * 3, n = cross(P, o, o + 3, o + 6), l = Math.hypot(...n), N = [0, 1, 2].map((i) => B.nrm[o + i] / 127);
      if (l < 1e-6) continue;
      assert.ok((n[0] * N[0] + n[1] * N[1] + n[2] * N[2]) / l > 0.97, 'normal of triangle ' + f / 3);
      if (Math.abs(N[1]) > 0.3) continue;
      const h = Math.hypot(N[0], N[2]), R = [N[2] / h, 0, -N[0] / h];
      for (let e = 0; e < 3; e++) { const a = f + e, b = f + (e + 1) % 3, du = B.uv[b * 2] - B.uv[a * 2], dv = B.uv[b * 2 + 1] - B.uv[a * 2 + 1], d = [0, 1, 2].map((i) => P[b * 3 + i] - P[a * 3 + i]), len = Math.hypot(...d); near(du, d[0] * R[0] + d[2] * R[2], 0.03 + len * 0.22, 'u to the right'); near(dv, d[1], 0.02, 'v up'); }
    }
    ok(`${low ? 'low' : 'full'}: u to the right and v up as seen from outside, normals (${B.n / 3} triangles, ${T.h} rows, ${R.small.n} small parts, ${R.boards ? R.boards.n / 4 : 0} board pieces, letters ${R.plan ? R.plan.w + '×' + R.plan.h + ' ' + R.plan.items.length + ' items' : '-'}, ${ms.toFixed(0)} ms)`);
    if (R.boards) {
      const b = R.boards;
      for (let i = 0; i < b.n; i += 4) { const n = cross(b.pos, i * 3, i * 3 + 3, i * 3 + 6), l = Math.hypot(...n); assert.ok([0, 1, 2].reduce((s, c) => s + n[c] * b.nrm[i * 3 + c], 0) / l / 127 > 0.99, 'front of board ' + i / 4); for (let c = i; c < i + 4; c++) { assert.ok(b.at[c * 4] >= -1e-4 && b.at[c * 4] <= b.at[c * 4 + 2] + 1e-3 && b.uv[c * 2] >= 0 && b.uv[c * 2] <= 1 && b.uv[c * 2 + 1] >= 0 && b.uv[c * 2 + 1] <= 1); } }
      if (R.plan) R.plan.items.forEach((x, i) => { assert.ok(x.x >= 0 && x.x + x.w <= R.plan.w && x.y + x.h <= R.plan.h && !(x.x < 4 && x.y < 4) && x.w % 4 === 0 && x.h % 4 === 0); R.plan.items.forEach((y, j) => assert.ok(j <= i || x.x + x.w + 4 <= y.x || y.x + y.w + 4 <= x.x || x.y + x.h + 4 <= y.y || y.y + y.h + 4 <= x.y, 'items apart')); });
      ok('boards look outward, their letters lie apart in the picture');
    }
    if (low) { near(area(B.pos, B.n / 3) >= area(bare.pos, bare.n / 3) - 1 ? 1 : 0, 1, 0, 'walls whole'); continue; }
    // the faces: width, foot and top as in the inventory, from the triangles that were put on them (whole, before cutting); steps 0.4 m and more behind the plane belong to the face too, but the inventory does not measure them with it
    const V = D.table(mine), rowOf = new Map(); // row → [k, face]
    mine.forEach((r, k) => {
      const F = D.facesOf(r, t.ox, t.oz), inv = block.buildings.find((x) => x.id === r.id), lim = r.faces.map(() => [1e9, -1e9, 1e9, -1e9, 0]);
      for (let f = 0; f < W.n; f++) if (W.own[f] === k) { const P = W.pos.subarray(f * 9, f * 9 + 9), a = D.faceOf(P, F); if (!a) continue; const s = F[a.face].seg[a.seg], L = lim[a.face]; let off = 0; for (let c = 0; c < 9; c += 3) off = Math.max(off, Math.abs((P[c] - s.ax) * s.nx + (P[c + 2] - s.az) * s.nz)); if (off < 0.4) for (let c = 0; c < 9; c += 3) { const u = D.along(s, P[c], P[c + 2]); L[0] = Math.min(L[0], u); L[1] = Math.max(L[1], u); L[2] = Math.min(L[2], P[c + 1]); L[3] = Math.max(L[3], P[c + 1]); } L[4] += area(P, 1); }
      let n = 0;
      r.faces.forEach((f, i) => { const g = inv.faces.find((x) => x.path.every((p, j) => Math.hypot(p[0] - r.at[0] - f.path[j][0], p[1] - r.at[1] - f.path[j][1]) < 0.02)); if (!g) return; const L = lim[i]; n++;
        assert.ok(L[4] > 0.9 * g.area, `${r.id} ${g.id}: ${L[4].toFixed(0)} of ${g.area} m2 on it`); assert.ok(L[0] < 0.65 && L[1] > g.w - 0.65 && Math.abs(L[2] - g.v[0]) < 0.3 && Math.abs(L[3] - g.v[1]) < 0.3 || L[4] < 60, `${r.id} ${g.id}: ${L.map((x) => x.toFixed(2))} against ${g.w} ${g.v}`); if (g.area >= 60) { near(F[i].len, g.w, 0.03, 'width'); } });
      console.log(`      ${r.id}: ${n} faces as wide and high as the inventory says`);
    });
    ok('faces');
    // the table read back
    const units = new Set();
    const w = T.w * 4, X = (r, x, c) => T.data[r * w + x * 4 + c], close = (a, b) => Math.abs(a - b) < 2e-3 * Math.max(1, Math.abs(b));
    mine.forEach((r, k) => r.faces.forEach((f, i) => f.zones.forEach((z, j) => {
      const R0 = V.zone[k][i][j], e = [[0, 0, D.ZONE[z.k]], [0, 1, D.MAT[(z.mat || { m: 'plain' }).m]], [0, 2, z.x[0]], [0, 3, z.v[0]], [9, 0, z.x[1]], [9, 1, z.v[1]], [1, 0, (z.x[1] - z.x[0]) / Math.max(1, z.cols || 1)], [1, 1, (z.v[1] - z.v[0]) / Math.max(1, z.rows || 1)], [9, 3, z.src], [4, 0, D.rgb(z.mat && z.mat.c)[0]]];
      if (z.win) e.push([1, 2, z.win.w[0]], [1, 3, z.win.w[1]], [2, 0, z.win.sill], [2, 1, z.win.deep], [7, 2, D.rgb(z.win.tint)[2]], ...(z.u == null ? [[4, 3, z.room == null ? -1 : z.room]] : []), [2, 3, z.win.panes[0] + z.win.panes[1] / 16]);
      if (z.u != null) { const q = X(R0, 4, 3); assert.equal(q % 32, z.room == null ? 9 : z.room); units.add(q >> 5); assert.ok(q >= 32); }      // (a front with a room behind it: the room's number + 1 on top)
      for (const [x, c, v] of e) assert.ok(close(X(R0, x, c), v), `${r.id} face ${i} zone ${j} texel ${x}.${c}: ${X(R0, x, c)} ≠ ${v}`);
    })));
    assert.equal(units.size, mine.reduce((n, r) => n + (r.units || []).length, 0));
    let doors = 0;
    mine.forEach((r, k) => r.faces.forEach((f, i) => (f.doors || []).forEach((d) => {
      const hit = f.zones.some((z, j) => { const R0 = V.zone[k][i][j]; for (let n = 0; n < X(R0, 8, 1); n++) { const q = X(R0, 8, 0) + n; if (close(X(q, 0, 0), d.x) && close(X(q, 0, 2), d.w) && close(X(q, 0, 3), d.h) && X(q, 1, 0) === D.DOOR[d.k]) return true; } return false; });
      assert.ok(hit, `${r.id} face ${i}: door at ${d.x}`); doors++;
    })));
    ok('the table reads back as the record (' + doors + ' doors)');
  }
}
assert.equal(found, recs.length, 'every building of the pack found once');
console.log(`all ${tests} tests passed: ${found} buildings`);
