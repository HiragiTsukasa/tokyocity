// Openings of the ground: the places where the surface of a cell is left out, so that one looks down into what lies below
// it — the channel of a river, a moat, a pond, and in the same way a stairway, an underpass or a cutting.
//
// The ground of a cell is one surface with many thin layers on it (land use, roads, pavements, paint). Cutting an outline
// out of the triangles of all of them would be slow and leave hairline cracks. Hiding them behind an unseen lid drawn into
// the depth buffer goes wrong wherever the far bank is lower than the near one: the lid hides the land behind it, too. So
// every cell with an opening gets a mask, a small texture with the distance to the nearest edge of an opening for a grid of
// points half a metre apart, positive on land and negative inside. The ground shaders (js/meshers.js: patchCut) look up
// their own place in it and leave out what lies inside, from whatever side one looks. A distance interpolates to a straight
// edge, so the edge is sharp and true however near one stands. Only at a corner it is rounded by a hand's width; the flat
// top of the bank below (js/meshers.js: buildShore) fills that.
//
// An opening is described by { rings, quads, edges }: what is open (outlines and four-cornered pieces, they may overlap) and
// the real edges of it, i.e. not the lines where an outline is merely cut at the border of the cell. The walls and the floor
// are ordinary geometry in absolute heights.

import { due, run } from './step.js?v=12';
import { CUT_SIZE, CUT_RANGE } from './surfaces.js?v=12';

const S = CUT_SIZE, N = S - 1;    // points and intervals along a side of the cell (248 m: 0.48 m apart; 8 to an elevation pixel)
const R = CUT_RANGE;         // distances are kept up to this (m)
const Q = 64;                // squares along a side for the record of what is open altogether
const EXTRA = 1.5;           // an edge that is cut at the border of the cell goes on this far beyond it (m)

let busy = false, D2 = null, ROW = null, XS = new Float64Array(4096), XN = null, HIT = new Int32Array(16384);

/**
 * The mask of one cell. o: { rings: [[x, z, …]…], quads: [{ p: 4 corners }…], edges: [{ p, n }…] } in world coordinates,
 * rect: { x0, z0, x1, z1 } of the cell. Returns { data, open, land, loose }: data = one byte per point, row by row from the
 * north-west corner: 128 + 127 · distance / CUT_RANGE; open = Q × Q squares, 1 where no land is left; land: is there any;
 * loose: how many points lay at an edge of the outlines that `edges` does not know (0 as a rule). o.also(put): marks further
 * points (column, row) as open, where the edge need not be true because something covers it.
 */
