// node wallsat.mjs <name|lat,lon> <x> <z> <r>: walls, end faces and mask edges of the beds near a place
import { makeWorld, WT } from './wn.mjs';
const PL = { meguro: [35.6338, 139.7155], ueno: [35.7138, 139.7773] };
const [nm, X, Z, R] = [process.argv[2], +process.argv[3], +process.argv[4], +process.argv[5]], p = PL[nm] || WT.P[nm] || nm.split(',').map(Number), M = await makeWorld(), tl = await M.at(p[0], p[1], 1);
for (let cy = 0; cy < 8; cy++) for (let cx = 0; cx < 8; cx++) {
  const c = M.cell(tl.tx * 8 + cx, tl.ty * 8 + cy); if (X < c.x0 - R || X > c.x1 + R || Z < c.z0 - R || Z > c.z1 + R) continue;
  for (const _ of M.W._tracks(c, tl)); const B = c.beds; if (!B || !B.cut) continue;
  console.log('cell', cx, cy, c.x0.toFixed(1), c.z0.toFixed(1), c.x1.toFixed(1), c.z1.toFixed(1));
  for (const w of B.walls) { const mx = (w.a[0] + w.b[0]) / 2, mz = (w.a[1] + w.b[1]) / 2; if (Math.hypot(mx - X, mz - Z) < R) console.log(' wall', ['', '', '', 'WALL', 'PORTAL'][w.k], w.a.map((v) => v.toFixed(1)).join(','), '|', w.b.map((v) => v.toFixed(1)).join(','), 'n', w.nx.toFixed(2), w.nz.toFixed(2)); }
  for (const e of B.cut.edges) { if (Math.hypot(e.p[0] - X, e.p[1] - Z) < R) console.log(' edge', Array.from(e.p, (v) => v.toFixed(1)).join(','), 'g', c.lat.heightAt(e.p[0], e.p[1]).toFixed(1), c.lat.heightAt(e.p[2], e.p[3]).toFixed(1)); }
  for (const q of B.quads) { if (Math.hypot(q.p[0] - X, q.p[1] - Z) < R && q.k) console.log(' quad', q.k, Array.from(q.p, (v) => v.toFixed(1)).join(','), 'y', Array.from(q.y, (v) => v.toFixed(1)).join(',')); }
}
process.exit(0);
