// The ground surface of one world cell.
//
// A cell (see CONFIG.CELLS) is exactly PX × PX pixels of the elevation raster (64 at 8 cells per z14 tile and elevation
// zoom 15), and its borders fall on pixel edges. Each cell carries ONE height surface. That surface is the ground: the
// mesh that is drawn, every road / pavement / land-use layer laid on it, world.groundY() and the camera all evaluate
// the same triangles.
//
// Shape. The cell is divided like a quadtree into square BLOCKS of 64, 32, 16, 8, 4 or 2 pixels (248 m … 7.75 m). A
// block is two flat triangles, split along the diagonal that suits it: on a bank the one that runs with it, else the bank
// would get teeth. A block is kept whole when the elevation data inside it stays close to such a pair of triangles —
// within TOL_COARSE for all but a small share of its ground pixels (OUT) — and is divided into four otherwise
// (quadtree()). Flat lowland, with its few decimetres of survey noise, the odd ramp or light well, ends up as a handful of
// large blocks; a street that climbs a hill as a few blocks along its even gradient; embankments, cuttings, moats, scarps
// and mountain sides take the small ones. The division is judged from the elevation pixels of the cell alone, so every
// cell that needs to know its neighbour's blocks along the common border finds the same answer.
//
// Where a street, level across, lies beside ground of another height, even the smallest of these blocks would tilt it.
// There the blocks at its edge are divided further, down to half a pixel (1.94 m; js/streets.js decides where).
//
// Because large blocks really are flat, a road or a pavement lying on one needs no cutting at all: geometry draped on
// the surface (js/drape.js) is cut only where the surface bends — on block edges and on the diagonals.
//
// Node heights. A node sits on a pixel corner and its height is the median of the 4 × 4 pixels around it, whatever the
// size of the blocks that meet there (so the test above measures the surface that is used). A corner of a small block
// that lies on the edge of a larger one ("hanging" node) is put on that edge's straight line, here and across cell
// borders alike, so the surface has no cracks; the larger block is drawn as a fan through those points, so there are
// no T-junctions either. All of it is a pure function of the elevation pixels (and of the node adjustments handed in by
// the caller), so two cells — also across a map-tile border — compute bit-identical border heights.
//
// Storage. The heights are kept as a regular lattice of n × n quads, n = PX / (2 · smallest block of the cell) … the
// spacing of the cell's smallest block; nodes inside a larger block lie on its two triangles. heightAt() therefore is a
// plain array look-up; lv tells which block a lattice quad belongs to, dg along which diagonal that block is split.

import { due, run } from './step.js?v=10';
import { triAt, heightIn, normalIn, heightsUnder } from './wallsquares.js?v=10';

/** Smallest block, in elevation pixels … */
export const PXMIN = 2;
/** … and into how many parts along its side it can be divided beside a street (js/streets.js). */
export const FINE = 4;
/** Tolerance (m) of blocks of 8 pixels and more, and of 4-pixel blocks; and of the strip along open water (pixels marked BANK by js/water.js). */
export const TOL_COARSE = 0.6, TOL_FINE = 1.0, TOL_BANK = 0.3;
/** Mark of a pixel on the bank of open water in the window's `voids`. */
export const BANK = 4;
/** Share of a block's ground pixels that may lie further than the tolerance from its two triangles (S = block size in pixels). */
export function OUT(S) { return S >= 64 ? 0.03 : S >= 32 ? 0.04 : S >= 16 ? 0.06 : S >= 8 ? 0.08 : 0.0625; }

const fround = Math.fround;
const MED = new Float32Array(64 * 64);

/**
 * Robust ground height (m) at pixel corner (I, J) — global pixel indices, the corner is the top-left corner of pixel
 * (I, J): the median of the s × s pixels around it (s ≤ 2: the mean of the four pixels that meet there).
 * win: { i0, j0, w, h, data } as returned by Terrain.windowPx().
 */
export function nodeHeight(win, I, J, s) {
  const d = win.data, w = win.w, a = (J - win.j0) * w + (I - win.i0);
  if (s <= 2) return 0.25 * (d[a - w - 1] + d[a - w] + d[a - 1] + d[a]);
  const r = s >> 1, k = s * s;
  let q = 0;
  for (let j = -r; j < r; j++) { const o = a + j * w; for (let i = -r; i < r; i++) MED[q++] = d[o + i]; }
  if (k <= 16) {
    for (let i = 1; i < k; i++) { const v = MED[i]; let j = i - 1; while (j >= 0 && MED[j] > v) { MED[j + 1] = MED[j]; j--; } MED[j + 1] = v; }
  } else MED.subarray(0, k).sort();
  return 0.5 * (MED[(k >> 1) - 1] + MED[k >> 1]);
}
/** Pixels of the median window of a node (see nodeHeight). */
export const NODE_WINDOW = 4;
/** … at a corner of a pixel or half way between two or four of them. */
export function nodeBetween(win, I, J, s) {
  const i = Math.floor(I), j = Math.floor(J), u = I > i, v = J > j, a = nodeHeight(win, i, j, s);
  if (!u && !v) return a;
  if (!v) return 0.5 * (a + nodeHeight(win, i + 1, j, s));
  if (!u) return 0.5 * (a + nodeHeight(win, i, j + 1, s));
  return 0.25 * (a + nodeHeight(win, i + 1, j, s) + nodeHeight(win, i, j + 1, s) + nodeHeight(win, i + 1, j + 1, s));
}
/** Diagonal of a small block: 1 where the one from north-east to south-west lies more nearly level than the other (a bank runs with it). */
export function diagonal(h00, h10, h01, h11) { return Math.abs(h10 - h01) < Math.abs(h00 - h11) - 0.005 ? 1 : 0; }

