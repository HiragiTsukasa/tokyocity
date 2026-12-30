// Small writers that the builders of stairs (js/stairs.js) and of low ways (js/lowways.js) share: they put faces, boxes and railings into a
// mesh of js/meshwriter.js. Places are local to the cell, heights absolute.
import { railPiece } from './cellmesh.js?v=11';

export const KEYM = 1048576, K = 8;
export const inside = (c, x, z) => x >= c.x0 && x < c.x1 && z >= c.z0 && z < c.z1;
/** a colour, darker by the factor f */
export function tint(c, f) { if (f >= 0.995) return c; const o = [c[0] * f, c[1] * f, c[2] * f]; o.mt = c.mt; o.av = c.av; return o; }
/** A four-cornered face that looks towards (nx, ny, nz), whatever order its corners a, b, c, d come in. */
export function face(g, col, a, b, c, d, nx, ny, nz) {
  const ux = c[0] - a[0], uy = c[1] - a[1], uz = c[2] - a[2], vx = d[0] - b[0], vy = d[1] - b[1], vz = d[2] - b[2];
  let x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx;
  const l = Math.sqrt(x * x + y * y + z * z);
  if (l < 1e-6) return;
  const s = x * nx + y * ny + z * nz < 0 ? -1 / l : 1 / l;
  x *= s; y *= s; z *= s;
  g.use(col);
  const i = g.v(a[0], a[1], a[2], x, y, z, col[0], col[1], col[2]), j = g.v(b[0], b[1], b[2], x, y, z, col[0], col[1], col[2]), k = g.v(c[0], c[1], c[2], x, y, z, col[0], col[1], col[2]), m = g.v(d[0], d[1], d[2], x, y, z, col[0], col[1], col[2]);
  if (s > 0) g.quad(i, j, k, m); else g.quad(m, k, j, i);
}
/** A box standing at (x, z), a along (ux, uz) and w across to each side, from y0 to y1 (without its underside). */
export function box(g, c, x, z, a, w, ux, uz, y0, y1, under) {
  const P = [[1, 1], [-1, 1], [-1, -1], [1, -1]].map(([s, t]) => [x + ux * a * s - uz * w * t, z + uz * a * s + ux * w * t]);
  for (let i = 0; i < 4; i++) {
    const p = P[i], q = P[(i + 1) & 3], mx = (p[0] + q[0]) / 2 - x, mz = (p[1] + q[1]) / 2 - z;
    face(g, c, [p[0], y0, p[1]], [q[0], y0, q[1]], [q[0], y1, q[1]], [p[0], y1, p[1]], mx, 0, mz);
  }
  face(g, c, [P[0][0], y1, P[0][1]], [P[1][0], y1, P[1][1]], [P[2][0], y1, P[2][1]], [P[3][0], y1, P[3][1]], 0, 1, 0);
  if (under) face(g, c, [P[0][0], y0, P[0][1]], [P[1][0], y0, P[1][1]], [P[2][0], y0, P[2][1]], [P[3][0], y0, P[3][1]], 0, -1, 0);
}
/** A bar from a to b (points at its underside), w to each side, h high. */
export function strip(g, c, a, b, w, h) {
  const dx = b[0] - a[0], dz = b[2] - a[2], l = Math.sqrt(dx * dx + dz * dz);
  if (l < 0.02) return;
  const nx = dz / l * w, nz = -dx / l * w, p = (v, s, y) => [v[0] + nx * s, v[1] + y, v[2] + nz * s];
  face(g, c, p(a, 1, h), p(b, 1, h), p(b, -1, h), p(a, -1, h), 0, 1, 0);
  face(g, c, p(a, 1, 0), p(b, 1, 0), p(b, 1, h), p(a, 1, h), nx, 0, nz);
  face(g, c, p(a, -1, 0), p(b, -1, 0), p(b, -1, h), p(a, -1, h), -nx, 0, -nz);
}
/** A railing of steel between two foot points; sa, sb: its place along the whole railing (posts every 2 m). plain: a handrail on posts only. */
export function railing(g, c, ax, ay, az, bx, by, bz, sa, sb, H, plain) { railPiece(g, ax, ay, az, bx, by, bz, sa, sb, H, c, plain); }
/** The ground under a footprint (x, z of its corners, …) as the game draws it: SEAT[0] the lowest, SEAT[1] the highest of its corners and the middles of its sides.
 *  → the lowest, for a foot: a corner in another cell counts BEYOND lower, since that cell may draw its ground so much below the elevation data (as js/cellmesh.js: buildingBase). */
export const SEAT = [0, 0], BEYOND = 0.75;
export function seatOf(cell, P) {
  const lat = cell.lat; let lo = Infinity, hi = -Infinity, deep = Infinity;
  for (let i = 0, n = P.length, j = n - 1; i < n; j = i++) for (let k = 0; k < 2; k++) {
    const x = k ? (P[i][0] + P[j][0]) / 2 : P[i][0], z = k ? (P[i][1] + P[j][1]) / 2 : P[i][1], own = inside(cell, x, z), y = own ? lat.heightAt(x, z) : cell.demY ? cell.demY(x, z) : NaN;
    if (y < lo) lo = y; if (y > hi) hi = y; if (!own && y - BEYOND < deep) deep = y - BEYOND;
  }
  SEAT[0] = lo; SEAT[1] = hi;
  return Math.min(lo, deep);
}
