// Where a raised track, expressway or street passes a real building model: the room its trains or cars need is taken out of the
// model (js/plateau.js: _decide, _cut, _line). The way is measured (data/struct), and so is the model; but the survey draws a
// station with everything from the ground to the platform roof as one closed block, and the roof of a shop under the tracks
// as a flat lid at its highest point. Calculation only: no three.js, no DOM.
//
//   bandsOf(cells, box, y0, y1, ox, oz) → the pieces of deck that pass a model with that outline between those heights (below)
//   near(B, x0, y0, z0, x1, y1, z1)     → does a box (that of a triangle, places relative to (ox, oz)) come near one of them? If not there is nothing to cut
//   cutBands(B, poly, out, mix)         → takes the bands out of a convex polygon: out gets what is left; true if anything was taken
//   liningOf(B, at, side, lid)          → what closes the hollow model again along them: side(ax, az, bx, bz, bottom, top), lid(ring, height)
//
// A band: { x, z (its start), ux, uz (direction), l (length), a, b (how far it reaches to the left (−) and to the right), y0, k (height
// of the underside at the start, its slope), h (height of the opening), box (what it covers: [x0, y0, z0, x1, y1, z1]) }; heights are world heights, places relative to (ox, oz).
import { clip } from './cutout.js?v=7';

const UNDER = 0.25;                    // m left free below the underside of a deck
const ROOM_RAIL = 4.4, ROOM_MOTOR = 4.6, ROOM_ROAD = 4.6, ROOM_PATH = 2.6;   // height of the opening above the way
const JOINT = 0.4;                     // m: pieces of deck reach this far over their ends (bends)
const RAIL_HALF = 1.65, EDGE = 0.35;   // half the width a train needs; what a model may stand over the edge of a deck when it only touches it
const STEP = 1.5;                      // m: length of the pieces of the lining

// A piece of a raised footway whose model is the walkway itself, drawn down to the ground by the survey (audit J16: the bridge of
// 品川セントラルガーデン stood there as a wall of 13 m across the garden). Along the run that is taken out the model reaches the deck
// or is the roof over it (up to 4.6 m higher: the heights of the way and of the model are two measurements), and beside the way it
// ends, or goes on as something else: a tower more than 5 m higher, a hut more than 2.5 m lower. A terrace that goes on at the level
// of the way is the roof of a house, and a way that runs along the edge of a house is no walkway of its own: those stay as they are.
// → null, or { s0, s1 (the run along the piece), top (the room is taken out up to here, from below the ground: the game draws the deck,
//   its posts and its roof from the measured data), l, r (how far the model reaches beyond the edges of the way), over (its roofs up to here) }
const WALK_SHARE = 0.7, WALK_ROOF = 4.6, WALK_MIN = 2.5, WALK_RUN = 4;
function walkwayPiece(d, ax, az, ux, uz, l, ya, yb, base, at) {
  if ((ya + yb) / 2 - base < WALK_MIN || l < WALK_RUN) return null;
  const n = Math.max(2, Math.ceil(l / 2)), ext = [0, 0], ok = [];
  let over = -Infinity, first = -1, last = -1, good = 0;
  for (let q = 0; q <= n; q++) {
    const s = l * q / n, x = ax + ux * s, z = az + uz * s, y = ya + (yb - ya) * q / n, v = at(x, z) - y;
    let fit = v > -d.th - UNDER - 0.3 && v <= WALK_ROOF;
    for (let k = 0; k < 2 && fit; k++) {
      const e0 = k ? d.r : d.l, sg = k ? -1 : 1, level = (e) => { const t = at(x + uz * e * sg, z - ux * e * sg) - y; return t > -2.5 && t <= WALK_ROOF + 0.5; };
      if (level(e0 + 1.2) || level(e0 + 2.5)) fit = false;
    }
    ok.push(fit);
    if (fit) { if (first < 0) first = q; last = q; }
  }
  if (first < 0 || (last - first) * l / n < WALK_RUN) return null;
  for (let q = first; q <= last; q++) {
    if (!ok[q]) continue;
    good++;
    const s = l * q / n, x = ax + ux * s, z = az + uz * s, y = ya + (yb - ya) * q / n, t0 = at(x, z);
    if (t0 > over) over = t0;
    for (let k = 0; k < 2; k++) { const e0 = k ? d.r : d.l, sg = k ? -1 : 1; for (let e = 0.3; e <= 0.9; e += 0.3) { const t = at(x + uz * (e0 + e) * sg, z - ux * (e0 + e) * sg); if (t - y > -2.5 && t - y <= WALK_ROOF + 0.5) { if (e + 0.3 > ext[k]) ext[k] = e + 0.3; if (t > over) over = t; } } }
  }
  if (good < (last - first + 1) * WALK_SHARE) return null;
  return { s0: Math.max(0, first * l / n - 0.6), s1: Math.min(l, last * l / n + 0.6), top: over + 0.5, l: ext[0], r: ext[1], over: over + 0.3 };
}

