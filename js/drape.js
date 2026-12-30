// Laying flat geometry on the ground.
//
// Every flat layer of a cell — land-use and park fills, water, carriageways, junction patches, pavements with their
// kerbs, rail beds, road paint, fences — is first built as it would lie on a level plain (y = the layer's small offset),
// exactly as before the world had relief. drape() then cuts each of those triangles and quads where the cell's surface
// (js/lattice.js) bends — along the edges of its blocks and along their diagonals — and lifts every vertex by the
// surface height under it. The result is a parallel copy of the ground at the layer's offset: it can neither sink into
// a slope nor hover over a hollow, because it bends exactly where the ground mesh bends. On a large flat block nothing
// is cut at all.
//
// Cutting against the cell's own surface also trims everything to the cell rectangle, so a road that runs along a cell
// border is drawn half by each cell (each on its own surface) from the same source pieces.
//
// The same cutter serves the main thread (drapePolygon: crosswalk paint, decals, …).

import { forEachTriangle } from './lattice.js?v=12';
import { triAt, heightIn, normalIn, edgesOn } from './wallsquares.js?v=12';

const EPS = 1e-5;          // lattice units: a vertex this close to a lattice line counts as lying on it
const NA = 9;              // per-vertex payload: layer offset y, r, g, b, tu, tv, nx, ny, nz

// vertex pool of the primitive being cut (grows on demand)
let CAP = 1024;
let PX = new Float64Array(CAP), PZ = new Float64Array(CAP), PU = new Float64Array(CAP), PV = new Float64Array(CAP);
let PA = new Float64Array(CAP * NA), PD = new Int32Array(CAP), PS = new Int32Array(CAP);
let np = 0;
function grow() {
  CAP *= 2;
  let a = new Float64Array(CAP); a.set(PX); PX = a;
  a = new Float64Array(CAP); a.set(PZ); PZ = a;
  a = new Float64Array(CAP); a.set(PU); PU = a;
  a = new Float64Array(CAP); a.set(PV); PV = a;
  a = new Float64Array(CAP * NA); a.set(PA); PA = a;
  let b = new Int32Array(CAP); b.set(PD); PD = b;
  b = new Int32Array(CAP); b.set(PS); PS = b;
}
// point on the edge pa → pb where it crosses a lattice line (da, db = signed distances of the ends, opposite signs)
function cross(pa, pb, da, db, axis, c) {
  // the same two end points give the same point whichever primitive, and whichever direction, asks
  if (PU[pa] > PU[pb] || (PU[pa] === PU[pb] && PV[pa] > PV[pb])) { const t = pa; pa = pb; pb = t; const d = da; da = db; db = d; }
  if (np >= CAP) grow();
  const p = np++, t = da / (da - db), oa = pa * NA, ob = pb * NA, o = p * NA;
  PX[p] = PX[pa] + (PX[pb] - PX[pa]) * t; PZ[p] = PZ[pa] + (PZ[pb] - PZ[pa]) * t;
  PU[p] = axis === 0 ? c : PU[pa] + (PU[pb] - PU[pa]) * t;
  PV[p] = axis === 1 ? c : PV[pa] + (PV[pb] - PV[pa]) * t;
  for (let q = 0; q < NA; q++) PA[o + q] = PA[oa + q] + (PA[ob + q] - PA[oa + q]) * t;
  PD[p] = -1; PS[p] = -1;
  return p;
}
function lerpVertex(pa, pb, t) {
  if (np >= CAP) grow();
  const p = np++, oa = pa * NA, ob = pb * NA, o = p * NA;
  PX[p] = PX[pa] + (PX[pb] - PX[pa]) * t; PZ[p] = PZ[pa] + (PZ[pb] - PZ[pa]) * t;
  PU[p] = PU[pa] + (PU[pb] - PU[pa]) * t; PV[p] = PV[pa] + (PV[pb] - PV[pa]) * t;
  for (let q = 0; q < NA; q++) PA[o + q] = PA[oa + q] + (PA[ob + q] - PA[oa + q]) * t;
  PD[p] = -1; PS[p] = -1;
  return p;
}
// Splits the convex polygon A[0 … na) along the line f = c (f = u, v, u − v or u + v for axis 0, 1, 2, 3): LO receives the
// part with f ≤ c, HI the part with f ≥ c; both keep the winding and share the two new vertices. Counts in NLO / NHI.
let NLO = 0, NHI = 0;
function split(A, na, axis, c, LO, HI) {
  let nl = 0, nh = 0;
  let pa = A[na - 1];
  let da = (axis === 0 ? PU[pa] : axis === 1 ? PV[pa] : axis === 2 ? PU[pa] - PV[pa] : PU[pa] + PV[pa]) - c, sa = da > EPS ? 1 : da < -EPS ? -1 : 0;
  for (let i = 0; i < na; i++) {
    const pb = A[i], db = (axis === 0 ? PU[pb] : axis === 1 ? PV[pb] : axis === 2 ? PU[pb] - PV[pb] : PU[pb] + PV[pb]) - c, sb = db > EPS ? 1 : db < -EPS ? -1 : 0;
    if (sa * sb < 0) { const q = cross(pa, pb, da, db, axis, c); LO[nl++] = q; HI[nh++] = q; }
    if (sb <= 0) LO[nl++] = pb;
    if (sb >= 0) HI[nh++] = pb;
    pa = pb; da = db; sa = sb;
  }
  NLO = nl; NHI = nh;
}
// scratch vertex lists: three for trimming to the cell, four per quadtree depth, two for the diagonal
const LCAP = 96;
const L0 = new Int32Array(LCAP), L1 = new Int32Array(LCAP), L2 = new Int32Array(LCAP), LD0 = new Int32Array(LCAP), LD1 = new Int32Array(LCAP);
const LS = [];
for (let d = 0; d < 9; d++) LS.push([new Int32Array(LCAP), new Int32Array(LCAP), new Int32Array(LCAP), new Int32Array(LCAP)]);
let TT = new Float64Array(512);

