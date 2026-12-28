// The part of a cell's surface in which retaining walls stand (js/lattice.js: Lattice, js/wallground.js makes it).
//
// Where a wall runs, the ground has a step: a square block of 7.75 m of the lattice cannot show it. Such a square carries triangles
// of its own, which end at the wall, at its foot below and at its head above. Its four corners and its edges are those of the block
// it replaces, unless the wall goes on into the next square, which then is one of these as well: no gaps between the two.
//
// Fields of a lattice with such squares (typed arrays, so they travel with the cell):
//   wz        side of a square in lattice quads
//   wn        squares along the side of the cell
//   wf, wc    per square: its first triangle, their number (0: an ordinary block)
//   wt        the triangles: x, y, z of three corners each, counter-clockwise seen from above; x and z from the north-west corner of the cell
// Everything here works on the main thread and in the workers alike; no three.js.

/** S: surface of TWWallGround.steps(); lat: the finished lattice. */
export function attach(lat, S) {
  const n = S.n, m = n * n;
  let any = false;
  const wf = new Int32Array(m), wc = new Uint16Array(m);
  for (let q = 0; q < m; q++) { if (S.quad[q] < 0) continue; wf[q] = S.first[q]; wc[q] = S.cnt[q]; if (wc[q]) any = true; }
  if (!any) return false;
  lat.wn = n; lat.wz = lat.n / n; lat.wf = wf; lat.wc = wc; lat.wt = S.tri;
  let lo = lat.ymin, hi = lat.ymax;
  for (let k = 1; k < S.tri.length; k += 3) { const y = S.tri[k]; if (y < lo) lo = y; if (y > hi) hi = y; }
  lat.ymin = lo; lat.ymax = hi;
  return true;
}
/** Is the block that begins at lattice quad (i, j) such a square? → its number, or −1 */
export function squareOf(lat, i, j) {
  if (!lat.wc) return -1;
  const q = Math.floor(j / lat.wz) * lat.wn + Math.floor(i / lat.wz);
  return lat.wc[q] ? q : -1;
}
/** The triangle of square q at a place (metres from the corner of the cell): the one it lies in, or comes nearest to lying in. */
export function triAt(lat, q, x, z) {
  const T = lat.wt;
  let best = -1, bd = -1e9;
  for (let t = lat.wf[q], e = t + lat.wc[q]; t < e; t++) {
    const o = t * 9, ax = T[o], az = T[o + 2], ex = T[o + 3] - ax, ez = T[o + 5] - az, fx = T[o + 6] - ax, fz = T[o + 8] - az, det = ex * fz - ez * fx;
    if (det > -1e-9 && det < 1e-9) continue;
    const u = ((x - ax) * fz - (z - az) * fx) / det, v = ((z - az) * ex - (x - ax) * ez) / det, w = Math.min(u, v, 1 - u - v);
    if (w > bd) { bd = w; best = t; if (w >= 0) break; }
  }
  return best < 0 ? lat.wf[q] : best;
}
/** Height of the plane of triangle t at a place (metres from the corner of the cell). */
export function planeAt(lat, t, x, z) {
  const T = lat.wt, o = t * 9, ax = T[o], ay = T[o + 1], az = T[o + 2], ex = T[o + 3] - ax, ez = T[o + 5] - az, fx = T[o + 6] - ax, fz = T[o + 8] - az, det = ex * fz - ez * fx;
  if (det > -1e-9 && det < 1e-9) return ay;
  return ay + ((x - ax) * fz - (z - az) * fx) / det * (T[o + 4] - ay) + ((z - az) * ex - (x - ax) * ez) / det * (T[o + 7] - ay);
}
/** … kept within the heights of its corners: a point a hair outside of a steep one. */
export function heightIn(lat, t, x, z) {
  const T = lat.wt, o = t * 9, y = planeAt(lat, t, x, z), a = T[o + 1], b = T[o + 4], c = T[o + 7];
  return Math.max(Math.min(a, b, c), Math.min(Math.max(a, b, c), y));
}
/** Upward normal of triangle t, written to out { x, y, z, slope }. */
export function normalIn(lat, t, out) {
  const T = lat.wt, o = t * 9, ax = T[o], ay = T[o + 1], az = T[o + 2], ex = T[o + 3] - ax, ey = T[o + 4] - ay, ez = T[o + 5] - az, fx = T[o + 6] - ax, fy = T[o + 7] - ay, fz = T[o + 8] - az, det = ex * fz - ez * fx;
  let gx = 0, gz = 0;
  if (det > 1e-9 || det < -1e-9) { gx = (ey * fz - ez * fy) / det; gz = (ex * fy - ey * fx) / det; }
  const l = 1 / Math.sqrt(gx * gx + gz * gz + 1);
  out.x = -gx * l; out.y = l; out.z = -gz * l; out.slope = Math.sqrt(gx * gx + gz * gz);
  return out;
}
/** All heights of the surface under a polygon (flat [x, z, …], world coordinates) within these squares that can be its extremes: the least and the highest of them, take(y). */
export function heightsUnder(lat, ring, take) {
  const m = ring.length >> 1, n = lat.wn, T = lat.wt, sx = (lat.x1 - lat.x0) / n, sz = (lat.z1 - lat.z0) / n;
  let bx0 = Infinity, bz0 = Infinity, bx1 = -Infinity, bz1 = -Infinity;
  for (let a = 0; a < m; a++) { const x = ring[a * 2] - lat.x0, z = ring[a * 2 + 1] - lat.z0; if (x < bx0) bx0 = x; if (x > bx1) bx1 = x; if (z < bz0) bz0 = z; if (z > bz1) bz1 = z; }
  let lo = Infinity, hi = -Infinity;
  const inside = (x, z) => {
    let r = false;
    for (let a = 0, b = m - 1; a < m; b = a++) { const zi = ring[a * 2 + 1] - lat.z0, zj = ring[b * 2 + 1] - lat.z0; if ((zi > z) !== (zj > z) && x < (ring[b * 2] - ring[a * 2]) * (z - zi) / (zj - zi) + ring[a * 2] - lat.x0) r = !r; }
    return r;
  };
  for (let j = Math.max(0, Math.floor(bz0 / sz)); j <= Math.min(n - 1, Math.floor(bz1 / sz)); j++) for (let i = Math.max(0, Math.floor(bx0 / sx)); i <= Math.min(n - 1, Math.floor(bx1 / sx)); i++) {
    const q = j * n + i;
    for (let t = lat.wf[q], e = t + lat.wc[q]; t < e; t++) for (let c = 0; c < 3; c++) {
      const o = t * 9 + c * 3, p = t * 9 + (c + 1) % 3 * 3, ax = T[o], az = T[o + 2], ex = T[p] - ax, ez = T[p + 2] - az;
      if (Math.max(ax, ax + ex) < bx0 || Math.min(ax, ax + ex) > bx1 || Math.max(az, az + ez) < bz0 || Math.min(az, az + ez) > bz1) continue;
      if ((T[o + 1] < lo || T[o + 1] > hi) && inside(ax, az)) { if (T[o + 1] < lo) lo = T[o + 1]; if (T[o + 1] > hi) hi = T[o + 1]; }
      if (Math.min(T[o + 1], T[p + 1]) >= lo && Math.max(T[o + 1], T[p + 1]) <= hi) continue;      // (nothing on this edge is lower or higher than what is known)
      for (let a = 0, b = m - 1; a < m; b = a++) {
        const px = ring[b * 2] - lat.x0, pz = ring[b * 2 + 1] - lat.z0, fx = ring[a * 2] - ring[b * 2], fz = ring[a * 2 + 1] - ring[b * 2 + 1], det = ex * fz - ez * fx;
        if (det > -1e-9 && det < 1e-9) continue;
        const s = ((px - ax) * fz - (pz - az) * fx) / det, u = ((px - ax) * ez - (pz - az) * ex) / det;
        if (s >= 0 && s <= 1 && u >= 0 && u <= 1) { const y = T[o + 1] + (T[p + 1] - T[o + 1]) * s; if (y < lo) lo = y; if (y > hi) hi = y; }
      }
    }
  }
  if (lo <= hi) { take(lo); take(hi); }
}
/** Where a line from (x, z) by (dx, dz), metres from the corner of the cell, crosses edges of the triangles: push(t), 0 < t < 1. */
export function edgesOn(lat, x, z, dx, dz, push) {
  const n = lat.wn, T = lat.wt, sx = (lat.x1 - lat.x0) / n, sz = (lat.z1 - lat.z0) / n;
  const i0 = Math.max(0, Math.floor(Math.min(x, x + dx) / sx)), i1 = Math.min(n - 1, Math.floor(Math.max(x, x + dx) / sx)), j0 = Math.max(0, Math.floor(Math.min(z, z + dz) / sz)), j1 = Math.min(n - 1, Math.floor(Math.max(z, z + dz) / sz));
  for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
    const q = j * n + i;
    for (let t = lat.wf[q], e = t + lat.wc[q]; t < e; t++) for (let c = 0; c < 3; c++) {
      const o = t * 9 + c * 3, p = t * 9 + (c + 1) % 3 * 3, ax = T[o], az = T[o + 2], ex = T[p] - ax, ez = T[p + 2] - az, det = dx * ez - dz * ex;
      if (det > -1e-9 && det < 1e-9) continue;
      const s = ((ax - x) * ez - (az - z) * ex) / det, u = ((ax - x) * dz - (az - z) * dx) / det;
      if (s > 0 && s < 1 && u >= -1e-6 && u <= 1 + 1e-6) push(s);
    }
  }
}
