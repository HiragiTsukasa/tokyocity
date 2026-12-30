// The ground under and beside the streets of a cell.
//
// The elevation data is a grid of 3.9 m. On a hillside, at the edge of a moat, beside a ramp or an embankment it runs across
// a street as a slope, and what is a wall in reality is smeared over one or two of its points. One rule decides which height
// the ground gets there:
//
//   A street is level across, up to its own edge: carriageway and pavements lie at the height of its centre line (evened
//   out over 8 m either way). So does the ground for one small block beyond (RIM), so that no triangle that carries a part
//   of the street reaches down to something else. Behind that the ground is what the data says. What differs from the street
//   there by no more than the noise of the data is evened out, all else begins at once, as a bank (SLOPE).
//
//   Where streets of different height come close, each keeps its own footprint and the bank lies between the two; where
//   there is no room for that, the one on the surface goes first and the ramp, the cutting or the end of a bridge that runs
//   beside it has to give way (rank).
//
//   A street that passes below a bridge, a railway or an expressway goes on below it as it comes and goes: the data often
//   holds the deck as ground, and the street would climb onto it (_under). So does a street that ends at a tunnel, and one
//   that passes above a tunnel, where the data holds the cutting before its mouth as ground (_above).
//
//   A ramp that leads down into a tunnel between or beside the carriageways of a street stays at the level of that street
//   where there is no room for a bank between the two: tunnels are not dug out, and a trench that ends at a wall of earth would
//   be neither what the data says nor what one sees there (_fill). Elsewhere it is the cutting that the data shows.
//
// Such a bank needs finer blocks than those of the surface (js/lattice.js: 7.75 m). divide() finds the small blocks in which
// the street would be tilted, or the ground beside it would miss the data, and divides them, down to half a pixel of the
// data (1.94 m). Everywhere else the blocks stay as they are.
//
// All of it is a pure function of the place: of the ways around it (whichever cell asks, the nine cells around it hold all
// that matter), of the elevation data and of the block division made from it. Two cells therefore agree on their border.

import { PXMIN, FINE, NODE_WINDOW, nodeBetween, diagonal } from './lattice.js?v=12';
import { due } from './step.js?v=12';
import { profileY } from './levels.js?v=12';

const RIM = 2;                // the ground goes on at the level of a street this far beyond its edge at most (m): the side of the smallest block
const EVEN = 5.5, BLEND = 8;  // … and further, over the next stretch less and less, where the data is nearly there:
const NEAR = 0.35, FAR = 1.1; // within the first of these differences altogether, beyond the second one not at all (m)
const SLOPE = 3;              // a bank rises or falls evenly over the first of its metres: a step from one node to the next would be a row of teeth wherever the street does not run along the grid
export const REACH = EVEN + BLEND;
const DS = 2;                 // spacing of the heights kept along a street (m); each is the mean of five, 4 m apart
const SIDE = 0.45;            // a wide carriageway is measured on three lines, this share of its half width apart
const TILT = 0.25, MISS = 0.8, BESIDE = 5;   // a small block is divided where the street would be out by more than the first (m), or the ground up to BESIDE metres from it by more than the second
const CLOSE = 0.5;            // a level that differs from the data by no more than this is taken to be right (m)
const DIVE = 200, DIVE0 = 120;               // ramps: along the way as far as this from the mouth of a tunnel, less and less from the second (m; no cell looks further than its neighbours)
const GAP0 = 2, GAP = 6;                     // … that run no further than this from the edge of a street (m), or go on for no more than PAST beyond its end …
const PAST = 50;
const BANK = 20;                             // … in a trench: the ground rises on both sides within this distance from their edges (m)

const OVER = 5, STEP = 4;                    // below a deck: as far as this from its edge the data may hold it (m); looked at in such steps along the street
const UNDER = 90;                            // … if the street is through after this (m)
const HUMP0 = 0.6, HUMP1 = 1.6;              // what rises more than this above the line from one side to the other is the deck, what lies further below it the cutting of a tunnel: left, taken away (m)
const HEAD = 14;                             // m of a street before a bridge that keep to the elevation data beside a wall
const MOUTH = 14;                            // the last metres before the mouth of a tunnel, where the data already rises to the ground above it

const smooth = (t) => (t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t));

const RING = 8 * FINE;        // the raster goes on this many units (half pixels) beyond the cell: the largest blocks looked at are as big

// Whose is a place that the footprints of several ways claim, or the rim around them? The lowest rank wins; among equals the
// data decides, i.e. the level that lies nearer to it (CO), then the distance.
const END = 0, ROAD = 1, LOW = 4, OPEN = 7;    // the end of a way at a bridge; the carriageway of a street (+1 its pavement, +2 the rim); the same of a ramp or a cutting; none of them

const TAIL = 12;              // a way whose height is known goes over into the elevation data on this length where the knowledge ends (m)
const LOWEST = 4;             // no expressway or bridge leaves less room than this above a street that runs along below it (m)
const LEAD = 110, LED = 2.5;  // a street whose height nobody knows runs up or down to the known height of the bridge it leads to, over no more than the first (m), where the data misses that by no more than the second
const CLOSE_UP = 2;           // (ND: 1 = this point is needed, 2 = the small block that begins here is looked at closely)

// scratch for one cell (cells are built one after the other): a raster of half pixels
let A = 0, WI = null, SG = null, SS = null, DF = null, RK = null, CO = null, RW = null, GV = null, ND = null, NLO = null, NHI = null;
function scratch(n) {
  if (A !== n) { A = n; const m = n * n; NLO = new Int32Array(n); NHI = new Int32Array(n); WI = new Int16Array(m); SG = new Int16Array(m); RK = new Uint8Array(m); ND = new Uint8Array(m); SS = new Float64Array(m); DF = new Float64Array(m); CO = new Float64Array(m); RW = new Float64Array(m); GV = new Float64Array(m); }
  WI.fill(-1); RW.fill(NaN); GV.fill(NaN); ND.fill(0);
}