// the cut in progress: lattice size, its block map with the diagonals, and the receiver of the pieces (list, count, block
// i0, j0, z, half: false for the south-west one, true for the north-east one; with the other diagonal north-west, south-east)
let CN = 0, CLV = null, CDG = null, CEMIT = null;
// … and, where the lattice has squares with walls (js/wallsquares.js), that lattice and the receiver of a piece on one of their triangles
let CLAT = null, CWALL = null;
// two vertex lists for cutting along the edges of such a triangle
const LW0 = new Int32Array(LCAP), LW1 = new Int32Array(LCAP), LW2 = new Int32Array(LCAP);
// a piece with the corners of its neighbours on its edges, and where those lie
const LH = new Int32Array(LCAP), HP = new Float64Array(256);
const onGrid = (v) => { const r = Math.round(v); return Math.abs(v - r) < 2e-4 ? r : v; };
// the part of the convex polygon A on the left of the line a → b (lattice units): the same points for the triangle on its other side
function side(A, na, au, av, bu, bv, OUT) {
  let f = 1;
  if (au > bu || (au === bu && av > bv)) { let t = au; au = bu; bu = t; t = av; av = bv; bv = t; f = -1; }
  const du = bu - au, dv = bv - av, l = 1 / Math.sqrt(du * du + dv * dv), nu = dv * l, nv = -du * l;
  let n = 0, pa = A[na - 1], da = (PU[pa] - au) * nu + (PV[pa] - av) * nv, sa = da > EPS ? f : da < -EPS ? -f : 0;
  for (let i = 0; i < na; i++) {
    const pb = A[i], db = (PU[pb] - au) * nu + (PV[pb] - av) * nv, sb = db > EPS ? f : db < -EPS ? -f : 0;
    if (sa * sb < 0) OUT[n++] = cross(pa, pb, da, db, -1, 0);
    if (sb >= 0) OUT[n++] = pb;
    pa = pb; da = db; sa = sb;
  }
  return n;
}
// The triangles of the squares with walls in lattice units, with their bounds: au, av, bu, bv, cu, cv, least and largest u, least and largest v
let GOF = null, GIX = 0, GT = null;
function onLattice(lat) {
  if (GOF === lat.wt && GIX === lat.ix) return GT;
  const T = lat.wt, n = T.length / 9, ix = lat.ix, iz = lat.iz;
  if (!GT || GT.length < n * 10) GT = new Float64Array(n * 10);
  for (let t = 0; t < n; t++) {
    const o = t * 9, k = t * 10, au = onGrid(T[o] * ix), av = onGrid(T[o + 2] * iz), bu = onGrid(T[o + 3] * ix), bv = onGrid(T[o + 5] * iz), cu = onGrid(T[o + 6] * ix), cv = onGrid(T[o + 8] * iz);
    GT[k] = au; GT[k + 1] = av; GT[k + 2] = bu; GT[k + 3] = bv; GT[k + 4] = cu; GT[k + 5] = cv;
    GT[k + 6] = Math.min(au, bu, cu); GT[k + 7] = Math.max(au, bu, cu); GT[k + 8] = Math.min(av, bv, cv); GT[k + 9] = Math.max(av, bv, cv);
  }
  GOF = lat.wt; GIX = lat.ix;
  return GT;
}
function cutSquare(A, m, q) {
  const lat = CLAT, G = onLattice(lat);
  let umin = Infinity, umax = -Infinity, vmin = Infinity, vmax = -Infinity;
  for (let k = 0; k < m; k++) { const p = A[k], u = PU[p], v = PV[p]; if (u < umin) umin = u; if (u > umax) umax = u; if (v < vmin) vmin = v; if (v > vmax) vmax = v; }
  for (let t = lat.wf[q], e = t + lat.wc[q]; t < e; t++) {
    const o = t * 10;
    if (G[o + 7] < umin + EPS || G[o + 6] > umax - EPS || G[o + 9] < vmin + EPS || G[o + 8] > vmax - EPS) continue;
    const au = G[o], av = G[o + 1], bu = G[o + 2], bv = G[o + 3], cu = G[o + 4], cv = G[o + 5];
    // (counter-clockwise from above is clockwise in (u, v), v pointing south: the inside is on the left of a → b as side() counts it)
    let n = side(A, m, au, av, bu, bv, LW0);
    if (n >= 3) n = side(LW0, n, bu, bv, cu, cv, LW1);
    if (n >= 3) n = side(LW1, n, cu, cv, au, av, LW2);
    if (n >= 3) CWALL(LW2, n, t);
  }
}
// Convex polygon A (m pool vertices) lying inside the square (i0, j0, z) of the lattice: walks down to the blocks it
// touches — cutting it only where it really straddles two of them — and hands over the part on each block triangle.
function cutBlock(A, m, i0, j0, z, d) {
  const n = CN, lv = CLV;
  while (lv[j0 * n + i0] < z) {
    const h = z >> 1, uc = i0 + h, vc = j0 + h;
    let umin = Infinity, umax = -Infinity, vmin = Infinity, vmax = -Infinity;
    for (let q = 0; q < m; q++) { const p = A[q], u = PU[p], v = PV[p]; if (u < umin) umin = u; if (u > umax) umax = u; if (v < vmin) vmin = v; if (v > vmax) vmax = v; }
    const west = umax <= uc + EPS, east = !west && umin >= uc - EPS, north = vmax <= vc + EPS, south = !north && vmin >= vc - EPS;
    if ((west || east) && (north || south)) { if (east) i0 = uc; if (south) j0 = vc; z = h; continue; }
    const S = LS[d];
    let W = A, mw = m, E = A, me = m;
    if (west) me = 0; else if (east) mw = 0;
    else { split(A, m, 0, uc, S[0], S[1]); W = S[0]; mw = NLO; E = S[1]; me = NHI; }
    for (let side = 0; side < 2; side++) {
      const B = side ? E : W, mb = side ? me : mw, bi = side ? uc : i0;
      if (mb < 3) continue;
      if (north) cutBlock(B, mb, bi, j0, h, d + 1);
      else if (south) cutBlock(B, mb, bi, vc, h, d + 1);
      else {
        split(B, mb, 1, vc, S[2], S[3]);
        const nl = NLO, nh = NHI;
        if (nl >= 3) cutBlock(S[2], nl, bi, j0, h, d + 1);
        if (nh >= 3) cutBlock(S[3], nh, bi, vc, h, d + 1);
      }
    }
    return;
  }
  if (CLAT !== null) { const q = Math.floor(j0 / CLAT.wz) * CLAT.wn + Math.floor(i0 / CLAT.wz); if (CLAT.wc[q]) { cutSquare(A, m, q); return; } }
  // one block: its diagonal
  const t = CDG[j0 * n + i0], c = t ? i0 + j0 + z : i0 - j0;
  let lo = false, hi = false;
  for (let q = 0; q < m; q++) { const p = A[q], f = (t ? PU[p] + PV[p] : PU[p] - PV[p]) - c; if (f > EPS) hi = true; else if (f < -EPS) lo = true; }
  if (!lo) CEMIT(A, m, i0, j0, z, true);
  else if (!hi) CEMIT(A, m, i0, j0, z, false);
  else {
    split(A, m, t ? 3 : 2, c, LD0, LD1);
    const nl = NLO, nh = NHI;
    if (nl >= 3) CEMIT(LD0, nl, i0, j0, z, false);
    if (nh >= 3) CEMIT(LD1, nh, i0, j0, z, true);
  }
}
// trims the convex polygon L0[0 … m) to the lattice square [0, n]²; returns the list (count in TRIM)
let TRIM = 0;
function trim(m, n, umin, umax, vmin, vmax) {
  let cur = L0, o1 = L1, o2 = L2;
  if (umin < -EPS) { split(cur, m, 0, 0, o1, o2); const t = cur; cur = o2; o2 = t; m = NHI; }
  if (m >= 3 && umax > n + EPS) { split(cur, m, 0, n, o1, o2); const t = cur; cur = o1; o1 = t; m = NLO; }
  if (m >= 3 && vmin < -EPS) { split(cur, m, 1, 0, o1, o2); const t = cur; cur = o2; o2 = t; m = NHI; }
  if (m >= 3 && vmax > n + EPS) { split(cur, m, 1, n, o1, o2); const t = cur; cur = o1; o1 = t; m = NLO; }
  TRIM = m;
  return cur;
}
// block triangle under a lattice position
let BI = 0, BJ = 0, BZ = 1, BUP = false;
function locate(lv, dg, n, um, vm) {
  let i = Math.floor(um), j = Math.floor(vm);
  if (i < 0) i = 0; else if (i >= n) i = n - 1;
  if (j < 0) j = 0; else if (j >= n) j = n - 1;
  const z = lv[j * n + i];
  BZ = z; BI = i - (i & (z - 1)); BJ = j - (j & (z - 1)); BUP = dg[j * n + i] ? um - BI + vm - BJ >= z : um - BI >= vm - BJ;
}
// Weights of three corners of a block for a place (fu, fv) in it: WC[0 … 2] the corners (node offsets given N1 and z), WW[1], WW[2]
// the weights of the last two; the first one takes the rest.
const WC = new Int32Array(3), WW = new Float64Array(3);
function corners(turned, up, fu, fv, z, N1) {
  const E = z, S = z * N1;
  if (!turned) { WC[0] = 0; if (up) { WC[1] = E; WW[1] = fu - fv; WW[2] = fv; } else { WC[1] = S; WW[1] = fv - fu; WW[2] = fu; } WC[2] = S + E; }
  else { WC[1] = E; WC[2] = S; if (up) { WC[0] = S + E; WW[1] = 1 - fv; WW[2] = 1 - fu; } else { WC[0] = 0; WW[1] = fu; WW[2] = fv; } }
}

