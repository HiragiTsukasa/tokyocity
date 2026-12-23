// The ground surface of one world cell.
//
// A cell (see CONFIG.CELLS) is exactly PX × PX pixels of the elevation raster (64 at 8 cells per z14 tile and elevation
// zoom 15), and its borders fall on pixel edges. Each cell carries ONE height surface: a regular lattice of n × n quads,
// n ∈ {8, 16, 32, 64}, every quad split along the same diagonal (north-west → south-east). That piecewise-linear surface
// is the ground: the mesh that is drawn, every road / pavement / land-use layer laid on it, world.groundY() and the
// camera all evaluate these same triangles.
//
// Resolution. n is the smallest lattice that is close enough to the elevation data of the cell, judged from the data
// alone (chooseN): a level is accepted when at most 5 % of the cell's ground pixels are further than its tolerance from
// the lattice surface (0.5 m at n = 8, 1 m at 16, 2 m at 32). Flat lowland — a few decimetres of survey noise, the odd
// ramp or pit — stays at 8; ordinary slopes take 16; embankments, cuttings, moats, scarps and mountains take 32, and 64
// is left for the roughest mountain cells.
//
// Node heights. A node sits on a pixel corner. For the two fine levels its height is the mean of the four pixels
// around the corner (the bilinear value); for the coarse levels it is the MEDIAN of the s × s pixels around it (s = the
// node spacing in pixels), so a car-park ramp or a light well a few metres wide does not pull a 31 m facet down.
//
// Shared edges. Along the border of two cells the coarser cell's nodes are used by both: the finer cell's extra border
// nodes are linear interpolations of them, and the coarser cell draws its border triangles as fans through those points,
// so there are neither cracks nor T-junctions. Corner nodes take the coarsest of the four cells that meet there. All of
// it is a pure function of the elevation pixels (and of the node adjustments handed in by the caller), so two cells —
// also across a map-tile border — compute bit-identical border heights.

export const LEVELS = [8, 16, 32, 64];
/** Tolerance (m) of the levels 8, 16 and 32; 64 takes what is left. */
export const TOL = [0.5, 1.0, 2.0];
/** Share of a cell's ground pixels that may lie further than the tolerance from the lattice surface. */
export const OUTLIERS = 0.05;

const fround = Math.fround;
const MED = new Float32Array(64 * 64);

/**
 * Height (m) of the lattice node on pixel corner (I, J) — global pixel indices, the corner is the top-left corner of
 * pixel (I, J) — for a node spacing of s pixels. win: { i0, j0, w, h, data } as returned by Terrain.window().
 */
export function nodeHeight(win, I, J, s) {
  const d = win.data, w = win.w, a = (J - win.j0) * w + (I - win.i0);
  if (s <= 2) return 0.25 * (d[a - w - 1] + d[a - w] + d[a - 1] + d[a]);
  const r = s >> 1, k = s * s;
  let q = 0;
  for (let j = -r; j < r; j++) { const o = a + j * w; for (let i = -r; i < r; i++) MED[q++] = d[o + i]; }
  // insertion sort for the small windows, the native sort for 8 × 8 and larger
  if (k <= 16) {
    for (let i = 1; i < k; i++) { const v = MED[i]; let j = i - 1; while (j >= 0 && MED[j] > v) { MED[j + 1] = MED[j]; j--; } MED[j + 1] = v; }
  } else MED.subarray(0, k).sort();
  return 0.5 * (MED[(k >> 1) - 1] + MED[k >> 1]);
}

const NODES = new Float32Array(33 * 33);
/**
 * Lattice resolution of the cell whose north-west pixel is (I0, J0): the smallest n ∈ LEVELS whose surface leaves at
 * most OUTLIERS of the cell's ground pixels further than TOL away. Needs the window to cover the cell plus PX / 16
 * pixels on every side. Water (void) pixels do not count; a cell that is nearly all water is 8.
 * @returns {number} n
 */
