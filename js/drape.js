// Laying flat geometry on the ground.
//
// Every flat layer of a cell — land-use and park fills, water, carriageways, junction patches, pavements with their
// kerbs, rail beds, road paint, fences — is first built as it would lie on a level plain (y = the layer's small offset),
// exactly as before the world had relief. drape() then cuts each of those triangles and quads along the lattice lines
// of the cell's surface (js/lattice.js: columns, rows and the one diagonal) and lifts every vertex by the surface
// height under it. The result is a parallel copy of the ground at the layer's offset: it can neither sink into a slope
// nor hover over a hollow, because it bends exactly where the ground mesh bends.
//
// Cutting against the cell's own lattice also trims everything to the cell rectangle, so a road that runs along a cell
// border is drawn half by each cell (each on its own surface) from the same source pieces.
//
// The same cutter serves the main thread (drapePolygon: crosswalk paint, decals, …).

import { forEachTriangle } from './lattice.js?v=4';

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
// Splits the convex polygon A[0 … na) along the line f = c (f = u, v or u − v for axis 0, 1, 2): LO receives the part
// with f ≤ c, HI the part with f ≥ c; both keep the winding and share the two new vertices. Counts in NLO / NHI.
let NLO = 0, NHI = 0;
function split(A, na, axis, c, LO, HI) {
  let nl = 0, nh = 0;
  let pa = A[na - 1];
  let da = (axis === 0 ? PU[pa] : axis === 1 ? PV[pa] : PU[pa] - PV[pa]) - c, sa = da > EPS ? 1 : da < -EPS ? -1 : 0;
  for (let i = 0; i < na; i++) {
    const pb = A[i], db = (axis === 0 ? PU[pb] : axis === 1 ? PV[pb] : PU[pb] - PV[pb]) - c, sb = db > EPS ? 1 : db < -EPS ? -1 : 0;
    if (sa * sb < 0) { const q = cross(pa, pb, da, db, axis, c); LO[nl++] = q; HI[nh++] = q; }
    if (sb <= 0) LO[nl++] = pb;
    if (sb >= 0) HI[nh++] = pb;
    pa = pb; da = db; sa = sb;
  }
  NLO = nl; NHI = nh;
}
const L0 = new Int32Array(32), L1 = new Int32Array(32), L2 = new Int32Array(32), L3 = new Int32Array(32), L4 = new Int32Array(32), L5 = new Int32Array(32);
const L6 = new Int32Array(32), L7 = new Int32Array(32), L8 = new Int32Array(32), L9 = new Int32Array(32);
let TT = new Float64Array(512);

/**
 * Per-triangle record of the top-most fill that covers a whole lattice triangle (see drape() and emitGround()).
 * Index: (j · n + i) · 2 + half, half = 1 for the north-east triangle of quad (i, j).
 */
export function makeCover(lat) {
  const m = lat.n * lat.n * 2;
  return { has: new Uint8Array(m), col: new Uint8Array(m * 3), mt: new Uint8Array(m) };
}

/**
 * Drapes the geometry of `src` on the lattice surface and appends the result to `dst` (generator: yields between
 * chunks so a cell build can be spread over frames).
 *
 * src, dst: vertex writers of js/meshers.js (GB: p, n, c, m, t, i, nv, ni; positions are local to (ox, oz)).
 *   Triangles are taken in index order; two successive triangles (A, B, C), (A, C, D) are cut as the one quad they
 *   make when it is flat and convex (far fewer pieces along a ribbon). Vertical faces (kerb faces, fence panels,
 *   parapets) keep their height and normal and are cut where their foot line crosses the lattice.
 * opt.y       added to every source y (layer offset of the whole buffer)
 * opt.level   keep the source normals of up-facing faces (water); otherwise they take the smooth surface normal
 * opt.cover   makeCover() record. For layers handed in from the top-most down: a piece that fills a whole lattice
 *             triangle is not emitted but recorded (emitGround() then draws that triangle once, in the fill's surface,
 *             in place of the bare ground), and pieces under a recorded triangle are dropped.
 * opt.every   primitives per chunk (default 192)
 */