/**
 * Per-triangle record of the top-most fill that covers a whole block triangle (see drape() and emitGround()).
 * Index: (j · n + i) · 2 + half, (i, j) = the block's north-west lattice quad, half as in forEachTriangle().
 */
export function makeCover(lat) {
  const m = lat.n * lat.n * 2 + (lat.wc ? lat.wt.length / 9 : 0);      // (the triangles of the squares with walls after those of the blocks)
  return { has: new Uint8Array(m), col: new Uint8Array(m * 3), mt: new Uint8Array(m), up: new Float32Array(m) };
}

/**
 * Rank of a layer that lies dy above the surface, 0 … 24: the order in which the layers are stacked (fills 2 / 4 / 6,
 * water 7, paved areas 8, paths 10, carriageways 11 … 14, paint 15 … 21, rail bed 23, everything from 7.4 cm up 24).
 * The ground shaders keep layers of different rank apart in the depth buffer at any distance (js/meshers.js).
 */
export function layerRank(dy) {
  return dy < 0.001 ? 0 : dy < 0.02 ? Math.round(dy * 500) : dy < 0.074 ? 10 + Math.round((dy - 0.02) * 250 + 0.25) : 24;
}

/**
 * Drapes the geometry of `src` on the lattice surface and appends the result to `dst` (generator: yields between
 * chunks so a cell build can be spread over frames).
 *
 * src, dst: vertex writers of js/meshers.js (GB: p, n, c, m, t, i, nv, ni; positions are local to (ox, oz)).
 *   Triangles are taken in index order; two successive triangles (A, B, C), (A, C, D) are cut as the one quad they
 *   make when it is flat and convex (far fewer pieces along a ribbon). Vertical faces (kerb faces, fence panels,
 *   parapets) keep their height and normal and are cut where their foot line crosses a bend of the surface.
 * opt.y       added to every source y (layer offset of the whole buffer)
 * opt.level   keep the source normals of up-facing faces (water); otherwise they take the smooth surface normal
 * opt.cover   makeCover() record. For layers handed in from the top-most down: where the pieces of a layer fill a whole
 *             block triangle together, none is emitted but the triangle recorded (emitGround() then draws it once, in the
 *             fill's surface, in place of the bare ground), and what lies below it is dropped. (A wood of many corners is
 *             cut into fans of slivers. Drawn as such over the lawn below, their depth is not exact enough: the lawn came
 *             through in light streaks.) The source is gone through twice for that: measured, then drawn.
 * opt.skip    1 at the north-west square of every block where nothing of the ground is left (js/opening.js: openBlocks)
 * opt.every   primitives per chunk (default 192)
 */
