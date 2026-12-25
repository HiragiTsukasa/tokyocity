// the cost of one building at a time (smallest of 5 runs, so that other programs on the machine do not count): ROOT=… node step1.mjs place[,place]
import { bench } from './pbench.mjs';
import { PL } from './places.mjs';
const best = (f, n = 5) => { let m = 1e9; for (let k = 0; k < n; k++) { const t = performance.now(); f(); m = Math.min(m, performance.now() - t); } return m; };
for (const name of process.argv[2].split(',')) { const [lat, lon] = PL[name], B = await bench({ lat, lon, R: 420 }), pl = B.pl, R = { survey: [], levels: [], cut: [], compile: [], line: [], ways: [], skirt: [], mark: [], standing: [] };
  for (const t of pl._shown) { const n = t.bld.length / 12; let ways = null; R.ways.push([best(() => { ways = pl._ways(t); }), t.key]);
    R.standing.push([best(() => { for (let i = 0; i < n; i++) pl._standing(t, i); }), t.key + ' ' + n]);
    // as it is while the map comes in: opened buildings are closed first
    for (let i = 0; i < n; i++) { const C0 = t.cut && t.cut.get(i); if (t.bld[i * 12 + 4] < 2) continue;
      if (C0) pl._close(t, i, C0);
      const ms = best(() => { pl._survey(t, i, ways, true); }); R.survey.push([ms, t.key + '#' + i, t.bld[i * 12 + 9]]);
      if (C0) { const C = pl._survey(t, i, ways, true); if (C) { const d = t.hm.data; for (const q of C.cells) { t.open[q]++; d[q] &= 32767; } t.cut.set(i, C); R.levels.push([best(() => pl._levels(t, i, C)), t.key + '#' + i]); if (C.plan) R.cut.push([best(() => { C.res = null; pl._cut(t, i, C); }), t.key + '#' + i]); else pl._raise(t, i, C); } } }
    if (t.cut && t.cut.size) { R.compile.push([best(() => pl._compile(t), 3), t.key]); R.line.push([best(() => pl._line(t), 3), t.key]); R.skirt.push([best(() => pl._skirt(t), 3), t.key]); R.mark.push([best(() => pl._markCells(t.hm), 3), t.key]); } }
  console.log('==', name, 'tiles', pl._shown.length); for (const k in R) { const L = R[k].sort((a, b) => b[0] - a[0]); if (L.length) console.log('  ', k.padEnd(8), 'n', L.length, 'sum', L.reduce((s, v) => s + v[0], 0).toFixed(1), 'ms, largest', L.slice(0, 5).map((v) => v[0].toFixed(1) + ' (' + v.slice(1).join(' ') + ')').join('  ')); } }
process.exit(0);
