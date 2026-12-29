// Beds of railway tracks: where the ground does not fit a track, it is opened along it.
//
// A track has an even level of its own (js/tracks.js) and is always drawn at that level, on a body of ballast. Where the
// ground surface lies about there too, that is all. In a cutting, beside a retaining wall, on the bank of a moat the squares
// of the surface (7.8 m) are too coarse: they would cover the rails here and leave them in the air there. So the ground is
// opened along the track (js/opening.js), and what lies inside is made here from sections across the line, one every DS metres:
//
//   bed     a strip at the level of the track, EDGE m to either side; between two tracks up to the middle, where their beds
//           meet at the mean of the two levels; beside a platform up to its edge
//   sides   from the edge of the bed a slope up or down to the ground surface outside, about as steep as STEEP. Where there
//           is no room for it — a street, a shore, a building — a retaining wall takes the rest: at the foot of a cutting,
//           at the outer edge of an embankment
//   ends    the face where a cutting ends: a tunnel portal, or the edge of a street that covers the track
//
// A platform whose ground does not fit the tracks beside it is laid at their level in the same way. The scheme suits every
// long opening with a floor of its own: a street in an underpass, a ramp, a sunken path.
//
// Cells. Every piece of track belongs to the cell it lies in, which draws its bed. The section where a track is cut by the
// border of its cell runs along that border, so the pieces of two cells share it point for point. Everything in it comes from
// data both cells have: the level of the tracks, the ways around, the ground surface on the border. A track that runs along a
// border and reaches over it always gets a bed; the side beyond the border is made by the cell in which it lies.
//
// The result (cell.beds) is both the picture (js/meshers.js: buildBeds) and the ground that is walked on (bedAt).
import { sq } from './grid.js?v=10';
import { footLine } from './drape.js?v=10';
import { Lattice } from './lattice.js?v=10';
import { bedAt, bedHit } from './levels.js?v=10';

export const BED = 0, GRASS = 1, LEDGE = 2, WALL = 3, PORTAL = 4;
const EDGE = 2.55;            // half width of a bed (m): the fence beside the track stands on it (js/tileworker.js: RAIL_OFF)
const FENCE = 2.3;            // from a track to the fence beside it (m; js/tileworker.js: RAIL_OFF)
const DS = 4;                 // spacing of the sections (m)
const FIT = 0.05, LOW = 0.3;  // the ground fits a track when it is nowhere on the bed higher than FIT above its level or lower than LOW below it (m)
const STEEP = 0.7, MAXST = 1.5;   // slope beside a bed (rise / run), and where the height of the wall below or above it is evened out
const SOFT = 1, LOWEST = 0.45;    // a side no steeper than this gets along without a wall, and so does one with a wall lower than this (m)
const REACH = 14;             // widest slope (m)
const EVEN = 4;               // … over this many sections to either side
const EASE = 24;              // where a track crosses a street that lies a little off its level, it comes to that level over this distance (m)
const SKEW = 12;              // over this length the sections turn into the direction of the cell border that cuts the track (m)
const BESIDE = 7.2;           // tracks this close to each other share the ground between them (m)
const SAME = 0.5;             // … as one bed if their levels differ by no more than this
const HIGH = 1.2;             // beside a side that rises higher than this the fence stands on top of it (m)
const MEDIAN = 5;             // a tram with less than this between the two carriageways beside it runs in the street (m)
const SHORE = 0.6;            // ground left between an opening and a shore (m)
const HEM = 0.35;             // how far a side goes on under the ground around it (m)
const OFFEDGE = 0.12;         // the fence stands this far from the edge (m)
const PLAT = 0.156;           // js/world.js: Y_PLATFORM
const G = 16;                 // squares of the look-up grids (m)

const inRing = (r, x, z) => {
  let c = false;
  for (let i = 0, n = r.length >> 1, j = n - 1; i < n; j = i++) {
    const zi = r[i * 2 + 1], zj = r[j * 2 + 1];
    if ((zi > z) !== (zj > z) && x < (r[j * 2] - r[i * 2]) * (z - zi) / (zj - zi) + r[i * 2]) c = !c;
  }
  return c;
};
// things by the squares they touch
class Grid {
  constructor() { this.m = new Map(); }
  add(x0, z0, x1, z1, v) {
    for (let a = Math.floor(x0 / G); a <= Math.floor(x1 / G); a++) for (let b = Math.floor(z0 / G); b <= Math.floor(z1 / G); b++) {
      const k = sq(a, b); let l = this.m.get(k);
      if (!l) this.m.set(k, l = []);
      l.push(v);
    }
  }
  ring(r, v, pad = 0) { let a = Infinity, b = Infinity, c = -Infinity, d = -Infinity; for (let i = 0; i < r.length; i += 2) { a = Math.min(a, r[i]); c = Math.max(c, r[i]); b = Math.min(b, r[i + 1]); d = Math.max(d, r[i + 1]); } this.add(a - pad, b - pad, c + pad, d + pad, v); }
  at(x, z) { return this.m.get(sq(Math.floor(x / G), Math.floor(z / G))); }
  near(x0, z0, x1, z1, f) {
    const a0 = Math.floor(x0 / G), a1 = Math.floor(x1 / G), b0 = Math.floor(z0 / G), b1 = Math.floor(z1 / G), seen = [];
    if (a0 === a1 && b0 === b1) { const l = this.m.get(sq(a0, b0)); if (l) for (let i = 0; i < l.length; i++) f(l[i]); return; }
    let set = null;      // (a handful of things nearly always)
    for (let a = a0; a <= a1; a++) for (let b = b0; b <= b1; b++) {
      const l = this.m.get(sq(a, b));
      if (l) for (let i = 0; i < l.length; i++) { const v = l[i]; if (set) { if (set.has(v)) continue; set.add(v); } else { if (seen.includes(v)) continue; seen.push(v); if (seen.length > 24) set = new Set(seen); } f(v); }
    }
  }
}
const mix = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
const toSeg = (s, x, z) => { const l2 = s.ex * s.ex + s.ez * s.ez || 1; let t = ((x - s.ax) * s.ex + (z - s.az) * s.ez) / l2; t = t < 0 ? 0 : t > 1 ? 1 : t; return Math.sqrt((x - s.ax - s.ex * t) ** 2 + (z - s.az - s.ez * t) ** 2); };
// the parts of the line a → b (moved by (nx, nz)) that lie in none of the outlines of grid g: f(from, to) with 0 … 1
function bare(g, a, b, nx, nz, f) {
  const ax = a[0] + nx, az = a[1] + nz, dx = b[0] - a[0], dz = b[1] - a[1], l2 = dx * dx + dz * dz, C = [];
  g.near(Math.min(ax, ax + dx), Math.min(az, az + dz), Math.max(ax, ax + dx), Math.max(az, az + dz), (r) => {
    const T = [], n = r.length >> 1;
    for (let i = 0, j = n - 1; i < n; j = i++) {
      const p = (r[j * 2] - ax) * dz - (r[j * 2 + 1] - az) * dx, q = (r[i * 2] - ax) * dz - (r[i * 2 + 1] - az) * dx;
      if ((p > 0) === (q > 0)) continue;
      const u = p / (p - q), x = r[j * 2] + (r[i * 2] - r[j * 2]) * u, z = r[j * 2 + 1] + (r[i * 2 + 1] - r[j * 2 + 1]) * u;
      T.push(((x - ax) * dx + (z - az) * dz) / l2);
    }
    T.sort((u, v) => u - v);
    for (let i = 0; i + 1 < T.length; i += 2) if (T[i + 1] > 0 && T[i] < 1 && T[i + 1] - T[i] > 1e-6) C.push([T[i], T[i + 1]]);
  });
  C.sort((u, v) => u[0] - v[0]);
  const least = 0.03 / (Math.sqrt(l2) || 1);
  let at = 0;
  for (const c of C) { if (c[0] - at > least) f(at, c[0]); at = Math.max(at, c[1]); }
  if (1 - at > least) f(at, 1);
}