export function chooseN(win, I0, J0, PX) {
  const d = win.data, vd = win.voids, w = win.w, o0 = (J0 - win.j0) * w + (I0 - win.i0);
  let valid = 0;
  for (let j = 0; j < PX; j++) { const o = o0 + j * w; for (let i = 0; i < PX; i++) if (vd[o + i] !== 1) valid++; }
  if (valid < PX * PX * 0.06) return LEVELS[0];
  const allow = valid * OUTLIERS;
  for (let lv = 0; lv < 3; lv++) {
    const n = LEVELS[lv], s = PX / n, N1 = n + 1, tol = TOL[lv];
    if (s < 1) return n;
    for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++) NODES[j * N1 + i] = nodeHeight(win, I0 + i * s, J0 + j * s, s);
    let over = 0;
    const inv = 1 / s;
    scan:
    for (let qj = 0; qj < n; qj++) for (let qi = 0; qi < n; qi++) {
      const k = qj * N1 + qi, h00 = NODES[k], h10 = NODES[k + 1], h01 = NODES[k + N1], h11 = NODES[k + N1 + 1];
      for (let b = 0; b < s; b++) {
        const o = o0 + (qj * s + b) * w + qi * s, fv = (b + 0.5) * inv;
        for (let a = 0; a < s; a++) {
          if (vd[o + a] === 1) continue;
          const fu = (a + 0.5) * inv;
          const e = (fu >= fv ? h00 + fu * (h10 - h00) + fv * (h11 - h10) : h00 + fv * (h01 - h00) + fu * (h11 - h01)) - d[o + a];
          if ((e > tol || e < -tol) && ++over > allow) break scan;
        }
      }
    }
    if (over <= allow) return n;
  }
  return LEVELS[3];
}

