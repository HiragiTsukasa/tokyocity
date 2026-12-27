// the ways below ground that belong to the passages of F10: how many pieces, metres, open / shut
import * as H from './h.mjs';
for (const [n, la, lo] of [['府中 35.65685', 35.65685, 139.48779], ['35.66790', 35.66790, 139.49788], ['新宿 -6018', null, null]]) {
  const x = la ? (lo - 139.7671) * 90525.2 : -6018, z = la ? (35.6812 - la) * 110953.1 : -1091;
  const P = await H.place(x.toFixed(1) + ',' + z.toFixed(1), 170); let w = 0, m = 0, t = 0;
  for (const c of P.cells) for (const W of (c.low && c.low.ways) || []) { w++; let l = 0; for (let i = 0; i + 1 < W.X.length; i++) l += Math.hypot(W.X[i + 1] - W.X[i], W.Z[i + 1] - W.Z[i]); m += l; if (W.tun) t++; }
  console.log(n, x.toFixed(0), z.toFixed(0), 'ways', w, 'm', m.toFixed(0), 'tunnels', t);
}
process.exit(0);
