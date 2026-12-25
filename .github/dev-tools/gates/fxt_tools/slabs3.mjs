import { rig, tileOf } from './rig.mjs';
const [x, z] = process.argv[2].split(',').map(Number), R = await rig(), lat = 35.6812 - z / 110953.1, lon = 139.7671 + x / 90525.2, t = tileOf(lat, lon), { W } = await R.build(t.tx, t.ty), T = W.tracks;
for (const c of W.cells.values()) for (const d of c.decks) if (d.rail) {
  const p = d.pts, tw = c.tw; let m = 1e9, y = 0; for (let i = 0; i + 3 < p.length; i += 2) { const ex = p[i + 2] - p[i], ez = p[i + 3] - p[i + 1], l = ex * ex + ez * ez || 1, u = Math.max(0, Math.min(1, ((x - p[i]) * ex + (z - p[i + 1]) * ez) / l)), e = Math.hypot(p[i] + ex * u - x, p[i + 1] + ez * u - z); if (e < m) { m = e; y = d.ey[i / 2] + (d.ey[i / 2 + 1] - d.ey[i / 2]) * u; } }
  if (m > 8) continue;
  console.log('cell', c.gx % 8, c.gy % 8, 'di', d.rd.di, 'th', d.th.toFixed(2), 'slab', tw.slab(d.rd.di).toFixed(2), 'nearest', m.toFixed(1), 'y', y.toFixed(2), 'over', JSON.stringify(d.rd.parts && d.rd.parts.map((q) => [q.pts.length / 2, q.ey ? 1 : 0, +q.len.toFixed(0)])));
  const D = tw.w.deck, o = d.rd.di * 13, C = tw.C, a = D[o]; console.log('   line', Array.from(C.slice(a, a + Math.min(12, D[o + 1] * 2))).map((v) => v.toFixed(1)).join(' '), 'n', D[o + 1], 'len', tw.cum[d.rd.di][D[o + 1] - 1].toFixed(1));
}
process.exit(0);
