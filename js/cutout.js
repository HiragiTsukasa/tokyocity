// The ways through a real building model, as clean geometry (for js/plateau.js, see CANOPY_* there).
// A city model is a closed shell that stands solid on the ground. Where a street or a railway line of the map runs
// through one, a grid of cells over the model says roughly what is in the way. planOpening() turns those cells into
// outlines with straight edges; whatever of the model lies inside such an outline and below a clearance height is taken
// away exactly along it: walls are cut where they cross it (wallCuts), roofs and floors are split on it (split), and the
// model is closed again by walls along it (closings). No corner of the model is ever moved: nothing is left hanging into
// the way, and what is drawn is what blocks.
//
// A window is { x0, z0, res, nx, nz }: nx × nz square cells of `res` metres from its corner (x0, z0); a cell belongs to
// what its centre lies in. Points are { x, z, … }; heights are the business of the caller.

const THIN = 0.95;         // m: on cells no larger than this, what is left of the model beside a way in a strip up to two cells wide goes with it
const THIN_M2 = 3;         // m²: smaller strips that hang on the rest of the model are its corners
const LEAST_M2 = 1.5;      // m²: smaller ways are noise of the cells
const TOL = 1.05;          // cells: how far an outline may leave the edge of its cells to be straight
const RUN = 1, POST = 0.8;   // m: a stretch of the model right behind a wall counts from RUN on, a stretch of wall between two cuts from POST on (see wallCuts)