let QH = new Float32Array(65 * 65);
/**
 * Block division of the cell whose north-west pixel is (I0, J0). Needs the window to cover the cell plus 2 pixels on
 * every side. Water (void) pixels do not count. fine: optional (PX / PXMIN)² entries, 1 where only the smallest blocks
 * will do (along railway tracks, whose bed is levelled more exactly than the tolerance of the larger ones).
 * @returns {Uint8Array} (PX / PXMIN)² entries, row by row from the north-west: the side, in units of PXMIN pixels, of
 *          the block that covers that place (1, 2, 4, …)
 */
export function quadtree(win, I0, J0, PX, fine) {
  const NB = PX / PXMIN, map = new Uint8Array(NB * NB), N1 = PX + 1;
  if (QH.length < N1 * N1) QH = new Float32Array(N1 * N1);
  QH.fill(NaN, 0, N1 * N1);
  const d = win.data, vd = win.voids, w = win.w, o0 = (J0 - win.j0) * w + (I0 - win.i0);
  const H = (i, j) => { const k = j * N1 + i; let v = QH[k]; if (v !== v) v = QH[k] = nodeHeight(win, I0 + i, J0 + j, NODE_WINDOW); return v; };
  const rec = (i0, j0, S) => {
    let whole = S <= PXMIN, split = false;
    if (fine && !whole) for (let b = j0 / PXMIN, z = S / PXMIN, e = b + z; b < e && !split; b++) for (let a = i0 / PXMIN, c = a + z; a < c; a++) if (fine[b * NB + a]) { split = true; break; }
    if (!whole && !split) {
      const h00 = H(i0, j0), h10 = H(i0 + S, j0), h01 = H(i0, j0 + S), h11 = H(i0 + S, j0 + S), inv = 1 / S, tol = S >= 8 ? TOL_COARSE : TOL_FINE;
      let valid = 0, over = 0, bank = 0, off = 0, over1 = 0, off1 = 0;     // (…1: with the other diagonal)
      const most = S * S * OUT(S);
      for (let b = 0; b < S && (over <= most || over1 <= most); b++) {
        const o = o0 + (j0 + b) * w + i0, fv = (b + 0.5) * inv;
        for (let a = 0; a < S; a++) {
          const vk = vd[o + a];
          if (vk === 1) continue;
          valid++;
          const fu = (a + 0.5) * inv;
          const e = (fu >= fv ? h00 + fu * (h10 - h00) + fv * (h11 - h10) : h00 + fv * (h01 - h00) + fu * (h11 - h01)) - d[o + a];
          const f = (fu + fv <= 1 ? h00 + fu * (h10 - h00) + fv * (h01 - h00) : h11 + (1 - fu) * (h01 - h11) + (1 - fv) * (h10 - h11)) - d[o + a];
          if (e > tol || e < -tol) over++;
          if (f > tol || f < -tol) over1++;
          if (vk === BANK) { bank++; if (e > TOL_BANK || e < -TOL_BANK) off++; if (f > TOL_BANK || f < -TOL_BANK) off1++; }
        }
      }
      const lim = Math.floor(valid * OUT(S)), limB = Math.floor(bank * 0.12);
      whole = (over <= lim && off <= limB) || (over1 <= lim && off1 <= limB);
    }
    if (whole) {
      const z = S / PXMIN, a0 = i0 / PXMIN, b0 = j0 / PXMIN;
      for (let b = 0; b < z; b++) map.fill(z, (b0 + b) * NB + a0, (b0 + b) * NB + a0 + z);
    } else { const h = S >> 1; rec(i0, j0, h); rec(i0 + h, j0, h); rec(i0, j0 + h, h); rec(i0 + h, j0 + h, h); }
  };
  rec(0, 0, PX);
  return map;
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
    this.lv = new Uint8Array(n * n).fill(1);            // per lattice quad: side (in lattice quads) of the block it belongs to
    this.dg = new Uint8Array(n * n);                    // … and that block's diagonal: 0 north-west → south-east, 1 north-east → south-west
    this.turned = false;                                // is there any block with the second one?
    if (rect.dg && rect.n === n) { this.dg.set(rect.dg); this.turned = rect.turned; }   // (a surface laid over another one: js/beds.js)
    this.q = 1;                                         // units per lattice quad (PXMIN pixels, or 1 / FINE of that in a cell with finer blocks)
    this.eb = null;                                     // [north, east, south, west]: the neighbour's block sides along the border (in units, per unit)
    this.ebn = null;                                    // … and the normals × 127 at every unit of the four borders
    this.free = null;                                   // Uint8 per node: 1 where the caller may adjust the height (see buildLattice)
    this.blocks = n * n;                                // number of blocks
    this.ymin = 0; this.ymax = 0;
    this.quality = 0;                                   // terrain QUALITY of the elevation data it was made from
    this.wc = null;                                     // squares in which retaining walls stand: triangles of their own (js/wallsquares.js)
  }
  /** Surface height (world y) at a world position; positions outside the cell continue the border triangles. */
  heightAt(x, z) {
    const n = this.n, fx = (x - this.x0) * this.ix, fz = (z - this.z0) * this.iz;
    let i = Math.floor(fx), j = Math.floor(fz);
    if (i < 0) i = 0; else if (i >= n) i = n - 1;
    if (j < 0) j = 0; else if (j >= n) j = n - 1;
    if (this.wc !== null) { const q = Math.floor(j / this.wz) * this.wn + Math.floor(i / this.wz); if (this.wc[q]) return heightIn(this, triAt(this, q, x - this.x0, z - this.z0), x - this.x0, z - this.z0); }
    const u = fx - i, v = fz - j, h = this.h, k = j * (n + 1) + i, h00 = h[k], h11 = h[k + n + 2];
    if (this.dg[j * n + i]) return u + v <= 1 ? h00 + u * (h[k + 1] - h00) + v * (h[k + n + 1] - h00) : h11 + (1 - u) * (h[k + n + 1] - h11) + (1 - v) * (h[k + 1] - h11);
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
    if (this.wc !== null) { const q = Math.floor(j / this.wz) * this.wn + Math.floor(i / this.wz); if (this.wc[q]) return normalIn(this, triAt(this, q, x - this.x0, z - this.z0), out); }
    const u = fx - i, v = fz - j, h = this.h, k = j * (n + 1) + i;
    let gx, gz;
    if (this.dg[j * n + i] ? u + v <= 1 : false) { gx = (h[k + 1] - h[k]) / this.sx; gz = (h[k + n + 1] - h[k]) / this.sz; }
    else if (this.dg[j * n + i]) { gx = (h[k + n + 2] - h[k + n + 1]) / this.sx; gz = (h[k + n + 2] - h[k + 1]) / this.sz; }
    else if (u >= v) { gx = (h[k + 1] - h[k]) / this.sx; gz = (h[k + n + 2] - h[k + 1]) / this.sz; }
    else { gx = (h[k + n + 2] - h[k + n + 1]) / this.sx; gz = (h[k + n + 1] - h[k]) / this.sz; }
    const l = 1 / Math.sqrt(gx * gx + gz * gz + 1);
    out.x = -gx * l; out.y = l; out.z = -gz * l; out.slope = Math.sqrt(gx * gx + gz * gz);
    return out;
  }
  /** World position of node (i, j): identical for both cells that share a border node. */
  nodeX(i) { return this.x0 + (this.x1 - this.x0) * (i / this.n); }
  nodeZ(j) { return this.z0 + (this.z1 - this.z0) * (j / this.n); }
  /**
   * Lowest and highest surface height under the part of a polygon that lies inside the cell (flat [x, z, …] world
   * coordinates, closed implicitly), written to out { min, max, outside }. Exact: the surface is piecewise linear, so
   * its extremes lie on polygon vertices, on crossings of polygon edges with lattice lines (the cell border included),
   * or on lattice nodes inside the polygon. outside = true when the polygon reaches beyond the cell (that part is not
   * measured); min = Infinity when nothing of it is inside.
   */
  rangeUnder(ring, out = {}) {
    const m = ring.length >> 1, n = this.n, E = 1e-7;
    let lo = Infinity, hi = -Infinity, bx0 = Infinity, bz0 = Infinity, bx1 = -Infinity, bz1 = -Infinity, outside = false;
    const take = (y) => { if (y < lo) lo = y; if (y > hi) hi = y; };
    for (let a = 0, b = m - 1; a < m; b = a++) {
      const ax = ring[b * 2], az = ring[b * 2 + 1], bx = ring[a * 2], bz = ring[a * 2 + 1];
      if (bx < bx0) bx0 = bx; if (bx > bx1) bx1 = bx; if (bz < bz0) bz0 = bz; if (bz > bz1) bz1 = bz;
      const u0 = (ax - this.x0) * this.ix, v0 = (az - this.z0) * this.iz, u1 = (bx - this.x0) * this.ix, v1 = (bz - this.z0) * this.iz;
      if (u1 < -E || u1 > n + E || v1 < -E || v1 > n + E) outside = true; else take(this.heightAt(bx, bz));
      // crossings with the families of lattice lines: u = const, v = const, u − v = const, u + v = const
      for (let f = 0; f < (this.turned ? 4 : 3); f++) {
        const p0 = f === 0 ? u0 : f === 1 ? v0 : f === 2 ? u0 - v0 : u0 + v0, p1 = f === 0 ? u1 : f === 1 ? v1 : f === 2 ? u1 - v1 : u1 + v1;
        if (p0 === p1) continue;
        const lo2 = Math.min(p0, p1), hi2 = Math.max(p0, p1);
        for (let c = Math.max(f === 2 ? -n : 0, Math.ceil(lo2)); c <= Math.min(f === 3 ? 2 * n : n, Math.floor(hi2)); c++) {
          const t = (c - p0) / (p1 - p0), u = u0 + (u1 - u0) * t, v = v0 + (v1 - v0) * t;
          if (u < -E || u > n + E || v < -E || v > n + E) continue;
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
    if (this.wc !== null) heightsUnder(this, ring, take);
    out.min = lo; out.max = hi; out.outside = outside;
    return out;
  }
}

/**
 * Builds the surface of cell (gx, gy).
 * @param win    elevation pixels around the cell: { i0, j0, w, h, data (m), voids, vscale } covering the cell, its four
 *               neighbours where mapOf has to work them out, and 3 pixels more (Terrain.windowPx)
 * @param PX     pixels per cell side
 * @param mapOf  (gx, gy) => block division of a cell (quadtree()); asked for the cell and its four edge neighbours
 * @param rect   world rectangle { x0, z0, x1, z1 } of the cell (x0 west, z0 north)
 * @param adjust optional (lat) => void, called once the independent nodes are set and before the hanging and inner
 *               nodes and the normals are derived: it may change lat.h[k] wherever lat.free[k] === 1. A node on the
 *               border is free in both cells or in neither; the caller must make its adjustment a pure function of the
 *               node's position (lat.nodeX / nodeZ) and of data both cells see.
 * @param divide optional (maps) => { own, eb } | null, asked first: the block division with some of the smallest blocks
 *               divided further. maps: those of the cell and of its neighbours in the north, east, south and west; own and
 *               eb like lat.lv and lat.eb below, but in units of PXMIN / FINE pixels (a generator may do as well).
 */
export function buildLattice(...a) { return run(latticeSteps(...a)); }
/** The same in small steps; adjust may be a generator. */
export function* latticeSteps(win, gx, gy, PX, mapOf, rect, adjust, divide) {
  const maps = [mapOf(gx, gy), mapOf(gx, gy - 1), mapOf(gx + 1, gy), mapOf(gx, gy + 1), mapOf(gx - 1, gy)];
  let more = divide ? divide(maps) : null;
  if (more && more.next) more = yield* more;
  const NB = PX / PXMIN * (more ? FINE : 1), own = more ? more.own : maps[0], I0 = gx * PX, J0 = gy * PX, vs = win.vscale === undefined ? 1 : win.vscale;
  let q = NB;
  for (let k = 0; k < own.length; k++) if (own[k] < q) q = own[k];
  const n = NB / q, N1 = n + 1, sp = PX / n;
  const lat = new Lattice(n, rect), h = lat.h, lv = lat.lv;
  lat.q = q;
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) lv[j * n + i] = own[j * q * NB + i * q] / q;
  // the neighbours' blocks along the four borders
  const eb = lat.eb = more ? more.eb : [new Uint8Array(NB), new Uint8Array(NB), new Uint8Array(NB), new Uint8Array(NB)];
  if (!more) for (let p = 0; p < NB; p++) { eb[0][p] = maps[1][(NB - 1) * NB + p]; eb[1][p] = maps[2][p * NB]; eb[2][p] = maps[3][p]; eb[3][p] = maps[4][p * NB + NB - 1]; }
  // hanging nodes: the largest block edge that has the node in its interior (hz = its length, ha = where it starts, hd = 1: it runs north-south)
  const nn = N1 * N1, hz = new Uint8Array(nn), ha = new Uint8Array(nn), hd = new Uint8Array(nn), free = lat.free = new Uint8Array(nn);
  const mark = (i, j, dir, start, z) => { const k = j * N1 + i; if (z > hz[k]) { hz[k] = z; ha[k] = start; hd[k] = dir; } };
  // (loops over all nodes stand in functions of their own: inside a generator the engine never makes them fast)
  let blocks = 0;
  const hang = () => { for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const z = lv[j * n + i];
    if ((i & (z - 1)) || (j & (z - 1))) continue;
    blocks++;
    for (let r = 1; r < z; r++) { mark(i + r, j, 0, i, z); mark(i + r, j + z, 0, i, z); mark(i, j + r, 1, j, z); mark(i + z, j + r, 1, j, z); }
  } };
  hang();
  lat.blocks = blocks;
  for (let e = 0; e < 4; e++) {
    const E = eb[e];
    for (let p = 0; p < NB;) {
      const zf = E[p];
      if (zf > q) {
        const z = zf / q, s0 = p / q;
        for (let r = 1; r < z; r++) { if (e === 0) mark(s0 + r, 0, 0, s0, z); else if (e === 2) mark(s0 + r, n, 0, s0, z); else if (e === 1) mark(n, s0 + r, 1, s0, z); else mark(0, s0 + r, 1, s0, z); }
      }
      p += zf;
    }
  }
  // independent nodes: block corners that hang on nothing
  h.fill(NaN);
  const corner = (i, j) => { const k = j * N1 + i; if (hz[k] === 0 && h[k] !== h[k]) { h[k] = fround(nodeBetween(win, I0 + i * sp, J0 + j * sp, NODE_WINDOW) * vs); free[k] = 1; } };
  const corners = () => { for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const z = lv[j * n + i];
    if ((i & (z - 1)) || (j & (z - 1))) continue;
    corner(i, j); corner(i + z, j); corner(i, j + z); corner(i + z, j + z);
  } };
  corners();
  if (due()) yield;
  if (adjust) {
    const g = adjust(lat);
    if (g && g.next) yield* g;
    for (let k = 0; k < nn; k++) if (free[k]) h[k] = fround(h[k]);
  }
  // hanging nodes, longest edge first (the ends of an edge hang, if at all, on longer ones)
  const straight = (z) => {
    for (let k = 0; k < nn; k++) {
      if (hz[k] !== z) continue;
      const i = k % N1, j = (k - i) / N1, s0 = ha[k];
      if (hd[k]) h[k] = fround(edgePoint(h[s0 * N1 + i], h[(s0 + z) * N1 + i], j - s0, z));
      else h[k] = fround(edgePoint(h[j * N1 + s0], h[j * N1 + s0 + z], i - s0, z));
    }
  };
  for (let z = n; z >= 2; z >>= 1) straight(z);
  if (due()) yield;
  // the diagonal of every block, and the nodes inside it on its two triangles
  const dg = lat.dg, W = win.w, o0 = (J0 - win.j0) * W + I0 - win.i0;
  const row = (j) => {
    for (let i = 0; i < n; i++) {
      const z = lv[j * n + i];
      if ((i & (z - 1)) || (j & (z - 1))) continue;
      const k = j * N1 + i, h00 = h[k], h10 = h[k + z], h01 = h[k + z * N1], h11 = h[k + z * N1 + z], S = z * sp;
      let t = 0;
      if (Math.abs(h00 + h11 - h10 - h01) > 0.02) {
        if (S <= PXMIN) t = diagonal(h00, h10, h01, h11);
        else {                                       // the one that the pixels lie closer to
          let e0 = 0, e1 = 0;
          for (let b = 0; b < S; b++) for (let a = 0, c = o0 + (j * sp + b) * W + i * sp, v = (b + 0.5) / S; a < S; a++) {
            const u = (a + 0.5) / S, y = win.data[c + a] * vs;
            if (win.voids[c + a] === 1) continue;
            const p = Math.abs((u >= v ? h00 + u * (h10 - h00) + v * (h11 - h10) : h00 + v * (h01 - h00) + u * (h11 - h01)) - y), r = Math.abs((u + v <= 1 ? h00 + u * (h10 - h00) + v * (h01 - h00) : h11 + (1 - u) * (h01 - h11) + (1 - v) * (h10 - h11)) - y);
            e0 += p < 2 ? p * p : 4; e1 += r < 2 ? r * r : 4;
          }
          if (e1 < e0 * 0.98) t = 1;
        }
      }
      if (t) { lat.turned = true; for (let b = 0; b < z; b++) dg.fill(1, (j + b) * n + i, (j + b) * n + i + z); }
      for (let b = 1; b < z; b++) for (let a = 1; a < z; a++) {
        const u = a / z, v = b / z;
        h[k + b * N1 + a] = fround(t ? (u + v <= 1 ? h00 + u * (h10 - h00) + v * (h01 - h00) : h11 + (1 - u) * (h01 - h11) + (1 - v) * (h10 - h11)) : u >= v ? h00 + u * (h10 - h00) + v * (h11 - h10) : h00 + v * (h01 - h00) + u * (h11 - h01));
      }
    }
  };
  for (let j = 0; j < n; j++) { if ((j & 15) === 0 && due()) yield; row(j); }
  if (due()) yield;
  finishLattice(lat, win, I0, J0, PX, NB);
  return lat;
}
/** Height of the r-th of q − 1 points between two nodes a and b of a block edge (the one expression every cell uses). */
export function edgePoint(a, b, r, q) { return a + (b - a) * (r / q); }

