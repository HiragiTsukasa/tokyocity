// apr.mjs x,z …: the street before the end of a bridge: drawn ground at 0, 2, 4, 6, 8, 12 m before it (centre, 1.5 m left and right), deck level at the end and 6 / 12 m on
import { rig, tileOf } from './rig.mjs';
const R = await rig(), done = new Map();
for (const a of process.argv.slice(2)) { const [x, z] = a.split(',').map(Number), lat = 35.6812 - z / 110953.1, lon = 139.7671 + x / 90525.2, t = tileOf(lat, lon), key = t.tx + '/' + t.ty;
  let W = done.get(key); if (!W) { ({ W } = await R.build(t.tx, t.ty, {})); done.set(key, W); }
  const tw = W.hydro.at(t.tx, t.ty), N = tw.w.node, L = tw.w.lead, P = tw.w.way; let i = -1, bd = 2; for (let k = 0; k < tw.nn; k++) { const d = Math.hypot(N[k * 5] - x, N[k * 5 + 1] - z); if (d < bd && L[k * 2 + 1]) { bd = d; i = k; } }
  if (i < 0) { console.log(a, 'no node'); continue; }
  const n = L[i * 2 + 1], b = L[i * 2], pts = [[N[i * 5], N[i * 5 + 1]]]; for (let j = 0; j < Math.min(n, 4); j++) pts.push([P[b + j * 2], P[b + j * 2 + 1]]);
  const q = tw.abut(i); console.log(a, 'abut', q.y.toFixed(2), 'drawn', pts.map((p) => W.terrainY(p[0], p[1]).toFixed(2)).join(' '), '| raw', pts.map((p) => W.hydro.groundAt(p[0], p[1]).toFixed(2)).join(' '));
  for (const c of W.cells.values()) for (const d of c.decks) { if (!d.pts || !d.ey) continue; const p = d.pts, m = p.length / 2; for (const e of [0, m - 1]) if (Math.hypot(p[e * 2] - pts[0][0], p[e * 2 + 1] - pts[0][1]) < 0.3) console.log('     deck', d.rd.cls, d.rd.name || '', 'len', Math.hypot(p[0] - p[m * 2 - 2], p[1] - p[m * 2 - 1]).toFixed(1), 'levels', (e ? Array.from(d.ey).reverse() : Array.from(d.ey)).filter((_, k, A) => k % Math.max(1, A.length >> 3) === 0).map((v) => v.toFixed(2)).join(' ')); }
}
process.exit(0);