export function cutMask(o, rect) { return run(maskSteps(o, rect)); }
/** The same in small steps (one mask at a time: they share their scratch memory). o.also may be a generator. */
export function* maskSteps(o, rect) {
  if (busy) D2.fill(R * R);                        // (the last one was given up half way)
  if (!D2) { D2 = new Float32Array(S * S).fill(R * R); ROW = new Int32Array(S + 1); XN = new Int32Array(S); LO = new Int32Array(S + 1); HI = new Int32Array(S + 1); }
  const { x0, z0, x1, z1 } = rect, hx = (x1 - x0) / N, hz = (z1 - z0) / N, data = new Uint8Array(S * S).fill(255);
  busy = true; NH = 0;
  LO.fill(S); HI.fill(-1);
  for (const r of o.rings) { fill(data, r, r.length >> 1, x0, z0, z1, hx, hz); if (due()) yield; }
  for (let i = 0; i < o.quads.length; i++) { fill(data, o.quads[i].p, 4, x0, z0, z1, hx, hz); if ((i & 15) === 15 && due()) yield; }
  // distance² to the edges, for the points within R of one
  let c = 0;
  for (const e of o.edges) for (let k = 0; k + 1 < e.n; k++) {
    if ((++c & 31) === 0 && due()) yield;
    along(e.p, k, e.n, x0, z0, x1, z1, hx, hz);
  }
  if (due()) yield;
  distances(data);
  busy = false;
  // where an outline ends and no edge is known (an error in the data): the edge runs half way between the points
  const far = 1.6 * Math.max(hx, hz) * 127 / R, near = Math.round(0.5 * Math.min(hx, hz) * 127 / R);
  let loose = 0;
  for (let j = 0; j < S; j += 64) { if (due()) yield; loose += loosen(data, j, Math.min(S, j + 64), far, near); }
  if (o.also) { const g = o.also((i, j) => { data[j * S + i] = 0; }); if (g && g.next) yield* g; }
  if (due()) yield;
  const open = new Uint8Array(Q * Q);
  return { data, open, land: squares(data, open), loose };
}
// (The loops over the points are functions of their own, not part of the generator: that one runs once for a cell, and the engine
// would go through every point in its slowest way. And they only look where something is open: LO … HI are the points of a row that are not plain land.)
let NH = 0, LO = null, HI = null;
const E1 = 1e-3;
const onBorder = (x, z, x0, z0, x1, z1) => Math.abs(x - x0) < E1 || Math.abs(x - x1) < E1 || Math.abs(z - z0) < E1 || Math.abs(z - z1) < E1;
// distance² to the piece k → k + 1 of an edge
function along(p, k, n, x0, z0, x1, z1, hx, hz) {
  let ax = p[k * 2], az = p[k * 2 + 1], bx = p[k * 2 + 2], bz = p[k * 2 + 3], ex = bx - ax, ez = bz - az;
  const l = Math.sqrt(ex * ex + ez * ez), D = D2, RR = R * R;
  if (l < 1e-6) return;
  if (k === 0 && onBorder(ax, az, x0, z0, x1, z1)) { ax -= ex / l * EXTRA; az -= ez / l * EXTRA; }
  if (k + 2 === n && onBorder(bx, bz, x0, z0, x1, z1)) { bx += ex / l * EXTRA; bz += ez / l * EXTRA; }
  ex = bx - ax; ez = bz - az;
  const l2 = ex * ex + ez * ez, half = Math.abs(ez) > 1e-9 ? R * Math.sqrt(l2) / Math.abs(ez) : Infinity;
  const xa = Math.min(ax, bx) - R, xb = Math.max(ax, bx) + R, j0 = Math.max(0, Math.ceil((Math.min(az, bz) - R - z0) / hz)), j1 = Math.min(N, Math.floor((Math.max(az, bz) + R - z0) / hz));
  for (let j = j0; j <= j1; j++) {
    const z = z0 + j * hz - az, m = half < Infinity ? ax + ex * z / ez : 0;
    const i0 = Math.max(0, Math.ceil((Math.max(xa, m - half) - x0) / hx)), i1 = Math.min(N, Math.floor((Math.min(xb, m + half) - x0) / hx));
    if (i0 < LO[j]) LO[j] = i0;
    if (i1 > HI[j]) HI[j] = i1;
    for (let i = i0; i <= i1; i++) {
      const x = x0 + i * hx - ax, t = (x * ex + z * ez) / l2, f = t < 0 ? 0 : t > 1 ? 1 : t, dx = x - ex * f, dz = z - ez * f, d = dx * dx + dz * dz, q = j * S + i, o = D[q];
      if (d >= o) continue;
      if (o === RR) { if (NH === HIT.length) { const h = new Int32Array(NH * 2); h.set(HIT); HIT = h; } HIT[NH++] = q; }
      D[q] = d;
    }
  }
}
// … written into the mask, and the scratch memory put back
function distances(data) {
  const D = D2, H = HIT, RR = R * R;
  for (let h = 0, n = NH; h < n; h++) { const q = H[h], d = Math.sqrt(D[q]) * 127 / R; data[q] = data[q] > 127 ? 128 + d + 0.5 : 128 - d + 0.5; D[q] = RR; }
}
// points beside each other, one open and one not, whose values belong to no edge between them (rows from … to − 1); → how many
function loosen(data, from, to, far, near) {
  let loose = 0;
  const pair = (a, b) => { const u = data[a], v = data[b]; if (Math.abs(u - v) <= far) return; loose++; data[a] = u > 127 ? 128 + near : 128 - near; data[b] = v > 127 ? 128 + near : 128 - near; };
  for (let j = from; j < to; j++) {
    const below = j < N, i0 = Math.max(0, Math.min(LO[j], below ? LO[j + 1] : S) - 1), i1 = Math.min(N, Math.max(HI[j], below ? HI[j + 1] : -1));
    for (let i = i0, q = j * S + i0; i <= i1; i++, q++) {
      const u = data[q] > 127;
      if (i < N && u !== (data[q + 1] > 127)) pair(q, q + 1);
      if (below && u !== (data[q + S] > 127)) pair(q, q + S);
    }
  }
  return loose;
}
// the squares where no land is left; → is there any land?
function squares(data, open) {
  const step = N / Q;
  let land = false;
  for (let b = 0; b < Q; b++) for (let a = 0; a < Q; a++) {
    let all = 1;
    for (let j = 0; j <= step && all; j++) { let q = (b * step + j) * S + a * step; for (const e = q + step; q <= e; q++) if (data[q] > 120) { all = 0; break; } }
    if (all) open[b * Q + a] = 1; else land = true;
  }
  return land;
}