/**
 * The tracks of a cell at their level, and what the ground opens for (generator: yields between small steps). o:
 *   rails   [{ rd, P, own, rect, up(s) }] the tracks in and around the cell: record, profile (js/tracks.js), whether it is a piece
 *           of this cell, rectangle of its cell, and whether it is on a bridge at arc length s
 *   ways    streets and paths on the ground around: [{ pts, half (outer edge from the centre line), road (half width of the
 *           carriageway, 0: none), x }]; x: how a track gets
 *           across: 2 a street, 1 a path, 0 never (stairs, a platform); cap: it goes over into a bridge at its first (1), last (2) point
 *   plats   outlines of platforms around, own: how many of them (the first ones) belong to this cell
 *   solids  outlines of buildings, water: outlines of the open water of the cell
 *   wet(x, z) level of the water at a place of the cell or NaN;  shore(x, z) is there water at any place in or beside the cell
 *   tunnel(rd, e) does a tunnel go on at the first (e = 0) or last (1) point of a track
 * Returns { quads, walls, lines, plates, cut }:
 *   quads   { p: 4 corners [x, z, …], y: 4 heights, k: BED | GRASS | LEDGE, own: 0 = drawn by the cell beside }  surface pieces
 *   walls   { a: [x, z, bottom, top], b: [same], nx, nz, s0, s1, k: WALL | PORTAL }        upright faces, seen from (nx, nz)
 *   lines   Map: track record → { pts: [x, z, …], y, s: arc lengths, air: [from, to, …], paved: [from, to, kFrom, kTo, …] }
 *           its line at the height it is drawn; air: where a street passes below it that the map knows no bridge for; paved: where
 *           it lies in a carriageway, k: how much further along the track the edge of that comes per metre to the left
 *   plates  Map: index of a platform → { ring, lat: its own height surface }
 *   cut     { rings, quads: [{ p }], edges: [{ p, n }] } for the mask (js/opening.js); null: nothing is open
 *   onWay(x, z) is there a street or path on the ground?
 *   level(x, z, ex, ez) the level of the track beside which a fence stands there
 */
