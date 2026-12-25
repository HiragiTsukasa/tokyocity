// node joint.mjs <name|lat,lon> <x> <z> <r>: where decks of streets meet the ground near a place: heights across the joint
import { makeWorld, WT } from './wn.mjs';
const [nm, X, Z, R] = process.argv.slice(2), x0 = +X, z0 = +Z, r0 = +(R || 40);
const p = WT.P[nm] || nm.split(',').map(Number);
const M = await makeWorld(), tl = await M.at(p[0], p[1], 1), c0 = { ...M.W._cellCoord(x0, z0) };
for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
  const gx = c0.gx + dx, gy = c0.gy + dy, k = Math.floor(gx / 8) * 1048576 + Math.floor(gy / 8), t = M.W._tiles.get(k); if (!t) continue;
  const c = M.cell(gx, gy);
  for (const rd of c.roads) if (rd.parts) for (const q of rd.parts) if (q.ey) for (const e of [0, 1]) {
    const n = q.pts.length / 2, i = e ? n - 1 : 0, j = e ? n - 2 : 1, x = q.pts[i * 2], z = q.pts[i * 2 + 1];
    if (Math.hypot(x - x0, z - z0) > r0) continue;
    let ux = q.pts[j * 2] - x, uz = q.pts[j * 2 + 1] - z; const l = Math.hypot(ux, uz); ux /= l; uz /= l;
    const nx = uz, nz = -ux, hw = rd.width / 2, line = (d) => [-1, -0.5, 0, 0.5, 1].map((f) => { const a = x + ux * d + nx * hw * f, b = z + uz * d + nz * hw * f; return (a < c.x0 || a > c.x1 || b < c.z0 || b > c.z1) ? '  out ' : c.lat.heightAt(a, b).toFixed(2); }).join(' ');
    console.log('cell', c.cx, c.cy, rd.cls, 'di', rd.di, 'w', rd.width.toFixed(1), 'sw', rd.sidewalk, e ? 'end' : 'start', 'at', x.toFixed(1), z.toFixed(1), 'touch', q.touch[e], 'ey', q.ey[i].toFixed(2), 'next', q.ey[j].toFixed(2), '@' + l.toFixed(1));
    for (const d of [-8, -4, -1, 0, 1, 4, 8]) console.log('   ', String(d).padStart(3), line(d));
  }
}
