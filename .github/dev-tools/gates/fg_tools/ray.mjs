// ray.mjs lat,lon lat,lon px,py [px,py …]: what the pixel of a view from `player` towards `toward` shows on the ground (camera of the follow view, 1280 x 720)
import { makeWorld, geo } from './wn.mjs';
const pt = (s) => { const [u, v] = s.split(',').map(Number); return Math.abs(u) < 90 && v > 100 && v < 180 ? geo.lonLatToWorld(v, u) : { x: u, z: v }; };
const p = pt(process.argv[2]), q = pt(process.argv[3]), FOV = +(process.env.FOV || 60), DIST = +(process.env.DIST || 5.2), UP = +(process.env.UP || 1.7), PITCH = +(process.env.PITCH || 0.12);
const M = await makeWorld(), ll = geo.worldToLonLat(p.x, p.z); await M.at(ll.lat, ll.lon, 1); const W = M.W;
const c0 = { ...W._cellCoord(p.x - 260, p.z - 260) }, c1 = { ...W._cellCoord(p.x + 260, p.z + 260) };
for (let gy = Math.min(c0.gy, c1.gy); gy <= Math.max(c0.gy, c1.gy); gy++) for (let gx = c0.gx; gx <= c1.gx; gx++) W.cells.set(gx * 1048576 + gy, M.cell(gx, gy));
const l = Math.hypot(q.x - p.x, q.z - p.z), fx = (q.x - p.x) / l, fz = (q.z - p.z) / l, y0 = W.terrainY(p.x, p.z) + UP;
const cp = Math.cos(PITCH), sp = Math.sin(PITCH), cam = [p.x - fx * DIST * cp, y0 + DIST * sp, p.z - fz * DIST * cp], F = [fx * cp, -sp, fz * cp], Rr = [-fz, 0, fx], U = [fx * sp, cp, fz * sp], f = 360 / Math.tan(FOV * Math.PI / 360);
console.log('camera', cam.map((v) => +v.toFixed(1)).join(' '));
for (const s of process.argv.slice(4)) { const [px, py] = s.split(',').map(Number), a = (px - 640) / f, b = (360 - py) / f, d = [0, 1, 2].map((i) => F[i] + a * Rr[i] + b * U[i]); let hit = null;
  for (let t = 1; t < 250; t += 0.1) { const x = cam[0] + d[0] * t, y = cam[1] + d[1] * t, z = cam[2] + d[2] * t; if (W.terrainY(x, z) > y) { hit = [x, y, z, t]; break; } }
  console.log(s, hit ? `(${hit[0].toFixed(1)}, ${hit[2].toFixed(1)}) y ${hit[1].toFixed(2)} at ${hit[3].toFixed(0)} m, data ${M.t.heightAt(hit[0], hit[2]).toFixed(2)}` : 'nothing'); }
process.exit(0);
