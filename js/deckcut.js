// Where a raised track, expressway or street passes a real building model: the room its trains or cars need is taken out of the
// model (js/plateau.js: _decide, _cut, _line). The way is measured (data/struct), and so is the model; but the survey draws a
// station with everything from the ground to the platform roof as one closed block, and the roof of a shop under the tracks
// as a flat lid at its highest point. Calculation only: no three.js, no DOM.
//
//   bandsOf(cells, box, y0, y1, ox, oz, …, halls) → the pieces of deck that pass a model with that outline between those heights (below)
//   near(B, x0, y0, z0, x1, y1, z1)     → does a box (that of a triangle, places relative to (ox, oz)) come near one of them? If not there is nothing to cut
//   cutBands(B, poly, out, mix)         → takes the bands out of a convex polygon: out gets what is left; true if anything was taken
//   liningOf(B, at, side, lid)          → what closes the hollow model again along them: side(ax, az, bx, bz, bottom, top), lid(ring, height)
//   bandsStep, liningStep               → the same in small steps (js/step.js)
//
// A band: { x, z (its start), ux, uz (direction), l (length), a, b (how far it reaches to the left (−) and to the right), y0, k (height
// of the underside at the start, its slope), h (height of the opening), box (what it covers: [x0, y0, z0, x1, y1, z1]) }; heights are world heights, places relative to (ox, oz).
import { clip } from './cutout.js?v=12';
import { LEAD_ROOM } from './stairfeet.js?v=12';
import { due, run } from './step.js?v=12';

const UNDER = 0.25;                    // m left free below the underside of a deck
const ROOM_RAIL = 4.4, ROOM_MOTOR = 4.6, ROOM_ROAD = 4.6, ROOM_PATH = 2.6;   // height of the opening above the way
const JOINT = 0.4;                     // m: pieces of deck reach this far over their ends (bends)
const RAIL_HALF = 1.65, EDGE = 0.35;   // half the width a train needs; what a model may stand over the edge of a deck when it only touches it
const STEP = 1.5;                      // m: length of the pieces of the lining
// A platform beside the tracks (js/platforms.js: hallsOf) is one hall with them: its room goes from below its floor up to the roof of the
// model, no lower than HALL_LEAST over that floor and no higher than HALL_MOST over the bed (what is higher is a storey over it).
const HALL_LEAST = 2.9, HALL_MOST = 5.8, HALL_SKIN = 0.4, HALL_FLOOR = 0.5, HALL_BACK = 0.25;
const LAP = 0.06;                      // m: pieces of the ceiling reach over each other, so that no light falls through between them
const POST_STEP = 7.5, POST = 0.26;    // m: the posts under the roof of a platform
const CAR_SIDE = 1.6, CAR_TOP = 4.05;      // m: what a train takes up beside the middle of its track and over the rail
export const LOW_HALF = 1.65, LOW_ROOM = 4.4, LOW_DEEP = 0.6;      // m: the room of a train on the ground beside a model: half its width, its height, how far it goes under the rail
const GAP_MOST = 4.5, GAP_DY = 1.5;    // m: what is left of the model between two tracks, or a track and a platform, at one level goes as well: up to this width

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

// The survey closes a pedestrian deck with a flat lid at the height of its parapet, up to 1.3 m over the floor that the laser measured: whoever
// walked there stood in it up to the hips (府中, 田町, 聖蹟桜ヶ丘). What lies lower over the way than a head is no ceiling: that is taken out, and
// the sides that stay are the parapet. Longer runs with room to stand below are corridors.
const LID = 1.6;
function lidRuns(out, d, ax, az, ux, uz, l, ya, yb, ox, oz, at) {
  const n = Math.max(1, Math.ceil(l)), k = (yb - ya) / l, low = -d.th - UNDER;
  for (let q = 0, from = -1, last = -1, lid = false; q <= n + 1; q++) {
    const s = l * q / n, v = q > n ? Infinity : at(ax + ux * s, az + uz * s) - ya - k * s;
    if (v > low && v <= LID) { if (from < 0) from = q; last = q; lid = lid || v > 0.15; continue; }
    if (v <= low && q <= n) continue;
    if (lid) {
      const a = l * Math.max(0, from - 0.5) / n, b = l * Math.min(n, last + 0.5) / n;
      const B = { x: ax + ux * a - ox, z: az + uz * a - oz, ux, uz, l: b - a, a: -d.r, b: d.l, y0: ya + k * a + low, k, h: LID + 0.3 - low, box: null, rail: false, deep: true, bed: -low };
      B.box = boxOf(B); out.push(B);
    }
    from = last = -1; lid = false;
  }
}