export function* trackBeds(cell, o) {
  const { rails, ways, plats, own, solids, water, wet, shore, tunnel } = o;
  const lat = cell.lat, R = [], tg = new Grid(), wg = new Grid(), pg = new Grid(), bg = new Grid();
  const X0 = cell.x0, X1 = cell.x1, Z0 = cell.z0, Z1 = cell.z1, inside = (x, z) => x >= X0 - 1e-6 && x <= X1 + 1e-6 && z >= Z0 - 1e-6 && z <= Z1 + 1e-6;
  const quads = [], walls = [], lines = new Map(), plates = new Map();
  let count = 0;
  for (const r of rails) { const S = sections(r); S.i = R.length; R.push(S); if ((++count & 7) === 0) yield; }
  R.forEach((S, i) => { const P = S.P, p = P.p; for (let q = 0; q + 1 < P.n; q++) { const ax = p[q * 2], az = p[q * 2 + 1], bx = p[q * 2 + 2], bz = p[q * 2 + 3]; tg.add(Math.min(ax, bx), Math.min(az, bz), Math.max(ax, bx), Math.max(az, bz), { i, q, ax, az, ex: bx - ax, ez: bz - az }); } });
  for (const w of ways) { const p = w.pts, h = w.half; for (let q = 0; q + 3 < p.length; q += 2) wg.add(Math.min(p[q], p[q + 2]) - h, Math.min(p[q + 1], p[q + 3]) - h, Math.max(p[q], p[q + 2]) + h, Math.max(p[q + 1], p[q + 3]) + h, { ax: p[q], az: p[q + 1], ex: p[q + 2] - p[q], ez: p[q + 3] - p[q + 1], h, x: w.x, c: w.road || 0, o: (q === 0 ? w.cap & 1 : 0) | (q + 5 >= p.length ? w.cap & 2 : 0) }); }
  plats.forEach((r, i) => pg.ring(r, { r, i }));
  for (const r of solids) bg.ring(r, r);
  yield;
  // (where a way goes over into a bridge it ends in a straight line: what lies beyond that is below the bridge)
  const lies = (s, x, z) => {
    if (toSeg(s, x, z) >= s.h) return false;
    const t = s.o ? (x - s.ax) * s.ex + (z - s.az) * s.ez : 0;
    return !(s.o & 1 && t < 0) && !(s.o & 2 && t > s.ex * s.ex + s.ez * s.ez);
  };
  const onWay = (x, z) => { const l = wg.at(x, z); if (l) for (const s of l) if (lies(s, x, z)) return true; return false; };
  const across = (x, z) => { const l = wg.at(x, z); let v = 0; if (l) for (const s of l) if (s.x > v && lies(s, x, z)) v = s.x; return v; };
  // does a tram run between the two carriageways of a street, with no room for a bed of its own?
  const lane = (x, z) => { const l = wg.at(x, z); if (l) for (const s of l) if (s.c && toSeg(s, x, z) < s.c) return true; return false; };
  const between = (x, z, vx, vz) => {
    const side = (g) => { for (let t = 0; t < MEDIAN; t += 0.5) if (lane(x + vx * t * g, z + vz * t * g)) return t; return MEDIAN; };
    const l = side(1);
    return l > 0 && l < MEDIAN && l + side(-1) <= MEDIAN;
  };
  const platAt = (x, z) => { const l = pg.at(x, z); if (l) for (const s of l) if (inRing(s.r, x, z)) return s.i; return -1; };
  const house = (x, z) => { const l = bg.at(x, z); if (l) for (const r of l) if (inRing(r, x, z)) return true; return false; };
  const watery = (x, z) => shore(x, z) || shore(x - SHORE, z) || shore(x + SHORE, z) || shore(x, z - SHORE) || shore(x, z + SHORE);
  // the level of the track beside which a fence stands at (x, z), in the direction (ex, ez); NaN: on the ground, or none there
  const level = (x, z, ex, ez) => {
    const m = FENCE + 1.2, l = Math.sqrt(ex * ex + ez * ez) || 1;
    let best = 1.2, y = NaN;
    tg.near(x - m, z - m, x + m, z + m, (s) => {
      const l2 = s.ex * s.ex + s.ez * s.ez || 1, d = Math.abs(toSeg(s, x, z) - FENCE);
      if (d >= best || Math.abs(s.ex * ex + s.ez * ez) < 0.8 * l * Math.sqrt(l2)) return;
      const S = R[s.i], P = S.P, t = Math.max(0, Math.min(1, ((x - s.ax) * s.ex + (z - s.az) * s.ez) / l2)), at = P.s[s.q] + (P.s[s.q + 1] - P.s[s.q]) * t;
      let a = 0, b = S.n - 1;
      while (b - a > 1) { const c = (a + b) >> 1; if (S.s[c] > at) b = c; else a = c; }
      best = d; y = S.way[a] || S.way[b] ? NaN : S.y[a] + (S.y[b] - S.y[a]) * Math.max(0, Math.min(1, (at - S.s[a]) / (S.s[b] - S.s[a] || 1)));
    });
    return y;
  };

  // ---- how wide the beds are, what lies beside them, and where the ground does not fit
  for (let i = 0; i < R.length; i++) {
    const S = R[i], { n, x, z, y, vx, vz, r } = S;
    // (as a function of its own: inside the generator the engine would not make it fast)
    const measure = (j) => {
      for (let e = 0; e < 2; e++) {
        const g = e ? -1 : 1, rx = vx[j] * g, rz = vz[j] * g, qx = x[j] + rx * BESIDE, qz = z[j] + rz * BESIDE;
        let w = BESIDE, o = -1, yo = 0, so = 0;
        tg.near(Math.min(x[j], qx), Math.min(z[j], qz), Math.max(x[j], qx), Math.max(z[j], qz), (s) => {
          if (s.i === i) return;
          const det = s.ex * rz - rx * s.ez;
          if (Math.abs(det) < 1e-6) return;
          const ax = s.ax - x[j], az = s.az - z[j], t = (s.ex * az - ax * s.ez) / det, u = (rx * az - ax * rz) / det;
          if (t < 0.3 || t >= w || u < -0.02 || u > 1.02 || Math.abs(s.ex * S.tx[j] + s.ez * S.tz[j]) < 0.8 * Math.sqrt(s.ex * s.ex + s.ez * s.ez)) return;
          const Q = R[s.i].P, f = u < 0 ? 0 : u > 1 ? 1 : u;
          w = t; o = s.i; yo = Q.y[s.q] + (Q.y[s.q + 1] - Q.y[s.q]) * f; so = Q.s[s.q] + (Q.s[s.q + 1] - Q.s[s.q]) * f;
        });
        let wi = EDGE, ty = 0;
        if (o >= 0) { ty = Math.abs(yo - y[j]) <= SAME ? 1 : 2; wi = ty === 1 ? w / 2 + 0.01 : Math.min(EDGE, w / 2); }
        if (ty !== 1 && plats.length && platAt(x[j], z[j]) < 0) {            // the edge of a platform
          for (let t = 1.2; t < wi + 1; t += 0.4) if (platAt(x[j] + rx * t, z[j] + rz * t) >= 0) {
            let a = t - 0.4, b = t;
            for (let q = 0; q < 6; q++) { const m = (a + b) / 2; if (platAt(x[j] + rx * m, z[j] + rz * m) >= 0) b = m; else a = m; }
            wi = Math.max(0.8, b); ty = 3;
            break;
          }
        }
        if (ty !== 1 && ty !== 3) for (let t = 2; t < wi; t += 0.18) if (onWay(x[j] + rx * t, z[j] + rz * t)) { if (!onWay(x[j], z[j])) wi = Math.max(2, t - 0.09); break; }      // (a street right beside it)
        S.wi[e][j] = S.wo[e][j] = wi; S.ty[e][j] = ty; S.other[e][j] = ty === 3 ? -1 : o; S.gap[e][j] = w; S.yo[e][j] = yo; S.so[e][j] = so;
      }
      // does the ground fit? (a bridge only minds ground that is higher than it is)
      const up = r.up(S.s[j]);
      let bad = false, out = false;
      for (let q = -2; q <= 2; q++) {
        const w = q > 0 ? S.wi[0][j] * q / 2 : S.wi[1][j] * q / 2, px = x[j] + vx[j] * w, pz = z[j] + vz[j] * w;
        if (px < r.rect.x0 - 1e-6 || px > r.rect.x1 + 1e-6 || pz < r.rect.z0 - 1e-6 || pz > r.rect.z1 + 1e-6) out = true;
        else if (r.own) { const d = lat.heightAt(px, pz) - y[j]; if (d > FIT - (up ? 0.03 : 0) || (!up && d < -LOW)) bad = true; }
      }
      S.need[j] = bad || (out && !up) ? 1 : 0; S.up[j] = up ? 1 : 0;
      // a street or a path at the level of the track crosses it on the ground; a higher one covers it, a lower one passes below
      // (a path steps down to the bed or up to it; a tram in a street always lies on it)
      // (a bed that reaches over the border of its cell: both cells measure the ground there)
      S.out[j] = out ? 1 : 0;
      let kind = (r.own || out) && !up ? across(x[j], z[j]) : 0;
      if (kind !== 1 && (r.own || out) && !up && r.rd.sub === 'tram' && between(x[j], z[j], vx[j], vz[j])) { kind = 2; S.mid[j] = 1; }
      if (kind) {
        const p = out ? leaves(S, j) : [x[j], z[j]], d = inside(p[0], p[1]) ? lat.heightAt(p[0], p[1]) - y[j] : 0, a = Math.abs(d);
        if (kind === 2 || a < 0.25 || a > 0.6) {
          S.need[j] = 0;
          if (a < 1 || (kind === 2 && r.rd.sub === 'tram')) { S.way[j] = kind; if (a > 0.04) (S.ease || (S.ease = [])).push(j, d); } else if (d > 0) S.shut[j] = 1; else S.air[j] = 1;
        }
      }
    };
    for (let j = 0; j < n; j++) { measure(j); if ((++count & 31) === 0) yield; }
    if (S.ease) (() => { for (let j = 0; j < n; j++) {
      if (S.way[j]) continue;
      let w = 0, d = 0, b = Infinity, o = Infinity;
      for (let k = 0; k < n; k++) { const v = Math.abs(S.s[k] - S.s[j]); if (S.up[k] && v < b) b = v; if (S.out[k] && v < o) o = v; }
      o = Math.min(1, o / SKEW);
      for (let q = 0; q < S.ease.length; q += 2) { const k = S.ease[q], v = (1 - Math.abs(S.s[k] - S.s[j]) / EASE) * (S.out[k] ? 1 : o); if (v > w) { w = v; d = S.ease[q + 1]; } }
      if (!(w > 0) || S.up[j]) continue;
      w *= Math.min(1, b / SKEW, S.s[j] / SKEW, (S.s[n - 1] - S.s[j]) / SKEW);          // (the next cell, or the bridge, knows nothing of it)
      y[j] += w * w * (3 - 2 * w) * d;
      if (Math.abs(w * d) > 0.03 && !S.shut[j] && !S.air[j]) S.need[j] = 1;
    } })();
    // stretches between two sections; short gaps are closed
    const on = S.on;
    for (let j = 0; j + 1 < n; j++) on[j] = S.way[j] || S.way[j + 1] || S.air[j] || S.air[j + 1] || (S.shut[j] && S.shut[j + 1]) ? 0 : S.up[j] && S.up[j + 1] ? S.need[j] & S.need[j + 1] : S.need[j] | S.need[j + 1];
    for (let j = 0; j + 1 < n;) {
      if (on[j]) { j++; continue; }
      let k = j, plain = true;
      while (k + 1 < n && !on[k]) { if (S.way[k] || S.way[k + 1] || S.up[k] || S.up[k + 1] || S.shut[k] || S.shut[k + 1] || S.air[k] || S.air[k + 1]) plain = false; k++; }
      if (plain && k - j <= 3 && j > 0 && k + 1 < n) for (let q = j; q < k; q++) on[q] = 1;
      j = k;
    }
  }
  yield;
  // the line of every track of this cell, at the height at which it is drawn (in a street and at a crossing: on the street)
  for (const S of R) if (S.r.own) {
    const L = { pts: [], y: [], s: [], air: [], paved: null }, { n, x, z, y } = S;
    for (let j = 0; j < n; j++) {
      add(L, x[j], z[j], S.way[j] ? lat.heightAt(x[j], z[j]) : y[j], S.s[j], 0.005, 0.003);
      if (j + 1 < n && S.way[j] && S.way[j + 1]) { const T = footLine(lat, x[j], z[j], x[j + 1], z[j + 1]); if (T) for (const t of T) if (t > 0.03 && t < 0.97) { const a = x[j] + (x[j + 1] - x[j]) * t, b = z[j] + (z[j + 1] - z[j]) * t, h = lat.heightAt(a, b); if (Math.abs(h - y[j] - (y[j + 1] - y[j]) * t) < 1 || S.r.rd.sub === 'tram') add(L, a, b, h, S.s[j] + (S.s[j + 1] - S.s[j]) * t, 0.005, 0.003); } }      // (the foot of a wall beside the crossing is none of it)
      if (S.air[j]) { const a = S.s[Math.max(0, j - 1)], b = S.s[Math.min(n - 1, j + 1)], m = L.air.length; if (m && L.air[m - 1] >= a) L.air[m - 1] = b; else L.air.push(a, b); }
    }
    L.paved = paved(S, wg);
    lines.set(S.r.rd, L);
  }

  // ---- platforms
  for (let i = 0; i < own; i++) { const D = platform(plats[i], R, lat); if (D) { plates.set(i, { ring: plats[i], lat: D }); yield; } }
  if (!plates.size && !R.some((S) => S.on.some((v) => v))) return { quads, walls, lines, plates, cut: null, grid: null, onWay, level };

  // ---- beds
  const at = (S, j, e, w) => { const g = e ? -1 : 1; return [S.x[j] + S.vx[j] * g * w, S.z[j] + S.vz[j] * g * w]; };
  const onAt = (S, s) => { let a = 0, b = S.n - 1; while (b - a > 1) { const m = (a + b) >> 1; if (S.s[m] > s) b = m; else a = m; } return S.on[a] === 1; };
  const beds = new Grid();
  for (const S of R) {
    const { n, y, ye } = S;
    // the edges: where two beds meet, half way between the levels of the tracks (beside a track that lies on the ground: on it)
    for (let e = 0; e < 2; e++) for (let j = 0; j < n; j++) {
      ye[e][j] = y[j];
      if (S.ty[e][j] !== 1 || !(S.on[j] || (j && S.on[j - 1]))) continue;
      const B = R[S.other[e][j]], yo = S.yo[e][j], p = at(S, j, e, S.wi[e][j]);
      ye[e][j] = S.r.own && B.r.own && inside(p[0], p[1]) && !onAt(B, S.so[e][j]) ? Math.max(Math.min(y[j], yo) - 0.2, Math.min(Math.max(y[j], yo) + 0.1, lat.heightAt(p[0], p[1]))) : (y[j] + yo) / 2;
    }
    const piece = (j, a, ya, b, yb, c, yc, d, yd) => {
      const p = Float64Array.of(a[0], a[1], b[0], b[1], c[0], c[1], d[0], d[1]), low = S.up[j] && S.up[j + 1] ? 0.04 : 0;
      let area = 0;
      for (let i = 0, k = 3; i < 4; k = i++) area += p[k * 2] * p[i * 2 + 1] - p[i * 2] * p[k * 2 + 1];
      const q = { p, y: Float32Array.of(ya - low, yb - low, yc - low, yd - low), k: BED, own: S.r.own ? 1 : 0, S, j, turn: area > 0 ? 1 : -1 };
      quads.push(q); beds.ring(p, q, 0.05);
    };
    const even = (j) => Math.abs(ye[0][j] - y[j]) < 0.01 && Math.abs(ye[1][j] - y[j]) < 0.01;
    for (let j = 0; j + 1 < n; j++) {
      if (!S.on[j]) continue;
      const a = at(S, j, 0, S.wi[0][j]), b = at(S, j + 1, 0, S.wi[0][j + 1]), c = at(S, j + 1, 1, S.wi[1][j + 1]), d = at(S, j, 1, S.wi[1][j]), u = [S.x[j], S.z[j]], v = [S.x[j + 1], S.z[j + 1]];
      if (even(j) && even(j + 1)) { piece(j, a, y[j], b, y[j + 1], c, y[j + 1], d, y[j]); continue; }
      piece(j, a, ye[0][j], b, ye[0][j + 1], v, y[j + 1], u, y[j]);
      piece(j, u, y[j], v, y[j + 1], c, ye[1][j + 1], d, ye[1][j]);
    }
  }
  // the bed of a track other than S at a place (within a few centimetres), or null
  const bedOf = (S, x, z) => {
    const l = beds.at(x, z);
    if (l) for (const q of l) {
      if (q.S === S) continue;
      const p = q.p;
      let ok = true;
      for (let i = 0, k = 3; i < 4 && ok; k = i++) { const ex = p[i * 2] - p[k * 2], ez = p[i * 2 + 1] - p[k * 2 + 1], L = Math.sqrt(ex * ex + ez * ez); if (L > 1e-4 && ((x - p[k * 2]) * ez - (z - p[k * 2 + 1]) * ex) / L * q.turn > 0.05) ok = false; }
      if (ok) return q;
    }
    return null;
  };
  yield;

  // ---- how far the sides reach
  // (the ground outside: the surface of the cell; over water something below its level)
  const outer = (x, z) => { const w = wet(x, z); return w === w ? w - 0.5 : lat.heightAt(x, z); };
  // is there room for a slope as far out as t at section j?
  const free = (S, j, e, t, end) => {
    const g = e ? -1 : 1, rx = S.vx[j] * g, rz = S.vz[j] * g, u = t + 0.3, k = end ? (j ? -0.02 : 0.02) : 0;    // (on the border itself: just inside the cell of the track)
    const x = S.x[j] + rx * u + S.tx[j] * k, z = S.z[j] + rz * u + S.tz[j] * k;
    return !(onWay(x, z) || platAt(x, z) >= 0 || watery(x, z) || (!end && house(x, z)));
  };
  // … at the most: half way to the track beside it, not over the border of the cell
  // (a track further away: the ground between the two belongs to the nearer one)
  const shared = (S, j, e, to) => {
    const g = e ? -1 : 1, rx = S.vx[j] * g, rz = S.vz[j] * g, x = S.x[j], z = S.z[j], i = S.i, qx = x + rx * to, qz = z + rz * to;
    let max = to;
    tg.near(Math.min(x, qx - to), Math.min(z, qz - to), Math.max(x, qx + to), Math.max(z, qz + to), (s) => {
      if (s.i === i) return;
      const near = (t) => toSeg(s, x + rx * t, z + rz * t) < t - Math.max(0.4, t * 0.06);
      if (!near(max)) return;
      const Q = R[s.i];
      if (Q.P.y[s.q] > S.y[j] + 2 && Q.r.up((Q.P.s[s.q] + Q.P.s[s.q + 1]) / 2)) return;       // (on a bridge above)
      let a = S.wi[e][j], b = max;
      for (let q = 0; q < 6; q++) { const m = (a + b) / 2; if (near(m)) b = m; else a = m; }
      max = a;
    });
    return max;
  };
  const most = (S, j, e) => {
    const g = e ? -1 : 1, rx = S.vx[j] * g, rz = S.vz[j] * g;
    let max = S.other[e][j] >= 0 ? Math.max(S.wi[e][j], S.gap[e][j] / 2) : S.wi[e][j] + REACH;
    for (let a = 0; a < 2; a++) { const c = a ? S.z[j] : S.x[j], d = a ? rz : rx, lo = a ? Z0 : X0, hi = a ? Z1 : X1; if (d > 1e-9) max = Math.min(max, (hi - c) / d); else if (d < -1e-9) max = Math.min(max, (lo - c) / d); }
    return max;
  };
  for (const S of R) {
    const { n, y } = S;
    if (!S.on.some((v) => v)) continue;
    for (let e = 0; e < 2; e++) {
      const wi = S.wi[e], wo = S.wo[e], ty = S.ty[e], lim = new Float64Array(n), here = new Uint8Array(n);
      for (let j = 0; j < n; j++) {
        lim[j] = wi[j];
        if (!(S.on[j] || (j && S.on[j - 1])) || ty[j] === 1 || ty[j] === 3 || S.up[j]) continue;
        const [ix, iz] = at(S, j, e, wi[j]);
        if (!inside(ix, iz)) continue;
        here[j] = 1; lim[j] = most(S, j, e);
        if (ty[j] === 2) { wo[j] = Math.max(wi[j], lim[j]); continue; }
        if (S.other[e][j] < 0 && lim[j] > wi[j]) lim[j] = Math.max(wi[j], shared(S, j, e, lim[j]));
        const end = (j === 0 || j === n - 1) && S.cut[j ? 1 : 0] === 1;
        let t = wi[j];
        for (;;) {
          const [px, pz] = at(S, j, e, t), d = Math.abs(outer(px, pz) - y[j]);
          if (d <= FIT || d <= STEEP * (t - wi[j])) break;
          const u = Math.min(lim[j], t + 0.5);
          if (u <= t + 1e-6) break;
          if (!free(S, j, e, u, end)) { lim[j] = t; break; }
          t = u;
        }
        wo[j] = t;
      }
      // an even outer line
      const was = Float64Array.from(wo);
      for (let q = 0; q < 2; q++) {
        const p = Float64Array.from(wo);
        for (let j = 1; j + 1 < n; j++) {
          if (!here[j] || ty[j] || !S.on[j] || !S.on[j - 1] || !here[j - 1] || !here[j + 1]) continue;
          const v = Math.min(lim[j], (p[j - 1] + p[j] * 2 + p[j + 1]) / 4);
          if (v <= p[j]) { wo[j] = Math.max(wi[j], was[j] > 1.1 + wi[j] ? v : p[j]); continue; }
          let u = p[j];
          while (u < v - 1e-6 && free(S, j, e, Math.min(v, u + 0.5), false)) u = Math.min(v, u + 0.5);
          wo[j] = u;
        }
      }
      // The rest that a wall takes, its upper edge as even along the track as the slope allows: in a cutting its height above
      // the bed (rest), on an embankment how far the slope comes down to it (fall; with no wall: to the ground)
      const raw = new Float64Array(n), hi = new Float64Array(n), rest = S.rest[e], fall = S.fall[e], none = S.none[e];
      for (let j = 0; j < n; j++) if (here[j] && !ty[j]) { const [px, pz] = at(S, j, e, wo[j]), w = wo[j] - wi[j]; hi[j] = Math.abs(outer(px, pz) - y[j]); raw[j] = hi[j] <= SOFT * w ? 0 : hi[j] - STEEP * w; }
      for (let j = 0; j < n; j++) {
        if (!here[j]) continue;
        const m = Math.min(EVEN, j, n - 1 - j);
        let sw = 0, sr = 0, sf = 0;
        for (let k = -m; k <= m; k++) { if (!here[j + k] || ty[j + k]) continue; const w = m + 1 - Math.abs(k); sw += w; sr += w * raw[j + k]; sf += w * (hi[j + k] - raw[j + k]); }
        rest[j] = sw ? sr / sw : raw[j]; fall[j] = sw ? sf / sw : hi[j] - raw[j];
        if (rest[j] < LOWEST) { rest[j] = 0; none[j] = 1; fall[j] = hi[j]; }
      }
    }
    if ((++count & 1) === 0) yield;
  }
  yield;

  // ---- what is open
  const og = new Grid(), openQ = [], cand = [];
  for (const S of R) for (let j = 0; j + 1 < S.n; j++) if (S.on[j]) {
    const a = at(S, j, 0, S.wo[0][j]), b = at(S, j + 1, 0, S.wo[0][j + 1]), c = at(S, j + 1, 1, S.wo[1][j + 1]), d = at(S, j, 1, S.wo[1][j]);
    openQ.push({ p: Float64Array.of(a[0], a[1], b[0], b[1], c[0], c[1], d[0], d[1]) });
    cand.push([a, b, 1, 0, 0], [c, d, 1, 0, 0]);
  }
  for (const q of openQ) og.ring(q.p, q.p, 0.2);
  for (const D of plates.values()) og.ring(D.ring, D.ring, 0.2);
  for (const r of water) og.ring(r, r, 0.2);
  const open = (x, z) => { const l = og.at(x, z); if (l) for (const p of l) if (inRing(p, x, z)) return true; return false; };
  const plateAt = (x, z) => { for (const D of plates.values()) if (x > D.lat.bx0 - 0.1 && x < D.lat.bx1 + 0.1 && z > D.lat.bz0 - 0.1 && z < D.lat.bz1 + 0.1 && inRing(D.ring, x, z)) return D; return null; };

  // ---- sides
  const quad = (a, ya, b, yb, c, yc, d, yd, k) => quads.push({ p: Float64Array.of(a[0], a[1], b[0], b[1], c[0], c[1], d[0], d[1]), y: Float32Array.of(ya, yb, yc, yd), k, own: 1, S: null, j: 0, turn: 0 });
  const wall = (a, a0, a1, b, b0, b1, nx, nz, s0, s1, k) => { if (Math.abs(a1 - a0) > 0.004 || Math.abs(b1 - b0) > 0.004) walls.push({ a: [a[0], a[1], Math.min(a0, a1), Math.max(a0, a1)], b: [b[0], b[1], Math.min(b0, b1), Math.max(b0, b1)], nx, nz, s0, s1, k }); };
  for (const S of R) {
    const { n } = S;
    for (let j = 0; j + 1 < n; j++) {
      if (!S.on[j]) continue;
      for (let e = 0; e < 2; e++) {
        const i0 = at(S, j, e, S.wi[e][j]), i1 = at(S, j + 1, e, S.wi[e][j + 1]), mid = mix(i0, i1, 0.5);
        if (!inside(mid[0], mid[1]) && !(S.wo[e][j] > S.wi[e][j] + 0.01) && !(S.wo[e][j + 1] > S.wi[e][j + 1] + 0.01)) continue;   // (the cell beside draws it)
        const o0 = at(S, j, e, S.wo[e][j]), o1 = at(S, j + 1, e, S.wo[e][j + 1]), y0 = S.ye[e][j], y1 = S.ye[e][j + 1], t0 = S.ty[e][j], t1 = S.ty[e][j + 1];
        let nx = i1[1] - i0[1], nz = i0[0] - i1[0]; const nl = Math.sqrt(nx * nx + nz * nz) || 1; nx /= nl; nz /= nl; if (e) { nx = -nx; nz = -nz; }     // away from the track
        const both = (t0 === 1 || t0 === 2) && (t1 === 1 || t1 === 2) && S.other[e][j] === S.other[e][j + 1], B = both ? R[S.other[e][j]] : null, sure = !!B && S.r.own && B.r.own && onAt(B, (S.so[e][j] + S.so[e][j + 1]) / 2);
        const T = footLine(lat, o0[0], o0[1], o1[0], o1[1]) || [0, 1], g0 = S.wo[e][j] - S.wi[e][j], g1 = S.wo[e][j + 1] - S.wi[e][j + 1], s0 = S.s[j], sl = S.s[j + 1] - s0;
        T[0] = 0; T[T.length - 1] = 1;
        const up = S.up[j] && S.up[j + 1];
        // what lies on the other side: another bed, a platform (their level) or the ground
        const beyond = (t) => {
          const O = mix(o0, o1, t), b = bedOf(S, O[0] + nx * 0.02, O[1] + nz * 0.02), D = !b && plates.size && t0 + t1 > 2 ? plateAt(O[0] + nx * 0.05, O[1] + nz * 0.05) : null;
          return { b, D, y: b ? levelOn(b, O[0], O[1]) : D ? D.lat.heightAt(O[0], O[1]) : 0 };
        };
        const alike = (p, q) => !p.b === !q.b && p.D === q.D && Math.abs(p.y - q.y) < 0.3;
        // … where one of them begins or ends the face goes down to the next at that very place
        const N = Array.from(T, beyond);
        for (let q = N.length - 1; q > 0; q--) {
          if (alike(N[q - 1], N[q])) continue;
          let u = T[q - 1], v = T[q], U = N[q - 1], V = N[q];
          for (let w = 0; w < 12; w++) { const m = (u + v) / 2, M = beyond(m); if (alike(M, U)) { u = m; U = M; } else { v = m; V = M; } }
          // (bedOf reaches a little over the end of a bed: no slit there)
          const c = !U.b === !V.b ? 0 : (U.b ? -0.06 : 0.06) / (Math.hypot(o1[0] - o0[0], o1[1] - o0[1]) || 1), lie = (t) => Math.max(T[q - 1], Math.min(T[q], t + c));
          u = lie(u); v = lie(v);
          T.splice(q, 0, u, v); N.splice(q, 0, U, V);
        }
        let pf = null, rise = 0;
        for (let q = 0; q < T.length; q++) {
          const t = T[q], { b, D } = N[q], I = mix(i0, i1, t), O = mix(o0, o1, t), yi = y0 + (y1 - y0) * t, w = g0 + (g1 - g0) * t;
          let yo = N[q].y;
          if (b) { if (Math.abs(yo - yi) < 0.1) yo = yi; }        // (the bodies of the tracks hide a small step)
          else if (!D) { yo = outer(O[0], O[1]); if (sure) { const v = S.yo[e][j] + (S.yo[e][j + 1] - S.yo[e][j]) * t; yo = Math.max(Math.min(yi, v), Math.min(Math.max(yi, v), yo)); } }
          if (up && yo < yi) yo = yi;                 // (a bridge: nothing goes down from its side)
          const d = yo - yi, rest = wallOf(Math.abs(d), w, d > 0 ? S.rest[e][j] + (S.rest[e][j + 1] - S.rest[e][j]) * t : S.none[e][j] && S.none[e][j + 1] ? 0 : -d - S.fall[e][j] - (S.fall[e][j + 1] - S.fall[e][j]) * t, !t0 && !t1);
          // the profile here: edge of the bed, bend, outer end (a step between two beds is drawn once, from the lower one)
          const f = { t, I, O, yi, yo, w, yb: d > 0 ? yi + rest : yo + rest, cut: d > 0, skip: !!b && d <= 0 && w < 0.3, out: !b && !D };
          rise = Math.max(rise, b || D ? 0 : d);
          if (pf && !(pf.skip && f.skip)) {
            const a = pf, sa = s0 + sl * a.t, sb = s0 + sl * f.t;
            // cutting: a wall at the edge of the bed, then the slope; embankment: the slope, then a wall at its outer end
            const wa = a.cut ? a.yb : a.yi, wb = f.cut ? f.yb : f.yi, ea = a.cut ? a.yo : a.yb, eb = f.cut ? f.yo : f.yb;
            wall(a.I, a.yi, wa, f.I, f.yi, wb, -nx, -nz, sa, sb, WALL);
            if (a.w > 0.02 || f.w > 0.02) quad(a.I, wa, f.I, wb, f.O, eb, a.O, ea, Math.max(a.w, f.w) > 1.1 ? GRASS : LEDGE);
            wall(a.O, a.yo, ea, f.O, f.yo, eb, nx, nz, sa, sb, WALL);
            // (a narrow strip goes on under the ground: where that ends in a point between two openings its edge is not sharp)
            if (a.out && f.out) {
              const A = [a.O[0] + nx * HEM, a.O[1] + nz * HEM], F = [f.O[0] + nx * HEM, f.O[1] + nz * HEM];
              quad(a.O, a.yo - 0.03, f.O, f.yo - 0.03, F, outer(F[0], F[1]) - 0.03, A, outer(A[0], A[1]) - 0.03, Math.max(a.w, f.w) > 1.1 ? GRASS : LEDGE);
              quads[quads.length - 1].hem = true;
            }
          }
          pf = f;
        }
        if (rise > HIGH && !t0 && !t1) S.hi[e][j] = 1;
      }
      if ((++count & 15) === 0) yield;
    }
  }
  yield;

  // ---- the ends of a stretch with a bed
  for (const S of R) for (let j = 0; j < S.n; j++) {
    const a = j > 0 && S.on[j - 1], b = j + 1 < S.n && S.on[j], { y, n } = S;
    if (!a === !b) continue;
    const dir = a ? 1 : -1, hx = S.tx[j] * dir, hz = S.tz[j] * dir;                      // out of the bed, along the track
    const l = at(S, j, 0, S.wo[0][j]), q = at(S, j, 1, S.wo[1][j]);
    const border = (j === 0 || j === n - 1) && S.cut[j ? 1 : 0] === 1;
    if (!border) cand.push([q, l, 0, hx, hz]);
    if (border && S.need[j]) continue;
    // the face between the profile and the ground surface beyond it
    const full = S.wo[0][j] + S.wo[1][j], pts = new Set(footLine(lat, q[0], q[1], l[0], l[1]) || []);
    if (full < 0.1) continue;
    pts.add(0); pts.add(1);
    for (const w of [S.wo[1][j] - S.wi[1][j], S.wo[1][j], S.wo[1][j] + S.wi[0][j]]) pts.add(Math.max(0, Math.min(1, w / full)));
    const P = Array.from(pts).sort((u, v) => u - v);
    const prof = (t) => {
      const w = t * full - S.wo[1][j], e = w >= 0 ? 0 : 1, v = Math.abs(w);
      const yi = S.ye[e][j];
      if (v <= S.wi[e][j] + 1e-6) return y[j] + (yi - y[j]) * v / S.wi[e][j];
      const [ox, oz] = at(S, j, e, S.wo[e][j]), yo = outer(ox, oz), L = S.wo[e][j] - S.wi[e][j], d = yo - yi, rest = wallOf(Math.abs(d), L, d > 0 ? S.rest[e][j] : S.none[e][j] ? 0 : -d - S.fall[e][j], !S.ty[e][j]), f = (v - S.wi[e][j]) / L;
      return d > 0 ? yi + rest + (d - rest) * f : yi + (d + rest) * f;
    };
    const deep = (j === 0 || j === n - 1) && tunnel(S.r.rd, j ? 1 : 0);
    for (let u = 0; u + 1 < P.length; u++) {
      if (P[u + 1] - P[u] < 1e-6) continue;
      const A = mix(q, l, P[u]), B = mix(q, l, P[u + 1]), M = mix(A, B, 0.5), side = (P[u] + P[u + 1]) / 2 * full - S.wo[1][j];
      if (!S.r.own && Math.abs(side) < S.wi[side < 0 ? 1 : 0][j]) continue;               // (the bed belongs to the next cell, only the slope beside it is ours)
      if (open(M[0] + hx * 0.15, M[1] + hz * 0.15)) continue;                            // (another track goes on there)
      const D = P[u + 1] - P[u], in1 = Math.min(D / 4, 0.002 / full), ga = lat.heightAt(A[0], A[1]), gb = lat.heightAt(B[0], B[1]), pa = prof(P[u] + in1), pb = prof(P[u + 1] - in1), da = ga - pa, db = gb - pb;
      const dark = (deep || S.shut[j]) && prof((P[u] + P[u + 1]) / 2) < y[j] + 0.3 && Math.abs((P[u] + P[u + 1]) / 2 * full - S.wo[1][j]) < 2.6;
      const c = da * db < 0 ? da / (da - db) : 1;                                        // (the ground passes through the profile there)
      for (let v = 0; v < 1; v = v || c >= 1 ? 1 : c) {
        const w = v || c >= 1 ? 1 : c, hi = c >= 1 ? da + db > 0 : v ? db > 0 : da > 0, at = (a, b, t) => a + (b - a) * t;
        if (hi && S.up[j]) continue;                                                     // (the way onto a bridge stays open)
        wall(mix(A, B, v), at(pa, pb, v), at(ga, gb, v), mix(A, B, w), at(pa, pb, w), at(ga, gb, w), hi ? -hx : hx, hi ? -hz : hz, (P[u] + D * v) * full, (P[u] + D * w) * full, hi && dark ? PORTAL : WALL);
      }
    }
  }
  // ---- the outline of the platforms
  for (const D of plates.values()) {
    const r = D.ring, m = r.length >> 1;
    let area = 0, arc = 0;
    for (let i = 0, k = m - 1; i < m; k = i++) area += r[k * 2] * r[i * 2 + 1] - r[i * 2] * r[k * 2 + 1];
    for (let i = 0, k = m - 1; i < m; k = i++) {
      const a = [r[k * 2], r[k * 2 + 1]], b = [r[i * 2], r[i * 2 + 1]], L = Math.hypot(b[0] - a[0], b[1] - a[1]);
      if (L < 1e-3 || edgeOf(cell, a, b)) continue;
      const nx = (b[1] - a[1]) / L * (area > 0 ? 1 : -1), nz = (a[0] - b[0]) / L * (area > 0 ? 1 : -1), T = new Set([...(footLine(lat, a[0], a[1], b[0], b[1]) || []), ...(footLine(D.lat, a[0], a[1], b[0], b[1]) || [])]);
      T.add(0); T.add(1);
      for (let q = 1, c = Math.ceil(L / 4); q < c; q++) T.add(q / c);
      let pf = null;
      for (const t of Array.from(T).sort((u, v) => u - v)) {
        const O = mix(a, b, t), yp = D.lat.heightAt(O[0], O[1]) + PLAT, q = bedOf(null, O[0] + nx * 0.06, O[1] + nz * 0.06), g = q ? levelOn(q, O[0], O[1]) : outer(O[0], O[1]);
        if (pf && t - pf.t > 1e-6) { const low = pf.g + g < pf.yp + yp; wall(pf.O, pf.g, pf.yp, O, g, yp, low ? nx : -nx, low ? nz : -nz, arc + L * pf.t, arc + L * t, WALL); }
        pf = { t, O, yp, g };
      }
      cand.push([a, b, 0, nx, nz]);
      arc += L;
    }
    yield;
  }

  // ---- the edges of what is open: outlines with ground on the other side
  const edges = [];
  for (const [a, b, side, hx, hz] of cand) {
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (l < 1e-3 || edgeOf(cell, a, b)) continue;
    const nx = side ? (b[1] - a[1]) / l : hx, nz = side ? (a[0] - b[0]) / l : hz;
    bare(og, a, b, nx * 0.06, nz * 0.06, (u, v) => { const p = mix(a, b, u), q = mix(a, b, v); edges.push({ p: Float64Array.of(p[0], p[1], q[0], q[1]), n: 2 }); });
    if ((++count & 63) === 0) yield;
  }
  return { quads, walls, lines, plates, cut: { rings: Array.from(plates.values(), (D) => D.ring), quads: openQ, edges }, grid: null, onWay, level };
}
// height of the wall in a side of height d and width w: the evened one, as far as the slope does not get too steep or turns over
const wallOf = (d, w, even, plain) => (w < 0.02 ? d : plain ? Math.min(d, Math.max(even, d - MAXST * w, 0)) : Math.max(0, d - STEEP * w));
// where section j of a track leaves the cell the track belongs to: the nearer one of its two sides
function leaves(S, j) {
  const c = S.r.rect, x = S.x[j], z = S.z[j], dx = S.vx[j], dz = S.vz[j];
  let t = Infinity;
  for (const g of [1, -1]) {
    const u = dx * g, v = dz * g, m = Math.min(u > 0 ? (c.x1 - x) / u : u < 0 ? (c.x0 - x) / u : Infinity, v > 0 ? (c.z1 - z) / v : v < 0 ? (c.z0 - z) / v : Infinity);
    if (m < Math.abs(t)) t = m * g;
  }
  return Math.abs(t) < 50 ? [x + dx * t, z + dz * t] : [x, z];
}
// does the line a → b run along the border of the cell?
function edgeOf(c, a, b) {
  const E = 1e-3;
  return (Math.abs(a[0] - b[0]) < E && (Math.abs(a[0] - c.x0) < E || Math.abs(a[0] - c.x1) < E)) || (Math.abs(a[1] - b[1]) < E && (Math.abs(a[1] - c.z0) < E || Math.abs(a[1] - c.z1) < E));
}
// the level of a bed at a place on or beside it
function levelOn(q, x, z) {
  const S = q.S, j = q.j, ex = S.x[j + 1] - S.x[j], ez = S.z[j + 1] - S.z[j], l2 = ex * ex + ez * ez || 1, dx = x - S.x[j], dz = z - S.z[j], side = dx * ez - dz * ex, e = side > 0 ? 0 : 1;
  let t = (dx * ex + dz * ez) / l2; t = t < 0 ? 0 : t > 1 ? 1 : t;
  const y = S.y[j] + (S.y[j + 1] - S.y[j]) * t, w = S.wi[e][j] + (S.wi[e][j + 1] - S.wi[e][j]) * t;
  return y + (S.ye[e][j] + (S.ye[e][j + 1] - S.ye[e][j]) * t - y) * Math.min(1, Math.abs(side) / Math.sqrt(l2) / w);
}
// adds a point to a line { pts, y, s }; the last one goes if it lies in line with its neighbours (within ex in plan, ey in height)
function add(L, x, z, y, s, ex, ey) {
  const P = L.pts, Y = L.y, S = L.s, m = Y.length;
  if (m > 1) {
    const f = (S[m - 1] - S[m - 2]) / (s - S[m - 2]), a = m * 2 - 4;
    if (Math.abs(Y[m - 2] + (y - Y[m - 2]) * f - Y[m - 1]) < ey && Math.abs(P[a] + (x - P[a]) * f - P[a + 2]) < ex && Math.abs(P[a + 1] + (z - P[a + 1]) * f - P[a + 3]) < ex) { P.length -= 2; Y.pop(); S.pop(); }
  }
  P.push(x, z); Y.push(y); S.push(s);
}