/** One cell's surface. Row j = 0 is the north edge (z0), column i = 0 the west edge (x0). */
export class Lattice {
  constructor(n, rect) {
    this.n = n;
    this.x0 = rect.x0; this.z0 = rect.z0; this.x1 = rect.x1; this.z1 = rect.z1;
    this.sx = (rect.x1 - rect.x0) / n; this.sz = (rect.z1 - rect.z0) / n;   // node spacing (m)
    this.ix = n / (rect.x1 - rect.x0); this.iz = n / (rect.z1 - rect.z0);
    this.h = new Float32Array((n + 1) * (n + 1));       // node heights (world y)
    this.nrm = new Int8Array((n + 1) * (n + 1) * 3);    // smooth node normals × 127
    this.nb = [n, n, n, n];                             // lattice resolution of the north, east, south, west neighbour
    this.free = null;                                   // Uint8 per node: 1 where the caller may adjust the height (see buildLattice)
    this.ymin = 0; this.ymax = 0;
    this.quality = 0;                                   // terrain QUALITY of the elevation data it was made from
  }
  /** Surface height (world y) at a world position; positions outside the cell continue the border triangles. */
  heightAt(x, z) {
    const n = this.n, fx = (x - this.x0) * this.ix, fz = (z - this.z0) * this.iz;
    let i = Math.floor(fx), j = Math.floor(fz);
    if (i < 0) i = 0; else if (i >= n) i = n - 1;
    if (j < 0) j = 0; else if (j >= n) j = n - 1;
    const u = fx - i, v = fz - j, h = this.h, k = j * (n + 1) + i, h00 = h[k], h11 = h[k + n + 2];
    return u >= v ? h00 + u * (h[k + 1] - h00) + v * (h11 - h[k + 1]) : h00 + v * (h[k + n + 1] - h00) + u * (h11 - h[k + n + 1]);
  }
  /**
   * Unit normal of the surface triangle under a world position, written to out {x, y, z}; out.slope = rise / run of
   * that triangle (0 = level, 1 = 45°).
   */
  normalAt(x, z, out = {}) {
    const n = this.n, fx = (x - this.x0) * this.ix, fz = (z - this.z0) * this.iz;
    let i = Math.floor(fx), j = Math.floor(fz);
    if (i < 0) i = 0; else if (i >= n) i = n - 1;
    if (j < 0) j = 0; else if (j >= n) j = n - 1;
    const u = fx - i, v = fz - j, h = this.h, k = j * (n + 1) + i;
    let gx, gz;
    if (u >= v) { gx = (h[k + 1] - h[k]) / this.sx; gz = (h[k + n + 2] - h[k + 1]) / this.sz; }
    else { gx = (h[k + n + 2] - h[k + n + 1]) / this.sx; gz = (h[k + n + 1] - h[k]) / this.sz; }
    const l = 1 / Math.sqrt(gx * gx + gz * gz + 1);
    out.x = -gx * l; out.y = l; out.z = -gz * l; out.slope = Math.sqrt(gx * gx + gz * gz);
    return out;
  }
  /** World position of node (i, j): identical for both cells that share a border node. */
  nodeX(i) { return this.x0 + (this.x1 - this.x0) * (i / this.n); }
  nodeZ(j) { return this.z0 + (this.z1 - this.z0) * (j / this.n); }
  /**
   * Lowest and highest surface height under a polygon (flat [x, z, …] world coordinates, closed implicitly), written
   * to out { min, max }. Exact for the part inside the cell: the surface is piecewise linear, so its extremes lie on
   * polygon vertices, on crossings of polygon edges with lattice lines, or on lattice nodes inside the polygon.
   * Parts outside the cell are measured on the continued border triangles.
   */
  rangeUnder(ring, out = {}) {
    const m = ring.length >> 1, n = this.n;
    let lo = Infinity, hi = -Infinity, bx0 = Infinity, bz0 = Infinity, bx1 = -Infinity, bz1 = -Infinity;
    const take = (y) => { if (y < lo) lo = y; if (y > hi) hi = y; };
    for (let a = 0, b = m - 1; a < m; b = a++) {
      const ax = ring[b * 2], az = ring[b * 2 + 1], bx = ring[a * 2], bz = ring[a * 2 + 1];
      take(this.heightAt(bx, bz));
      if (bx < bx0) bx0 = bx; if (bx > bx1) bx1 = bx; if (bz < bz0) bz0 = bz; if (bz > bz1) bz1 = bz;
      // crossings with the three families of lattice lines: u = const, v = const, u − v = const
      const u0 = (ax - this.x0) * this.ix, v0 = (az - this.z0) * this.iz, u1 = (bx - this.x0) * this.ix, v1 = (bz - this.z0) * this.iz;
      for (let f = 0; f < 3; f++) {
        const p0 = f === 0 ? u0 : f === 1 ? v0 : u0 - v0, p1 = f === 0 ? u1 : f === 1 ? v1 : u1 - v1;
        if (p0 === p1) continue;
        const lo2 = Math.min(p0, p1), hi2 = Math.max(p0, p1);
        for (let c = Math.max(f === 2 ? -n : 0, Math.ceil(lo2)); c <= Math.min(n, Math.floor(hi2)); c++) {
          const t = (c - p0) / (p1 - p0);
          take(this.heightAt(ax + (bx - ax) * t, az + (bz - az) * t));
        }
      }
    }
    // nodes inside the polygon
    const i0 = Math.max(0, Math.ceil((bx0 - this.x0) * this.ix)), i1 = Math.min(n, Math.floor((bx1 - this.x0) * this.ix));
    const j0 = Math.max(0, Math.ceil((bz0 - this.z0) * this.iz)), j1 = Math.min(n, Math.floor((bz1 - this.z0) * this.iz));
    for (let j = j0; j <= j1; j++) {
      const z = this.nodeZ(j);
      for (let i = i0; i <= i1; i++) {
        const x = this.nodeX(i);
        let inside = false;
        for (let a = 0, b = m - 1; a < m; b = a++) {
          const zi = ring[a * 2 + 1], zj = ring[b * 2 + 1];
          if ((zi > z) !== (zj > z) && x < (ring[b * 2] - ring[a * 2]) * (z - zi) / (zj - zi) + ring[a * 2]) inside = !inside;
        }
        if (inside) take(this.h[j * (n + 1) + i]);
      }
    }
    out.min = lo; out.max = hi;
    return out;
  }
}

