// Streams: along every water body of class 0/4 near a point, the game's level against the lowest laser ground within 6 m (1 m model, else 5 m), and the drop between points 10 m apart
import { createRequire } from 'module';
import { makeWorld, geo } from '/tmp/claude-0/s/543019230490/scratchpad/tw/tools/wn.mjs';
const require = createRequire(import.meta.url), L = require('/tmp/claude-0/s/543019230490/scratchpad/terrain/tools/lib.cjs');
for (const a of process.argv.slice(2)) {
  const [nm, ll] = a.split(':'), [lat, lon] = ll.split(',').map(Number), M = await makeWorld(), W = M.W, tl = await M.at(lat, lon, 1), tw = W.hydro.of(tl), g = tl.data.dbg; const D = [], bad = []; let jump = 0, jp = null;
  g.bodies.forEach((b, i) => { b._i = i; });
  for (const b of g.bodies) { if (b.cls === 3 || b.cls === 1 || b.cls === 2) continue; const o = b.o, n = o.length / 2; let px = 0, pz = 0, py = null; for (let k = 0; k < n; k++) { const x = o[k * 2], z = o[k * 2 + 1], y = tw.level(b._i, x, z); if (py !== null) { const d = Math.hypot(x - px, z - pz), j = Math.abs(y - py); if (d < 12 && j > jump) { jump = j; jp = [x, z, d, y, py]; } } px = x; pz = z; py = y; if (k % 3) continue; let m = 1e9; for (let u = -6; u <= 6; u += 2) for (let v = -6; v <= 6; v += 2) { const p = geo.worldToLonLat(x + u, z + v); let h = await L.sampleLayer('dem1a_png', 17, p.lon, p.lat, true); if (!Number.isFinite(h)) h = await L.sampleLayer('dem5a_png', 15, p.lon, p.lat, true); if (h < m) m = h; } if (m < 1e9) { D.push(y - m); if (Math.abs(y - m) > 1.5) bad.push([+(y - m).toFixed(1), +x.toFixed(0), +z.toFixed(0), b.cls, +y.toFixed(1)]); } } }
  D.sort((p, q) => p - q); const q = (p) => D.length ? D[Math.floor(p * (D.length - 1))].toFixed(2) : '--'; bad.sort((p, q) => q[0] - p[0]);
  console.log(nm, 'points', D.length, 'level - lowest ground within 6 m: p5', q(0.05), 'median', q(0.5), 'p95', q(0.95), 'max', q(1), '| above the ground by > 0.5 m', D.filter((v) => v > 0.5).length, '| largest step within 12 m', jump.toFixed(2), jp && jp.map((v) => +v.toFixed(1)).join(' '), '| worst', JSON.stringify(bad.slice(0, 12)));
}
process.exit(0);