/** The edges [{ p, n }] of other openings of the cell (shores) without the parts that lie in the opening of a bed. */
export function outsideBeds(B, edges) {
  if (!B || !B.cut) return edges;
  const g = new Grid(), out = [];
  for (const q of B.cut.quads) g.ring(q.p, q.p, 0.1);
  for (const r of B.cut.rings) g.ring(r, r, 0.1);
  for (const e of edges) {
    const parts = [];
    let from = [e.p[0], e.p[1]], hit = false, run = [from[0], from[1]];
    const flush = () => { if (run.length > 2) parts.push({ p: Float64Array.from(run), n: run.length >> 1 }); run = []; };
    for (let k = 1; k < e.n; k++) {
      const to = [e.p[k * 2], e.p[k * 2 + 1]];
      let at = 0;
      if (Math.hypot(to[0] - from[0], to[1] - from[1]) < 1e-6) continue;
      bare(g, from, to, 0, 0, (u, v) => {
        if (u > 0 || !run.length) { flush(); const p = mix(from, to, u); run = [p[0], p[1]]; }
        const q = mix(from, to, v); run.push(q[0], q[1]); at = v;
      });
      if (at < 1) { flush(); hit = true; }
      from = to;
    }
    flush();
    if (hit) out.push(...parts); else out.push(e);
  }
  return out;
}

