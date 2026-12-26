// open low ways whose end does not meet the street: node lowend.mjs lat,lon …   (end: more than 2.2 m below the ground there and no other low way at it)
import * as H from './h.mjs';
for (const nm of process.argv.slice(2)) { const P = await H.place(nm, +(process.env.R || 250)), all = []; for (const c of P.cells) for (const w of c.low.ways) all.push([c, w]);
 const E = []; for (const [c, w] of all) for (const e of [0, 1]) { const k = e ? w.n - 1 : 0; E.push([w.X[k], w.Z[k], w.Y[k], Math.min(w.G[0][k], w.G[1][k]) - w.Y[k], w, e, c]); }
 for (const a of E) { if (a[3] < 2.2 || a[4].dark[a[5]]) continue; const c = a[6]; if (a[0] < P.cells[0].x0 + 1 || a[0] > P.cells.at(-1).x1 - 1) continue; let edge = false; for (const q of P.cells) for (const v of [q.x0, q.x1]) if (Math.abs(a[0] - v) < 0.6) edge = true; for (const q of P.cells) for (const v of [q.z0, q.z1]) if (Math.abs(a[1] - v) < 0.6) edge = true;
  if (edge || E.some((b) => b !== a && b[4] !== a[4] && Math.hypot(b[0] - a[0], b[1] - a[1]) < 2.5 && Math.abs(b[2] - a[2]) < 1)) continue;
  console.log(nm, a[4].rd.name || a[4].rd.sub || a[4].rd.cls, a[4].tun ? 'TUN' : 'cut', a[0].toFixed(0) + ',' + a[1].toFixed(0), 'y', a[2].toFixed(1), 'deep', a[3].toFixed(1), 'rel', a[4].rd.pr && a[4].rd.pr.rel, 'kind', a[4].rd.pr && a[4].rd.pr.kind); } }
process.exit(0)