// The same for a roof on posts that a walkway or a stair runs through (上野, 両国: the deck over the tracks is a sheet of the survey half a metre
// over the measured floor): only the lids over it → bands like those of bandsStep
export function lidsOf(cells, box, ox, oz, at) {
  const out = [];
  for (const c of cells) for (const d of c.decks) {
    if (!d.path || d.ring || !d.pts || d.under || d.low || d.x0 > box[2] || d.x1 < box[0] || d.z0 > box[3] || d.z1 < box[1]) continue;
    const p = d.pts, w = Math.max(d.l, d.r);
    for (let k = 0, e; k + 3 < p.length; k = e) {
      e = reach(p, d.ey, k);
      const ax = p[k], az = p[k + 1], bx = p[e], bz = p[e + 1], l = Math.hypot(bx - ax, bz - az);
      if (l < 0.05 || Math.max(ax, bx) + w < box[0] || Math.min(ax, bx) - w > box[2] || Math.max(az, bz) + w < box[1] || Math.min(az, bz) - w > box[3]) continue;
      lidRuns(out, d, ax, az, (bx - ax) / l, (bz - az) / l, l, d.ey[k >> 1], d.ey[e >> 1], ox, oz, at);
    }
  }
  const all = out.box = [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity];
  for (const { box } of out) for (let k = 0; k < 3; k++) { if (box[k] < all[k]) all[k] = box[k]; if (box[k + 3] > all[k + 3]) all[k + 3] = box[k + 3]; }
  return out;
}

// Where a footway meets the outer wall of a storey over the tracks: a door as wide as the way (what lies behind it is a hall: js/plateau.js)
const DOOR = 0.8, DOOR_H = 2.5;      // m: to both sides of the wall; its height
function doorsAt(out, d, ax, az, ux, uz, l, ya, yb, ox, oz, at, open) {
  const n = Math.max(1, Math.ceil(l / 0.5)), k = (yb - ya) / l, inside = (s) => { const x = ax + ux * s, z = az + uz * s; return at(x, z) - ya - k * s > DOOR_H && open(x, z); };
  for (let q = -1, was; q <= n + 1; q++) {
    const s = l * q / n, on = inside(s);
    if (q >= 0 && on !== was) {
      const a = l * (q - 0.5) / n - DOOR, B = { x: ax + ux * a - ox, z: az + uz * a - oz, ux, uz, l: 2 * DOOR, a: 0.15 - d.r, b: d.l - 0.15, y0: ya + k * a - d.th - 0.02, k, h: d.th + 0.02 + DOOR_H, box: null, rail: false, deep: true, bed: d.th + 0.02, door: true };
      B.box = boxOf(B); out.push(B);
    }
    was = on;
  }
}

