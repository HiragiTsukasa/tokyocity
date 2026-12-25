// How long does the main thread need to take over the records of a cell by structured clone? (pooled typed arrays, transferred)
import { rig, tileOf } from '../../fl/tools/nodeworld.mjs';
import { MessageChannel, receiveMessageOnPort } from 'worker_threads';
const R = await rig(), { K, KEYM } = R;
const PL = { tokyo: [35.681236, 139.767125], setagaya: [35.6464, 139.6533], okutama: [35.8092, 139.0962], shibuya: [35.6580, 139.7016] };
const DROP = new Set(['group', 'tw', 'demY', 'deckY', 'beyond', 'waysBy', 'over', 'cooked', 'railProbes', 'probes', 'deckProbes', 'meshes', 'bldMesh', 'opening', 'maybe', 'lat', 'beds', '_h', 'overMissing', 'places']);
function pack(root) {
  const seen = new Map(), arrs = [];
  let nObj = 0, nProp = 0;
  const walk = (v) => {
    if (v === null || typeof v !== 'object') { if (typeof v === 'function') throw new Error('function'); return v; }
    if (seen.has(v)) return seen.get(v);
    if (ArrayBuffer.isView(v)) { const h = { a: v }; arrs.push(h); seen.set(v, h); return h; }
    if (Array.isArray(v)) { const o = new Array(v.length); seen.set(v, o); for (let i = 0; i < v.length; i++) o[i] = walk(v[i]); nObj++; return o; }
    if (v instanceof Map) { const o = new Map(); seen.set(v, o); for (const [k, q] of v) o.set(walk(k), walk(q)); nObj++; return o; }
    const o = {}; seen.set(v, o); nObj++;
    for (const k in v) { if (typeof v[k] === 'function') continue; o[k] = walk(v[k]); nProp++; }
    return o;
  };
  const out = walk(root);
  // pools
  const size = new Map(); for (const h of arrs) { const C = h.a.constructor; size.set(C, (size.get(C) || 0) + h.a.length); }
  const pool = new Map(), at = new Map(); for (const [C, n] of size) { pool.set(C, new C(n)); at.set(C, 0); }
  const views = new Map(); for (const h of arrs) { const C = h.a.constructor, p = pool.get(C), o = at.get(C); p.set(h.a, o); views.set(h, p.subarray(o, o + h.a.length)); at.set(C, o + h.a.length); }
  const done = new Set(), fix = (v) => { if (v === null || typeof v !== 'object' || ArrayBuffer.isView(v) || done.has(v)) return; done.add(v); if (Array.isArray(v)) { for (let i = 0; i < v.length; i++) if (views.has(v[i])) v[i] = views.get(v[i]); else fix(v[i]); } else if (v instanceof Map) { for (const [k, q] of v) if (views.has(q)) v.set(k, views.get(q)); else fix(q); } else for (const k in v) if (views.has(v[k])) v[k] = views.get(v[k]); else fix(v[k]); };
  fix(out);
  return { out, transfer: [...pool.values()].map((p) => p.buffer), nObj, nProp, nArr: arrs.length, bytes: [...pool.values()].reduce((s, p) => s + p.byteLength, 0) };
}
for (const nm of process.argv.slice(2)) {
  const p = PL[nm], t = tileOf(p[0], p[1]);
  const { W } = await R.build(t.tx, t.ty, { cells: (cx, cy) => Math.abs(cx - t.cx) <= 1 && Math.abs(cy - t.cy) <= 1 });
  const { port1, port2 } = new MessageChannel();
  for (let rep = 0; rep < 6; rep++) { let tot = 0, max = 0, line = [];
    for (const c of W.cells.values()) {
      const rec = {}; for (const k in c) if (!DROP.has(k) && typeof c[k] !== 'function') rec[k] = c[k];
      const q0 = performance.now(), P = pack(rec), q1 = performance.now();
      port1.postMessage(P.out, P.transfer); const q2 = performance.now(); const r = receiveMessageOnPort(port2); const q3 = performance.now();
      if (!r) throw new Error('nothing'); tot += q3 - q2; max = Math.max(max, q3 - q2);
      line.push(`${c.buildings.length}b/${c.roads.length}r obj ${P.nObj} prop ${P.nProp} arr ${P.nArr} ${(P.bytes / 1024) | 0}KB pack ${(q1 - q0).toFixed(1)} post ${(q2 - q1).toFixed(1)} take ${(q3 - q2).toFixed(1)}`);
    }
    if (rep === 5) { console.log(nm); console.log(line.join('\n')); console.log('mean take', (tot / W.cells.size).toFixed(2), 'max', max.toFixed(2)); } }
}
process.exit(0);