// Where a track lies in a carriageway (grid wg of the ways around): [from, to, kFrom, kTo, …], see trackBeds
function paved(S, wg) {
  const { n, x, z, s, way, mid } = S, out = [];
  const seg = (a, b) => { const l = wg.at(a, b); let m = Infinity, r = null; if (l) for (const v of l) if (v.c) { const d = toSeg(v, a, b) - v.c; if (d < m) { m = d; r = v; } } return { m, r }; };
  const at = (j, t) => [x[j] + (x[j + 1] - x[j]) * t, z[j] + (z[j + 1] - z[j]) * t];
  const road = (j, t) => { if ((mid[j] || mid[j + 1]) && way[j] && way[j + 1]) return true; const p = at(j, t); return seg(p[0], p[1]).m < 0; };
  // the edge of the carriageway between two places of section j: its arc length, and its direction against that of the track
  const edge = (j, t0, t1, into) => {
    for (let q = 0; q < 9; q++) { const m = (t0 + t1) / 2; if (road(j, m) === into) t1 = m; else t0 = m; }
    const p = at(j, (t0 + t1) / 2), v = seg(p[0], p[1]).r, l = s[j + 1] - s[j] || 1, tx = (x[j + 1] - x[j]) / l, tz = (z[j + 1] - z[j]) / l;
    let k = 0;
    if (v) { const a = tx * v.ez - tz * v.ex; k = Math.abs(a) > 1e-6 ? -(tz * v.ez + tx * v.ex) / a : 0; }
    return [s[j] + l * (t0 + t1) / 2, Math.max(-2, Math.min(2, k))];
  };
  let on = null;
  const close = (e) => {
    const m = out.length;
    if (m && on[0] - out[m - 3] < 1.5) { out[m - 3] = e[0]; out[m - 1] = e[1]; } else if (e[0] - on[0] > 0.4) out.push(on[0], e[0], on[1], e[1]);
    on = null;
  };
  for (let j = 0; j + 1 < n; j++) {
    if (way[j] !== 2 && way[j + 1] !== 2) { if (on) close([s[j], 0]); continue; }
    const m = Math.max(1, Math.ceil((s[j + 1] - s[j]) / 0.5));
    if (!on && road(j, 0)) on = [s[j], 0];
    for (let q = 1; q <= m; q++) {
      const is = road(j, q / m);
      if (is === !!on) continue;
      const e = edge(j, (q - 1) / m, q / m, is);
      if (is) on = e; else close(e);
    }
  }
  if (on) close([s[n - 1], 0]);
  return out;
}