// ground: the model is nothing else there (js/plateau.js _decide): pieces of raised footways that are the model itself are taken out
// from the ground (B.ground; B.over: the cells of the model up to this height are free below)
export function bandsOf(...a) { return run(bandsStep(...a)); }
// open(x, z): a storey over the tracks lies there (null: the model has none): a footway that leads into it goes through a door
export function* bandsStep(cells, box, y0, y1, ox, oz, at, ground, halls, low, open) {
  const out = [], rest = [];
  out.steps = [];
  for (const c of cells) for (const d of c.decks) {
    if (d.ring || d.x0 > box[2] || d.x1 < box[0] || d.z0 > box[3] || d.z1 < box[1]) continue;
    const p = d.pts, room = d.rail ? ROOM_RAIL : d.motor ? ROOM_MOTOR : d.path ? ROOM_PATH : ROOM_ROAD, w = Math.max(d.l, d.r), runs = [];
    for (let k = 0, e = 0; k + 3 < p.length || rest.length;) {
      if (due()) yield;
      // (what a walkway taken out from the ground leaves of its piece at both ends is looked at like any other)
      const R = rest.pop();
      if (!R) e = reach(p, d.ey, k);
      const from = k, [ax, az, bx, bz, ya, yb] = R || [p[k], p[k + 1], p[e], p[e + 1], d.ey[k >> 1], d.ey[e >> 1]];
      if (!R) k = e;
      if (Math.max(ax, bx) + w < box[0] || Math.min(ax, bx) - w > box[2] || Math.max(az, bz) + w < box[1] || Math.min(az, bz) - w > box[3]) continue;
      if (!(Math.max(ya, yb) + room > y0 && Math.min(ya, yb) - d.th - UNDER < y1)) continue;
      const l = Math.sqrt((bx - ax) * (bx - ax) + (bz - az) * (bz - az));
      if (l < 0.05) continue;
      const ux = (bx - ax) / l, uz = (bz - az) / l;
      // does the model stand in the middle of the way, or does it only touch its side?
      let deep = false, inside = false;
      for (let q = 0, n = Math.ceil(l / 2); q <= n && (d.path || !deep); q++) { const s = l * q / n, v = at(ax + ux * s, az + uz * s) - ya - (yb - ya) * q / n; deep = deep || v > -d.th - UNDER; inside = inside || v > 0.8; }
      if (open && d.path) out.steps.push({ x: ax - ox, z: az - oz, ux, uz, l, a: -d.r, b: d.l, y: ya, k: (yb - ya) / l });
      const walk = !R && ground && d.path && deep ? walkwayPiece(d, ax, az, ux, uz, l, ya, yb, y0, at) : null;
      if (walk) { const B = { x: ax + ux * walk.s0 - ox, z: az + uz * walk.s0 - oz, ux, uz, l: walk.s1 - walk.s0, a: -d.r - walk.r, b: d.l + walk.l, y0: y0 - 1, k: 0, h: walk.top - y0 + 1, box: null, ground: true, over: walk.over }; B.box = boxOf(B); out.push(B); runs.push({ B, k: from, e, s0: walk.s0, s1: walk.s1, l });
        for (const [a, b] of [[0, walk.s0], [walk.s1, l]]) if (b - a > 0.5) rest.push([ax + ux * a, az + uz * a, ax + ux * b, az + uz * b, ya + (yb - ya) * a / l, ya + (yb - ya) * b / l]);
        continue; }
      if (d.path && !deep) continue;
      if (inside && d.path) { lidRuns(out, d, ax, az, ux, uz, l, ya, yb, ox, oz, at); if (open && !d.stair) doorsAt(out, d, ax, az, ux, uz, l, ya, yb, ox, oz, at, open); continue; }      // (a corridor or stairs inside a station: the model stays closed where one can stand under it)
      let there = deep;      // (or stands at its edges at least)
      for (let q = 0, n = Math.ceil(l / 1.5); q <= n && !there; q++) { const s = l * q / n, y = ya + (yb - ya) * q / n - d.th - UNDER, x = ax + ux * s, z = az + uz * s; for (const e of [d.l - EDGE, d.l / 2, -d.r / 2, EDGE - d.r]) if (at(x + uz * e, z - ux * e) > y) { there = true; break; } }
      if (!there) continue;
      const cut = (e) => deep ? e : Math.max(0.4, d.rail ? Math.min(e, RAIL_HALF) : e - EDGE);
      const B = { x: ax - ox, z: az - oz, ux, uz, l, a: -cut(d.r), b: cut(d.l), y0: ya - d.th - UNDER, k: (yb - ya) / l, h: d.th + UNDER + room, box: null, rail: d.rail, deep, bed: d.th + UNDER };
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
  if (low && low.length) yield* lowBands(out, low, y0, ox, oz, low.at || at);
  if (halls && halls.length) yield* hallBands(out, halls, box, y0, y1, ox, oz, at);
  const all = out.box = [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity];      // (around all of them)
  for (const { box } of out) for (let k = 0; k < 3; k++) { if (box[k] < all[k]) all[k] = box[k]; if (box[k + 3] > all[k + 3]) all[k + 3] = box[k + 3]; }
  return out;
}

// Tracks on the ground beside which the model stands nearer than a train is wide (or that run through a corner of it): the survey and the map are
// two measurements, and the wall of a house is up to 1.5 m out of place against the track. The room of the train is taken out of it.
// The same for a public street on the ground whose middle runs through the model (audit J24): the survey is some years older than the map, or the
// corner of a house stands out of place.
// low: [ax, az, bx, bz, height of the way at a, at b, half its width, its room, how far beside its middle the model counts]×n
function* lowBands(out, low, y0, ox, oz, at) {
  for (let k = 0; k < low.length; k += 9) {
    const ax = low[k], az = low[k + 1], dx = low[k + 2] - ax, dz = low[k + 3] - az, ya = low[k + 4], l = Math.sqrt(dx * dx + dz * dz), rise = (low[k + 5] - ya) / l, half = low[k + 6], room = low[k + 7], reach = low[k + 8];
    if (l < 0.05 || y0 > Math.max(ya, low[k + 5]) + room - 0.2) continue;      // (the floor of the model lies over it)
    if (room === LEAD_ROOM) {      // (from the foot of a stair: only as far as the open ground, if there is any)
      let q = Math.ceil(l / 0.5);
      while (q >= 0 && !(at(ax + dx * q * 0.5 / l, az + dz * q * 0.5 / l) > ya + (low[k + 5] - ya) * q * 0.5 / l + 0.45)) q--;
      if (q * 0.5 > l - 0.6) continue;
    }
    const ux = dx / l, uz = dz / l, n = Math.max(1, Math.ceil(l / 0.7)), pad = Math.max(0.8, half - 1.2);
    let s0 = -1, s1 = -1, top = 0;
    const put = () => {
      if (s0 < 0) return;
      const a = Math.max(0, s0 - pad), b = Math.min(l, s1 + pad), h = top < room + 0.9 ? top + 0.3 : room;      // (what would be left over it as a thin slab goes, too)
      const B = { x: ax + ux * a - ox, z: az + uz * a - oz, ux, uz, l: b - a, a: -half, b: half, y0: ya + rise * a - LOW_DEEP, k: rise, h: LOW_DEEP + Math.max(room, h), box: null, low: true, half, street: room > LOW_ROOM || room === LEAD_ROOM, bed: LOW_DEEP };
      B.box = boxOf(B); out.push(B); s0 = -1; top = 0;
    };
    for (let q = 0; q <= n; q++) {
      if (due()) yield;
      const s = l * q / n, y = ya + rise * s;
      let v = -Infinity;
      for (let e = -reach; e < reach + 0.1; e += 0.5) { const o = at(ax + ux * s + uz * e, az + uz * s - ux * e) - y; if (o > v) v = o; }
      if (!(v > 0.45)) continue;
      if (s0 >= 0 && s - s1 > 4) put();
      if (s0 < 0) s0 = s;
      s1 = s; if (v > top) top = v;
    }
    put();
  }
}
// the wall lines of a model ([ax, az, bx, bz]×n) without what lies in the room of the trains of its low bands → out
export function linesBeside(bands, sg, from, to, out) {
  for (let k = from; k < to; k++) {
    let L = [[sg[k * 4], sg[k * 4 + 1], sg[k * 4 + 2], sg[k * 4 + 3]]];
    for (const B of bands) if (B.low) {
      const N = [];
      for (const w of L) {
        const s0 = along(B, w[0], w[1]), s1 = along(B, w[2], w[3]), e0 = beside(B, w[0], w[1]), e1 = beside(B, w[2], w[3]);
        let u = 0, v = 1;      // (the part of the line inside: between these shares of it)
        for (const [p, q, a, b] of [[s0, s1, -JOINT, B.l + JOINT], [e0, e1, B.a, B.b]]) {
          const d = q - p;
          if (Math.abs(d) < 1e-6) { if (p <= a || p >= b) v = -1; continue; }
          const t0 = (a - p) / d, t1 = (b - p) / d; u = Math.max(u, Math.min(t0, t1)); v = Math.min(v, Math.max(t0, t1));
        }
        if (!(v > u + 1e-6)) { N.push(w); continue; }
        const P = (f) => [w[0] + (w[2] - w[0]) * f, w[1] + (w[3] - w[1]) * f], len = Math.hypot(w[2] - w[0], w[3] - w[1]);
        if (u * len > 0.05) N.push([w[0], w[1], ...P(u)]);
        if ((1 - v) * len > 0.05) N.push([...P(v), w[2], w[3]]);
      }
      L = N;
    }
    for (const w of L) out.push(w[0], w[1], w[2], w[3]);
  }
}
export const lowWall = (bands, x, z) => bands.some((B) => { if (!B.low) return false; const s = along(B, x, z); return s > -JOINT - 0.1 && s < B.l + JOINT + 0.1 && Math.abs(Math.abs(beside(B, x, z)) - B.half) < 0.1; });

// the platforms that lie in the model, and one ceiling for them and the tracks beside them
// how far from the side sg of a band, at s along it, the next of the bands `by` begins (0: none within GAP_MOST). (A function of its own, like
// lowest and topped: loops inside of a generator that is run once are never compiled.)
function gapTo(by, B, sg, s) {
  for (let g = 0.1; g <= GAP_MOST; g += 0.3) {
    const e = sg ? B.b + g : B.a - g, x = B.x + B.ux * s + B.uz * e, z = B.z + B.uz * s - B.ux * e;
    for (let i = 0; i < by.length; i++) {
      const A = by[i], q = A.box;
      if (x < q[0] || x > q[3] || z < q[2] || z > q[5]) continue;
      const u = along(A, x, z), v = beside(A, x, z);
      if (u > -JOINT && u < A.l + JOINT && v > A.a0 && v < A.b0) return g;
    }
  }
  return 0;
}
// the lowest ceiling of those that band B touches at one level
function lowest(beds, B, close, level) {
  for (const A of beds) {
    if (A === B || !(B.up > A.up) || B.up - A.up > 1.4 || !close(A, B, A.l + B.l + 2) || !level(A, B)) continue;
    const m = [B.x + B.ux * B.l / 2, B.z + B.uz * B.l / 2], u = along(A, m[0], m[1]), v = beside(A, m[0], m[1]), wB = (B.b - B.a) / 2;
    if (u > -B.l / 2 && u < A.l + B.l / 2 && v > A.a - wB - 1 && v < A.b + wB + 1) B.up = Math.max(A.up, B.hall ? B.hall + HALL_LEAST : ROOM_RAIL);
  }
}
// which of the four places across a strip of the ceiling have something of the model above them: first + 8 × last (−1: none)
function topped(at, B, e0, w, s, y) {
  let g0 = 4, g1 = -1;
  for (let f = 0; f < 4; f++) { const e = e0 + w * (f + 0.5) / 4; if (at(B.x + B.ux * s + B.uz * e, B.z + B.uz * s - B.ux * e) > y + 0.005) { if (f < g0) g0 = f; g1 = f; } }
  return g1 < 0 ? -1 : g0 + g1 * 8;
}
function* hallBands(out, halls, box, y0, y1, ox, oz, at) {
  const mine = [], rails = out.filter((B) => B.rail);
  for (const p of halls) {
    if (p.x0 > box[2] || p.x1 < box[0] || p.z0 > box[3] || p.z1 < box[1] || !(Math.max(p.ya, p.yb) + p.H + HALL_LEAST > y0 && Math.min(p.ya, p.yb) - HALL_FLOOR < y1)) continue;
    if (due()) yield;
    const dx = p.bx - p.ax, dz = p.bz - p.az, l = Math.sqrt(dx * dx + dz * dz);
    if (l < 0.05) continue;
    const ux = dx / l, uz = dz / l, n = Math.max(1, Math.ceil(l / 2));
    let deep = false, edge = false;
    for (let q = 0; q <= n && !deep; q++) for (const e of [0, -p.hw / 2, p.hw / 2, EDGE - p.hw, p.hw - EDGE]) if (at(p.ax + ux * l * q / n + uz * e, p.az + uz * l * q / n - ux * e) > p.ya + (p.yb - p.ya) * q / n - HALL_FLOOR) { if (Math.abs(e) > p.hw / 2 + 0.01) edge = true; else deep = true; }
    if (!deep && !edge) continue;
    const w = deep ? p.hw + HALL_BACK : p.hw - EDGE, B = { x: p.ax - ox, z: p.az - oz, ux, uz, l, a: -w, b: w, y0: p.ya - HALL_FLOOR, k: (p.yb - p.ya) / l, h: 0, box: null, hall: p.H, back: p.back, hw: p.hw, bed: HALL_FLOOR };
    B.up = ceiling(B, at, ox, oz, p.H + HALL_LEAST); B.box = boxOf(B);
    mine.push(B);
  }
  if (!mine.length && rails.length < 2) return;
  // (what lies beside what: over a stretch of more than a metre, at one level)
  const beds = rails.concat(mine), level = (A, B) => { const s = along(A, B.x + B.ux * B.l / 2, B.z + B.uz * B.l / 2); return Math.abs(A.y0 + A.bed + A.k * Math.max(0, Math.min(A.l, s)) - B.y0 - B.bed - B.k * B.l / 2) < GAP_DY; };
  for (const B of rails) { if (due()) yield; B.up = ceiling(B, at, ox, oz, ROOM_RAIL); }
  // (could the one reach the other? false: they are farther apart than d)
  const close = (A, B, d) => { const m = (A.l + B.l) / 2 + Math.max(-A.a, A.b) + Math.max(-B.a, B.b) + d, x = A.x + A.ux * A.l / 2 - B.x - B.ux * B.l / 2, z = A.z + A.uz * A.l / 2 - B.z - B.uz * B.l / 2; return x * x + z * z < m * m; };
  for (const B of rails) {
    if (!B.deep) continue;
    if (due()) yield;
    const by = beds.filter((A) => A !== B && Math.abs(A.ux * B.ux + A.uz * B.uz) > 0.9 && close(A, B, GAP_MOST + 1) && level(A, B)), n = Math.max(1, Math.round(B.l / 3)), wide = [0, 0];
    for (const sg of [0, 1]) {
      let hit = 0, most = 0;
      for (let q = 0; q <= n; q++) {
        if (due()) yield;
        const g = by.length ? gapTo(by, B, sg, B.l * (q + 0.5) / (n + 1)) : 0;
        if (g) { hit++; if (g > most) most = g; }
      }
      if (hit > n * 0.6) wide[sg] = most + 0.1;
    }
    B.w = wide;
  }
  for (const B of rails) if (B.w) { B.a -= B.w[0]; B.b += B.w[1]; }
  // one ceiling where they touch: the lowest that every one of them can have (js/plateau.js draws it), so the hall is not a row of tunnels
  for (const B of mine) out.push(B);
  for (let pass = 0; pass < 3; pass++) for (const B of beds) { if (due()) yield; lowest(beds, B, close, level); }
  for (const B of beds) { if (mine.length) B.h = B.bed + B.up; B.box = boxOf(B); }
}
// how high over the bed the room of a band can be: up to the lower roofs of the model there
function ceiling(B, at, ox, oz, least) {
  const H = [], n = Math.max(2, Math.ceil(B.l / 2));
  B.a0 = B.a; B.b0 = B.b;
  for (let q = 0; q <= n; q++) for (const f of [0.2, 0.5, 0.8]) {
    const s = B.l * q / n, e = B.a + (B.b - B.a) * f, v = at(B.x + ox + B.ux * s + B.uz * e, B.z + oz + B.uz * s - B.ux * e) - B.y0 - B.bed - B.k * s;
    if (v > least) H.push(v);
  }
  if (!H.length) return least;
  H.sort((a, b) => a - b);
  return Math.max(least, Math.min(HALL_MOST, H[Math.floor(H.length * 0.15)] - HALL_SKIN));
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
      any = B.hit = true;
      for (const o of parts) next.push(o);
    }
    left = next;
    if (!left.length) break;
  }
  if (any) for (const P of left) out.push(P);
  return any;
}