export function* drape(src, dst, lat, ox, oz, opt = {}) {
  const n = lat.n, N1 = n + 1, H = lat.h, NR = lat.nrm;
  const ax = lat.ix, bx = (ox - lat.x0) * lat.ix, az = lat.iz, bz = (oz - lat.z0) * lat.iz;   // u = x · ax + bx
  const sp = src.p, sn = src.n, sc = src.c, sm = src.m, st = src.t, si = src.i, ni = src.ni;
  const remap = new Int32Array(src.nv).fill(-1);
  const cover = opt.cover || null, level = !!opt.level, yAdd = opt.y || 0, every = opt.every || 192;
  let curM = 0;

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
  // output vertex of pool vertex p, lying in triangle `up` of lattice quad (i, j)
  const vtx = (p, i, j, up) => {
    let d = PD[p];
    if (d >= 0) return d;
    let fu = PU[p] - i, fv = PV[p] - j;
    if (fu < 0) fu = 0; else if (fu > 1) fu = 1;
    if (fv < 0) fv = 0; else if (fv > 1) fv = 1;
    const q = j * N1 + i, h00 = H[q], h11 = H[q + N1 + 1], o = p * NA;
    let s;
    if (up) { const h10 = H[q + 1]; s = h00 + fu * (h10 - h00) + fv * (h11 - h10); }
    else { const h01 = H[q + N1]; s = h00 + fv * (h01 - h00) + fu * (h11 - h01); }
    if (dst.nv >= dst.cap) dst._growV();
    d = dst.nv++;
    const k = d * 3, dp = dst.p, dn = dst.n, dc = dst.c;
    dp[k] = PX[p]; dp[k + 1] = PA[o] + yAdd + s; dp[k + 2] = PZ[p];
    const sy = PA[o + 7];
    if (!level && (sy > 126 || sy < -126)) {
      // up-facing: the smooth normal of the surface (node normals interpolated over the lattice triangle)
      const a = q * 3, c = (q + N1 + 1) * 3, b = up ? (q + 1) * 3 : (q + N1) * 3, w1 = up ? fu : fv, w2 = up ? fv : fu;
      let nx = NR[a] + w1 * (NR[b] - NR[a]) + w2 * (NR[c] - NR[b]);
      let ny = NR[a + 1] + w1 * (NR[b + 1] - NR[a + 1]) + w2 * (NR[c + 1] - NR[b + 1]);
      let nz = NR[a + 2] + w1 * (NR[b + 2] - NR[a + 2]) + w2 * (NR[c + 2] - NR[b + 2]);
      if (sy < 0) { nx = -nx; ny = -ny; nz = -nz; }
      dn[k] = nx; dn[k + 1] = ny; dn[k + 2] = nz;
    } else { dn[k] = PA[o + 6]; dn[k + 1] = sy; dn[k + 2] = PA[o + 8]; }
    dc[k] = PA[o + 1] + 0.5; dc[k + 1] = PA[o + 2] + 0.5; dc[k + 2] = PA[o + 3] + 0.5;
    if (dst.m) { dst.m[d] = curM; dst.t[d * 2] = Math.round(PA[o + 4]); dst.t[d * 2 + 1] = Math.round(PA[o + 5]); }
    PD[p] = d;
    if (PS[p] >= 0) remap[PS[p]] = d;
    return d;
  };
  // one convex piece inside triangle `up` of quad (i, j)
  const piece = (L, m, i, j, up) => {
    const u0 = PU[L[0]], v0 = PV[L[0]];
    let a2 = 0;
    for (let q = 1; q < m - 1; q++) a2 += (PU[L[q]] - u0) * (PV[L[q + 1]] - v0) - (PU[L[q + 1]] - u0) * (PV[L[q]] - v0);
    if (a2 < 0) a2 = -a2;
    if (a2 < 1e-9) return;
    if (cover) {
      const t = (j * n + i) * 2 + (up ? 1 : 0);
      if (cover.has[t]) return;
      if (a2 > 0.999999) {
        const o = L[0] * NA;
        cover.has[t] = 1; cover.mt[t] = curM;
        cover.col[t * 3] = PA[o + 1] + 0.5; cover.col[t * 3 + 1] = PA[o + 2] + 0.5; cover.col[t * 3 + 2] = PA[o + 3] + 0.5;
        return;
      }
    }
    const d0 = vtx(L[0], i, j, up);
    let d1 = vtx(L[1], i, j, up);
    for (let q = 2; q < m; q++) {
      const d2 = vtx(L[q], i, j, up);
      if (d0 !== d1 && d1 !== d2 && d0 !== d2) dst.tri(d0, d1, d2);
      d1 = d2;
    }
  };
  // convex polygon of the pool vertices 0 … k − 1
  const poly = (k) => {
    let umin = Infinity, umax = -Infinity, vmin = Infinity, vmax = -Infinity, cu = 0, cv = 0;
    for (let q = 0; q < k; q++) { const u = PU[q], v = PV[q]; if (u < umin) umin = u; if (u > umax) umax = u; if (v < vmin) vmin = v; if (v > vmax) vmax = v; cu += u; cv += v; L0[q] = q; }
    if (umax < EPS || vmax < EPS || umin > n - EPS || vmin > n - EPS) return;
    // all of it inside one lattice triangle (the usual case for paint, kerbs and short ribbon pieces)
    const i = Math.floor(cu / k), j = Math.floor(cv / k);
    if (umin >= i - EPS && umax <= i + 1 + EPS && vmin >= j - EPS && vmax <= j + 1 + EPS && i >= 0 && j >= 0 && i < n && j < n) {
      const up = cu / k - i >= cv / k - j;
      let one = true;
      for (let q = 0; q < k; q++) { const d = (PU[q] - i) - (PV[q] - j); if (up ? d < -EPS : d > EPS) { one = false; break; } }
      if (one) { piece(L0, k, i, j, up); return; }
    }
    let cur = L0, m = k, o1 = L1, o2 = L2;
    // trim to the cell
    if (umin < -EPS) { split(cur, m, 0, 0, o1, o2); const t = cur; cur = o2; o2 = t; m = NHI; if (m < 3) return; }
    if (umax > n + EPS) { split(cur, m, 0, n, o1, o2); const t = cur; cur = o1; o1 = t; m = NLO; if (m < 3) return; }
    if (vmin < -EPS) { split(cur, m, 1, 0, o1, o2); const t = cur; cur = o2; o2 = t; m = NHI; if (m < 3) return; }
    if (vmax > n + EPS) { split(cur, m, 1, n, o1, o2); const t = cur; cur = o1; o1 = t; m = NLO; if (m < 3) return; }
    if (umin < 0) umin = 0;
    if (umax > n) umax = n;
    const c0 = Math.max(0, Math.floor(umin + EPS)), c1 = Math.min(n - 1, Math.ceil(umax - EPS) - 1);
    for (let c = c0; c <= c1; c++) {
      let strip = cur, ms = m;
      if (c < c1) {
        split(cur, m, 0, c + 1, o1, o2);
        strip = o1; ms = NLO;
        const t = cur; cur = o2; o2 = t; m = NHI;
      }
      if (ms >= 3) {
        const mark = np;
        let lo = Infinity, hi = -Infinity;
        for (let q = 0; q < ms; q++) { const v = PV[strip[q]]; if (v < lo) lo = v; if (v > hi) hi = v; }
        const r0 = Math.max(0, Math.floor(lo + EPS)), r1 = Math.min(n - 1, Math.ceil(hi - EPS) - 1);
        // rows of the strip (the strip list itself is only read)
        let sc2 = strip, mc = ms, p1 = L3, p2 = L4, p3 = L5;
        for (let r = r0; r <= r1; r++) {
          let box = sc2, mb = mc;
          if (r < r1) {
            split(sc2, mc, 1, r + 1, p1, p2);
            box = p1; mb = NLO;
            // the rest becomes the current list; its old buffer (never the strip) is free for the next split
            const t = sc2 === strip ? p3 : sc2; sc2 = p2; p2 = t; mc = NHI;
          }
          if (mb >= 3) {
            split(box, mb, 2, c - r, L6, L7);
            const nlo = NLO, nhi = NHI;
            if (nlo >= 3) piece(L6, nlo, c, r, false);
            if (nhi >= 3) piece(L7, nhi, c, r, true);
          }
          if (mc < 3) break;
        }
        np = mark;
      }
      if (m < 3) break;
    }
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
    let nt = 0;
    for (let a = 0; a < 3; a++) {
      const f0 = a === 0 ? u0 : a === 1 ? v0 : u0 - v0, df = a === 0 ? du : a === 1 ? dv : du - dv;
      if (Math.abs(df) < 1e-12) continue;
      const fa = f0 + df * ta, fb = f0 + df * tb, lo = Math.min(fa, fb), hi = Math.max(fa, fb);
      for (let c = Math.ceil(lo + EPS); c <= Math.floor(hi - EPS); c++) {
        const t = (c - f0) / df;
        if (t > ta + te && t < tb - te) { if (nt >= TT.length) { const g = new Float64Array(TT.length * 2); g.set(TT); TT = g; } TT[nt++] = t; }
      }
    }
    for (let a = 1; a < nt; a++) { const v = TT[a]; let b = a - 1; while (b >= 0 && TT[b] > v) { TT[b + 1] = TT[b]; b--; } TT[b + 1] = v; }
    let tp = ta, bp = ta <= 0 ? 0 : lerpVertex(0, 1, ta), up0 = ta <= 0 ? 3 : lerpVertex(3, 2, ta);
    for (let a = 0; a <= nt; a++) {
      const t = a < nt ? TT[a] : tb;
      if (t - tp < te) continue;
      const bq = t >= 1 ? 1 : lerpVertex(0, 1, t), uq = t >= 1 ? 2 : lerpVertex(3, 2, t);
      const tm = (tp + t) / 2, um = u0 + du * tm, vm = v0 + dv * tm;
      let i = Math.floor(um), j = Math.floor(vm);
      if (i < 0) i = 0; else if (i >= n) i = n - 1;
      if (j < 0) j = 0; else if (j >= n) j = n - 1;
      const up = um - i >= vm - j;
      const d0 = vtx(bp, i, j, up), d1 = vtx(bq, i, j, up), d2 = vtx(uq, i, j, up), d3 = vtx(up0, i, j, up);
      dst.tri(d0, d1, d2); dst.tri(d0, d2, d3);
      tp = t; bp = bq; up0 = uq;
    }
  };

  let count = 0;
  for (let k = 0; k < ni;) {
    const A = si[k], B = si[k + 1], C = si[k + 2];
    let D = -1;
    if (k + 5 < ni && si[k + 3] === A && si[k + 4] === C) D = si[k + 5];
    curM = sm ? sm[A] : 0;
    np = 0;
    load(A); load(B); load(C);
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
          // a sliver without upright edges: lift it as it is
          for (let q = 0; q < 2; q++) {
            const a = 0, b = q ? 2 : 1, c = q ? 3 : 2, um = (PU[a] + PU[b] + PU[c]) / 3, vm = (PV[a] + PV[b] + PV[c]) / 3;
            if (um < 0 || vm < 0 || um > n || vm > n) continue;
            const i = Math.min(n - 1, Math.floor(um)), j = Math.min(n - 1, Math.floor(vm)), up = um - i >= vm - j;
            dst.tri(vtx(a, i, j, up), vtx(b, i, j, up), vtx(c, i, j, up));
          }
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
      if (a1 < 1e-10 && a1 > -1e-10) {
        const um = (uA + uB + uC) / 3, vm = (vA + vB + vC) / 3;
        if (um >= 0 && vm >= 0 && um <= n && vm <= n) {
          const i = Math.min(n - 1, Math.floor(um)), j = Math.min(n - 1, Math.floor(vm)), up = um - i >= vm - j;
          dst.tri(vtx(0, i, j, up), vtx(1, i, j, up), vtx(2, i, j, up));
        }
      } else poly(3);
    }
    k += used;
    if ((++count % every) === 0) yield;
  }
}