export function* drape(src, dst, lat, ox, oz, opt = {}) {
  const n = lat.n, N1 = n + 1, H = lat.h, NR = lat.nrm, LV = lat.lv, DG = lat.dg, FAM = lat.turned ? 4 : 3;
  const ax = lat.ix, bx = (ox - lat.x0) * lat.ix, az = lat.iz, bz = (oz - lat.z0) * lat.iz;   // u = x · ax + bx
  const sp = src.p, sn = src.n, sc = src.c, sm = src.m, st = src.t, si = src.i, ni = src.ni;
  const remap = new Int32Array(src.nv).fill(-1);
  const cover = opt.cover || null, skip = opt.skip || null, level = !!opt.level, yAdd = opt.y || 0, every = opt.every || 192;
  let curM = 0, counting = false;
  // measured: the area of each layer (surface, colour, height) in each block triangle, in order of appearance: from the top down
  const LAY = cover ? new Map() : null, SUM = [], SIZE = cover ? new Float32Array(cover.has.length) : null;
  const layerOf = (p) => {
    const o = p * NA, key = curM + '/' + PA[o + 1] + '/' + PA[o + 2] + '/' + PA[o + 3] + '/' + PA[o];
    let l = LAY.get(key);
    if (l === undefined) { l = LAY.size; LAY.set(key, l); SUM.push({ a: new Float32Array(cover.has.length), mt: curM, up: PA[o] + yAdd, r: PA[o + 1] + 0.5, g: PA[o + 2] + 0.5, b: PA[o + 3] + 0.5 }); }
    return l;
  };
  let layer = -1;            // that of the primitive at hand

  const load = (s) => {
    if (np >= CAP) grow();
    const p = np++, o = p * NA, s3 = s * 3;
    const x = sp[s3], z = sp[s3 + 2];
    PX[p] = x; PZ[p] = z; PU[p] = x * ax + bx; PV[p] = z * az + bz;
    PA[o] = sp[s3 + 1]; PA[o + 1] = sc[s3]; PA[o + 2] = sc[s3 + 1]; PA[o + 3] = sc[s3 + 2];
    if (st) { PA[o + 4] = st[s * 2]; PA[o + 5] = st[s * 2 + 1]; } else { PA[o + 4] = 0; PA[o + 5] = 0; }
    PA[o + 6] = sn[s3]; PA[o + 7] = sn[s3 + 1]; PA[o + 8] = sn[s3 + 2];
    PD[p] = remap[s]; PS[p] = s;
    return p;
  };
  // output vertex of pool vertex p, lying on triangle `up` (which half?) of block (i, j, z)
  const vtx = (p, i, j, z, up) => {
    let d = PD[p];
    if (d >= 0) return d;
    let fu = (PU[p] - i) / z, fv = (PV[p] - j) / z;
    if (fu < 0) fu = 0; else if (fu > 1) fu = 1;
    if (fv < 0) fv = 0; else if (fv > 1) fv = 1;
    const q = j * N1 + i, o = p * NA;
    corners(DG[j * n + i], up, fu, fv, z, N1);
    const qa = q + WC[0], qb = q + WC[1], qc = q + WC[2], w1 = WW[1], w2 = WW[2], ha = H[qa], s = ha + w1 * (H[qb] - ha) + w2 * (H[qc] - ha);
    if (dst.nv >= dst.cap) dst._growV();
    d = dst.nv++;
    const k = d * 3, dp = dst.p, dn = dst.n, dc = dst.c;
    dp[k] = PX[p]; dp[k + 1] = PA[o] + yAdd + s; dp[k + 2] = PZ[p];
    const sy = PA[o + 7];
    if (!level && (sy > 126 || sy < -126)) {
      // up-facing: the smooth normal of the surface (node normals interpolated over the block triangle)
      const a = qa * 3, b = qb * 3, c = qc * 3;
      let nx = NR[a] + w1 * (NR[b] - NR[a]) + w2 * (NR[c] - NR[a]);
      let ny = NR[a + 1] + w1 * (NR[b + 1] - NR[a + 1]) + w2 * (NR[c + 1] - NR[a + 1]);
      let nz = NR[a + 2] + w1 * (NR[b + 2] - NR[a + 2]) + w2 * (NR[c + 2] - NR[a + 2]);
      if (sy < 0) { nx = -nx; ny = -ny; nz = -nz; }
      dn[k] = nx; dn[k + 1] = ny; dn[k + 2] = nz;
    } else { dn[k] = PA[o + 6]; dn[k + 1] = sy; dn[k + 2] = PA[o + 8]; }
    dc[k] = PA[o + 1] + 0.5; dc[k + 1] = PA[o + 2] + 0.5; dc[k + 2] = PA[o + 3] + 0.5;
    if (dst.m) { dst.m[d] = curM; dst.t[d * 2] = Math.round(PA[o + 4]); dst.t[d * 2 + 1] = Math.round(PA[o + 5]); }
    if (dst.r) dst.r[d] = layerRank(PA[o] + yAdd);
    PD[p] = d;
    if (PS[p] >= 0) remap[PS[p]] = d;
    return d;
  };
  // The outline of a piece on block (i, j, z) with a point more wherever it runs along an edge of the block that smaller blocks beyond
  // have a corner on: without it the two do not meet exactly (their shared line is straight, but it is not the same line to the
  // renderer), and what lies below shines through as a row of light dots.
  const q0 = lat.q, EB = lat.eb;
  const seamed = (L, m, i, j, z) => {
    let c = 0, any = false;
    for (let k = 0; k < m; k++) {
      const a = L[k], b = L[k + 1 < m ? k + 1 : 0], ua = PU[a], va = PV[a], ub = PU[b], vb = PV[b];
      LH[c++] = a;
      const e = Math.abs(va - vb) < EPS ? (Math.abs(va - j) < EPS ? 0 : Math.abs(va - j - z) < EPS ? 2 : -1) : Math.abs(ua - ub) < EPS ? (Math.abs(ua - i) < EPS ? 3 : Math.abs(ua - i - z) < EPS ? 1 : -1) : -1;
      if (e < 0) continue;
      const f0 = e & 1 ? va : ua, f1 = e & 1 ? vb : ub, lo = Math.min(f0, f1) + 2 * EPS, hi = Math.max(f0, f1) - 2 * EPS, s0 = e & 1 ? j : i, edge = e === 0 ? j === 0 : e === 2 ? j + z === n : e === 3 ? i === 0 : i + z === n;
      let h = 0;
      for (let r = 0; r < z;) {
        let w;
        if (edge) { if (!EB) break; w = EB[e][(s0 + r) * q0] / q0; if (w < 1) { for (let p = w; p < 1 + 1e-9; p += w) { const f = s0 + r + p; if (f > lo && f < hi) HP[h++] = f; } r++; continue; } }
        else w = e === 0 ? LV[(j - 1) * n + i + r] : e === 2 ? LV[(j + z) * n + i + r] : e === 3 ? LV[(j + r) * n + i - 1] : LV[(j + r) * n + i + z];
        if (w >= z || !(w > 0)) break;
        r += w;
        if (s0 + r > lo && s0 + r < hi) HP[h++] = s0 + r;
      }
      if (!h || c + h + m - k > LCAP - 2) continue;
      any = true;
      for (let g = 0; g < h; g++) LH[c++] = lerpVertex(a, b, (HP[f1 > f0 ? g : h - 1 - g] - f0) / (f1 - f0));
    }
    return any ? c : 0;
  };
  // a fan needs a point that sees every other one without lying on a line with two of them: the middle
  const middle = (m) => {
    if (np >= CAP) grow();
    const p = np++, o = p * NA;
    let x = 0, z = 0, u = 0, v = 0;
    PA.fill(0, o, o + NA);
    for (let k = 0; k < m; k++) { const a = LH[k]; x += PX[a]; z += PZ[a]; u += PU[a]; v += PV[a]; for (let q = 0; q < NA; q++) PA[o + q] += PA[a * NA + q] / m; }
    PX[p] = x / m; PZ[p] = z / m; PU[p] = u / m; PV[p] = v / m; PD[p] = -1; PS[p] = -1;
    return p;
  };
  // one convex piece on triangle `up` of block (i, j, z)
  const piece = (L, m, i, j, z, up) => {
    if (skip && skip[j * n + i]) return;
    const u0 = PU[L[0]], v0 = PV[L[0]];
    let a2 = 0;
    for (let q = 1; q < m - 1; q++) a2 += (PU[L[q]] - u0) * (PV[L[q + 1]] - v0) - (PU[L[q + 1]] - u0) * (PV[L[q]] - v0);
    if (a2 < 0) a2 = -a2;
    if (a2 < 1e-9) return;
    if (cover) {
      const t = (j * n + i) * 2 + (up ? 1 : 0);
      if (counting) { SUM[layer].a[t] += a2; SIZE[t] = z * z; return; }
      if (cover.has[t] && layer >= cover.has[t] - 1) return;
    }
    const c = seamed(L, m, i, j, z);
    if (c) {
      const g = vtx(middle(c), i, j, z, up);
      for (let q = 0, a = vtx(LH[c - 1], i, j, z, up); q < c; q++) { const b = vtx(LH[q], i, j, z, up); if (a !== b) dst.tri(g, a, b); a = b; }
      return;
    }
    const d0 = vtx(L[0], i, j, z, up);
    let d1 = vtx(L[1], i, j, z, up);
    for (let q = 2; q < m; q++) {
      const d2 = vtx(L[q], i, j, z, up);
      if (d0 !== d1 && d1 !== d2 && d0 !== d2) dst.tri(d0, d1, d2);
      d1 = d2;
    }
  };
  // the same on triangle t of a square with walls: each piece has vertices of its own, at a wall there are two heights at one place
  const NW = { x: 0, y: 1, z: 0, slope: 0 };
  let nt = -1;
  const vtxW = (p, t) => {
    const o = p * NA, sy = PA[o + 7];
    if (nt !== t) { normalIn(lat, t, NW); nt = t; }
    if (dst.nv >= dst.cap) dst._growV();
    const d = dst.nv++, k = d * 3, dp = dst.p, dn = dst.n, dc = dst.c;
    dp[k] = PX[p]; dp[k + 1] = PA[o] + yAdd + heightIn(lat, t, PU[p] / ax, PV[p] / az); dp[k + 2] = PZ[p];
    if (!level && (sy > 126 || sy < -126)) { const f = sy < 0 ? -127 : 127; dn[k] = NW.x * f; dn[k + 1] = NW.y * f; dn[k + 2] = NW.z * f; } else { dn[k] = PA[o + 6]; dn[k + 1] = sy; dn[k + 2] = PA[o + 8]; }
    dc[k] = PA[o + 1] + 0.5; dc[k + 1] = PA[o + 2] + 0.5; dc[k + 2] = PA[o + 3] + 0.5;
    if (dst.m) { dst.m[d] = curM; dst.t[d * 2] = Math.round(PA[o + 4]); dst.t[d * 2 + 1] = Math.round(PA[o + 5]); }
    if (dst.r) dst.r[d] = layerRank(PA[o] + yAdd);
    return d;
  };
  const W0 = 2 * n * n, squareAt = (t) => { const o = t * 9, T = lat.wt; return Math.floor(Math.min(n - 1, (T[o + 2] + T[o + 5] + T[o + 8]) / 3 * az) / lat.wz) * lat.wn + Math.floor(Math.min(n - 1, (T[o] + T[o + 3] + T[o + 6]) / 3 * ax) / lat.wz); };
  const pieceW = (L, m, t) => {
    const u0 = PU[L[0]], v0 = PV[L[0]], T = lat.wt, o = t * 9;
    let a2 = 0;
    for (let q = 1; q < m - 1; q++) a2 += (PU[L[q]] - u0) * (PV[L[q + 1]] - v0) - (PU[L[q + 1]] - u0) * (PV[L[q]] - v0);
    if (a2 < 0) a2 = -a2;
    if (a2 < 1e-7) return;
    if (cover) {
      const k = W0 + t;
      if (counting) { SUM[layer].a[k] += a2; SIZE[k] = Math.abs((T[o + 3] - T[o]) * (T[o + 8] - T[o + 2]) - (T[o + 6] - T[o]) * (T[o + 5] - T[o + 2])) * ax * az; return; }
      if (cover.has[k] && layer >= cover.has[k] - 1) return;
    }
    const q = squareAt(t), c = seamed(L, m, (q % lat.wn) * lat.wz, Math.floor(q / lat.wn) * lat.wz, lat.wz);
    if (c) {
      const g = vtxW(middle(c), t);
      for (let k = 0, a = vtxW(LH[c - 1], t); k < c; k++) { const b = vtxW(LH[k], t); dst.tri(g, a, b); a = b; }
      return;
    }
    const d0 = vtxW(L[0], t);
    let d1 = vtxW(L[1], t);
    for (let q = 2; q < m; q++) { const d2 = vtxW(L[q], t); dst.tri(d0, d1, d2); d1 = d2; }
  };
  const walls = lat.wc ? lat : null, underWall = (u, v) => {        // the triangle of a square with walls at a place, or −1
    if (!walls) return -1;
    const i = Math.max(0, Math.min(n - 1, Math.floor(u))), j = Math.max(0, Math.min(n - 1, Math.floor(v))), q = Math.floor(j / lat.wz) * lat.wn + Math.floor(i / lat.wz);
    return lat.wc[q] ? triAt(lat, q, u / ax, v / az) : -1;
  };
  // convex polygon of the pool vertices 0 … k − 1
  const poly = (k) => {
    let umin = Infinity, umax = -Infinity, vmin = Infinity, vmax = -Infinity;
    for (let q = 0; q < k; q++) { const u = PU[q], v = PV[q]; if (u < umin) umin = u; if (u > umax) umax = u; if (v < vmin) vmin = v; if (v > vmax) vmax = v; L0[q] = q; }
    if (umax < EPS || vmax < EPS || umin > n - EPS || vmin > n - EPS) return;
    const cur = trim(k, n, umin, umax, vmin, vmax);
    if (TRIM < 3) return;
    CN = n; CLV = LV; CDG = DG; CEMIT = piece; CLAT = walls; CWALL = pieceW;
    cutBlock(cur, TRIM, 0, 0, n, 0);
  };
  // vertical quad standing on the line P (pool 0, top 3) → Q (pool 1, top 2)
  const wall = () => {
    const u0 = PU[0], v0 = PV[0], du = PU[1] - u0, dv = PV[1] - v0;
    // the part of the foot line inside the cell
    let ta = 0, tb = 1;
    for (let a = 0; a < 2; a++) {
      const f0 = a ? v0 : u0, df = a ? dv : du;
      if (Math.abs(df) < 1e-12) { if (f0 < -EPS || f0 > n + EPS) return; continue; }
      let t0 = (0 - f0) / df, t1 = (n - f0) / df;
      if (t0 > t1) { const t = t0; t0 = t1; t1 = t; }
      if (t0 > ta) ta = t0;
      if (t1 < tb) tb = t1;
    }
    if (tb - ta < 1e-9) return;
    const len = Math.sqrt(du * du + dv * dv), te = len > 0 ? EPS / len : 1;
    // every lattice line it crosses; runs on one block triangle are then put together again
    let nt = 0;
    for (let a = 0; a < FAM; a++) {
      const f0 = a === 0 ? u0 : a === 1 ? v0 : a === 2 ? u0 - v0 : u0 + v0, df = a === 0 ? du : a === 1 ? dv : a === 2 ? du - dv : du + dv;
      if (Math.abs(df) < 1e-12) continue;
      const fa = f0 + df * ta, fb = f0 + df * tb, lo = Math.min(fa, fb), hi = Math.max(fa, fb);
      for (let c = Math.ceil(lo + EPS); c <= Math.floor(hi - EPS); c++) {
        const t = (c - f0) / df;
        if (t > ta + te && t < tb - te) { if (nt >= TT.length) { const g = new Float64Array(TT.length * 2); g.set(TT); TT = g; } TT[nt++] = t; }
      }
    }
    if (walls) edgesOn(lat, u0 / ax, v0 / az, du / ax, dv / az, (t) => { if (t > ta + te && t < tb - te) { if (nt >= TT.length) { const g = new Float64Array(TT.length * 2); g.set(TT); TT = g; } TT[nt++] = t; } });
    for (let a = 1; a < nt; a++) { const v = TT[a]; let b = a - 1; while (b >= 0 && TT[b] > v) { TT[b + 1] = TT[b]; b--; } TT[b + 1] = v; }
    let tp = ta, ts = ta, key = -1, ki = 0, kj = 0, kz = 1, kup = false, kw = -1;
    let bp = ta <= 0 ? 0 : lerpVertex(0, 1, ta), up0 = ta <= 0 ? 3 : lerpVertex(3, 2, ta);
    const flush = (t) => {
      if (key < 0 || t - ts < te) return;
      const bq = t >= 1 ? 1 : lerpVertex(0, 1, t), uq = t >= 1 ? 2 : lerpVertex(3, 2, t);
      if (kw >= 0) {
        const d0 = vtxW(bp, kw), d1 = vtxW(bq, kw), d2 = vtxW(uq, kw), d3 = vtxW(up0, kw);
        dst.tri(d0, d1, d2); dst.tri(d0, d2, d3); bp = bq; up0 = uq; ts = t;
        return;
      }
      const d0 = vtx(bp, ki, kj, kz, kup), d1 = vtx(bq, ki, kj, kz, kup), d2 = vtx(uq, ki, kj, kz, kup), d3 = vtx(up0, ki, kj, kz, kup);
      dst.tri(d0, d1, d2); dst.tri(d0, d2, d3);
      bp = bq; up0 = uq; ts = t;
    };
    for (let a = 0; a <= nt; a++) {
      const t = a < nt ? TT[a] : tb;
      if (t - tp < te) continue;
      const tm = (tp + t) / 2;
      locate(LV, DG, n, u0 + du * tm, v0 + dv * tm);
      const w = underWall(u0 + du * tm, v0 + dv * tm), k = w >= 0 ? W0 + w : (BJ * n + BI) * 2 + (BUP ? 1 : 0);
      if (k !== key) { flush(tp); key = k; ki = BI; kj = BJ; kz = BZ; kup = BUP; kw = w; }
      tp = t;
    }
    flush(tb);
  };
  // a triangle without area in plan: lifted as it is, on the block triangle under its middle
  const lift = (a, b, c) => {
    if (counting) return;
    const um = (PU[a] + PU[b] + PU[c]) / 3, vm = (PV[a] + PV[b] + PV[c]) / 3;
    if (um < 0 || vm < 0 || um > n || vm > n) return;
    const w = underWall(um, vm);
    if (w >= 0) { dst.tri(vtxW(a, w), vtxW(b, w), vtxW(c, w)); return; }
    locate(LV, DG, n, um, vm);
    const i = BI, j = BJ, z = BZ, up = BUP;
    dst.tri(vtx(a, i, j, z, up), vtx(b, i, j, z, up), vtx(c, i, j, z, up));
  };

  let count = 0;
  for (let pass = cover ? 0 : 1; pass < 2; pass++) {
  counting = pass === 0;
  for (let k = 0; k < ni;) {
    const A = si[k], B = si[k + 1], C = si[k + 2];
    let D = -1;
    if (k + 5 < ni && si[k + 3] === A && si[k + 4] === C) D = si[k + 5];
    curM = sm ? sm[A] : 0;
    np = 0;
    load(A); load(B); load(C);
    if (cover) layer = layerOf(0);
    const uA = PU[0], vA = PV[0], uB = PU[1], vB = PV[1], uC = PU[2], vC = PV[2];
    const a1 = (uB - uA) * (vC - vA) - (uC - uA) * (vB - vA);
    let used = 3;
    if (D >= 0) {
      load(D);
      const uD = PU[3], vD = PV[3], a2 = (uC - uA) * (vD - vA) - (uD - uA) * (vC - vA);
      const flat1 = a1 < 1e-10 && a1 > -1e-10, flat2 = a2 < 1e-10 && a2 > -1e-10;
      if (flat1 && flat2) {
        // a vertical face: find the two upright edges
        const sAD = Math.abs(uA - uD) + Math.abs(vA - vD), sBC = Math.abs(uB - uC) + Math.abs(vB - vC);
        const sAB = Math.abs(uA - uB) + Math.abs(vA - vB), sCD = Math.abs(uC - uD) + Math.abs(vC - vD);
        if (sAD < 1e-9 && sBC < 1e-9) { wall(); used = 6; }
        else if (sAB < 1e-9 && sCD < 1e-9) { np = 0; load(B); load(C); load(D); load(A); wall(); used = 6; }
        else {
          // a sliver without upright edges
          lift(0, 1, 2); lift(0, 2, 3);
          used = 6;
        }
      } else if (!flat1 && !flat2 && (a1 > 0) === (a2 > 0)) {
        // one flat convex quad?
        const yA = PA[0], c2 = (uC - uB) * (vD - vB) - (uD - uB) * (vC - vB), c4 = (uA - uD) * (vB - vD) - (uB - uD) * (vA - vD);
        if (PA[NA] === yA && PA[2 * NA] === yA && PA[3 * NA] === yA && (c2 > 0) === (a1 > 0) && (c4 > 0) === (a1 > 0)) { poly(4); used = 6; }
      }
    }
    if (used === 3) {
      if (D >= 0) np = 3;
      if (a1 < 1e-10 && a1 > -1e-10) lift(0, 1, 2);
      else poly(3);
    }
    k += used;
    if ((++count % every) === 0) yield;
  }
  if (counting) {
    for (let t = 0, m = cover.has.length; t < m; t++) {
      if (!SIZE[t]) continue;
      for (let l = 0; l < SUM.length; l++) {
        const f = SUM[l].a[t] / SIZE[t], S = SUM[l];
        if (f < 0.9995 || f > 1.0005) continue;        // (more than all of it: two outlines of the same kind overlap there, and may leave a gap elsewhere)
        cover.has[t] = l + 1; cover.mt[t] = S.mt; cover.up[t] = S.up; cover.col[t * 3] = S.r; cover.col[t * 3 + 1] = S.g; cover.col[t * 3 + 2] = S.b;
        break;
      }
    }
    yield;
  }
  }
}