// sections of one piece of track, DS apart: place, direction, level; v: from the track to its left, per metre of width
function sections(r) {
  const P = r.P, p = P.p, X = [], Z = [], Y = [], S = [], TX = [], TZ = [], VX = [], VZ = [], cut = [0, 0];
  const d = (i) => { const dx = p[i * 2 + 2] - p[i * 2], dz = p[i * 2 + 3] - p[i * 2 + 1], l = Math.sqrt(dx * dx + dz * dz) || 1; return [dx / l, dz / l]; };
  for (let q = 0; q < P.n; q++) {
    const u = d(q ? q - 1 : 0), v = d(q + 1 < P.n ? q : P.n - 2), l = Math.sqrt((u[0] + v[0]) ** 2 + (u[1] + v[1]) ** 2) || 1, tx = (u[0] + v[0]) / l, tz = (u[1] + v[1]) / l, f = 1 / Math.max(0.6, tx * v[0] + tz * v[1]);
    X.push(p[q * 2]); Z.push(p[q * 2 + 1]); Y.push(P.y[q]); S.push(P.s[q]); TX.push(tx); TZ.push(tz); VX.push(tz * f); VZ.push(-tx * f);
    if (q + 1 === P.n) break;
    const m = Math.ceil((P.s[q + 1] - P.s[q]) / DS - 1e-6);
    for (let k = 1; k < m; k++) { const t = k / m; X.push(p[q * 2] + (p[q * 2 + 2] - p[q * 2]) * t); Z.push(p[q * 2 + 1] + (p[q * 2 + 3] - p[q * 2 + 1]) * t); Y.push(P.y[q] + (P.y[q + 1] - P.y[q]) * t); S.push(P.s[q] + (P.s[q + 1] - P.s[q]) * t); TX.push(v[0]); TZ.push(v[1]); VX.push(v[1]); VZ.push(-v[0]); }
  }
  const n = X.length, c = r.rect, E = 2e-3;
  for (let e = 0; e < 2; e++) {
    const j = e ? n - 1 : 0, bx = Math.abs(X[j] - c.x0) < E || Math.abs(X[j] - c.x1) < E, bz = Math.abs(Z[j] - c.z0) < E || Math.abs(Z[j] - c.z1) < E;
    if (!bx && !bz) continue;
    cut[e] = 1;
    // the section on the border runs along it: (tz, −tx) + k · (tx, tz) with no part across the border
    const tx = TX[j], tz = TZ[j];
    if (Math.abs(bx ? tx : tz) < 0.35) continue;    // (a track that all but runs along the border)
    const k = bx ? -tz / tx : tx / tz;
    for (let q = 0; q < n; q++) { const i = e ? n - 1 - q : q, w = Math.abs(S[i] - S[j]); if (w >= SKEW) break; const f = k * (1 - w / SKEW); VX[i] += TX[i] * f; VZ[i] += TZ[i] * f; }
  }
  const two = (T) => [new T(n), new T(n)];
  return { r, P, n, x: X, z: Z, y: Y, s: S, tx: TX, tz: TZ, vx: VX, vz: VZ, cut, wi: two(Float64Array), wo: two(Float64Array), ye: two(Float64Array), rest: two(Float64Array), fall: two(Float64Array), none: two(Uint8Array), ty: two(Uint8Array), other: two(Int32Array), gap: two(Float64Array), yo: two(Float64Array), so: two(Float64Array), hi: two(Uint8Array),
    need: new Uint8Array(n), up: new Uint8Array(n), out: new Uint8Array(n), way: new Uint8Array(n), shut: new Uint8Array(n), air: new Uint8Array(n), on: new Uint8Array(n), mid: new Uint8Array(n) };
}

