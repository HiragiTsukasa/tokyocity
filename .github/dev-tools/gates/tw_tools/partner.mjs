import { make, geo, WT } from './hy.mjs';
const { t, H, tile } = await make();
const hist = {}; let shown = 0, one = 0;
for (const p of WT.list.slice(0, 60)) {
  const [tx, ty] = WT.tileOf(p.lat, p.lon); for (const [a, b] of [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]]) tile(tx + a, ty + b);
  const tl = tile(tx, ty), tw = H.of(tl), N = tl.data.water.node; tw._graph();
  for (let i = 0; i < tw.nn; i++) if (N[i * 5 + 2] === 2) {
    const x = N[i * 5], z = N[i * 5 + 1], sx = Math.abs(x - tw.x0) < 1e-3 ? -1 : Math.abs(x - tw.x1) < 1e-3 ? 1 : 0, sz = Math.abs(z - tw.z0) < 1e-3 ? -1 : Math.abs(z - tw.z1) < 1e-3 ? 1 : 0, nt = H.at(tx + sx, ty + sz); if (!nt) continue; nt._graph();
    let e = 1e9, f = -1; for (let j = 0; j < nt.nn; j++) { if (!nt.ends[j].length) continue; const d = Math.hypot(nt.w.node[j * 5] - x, nt.w.node[j * 5 + 1] - z); if (d < e) { e = d; f = j; } }
    const E = tw.ends[i], F = f >= 0 ? nt.ends[f] : [], b = e < 0.05 ? '<0.05' : e < 0.12 ? '<0.12' : e < 0.3 ? '<0.3' : e < 0.6 ? '<0.6' : e < 1.2 ? '<1.2' : e < 3 ? '<3' : e < 10 ? '<10' : 'far'; hist[b] = (hist[b] || 0) + 1;
    if (e >= 0.12 && shown++ < 30) { const D = tw.w.deck, d = E[0].d, c = tw.cum[d]; let r = ''; // is there a road of the neighbour crossing the border there at all?
      let near = 1e9, nr = null; for (const R of nt.data.dbg.roads) { for (let k = 0; k + 1 < R.n; k++) { const ax = R.pts[k * 2], az = R.pts[k * 2 + 1], ex = R.pts[k * 2 + 2] - ax, ez = R.pts[k * 2 + 3] - az, l2 = ex * ex + ez * ez; let u = l2 ? ((x - ax) * ex + (z - az) * ez) / l2 : 0; u = u < 0 ? 0 : u > 1 ? 1 : u; const g = Math.hypot(x - ax - ex * u, z - az - ez * u); if (g < near) { near = g; nr = R; } } }
      console.log(p.name, 'node', i, 'nearest node', e.toFixed(2), 'cls', D[d * 13 + 8], 'kind', D[d * 13 + 7], 'len', c[c.length - 1].toFixed(0), '| nearest way there', near.toFixed(2), nr ? 'ci ' + nr.ci + ' deck ' + nr.deck + ' br ' + nr.bridge + ' n ' + nr.n : ''); }
  }
}
console.log(hist);