/** Marks the cells of a window within rad of the line a–b. */
export function stamp(F, w, ax, az, bx, bz, rad, bit) {
  const s = w.res, x0 = w.x0 + s * 0.5, z0 = w.z0 + s * 0.5;
  const r0 = Math.max(0, Math.ceil((Math.min(az, bz) - rad - z0) / s)), r1 = Math.min(w.nz - 1, Math.floor((Math.max(az, bz) + rad - z0) / s));
  if (r0 > r1 || Math.max(ax, bx) + rad < x0 || Math.min(ax, bx) - rad > x0 + (w.nx - 1) * s) return;
  const dx = bx - ax, dz = bz - az, l = Math.sqrt(dx * dx + dz * dz), ux = l > 0 ? -dz / l * rad : 0, uz = l > 0 ? dx / l * rad : 0, r2 = rad * rad;
  for (let r = r0; r <= r1; r++) {
    const z = z0 + r * s;
    let lo = Infinity, hi = -Infinity, d = r2 - (z - az) * (z - az);
    if (d > 0) { d = Math.sqrt(d); lo = ax - d; hi = ax + d; }
    d = r2 - (z - bz) * (z - bz);
    if (d > 0) { d = Math.sqrt(d); if (bx - d < lo) lo = bx - d; if (bx + d > hi) hi = bx + d; }
    if (dz !== 0) for (let q = -1; q <= 1; q += 2) {   // the two long sides
      const f = (z - az - q * uz) / dz;
      if (f >= 0 && f <= 1) { const x = ax + q * ux + dx * f; if (x < lo) lo = x; if (x > hi) hi = x; }
    }
    const c1 = Math.min(w.nx - 1, Math.floor((hi - x0) / s));
    for (let c = Math.max(0, Math.ceil((lo - x0) / s)), q = r * w.nx + c; c <= c1; c++, q++) F[q] |= bit;
  }
}
/** Marks the cells of a window inside a polygon: its outline and its holes, each a closed list of corners [x, z, …]; (dx, dz) is added to them. */
export function fill(F, w, rings, dx, dz, bit) {
  const s = w.res, x0 = w.x0 + s * 0.5, z0 = w.z0 + s * 0.5, X = [];
  let za = Infinity, zb = -Infinity;
  for (const R of rings) for (let j = 1; j < R.length; j += 2) { if (R[j] < za) za = R[j]; if (R[j] > zb) zb = R[j]; }
  const r0 = Math.max(0, Math.ceil((za + dz - z0) / s)), r1 = Math.min(w.nz - 1, Math.floor((zb + dz - z0) / s));
  if (r0 > r1) return;
  // where the lines cross the rows (per row a chain: ROW → the last crossing, NEXT → the one before it, AT = where)
  if (ROW.length <= r1 - r0) ROW = new Int32Array((r1 - r0 + 1) * 2);
  ROW.fill(-1, 0, r1 - r0 + 1);
  let n = 0;
  for (const R of rings) for (let j = 0, i = R.length - 2; j < R.length; i = j, j += 2) {
    const zi = R[i + 1], zj = R[j + 1];
    if (zi === zj) continue;
    const a = Math.max(r0, Math.floor(((zi < zj ? zi : zj) + dz - z0) / s)), b = Math.min(r1, Math.ceil(((zi < zj ? zj : zi) + dz - z0) / s));
    for (let r = a; r <= b; r++) {
      const z = z0 + r * s - dz;
      if ((zi > z) === (zj > z)) continue;
      if (n === NEXT.length) { const N = new Int32Array(n * 2), A = new Float64Array(n * 2); N.set(NEXT); A.set(AT); NEXT = N; AT = A; }
      AT[n] = R[i] + (R[j] - R[i]) * (z - zi) / (zj - zi) + dx; NEXT[n] = ROW[r - r0]; ROW[r - r0] = n++;
    }
  }
  for (let r = r0; r <= r1; r++) {
    X.length = 0;
    for (let k = ROW[r - r0]; k >= 0; k = NEXT[k]) X.push(AT[k]);
    if (X.length > 2) X.sort((a, b) => a - b); else if (X[0] > X[1]) { const t = X[0]; X[0] = X[1]; X[1] = t; }
    for (let k = 0; k + 1 < X.length; k += 2) {
      const c1 = Math.min(w.nx - 1, Math.floor((X[k + 1] - x0) / s));
      for (let c = Math.max(0, Math.ceil((X[k] - x0) / s)), q = r * w.nx + c; c <= c1; c++, q++) F[q] |= bit;
    }
  }
}
let ROW = new Int32Array(1024), NEXT = new Int32Array(4096), AT = new Float64Array(4096);
/** Marks the cells of a window under triangles [ax, az, bx, bz, cx, cz]×n. */
export function rasterize(F, w, tri, bit) {
  const s = w.res, x0 = w.x0 + s * 0.5, z0 = w.z0 + s * 0.5;
  for (let f = 0; f < tri.length; f += 6) {
    const za = Math.min(tri[f + 1], tri[f + 3], tri[f + 5]), zb = Math.max(tri[f + 1], tri[f + 3], tri[f + 5]);
    for (let r = Math.max(0, Math.ceil((za - z0) / s)), r1 = Math.min(w.nz - 1, Math.floor((zb - z0) / s)); r <= r1; r++) {
      const z = z0 + r * s;
      let lo = Infinity, hi = -Infinity;
      for (let e = 0; e < 3; e++) {
        const i = f + e * 2, j = f + ((e + 1) % 3) * 2, pz = tri[i + 1], qz = tri[j + 1];
        if ((pz > z) === (qz > z)) continue;
        const x = tri[i] + (tri[j] - tri[i]) * (z - pz) / (qz - pz);
        if (x < lo) lo = x; if (x > hi) hi = x;
      }
      const c1 = Math.min(w.nx - 1, Math.floor((hi - x0) / s + 1e-4));
      for (let c = Math.max(0, Math.ceil((lo - x0) / s - 1e-4)), q = r * w.nx + c; c <= c1; c++, q++) F[q] |= bit;
    }
  }
}

/**
 * The ways through one model. w: a window over it with at least planMargin(res) empty cells all around; own: 1 = the model stands in
 * this cell; hit: 1 = the cell belongs to a street or a railway line, 2 = to the part of it that is driven on or ridden on;
 * reach (m): how far beside those a way goes with its pavements. → null (nothing to open) or { ways: [{ loops, zones, box,
 * cells }], lab }: per way its outline (closed lists of corners, reaching a little beyond the model), the same as trapezoids,
 * its bounds and its cells; lab, per cell of the window: 0 nothing of the model, −1 the model stands here, k = way k − 1.
 */
