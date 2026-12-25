// cross-sections of the raw elevation data at real shores: node prof.mjs name|lat,lon [radius] [every m]
import { createRequire } from 'module';
import { makeTerrain, load, geo } from '/tmp/claude-0/s/543019230490/scratchpad/terrain/tools/tnode.mjs';
const require = createRequire(import.meta.url), { P, tileOf } = require('./watertiles.js'), w = require('./w.js').load();
const a = process.argv[2], at = P[a] || a.split(',').map(Number), R = +(process.argv[3] || 120), EV = +(process.argv[4] || 20);
const t = await makeTerrain(), c = geo.lonLatToWorld(at[1], at[0]), tl = tileOf(at[0], at[1]), g = w.tile(tl[0], tl[1]).dbg;
{ let bd = Infinity, bx = 0, bz = 0; for (let i = 0; i < g.shore.length; i += g.NSH) { if (g.bodies[g.shore[i + 4]].cls === 3) continue; const x = g.shore[i], z = g.shore[i + 1], d = Math.hypot(x - c.x, z - c.z); if (d < bd) { bd = d; bx = x; bz = z; } } console.log('nearest shore', bd.toFixed(0), 'm', geo.worldToLonLat(bx, bz)); if (bd > R * 0.6) { c.x = bx; c.z = bz; } }
await load(t, c.x - R - 420, c.z - R - 420, c.x + R + 420, c.z + R + 420);
console.log(a, at, 'bodies', g.bodies.length);
let acc = 0; const f1 = (v) => v.toFixed(1).padStart(5);
console.log('body cls  W     bank(top dist wall) | d=-8 -6 -4 -2 | 0 1 2 3 4 5 6 8 10 12 15 20   (v = void)');
for (let i = 0; i < g.shore.length; i += g.NSH) {
  const [ax, az, bx, bz, b] = g.shore.slice(i, i + 5), L = Math.hypot(bx - ax, bz - az), mx = (ax + bx) / 2, mz = (az + bz) / 2;
  if (Math.hypot(mx - c.x, mz - c.z) > R) continue;
  acc += L; if (acc < EV) continue; acc = 0;
  const nx = (bz - az) / L, nz = -(bx - ax) / L, W = t.waterAt(mx, mz), k = t.bankAt(mx, mz, nx, nz);
  const s = (d) => f1(t.heightAt(mx + nx * d, mz + nz * d)) + (t.isVoid(mx + nx * d, mz + nz * d) ? 'v' : ' ');
  console.log(String(b).padStart(3), g.bodies[b].cls + (g.bodies[b].moat ? 'm' : ' '), f1(W.level), W.method[0], `(${f1(k.top)} ${k.dist} ${k.wall ? 'W' : '-'})`, '|', [-8, -6, -4, -2].map(s).join(''), '|', [0, 1, 2, 3, 4, 5, 6, 8, 10, 12, 15, 20].map(s).join(''));
}