// ground: the model is nothing else there (js/plateau.js _decide): pieces of raised footways that are the model itself are taken out
// from the ground (B.ground; B.over: the cells of the model up to this height are free below)
export function bandsOf(cells, box, y0, y1, ox, oz, at, ground) {
  const out = [];
  for (const c of cells) for (const d of c.decks) {
    if (d.ring || d.x0 > box[2] || d.x1 < box[0] || d.z0 > box[3] || d.z1 < box[1]) continue;
    const p = d.pts, room = d.rail ? ROOM_RAIL : d.motor ? ROOM_MOTOR : d.path ? ROOM_PATH : ROOM_ROAD, w = Math.max(d.l, d.r), runs = [];
    for (let k = 0, e = 0; k + 3 < p.length; k = e) {
      e = reach(p, d.ey, k);
      const ax = p[k], az = p[k + 1], bx = p[e], bz = p[e + 1], ya = d.ey[k >> 1], yb = d.ey[e >> 1];
      if (Math.max(ax, bx) + w < box[0] || Math.min(ax, bx) - w > box[2] || Math.max(az, bz) + w < box[1] || Math.min(az, bz) - w > box[3]) continue;
      if (!(Math.max(ya, yb) + room > y0 && Math.min(ya, yb) - d.th - UNDER < y1)) continue;
      const l = Math.sqrt((bx - ax) * (bx - ax) + (bz - az) * (bz - az));
      if (l < 0.05) continue;
      const ux = (bx - ax) / l, uz = (bz - az) / l;
      // does the model stand in the middle of the way, or does it only touch its side?
      let deep = false, inside = false;
      for (let q = 0, n = Math.ceil(l / 2); q <= n && (d.path || !deep); q++) { const s = l * q / n, v = at(ax + ux * s, az + uz * s) - ya - (yb - ya) * q / n; deep = deep || v > -d.th - UNDER; inside = inside || v > 0.8; }
      const walk = ground && d.path && deep ? walkwayPiece(d, ax, az, ux, uz, l, ya, yb, y0, at) : null;
      if (walk) { const B = { x: ax + ux * walk.s0 - ox, z: az + uz * walk.s0 - oz, ux, uz, l: walk.s1 - walk.s0, a: -d.r - walk.r, b: d.l + walk.l, y0: y0 - 1, k: 0, h: walk.top - y0 + 1, box: null, ground: true, over: walk.over }; B.box = boxOf(B); out.push(B); runs.push({ B, k, e, s0: walk.s0, s1: walk.s1, l }); continue; }
      if (d.path && (!deep || inside)) continue;      // (only a roof that reaches a little into a footbridge; a corridor or stairs inside a station: the model stays closed)
      let there = deep;      // (or stands at its edges at least)
      for (let q = 0, n = Math.ceil(l / 1.5); q <= n && !there; q++) { const s = l * q / n, y = ya + (yb - ya) * q / n - d.th - UNDER, x = ax + ux * s, z = az + uz * s; for (const e of [d.l - EDGE, d.l / 2, -d.r / 2, EDGE - d.r]) if (at(x + uz * e, z - ux * e) > y) { there = true; break; } }
      if (!there) continue;
      const cut = (e) => deep ? e : Math.max(0.4, d.rail ? Math.min(e, RAIL_HALF) : e - EDGE);
      const B = { x: ax - ox, z: az - oz, ux, uz, l, a: -cut(d.r), b: cut(d.l), y0: ya - d.th - UNDER, k: (yb - ya) / l, h: d.th + UNDER + room, box: null };
      B.box = boxOf(B);
      out.push(B);
    }
    // two runs of a walkway that meet at a bend of the way: each goes on past the corner, so that no wedge of the model is left standing
    // on the outer side between them
    for (let i = 0; i + 1 < runs.length; i++) {
      const A = runs[i], N = runs[i + 1];
      if (A.e !== N.k || A.s1 < A.l - 0.7 || N.s0 > 0.7) continue;
      const c = A.B.ux * N.B.ux + A.B.uz * N.B.uz, add = Math.min(4, Math.sqrt(Math.max(0, (1 - c) / (1 + c + 1e-9))) * (w + 1.2));
      if (!(add > 0.05)) continue;
      A.B.l += add; N.B.x -= N.B.ux * add; N.B.z -= N.B.uz * add; N.B.l += add;
      A.B.box = boxOf(A.B); N.B.box = boxOf(N.B);
    }
  }
  const all = out.box = [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity];      // (around all of them)
  for (const { box } of out) for (let k = 0; k < 3; k++) { if (box[k] < all[k]) all[k] = box[k]; if (box[k + 3] > all[k + 3]) all[k + 3] = box[k + 3]; }
  return out;
}

