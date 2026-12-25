// tile worker CPU per tile at the review places: previous stage against now (thread CPU time, median of 5)
const TW = require('/tmp/claude-0/s/543019230490/scratchpad/ts/tools/tw.js'), PL = require('./places.js');
const S = '/tmp/claude-0/s/543019230490/scratchpad/rp';
const A = TW.load({ root: S + '/base' }), B = TW.load({ root: S + '/cur' });
const t = (lon, lat) => { const n = 2 ** 14, x = (lon + 180) / 360 * n, r = lat * Math.PI / 180, y = (1 - Math.log(Math.tan(r) + 1 / Math.cos(r)) / Math.PI) / 2 * n; return [Math.floor(x), Math.floor(y)]; };
const cpu = () => { const u = process.cpuUsage(); return (u.user + u.system) / 1000; };
const med = (a) => a.sort((x, y) => x - y)[a.length >> 1];
const names = ['tokyo', 'ginza', 'shibuya', 'ochanomizu', 'setagaya', 'hachioji', 'takao', 'okutama'];
for (const n of names) { const [la, lo] = PL[n], [x, y] = t(lo, la); try { A.tile(x, y); B.tile(x, y); } catch (e) { console.log(n, 'ERR', e.message); } }
let sa = 0, sb = 0, c = 0;
for (const n of names) {
  const [la, lo] = PL[n], [x, y] = t(lo, la); const ra = [], rb = []; let oa, ob;
  try { for (let i = 0; i < 5; i++) { let t0 = cpu(); oa = A.tile(x, y); ra.push(cpu() - t0); t0 = cpu(); ob = B.tile(x, y); rb.push(cpu() - t0); } } catch (e) { console.log(n, 'ERR', e.message); continue; }
  const sz = (o) => { let s = 0; for (const k in o) if (ArrayBuffer.isView(o[k])) s += o[k].byteLength; return s / 1024; };
  const a = med(ra), b = med(rb); sa += a; sb += b; c++;
  console.log(n.padEnd(11), x + '/' + y, 'before', a.toFixed(0) + ' ms', 'now', b.toFixed(0) + ' ms', '(' + ((b / a - 1) * 100).toFixed(0) + ' %)', 'per cell now', (b / 64).toFixed(1) + ' ms', 'KB', sz(oa).toFixed(0), '->', sz(ob).toFixed(0));
}
console.log('mean', (sa / c).toFixed(0), '->', (sb / c).toFixed(0));
