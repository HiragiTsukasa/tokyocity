// time and result size of processTile over dense tiles, two checkouts in turn: node wtime.cjs base new
const T = require('/tmp/claude-0/s/543019230490/scratchpad/ts/tools/tw.js'), S = '/tmp/claude-0/s/543019230490/scratchpad/';
const A = T.load({ root: S + 'fm/base' }), B = T.load({ root: S + 'wt/fix-models' });
const xy = (la, lo) => { const n = 16384, r = la * Math.PI / 180; return [Math.floor((lo + 180) / 360 * n), Math.floor((1 - Math.log(Math.tan(r) + 1 / Math.cos(r)) / Math.PI) / 2 * n)]; };
const L = [['shinjuku', 35.690, 139.7005], ['asakusa', 35.7147, 139.7967], ['setagaya', 35.645, 139.655], ['jiyugaoka', 35.607, 139.669], ['nishiarai', 35.777, 139.79], ['palace', 35.6815, 139.752], ['takao', 35.6325, 139.27], ['okutama', 35.8095, 139.0967]];
const med = (v) => v.sort((a, b) => a - b)[v.length >> 1]; let sa = 0, sb = 0;
for (const [n, la, lo] of L) { const [x, y] = xy(la, lo); const ta = [], tb = []; let ra, rb; for (let k = 0; k < 9; k++) { let t = performance.now(); ra = A.tile(x, y); ta.push(performance.now() - t); t = performance.now(); rb = B.tile(x, y); tb.push(performance.now() - t); }
  const cnt = (api, r) => { let c = 0, e = 0, h = 0; for (const cell of api.unpack(r)) for (const b of cell.buildings) { c++; if (b.estimated) e++; h += b.h; } return c + ' buildings, ' + e + ' guessed, mean h ' + (h / c).toFixed(1); };
  sa += med(ta); sb += med(tb); console.log(n.padEnd(10), 'base', med(ta).toFixed(1), 'ms new', med(tb).toFixed(1), 'ms |', cnt(A, ra), '|', cnt(B, rb)); }
console.log('sum', sa.toFixed(0), '→', sb.toFixed(0), 'ms');