/**
 * Where the line a → b (world coordinates) bends on the surface: its parameters 0 … 1, ascending, from the point where it
 * enters the cell to the point where it leaves it, both included; between two of them the surface under it is straight.
 * null when it misses the cell.
 */
export function footLine(lat, ax, az, bx, bz) {
  const n = lat.n, u0 = (ax - lat.x0) * lat.ix, v0 = (az - lat.z0) * lat.iz, du = (bx - ax) * lat.ix, dv = (bz - az) * lat.iz;
  let ta = 0, tb = 1;
  for (let a = 0; a < 2; a++) {
    const f0 = a ? v0 : u0, df = a ? dv : du;
    if (Math.abs(df) < 1e-12) { if (f0 < -1e-3 || f0 > n + 1e-3) return null; continue; }
    let t0 = (-1e-3 - f0) / df, t1 = (n + 1e-3 - f0) / df;
    if (t0 > t1) { const t = t0; t0 = t1; t1 = t; }
    if (t0 > ta) ta = t0;
    if (t1 < tb) tb = t1;
  }
  if (tb - ta < 1e-9) return null;
  const len = Math.sqrt(du * du + dv * dv), te = len > 0 ? EPS / len : 1, T = [];
  for (let a = 0; a < (lat.turned ? 4 : 3); a++) {
    const f0 = a === 0 ? u0 : a === 1 ? v0 : a === 2 ? u0 - v0 : u0 + v0, df = a === 0 ? du : a === 1 ? dv : a === 2 ? du - dv : du + dv;
    if (Math.abs(df) < 1e-12) continue;
    const fa = f0 + df * ta, fb = f0 + df * tb, lo = Math.min(fa, fb), hi = Math.max(fa, fb);
    for (let c = Math.ceil(lo + EPS); c <= Math.floor(hi - EPS); c++) { const t = (c - f0) / df; if (t > ta + te && t < tb - te) T.push(t); }
  }
  if (lat.wc) edgesOn(lat, ax - lat.x0, az - lat.z0, bx - ax, bz - az, (t) => { if (t > ta + te && t < tb - te) T.push(t); });
  T.sort((p, q) => p - q); T.push(tb);
  const out = [ta];
  let tp = ta, key = -1;
  for (const t of T) {
    if (t - tp < te) continue;
    const tm = (tp + t) / 2;
    locate(lat.lv, lat.dg, n, u0 + du * tm, v0 + dv * tm);
    let k = (BJ * n + BI) * 2 + (BUP ? 1 : 0);
    if (lat.wc) { const q = Math.floor(BJ / lat.wz) * lat.wn + Math.floor(BI / lat.wz); if (lat.wc[q]) k = 2 * n * n + triAt(lat, q, (u0 + du * tm) / lat.ix, (v0 + dv * tm) / lat.iz); }
    if (k !== key) { if (key >= 0) out.push(tp); key = k; }
    tp = t;
  }
  out.push(tb);
  return out;
}