/**
 * Builds the surface of cell (gx, gy).
 * @param win    elevation pixels around the cell: { i0, j0, w, h, data (m), voids, vscale } covering the cell plus
 *               PX / 16 + 1 pixels on every side (Terrain.window / windowPx)
 * @param PX     pixels per cell side
 * @param nOf    (gx, gy) => lattice resolution of a cell (chooseN); asked for the cell and its eight neighbours
 * @param rect   world rectangle { x0, z0, x1, z1 } of the cell (x0 west, z0 north)
 * @param adjust optional (lat) => void, called once the independent nodes are set and before the interpolated border
 *               nodes and the normals are derived: it may change lat.h[k] wherever lat.free[k] === 1. A border node is
 *               free only when every cell that shares it has at least `minFree` quads per side, so that all of them
 *               can apply the same adjustment; the caller must make that adjustment a pure function of the node's
 *               position (lat.nodeX / nodeZ) and of data both cells see.
 * @param minFree smallest n whose nodes may be adjusted (default: none)
 */
export function buildLattice(win, gx, gy, PX, nOf, rect, adjust, minFree = Infinity) {
  const n = nOf(gx, gy), N1 = n + 1, s = PX / n, I0 = gx * PX, J0 = gy * PX, vs = win.vscale === undefined ? 1 : win.vscale;
  const lat = new Lattice(n, rect), h = lat.h;
  const nN = nOf(gx, gy - 1), nE = nOf(gx + 1, gy), nS = nOf(gx, gy + 1), nW = nOf(gx - 1, gy);
  lat.nb = [nN, nE, nS, nW];
  const free = lat.free = new Uint8Array(N1 * N1);
  const canAdjust = n >= minFree ? 1 : 0;
  // interior nodes
  for (let j = 1; j < n; j++) for (let i = 1; i < n; i++) { h[j * N1 + i] = fround(nodeHeight(win, I0 + i * s, J0 + j * s, s) * vs); free[j * N1 + i] = canAdjust; }
  // corner nodes: the coarsest of the four cells around the corner decides
  const corner = (i, j, a, b, c) => {
    const m = Math.min(n, a, b, c);
    h[j * N1 + i] = fround(nodeHeight(win, I0 + i * s, J0 + j * s, PX / m) * vs);
    free[j * N1 + i] = m >= minFree ? 1 : 0;
  };
  corner(0, 0, nN, nW, nOf(gx - 1, gy - 1)); corner(n, 0, nN, nE, nOf(gx + 1, gy - 1));
  corner(0, n, nS, nW, nOf(gx - 1, gy + 1)); corner(n, n, nS, nE, nOf(gx + 1, gy + 1));
  // border nodes that exist on the coarser side's lattice
  const edges = [[nN, 1, 0, 0, 0], [nE, 0, 1, n, 0], [nS, 1, 0, 0, n], [nW, 0, 1, 0, 0]];   // [neighbour n, di, dj, i0, j0]
  for (let e = 0; e < 4; e++) {
    const E = edges[e], m = Math.min(n, E[0]), q = n / m, se = PX / m, f = m >= minFree ? 1 : 0;
    for (let k = q; k < n; k += q) {
      const i = E[3] + E[1] * k, j = E[4] + E[2] * k;
      h[j * N1 + i] = fround(nodeHeight(win, I0 + i * s, J0 + j * s, se) * vs); free[j * N1 + i] = f;
    }
  }
  if (adjust) {
    adjust(lat);
    for (let k = 0; k < h.length; k++) h[k] = fround(h[k]);
  }
  // the finer side's extra border nodes: on the straight line between the coarser side's nodes
  for (let e = 0; e < 4; e++) {
    const E = edges[e], m = Math.min(n, E[0]), q = n / m;
    if (q === 1) continue;
    for (let k = 0; k < n; k++) {
      const r = k % q;
      if (!r) continue;
      const k0 = k - r, a = h[(E[4] + E[2] * k0) * N1 + E[3] + E[1] * k0], b = h[(E[4] + E[2] * (k0 + q)) * N1 + E[3] + E[1] * (k0 + q)];
      const o = (E[4] + E[2] * k) * N1 + E[3] + E[1] * k;
      h[o] = fround(edgePoint(a, b, r, q)); free[o] = 0;
    }
  }
  finishLattice(lat, win, I0, J0, PX);
  return lat;
}
/** Height of the r-th of q − 1 points between two border nodes a and b (the one expression both cells use). */
export function edgePoint(a, b, r, q) { return a + (b - a) * (r / q); }