export function planOpening(w, own, hit, reach) {
  const { nx, nz, res } = w, n = nx * nz, lab = new Int8Array(n), Q = new Int32Array(n), dist = new Int16Array(n).fill(-1);
  const step = [1, -1, nx, -nx];
  let head = 0, tail = 0;
  // Only what leads along a way: a strip of the model beside a street that nobody has to pass stays (its wall is a real one).
  for (let q = 0; q < n; q++) if (own[q]) { lab[q] = -1; if (hit[q] === 2) { dist[q] = 0; Q[tail++] = q; } }
  if (!tail) return null;
  for (const far = Math.ceil(reach / res * 1.2); head < tail;) {
    const q = Q[head++];
    lab[q] = 1;
    if (dist[q] < far) for (const s of step) { const p = q + s; if (own[p] && hit[p] && dist[p] < 0) { dist[p] = dist[q] + 1; Q[tail++] = p; } }
  }
  if (res <= THIN) strips(w, lab, Q, dist);
  // the ways: cells that hang together
  const cells = [], ext = new Int8Array(n);
  for (let q0 = 0; q0 < n; q0++) {
    if (lab[q0] !== 1 || ext[q0]) continue;
    const id = cells.length + 2;   // (numbered from 2 on for now: 1 is what has not been looked at)
    head = 0; tail = 0; Q[tail++] = q0; ext[q0] = 1;
    while (head < tail) { const q = Q[head++]; for (const s of step) { const p = q + s; if (lab[p] === 1 && !ext[p]) { ext[p] = 1; Q[tail++] = p; } } }
    const real = tail * res * res >= LEAST_M2 && id < 126;
    for (let k = 0; k < tail; k++) lab[Q[k]] = real ? id : -1;
    if (real) cells.push(Int32Array.from(Q.subarray(0, tail)));
  }
  if (!cells.length) return null;
  for (let q = 0; q < n; q++) if (lab[q] > 1) lab[q]--;
  // The outline goes on straight beyond the model: the empty cells around it belong to what is nearest.
  ext.set(lab); dist.fill(0);
  head = 0; tail = 0;
  for (let q = 0; q < n; q++) if (lab[q]) for (const s of step) if (!lab[q + s]) { Q[tail++] = q; break; }
  for (const far = planMargin(res) - 1; head < tail;) {
    const q = Q[head++];
    if (dist[q] < far) for (const s of step) { const p = q + s; if (!ext[p]) { ext[p] = ext[q]; dist[p] = dist[q] + 1; Q[tail++] = p; } }
  }
  const part = cells.map(() => [nx, nz, -1, -1]);   // the cells of the window that each of them takes up
  for (let r = 0, q = 0; r < nz; r++) for (let c = 0; c < nx; c++, q++) if (ext[q] > 0) { const b = part[ext[q] - 1]; if (c < b[0]) b[0] = c; if (r < b[1]) b[1] = r; if (c > b[2]) b[2] = c; if (r > b[3]) b[3] = r; }
  const ways = cells.map((c, k) => {
    const loops = outline(w, ext, k + 1, part[k]), box = [Infinity, Infinity, -Infinity, -Infinity];
    for (const L of loops) for (let j = 0; j < L.length; j += 2) { if (L[j] < box[0]) box[0] = L[j]; if (L[j + 1] < box[1]) box[1] = L[j + 1]; if (L[j] > box[2]) box[2] = L[j]; if (L[j + 1] > box[3]) box[3] = L[j + 1]; }
    return { loops, zones: zonesOf(loops), box, cells: c };
  });
  return { ways, lab };
}
/** Empty cells a window needs around the model for planOpening. */
export function planMargin(res) { return Math.max(3, Math.ceil(2 / res)) + 1; }
// What is left of the model beside a way in strips no wider than two cells goes with it (it would stand there as a thin
// slab along the street).
function strips(w, lab, Q, dist) {
  const { nx, nz, res } = w, n = nx * nz, thick = new Uint8Array(n), step = [1, -1, nx, -nx];
  for (let r = 1; r < nz - 1; r++) for (let c = 1; c < nx - 1; c++) {
    const q = r * nx + c;
    if (lab[q] !== -1 || lab[q - 1] !== -1 || lab[q + 1] !== -1 || lab[q - nx] !== -1 || lab[q + nx] !== -1 || lab[q - nx - 1] !== -1 || lab[q - nx + 1] !== -1 || lab[q + nx - 1] !== -1 || lab[q + nx + 1] !== -1) continue;
    for (let b = -nx; b <= nx; b += nx) { thick[q + b - 1] = 1; thick[q + b] = 1; thick[q + b + 1] = 1; }
  }
  const beside = (q) => lab[q - 1] === 1 || lab[q + 1] === 1 || lab[q - nx] === 1 || lab[q + nx] === 1;
  dist.fill(-1);
  for (let q0 = 0; q0 < n; q0++) {
    if (lab[q0] !== -1 || thick[q0] || dist[q0] >= 0 || !beside(q0)) continue;
    let head = 0, tail = 0, rest = false;   // from here through thin cells, never more than three away from the way
    Q[tail++] = q0; dist[q0] = 0;
    while (head < tail) {
      const q = Q[head++];
      for (const s of step) {
        const p = q + s;
        if (lab[p] !== -1 || dist[p] >= 0) continue;
        if (thick[p]) { rest = true; continue; }
        const d = beside(p) ? 0 : dist[q] + 1;
        if (d < 3) { dist[p] = d; Q[tail++] = p; }
      }
    }
    if (!rest || tail * res * res >= THIN_M2) for (let k = 0; k < tail; k++) lab[Q[k]] = 1;
  }
}
// The outline of the cells with a number (all of them lie in b, cells of the window), as closed lists of corners [x, z, …]:
// along the edges of the cells (which lie on its right-hand side; cells that only touch at a corner are kept apart), through
// the middles of those edges, and then with as few corners as stay within TOL of that.
function outline(w, ext, id, b) {
  const { nx, nz, res, x0, z0 } = w, [bc, br, ec, er] = b, m = ec - bc + 2, out = new Uint8Array(m * (er - br + 2)), loops = [];   // out: the directions in which it leaves a corner (bits: E S W N)
  const DX = [1, 0, -1, 0], DZ = [0, 1, 0, -1];
  for (let r = br; r <= er; r++) for (let c = bc, q = r * nx + c, k = (r - br) * m; c <= ec; c++, q++, k++) {
    if (ext[q] !== id) continue;
    if (r === 0 || ext[q - nx] !== id) out[k] |= 1;
    if (c === nx - 1 || ext[q + 1] !== id) out[k + 1] |= 2;
    if (r === nz - 1 || ext[q + nx] !== id) out[k + m + 1] |= 4;
    if (c === 0 || ext[q - 1] !== id) out[k + m] |= 8;
  }
  for (let k0 = 0; k0 < out.length; k0++) while (out[k0]) {
    const d0 = out[k0] & 1 ? 0 : out[k0] & 2 ? 1 : out[k0] & 4 ? 2 : 3, P = [];
    let k = k0, d = d0;
    do {
      out[k] &= ~(1 << d);
      const c = k % m;
      P.push(bc + c + DX[d] * 0.5, br + (k - c) / m + DZ[d] * 0.5);
      k += DX[d] + DZ[d] * m;
      const o = out[k] | (k === k0 ? 1 << d0 : 0);
      d = o & (1 << ((d + 1) & 3)) ? (d + 1) & 3 : o & (1 << d) ? d : (d + 3) & 3;
    } while (k !== k0 || d !== d0);
    const L = straighten(P);
    if (L.length < 6) continue;
    for (let j = 0; j < L.length; j += 2) { L[j] = x0 + L[j] * res; L[j + 1] = z0 + L[j + 1] * res; }
    loops.push(L);
  }
  return loops;
}
// a closed line with as few of its corners as stay within TOL
function straighten(P) {
  const n = P.length / 2, keep = new Uint8Array(n);
  let a = 0, b = 0, best = -Infinity;
  for (let i = 0; i < n; i++) { const v = P[i * 2] * 0.8 + P[i * 2 + 1]; if (v > best) { best = v; a = i; } }
  best = -1;
  for (let i = 0; i < n; i++) { const dx = P[i * 2] - P[a * 2], dz = P[i * 2 + 1] - P[a * 2 + 1], d = dx * dx + dz * dz; if (d > best) { best = d; b = i; } }
  keep[a] = keep[b] = 1;
  const S = [a, b, b, a];
  while (S.length) {
    const e = S.pop(), s = S.pop(), len = (e - s + n) % n || n;
    if (len < 2) continue;
    const sx = P[s * 2], sz = P[s * 2 + 1], ex = P[e * 2] - sx, ez = P[e * 2 + 1] - sz, l = Math.sqrt(ex * ex + ez * ez);
    let far = -1, at = -1;
    for (let k = 1; k < len; k++) {
      const i = (s + k) % n, dx = P[i * 2] - sx, dz = P[i * 2 + 1] - sz, d = l > 1e-6 ? Math.abs(dx * ez - dz * ex) / l : Math.sqrt(dx * dx + dz * dz);
      if (d > far) { far = d; at = i; }
    }
    if (far > TOL) { keep[at] = 1; S.push(s, at, at, e); }
  }
  const out = [];
  for (let k = 0; k < n; k++) { const i = (a + k) % n; if (keep[i]) out.push(P[i * 2], P[i * 2 + 1]); }
  return out;
}
// The inside of an outline as trapezoids between two lines of equal z: [za, zb, left x at za, at zb, right x at za, at zb]×n
function zonesOf(loops) {
  const E = [], Z = [], out = [];
  for (const L of loops) for (let j = 0, i = L.length - 2; j < L.length; i = j, j += 2) {
    Z.push(L[j + 1]);
    if (Math.abs(L[i + 1] - L[j + 1]) > 1e-9) E.push(L[i + 1] < L[j + 1] ? [L[i], L[i + 1], L[j], L[j + 1]] : [L[j], L[j + 1], L[i], L[i + 1]]);
  }
  Z.sort((a, b) => a - b);
  for (let k = 0; k + 1 < Z.length; k++) {
    const za = Z[k], zb = Z[k + 1];
    if (zb - za < 1e-6) continue;
    const X = [];
    for (const e of E) if (e[1] <= za + 1e-9 && e[3] >= zb - 1e-9) { const f = (e[2] - e[0]) / (e[3] - e[1]); X.push([e[0] + f * (za - e[1]), e[0] + f * (zb - e[1])]); }
    X.sort((a, b) => a[0] + a[1] - b[0] - b[1]);
    for (let j = 0; j + 1 < X.length; j += 2) out.push(za, zb, X[j][0], X[j][1], X[j + 1][0], X[j + 1][1]);
  }
  return new Float64Array(out);
}

