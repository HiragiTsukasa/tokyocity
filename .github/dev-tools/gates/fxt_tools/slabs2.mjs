import { rig, tileOf } from './rig.mjs';
const [xz, di0] = process.argv.slice(2), [x, z] = xz.split(',').map(Number), R = await rig(), lat = 35.6812 - z / 110953.1, lon = 139.7671 + x / 90525.2, t = tileOf(lat, lon), { W } = await R.build(t.tx, t.ty), T = W.tracks, seen = new Set();
for (const c of W.cells.values()) for (const d of c.decks) if (d.rail && d.rd.di === +di0) {
  const p = d.pts, tw = c.tw; let m = 1e9; for (let i = 0; i + 3 < p.length; i += 2) { const ex = p[i + 2] - p[i], ez = p[i + 3] - p[i + 1], l = ex * ex + ez * ez || 1, u = Math.max(0, Math.min(1, ((x - p[i]) * ex + (z - p[i + 1]) * ez) / l)); m = Math.min(m, Math.hypot(p[i] + ex * u - x, p[i + 1] + ez * u - z)); }
  console.log('cell', c.gx % 8, c.gy % 8, 'th', d.th.toFixed(2), 'slab', tw.slab(+di0).toFixed(2), 'nearest', m.toFixed(1), 'ends', p[0].toFixed(1), p[1].toFixed(1), p[p.length - 2].toFixed(1), p[p.length - 1].toFixed(1));
  if (!seen.has(1)) { seen.add(1); const D = tw.w.deck, o = +di0 * 14; const q = Array.from(D.slice(o, o + 14)); console.log('D', q.map((v) => +(+v).toFixed(2)).join(' ')); }
}
process.exit(0);