// normals (interior: central differences of the lattice; border: of the elevation data, the same for both cells) and range
function finishLattice(lat, win, I0, J0, PX) {
  const n = lat.n, N1 = n + 1, h = lat.h, nr = lat.nrm, s = PX / n, vs = win.vscale === undefined ? 1 : win.vscale;
  let lo = Infinity, hi = -Infinity;
  for (let k = 0; k < h.length; k++) { const v = h[k]; if (v < lo) lo = v; if (v > hi) hi = v; }
  lat.ymin = lo; lat.ymax = hi;
  const e = Math.max(1, Math.min(8, s)), ex = lat.sx * e / s, ez = lat.sz * e / s;   // border stencil: e pixels each way
  for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++) {
    let gx, gz;
    if (i > 0 && i < n && j > 0 && j < n) {
      gx = (h[j * N1 + i + 1] - h[j * N1 + i - 1]) / (2 * lat.sx); gz = (h[(j + 1) * N1 + i] - h[(j - 1) * N1 + i]) / (2 * lat.sz);
    } else {
      const I = I0 + i * s, J = J0 + j * s;
      gx = (nodeHeight(win, I + e, J, 1) - nodeHeight(win, I - e, J, 1)) * vs / (2 * ex); gz = (nodeHeight(win, I, J + e, 1) - nodeHeight(win, I, J - e, 1)) * vs / (2 * ez);
    }
    const l = 127 / Math.sqrt(gx * gx + gz * gz + 1), o = (j * N1 + i) * 3;
    nr[o] = Math.round(-gx * l); nr[o + 1] = Math.round(l); nr[o + 2] = Math.round(-gz * l);
  }
}

/**
 * Calls fn(V, quad, half, K) for every triangle of the surface as it is drawn (counter-clockwise seen from above).
 * V holds the three corners as [x, z, y, nx, ny, nz] × 3 (world position, smooth normal × 127); K their node indices
 * (j · (n + 1) + i, or −1 for a point that only exists on the finer neighbour's lattice); quad = j · n + i and half = 0
 * for the south-west triangle of the quad (NW, SW, SE), 1 for the north-east one (NW, SE, NE). Border triangles next to
 * a finer neighbour are split into fans through that neighbour's border nodes; the pieces are coplanar with the plain
 * triangle, so heightAt() is unaffected and there is no T-junction along the border.
 */