/** The part of a convex polygon where g(point) ≥ 0. mix(p, q, f): the point between p and q. */
export function clip(poly, g, mix) {
  const out = [], n = poly.length;
  for (let j = 0; j < n; j++) {
    const p = poly[j], q = poly[(j + 1) % n], dp = g(p), dq = g(q);
    if (dp >= 0) out.push(p);
    if ((dp > 0 && dq < 0) || (dp < 0 && dq > 0)) out.push(mix(p, q, dp / (dp - dq)));
  }
  return out;
}
/**
 * Splits a convex polygon on the outline of a way (seen from above): inside(piece) for every convex piece that lies in it,
 * outside(piece) for the others (either may be null). → true when some of it lies in the way. mix as in clip().
 */
export function split(way, poly, inside, outside, mix) {
  const T = way.zones, B = way.box;
  let x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity, some = false;
  for (const p of poly) { if (p.x < x0) x0 = p.x; if (p.x > x1) x1 = p.x; if (p.z < z0) z0 = p.z; if (p.z > z1) z1 = p.z; }
  if (x1 < B[0] || x0 > B[2] || z1 < B[1] || z0 > B[3]) { if (outside) outside(poly); return false; }
  const give = (P, f) => {   // (slivers of less than a square decimetre are dropped)
    let a = 0;
    for (let j = 1; j + 1 < P.length; j++) a += (P[j].x - P[0].x) * (P[j + 1].z - P[0].z) - (P[j].z - P[0].z) * (P[j + 1].x - P[0].x);
    if (a > 0.004 || a < -0.004) { f(P); return true; }
    return false;
  };
  let done = -Infinity;   // up to this z the polygon has been dealt with
  for (let k = 0; k < T.length;) {
    const za = T[k], zb = T[k + 1];
    let e = k;
    while (e < T.length && T[e] === za) e += 6;   // the trapezoids of one strip, from left to right
    if (zb > z0 && za < z1) {
      if (outside && za > done) give(clip(done > -Infinity ? clip(poly, (p) => p.z - done, mix) : poly, (p) => za - p.z, mix), outside);
      const S = clip(clip(poly, (p) => p.z - za, mix), (p) => zb - p.z, mix);
      if (S.length > 2) {
        const side = (a, b, s) => { const f = (b - a) / (zb - za); return (p) => s * (p.x - a - f * (p.z - za)); };
        let left = S;
        for (let j = k; j < e; j += 6) {
          if (inside && give(clip(clip(S, side(T[j + 2], T[j + 3], 1), mix), side(T[j + 4], T[j + 5], -1), mix), inside)) some = true;
          if (outside) { give(clip(left, side(T[j + 2], T[j + 3], -1), mix), outside); left = clip(left, side(T[j + 4], T[j + 5], 1), mix); if (left.length < 3) break; }
        }
        if (outside && left.length > 2) give(left, outside);
      }
      done = zb;
    }
    k = e;
  }
  if (outside) give(done > -Infinity ? clip(poly, (p) => p.z - done, mix) : poly, outside);
  return some;
}