// A platform at the level of the tracks beside it: a height surface of its own over the squares of the cell's, or null where
// the ground fits it.
function platform(ring, R, lat) {
  let x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity;
  for (let i = 0; i < ring.length; i += 2) { x0 = Math.min(x0, ring[i]); x1 = Math.max(x1, ring[i]); z0 = Math.min(z0, ring[i + 1]); z1 = Math.max(z1, ring[i + 1]); }
  const near = R.filter((S) => S.r.rd.x1 > x0 - 14 && S.r.rd.x0 < x1 + 14 && S.r.rd.z1 > z0 - 14 && S.r.rd.z0 < z1 + 14 && !S.up.some((v) => v));
  if (!near.length) return null;
  // the level at a place: that of the tracks around, the nearer the more
  let close = Infinity;
  // (their pieces by eights with the bounds of each: what is further away than the nearest one yet, or than 30 m, is passed over)
  const box = near.map((S) => { const m = Math.max(0, S.n - 1 + 7 >> 3), B = new Float64Array(m * 4); for (let q = 0; q < m; q++) { let a = Infinity, b = Infinity, c = -Infinity, d = -Infinity; for (let j = q * 8, e = Math.min(S.n - 1, j + 8); j <= e; j++) { a = Math.min(a, S.x[j]); b = Math.min(b, S.z[j]); c = Math.max(c, S.x[j]); d = Math.max(d, S.z[j]); } B[q * 4] = a; B[q * 4 + 1] = b; B[q * 4 + 2] = c; B[q * 4 + 3] = d; } return B; });
  const W = new Float64Array(near.length * 4);      // (… and of each whole)
  box.forEach((B, k) => { let a = Infinity, b = Infinity, c = -Infinity, d = -Infinity; for (let q = 0; q < B.length; q += 4) { a = Math.min(a, B[q]); b = Math.min(b, B[q + 1]); c = Math.max(c, B[q + 2]); d = Math.max(d, B[q + 3]); } W[k * 4] = a; W[k * 4 + 1] = b; W[k * 4 + 2] = c; W[k * 4 + 3] = d; });
  const level = (x, z) => {
    let sw = 0, sy = 0;
    for (let k = 0; k < near.length; k++) {
      const S = near[k], B = box[k];
      let bd = Infinity, y = 0;
      { const u = Math.max(W[k * 4] - x, 0, x - W[k * 4 + 2]), v = Math.max(W[k * 4 + 1] - z, 0, z - W[k * 4 + 3]); if (u * u + v * v > 901) continue; }
      for (let q = 0, m = B.length >> 2; q < m; q++) { const u = Math.max(B[q * 4] - x, 0, x - B[q * 4 + 2]), v = Math.max(B[q * 4 + 1] - z, 0, z - B[q * 4 + 3]), w = u * u + v * v; if (w > 901 || w > bd + 1e-3) continue; for (let j = q * 8, e = Math.min(S.n - 1, j + 8); j < e; j++) { const ax = S.x[j], az = S.z[j], ex = S.x[j + 1] - ax, ez = S.z[j + 1] - az, l2 = ex * ex + ez * ez || 1; let t = ((x - ax) * ex + (z - az) * ez) / l2; t = t < 0 ? 0 : t > 1 ? 1 : t; const d = (ax + ex * t - x) ** 2 + (az + ez * t - z) ** 2; if (d < bd) { bd = d; y = S.y[j] + (S.y[j + 1] - S.y[j]) * t; } } }
      if (bd < close) close = bd;
      if (bd > 900) continue;
      const w = 1 / (0.5 + bd * bd / 100); sw += w; sy += w * y;
    }
    return sw > 0 ? sy / sw : NaN;
  };
  // (its outline first: is there a track beside it at all, does the ground lie elsewhere?)
  let dev = 0;
  for (let i = 0, m = ring.length >> 1, j = m - 1; i < m; j = i++) { const l = Math.max(1, Math.ceil(Math.hypot(ring[i * 2] - ring[j * 2], ring[i * 2 + 1] - ring[j * 2 + 1]) / 8)); for (let q = 0; q < l; q++) { const x = ring[j * 2] + (ring[i * 2] - ring[j * 2]) * q / l, z = ring[j * 2 + 1] + (ring[i * 2 + 1] - ring[j * 2 + 1]) * q / l, y = level(x, z); if (y === y) dev = Math.max(dev, Math.abs(y - lat.heightAt(x, z))); } }
  if (dev <= 0.12 || dev > 9 || close > 36) return null;
  const n = lat.n, D = new Lattice(n, lat), i0 = Math.max(0, Math.floor((x0 - lat.x0) * lat.ix)), i1 = Math.min(n, Math.ceil((x1 - lat.x0) * lat.ix)), j0 = Math.max(0, Math.floor((z0 - lat.z0) * lat.iz)), j1 = Math.min(n, Math.ceil((z1 - lat.z0) * lat.iz));
  D.h.set(lat.h);
  for (let k = 1; k < D.nrm.length; k += 3) D.nrm[k] = 127;
  for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { const y = level(lat.nodeX(i), lat.nodeZ(j)); if (y === y) D.h[j * (n + 1) + i] = y; }
  D.bx0 = x0; D.bx1 = x1; D.bz0 = z0; D.bz1 = z1;
  return D;
}

