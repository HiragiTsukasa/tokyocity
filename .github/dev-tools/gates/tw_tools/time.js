// worker time per tile on the water tiles: HEAD against the working copy
const TW = require('/tmp/claude-0/s/543019230490/scratchpad/ts/tools/tw.js'), { list } = require('./watertiles.js');
const A = TW.load({ root: '/tmp/claude-0/s/543019230490/scratchpad/tw/head' }), B = TW.load({});
let a = 0, b = 0, sa = 0, sb = 0;
for (const t of list.slice(0, 10)) { A.tile(t.tx, t.ty); B.tile(t.tx, t.ty); }
for (const t of list) {
  let t0 = performance.now(); const x = A.tile(t.tx, t.ty); a += performance.now() - t0;
  t0 = performance.now(); const y = B.tile(t.tx, t.ty); b += performance.now() - t0;
  sa += x.nums.byteLength + x.coords.byteLength + x.elevY.byteLength; sb += y.nums.byteLength + y.coords.byteLength + y.elevY.byteLength;
}
console.log('HEAD', (a / list.length).toFixed(1), 'ms/tile, now', (b / list.length).toFixed(1), 'ms/tile; KB per tile', (sa / list.length / 1024).toFixed(0), (sb / list.length / 1024).toFixed(0));