// Where the line through the point p · (nx, nz) at a right angle to (nx, nz) runs inside a way: from, to, … in metres along (−nz, nx)
function crossings(way, nx, nz, p) {
  const S = [];
  for (const L of way.loops) for (let j = 0, i = L.length - 2; j < L.length; i = j, j += 2) {
    const da = L[i] * nx + L[i + 1] * nz - p, db = L[j] * nx + L[j + 1] * nz - p;
    if ((da > 0) === (db > 0)) continue;
    const f = da / (da - db);
    S.push((L[i + 1] + (L[j + 1] - L[i + 1]) * f) * nx - (L[i] + (L[j] - L[i]) * f) * nz);
  }
  return S.sort((a, b) => a - b);
}
// What stands just behind a point of a wall ((nx, nz): out of the wall), as in lab: −1 the model, k way k − 1, 0 nothing
function behind(w, lab, x, z, nx, nz) {
  for (let q = 0; q < 3; q++) {
    const d = (q === 0 ? 0.75 : q === 1 ? 0.35 : 1.3) * w.res, c = Math.floor((x - nx * d - w.x0) / w.res), r = Math.floor((z - nz * d - w.z0) / w.res);
    if (c < 0 || r < 0 || c >= w.nx || r >= w.nz) continue;
    const l = lab[r * w.nx + c];
    if (l) return l;
  }
  return 0;
}
// Does the model go on behind a point of the outline of way id − 1? (The outline is straighter than the border of its cells: some
// of them can lie behind it.)
function borders(w, lab, x, z, nx, nz, id) {
  for (let d = 0.35; d < 2.2; d += 0.55) {
    const c = Math.floor((x - nx * d * w.res - w.x0) / w.res), r = Math.floor((z - nz * d * w.res - w.z0) / w.res);
    if (c < 0 || r < 0 || c >= w.nx || r >= w.nz) return false;
    const l = lab[r * w.nx + c];
    if (l < 0) return true;
    if (l && l !== id) return false;
  }
  return false;
}
/**
 * The stretches that the ways cut out of a straight wall which stands at the distance p from the origin and looks out
 * towards (nx, nz): [from, to, number of the way]×n in metres along (−nz, nx), in order. Where the model itself stands
 * right behind the wall it only borders on a way, and stays.
 */
