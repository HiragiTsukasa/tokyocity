// How geometric are the outlines of still waters? usage: node geom.mjs tx/ty …
import { rig } from './nodeworld.mjs';
import { createRequire } from 'module';
const R = await rig(), K = 12, tw = createRequire(import.meta.url)('./rig/tw.js').load({ root: process.env.ROOT, patch: (s) => s.replace('tx: tx, ty: ty, K: K, coords:', '__bodies: bodies.map(function (b) { return Array.from(b.o); }), tx: tx, ty: ty, K: K, coords:') });
export function measure(o) {
  const n = o.length / 2; let A = 0, P = 0, right = 0, turn = 0, longest = 0; const S = [];
  for (let i = 0; i < n; i++) { const j = (i + 1) % n, dx = o[j * 2] - o[i * 2], dz = o[j * 2 + 1] - o[i * 2 + 1], l = Math.hypot(dx, dz); A += o[i * 2] * o[j * 2 + 1] - o[j * 2] * o[i * 2 + 1]; P += l; if (l > 0.3) S.push([l, Math.atan2(dz, dx)]); }
  A = Math.abs(A / 2);
  // share of the outline in two directions at right angles to each other (weighted by length)
  let c = 0, s = 0; for (const [l, a] of S) { c += l * Math.cos(4 * a); s += l * Math.sin(4 * a); }
  const m = Math.atan2(s, c) / 4; let sq = 0; for (const [l, a] of S) { let d = (a - m) % (Math.PI / 2); if (d < 0) d += Math.PI / 2; d = Math.min(d, Math.PI / 2 - d); if (d < 0.105) sq += l; }
  return { n, A: Math.round(A), circ: +(4 * Math.PI * A / P / P).toFixed(3), square: +(sq / P).toFixed(2), mean: +(P / S.length).toFixed(1) };
}
for (const a of process.argv.slice(2)) {
  const [tx, ty] = a.split('/').map(Number), d = tw.tile(tx, ty), w = d.water, B = w.body, seen = new Set(); console.log('tile', a);
  for (let b = 0; b < B.length / K; b++) { if (B[b * K] !== 1 || B[b * K + 1] === 1 || B[b * K + 10] < 60) continue; const rs = []; for (let r = 0; r < w.run.length / 4; r++) rs.push(r);
    const ll = R.geo.worldToLonLat((B[b * K + 5] + B[b * K + 7]) / 2, (B[b * K + 6] + B[b * K + 8]) / 2); const o = (d.__bodies && d.__bodies[b]) || null; console.log('  ', b, Math.round(B[b * K + 10]), 'm2', ll.lat.toFixed(5) + ',' + ll.lon.toFixed(5), 'flag', B[b * K + 1], o ? JSON.stringify(measure(o)) : ''); }
}