/**
 * A fence beside a track (flat [x, z, …]) as it stands: pieces { pts, y } with a point every few metres at the height of its foot.
 * In a cutting it stands at the upper edge of the side instead; it is interrupted where it changes over, and where that edge
 * lies in a street (way). Where the track passes over something lower the fence stays up there with it, and where a street
 * covers the track there is none. deck(x, z): height of a bridge there that carries it, or NaN.  over: the bridges of streets,
 * { near(x0, z0, x1, z1), hits(x, z, y): is one in the way of a fence with its foot at height y? }
 */
export function fenceOn(cell, p, deck, way, over) {
  const B = cell.beds, lat = cell.lat, out = [];
  let L = null, s = 0, lx = NaN, lz = NaN, was = -1, from = false;
  // (a remnant of a few metres beside a street guards nothing)
  const cut = (off) => { if (L && L.y.length > 1 && !((off || from) && s < 5)) out.push({ pts: Float64Array.from(L.pts), y: Float32Array.from(L.y) }); if (L || off) from = off; L = null; lx = NaN; s = 0; };
  for (let i = 0; i + 3 < p.length; i += 2) {
    const ax = p[i], az = p[i + 1], ex = p[i + 2] - ax, ez = p[i + 3] - az, tight = !!over && over.near(Math.min(ax, ax + ex), Math.min(az, az + ez), Math.max(ax, ax + ex), Math.max(az, az + ez)), m = Math.max(1, Math.ceil(Math.sqrt(ex * ex + ez * ez) / (tight ? 0.6 : DS)));
    for (let q = i ? 1 : 0; q <= m; q++) {
      let x = ax + ex * q / m, z = az + ez * q / m, y = deck ? deck(x, z) : NaN, top = 0;
      if (y !== y && B && B.cut) {
        y = bedAt(B, x, z);
        const H = bedHit(B), S = H && H.S;
        if (S) {
          const j = H.j, tx = S.x[j + 1] - S.x[j], tz = S.z[j + 1] - S.z[j], e = (x - S.x[j]) * tz - (z - S.z[j]) * tx > 0 ? 0 : 1;
          if (S.hi[e][j]) {
            const g = e ? -1 : 1, f = Math.max(0, Math.min(1, ((x - S.x[j]) * tx + (z - S.z[j]) * tz) / (tx * tx + tz * tz)));
            const w0 = S.wo[e][j] + OFFEDGE, w1 = S.wo[e][j + 1] + OFFEDGE;
            [x, z] = mix([S.x[j] + S.vx[j] * g * w0, S.z[j] + S.vz[j] * g * w0], [S.x[j + 1] + S.vx[j + 1] * g * w1, S.z[j + 1] + S.vz[j + 1] * g * w1], f); y = NaN; top = 1;
          }
        }
      }
      let high = top === 1;                       // (above the track: on the edge of a cutting, or on what covers it)
      if (y !== y) {
        y = lat.heightAt(x, z);
        const t = !top && B ? B.level(x, z, ex, ez) : NaN;
        if (t - y > LOW) y = t; else if (y - t > LOW) high = true;
      }
      const off = (high && way(x, z)) || (tight && over.hits(x, z, y));
      if (top !== was || off) cut(!!off);
      was = top;
      if (off) continue;
      if (lx === lx) { const d = Math.hypot(x - lx, z - lz); if (d < 0.05) continue; s += d; }
      if (!L) L = { pts: [], y: [], s: [] };
      add(L, x, z, y, s, 0.02, 0.02); lx = x; lz = z;
    }
  }
  cut(false);
  return out;
}
