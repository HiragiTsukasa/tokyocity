// direction of the nearest street at the player; ARG { oblique: [height, back] | null }
const G = window.__tw, p = G.player.pos, w = G.world; let best = 1e9, yaw = 0;
for (const c of w.cells.values()) for (const r of c.roads) { if (r.tunnel || r.elev || ['rail', 'transit', 'motorway'].includes(r.cls)) continue; const q = r.pts; for (let i = 0; i + 3 < q.length; i += 2) { const ax = q[i], az = q[i + 1], ex = q[i + 2] - ax, ez = q[i + 3] - az, l2 = ex * ex + ez * ez; if (l2 < 4) continue; let t = ((p.x - ax) * ex + (p.z - az) * ez) / l2; t = t < 0 ? 0 : t > 1 ? 1 : t; const d = Math.hypot(ax + ex * t - p.x, az + ez * t - p.z); if (d < best) { best = d; yaw = Math.atan2(ex, -ez); } } }
const f = (v) => +v.toFixed(2), sn = Math.sin(yaw), cs = Math.cos(yaw);
return { p: [f(p.x), f(p.z)], yaw: f(yaw), g0: [f(p.x + sn * 40), f(p.z - cs * 40)], g1: [f(p.x - sn * 40), f(p.z + cs * 40)], ob: [f(p.x - Math.sin(yaw + 0.6) * 70), f(p.z + Math.cos(yaw + 0.6) * 70)] };