// vertex cache of emitGround(): (surface slot, node) → output vertex
let NODEV = new Int32Array(0);
/** Nothing is being built: the room that has grown is given back (it grows again with the next cell). */
export function restDrape() {
  if (CAP > 1024) { CAP = 1024; PX = new Float64Array(CAP); PZ = new Float64Array(CAP); PU = new Float64Array(CAP); PV = new Float64Array(CAP); PA = new Float64Array(CAP * NA); PD = new Int32Array(CAP); PS = new Int32Array(CAP); }
  NODEV = new Int32Array(0); GOF = GT = CLAT = CLV = CDG = CEMIT = CWALL = null;
}
const SLOTS = 24;

/**
 * Appends the surface itself to `dst`: every lattice triangle once, in the surface recorded in `cover` where a fill
 * covers it completely and in `ground` ([r, g, b] with .mt, see js/meshers.js) elsewhere. Nodes are shared between the
 * triangles of one surface kind. skip: blocks to leave out (see drape()).
 */
export function emitGround(dst, lat, ox, oz, cover, ground, skip) {
  const n = lat.n, N1 = n + 1, nn = N1 * N1;
  if (NODEV.length < SLOTS * nn) NODEV = new Int32Array(SLOTS * nn);
  NODEV.fill(-1, 0, SLOTS * nn);
  const slotKey = new Int32Array(SLOTS);
  let slots = 0;
  const gr = ground[0], gg = ground[1], gb = ground[2], gm = ground.mt | 0, av = ground.av;
  const g0 = av ? gr * av[0] : gr, g1 = av ? gg * av[1] : gg, g2 = av ? gb * av[2] : gb;
  const D = new Int32Array(3);
  forEachTriangle(lat, (V, quad, half, K, t) => {
    if (skip && skip[quad]) return;
    // (a square that a layer fills lies as high as that layer: at its own height a slot of some millimetres would stay open between it and
    // the pieces of the layer beside it, a dotted line of light on dark ground)
    let r = g0, g = g1, b = g2, mt = gm, up = 0;
    if (cover && cover.has[t]) { r = cover.col[t * 3]; g = cover.col[t * 3 + 1]; b = cover.col[t * 3 + 2]; mt = cover.mt[t]; up = cover.up[t]; }
    const key = ((r & 255) << 24 | (g & 255) << 16 | (b & 255) << 8 | mt) ^ Math.imul(Math.round(up * 1000), 0x9e3779b1);
    let s = 0;
    while (s < slots && slotKey[s] !== key) s++;
    if (s === slots) { if (slots < SLOTS) slotKey[slots++] = key; else s = -1; }
    for (let q = 0; q < 3; q++) {
      const node = K[q], c = node >= 0 && s >= 0 ? s * nn + node : -1;
      let d = c >= 0 ? NODEV[c] : -1;
      if (d < 0) {
        if (dst.nv >= dst.cap) dst._growV();
        d = dst.nv++;
        const k = d * 3, o = q * 6;
        dst.p[k] = V[o] - ox; dst.p[k + 1] = V[o + 2] + up; dst.p[k + 2] = V[o + 1] - oz;
        dst.n[k] = V[o + 3]; dst.n[k + 1] = V[o + 4]; dst.n[k + 2] = V[o + 5];
        dst.c[k] = r; dst.c[k + 1] = g; dst.c[k + 2] = b;
        if (dst.m) { dst.m[d] = mt; dst.t[d * 2] = 0; dst.t[d * 2 + 1] = 0; }
        if (dst.r) dst.r[d] = layerRank(up);
        if (c >= 0) NODEV[c] = d;
      }
      D[q] = d;
    }
    dst.tri(D[0], D[1], D[2]);
  });
}

