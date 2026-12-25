// crossings of tracks and ways where one of them is a bridge: how many are at grade, how many pass over each other
import { make, WT } from './hy.mjs';
const only = (process.argv[2] || '').split(',').filter(Boolean), K = 8;
const list = WT.list.filter((p) => !only.length || only.includes(p.name));
let T = { cross: 0, apart: 0, up: 0, plates: 0, platesCond: 0, fences: 0, fencesCond: 0, guards: 0, guardsCond: 0 };
for (const p of list) {
  const { t, H, at } = await make();
  const tile = await at(p.lat, p.lon, 0), d = tile.data, tw = H.of(tile), X = d.water.cross, n = X.length / 6;
  const dis = new Set(); for (let i = 0; i < n; i++) { if (X[i * 6 + 2] >= 0) dis.add(X[i * 6 + 2]); if (X[i * 6 + 4] >= 0) dis.add(X[i * 6 + 4]); }
  for (const _ of tw.prepare([...dis])) ;
  let ap = 0, up = 0; const at0 = [];
  for (let i = 0; i < n; i++) { const c = tw.crossing(i); if (c.apart) ap++; else { if (c.up) up++; if (at0.length < 6) at0.push([X[i * 6].toFixed(0), X[i * 6 + 1].toFixed(0), X[i*6+2], X[i*6+4], c.up].join(':')); } }
  let pl = 0, plc = 0, f = 0, fc = 0, g = 0, gc = 0;
  for (let c = 0; c < K * K; c++) {
    const ls = (k) => d.nums.subarray(d.idx[(c * d.kinds + k) * 2], d.idx[(c * d.kinds + k) * 2] + d.idx[(c * d.kinds + k) * 2 + 1]);
    let a = ls(13); for (let i = 0; i < a.length; i += 8) { pl++; if (a[i + 7] >= 0) plc++; }
    a = ls(12); for (let i = 0; i < a.length; i += 5) { f++; if (a[i + 4]) fc++; }
    a = ls(14); for (let i = 0; i < a.length; i += 5) { g++; if (a[i + 4]) gc++; }
  }
  T.cross += n; T.apart += ap; T.up += up; T.plates += pl; T.platesCond += plc; T.fences += f; T.fencesCond += fc; T.guards += g; T.guardsCond += gc;
  if (n) console.log(p.name.padEnd(22), 'cross', n, 'apart', ap, 'at grade', n - ap, 'up', up, '| plates', pl, plc, 'fences', f, fc, 'guards', g, gc, at0.join(' '));
}
console.log(T);
