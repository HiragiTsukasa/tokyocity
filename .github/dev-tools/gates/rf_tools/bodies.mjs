// All waters whose outline comes within R of a point: level(s) of the game against the laser model's ground along their outline
import { createRequire } from 'module';
import { makeWorld, geo } from '/tmp/claude-0/s/543019230490/scratchpad/tw/tools/wn.mjs';
const require = createRequire(import.meta.url), L = require('/tmp/claude-0/s/543019230490/scratchpad/terrain/tools/lib.cjs');
const [ll, R0] = process.argv.slice(2), [lat, lon] = ll.split(',').map(Number), R = +(R0 || 200), M = await makeWorld(), W = M.W, tl = await M.at(lat, lon, 1), c = geo.lonLatToWorld(lon, lat), tw = W.hydro.of(tl), g = tl.data.dbg;
for (let i = 0; i < g.bodies.length; i++) { const b = g.bodies[i]; if (b.cls === 3) continue; const o = b.o, n = o.length / 2; let d = 1e9, A = 0, cx = 0, cz = 0; for (let k = 0, j = n - 1; k < n; j = k++) { d = Math.min(d, Math.hypot(o[k * 2] - c.x, o[k * 2 + 1] - c.z)); A += o[j * 2] * o[k * 2 + 1] - o[k * 2] * o[j * 2 + 1]; cx += o[k * 2] / n; cz += o[k * 2 + 1] / n; } if (d > R) continue;
  const lv = [], sh = []; for (let k = 0; k < n; k += Math.max(1, Math.floor(n / 60))) { const x = o[k * 2], z = o[k * 2 + 1]; lv.push(tw.level(i, x, z)); for (const [u, v] of [[0, 0], [3, 0], [-3, 0], [0, 3], [0, -3]]) { const p = geo.worldToLonLat(x + u, z + v), h = await L.sampleLayer('dem1a_png', 17, p.lon, p.lat, true); if (Number.isFinite(h)) sh.push(h); } }
  sh.sort((a, b) => a - b); lv.sort((a, b) => a - b); const q = (p) => sh.length ? sh[Math.floor(p * (sh.length - 1))].toFixed(2) : '--', p = geo.worldToLonLat(cx, cz);
  console.log(`body ${i} cls ${b.cls} moat ${b.moat || b.m || ''} area ${Math.abs(A / 2).toFixed(0)} m2 centre ${p.lat.toFixed(5)},${p.lon.toFixed(5)} (${cx.toFixed(0)}, ${cz.toFixed(0)}) dist ${d.toFixed(0)} | game level ${lv[0].toFixed(2)}…${lv[lv.length - 1].toFixed(2)} | 1 m ground along the outline: min ${q(0)} p5 ${q(0.05)} p10 ${q(0.1)} p25 ${q(0.25)} p50 ${q(0.5)} n ${sh.length}`); }
process.exit(0);