// normals (inside: central differences of the lattice; on the border: of the elevation data, the same for both cells) and range
function finishLattice(lat, win, I0, J0, PX, NB) {
  const n = lat.n, N1 = n + 1, h = lat.h, nr = lat.nrm, un = PX / NB, q = lat.q, vs = win.vscale === undefined ? 1 : win.vscale;
  let lo = Infinity, hi = -Infinity;
  for (let k = 0; k < h.length; k++) { const v = h[k]; if (v < lo) lo = v; if (v > hi) hi = v; }
  lat.ymin = lo; lat.ymax = hi;
  const ex = 2 * (lat.x1 - lat.x0) / PX, ez = 2 * (lat.z1 - lat.z0) / PX;          // border stencil: 2 pixels each way
  const ebn = lat.ebn = [new Int8Array((NB + 1) * 3), new Int8Array((NB + 1) * 3), new Int8Array((NB + 1) * 3), new Int8Array((NB + 1) * 3)];
  for (let e = 0; e < 4; e++) for (let p = 0; p <= NB; p++) {
    const I = I0 + (e === 1 ? PX : e === 3 ? 0 : p * un), J = J0 + (e === 0 ? 0 : e === 2 ? PX : p * un);
    const gx = (nodeBetween(win, I + 2, J, 1) - nodeBetween(win, I - 2, J, 1)) * vs / (2 * ex), gz = (nodeBetween(win, I, J + 2, 1) - nodeBetween(win, I, J - 2, 1)) * vs / (2 * ez);
    const l = 127 / Math.sqrt(gx * gx + gz * gz + 1), o = p * 3;
    ebn[e][o] = Math.round(-gx * l); ebn[e][o + 1] = Math.round(l); ebn[e][o + 2] = Math.round(-gz * l);
  }
  for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++) {
    const o = (j * N1 + i) * 3;
    if (i > 0 && i < n && j > 0 && j < n) {
      const gx = (h[j * N1 + i + 1] - h[j * N1 + i - 1]) / (2 * lat.sx), gz = (h[(j + 1) * N1 + i] - h[(j - 1) * N1 + i]) / (2 * lat.sz);
      const l = 127 / Math.sqrt(gx * gx + gz * gz + 1);
      nr[o] = Math.round(-gx * l); nr[o + 1] = Math.round(l); nr[o + 2] = Math.round(-gz * l);
    } else {
      const e = j === 0 ? 0 : j === n ? 2 : i === 0 ? 3 : 1, s = ((e & 1) ? j : i) * q * 3, B = ebn[e];
      nr[o] = B[s]; nr[o + 1] = B[s + 1]; nr[o + 2] = B[s + 2];
    }
  }
}