function boxOf(B) {
  const o = [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity], put = (k, v) => { if (v - 1e-6 < o[k]) o[k] = v - 1e-6; if (v + 1e-6 > o[k + 3]) o[k + 3] = v + 1e-6; };
  for (const s of [-JOINT, B.l + JOINT]) {
    for (const e of [B.a, B.b]) { put(0, B.x + B.ux * s + B.uz * e); put(2, B.z + B.uz * s - B.ux * e); }
    put(1, B.y0 + B.k * s); put(1, B.y0 + B.k * s + B.h);
  }
  return o;
}
export function near(bands, x0, y0, z0, x1, y1, z1) {
  const all = bands.box;
  if (!(x0 <= all[3] && x1 >= all[0] && z0 <= all[5] && z1 >= all[2] && y0 <= all[4] && y1 >= all[1])) return false;
  for (let i = 0; i < bands.length; i++) { const b = bands[i].box; if (x0 <= b[3] && x1 >= b[0] && z0 <= b[5] && z1 >= b[2] && y0 <= b[4] && y1 >= b[1]) return true; }
  return false;
}

// the last of the points of a deck that lie on one straight piece with point k (places and heights to 0.12 m)
function reach(p, y, k) {
  let e = k + 2;
  for (let n = e + 2; n < p.length; n += 2) {
    const ex = p[n] - p[k], ez = p[n + 1] - p[k + 1], l2 = ex * ex + ez * ez;
    if (l2 < 1e-6) break;
    let ok = true;
    for (let q = k + 2; q < n && ok; q += 2) {
      const x = p[q] - p[k], z = p[q + 1] - p[k + 1], t = (x * ex + z * ez) / l2, c = x * ez - z * ex;
      ok = t >= 0 && t <= 1 && c * c < 0.0144 * l2 && Math.abs(y[q >> 1] - y[k >> 1] - (y[n >> 1] - y[k >> 1]) * t) < 0.12;
    }
    if (!ok) break;
    e = n;
  }
  return e;
}

// how far a place lies along a band, and beside it
const along = (B, x, z) => (x - B.x) * B.ux + (z - B.z) * B.uz, beside = (B, x, z) => (x - B.x) * B.uz - (z - B.z) * B.ux;
const SIDES = [
  (B, p) => along(B, p.x, p.z) + JOINT, (B, p) => B.l + JOINT - along(B, p.x, p.z),
  (B, p) => beside(B, p.x, p.z) - B.a, (B, p) => B.b - beside(B, p.x, p.z),
  (B, p) => p.y - B.y0 - B.k * along(B, p.x, p.z), (B, p) => B.y0 + B.h + B.k * along(B, p.x, p.z) - p.y,
];