// vertex cache of emitGround(): (surface slot, node) → output vertex
let NODEV = new Int32Array(0);
const SLOTS = 24;

/**
 * Appends the surface itself to `dst`: every lattice triangle once, in the surface recorded in `cover` where a fill
 * covers it completely and in `ground` ([r, g, b] with .mt, see js/meshers.js) elsewhere. Nodes are shared between the
 * triangles of one surface kind.
 */
export function emitGround(dst, lat, ox, oz, cover, ground) {
  const n = lat.n, N1 = n + 1, nn = N1 * N1;
  if (NODEV.length < SLOTS * nn) NODEV = new Int32Array(SLOTS * nn);
  NODEV.fill(-1, 0, SLOTS * nn);
  const slotKey = new Int32Array(SLOTS);
  let slots = 0;
  const gr = ground[0], gg = ground[1], gb = ground[2], gm = ground.mt | 0, av = ground.av;
  const g0 = av ? gr * av[0] : gr, g1 = av ? gg * av[1] : gg, g2 = av ? gb * av[2] : gb;
  const D = new Int32Array(3);
  forEachTriangle(lat, (V, quad, half, K) => {
    const t = quad * 2 + half;
    let r = g0, g = g1, b = g2, mt = gm;
    if (cover && cover.has[t]) { r = cover.col[t * 3]; g = cover.col[t * 3 + 1]; b = cover.col[t * 3 + 2]; mt = cover.mt[t]; }
    const key = ((r & 255) << 24 | (g & 255) << 16 | (b & 255) << 8 | mt) | 0;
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
        dst.p[k] = V[o] - ox; dst.p[k + 1] = V[o + 2]; dst.p[k + 2] = V[o + 1] - oz;
        dst.n[k] = V[o + 3]; dst.n[k + 1] = V[o + 4]; dst.n[k + 2] = V[o + 5];
        dst.c[k] = r; dst.c[k + 1] = g; dst.c[k + 2] = b;
        if (dst.m) { dst.m[d] = mt; dst.t[d * 2] = 0; dst.t[d * 2 + 1] = 0; }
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
  if (m < 3 || m > 24) return 0;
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
  }
  if (umax < EPS || vmax < EPS || umin > n - EPS || vmin > n - EPS) return 0;
  // general convex polygon: lists sized for it
  const cap = m + 12;
  const mk = () => new Int32Array(cap);
  let cur = mk(), mcur = m, o1 = mk(), o2 = mk();
  for (let q = 0; q < m; q++) cur[q] = q;
  const c0 = Math.max(0, Math.floor(Math.max(0, umin) + EPS)), c1 = Math.min(n - 1, Math.ceil(Math.min(n, umax) - EPS) - 1);
  if (umin < -EPS) { split(cur, mcur, 0, 0, o1, o2); const t = cur; cur = o2; o2 = t; mcur = NHI; }
  if (mcur >= 3 && umax > n + EPS) { split(cur, mcur, 0, n, o1, o2); const t = cur; cur = o1; o1 = t; mcur = NLO; }
  if (mcur >= 3 && vmin < -EPS) { split(cur, mcur, 1, 0, o1, o2); const t = cur; cur = o2; o2 = t; mcur = NHI; }
  if (mcur >= 3 && vmax > n + EPS) { split(cur, mcur, 1, n, o1, o2); const t = cur; cur = o1; o1 = t; mcur = NLO; }
  if (mcur < 3) return 0;
  const p1 = mk(), p2 = mk(), p3 = mk(), d1 = mk(), d2 = mk();
  let added = 0;
  const emit = (L, k, i, j, up) => {
    const q = j * N1 + i, h00 = H[q], h11 = H[q + N1 + 1], h10 = H[q + 1], h01 = H[q + N1];
    const S = (p) => {
      let fu = PU[p] - i, fv = PV[p] - j;
      fu = fu < 0 ? 0 : fu > 1 ? 1 : fu; fv = fv < 0 ? 0 : fv > 1 ? 1 : fv;
      return (up ? h00 + fu * (h10 - h00) + fv * (h11 - h10) : h00 + fv * (h01 - h00) + fu * (h11 - h01)) + y;
    };
    for (let a = 1; a < k - 1; a++) {
      const A = L[0], B = L[a], C = L[a + 1];
      const ar = (PU[B] - PU[A]) * (PV[C] - PV[A]) - (PU[C] - PU[A]) * (PV[B] - PV[A]);
      if (ar > -1e-9 && ar < 1e-9) continue;
      out.push(PX[A], S(A), PZ[A], PX[B], S(B), PZ[B], PX[C], S(C), PZ[C]);
      added++;
    }
  };
  for (let c = c0; c <= c1; c++) {
    let strip = cur, ms = mcur;
    if (c < c1) { split(cur, mcur, 0, c + 1, o1, o2); strip = o1; ms = NLO; const t = cur; cur = o2; o2 = t; mcur = NHI; }
    if (ms >= 3) {
      let lo = Infinity, hi = -Infinity;
      for (let q = 0; q < ms; q++) { const v = PV[strip[q]]; if (v < lo) lo = v; if (v > hi) hi = v; }
      const r0 = Math.max(0, Math.floor(lo + EPS)), r1 = Math.min(n - 1, Math.ceil(hi - EPS) - 1);
      let sc2 = strip, mc = ms, q1 = p1, q2 = p2;
      for (let r = r0; r <= r1; r++) {
        let box = sc2, mb = mc;
        if (r < r1) { split(sc2, mc, 1, r + 1, q1, q2); box = q1; mb = NLO; const t = sc2 === strip ? p3 : sc2; sc2 = q2; q2 = t; mc = NHI; }
        if (mb >= 3) {
          split(box, mb, 2, c - r, d1, d2);
          const nlo = NLO, nhi = NHI;
          if (nlo >= 3) emit(d1, nlo, c, r, false);
          if (nhi >= 3) emit(d2, nhi, c, r, true);
        }
        if (mc < 3) break;
      }
    }
    if (mcur < 3) break;
  }
  return added;
}
