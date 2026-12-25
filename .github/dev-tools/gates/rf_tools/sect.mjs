// cross-section: sect.mjs lat0,lon0 lat1,lon1 step → game ground / floor / kerb against dem1a z17 and dem5a z15
import { createRequire } from 'module';
import { makeWorld, geo } from '/tmp/claude-0/s/543019230490/scratchpad/tw/tools/wn.mjs';
const require = createRequire(import.meta.url), L = require('/tmp/claude-0/s/543019230490/scratchpad/terrain/tools/lib.cjs');
const pt = (s) => { const [u, v] = s.split(',').map(Number); return Math.abs(u) < 90 && v > 100 && v < 180 ? geo.lonLatToWorld(v, u) : { x: u, z: v }; };
const a = pt(process.argv[2]), b = pt(process.argv[3]), st = +(process.argv[4] || 2);
const M = await makeWorld(), ll0 = geo.worldToLonLat((a.x + b.x) / 2, (a.z + b.z) / 2);
await M.at(ll0.lat, ll0.lon, 1);
const W = M.W, m = 80, c0 = { ...W._cellCoord(Math.min(a.x, b.x) - m, Math.min(a.z, b.z) - m) }, c1 = { ...W._cellCoord(Math.max(a.x, b.x) + m, Math.max(a.z, b.z) + m) }; let nd = 0;
for (let gy = Math.min(c0.gy, c1.gy); gy <= Math.max(c0.gy, c1.gy); gy++) for (let gx = c0.gx; gx <= c1.gx; gx++) { try { const c = M.cell(gx, gy); W.cells.set(gx * 1048576 + gy, c); nd += c.decks.length; } catch (e) { console.log('cell', gx, gy, e.message); } }
W._nDecks = nd;
const D = Math.hypot(b.x - a.x, b.z - a.z), f = (v) => Number.isFinite(v) ? v.toFixed(2).padStart(7) : '     --';
console.log('cells', W.cells.size, 'roads', [...W.cells.values()].map((c) => c.roads.length).join(' '), 'cellAt', !!W._cellAt(a.x, a.z));
console.log('from', a.x.toFixed(1), a.z.toFixed(1), 'to', b.x.toFixed(1), b.z.toFixed(1), 'length', D.toFixed(1));
console.log('     s      ground   floor    kerb     1m      5m   | ground-1m  way');
for (let s = 0; s <= D + 1e-6; s += st) {
  const x = a.x + (b.x - a.x) * s / D, z = a.z + (b.z - a.z) * s / D, ll = geo.worldToLonLat(x, z), g = W.terrainY(x, z), fl = W.floorY(x, z), k = W.kerbAt(x, z), h1 = await L.sampleLayer('dem1a_png', 17, ll.lon, ll.lat), h5 = await L.sampleLayer('dem5a_png', 15, ll.lon, ll.lat);
  let way = ''; const cell = W._cellAt(x, z); if (cell) for (const c of W.cells.values()) for (const r of c.roads) { if (r.tunnel) continue; const q = r.pts; for (let i = 0; i + 3 < q.length; i += 2) { const ex = q[i + 2] - q[i], ez = q[i + 3] - q[i + 1], l2 = ex * ex + ez * ez; if (l2 < 1e-6) continue; const t = ((x - q[i]) * ex + (z - q[i + 1]) * ez) / l2; if (t < 0 || t > 1) continue; const d = Math.abs((x - q[i]) * ez - (z - q[i + 1]) * ex) / Math.sqrt(l2); if (d <= r.width / 2) { way = r.cls + (r.sub ? '/' + r.sub : '') + (r.elev ? ' elev' : '') + (r.di >= 0 ? ' deck' : ''); } else if (d <= r.width / 2 + r.sidewalk && !way) way = 'pavement'; } }
  const wet = W._wetAt(x, z) ? ' WET' : '';
  console.log(s.toFixed(1).padStart(6), f(g), f(fl), f(k), f(h1), f(h5), ' | ', f(g - h1), Math.abs(g - h1) > 0.6 ? '<<' : '  ', way + wet, `(${x.toFixed(0)}, ${z.toFixed(0)})`);
}
process.exit(0);