/**
 * Drapes one flat convex polygon on a lattice surface (main thread: paint, decals, shadows).
 * ring: flat [x, z, …] world coordinates in either winding; y: offset above the surface.
 * Appends to out (a plain array) the triangles as [x, y, z] × 3 in world coordinates, wound to face up, and returns the
 * number of triangles added. Only the part inside the lattice's cell is produced: call it for every cell the polygon
 * touches (World.drape does).
 */
export function drapePolygon(lat, ring, y, out) {
  const m = ring.length >> 1, n = lat.n, N1 = n + 1, H = lat.h;
  if (m < 3 || m > 48) return 0;
  let area = 0;
  for (let a = 0, b = m - 1; a < m; b = a++) area += ring[b * 2] * ring[a * 2 + 1] - ring[a * 2] * ring[b * 2 + 1];
  // in the world frame (x east, z south) a polygon that is counter-clockwise seen from above has a negative shoelace sum
  const flip = area > 0;
  np = 0;
  let umin = Infinity, umax = -Infinity, vmin = Infinity, vmax = -Infinity;
  for (let q = 0; q < m; q++) {
    const s = flip ? m - 1 - q : q;
    if (np >= CAP) grow();
    const p = np++, x = ring[s * 2], z = ring[s * 2 + 1], u = (x - lat.x0) * lat.ix, v = (z - lat.z0) * lat.iz;
    PX[p] = x; PZ[p] = z; PU[p] = u; PV[p] = v; PD[p] = -1; PS[p] = -1;
    for (let a = 0; a < NA; a++) PA[p * NA + a] = 0;
    if (u < umin) umin = u; if (u > umax) umax = u; if (v < vmin) vmin = v; if (v > vmax) vmax = v;
    L0[q] = p;
  }
  if (umax < EPS || vmax < EPS || umin > n - EPS || vmin > n - EPS) return 0;
  const cur = trim(m, n, umin, umax, vmin, vmax);
  if (TRIM < 3) return 0;
  let added = 0;
  CN = n; CLV = lat.lv; CDG = lat.dg; CLAT = lat.wc ? lat : null;
  CWALL = (L, k, t) => {
    const S = (p) => heightIn(lat, t, PU[p] / lat.ix, PV[p] / lat.iz) + y;
    for (let a = 1; a < k - 1; a++) {
      const A = L[0], B = L[a], C = L[a + 1], ar = (PU[B] - PU[A]) * (PV[C] - PV[A]) - (PU[C] - PU[A]) * (PV[B] - PV[A]);
      if (ar > -1e-9 && ar < 1e-9) continue;
      out.push(PX[A], S(A), PZ[A], PX[B], S(B), PZ[B], PX[C], S(C), PZ[C]);
      added++;
    }
  };
  CEMIT = (L, k, i, j, z, up) => {
    const q = j * N1 + i, t = lat.dg[j * n + i];
    const S = (p) => {
      let fu = (PU[p] - i) / z, fv = (PV[p] - j) / z;
      fu = fu < 0 ? 0 : fu > 1 ? 1 : fu; fv = fv < 0 ? 0 : fv > 1 ? 1 : fv;
      corners(t, up, fu, fv, z, N1);
      const h = H[q + WC[0]];
      return h + WW[1] * (H[q + WC[1]] - h) + WW[2] * (H[q + WC[2]] - h) + y;
    };
    for (let a = 1; a < k - 1; a++) {
      const A = L[0], B = L[a], C = L[a + 1];
      const ar = (PU[B] - PU[A]) * (PV[C] - PV[A]) - (PU[C] - PU[A]) * (PV[B] - PV[A]);
      if (ar > -1e-9 && ar < 1e-9) continue;
      out.push(PX[A], S(A), PZ[A], PX[B], S(B), PZ[B], PX[C], S(C), PZ[C]);
      added++;
    }
  };
  cutBlock(cur, TRIM, 0, 0, n, 0);
  return added;
}