export function wallCuts(w, plan, nx, nz, p) {
  const out = [];
  for (let k = 0; k < plan.ways.length; k++) {
    const way = plan.ways[k], b = way.box, mid = (b[0] + b[2]) / 2 * nx + (b[1] + b[3]) / 2 * nz, half = Math.abs((b[2] - b[0]) / 2 * nx) + Math.abs((b[3] - b[1]) / 2 * nz);
    if (Math.abs(p - mid) > half) continue;
    const S = crossings(way, nx, nz, p);
    for (let j = 0; j + 1 < S.length; j += 2) {
      const a = S[j], len = S[j + 1] - a, m = Math.max(1, Math.round(len / w.res));
      if (len < 0.02) continue;
      const least = Math.min(m * 0.5, RUN / w.res);
      let from = 0;
      for (let q = 0; q < m;) {   // runs of cells with the model right behind the wall
        const at = (i) => { const s = a + len * (i + 0.5) / m; return behind(w, plan.lab, nx * p - nz * s, nz * p + nx * s, nx, nz) === -1; };
        if (!at(q)) { q++; continue; }
        let e = q + 1;
        while (e < m && at(e)) e++;
        if (e - q >= least) { if (q > from) out.push([a + len * from / m, a + len * q / m, k]); from = e; }
        q = e;
      }
      if (from < m) out.push([a + len * from / m, a + len, k]);
    }
  }
  if (out.length < 2) return out;
  out.sort((a, b) => a[0] - b[0]);
  const one = [out[0]];   // (what would stand between two cuts of the same way as a post is no wall)
  for (let j = 1; j < out.length; j++) { const l = one[one.length - 1], c = out[j]; if (c[2] === l[2] && c[0] - l[1] < POST) l[1] = Math.max(l[1], c[1]); else one.push(c); }
  return one;
}