// marks the points inside a ring (even-odd rule), row by row; the points on the border of the cell count as lying just inside it
function fill(data, p, n, x0, z0, z1, hx, hz) {
  const E = 1e-3;
  let lo = Infinity, hi = -Infinity;
  for (let i = 0; i < n; i++) { const z = p[i * 2 + 1]; if (z < lo) lo = z; if (z > hi) hi = z; }
  const j0 = Math.max(0, Math.floor((lo - z0) / hz)), j1 = Math.min(N, Math.ceil((hi - z0) / hz));
  if (j1 < j0) return;
  const at = (j) => (j === 0 ? z0 + E : j === N ? z1 - E : z0 + j * hz);
  const rows = (az, bz) => {                       // the rows that an edge crosses: at(j) in [min, max)
    const a = Math.min(az, bz), b = Math.max(az, bz);
    let u = Math.max(j0, Math.floor((a - z0) / hz) - 1), v = Math.min(j1, Math.ceil((b - z0) / hz) + 1);
    while (u <= v && at(u) < a) u++;
    while (v >= u && at(v) >= b) v--;
    U = u; V = v;
  };
  ROW.fill(0, j0, j1 + 2);
  let total = 0;
  for (let i = 0, k = n - 1; i < n; k = i++) { if (p[k * 2 + 1] === p[i * 2 + 1]) continue; rows(p[k * 2 + 1], p[i * 2 + 1]); for (let j = U; j <= V; j++) { ROW[j + 1]++; total++; } }
  if (total > XS.length) XS = new Float64Array(total * 2);
  for (let j = j0 + 1; j <= j1 + 1; j++) ROW[j] += ROW[j - 1];
  XN.fill(0, j0, j1 + 1);
  for (let i = 0, k = n - 1; i < n; k = i++) {
    const ax = p[k * 2], az = p[k * 2 + 1], bx = p[i * 2], bz = p[i * 2 + 1];
    if (az === bz) continue;
    rows(az, bz);
    for (let j = U; j <= V; j++) XS[ROW[j] + XN[j]++] = (ax + (bx - ax) * (at(j) - az) / (bz - az) - x0) / hx;
  }
  for (let j = j0; j <= j1; j++) {
    const a = ROW[j], m = XN[j];
    if (m < 2) continue;
    for (let q = a + 1; q < a + m; q++) { const v = XS[q]; let r = q - 1; while (r >= a && XS[r] > v) { XS[r + 1] = XS[r]; r--; } XS[r + 1] = v; }
    for (let q = a; q + 1 < a + m; q += 2) {
      if (XS[q + 1] - XS[q] < 1e-4) continue;      // (an outline that runs out and back along the border)
      const i0 = Math.max(0, Math.ceil(XS[q] - 1e-6)), i1 = Math.min(N, Math.floor(XS[q + 1] + 1e-6)); if (i1 >= i0) { data.fill(1, j * S + i0, j * S + i1 + 1); if (i0 < LO[j]) LO[j] = i0; if (i1 > HI[j]) HI[j] = i1; }
    }
  }
}
let U = 0, V = 0;

/** The blocks of a cell's lattice (js/lattice.js) that lie in an opening altogether: 1 at the north-west square of the block. */
export function openBlocks(lat, open) {
  const n = lat.n, k = Q / n, out = new Uint8Array(n * n);
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const z = lat.lv[j * n + i];
    if ((i & (z - 1)) || (j & (z - 1))) continue;
    let all = 1;
    // (a block may be smaller than a square of the record: then it is open where that whole square is)
    for (let b = Math.floor(j * k); b < (j + z) * k && all; b++) for (let a = Math.floor(i * k); a < (i + z) * k; a++) if (!open[b * Q + a]) { all = 0; break; }
    out[j * n + i] = all;
  }
  return out;
}
/** Nothing is being built: the room for a mask is given back. */
export function restMask() { if (!busy) D2 = null; }