// A wall along a street or track on the ground through a model, from lo to hi: without the room of the bands that cross it, in pieces → out
export function wallBeside(bands, ax, az, bx, bz, lo, hi, out) {
  const x0 = Math.min(ax, bx), x1 = Math.max(ax, bx), z0 = Math.min(az, bz), z1 = Math.max(az, bz), l = Math.hypot(bx - ax, bz - az);
  const by = bands.filter((B) => !(B.low && !B.hit) && B.box[0] < x1 && B.box[3] > x0 && B.box[2] < z1 && B.box[5] > z0 && B.box[1] < hi && B.box[4] > lo);
  if (!by.length || l < 0.02) { out.push(ax, az, bx, bz, lo, hi); return; }
  const n = Math.max(1, Math.ceil(l / 1.5)), P = (i) => [ax + (bx - ax) * i / n, az + (bz - az) * i / n];
  let from = 0, was = null;
  const put = (to) => { const a = P(from), b = P(to); for (let k = 0; k < was.length; k += 2) out.push(a[0], a[1], b[0], b[1], was[k], was[k + 1]); };
  for (let i = 0; i < n; i++) {
    const p = P(i + 0.5);
    let R = [lo, hi];
    for (const B of by) {
      const s = along(B, p[0], p[1]), e = beside(B, p[0], p[1]);
      if (s < -JOINT || s > B.l + JOINT || e < B.a || e > B.b) continue;
      const y0 = B.y0 + B.k * s, y1 = y0 + B.h, N = [];
      for (let k = 0; k < R.length; k += 2) { if (R[k] < y0 - 0.05) N.push(R[k], Math.min(R[k + 1], y0)); if (R[k + 1] > y1 + 0.05) N.push(Math.max(R[k], y1), R[k + 1]); }
      R = N;
    }
    if (was && (R.length !== was.length || R.some((v, k) => Math.abs(v - was[k]) > 0.05))) { put(i); from = i; was = null; }
    if (!was) was = R;
  }
  if (was) put(n);
}

