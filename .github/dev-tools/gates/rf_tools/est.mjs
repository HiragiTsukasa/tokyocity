// generated buildings with guessed heights: est.mjs name:lat,lon:R ...
import { makeWorld, geo } from '/tmp/claude-0/s/543019230490/scratchpad/tw/tools/wn.mjs';
const M = await makeWorld();
for (const a of process.argv.slice(2)) { const [n, ll, r] = a.split(':'), [la, lo] = ll.split(',').map(Number), R = +(r || 300), p = geo.lonLatToWorld(lo, la); await M.at(la, lo, 1);
  const W = M.W, c0 = { ...W._cellCoord(p.x - R, p.z - R) }, c1 = { ...W._cellCoord(p.x + R, p.z + R) }; const L = [];
  for (let gy = Math.min(c0.gy, c1.gy); gy <= Math.max(c0.gy, c1.gy); gy++) for (let gx = c0.gx; gx <= c1.gx; gx++) { let c; try { c = M.cell(gx, gy); } catch (e) { continue; } for (const b of c.buildings || []) { const q = b.pts || b.ring || b.outline || (b.rings && b.rings[0]); let x = 0, z = 0, k = 0; if (q) for (let i = 0; i + 1 < q.length; i += 2) { x += q[i]; z += q[i + 1]; k++; } x /= k || 1; z /= k || 1; if (Math.hypot(x - p.x, z - p.z) <= R) L.push([b.estimated ? 1 : 0, b.h !== undefined ? b.h : b.height, x, z, b.area || 0]); } }
  const E = L.filter((l) => l[0]), hs = E.map((l) => l[1]).sort((a, b) => a - b); const top = E.sort((a, b) => b[1] - a[1]).slice(0, 5).map((l) => { const g = geo.worldToLonLat(l[2], l[3]); return `${l[1].toFixed(0)} m (${l[4] | 0} m2) ${g.lat.toFixed(5)},${g.lon.toFixed(5)}`; });
  console.log(n, 'buildings', L.length, 'guessed', E.length, 'median height', hs.length ? hs[hs.length >> 1].toFixed(1) : '-', '> 20 m:', hs.filter((h) => h > 20).length, top.join('; ')); }
process.exit(0);