export class Streets {
  /**
   * o.win, o.gx, o.gy, o.P: elevation window, cell, pixels along its side; o.rect(gx, gy): world rectangle of a cell;
   * o.demY(x, z): elevation; o.rise(x, z, y): the same on the last metres before a bridge, or null; o.ways: the ways on the
   * ground that come within REACH of the cell or of the first block beyond its border; o.around: all ways on the ground in the
   * nine cells; o.mouths: tunnels of roads there; o.over: bridges; o.walls: the retaining walls (js/cellwalls.js), or null: a street
   * does not lift or lower what lies behind one, and a small block that one passes through is not divided (it gets a step instead).
   */
  constructor(o) {
    Object.assign(this, o);
    this.at = { x: 0, z: 0, tx: 0, tz: 0 };
    this.F = o.P / PXMIN * FINE;                         // units (half pixels) along the cell
    this.made = new Map();
    this.ends = new Map();     // how far the elevation data is from a street where the knowledge about it ends
    this.list = o.ways.map((rd) => this._way(rd));
    this.all = o.around.map((rd) => this._way(rd));
    this.lows = this.all.filter((W) => !W.pr && W.rd.layer < 0 && W.rd.cls !== 'motorway');
    this._dives();
    this._leads();
  }
  _way(rd) {
    let W = this.made.get(rd);
    if (W) return W;
    const p = rd.pts, n = p.length >> 1, cum = new Float64Array(n);
    for (let i = 1; i < n; i++) cum[i] = cum[i - 1] + Math.hypot(p[i * 2] - p[i * 2 - 2], p[i * 2 + 1] - p[i * 2 - 1]);
    const len = cum[n - 1], hw = rd.width / 2;
    W = { rd, p, n, cum, len, hw, l: hw + (rd.sidewalk || 0), r: hw + (rd.swSide === 1 ? 0 : rd.sidewalk || 0), cap: rd.cap | 0, low: rd.layer < 0 || rd.cls === 'motorway' || (rd.pr && rd.pr.kind > 4) ? 1 : 0, pr: rd.pr || null, dug: false, via: null, d0: Infinity, d1: Infinity, b0: Infinity, b1: Infinity, u: null, v: null, m: Math.ceil(len / DS) + 1, c: null, g: null, y: null, f: null, e: null, to: null };
    this.made.set(rd, W);
    return W;
  }
  // (most of the ways around a cell are never asked for their heights)
  _room(W) { W.c = new Float64Array(W.m + 8).fill(NaN); W.g = new Float64Array(W.m).fill(NaN); W.y = new Float64Array(W.m).fill(NaN); W.f = new Float64Array(W.m); }
  // the place at the arc length s of a way, and the way's direction there (beyond its ends straight on)
  _place(W, s) {
    const p = W.p, q = this.at;
    let i = 0;
    while (i < W.n - 2 && W.cum[i + 1] < s) i++;
    const l = W.cum[i + 1] - W.cum[i] || 1;
    q.tx = (p[i * 2 + 2] - p[i * 2]) / l; q.tz = (p[i * 2 + 3] - p[i * 2 + 1]) / l; q.x = p[i * 2] + q.tx * (s - W.cum[i]); q.z = p[i * 2 + 1] + q.tz * (s - W.cum[i]);
    return q;
  }
  // … and the elevation there (beyond its ends straight on, but not onto a bridge)
  _centre(W, s) {
    if (s < -W.b0) s = -W.b0; else if (s > W.len + W.b1) s = W.len + W.b1;
    const at = this._place(W, s), x = at.x, z = at.z, tx = at.tx, tz = at.tz;
    let y = this.demY(x, z);
    if (W.hw >= 3.2) {
      // (the edge of a cutting or an embankment that the map has drawn into the carriageway is on one side of it only)
      const e = W.hw * SIDE, a = this.demY(x + tz * e, z - tx * e), b = this.demY(x - tz * e, z + tx * e);
      y = Math.max(Math.min(a, b), Math.min(y, Math.max(a, b)));
    }
    y = this._beneath(x, z, tx, tz, y, W);
    // (the last metres before a bridge: the wall that goes across below it does not pull the street down)
    if (this.plain && (s + W.b0 < HEAD || W.len - s + W.b1 < HEAD)) y = Math.max(y, this.plain(x, z));
    return this.rise ? this.rise(x, z, y) : y;
  }
  // The elevation y at a place of a street that runs along below or close beside an expressway or a railway on a viaduct whose height is
  // known. Where that leaves no room for a street the data holds the deck as ground, however long: the street lies at the level of the
  // ground on its other side.
  _beneath(x, z, tx, tz, y, W) {
    let w = 0, ox = 0, oz = 0, top = Infinity;
    // (the viaducts with a known height, and how long each is up to the end of its pieces; asked for thousands of times per cell)
    const V = this.via || (this.via = this.over.filter((v) => v.bridge && v.pr && (v.pr.kind === 1 || v.pr.kind === 3)).map((v) => {
      const p = v.pts, S = new Float64Array(p.length >> 1);
      for (let i = 0, at = v.s0; i + 3 < p.length; i += 2) S[(i >> 1) + 1] = at += Math.sqrt((p[i + 2] - p[i]) * (p[i + 2] - p[i]) + (p[i + 3] - p[i + 1]) * (p[i + 3] - p[i + 1]));
      const n = Math.max(0, (p.length >> 1) - 1 + 7 >> 3), B = new Float64Array(n * 4);      // (the bounds of every eight pieces)
      for (let k = 0; k < n; k++) { let a = Infinity, b = -Infinity, c = Infinity, d = -Infinity; for (let i = k * 16, e = Math.min(p.length - 2, i + 16); i <= e; i += 2) { a = Math.min(a, p[i]); b = Math.max(b, p[i]); c = Math.min(c, p[i + 1]); d = Math.max(d, p[i + 1]); } B[k * 4] = a; B[k * 4 + 1] = b; B[k * 4 + 2] = c; B[k * 4 + 3] = d; }
      return { v, S, B, h: v.width / 2 + 9 };
    }));
    // (of a way only those that come near it at all)
    let N = V;
    if (W && x >= W.rd.x0 - 40 && x <= W.rd.x1 + 40 && z >= W.rd.z0 - 40 && z <= W.rd.z1 + 40) {
      N = W.via;
      if (!N) N = W.via = V.filter((k) => { const v = k.v, r = W.rd, h = k.h + 41; return !(r.x1 < v.x0 - h || r.x0 > v.x1 + h || r.z1 < v.z0 - h || r.z0 > v.z1 + h); });
    }
    for (let q = 0; q < N.length; q++) {
      const v = N[q].v, S = N[q].S, h = N[q].h;
      if (x < v.x0 - h || x > v.x1 + h || z < v.z0 - h || z > v.z1 + h) continue;
      const p = v.pts, B = N[q].B, far = h + 0.01;
      for (let i = 0; i + 3 < p.length; i += 2) {
        if ((i & 15) === 0) { const o = i >> 2; if (x < B[o] - far || x > B[o + 1] + far || z < B[o + 2] - far || z > B[o + 3] + far) { i += 14; continue; } }
        const ax = p[i] - x, az = p[i + 1] - z, bx = p[i + 2] - x, bz = p[i + 3] - z;
        if ((ax > h && bx > h) || (ax < -h && bx < -h) || (az > h && bz > h) || (az < -h && bz < -h)) continue;      // (too far away to count)
        const ex = p[i + 2] - p[i], ez = p[i + 3] - p[i + 1], l = Math.sqrt(ex * ex + ez * ez), t = l > 0.01 ? ((x - p[i]) * ex + (z - p[i + 1]) * ez) / (l * l) : -1, at = S[(i >> 1) + 1];
        if (t < 0 || t > 1 || Math.abs(ex * tz - ez * tx) > 0.35 * l) continue;
        const dx = p[i] + ex * t - x, dz = p[i + 1] + ez * t - z, d = Math.sqrt(dx * dx + dz * dz), Y = profileY(v.pr, at - l * (1 - t));
        const f = (1 - smooth((d - h + 6) / 6)) * (1 - smooth((Y - y - LOWEST + 0.5) / 1.5)) * smooth((Y - y + 0.8) / 0.6);
        if (f > w) w = f;
        if (f > 0) { ox += dx * f; oz += dz * f; top = Math.min(top, Y); }
      }
    }
    if (!(w > 0)) return y;
    // (away from the deck, or from the middle between two)
    const side = ox * tz - oz * tx > 0 ? -1 : 1;
    let lo = Infinity, hi = -Infinity;
    for (let e = 4; e <= 12; e += 2) { const q = this.demY(x + tz * e * side, z - tx * e * side); if (q < lo) lo = q; if (q > hi) hi = q; }
    const v = Math.max(lo, Math.min(hi, top - 3.5));      // (at the foot of the hump, as high as the deck lets it be)
    return v < y && top - v > 1 ? y + (v - y) * w : y;
  }
  // The stretches of a way below bridges: [from, to, height there, height here, …]
  _under(W) {
    if (W.u) return W.u;
    const U = W.u = [], V = [], R = W.rd;
    for (const v of this.over) if ((v.layer > R.layer || (v.bridge && v.cls === 'motorway')) && this._meet(R, v)) V.push(v, null);
    // (a street comes to the mouth of a tunnel as it has come so far; behind the mouth is the ground above the tunnel)
    const mouth = (s, d) => {
      const s0 = s - d * MOUTH, y0 = (this._centre(W, s0) + this._centre(W, s0 - d * STEP)) / 2, y1 = (this._centre(W, s0 - d * 20) + this._centre(W, s0 - d * (20 + STEP))) / 2, k = Math.max(-0.1, Math.min(0.1, (y0 - y1) / 20));
      if (d > 0) U.push(s0, s + 12, y0, y0 + k * (MOUTH + 12)); else U.push(s - 12, s0, y0 + k * (MOUTH + 12), y0);
    };
    if (W.d0 < MOUTH) mouth(-W.d0, -1);
    if (W.d1 < MOUTH) mouth(W.len + W.d1, 1);
    return this._stretches(W, V, U);
  }
  // … and those above tunnels, and above low streets that are raised to the level of the streets beside them (_fill)
  _above(W) {
    if (W.v) return W.v;
    const U = W.v = [], V = [], R = W.rd;
    for (const v of this.mouths) if (v.layer <= R.layer && this._meet(R, v)) V.push(v, null);
    for (const L of this.lows) if (L.rd.layer < R.layer && this._meet(R, L.rd)) V.push(L.rd, L);
    return this._stretches(W, V, U);
  }
  _meet(R, v) { const m = v.width / 2 + 4 * STEP + OVER; return v.x0 - m < R.x1 && v.x1 + m > R.x0 && v.z0 - m < R.z1 && v.z1 + m > R.z0; }
  // … is there a street beside such a low one that the data shows well above it?
  _raisedBy(L, s) {
    const y = this._centre(L, s), { x, z, tx, tz } = this._place(L, s);
    let yes = false;
    this._beside(L, x, z, tx, tz, GAP0, PAST, (V, at) => { if (!V.low && this._centre(V, at) - y > HUMP1) yes = true; });
    return yes;
  }
  // (V: the ways that cross, each followed by null or, of a low street, what is known of it)
  _stretches(W, V, U) {
    if (!V.length) return U;
    const a = -Math.min(4, Math.floor(W.b0 / STEP)), b = Math.ceil(W.len / STEP) + Math.min(4, Math.floor(W.b1 / STEP));
    const covered = (s) => {
      const { x, z, tx, tz } = this._place(W, s);
      for (let k = 0; k < V.length; k += 2) {
        const v = V[k], L = V[k + 1], m = v.width / 2 + OVER, p = v.pts;
        if (x < v.x0 - m || x > v.x1 + m || z < v.z0 - m || z > v.z1 + m) continue;
        for (let i = 0; i + 3 < p.length; i += 2) {
          const ex = p[i + 2] - p[i], ez = p[i + 3] - p[i + 1], l2 = ex * ex + ez * ez;
          // (one that runs along the street is no gate: _beneath)
          if (l2 < 1e-6 || Math.abs(ex * tz - ez * tx) < 0.35 * Math.sqrt(l2)) continue;
          let t = ((x - p[i]) * ex + (z - p[i + 1]) * ez) / l2; t = t < 0 ? 0 : t > 1 ? 1 : t;
          if ((p[i] + ex * t - x) ** 2 + (p[i + 1] + ez * t - z) ** 2 < m * m && (!L || this._raisedBy(L, L.cum[i >> 1] + t * Math.sqrt(l2)))) return true;
        }
      }
      return false;
    };
    for (let q = a; q <= b;) {
      if (!covered(q * STEP)) { q++; continue; }
      let e = q, k = q + 1;
      for (; k <= b && k - e < 4; k++) if (covered(k * STEP)) e = k;
      const s0 = (q - 1) * STEP, s1 = (e + 1) * STEP, in0 = q > a, in1 = e < b;                     // (is there open street before it, and behind it?)
      q = k;
      if (!(in0 || in1) || s1 - s0 > UNDER) continue;
      const y0 = in0 ? (this._centre(W, s0) + this._centre(W, s0 - STEP)) / 2 : NaN, y1 = in1 ? (this._centre(W, s1) + this._centre(W, s1 + STEP)) / 2 : NaN;
      U.push(s0, s1, in0 ? y0 : y1, in1 ? y1 : y0);
    }
    return U;
  }
  // … and the elevation along it without the decks and the cuttings. Of two carriageways side by side the one that the data
  // shows below the bridge decides.
  _open(W, s, twin) {
    let y = this._centre(W, s);
    const U = this._under(W), C = this._above(W);
    for (let i = 0; i < C.length; i += 4) {
      if (s <= C[i] || s >= C[i + 1]) continue;
      const to = C[i + 2] + (C[i + 3] - C[i + 2]) * (s - C[i]) / (C[i + 1] - C[i]);
      y += (to - y) * smooth((to - y - HUMP0) / (HUMP1 - HUMP0));
      break;
    }
    for (let i = 0; i < U.length; i += 4) {
      if (s <= U[i] || s >= U[i + 1]) continue;
      let to = U[i + 2] + (U[i + 3] - U[i + 2]) * (s - U[i]) / (U[i + 1] - U[i]);
      const f = smooth((y - to - HUMP0) / (HUMP1 - HUMP0));
      if (!(f > 0)) return y;
      if (twin) {
        const { x, z, tx, tz } = this._place(W, s);
        this._beside(W, x, z, tx, tz, 3, 2, (V, at) => { if (V.rd.cls === W.rd.cls && V.rd.layer === W.rd.layer) to = Math.min(to, this._open(V, at, false)); });
      }
      return y + (to - y) * f;
    }
    return y;
  }
  // (the bounds of all ways in one row, and how far each reaches to its left: gone through thousands of times per cell)
  _boxes() {
    if (this.bx) return this.bx;
    const B = this.bx = new Float64Array(this.all.length * 5);
    this.all.forEach((W, i) => { const v = W.rd; B[i * 5] = v.x0; B[i * 5 + 1] = v.x1; B[i * 5 + 2] = v.z0; B[i * 5 + 3] = v.z1; B[i * 5 + 4] = W.l; });
    return B;
  }
  // the ways that run alongside a way at a place on it, no further than `most` from its edge: f(way, arc length there, gap, how
  // far beyond the end of the stretch alongside the place is, up to `past`)
  _beside(W, x, z, tx, tz, most, past, f) {
    const all = this.all, B = this._boxes(), w = W.hw;
    for (let q = 0, o = 0; q < all.length; q++, o += 5) {
      const m = w + B[o + 4] + most + past;
      if (x < B[o] - m || x > B[o + 1] + m || z < B[o + 2] - m || z > B[o + 3] + m) continue;
      const V = all[q];
      if (V === W) continue;
      let bd = Infinity, bs = 0, br = 0, bo = 0;
      for (let a = 0; a + 1 < V.n; a++) {
        const ax = V.p[a * 2], az = V.p[a * 2 + 1], ex = V.p[a * 2 + 2] - ax, ez = V.p[a * 2 + 3] - az, L = V.cum[a + 1] - V.cum[a];
        if (L < 1e-3 || Math.abs(ex * tx + ez * tz) < 0.85 * L) continue;
        const t = ((x - ax) * ex + (z - az) * ez) / (L * L), o = (t < 0 ? -t : t > 1 ? t - 1 : 0) * L;
        if (o > past) continue;
        const cr = ((x - ax) * ez - (z - az) * ex) / L, d = Math.abs(cr) + o;
        if (d < bd) { bd = d; bs = V.cum[a] + (t < 0 ? 0 : t > 1 ? 1 : t) * L; br = cr > 0 ? V.l : V.r; bo = o; }
      }
      const gap = bd - bo - W.hw - br;
      if (gap < most) f(V, bs, gap, bo);
    }
  }
  // The height of a way that is known. Where the knowledge ends (P.tails: js/waysplit.js) it goes over into the elevation data: within TAIL
  // metres, over a longer way where they differ much.
  _known(W, s) {
    const P = W.pr, a = W.rd.s0 + s, L = P.s[P.s.length - 1] || 1, u = Math.max(0, Math.min(1, a / L));
    let y = profileY(P, a), up = 0, sum = 0;
    for (const t of P.tails) {
      const o = t[5] + (t[6] - t[5]) * u;
      if (o > 120) continue;
      const d = this._tail(t), w = 1 - o / Math.max(TAIL, Math.min(110, Math.abs(d) / 0.06));
      if (w > 0) { up += d * w; sum += w; }
    }
    return y + (sum > 1 ? up / sum : up);
  }
  // (a hump of the data that begins or ends there is not where the street goes: it is over some metres further on)
  _tail(t) {
    let d = this.ends.get(t);
    if (d === undefined) {
      const at = (k) => { const x = t[0] + t[2] * k, z = t[1] + t[3] * k; return this._beneath(x, z, t[2], t[3], this.demY(x, z)) - t[4]; };
      d = at(0);
      if (d > HUMP0) for (let k = 8; k <= 24 && d > 0; k += 8) d = Math.min(d, Math.max(0, at(k)));
      this.ends.set(t, d);
    }
    return d;
  }
  // the height of a way at its station i, and f: how much of it is that of a street beside it
  _station(W, i) {
    let y = W.y[i];
    if (y === y) return y;
    if (W.pr) return W.y[i] = this._known(W, Math.min(i * DS, W.len));
    y = this._bare(W, i * DS);
    const s = Math.min(i * DS, W.len), up = this._fill(W, s, y);
    if (!(up > 0)) return W.y[i] = y;
    // (two carriageways side by side stay together: the one with more room beside it decides)
    let all = up;
    const f = this.share;
    const { x, z, tx, tz } = this._place(W, s);
    this._beside(W, x, z, tx, tz, 3, 2, (V, at) => { if (V.rd.cls === W.rd.cls && V.rd.layer === W.rd.layer && this._dive(V, at) < DIVE) { const v = this._bare(V, at); all = Math.min(all, Math.max(0, v + this._fill(V, at, v) - y)); } });
    W.f[i] = f * all / up;
    return W.y[i] = y + all;
  }
  /** Level of a way at the arc length s. */
  level(W, s) {
    if (W.g === null) this._room(W);
    const u = s / DS, i = Math.min(W.m - 1, Math.floor(u)), a = this._station(W, i), t = u - i;
    return t > 0 && i + 1 < W.m ? a + (this._station(W, i + 1) - a) * t : a;
  }
  // … as the elevation data has it, whatever may lie beside it
  _bare(W, s) {
    if (W.g === null) this._room(W);
    const i = Math.min(W.m - 1, Math.round(s / DS));
    const y = W.g[i];
    if (y === y) return y;
    if (W.pr) return W.g[i] = this._known(W, Math.min(i * DS, W.len));
    return W.g[i] = this._even(W, i) + (W.to ? this._led(W, Math.min(i * DS, W.len)) : 0);
  }
  _even(W, i) {
    const c = W.c;
    let y = 0;
    for (let q = i; q <= i + 8; q += 2) { let v = c[q]; if (v !== v) v = c[q] = this._open(W, (q - 4) * DS, true); y += v; }
    return y / 5;
  }
  // How much the places of a street are lifted or lowered on the way to bridges of a known height. (Below a viaduct the laser sees little of
  // the street, and the data fills the gap with what lies beside it: at the bridge there would be a step across the lanes.)
  _led(W, s) {
    let up = 0, sum = 0;
    for (const t of W.to) {
      const E = t.end, o = t.o + Math.abs(s - t.s);
      if (E.d !== E.d) { const V = E.W; if (V.g === null) this._room(V); const d = E.y - this._even(V, E.k ? V.m - 1 : 0); E.d = Math.abs(d) > LED || Math.abs(d) < 0.03 ? 0 : d; }
      const w = E.d ? 1 - o / Math.max(TAIL, Math.min(LEAD, Math.abs(E.d) / 0.06)) : 0;
      if (w > 0) { up += E.d * w; sum += w; }
    }
    return sum > 1 ? up / sum : up;
  }
  // … which they are: W.to = [{ end, s, o: metres from it to the place s on the way where that is reached }, …]. A street that crosses or
  // turns off on the way there goes along with it.
  _leads() {
    const top = new Map(), at = new Map(), key = (x, z) => Math.round(x * 2) * 1e7 + Math.round(z * 2);
    const find = (M, x, z) => { let l = null; for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) { const v = M.get(key(x + a * 0.5, z + b * 0.5)); if (v) l = l ? l.concat(v) : v; } return l; };
    for (const v of this.over) {
      if (!v.bridge || !v.pr || v.pr.rel || v.cls === 'motorway' || v.cls === 'rail' || v.cls === 'transit') continue;
      const p = v.pts, S = v.pr.s, L = S[S.length - 1];
      let l = v.s0;
      for (let i = 2; i < p.length; i += 2) l += Math.hypot(p[i] - p[i - 2], p[i + 1] - p[i - 1]);
      if (v.s0 < 0.1) top.set(key(p[0], p[1]), [[p[0], p[1], v.pr.y[0]]]);
      if (l > L - 0.1) top.set(key(p[p.length - 2], p[p.length - 1]), [[p[p.length - 2], p[p.length - 1], v.pr.y[S.length - 1]]]);
    }
    if (!top.size) return;
    const free = this.all.filter((W) => !W.pr && !W.low);
    for (const W of free) for (let k = 0; k < W.n; k++) { const h = key(W.p[k * 2], W.p[k * 2 + 1]), l = at.get(h); if (l) l.push([W, k]); else at.set(h, [[W, k]]); }
    for (const V of free) for (let k = 0; k < 2; k++) {
      if (!(V.cap & (k ? 2 : 1))) continue;
      const e = k ? V.n * 2 - 2 : 0, q = (find(top, V.p[e], V.p[e + 1]) || []).find((t) => Math.abs(t[0] - V.p[e]) + Math.abs(t[1] - V.p[e + 1]) < 0.6);
      if (!q) continue;
      const end = { W: V, k, y: q[2], d: NaN }, seen = new Set(), Q = [[V, k ? V.n - 1 : 0, 0]];
      while (Q.length) {
        let m = 0;
        for (let i = 1; i < Q.length; i++) if (Q[i][2] < Q[m][2]) m = i;
        const [W, f, o] = Q[m];
        Q[m] = Q[Q.length - 1]; Q.pop();
        if (seen.has(W)) continue;
        seen.add(W);
        (W.to || (W.to = [])).push({ end, s: W.cum[f], o });
        for (let i = 0; i < W.n; i++) {
          const d = o + Math.abs(W.cum[i] - W.cum[f]), x = W.p[i * 2], z = W.p[i * 2 + 1];
          if (d < LEAD) for (const [U, g] of find(at, x, z) || []) if (!seen.has(U) && Math.abs(U.p[g * 2] - x) + Math.abs(U.p[g * 2 + 1] - z) < 0.6) Q.push([U, g, d]);
        }
      }
    }
  }
  /** Level of the street in whose footprint (its rim included) a place lies: of the one whose edge is furthest from it. NaN: of none. */
  levelAt(x, z) {
    let best = RIM, y = NaN;
    const all = this.all, B = this._boxes();
    for (let q = 0, o = 0; q < all.length; q++, o += 5) {
      const m = B[o + 4] + RIM;
      if (x < B[o] - m || x > B[o + 1] + m || z < B[o + 2] - m || z > B[o + 3] + m) continue;
      const W = all[q];
      for (let a = 0; a + 1 < W.n; a++) {
        const ax = W.p[a * 2], az = W.p[a * 2 + 1], ex = W.p[a * 2 + 2] - ax, ez = W.p[a * 2 + 3] - az, L = W.cum[a + 1] - W.cum[a];
        if (L < 1e-3) continue;
        let t = ((x - ax) * ex + (z - az) * ez) / (L * L); t = t < 0 ? 0 : t > 1 ? 1 : t;
        const cr = (x - ax) * ez - (z - az) * ex, d = Math.hypot(x - ax - ex * t, z - az - ez * t) - (cr > 0 ? W.l : W.r);
        if (d < best) { best = d; y = this.level(W, W.cum[a] + t * L); }
      }
    }
    return y;
  }
  _dive(W, s) { return Math.min(s + W.d0, W.len - s + W.d1); }
  // is it the last bit before a bridge, where the street keeps to its line and the ground falls away below it (rise)?
  _raised(W, s) {
    if (!this.rise) return false;
    if (!W.e) W.e = new Uint8Array(W.m);
    const i = Math.min(W.m - 1, Math.round(s / DS));
    if (!W.e[i]) { const { x, z } = this._place(W, Math.min(i * DS, W.len)); W.e[i] = this.rise(x, z, -Infinity) > this.demY(x, z) + 0.5 ? 2 : 1; }
    return W.e[i] === 2;
  }

  // How far it is from the ends of the ways, going straight on, to the mouth of a tunnel (d0 beyond the first point, d1 beyond the
  // last; 0 on a street that the map itself puts below the ground; an expressway in an open cutting stays there) and to a bridge
  // (b0, b1)
  _dives() {
    const all = this.all, at = new Map(), key = (x, z) => Math.round(x * 2) * 1e7 + Math.round(z * 2);
    all.forEach((W) => { const e = W.n * 2 - 2; for (const o of [0, e]) { const k = key(W.p[o], W.p[o + 1]); let l = at.get(k); if (!l) at.set(k, l = []); l.push(W, o ? 1 : 0); } });
    const reach = (most, n0, n1, start) => {
      const Q = [];
      // the ways that go on from (x, z) in the direction (dx, dz)
      const on = (x, z, dx, dz, d, open) => {
        if (!(d < most)) return;
        for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) {
          const l = at.get(key(x + a * 0.5, z + b * 0.5));
          if (l) for (let i = 0; i < l.length; i += 2) {
            const W = l[i], e = l[i + 1], p = W.p, k = e ? W.n * 2 - 2 : 0, j = e ? k - 2 : 2;
            if (Math.abs(p[k] - x) > 0.6 || Math.abs(p[k + 1] - z) > 0.6) continue;
            const ex = p[j] - p[k], ez = p[j + 1] - p[k + 1], c = (ex * dx + ez * dz) / ((Math.hypot(ex, ez) || 1) * (Math.hypot(dx, dz) || 1));
            if (c < 0.7 || !(d < W[e ? n1 : n0] - 1e-6)) continue;
            W[e ? n1 : n0] = d;
            if (n0 === 'd0') W.dug = !!open || (W.pr !== null && W.pr.kind >= 5);
            Q.push(W, e);
          }
        }
      };
      start(Q, on);
      for (let q = 0; q < Q.length; q += 2) {
        const W = Q[q], e = Q[q + 1], p = W.p, k = e ? 0 : W.n * 2 - 2, j = e ? 2 : k - 2;
        on(p[k], p[k + 1], p[k] - p[j], p[k + 1] - p[j + 1], W[e ? n1 : n0] + W.len, W.dug);
      }
    };
    reach(DIVE, 'd0', 'd1', (Q, on) => {
      for (const W of all) if (W.rd.layer < 0 && W.rd.cls !== 'motorway') { W.d0 = W.d1 = 0; Q.push(W, 0, W, 1); }
      for (const rd of this.mouths) { const p = rd.pts, e = p.length - 2; on(p[0], p[1], p[0] - p[2], p[1] - p[3], 0); on(p[e], p[e + 1], p[e] - p[e - 2], p[e + 1] - p[e - 1], 0); }
    });
    reach(4 * STEP + 8, 'b0', 'b1', (Q) => { for (const W of all) { if (W.cap & 1) { W.b0 = 0; Q.push(W, 0); } if (W.cap & 2) { W.b1 = 0; Q.push(W, 1); } } });
  }
  // How much a ramp whose own level is y is raised at the place s to that of a street beside it (this.share: 0 … 1, how far it
  // has come there)
  _fill(W, s, y) {
    const f = 1 - smooth((this._dive(W, s) - DIVE0) / (DIVE - DIVE0));
    this.share = 0;
    if (!(f > 0) || W.dug) return 0;                       // (a ramp whose lower end is known to be open is one)
    const { x, z, tx, tz } = this._place(W, s);
    let up = 0, share = 0, most = NaN;
    this._beside(W, x, z, tx, tz, GAP, PAST, (V, at, gap, past) => {
      const d = V.low ? 0 : this._bare(V, at) - y;
      if (!(d > 0.3)) return;
      if (most !== most) {
        // (no higher than the ground rises on either side)
        let a = -Infinity, b = -Infinity;
        for (let e = W.hw + 4; e <= W.hw + BANK; e += 4) { a = Math.max(a, this.demY(x + tz * e, z - tx * e)); b = Math.max(b, this.demY(x - tz * e, z + tx * e)); }
        most = Math.max(0, Math.min(a, b) + 0.3 - y);
      }
      const g = f * smooth((d - 0.3) / 0.6) * (1 - smooth((Math.max(0, gap) - GAP0) / (GAP - GAP0))) * (1 - smooth(past / PAST)), v = Math.min(d, most);
      up = Math.max(up, g * v); share = Math.max(share, g * smooth(v / 0.5));
    });
    this.share = share;
    return up;
  }

  // positions of the raster: those of the cells they belong to, so that every cell means the same places
  _frame() {
    const F = this.F, n = F + 2 * RING + 1, X = this.X = new Float64Array(n), Z = this.Z = new Float64Array(n), c = this.box = this.rect(this.gx, this.gy), w = this.rect(this.gx - 1, this.gy), e = this.rect(this.gx + 1, this.gy), o = this.rect(this.gx, this.gy - 1), s = this.rect(this.gx, this.gy + 1);
    const put = (T, lo, hi, a, b, f, g) => { for (let k = 0; k < n; k++) { const u = k - RING; const [p, q, v] = u < 0 ? [a, b, u + F] : u > F ? [f, g, u - F] : [lo, hi, u]; T[k] = p + (q - p) * (v / F); } };
    put(X, c.x0, c.x1, w.x0, w.x1, e.x0, e.x1); put(Z, c.z0, c.z1, o.z0, o.z1, s.z0, s.z1);
    this.side = Math.max((c.x1 - c.x0) / F, (c.z1 - c.z0) / F);          // of the smallest block (m)
    scratch(n);
  }
  // For the points of the raster (every step-th one, of those only the marked ones): which way decides, and where on it.
  // (The rim is as wide as it has to be: a street's edge then lies on triangles with all their corners at its level, given the
  // right diagonals.)
  * _trace(step, marked) {
    const { box, F } = this, n = A, ux = F / (box.x1 - box.x0), uz = F / (box.z1 - box.z0);
    if (marked) for (let j = 0; j < n; j++) { const o = j * n; let a = 0, b = n - 1; while (a <= b && !ND[o + a]) a++; while (b >= a && !ND[o + b]) b--; NLO[j] = a; NHI[j] = b; }      // (of every row the part with marks)
    for (let w = 0; w < this.list.length; w++) {
      const W = this.list[w], R = Math.max(W.l, W.r) + REACH;
      if (due()) yield;
      for (let s = 0; s + 1 < W.n; s++) this._strip(w, W, s, R, step, marked, n, ux, uz);
    }
  }
  // … of one straight piece of a way (a plain function: the engine makes the loop fast, which it does not inside a generator)
  _strip(w, W, s, R, step, marked, n, ux, uz) {
    const { X, Z, box } = this, p = W.p;
    const ax = p[s * 2], az = p[s * 2 + 1], bx = p[s * 2 + 2], bz = p[s * 2 + 3], dx = bx - ax, dz = bz - az, L2 = dx * dx + dz * dz;
    if (L2 < 1e-6) return;
    const far = R + RIM + 1, xe = X[n - 1], ze = Z[n - 1];      // (no point of the raster is near this piece)
    if ((ax < bx ? bx : ax) + far < X[0] || (ax < bx ? ax : bx) - far > xe || (az < bz ? bz : az) + far < Z[0] || (az < bz ? az : bz) - far > ze) return;
    const L = Math.sqrt(L2), tx = dx / L, tz = dz / L, rim = this.side * Math.max(Math.abs(tx), Math.abs(tz)) + 0.02, end0 = s === 0 && (W.cap & 1), end1 = s + 2 === W.n && (W.cap & 2);
    const far0 = W.cum[s] + W.b0 + RIM, far1 = W.len - W.cum[s + 1] + W.b1 + RIM;       // (no footprint goes on beyond the end of a bridge, whichever piece of the street it belongs to)
    const high = W.pr !== null && W.rd.cls === 'motorway' && (this.level(W, W.cum[s]) - this._centre(W, W.cum[s]) > 1.2 || this.level(W, W.cum[s + 1]) - this._centre(W, W.cum[s + 1]) > 1.2);
    const lim = (v) => (v < 0 ? 0 : v > n - 1 ? n - 1 : v), up = (v) => Math.ceil(v / step) * step;
    const i0 = up(lim(Math.floor((Math.min(ax, bx) - R - box.x0) * ux) + RING)), i1 = lim(Math.ceil((Math.max(ax, bx) + R - box.x0) * ux) + RING);
    const j0 = up(lim(Math.floor((Math.min(az, bz) - R - box.z0) * uz) + RING)), j1 = lim(Math.ceil((Math.max(az, bz) + R - box.z0) * uz) + RING);
    for (let j = j0; j <= j1; j += step) {
      const z = Z[j], qz0 = z - az;
      for (let i = marked && i0 < NLO[j] ? NLO[j] : i0, e = marked && i1 > NHI[j] ? NHI[j] : i1; i <= e; i += step) {
        const k = j * n + i;
        if (marked && !ND[k]) continue;
        const qx0 = X[i] - ax, cr = qx0 * tz - qz0 * tx, side = cr > 0 ? cr - W.l : -cr - W.r;
        if (side > REACH) continue;
        let t = (qx0 * tx + qz0 * tz) / L, past = 0, d = side;
        if (-t * L > far0 || (t - 1) * L > far1) continue;
        if (t < 0) { if (end0) past = -t * L; else d = Math.sqrt(qx0 * qx0 + qz0 * qz0) - (cr > 0 ? W.l : W.r); t = 0; }
        else if (t > 1) { if (end1) past = (t - 1) * L; else { const ex = X[i] - bx, ez = z - bz; d = Math.sqrt(ex * ex + ez * ez) - (cr > 0 ? W.l : W.r); } t = 1; }
        if (d > REACH || past > RIM) continue;
        const at = W.cum[s] + t * L, last = (W.cap & 1 && at < rim) || (W.cap & 2 && W.len - at < rim);
        let r = OPEN, c = 0;
        // (the carriageway of a low street whose height is known is as good as that of any other: the data decides, see c. Not the last
        // metres of an expressway's ramp that comes down between the lanes of a street: that street goes on at its own level)
        if (last && d <= 0 && !high) r = END;                    // (the ground reaches up to a bridge at its level, and a step below it:
        else if (past > 0) d = Math.max(d, 0) + past;            // that, and the approach built up to a bridge, go before the pavement of what passes below)
        if (r === OPEN && d <= rim) r = ((W.pr ? W.low && (d > 0 || Math.abs(cr) > W.hw || high) : W.low || this._dive(W, at) < DIVE) ? LOW : ROAD) + (past > 0 || this._raised(W, at) ? 0 : d > 0 ? 2 : Math.abs(cr) > W.hw ? 1 : 0);
        // (of two streets the one from whose middle no retaining wall stands in the way comes first)
        let free = false;
        if (WI[k] >= 0 && WI[k] !== w && r < OPEN && RK[k] < OPEN && this.walls && this.walls.hot(X[i], z)) {
          const V = this.list[WI[k]], q = this._place(V, SS[k]), mine = this.walls.between(ax + dx * t, az + dz * t, X[i], z);
          if (mine !== this.walls.between(q.x, q.z, X[i], z)) { if (mine) continue; free = true; }
        }
        if (!free && WI[k] >= 0 && r > RK[k]) continue;
        if (r > END && r < OPEN) c = Math.max(0, Math.abs(this.demY(X[i], z) - this.level(W, at)) - CLOSE);
        if (!free && WI[k] >= 0 && r === RK[k]) {
          if (c > CO[k] || (c === CO[k] && d > DF[k])) continue;
          if (c === CO[k] && d === DF[k] && !this._before(W, s, t, this.list[WI[k]], SG[k], SS[k])) continue;
        }
        WI[k] = w; SG[k] = s; SS[k] = at; DF[k] = d; RK[k] = r; CO[k] = c;
      }
    }
  }
  // two places on ways that are equally near: which comes first (the same whichever cell asks)
  _before(W, s, t, V, g, at) {
    const p = W.p, q = V.p, L = V.cum[g + 1] - V.cum[g] || 1, u = (at - V.cum[g]) / L;
    const a = [p[s * 2] + (p[s * 2 + 2] - p[s * 2]) * t, p[s * 2 + 1] + (p[s * 2 + 3] - p[s * 2 + 1]) * t, p[s * 2 + 2] - p[s * 2], p[s * 2 + 3] - p[s * 2 + 1]];
    const b = [q[g * 2] + (q[g * 2 + 2] - q[g * 2]) * u, q[g * 2 + 1] + (q[g * 2 + 3] - q[g * 2 + 1]) * u, q[g * 2 + 2] - q[g * 2], q[g * 2 + 3] - q[g * 2 + 1]];
    for (let i = 0; i < 4; i++) if (Math.abs(a[i] - b[i]) > 1e-7) return a[i] < b[i];
    return false;
  }
  // the plain ground at a point of the raster …
  _raw(k) {
    let v = RW[k];
    if (v !== v) {
      v = nodeBetween(this.win, this.gx * this.P + (k % A - RING) * PXMIN / FINE, this.gy * this.P + (Math.floor(k / A) - RING) * PXMIN / FINE, NODE_WINDOW) * (this.win.vscale === undefined ? 1 : this.win.vscale);
      if (this.walls) v = this.walls.node(this.X[k % A], this.Z[Math.floor(k / A)], v);
      RW[k] = v;
    }
    return v;
  }
  // (a retaining wall between the point k and the edge of the street it goes with; in its footprint: its middle line. That is the abutment
  // at the end of a bridge, or the wall between two carriageways)
  _behind(W, k) {
    const x = this.X[k % A], z = this.Z[Math.floor(k / A)];
    if (!this.walls.hot(x, z)) return false;
    const q = this._place(W, SS[k]), dx = x - q.x, dz = z - q.z, l = Math.sqrt(dx * dx + dz * dz) || 1, e = DF[k] > 0 ? Math.max(0, l - DF[k] - 0.3) / l : 0;
    return this.walls.between(q.x + dx * e, q.z + dz * e, x, z);
  }
  // … and the ground with its streets
  _ground(k) {
    let v = GV[k];
    if (v === v) return v;
    const w = WI[k];
    if (w < 0) return GV[k] = this._raw(k);
    const W = this.list[w], y = this.level(W, SS[k]);
    if (this.walls && this._behind(W, k)) v = this._raw(k);
    else if (RK[k] < OPEN) v = y;
    else {
      const r = this._raw(k), i = Math.min(W.m - 1, Math.round(SS[k] / DS)), e = 1 - smooth((DF[k] - EVEN) / BLEND), b = 1 - Math.max(0, DF[k] - this.side) / SLOPE;
      v = r + (y - r) * Math.max(b, e * Math.max(W.f[i], 1 - smooth((Math.abs(y - r) - NEAR) / (FAR - NEAR))));
    }
    return GV[k] = v;
  }

  // Would a block of z units at the point k tilt a street, or the ground beside it miss what it should be? All points of the
  // raster are looked at in the small blocks that ask for it (ND), of the others the corners.
  _parts(k, z) {
    const n = A, h00 = this._ground(k), h10 = this._ground(k + z), h01 = this._ground(k + z * n), h11 = this._ground(k + z * n + z), t = diagonal(h00, h10, h01, h11);
    const off = (i, j) => {
      const q = k + j * n + i;
      if (WI[q] < 0 || DF[q] > BESIDE) return false;
      const u = i / z, v = j / z, h = t ? (u + v <= 1 ? h00 + u * (h10 - h00) + v * (h01 - h00) : h11 + (1 - u) * (h01 - h11) + (1 - v) * (h10 - h11)) : u >= v ? h00 + u * (h10 - h00) + v * (h11 - h10) : h00 + v * (h01 - h00) + u * (h11 - h01);
      return Math.abs(h - this._ground(q)) > (DF[q] <= 0 ? TILT : MISS);
    };
    if (z < FINE) { for (let j = 0; j <= z; j++) for (let i = 0; i <= z; i++) if (off(i, j)) return true; return false; }
    for (let b = 0; b < z; b += FINE) for (let a = 0; a < z; a += FINE) {
      const step = ND[k + b * n + a] & CLOSE_UP ? 1 : FINE;
      for (let j = 0; j <= FINE; j += step) for (let i = 0; i <= FINE; i += step) if (off(a + i, b + j)) return true;
    }
    return false;
  }
  /** See latticeSteps(): the block division of the cell with the small blocks at the edges of streets divided further. */
  * divide(maps, marks) {
    this._frame();
    yield* this._trace(FINE, false);
    const F = this.F, NB = F / FINE, n = A, blocks = [], own = new Uint8Array(F * F), eb = [0, 1, 2, 3].map(() => new Uint8Array(F));
    let any = false;
    // (a, b: units from the cell's north-west corner; e: −1 for the cell itself, else on the far side of which border)
    const at = (a, b) => (b + RING) * n + a + RING;
    const put = (a, b, z, e) => {
      if (e < 0) { for (let j = b; j < b + z; j++) own.fill(z, j * F + a, j * F + a + z); } else for (let i = 0, p = e & 1 ? b : a; i < z; i++) eb[e][p + i] = z;
    };
    const four = (a, b, z, e, f) => {
      const h = z >> 1;
      for (let q = 0; q < 4; q++) {
        const u = q & 1, v = q >> 1;
        if (e < 0 || (e === 0 ? v : e === 1 ? !u : e === 2 ? !v : u)) f(a + u * h, b + v * h, h, e);      // (of a neighbour only what lies along the border)
      }
    };
    // may a street and the ground beside it part between the four corners of a small block? Then it is looked at more closely
    const look = (k) => {
      let near = false, apart = 0, lo = Infinity, hi = -Infinity;
      for (let q = 0; q < 4; q++) {
        const c = k + (q & 1) * FINE + (q >> 1) * FINE * n;
        if (WI[c] < 0) continue;
        const y = this.level(this.list[WI[c]], SS[c]);
        if (DF[c] < 11.5) near = true;
        apart = Math.max(apart, Math.abs(this._raw(c) - y));
        if (y < lo) lo = y; if (y > hi) hi = y;
      }
      if (!near || (apart < TILT && hi - lo < 1)) return false;
      for (let j = 0; j <= FINE; j++) for (let i = 0; i <= FINE; i++) ND[k + j * n + i] |= 1;
      ND[k] |= CLOSE_UP;
      return true;
    };
    const coarse = (a, b, z, e) => {
      const k = at(a, b);
      if (z === FINE && marks && marks[e + 1] && marks[e + 1][((b + F) % F) / FINE * NB + ((a + F) % F) / FINE]) { put(a, b, z, e); return; }
      let close = false;
      if (z <= RING) {
        for (let j = 0; j < z; j += FINE) for (let i = 0; i < z; i += FINE) if (look(k + j * n + i)) close = true;
        if (close) { blocks.push(a, b, z, e); return; }
        if (z > FINE && this._parts(k, z)) { any = true; four(a, b, z, e, coarse); return; }
      }
      put(a, b, z, e);
    };
    for (let j = 0; j < NB; j++) for (let i = 0; i < NB; i++) {
      const z = maps[0][j * NB + i];
      if ((i & (z - 1)) || (j & (z - 1))) continue;
      if (due()) yield;
      coarse(i * FINE, j * FINE, z * FINE, -1);
    }
    for (let e = 0; e < 4; e++) for (let p = 0; p < NB;) {
      if (due()) yield;
      const z = maps[e + 1][e === 0 ? (NB - 1) * NB + p : e === 1 ? p * NB : e === 2 ? p : p * NB + NB - 1], o = p * FINE, w = z * FINE;
      if (e & 1) coarse(e === 1 ? F : -w, o, w, e); else coarse(o, e === 2 ? F : -w, w, e);
      p += z;
    }
    if (blocks.length) {
      yield* this._trace(1, true);
      // (the quarters of a large block queue up behind the others: no step gets long)
      const later = (a, b, z, e) => { blocks.push(a, b, z, e); };
      const fine = (a, b, z, e) => { if (z > 1 && this._parts(at(a, b), z)) { any = true; four(a, b, z, e, z > FINE ? later : fine); } else put(a, b, z, e); };
      for (let i = 0; i < blocks.length; i += 4) { if (due()) yield; fine(blocks[i], blocks[i + 1], blocks[i + 2], blocks[i + 3]); }
    }
    return any ? { own, eb } : null;
  }
  /** Does the node (i, j) of the lattice of n blocks lie in a street, or on the rim around it? */
  holds(i, j, n) { const q = this.F / n, k = (j * q + RING) * A + i * q + RING; return WI[k] >= 0 && RK[k] < OPEN; }
  /** See latticeSteps(): gives the independent nodes their height. */
  * adjust(lat) {
    const N1 = lat.n + 1, q = this.F / lat.n, h = lat.h, free = lat.free;
    const row = (j) => { for (let i = 0; i < N1; i++) { const k = j * N1 + i; if (free[k]) h[k] = this._ground((j * q + RING) * A + i * q + RING); } };
    for (let j = 0; j < N1; j++) { if ((j & 7) === 0 && due()) yield; row(j); }
  }
}
/** Nothing is being built: the raster is given back. */
export function restStreets() { A = 0; WI = SG = SS = DF = RK = CO = RW = GV = ND = NLO = NHI = null; }