// at(x, z): height of the model's roof there (−Infinity: it is not there)
export function liningOf(...a) { return run(liningStep(...a)); }
export function* liningStep(bands, at1, side0, lid, atLow) {
  const posts = [], tracks = bands.filter((B) => B.rail).concat(bands.ground || []), T = [];      // T: a box around what each track keeps free: x0, z0, x1, z1
  for (const B of tracks) { const m = CAR_SIDE + 0.8, x = B.x + B.ux * B.l, z = B.z + B.uz * B.l; T.push(Math.min(B.x, x) - m, Math.min(B.z, z) - m, Math.max(B.x, x) + m, Math.max(B.z, z) + m); }
  const about = [];      // the tracks near the band that is lined
  // (no wall in the way of a train: not nearer than CAR_SIDE to the middle of a track, from the rail up to CAR_TOP)
  const side = (ax, az, bx, bz, lo, hi) => {
    const x = (ax + bx) / 2, z = (az + bz) / 2, x0 = Math.min(ax, bx), x1 = Math.max(ax, bx), z0 = Math.min(az, bz), z1 = Math.max(az, bz);
    for (let i = 0; i < about.length; i++) {
      const g = about[i] * 4;
      if (x1 < T[g] || x0 > T[g + 2] || z1 < T[g + 1] || z0 > T[g + 3]) continue;
      const B = tracks[about[i]], reach = lowNow ? 1.5 : CAR_SIDE;
      for (let k = 0; k < 3; k++) {
        const px = k ? k > 1 ? bx : ax : x, pz = k ? k > 1 ? bz : az : z, s = along(B, px, pz), e = beside(B, px, pz);
        if (s < -0.5 || s > B.l + 0.5 || Math.abs(e) > reach) continue;
        const y = B.y0 + B.bed + B.k * s;
        if (hi < y + 0.3 || lo > y + CAR_TOP) continue;
        if (hi > y + CAR_TOP + 0.3) { lo = y + CAR_TOP; continue; }
        return;
      }
    }
    side0(ax, az, bx, bz, lo, hi);
  };
  let lowNow = false, at = at1;      // (a band of lowBands is lined: its own wall is nearer; the places that the model is open at anyway do not count)
  let by = null;      // the other bands that lie where the walls of one are looked at (0.6 m beside it)
  const over = (x, z, y) => { let h = -Infinity; for (const B of by) { if (x < B.box[0] || x > B.box[3] || z < B.box[2] || z > B.box[5]) continue; const s = along(B, x, z), e = beside(B, x, z); if (s > -JOINT && s < B.l + JOINT && e > B.a && e < B.b && y > B.y0 + B.k * s - 1 && y < B.y0 + B.k * s + B.h) h = Math.max(h, B.y0 + B.k * s + B.h); } return h; };      // (the ceiling of the band beside it)
  const within = (x, z, y) => { for (const B of by) { if (x < B.box[0] || x > B.box[3] || z < B.box[2] || z > B.box[5]) continue; const s = along(B, x, z), e = beside(B, x, z); if (s > -JOINT && s < B.l + JOINT && e > B.a && e < B.b && y > B.y0 + B.k * s - 1 && y < B.y0 + B.k * s + B.h) return true; } return false; };
  for (const B of bands) {
    if (B.low && !B.hit) continue;      // (a roof that reaches out over the train: nothing had to be taken away)
    lowNow = !!B.low; at = lowNow && atLow ? atLow : at1;
    const n = Math.max(1, Math.round(B.l / STEP)), d = B.l / n, q = B.box;
    by = bands.filter((A) => A !== B && A.box[0] < q[3] + 0.7 && A.box[3] > q[0] - 0.7 && A.box[2] < q[5] + 0.7 && A.box[5] > q[2] - 0.7);
    about.length = 0;
    for (let i = 0; i < tracks.length; i++) if (T[i * 4] < q[3] + 1 && T[i * 4 + 2] > q[0] - 1 && T[i * 4 + 1] < q[5] + 1 && T[i * 4 + 3] > q[2] - 1) about.push(i);
    for (let i = 0; i < n; i++) {
      if (due()) yield;
      const s = i * d, m = s + d / 2, lo = B.y0 + B.k * m, hi = lo + B.h, P = (u, e) => [B.x + B.ux * u + B.uz * e, B.z + B.uz * u - B.ux * e];
      for (let k = 0; k < 2; k++) {
        const e = k ? B.b : B.a, o = e + (e < 0 ? -0.6 : 0.6), x = B.x + B.ux * m + B.uz * o, z = B.z + B.uz * m - B.ux * o, t = at(x, z);
        if (!(t > lo + 0.4)) continue;
        const a = P(s, e), b = P(s + d, e), c = over(x, z, lo + 1);
        if (c > -Infinity) { if (B.up && c < hi - 0.05 && t > c + 0.05) { if (e < 0) side(a[0], a[1], b[0], b[1], c, Math.min(hi, t)); else side(b[0], b[1], a[0], a[1], c, Math.min(hi, t)); } continue; }
        // (seen from the way: the outside of the wall is towards it)
        if (e < 0) side(a[0], a[1], b[0], b[1], lo, Math.min(hi, t)); else side(b[0], b[1], a[0], a[1], lo, Math.min(hi, t));
      }
    }
    // the ceiling, where something of the model is left above: in strips along the way
    // (four places across a strip are looked at: where the model ends within the strip, the ceiling ends there too, half a cell of the height map farther)
    const wide = B.b - B.a, c = Math.max(1, Math.round(wide / 2.2)), w = wide / c;
    for (let i = 0; i < c; i++) {
      if (due()) yield;
      const e0 = B.a + w * i;
      let from = -1, f0 = 4, f1 = -1;
      for (let j = 0; j <= n; j++) {
        const s = (j + 0.5) * d, y = B.y0 + B.h + B.k * s;
        const g = j < n ? topped(at, B, e0, w, s, y) : -1, g0 = g < 0 ? 4 : g & 7, g1 = g < 0 ? -1 : g >> 3;
        const on = g1 >= 0;
        if (on && from < 0) { from = j; f0 = g0; f1 = g1; }
        else if (from >= 0 && (!on || Math.abs(g0 - f0) + Math.abs(g1 - f1) > 1 || (Math.abs(B.k) > 0.002 && j - from >= 4))) {
          const s0 = from * d - LAP, s1 = j * d + LAP, a = f0 ? e0 + w * (f0 - 0.5) / 4 : e0 - LAP, b = f1 < 3 ? e0 + w * (f1 + 1.5) / 4 : e0 + w + LAP, P = (u, v) => [B.x + B.ux * u + B.uz * v, B.z + B.uz * u - B.ux * v];
          lid([P(s0, a), P(s1, a), P(s1, b), P(s0, b)], B.y0 + B.h + B.k * (s0 + s1) / 2);
          from = on ? j : -1; f0 = g0; f1 = g1;
        } else if (on) { if (g0 < f0) f0 = g0; if (g1 > f1) f1 = g1; }
      }
    }
    // the posts of the roof over a platform: one row down the middle, two on a wide one, nearer to the back where trains stop on one side only
    if (B.hall && B.hw > 1.3) {
      const np = Math.max(1, Math.round(B.l / POST_STEP)), row = B.back ? [B.back * B.hw * 0.48] : B.hw > 4.25 ? [-B.hw * 0.4, B.hw * 0.4] : [0], c = POST / 2;
      if (due()) yield;
      for (let i = 0; i < np; i++) for (const e of row) {
        const s = B.l * (i + 0.5) / np, hi = B.y0 + B.k * s + B.h, x = B.x + B.ux * s + B.uz * e, z = B.z + B.uz * s - B.ux * e;
        if (!(at(x, z) > hi + 0.15) || posts.some((p) => Math.abs(p[0] - x) < 3.5 && Math.abs(p[1] - z) < 3.5)) continue;      // (two records of one platform)
        posts.push([x, z]);
        const lo = B.y0 + B.k * s + B.bed + B.hall - 0.05, q = [[-c, -c], [c, -c], [c, c], [-c, c]].map(([u, v]) => [x + B.ux * u + B.uz * v, z + B.uz * u - B.ux * v]);
        for (let k = 0; k < 4; k++) side(q[(k + 1) % 4][0], q[(k + 1) % 4][1], q[k][0], q[k][1], lo, hi);
      }
    }
    // where a platform ends in the model: the wall across its end
    if (B.hall) for (const end of [0, 1]) {
      const s = end ? B.l + JOINT : -JOINT, o = end ? s + 0.6 : s - 0.6, c = Math.max(1, Math.round((B.b - B.a) / STEP)), w = (B.b - B.a) / c, lo = B.y0 + B.k * s;
      for (let i = 0; i < c; i++) {
        const e = B.a + w * (i + 0.5), x = B.x + B.ux * o + B.uz * e, z = B.z + B.uz * o - B.ux * e, t = at(x, z);
        if (!(t > lo + 0.4) || within(x, z, lo + 1)) continue;
        const p = [B.x + B.ux * s + B.uz * (e - w / 2), B.z + B.uz * s - B.ux * (e - w / 2)], q = [B.x + B.ux * s + B.uz * (e + w / 2), B.z + B.uz * s - B.ux * (e + w / 2)];
        if (end) side(p[0], p[1], q[0], q[1], lo, Math.min(lo + B.h, t)); else side(q[0], q[1], p[0], p[1], lo, Math.min(lo + B.h, t));
      }
    }
  }
}