/**
 * Calls fn(V, quad, half, K) for every triangle of the surface as it is drawn (counter-clockwise seen from above).
 * V holds the three corners as [x, z, y, nx, ny, nz] × 3 (world position, smooth normal × 127); K their node indices
 * (j · (n + 1) + i, or −1 for a point that only exists on a finer neighbour cell's lattice); quad = j · n + i of the
 * block's north-west lattice quad and half = 0 for the south-west triangle of the block (NW, SW, SE), 1 for the
 * north-east one (NW, SE, NE); in a block split along its other diagonal 0 for the north-west (NE, NW, SW), 1 for the
 * south-east one (SW, SE, NE). A block triangle next to smaller blocks is split into a fan through their corners; the
 * pieces are coplanar with the plain triangle, so heightAt() is unaffected and there is no T-junction.
 * The triangles of the squares with walls (js/wallsquares.js) come last, with K = −1, −1, −1; a fifth argument tells the number under
 * which a fill that covers the triangle is recorded (js/drape.js: makeCover): 2 · quad + half, and 2 · n² + t for triangle t of them.
 */
export function forEachTriangle(lat, fn) {
  const n = lat.n, N1 = n + 1, h = lat.h, nr = lat.nrm, lv = lat.lv, q = lat.q, eb = lat.eb, ebn = lat.ebn, NBq = n * q;
  const V = new Float64Array(18), K = new Int32Array(3);
  let C = new Float64Array(6 * 80), CK = new Int32Array(80), T = new Float64Array(80);
  let m = 0;
  const dx = lat.x1 - lat.x0, dz = lat.z1 - lat.z0;
  const room = () => { if (m >= CK.length) { const c = new Float64Array(C.length * 2); c.set(C); C = c; const k = new Int32Array(CK.length * 2); k.set(CK); CK = k; } };
  const node = (i, j) => { room(); const k = j * N1 + i, o = m * 6; CK[m++] = k; C[o] = lat.nodeX(i); C[o + 1] = lat.nodeZ(j); C[o + 2] = h[k]; C[o + 3] = nr[k * 3]; C[o + 4] = nr[k * 3 + 1]; C[o + 5] = nr[k * 3 + 2]; };
  // point at unit p of border e, between the lattice nodes ka and kb of a block edge that is zz units long and starts at unit s0
  const mid = (e, p, ka, kb, s0, zz) => {
    room();
    const o = m * 6, B = ebn[e], f = p / NBq;
    CK[m++] = -1;
    C[o] = e === 1 ? lat.x1 : e === 3 ? lat.x0 : lat.x0 + dx * f; C[o + 1] = e === 0 ? lat.z0 : e === 2 ? lat.z1 : lat.z0 + dz * f;
    C[o + 2] = fround(edgePoint(h[ka], h[kb], p - s0, zz));
    C[o + 3] = B[p * 3]; C[o + 4] = B[p * 3 + 1]; C[o + 5] = B[p * 3 + 2];
  };
  // offsets (lattice quads, or units on a cell border: neg) of the points strictly inside one edge of block (i0, j0, z); count returned
  let onBorder = false;
  const inner = (e, i0, j0, z) => {
    let c = 0;
    const cellEdge = e === 0 ? j0 === 0 : e === 2 ? j0 + z === n : e === 3 ? i0 === 0 : i0 + z === n;
    onBorder = cellEdge;
    if (cellEdge) {
      if (!eb) return 0;
      const E = eb[e], s0 = ((e & 1) ? j0 : i0) * q, zz = z * q;
      if (E[s0] >= zz) return 0;
      for (let p = s0 + E[s0]; p < s0 + zz; p += E[p]) { if (c >= T.length) { const t = new Float64Array(T.length * 2); t.set(T); T = t; } T[c++] = p; }
      return c;
    }
    for (let r = 0; r < z;) {
      const zo = e === 0 ? lv[(j0 - 1) * n + i0 + r] : e === 2 ? lv[(j0 + z) * n + i0 + r] : e === 3 ? lv[(j0 + r) * n + i0 - 1] : lv[(j0 + r) * n + i0 + z];
      if (zo >= z) return 0;
      r += zo;
      if (r < z) T[c++] = r;
    }
    return c;
  };
  // pushes the inner points of edge e, forward (north → south, west → east) or backward
  const chain = (e, i0, j0, z, back) => {
    const c = inner(e, i0, j0, z);
    if (!c) return;
    const border = onBorder;
    const ka = e === 0 ? j0 * N1 + i0 : e === 2 ? (j0 + z) * N1 + i0 : e === 3 ? j0 * N1 + i0 : j0 * N1 + i0 + z;
    const kb = (e & 1) ? ka + z * N1 : ka + z, s0 = ((e & 1) ? j0 : i0) * q;
    for (let a = 0; a < c; a++) {
      const t = T[back ? c - 1 - a : a];
      if (border) {
        if (t % q === 0) { const r = t / q; if (e & 1) node(e === 3 ? 0 : n, r); else node(r, e === 0 ? 0 : n); }
        else mid(e, t, ka, kb, s0, z * q);
      } else if (e & 1) node(e === 3 ? i0 : i0 + z, j0 + t); else node(i0 + t, e === 0 ? j0 : j0 + z);
    }
  };
  const tri = (a, b, c, quad, half) => {
    for (let k = 0; k < 6; k++) { V[k] = C[a * 6 + k]; V[6 + k] = C[b * 6 + k]; V[12 + k] = C[c * 6 + k]; }
    K[0] = CK[a]; K[1] = CK[b]; K[2] = CK[c];
    fn(V, quad, half, K, quad * 2 + half);
  };
  const squares = [];
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const z = lv[j * n + i];
    if ((i & (z - 1)) || (j & (z - 1))) continue;
    const quad = j * n + i;
    if (lat.wc !== null && lat.wc[(j / lat.wz) * lat.wn + i / lat.wz] && z === lat.wz) { squares.push(i, j); continue; }
    if (lat.dg[quad]) {
      // the same with the other diagonal: north-west triangle NE, (north points going west), NW, (west points), SW …
      m = 0;
      node(i + z, j); chain(0, i, j, z, true); node(i, j);
      let c = m - 1;
      chain(3, i, j, z, false); node(i, j + z);
      for (let a = 0; a < c - 1; a++) tri(m - 1, a, a + 1, quad, 0);
      for (let a = c; a < m - 1; a++) tri(c - 1, a, a + 1, quad, 0);
      // … and south-east triangle SW, (south points), SE, (east points going north), NE
      m = 0;
      node(i, j + z); chain(2, i, j, z, false); node(i + z, j + z);
      c = m - 1;
      chain(1, i, j, z, true); node(i + z, j);
      for (let a = 0; a < c - 1; a++) tri(m - 1, a, a + 1, quad, 1);
      for (let a = c; a < m - 1; a++) tri(c - 1, a, a + 1, quad, 1);
      continue;
    }
    // south-west triangle: chain NW, (west points), SW, (south points), SE
    m = 0;
    node(i, j); chain(3, i, j, z, false); node(i, j + z);
    let cw = m - 1;                                   // SW
    chain(2, i, j, z, false); node(i + z, j + z);
    // fan from SE over NW … the last west point, then from that point over SW and the south chain
    for (let a = 0; a < cw - 1; a++) tri(m - 1, a, a + 1, quad, 0);
    for (let a = cw; a < m - 1; a++) tri(cw - 1, a, a + 1, quad, 0);
    // north-east triangle: chain SE, (east points going north), NE, (north points going west), NW
    m = 0;
    node(i + z, j + z); chain(1, i, j, z, true); node(i + z, j);
    cw = m - 1;                                       // NE
    chain(0, i, j, z, true); node(i, j);
    // fan from NW over SE … the last east point, then from that point over NE and the north chain
    for (let a = 0; a < cw - 1; a++) tri(m - 1, a, a + 1, quad, 1);
    for (let a = cw; a < m - 1; a++) tri(cw - 1, a, a + 1, quad, 1);
  }
  // the squares with walls. Smaller blocks beside one have corners on its edges: a triangle there is split at them
  const W = lat.wt, z = lat.wz, nm = { x: 0, y: 0, z: 0, slope: 0 }, side = [];
  for (let s = 0; s < squares.length; s += 2) {
    const i = squares[s], j = squares[s + 1], q = (j / z) * lat.wn + i / z, X0 = lat.nodeX(i) - lat.x0, X1 = lat.nodeX(i + z) - lat.x0, Z0 = lat.nodeZ(j) - lat.z0, Z1 = lat.nodeZ(j + z) - lat.z0;
    for (let e = 0; e < 4; e++) { const c = inner(e, i, j, z), a = side[e] = []; for (let k = 0; k < c; k++) a.push(onBorder ? (T[k] - ((e & 1) ? j : i) * q) / (z * q) : T[k] / z); }
    for (let t = lat.wf[q], end = t + lat.wc[q]; t < end; t++) {
      normalIn(lat, t, nm);
      m = 0;
      let extra = false;
      for (let c = 0; c < 3; c++) {
        const o = t * 9 + c * 3, p = t * 9 + (c + 1) % 3 * 3, ax = W[o], ay = W[o + 1], az = W[o + 2], bx = W[p], by = W[p + 1], bz = W[p + 2];
        const put = (x, y, zz) => { room(); const k = m * 6; CK[m++] = -1; C[k] = lat.x0 + x; C[k + 1] = lat.z0 + zz; C[k + 2] = y; C[k + 3] = nm.x * 127; C[k + 4] = nm.y * 127; C[k + 5] = nm.z * 127; };
        put(ax, ay, az);
        const e = az < Z0 + 1e-3 && bz < Z0 + 1e-3 ? 0 : az > Z1 - 1e-3 && bz > Z1 - 1e-3 ? 2 : ax < X0 + 1e-3 && bx < X0 + 1e-3 ? 3 : ax > X1 - 1e-3 && bx > X1 - 1e-3 ? 1 : -1;
        if (e < 0 || !side[e].length) continue;
        const f0 = e & 1 ? (az - Z0) / (Z1 - Z0) : (ax - X0) / (X1 - X0), f1 = e & 1 ? (bz - Z0) / (Z1 - Z0) : (bx - X0) / (X1 - X0), S = side[e];
        for (let k = 0; k < S.length; k++) { const f = S[f1 > f0 ? k : S.length - 1 - k], r = (f - f0) / (f1 - f0); if (r > 1e-4 && r < 1 - 1e-4) { put(ax + (bx - ax) * r, ay + (by - ay) * r, az + (bz - az) * r); extra = true; } }
      }
      const quad = j * n + i, id = 2 * n * n + t;
      if (!extra) { for (let k = 0; k < 18; k++) V[k] = C[k]; K[0] = K[1] = K[2] = -1; fn(V, quad, 0, K, id); continue; }
      // (from the middle: no piece without area, whichever of its edges carry points)
      const g = [0, 0, 0]; for (let c = 0; c < 3; c++) for (let k = 0; k < 3; k++) g[k] += (k === 0 ? lat.x0 + W[t * 9 + c * 3] : k === 1 ? lat.z0 + W[t * 9 + c * 3 + 2] : W[t * 9 + c * 3 + 1]) / 3;
      K[0] = K[1] = K[2] = -1;
      for (let a = 0; a < m; a++) { const b = (a + 1) % m; for (let k = 0; k < 6; k++) { V[k] = k < 3 ? g[k] : C[k]; V[6 + k] = C[a * 6 + k]; V[12 + k] = C[b * 6 + k]; } fn(V, quad, 0, K, id); }
    }
  }
}

/** A level surface (one block at height y): what a cell stands on when no elevation data can be had at all. */
export function flatLattice(rect, y = 0) {
  const lat = new Lattice(1, rect);
  lat.h.fill(fround(y));
  for (let k = 1; k < lat.nrm.length; k += 3) lat.nrm[k] = 127;
  lat.ymin = lat.ymax = fround(y);
  lat.blocks = 1;
  return lat;
}
