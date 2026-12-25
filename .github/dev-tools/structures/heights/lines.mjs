// gradients along lines: node lines.mjs rail|mway "name" place… : share of |gradient| over 8 m, kinks (change of the gradient between two 8 m pieces)
import * as H from './h.mjs';
const R = +(process.env.R || 400), [kind, name, ...ps] = process.argv.slice(2), G = [], K = []; let worst = [0], wk = [0], m = 0;
for (const nm of ps) { let P; try { P = await H.place(nm, R); } catch (e) { console.log(nm, e.message); continue; }
  for (const c of P.cells) for (const rd of c.roads) {
    if (rd.tunnel || (kind === 'rail' ? !(rd.cls === 'rail' || rd.cls === 'transit') || !rd.line || rd.width < 0 : rd.cls !== 'motorway')) continue;
    const p = rd.pts, Y = []; let s = 0;
    const f = (a, i, t, x, z) => kind === 'rail' ? H.levels.profileY(rd.line, a) : rd.ey && rd.on && (rd.on[i / 2] || rd.on[i / 2 + 1]) ? rd.ey[i / 2] + (rd.ey[i / 2 + 1] - rd.ey[i / 2]) * t : NaN;
    for (let i = 0, nx = 0; i + 3 < p.length; i += 2) { const l = Math.hypot(p[i + 2] - p[i], p[i + 3] - p[i + 1]) || 1e-9; while (nx <= s + l) { const t = (nx - s) / l, x = p[i] + (p[i + 2] - p[i]) * t, z = p[i + 1] + (p[i + 3] - p[i + 1]) * t; Y.push([f(nx, i, t, x, z), x, z]); nx += 8; } s += l; }
    for (let i = 1; i < Y.length; i++) { const g = (Y[i][0] - Y[i - 1][0]) / 8; if (g !== g || Math.hypot(Y[i][1] - P.w.x, Y[i][2] - P.w.z) > R) continue; m += 8; G.push(Math.abs(g)); if (Math.abs(g) > worst[0]) worst = [Math.abs(g), Y[i][1] | 0, Y[i][2] | 0];
      if (i > 1) { const h = (Y[i - 1][0] - Y[i - 2][0]) / 8, d = Math.abs(g - h); if (d === d) { K.push(d); if (d > wk[0]) wk = [d, Y[i - 1][1] | 0, Y[i - 1][2] | 0]; } } } } }
G.sort((a, b) => a - b); K.sort((a, b) => a - b); const q = (l, f) => ((l[Math.floor(l.length * f)] || 0) * 100).toFixed(1);
console.log(`${name} | ${(m / 1000).toFixed(1)} km | median ${q(G, .5)} 95% ${q(G, .95)} max ${(worst[0] * 100).toFixed(1)} at ${worst.slice(1)} | kink 95% ${q(K, .95)} max ${(wk[0] * 100).toFixed(1)} at ${wk.slice(1)}`);
