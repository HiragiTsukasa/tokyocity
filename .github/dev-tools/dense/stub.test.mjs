// stub.test.mjs: does what the files of the dressed buildings hand each other keep its form? (node only)
//   DENSE_DUMP=<dump.json> DENSE_PACK=<pack.json> node .github/dev-tools/dense/stub.test.mjs
import fs from 'node:fs';
import assert from 'node:assert/strict';
import { tiles } from './walls.mjs';
import { open, match, collect, make, buffers, BST, TEXELS, SMALL_N } from '../../../js/densemake.js';

const area = (P, n) => { let s = 0; for (let f = 0; f < n; f++) { const o = f * 9, u = [0, 1, 2].map((c) => P[o + 3 + c] - P[o + c]), v = [0, 1, 2].map((c) => P[o + 6 + c] - P[o + c]); s += Math.hypot(u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]) / 2; } return s; };
const recs = open(JSON.parse(fs.readFileSync(process.env.DENSE_PACK, 'utf8')));
let found = 0;
for (const t of tiles().values()) {
  const at = match(t.bld, recs), mine = recs.filter((r, k) => at[k] >= 0), want = new Int16Array(t.bld.length / BST).fill(-1);
  let q = 0; for (const i of at) if (i >= 0) want[i] = q++;
  if (!mine.length) continue;
  found += mine.length;
  const W = collect(t.parts, want), before = area(W.pos, W.n);
  t.parts.forEach((p, k) => { if (W.keep[k]) assert.equal(W.keep[k].length + W.gone[k].length, (p.index || p.bid).length, 'no triangle lost'); });
  const R = structuredClone(make({ ox: t.ox, oz: t.oz, n: W.n, pos: W.pos, own: W.own, recs: mine, low: false, px: [2048, 1024] })), B = R.body, T = R.table;
  assert.equal(B.pos.length, B.n * 3); assert.equal(B.nrm.length, B.n * 3); assert.equal(B.uv.length, B.n * 2); assert.equal(B.zone.length, B.n); assert.equal(B.own.length, B.n);
  assert.equal(T.w, TEXELS); assert.equal(T.data.length, T.w * T.h * 4); assert.ok(B.zone.every((z) => z < T.h)); assert.ok(B.own.every((k) => k < mine.length));
  assert.equal(R.small.data.length, R.small.n * SMALL_N); assert.ok(buffers(R).size >= 6);
  for (const a of [B.pos, B.uv, T.data, R.small.data]) assert.ok(a.every(Number.isFinite));
  console.log(t.key, mine.map((r) => r.id).join(' '), 'wall triangles', W.n, 'area', before.toFixed(0));
}
assert.equal(found, recs.length, 'every building of the pack found once');
console.log('ok:', found, 'buildings');