// does a polygon lie wholly on the far side of one side of the band (or reach over it by no more than 1 cm)? As SIDES has them
function misses(B, P) {
  let s0 = Infinity, s1 = -Infinity, e0 = Infinity, e1 = -Infinity, u0 = Infinity, u1 = -Infinity;
  for (let i = 0; i < P.length; i++) {
    const p = P[i], s = along(B, p.x, p.z), e = beside(B, p.x, p.z), u = p.y - B.y0 - B.k * s;
    if (s < s0) s0 = s; if (s > s1) s1 = s; if (e < e0) e0 = e; if (e > e1) e1 = e; if (u < u0) u0 = u; if (u > u1) u1 = u;
  }
  return s1 + JOINT <= 0.01 || B.l + JOINT - s0 <= 0.01 || e1 - B.a <= 0.01 || B.b - e0 <= 0.01 || u1 <= 0.01 || B.h - u0 <= 0.01;
}

export function cutBands(bands, poly, out, mix) {
  let left = [poly], any = false;
  for (const B of bands) {
    const next = [];
    for (const P of left) {
      if (misses(B, P)) { next.push(P); continue; }
      const parts = [];
      let rest = P;
      for (const f of SIDES) {
        const o = clip(rest, (p) => -f(B, p), mix);
        if (o.length > 2) parts.push(o);
        rest = clip(rest, (p) => f(B, p), mix);
        if (rest.length < 3) break;
      }
      if (rest.length < 3) { next.push(P); continue; }      // (it passes the corner of the band)
      any = true;
      for (const o of parts) next.push(o);
    }
    left = next;
    if (!left.length) break;
  }
  if (any) for (const P of left) out.push(P);
  return any;
}

// at(x, z): height of the model's roof there (−Infinity: it is not there)
export function liningOf(bands, at, side, lid) {
  let by = null;      // the other bands that lie where the walls of one are looked at (0.6 m beside it)
  const within = (x, z, y) => { for (const B of by) { if (x < B.box[0] || x > B.box[3] || z < B.box[2] || z > B.box[5]) continue; const s = along(B, x, z), e = beside(B, x, z); if (s > -JOINT && s < B.l + JOINT && e > B.a && e < B.b && y > B.y0 + B.k * s - 1 && y < B.y0 + B.k * s + B.h) return true; } return false; };
  for (const B of bands) {
    const n = Math.max(1, Math.round(B.l / STEP)), d = B.l / n, q = B.box;
    by = bands.filter((A) => A !== B && A.box[0] < q[3] + 0.7 && A.box[3] > q[0] - 0.7 && A.box[2] < q[5] + 0.7 && A.box[5] > q[2] - 0.7);
    for (let i = 0; i < n; i++) {
      const s = i * d, m = s + d / 2, lo = B.y0 + B.k * m, hi = lo + B.h, P = (u, e) => [B.x + B.ux * u + B.uz * e, B.z + B.uz * u - B.ux * e];
      for (let k = 0; k < 2; k++) {
        const e = k ? B.b : B.a, o = e + (e < 0 ? -0.6 : 0.6), x = B.x + B.ux * m + B.uz * o, z = B.z + B.uz * m - B.ux * o, t = at(x, z);
        if (!(t > lo + 0.4) || within(x, z, lo + 1)) continue;
        const a = P(s, e), b = P(s + d, e);
        // (seen from the way: the outside of the wall is towards it)
        if (e < 0) side(a[0], a[1], b[0], b[1], lo, Math.min(hi, t)); else side(b[0], b[1], a[0], a[1], lo, Math.min(hi, t));
      }
      if (at(B.x + B.ux * m, B.z + B.uz * m) > hi + 0.2) lid([P(s, B.a), P(s + d, B.a), P(s + d, B.b), P(s, B.b)], hi);
    }
  }
}
