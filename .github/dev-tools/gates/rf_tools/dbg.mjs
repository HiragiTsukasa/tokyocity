import { makeWorld, geo } from '/tmp/claude-0/s/543019230490/scratchpad/tw/tools/wn.mjs';
const M = await makeWorld(); await M.at(35.6955, 139.7505, 1); const x = -1506, z = -1572, c0 = M.W._cellCoord(x, z);
const c = M.cell(c0.gx, c0.gy);
const L = []; for (const r of c.roads) { const q = r.pts; for (let i = 0; i + 3 < q.length; i += 2) { const ex = q[i + 2] - q[i], ez = q[i + 3] - q[i + 1], l2 = ex * ex + ez * ez, t = Math.max(0, Math.min(1, ((x - q[i]) * ex + (z - q[i + 1]) * ez) / l2)), d = Math.hypot(q[i] + ex * t - x, q[i + 1] + ez * t - z); L.push([+d.toFixed(1), r.cls, r.sub, r.width, r.sidewalk, r.tunnel, r.elev && 'elev', r.di]); } }
L.sort((a, b) => a[0] - b[0]); console.log(L.slice(0, 14).map(String).join('\n')); process.exit(0);