/**
 * The walls that close the model again along the ways: every edge of an outline as far as it runs inside the model (tri: the
 * triangles it stands on) with the model on its other side → [ax, az, bx, bz, number of the way]×n; the way lies on the
 * side (bz − az, ax − bx).
 */
export function closings(w, plan, tri) {
  const out = [];
  plan.ways.forEach((way, k) => {
    for (const L of way.loops) for (let j = 0, i = L.length - 2; j < L.length; i = j, j += 2) {
      const ax = L[i], az = L[i + 1], ex = L[j] - ax, ez = L[j + 1] - az, len = Math.sqrt(ex * ex + ez * ez);
      if (len < 0.05) continue;
      const x0 = Math.min(ax, L[j]), x1 = Math.max(ax, L[j]), z0 = Math.min(az, L[j + 1]), z1 = Math.max(az, L[j + 1]), I = [];
      for (let f = 0; f < tri.length; f += 6) {
        if (Math.max(tri[f], tri[f + 2], tri[f + 4]) < x0 || Math.min(tri[f], tri[f + 2], tri[f + 4]) > x1 || Math.max(tri[f + 1], tri[f + 3], tri[f + 5]) < z0 || Math.min(tri[f + 1], tri[f + 3], tri[f + 5]) > z1) continue;
        let u0 = 0, u1 = 1;
        const turn = (tri[f + 2] - tri[f]) * (tri[f + 5] - tri[f + 1]) - (tri[f + 3] - tri[f + 1]) * (tri[f + 4] - tri[f]) < 0 ? -1 : 1;
        for (let g = 0; g < 3 && u0 < u1; g++) {
          const p = f + g * 2, q = f + ((g + 1) % 3) * 2, fx = tri[q] - tri[p], fz = tri[q + 1] - tri[p + 1];
          const da = turn * (fx * (az - tri[p + 1]) - fz * (ax - tri[p])), dd = turn * (fx * ez - fz * ex);   // inside: da + u · dd ≥ 0
          if (Math.abs(dd) < 1e-12) { if (da < 0) u1 = -1; } else if (dd > 0) u0 = Math.max(u0, -da / dd); else u1 = Math.min(u1, -da / dd);
        }
        if (u1 - u0 > 1e-6) I.push([u0, u1]);
      }
      I.sort((a, b) => a[0] - b[0]);
      for (let q = 0; q < I.length;) {
        const a = I[q][0];
        let b = I[q][1];
        for (q++; q < I.length && I[q][0] <= b + 0.03 / len; q++) if (I[q][1] > b) b = I[q][1];
        if ((b - a) * len < 0.05) continue;
        const m = Math.max(1, Math.round((b - a) * len / (1.5 * w.res)));
        for (let s = 0, run = -1; s <= m; s++) {
          let on = false;
          if (s < m) { const u = a + (b - a) * (s + 0.5) / m; on = borders(w, plan.lab, ax + ex * u, az + ez * u, -ez / len, ex / len, k + 1); }
          if (on && run < 0) run = s;
          else if (!on && run >= 0) {
            const u0 = a + (b - a) * run / m, u1 = a + (b - a) * s / m;
            out.push(ax + ex * u1, az + ez * u1, ax + ex * u0, az + ez * u0, k);
            run = -1;
          }
        }
      }
    }
  });
  return out;
}