export function forEachTriangle(lat, fn) {
  const n = lat.n, N1 = n + 1, h = lat.h, nr = lat.nrm, nb = lat.nb;
  const rN = Math.max(1, nb[0] / n), rE = Math.max(1, nb[1] / n), rS = Math.max(1, nb[2] / n), rW = Math.max(1, nb[3] / n);
  const V = new Float64Array(18), K = new Int32Array(3);
  const C = new Float64Array(6 * 20), CK = new Int32Array(20);
  let m = 0;
  const node = (x, z, k) => { const o = m * 6; CK[m++] = k; C[o] = x; C[o + 1] = z; C[o + 2] = h[k]; C[o + 3] = nr[k * 3]; C[o + 4] = nr[k * 3 + 1]; C[o + 5] = nr[k * 3 + 2]; };
  // r-th of q − 1 points on the border between nodes ka and kb
  const mid = (x, z, ka, kb, r, q) => {
    const o = m * 6, t = r / q;
    CK[m++] = -1;
    C[o] = x; C[o + 1] = z; C[o + 2] = fround(edgePoint(h[ka], h[kb], r, q));
    C[o + 3] = nr[ka * 3] + (nr[kb * 3] - nr[ka * 3]) * t; C[o + 4] = nr[ka * 3 + 1] + (nr[kb * 3 + 1] - nr[ka * 3 + 1]) * t; C[o + 5] = nr[ka * 3 + 2] + (nr[kb * 3 + 2] - nr[ka * 3 + 2]) * t;
  };
  const tri = (a, b, c, quad, half) => {
    for (let q = 0; q < 6; q++) { V[q] = C[a * 6 + q]; V[6 + q] = C[b * 6 + q]; V[12 + q] = C[c * 6 + q]; }
    K[0] = CK[a]; K[1] = CK[b]; K[2] = CK[c];
    fn(V, quad, half, K);
  };
  const dx = lat.x1 - lat.x0, dz = lat.z1 - lat.z0;
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const k00 = j * N1 + i, k10 = k00 + 1, k01 = k00 + N1, k11 = k01 + 1, quad = j * n + i;
    const x0 = lat.nodeX(i), x1 = lat.nodeX(i + 1), z0 = lat.nodeZ(j), z1 = lat.nodeZ(j + 1);
    const w = i === 0 && rW > 1, so = j === n - 1 && rS > 1, ea = i === n - 1 && rE > 1, no = j === 0 && rN > 1;
    // south-west triangle: chain NW, (west points), SW, (south points), SE
    m = 0;
    node(x0, z0, k00);
    if (w) for (let r = 1; r < rW; r++) mid(x0, lat.z0 + dz * ((j * rW + r) / (n * rW)), k00, k01, r, rW);
    node(x0, z1, k01);
    let cw = m - 1;                                   // SW
    if (so) for (let r = 1; r < rS; r++) mid(lat.x0 + dx * ((i * rS + r) / (n * rS)), z1, k01, k11, r, rS);
    node(x1, z1, k11);
    // fan from SE over NW … the last west point, then from that point over SW and the south chain
    for (let a = 0; a < cw - 1; a++) tri(m - 1, a, a + 1, quad, 0);
    for (let a = cw; a < m - 1; a++) tri(cw - 1, a, a + 1, quad, 0);
    // north-east triangle: chain SE, (east points going north), NE, (north points going west), NW
    m = 0;
    node(x1, z1, k11);
    if (ea) for (let r = rE - 1; r >= 1; r--) mid(x1, lat.z0 + dz * ((j * rE + r) / (n * rE)), k10, k11, r, rE);
    node(x1, z0, k10);
    cw = m - 1;                                       // NE
    if (no) for (let r = rN - 1; r >= 1; r--) mid(lat.x0 + dx * ((i * rN + r) / (n * rN)), z0, k00, k10, r, rN);
    node(x0, z0, k00);
    // fan from NW over SE … the last east point, then from that point over NE and the north chain
    for (let a = 0; a < cw - 1; a++) tri(m - 1, a, a + 1, quad, 1);
    for (let a = cw; a < m - 1; a++) tri(cw - 1, a, a + 1, quad, 1);
  }
}

/** A level surface (all nodes at height y): what a cell stands on when no elevation data can be had at all. */
export function flatLattice(rect, y = 0, n = LEVELS[0]) {
  const lat = new Lattice(n, rect);
  lat.h.fill(fround(y));
  for (let k = 1; k < lat.nrm.length; k += 3) lat.nrm[k] = 127;
  lat.ymin = lat.ymax = fround(y);
  return lat;
}
