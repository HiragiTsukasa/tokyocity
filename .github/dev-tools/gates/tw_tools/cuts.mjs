import { make, geo, WT } from './hy.mjs';
const only = process.argv[2] ? process.argv[2].split(',') : null;
const { t, H, at } = await make();
let n = 0, none = 0, bad = 0, uneven = 0;
for (const p of WT.list) {
  if (only && !only.includes(p.name)) continue;
  const tl = await at(p.lat, p.lon, 1, 420), tw = H.of(tl); tw._graph();
  const N = tw.w.node, cls = (T, i) => T.w.deck[T.ends[i][0].d * 13 + 8];
  for (let i = 0; i < tw.nn; i++) if (N[i * 5 + 2] === 2) {
    n++;
    const q = tw._partner(i); if (q === undefined) continue; if (q === null) { none++; continue; }
    const back = q.tw._partner(q.k), a = tw._cut(i), b = q.tw._cut(q.k), g = Math.hypot(N[i * 5] - q.tw.w.node[q.k * 5], N[i * 5 + 1] - q.tw.w.node[q.k * 5 + 1]);
    if (!back || back.tw !== tw || back.k !== i) { uneven++; console.log(p.name, i, 'cls', cls(tw, i), 'partner', q.k, 'answers', back ? back.k : back, 'gap', g.toFixed(2), 'y', a.y.toFixed(2), b.y.toFixed(2), 'ends here', tw.ends[i].length, 'there', q.tw.ends[q.k].length); }
    if (Math.abs(a.y - b.y) > 0.005) { bad++; const A = tw._arm(i), B = q.tw._arm(q.k); console.log('  differs', p.name, i, a.y.toFixed(3), b.y.toFixed(3), 'gap', g.toFixed(2), 'arm', A.d.length, A.d.slice(0, 3).map(v => v.toFixed(1)).join('/'), A.g.slice(0, 3).map(v => v.toFixed(2)).join('/'), '| there', B.d.length, B.d.slice(0, 3).map(v => v.toFixed(1)).join('/'), B.g.slice(0, 3).map(v => v.toFixed(2)).join('/')); }
  }
}
console.log('border nodes', n, 'no partner', none, 'uneven', uneven, 'differ', bad);
