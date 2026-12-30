// Open water: its level, the ground beside it, and the height of the bridges that cross it.
//
// The map (js/tileworker.js) says where rivers, canals, moats, ponds, lakes and the sea are, the elevation data
// (js/terrain.js) how high the ground is. The laser surveys behind that data hold nothing on water; those pixels are
// filled from the lowest shore next to them, and a quay wall shows as a ramp of one or two pixels (4 … 8 m). This module
// puts the two together:
//
//   level    height of the water surface. Rivers and canals slope: their level is read off the shore every 40 m of the
//            outline and laid as a smooth surface through those points. Still water has one level per basin. Tidal water
//            lies at mean sea level (T.P. 0). A mountain stream follows the lowest ground across its line. At the border of
//            a map tile the level is a pure function of the place, so the two halves of a river meet; where two waters of
//            different height touch, the step between them gets a face.
//   banks    for every point of a shore the height of the bank and whether it is a wall. Along an urban river the ground
//            is level right up to the revetment, so the ramp in the data is lifted to the height it leads up to; a
//            natural shore, the grass slope of a moat or a lake's edge keeps its slope.
//   ground   the elevation pixels of a cell with those banks put in ("cooked"). Over the water next to a shore the bank
//            height goes on, so the ground surface made from the pixels (js/lattice.js) stays level up to the edge.
//            Every pixel is worked out by the cell that owns it, from the map tile of that cell: all others ask it.
//   lines    waterways the map only has as a line get the width of the channel the elevation data shows.
//   decks    a bridge, and any other way that crosses water, is stretched straight from bank to bank. Its height is that
//            of a string pulled taut over the ground between its ends (SPAN m of it at a time, so a viaduct several
//            kilometres long does not take off from one hill to the next).
//
// All of it is a pure function of the map tiles and the elevation data, worked out when a cell needs it and kept with the
// tile. Nothing that rests on elevation data still missing is kept: `final` tells.
//
// The tables come from the tile worker (data.water), as flat arrays:
//   body [cls, moat (1; 2: a basin), mean width, first key, keys, x0, z0, x1, z1, group, area, map id]   cls 0 river or canal, 1 still
//        water, 2 sea, 3 swimming pool, 4 waterway mapped as a line
//   key  [x, z, ref]  points on the outlines for the level; ref ≥ 0: the level of that body
//   run  [offset, n, body, closed, x0, z0, x1, z1]   real shores, water on the right-hand side
//   touch [body, body]   mapped waters that touch and need not lie at one level
//   line [offset, n, body, half width, offset in lim, x0, z0, x1, z1];  lim [room, kind] left and right of every point
//   deck [offset, n, node a, node b, half width, sidewalk, side, kind, class, wet offset, count, crossing offset, count]
//   wet  arc lengths [from, to] of a deck over water;  over: arc lengths where ways on the ground cross it
//   node [x, z, type, land, component]  type 0 a single deck ends there, 1 decks join, 2 on the border of the map tile
//   lead [offset, count] of every node: points [x, z] (way) every 4 m along the street that leads up to a deck's end
//   cross [x, z, deck, arc length, deck, arc length]  where a railway track (first) and a way meet and one of them is a
//        bridge (deck −1: that one is not);  cond: numbers of such places, listed by the fences that depend on them
import { CONFIG } from './config.js?v=12';
import { BANK } from './lattice.js?v=12';
import { due } from './step.js?v=12';
import { SLAB } from './tracks.js?v=12';
import { deckAt, arcAt, profileY, flowAt } from './levels.js?v=12';
import { rectDist, sq } from './grid.js?v=12';

const WS = CONFIG.WORLD_SCALE, K = CONFIG.CELLS, KEYM = 1048576;
const BODY = 12, RUN = 8, LINE = 9, DECK = 13, NODE = 5;
export const RIVER = 0, STILL = 1, SEA = 2, POOL = 3, LINEW = 4;
const Q_FULL = 3, FIN = 2147483647;
const RFLOW = 100 * WS, RSTILL = 300 * WS;   // how far the shore is followed for the level of flowing and of still water (m)
const M = 4;                  // a cell's pixels are worked out this many pixels beyond its border (for its block division)
const BAND = 18 * WS;         // the ground is looked after this far from a shore (m)
const WETPX = 7 * WS;         // water pixels nearer to the shore than this count as ground when the cell is divided into blocks
const EBB = -1.3, FLOOD = 0.6;  // the tidal waters were surveyed between these heights (T.P., m) …
const QUAY = 4;                 // … and no quay beside them is higher than this
const FREEBOARD = 0.3;        // the lowest a bank stands above the water (m)
const STEP = 3 * WS;          // spacing of the bank profiles along a shore
const EASE = 9 * WS;          // on a slope the edge of the bank is evened out; the ground follows over this distance, as far as it lies near the height of the edge
const WIDE = 60 * WS;         // rivers wider than this have a flood plain rather than walls
const FALL = 24 * WS;         // the level of a mountain stream is evened out over this distance along it, either way
const DUG = 1.2;              // banks this high (m) make a channel of it
const REACHW = 15 * WS;       // widest half of a channel fitted to a waterway mapped as a line
const HILLW = 3;              // in the hills nothing higher than this (m) counts as a wall: it is the slope itself
const SIDEW = 5 * WS;         // there the banks of a stream slope, over at most this width on either side (m)
const PART = 8;              // fields of a part of a pond: [body, map id, x0, z0, x1, z1, area, borders of the map tile it reaches (1 west, 2 east, 4 north, 8 south)]
const SPRING = 20 * WS;       // a stream that begins in the open widens over this length (m)
const SPAN = 400 * WS;        // a deck is stretched over this length at most
const DS = 4 * WS;            // spacing of the ground samples under a deck
const RAISED = 0.15;          // a deck this far above the ground has left it
const RISE = 0.12;            // steepest a deck climbs to a point that the ground lifts
const PATH = 7;               // class of a footway in the deck table (js/tileworker.js: CLS)
const MATE = 7 * WS;          // how far the deck of a footway may be moved to join that of the street beside it
const APPROACH = 12;          // the last metres of a street before a bridge: the data may show the edge of a quay or a cutting there as a ramp …
const MINFALL = 0.8;          // … if they fall this much below the line on which the street comes (m)
const MINGAP = 1, HEADROOM = 2.2;   // a dry dip shallower than this is not bridged; from a street to the top of the deck of a street above it (of a railway: js/tracks.js)

/** All the water of the world: one TileWater per decoded map tile. */
export class Hydro {
  constructor(world) {
    this.w = world;
    this.levels = new Map();     // map tile → levels found so far; they outlive the decoded tile, so cells built later agree with the ones that stand
    this.serial = 0;             // counts the elevation and map tiles that arrived: results marked "not final" are worked out again after that
    this.stats = { cooks: 0, cookMs: 0, decks: 0, deckMs: 0, levelMs: 0, levels: 0 };
    this.forget();
  }
  get terrain() { return this.w.G && this.w.G.terrain; }
  /** The water of a decoded map tile (null while the tile is not there). */
  of(tile) {
    if (!tile || tile.state !== 'ready' || !tile.data || !tile.data.water) return null;
    return tile.hydro || (tile.hydro = new TileWater(this, tile));
  }
  /** Profile i of a map tile, if it holds elevations: { s, y, kind (js/structlevels.js), open (js/waysplit.js) }, else null. (One object for all who ask.) */
  profileOf(tile, i) {
    const w = tile.data.water;
    if (!(i >= 0) || !w.pfi || w.pfi[i * 5 + 2] !== 1) return null;
    const L = tile.profs || (tile.profs = []);
    return L[i] || (L[i] = profileIn(w, i));
  }
  at(tx, ty) { return this.of(this.w._tiles.get(tx * KEYM + ty)); }
  /** Elevation pixels of a cell with the banks put in, or null where the plain data holds: { d, v, e, full } (P + 2M)² */
  cook(gx, gy) {
    const L = this.last;      // (nearly always the cell asked for the time before; forget() when a map tile goes)
    if (L.gx === gx && L.gy === gy && L.serial === this.serial) return L.c;
    const tx = Math.floor(gx / K), ty = Math.floor(gy / K), tw = this.at(tx, ty), c = tw ? tw.cook(gx - tx * K, gy - ty * K) : null;
    L.gx = gx; L.gy = gy; L.serial = this.serial; L.c = c;
    return c;
  }
  forget() { this.last = { gx: NaN, gy: NaN, serial: NaN, c: null }; }
  /** Ground height (world y) at a place, banks included: the same for everyone who asks. */
  groundAt(x, z) {
    const t = this.terrain, P = t.pixelsPerCell(K), u = t._u(x, z), v = t._v(x, z), i = Math.floor(u), j = Math.floor(v);
    if (!t._tile(i >> 8, j >> 8)) return t.heightAt(x, z);
    const c0 = this.cook(Math.floor(i / P), Math.floor(j / P)), same = i % P !== P - 1 && j % P !== P - 1;
    if (same && !c0) return t.heightAt(x, z);
    const fu = u - i, fv = v - j;
    let s = 0;
    if (same) {
      const N = P + 2 * M, d = c0.d, k = (j - Math.floor(j / P) * P + M) * N + i - Math.floor(i / P) * P + M;
      s += d[k] * (1 - fu) * (1 - fv); s += d[k + 1] * fu * (1 - fv); s += d[k + N] * (1 - fu) * fv; s += d[k + N + 1] * fu * fv;
      return s === s ? s * t.vs : t.heightAt(x, z);
    }
    for (let q = 0; q < 4; q++) {
      const a = i + (q & 1), b = j + (q >> 1), gx = Math.floor(a / P), gy = Math.floor(b / P), ck = this.cook(gx, gy);
      let h = ck ? ck.d[(b - gy * P + M) * (P + 2 * M) + a - gx * P + M] : t._pix(a, b);
      if (h !== h) return t.heightAt(x, z);
      s += h * ((q & 1) ? fu : 1 - fu) * ((q >> 1) ? fv : 1 - fv);
    }
    return s * t.vs;
  }
  /** … and whether that is its last word: nothing it rests on is still missing. */
  finalAt(x, z) {
    const t = this.terrain, P = t.pixelsPerCell(K);
    if (t.qualityAt(x, z) < Q_FULL) return false;
    const c = this.cook(Math.floor(t._u(x, z) / P), Math.floor(t._v(x, z) / P));
    return !c || c.full;
  }
}

const PR = { T: 0, D: 0, wall: false, ok: true, E: 0, G: 0, dam: false };
const HP = new Float64Array(40), HV = new Uint8Array(40);

// heights along a way as js/tileworker.js sends them
function profileIn(w, i) {
  const o = w.pfi[i * 5], n = w.pfi[i * 5 + 1], s = new Float64Array(n), y = new Float64Array(n);
  for (let k = 0; k < n; k++) { s[k] = w.pf[o + k * 2]; y[k] = w.pf[o + k * 2 + 1]; }
  const tails = [];
  for (let k = 0; k < w.tl.length; k += 8) if (w.tl[k] === i) tails.push(w.tl.subarray(k + 1, k + 8));
  return { s, y, tails, rel: w.pfi[i * 5 + 2] === 2, kind: w.pfi[i * 5 + 3], open: w.pfi[i * 5 + 4] };
}

class TileWater {
  constructor(hydro, tile) {
    const d = tile.data, w = d.water;
    this.h = hydro; this.tile = tile; this.t = hydro.terrain; this.data = d; this.w = w; this.C = d.coords;
    this.tx = tile.tx; this.ty = tile.ty; this.x0 = d.xb[0]; this.x1 = d.xb[K]; this.z0 = d.zb[0]; this.z1 = d.zb[K];
    this.nb = w.body.length / BODY; this.nr = w.run.length / RUN; this.nl = w.line.length / LINE; this.nd = w.deck.length / DECK; this.nn = w.node.length / NODE;
    this.rural = !!w.rural;
    let L = hydro.levels.get(tile.key);
    if (!L) {
      const nk = w.key.length / 3;
      if (hydro.levels.size > 400) for (const k of hydro.levels.keys()) { if (hydro.levels.size <= 300) break; if (!hydro.w._tiles.has(k)) hydro.levels.delete(k); }
      // (kst, bst: FIN = the value is final, otherwise the serial it was worked out at; still: the still waters that reach the
      // border of the map tile, for their other parts on the next one: PART)
      hydro.levels.set(tile.key, L = { key: new Float32Array(nk).fill(NaN), kst: new Int32Array(nk).fill(-1), body: new Float32Array(this.nb).fill(NaN), bst: new Int32Array(this.nb).fill(-1), edge: new Map(), step: new Map(), still: [] });
      for (let b = 0, B = w.body, E = 0.5; b < this.nb; b++) {
        const o = b * BODY, on = (B[o + 5] <= this.x0 + E ? 1 : 0) | (B[o + 7] >= this.x1 - E ? 2 : 0) | (B[o + 6] <= this.z0 + E ? 4 : 0) | (B[o + 8] >= this.z1 - E ? 8 : 0);
        if (B[o] === STILL && B[o + 11] && on) L.still.push(b, B[o + 11], B[o + 5], B[o + 6], B[o + 7], B[o + 8], B[o + 10], on);
      }
    }
    this.L = L;
    this.open = false;                               // set whenever a level was asked for that is not final yet
    this.groups = null;                              // flowing group → its key indices
    this.cooks = new Array(K * K);                   // undefined: not worked out yet; null: nothing to do there
    this.shores = new Array(this.nr);                // resampled shore runs with their bank profiles
    this.fits = new Array(this.nl);                  // fitted channels
    this.prof = new Array(this.nd);
    this.ends = null; this.comps = null;
  }
  cls(b) { return this.w.body[b * BODY]; }
  moat(b) { return this.w.body[b * BODY + 1] === 1; }
  width(b) { return this.w.body[b * BODY + 2]; }

  // ------------------------------------------------------------------------------------------------ levels
  // all elevation data within r of a place is there and final
  _final(x, z, r) {
    const t = this.t;
    return r ? t.qualityAt(x - r, z - r) >= Q_FULL && t.qualityAt(x + r, z - r) >= Q_FULL && t.qualityAt(x - r, z + r) >= Q_FULL && t.qualityAt(x + r, z + r) >= Q_FULL : t.qualityAt(x, z) >= Q_FULL;
  }
  // level at a place, straight from the elevation data (NaN: no data there yet); this.reach: how far around it was looked for
  _read(x, z, c, radius, far) {
    const t0 = performance.now(), tide = (o) => o.method === 'shore' && o.level >= EBB && o.level <= FLOOD;
    let o = this.t.waterAt(x, z, { radius }), sea = c === RIVER && (o.tidal || tide(o));
    this.reach = radius;
    // On a wide river the shore within reach may be nothing but the top of a high quay, or out of reach altogether: a longer
    // stretch of it tells whether the tide comes up to here.
    if (c === RIVER && !sea && radius < RSTILL && (o.method === 'none' || (o.method === 'shore' && o.level > EBB && o.level < QUAY))) {
      let f = this.t.waterAt(x, z, { radius: RSTILL });
      this.reach = RSTILL;
      if (f.method === 'none' && far) f = this.t.waterAt(x, z, { radius: this.reach = 3 * RSTILL });
      sea = f.tidal || tide(f);
      if (o.method === 'none') o = f;
    }
    this.h.stats.levelMs += performance.now() - t0; this.h.stats.levels++;
    if (sea) return 0;
    if (o.method === 'none') return NaN;
    return c === LINEW && o.method === 'ground' ? o.level - 0.3 : o.level;   // (a channel too narrow for the data: its bed lies a little below the lowest pixel)
  }
  _key(k, b) {
    const L = this.L, st = L.kst[k];
    if (st === FIN) return L.key[k];
    if (st === this.h.serial) { this.open = true; return L.key[k]; }
    const w = this.w.key, x = w[k * 3], z = w[k * 3 + 1], ref = w[k * 3 + 2], c = this.cls(b);
    if (ref >= 0 && this.cls(ref) !== STILL) { L.kst[k] = FIN; return (L.key[k] = this.cls(ref) === SEA ? 0 : NaN); }
    if (ref >= 0) {
      const had = this.open;
      this.open = false;
      const y = this.still(ref);
      L.key[k] = y; L.kst[k] = this.open ? this.h.serial : FIN; this.open = this.open || had;
      return y;
    }
    const R = c === STILL ? RSTILL : RFLOW, y = this._read(x, z, c, R);
    L.key[k] = y;
    if (this._final(x, z, this.reach)) L.kst[k] = FIN; else { L.kst[k] = this.h.serial; this.open = true; }
    return y;
  }
  /** The one level of a pond, lake, moat, dock or pool. (x, z): a place on its shore, asked where no level point has data. own: whatever its other parts say. */
  still(b, x, z, own) {
    const L = this.L, st = L.bst[b];
    if (st === FIN) return L.body[b];
    if (st === this.h.serial) { this.open = true; return L.body[b]; }
    const B = this.w.body, W = this.w.key, o = b * BODY, c = B[o], k0 = B[o + 3], n = B[o + 4], t = this.t;
    let y, final = true;
    if (c === POOL) {
      let lo = Infinity;
      for (let k = k0; k < k0 + n; k++) { const x = W[k * 3], z = W[k * 3 + 1]; lo = Math.min(lo, t.heightAt(x, z)); if (!this._final(x, z)) final = false; }
      y = lo - 0.25;
    } else {
      // the other part of a lake on the next map tile may have its level already
      y = own ? NaN : this._adopt(b);
      if (y !== y) {
        const v = [], had = this.open;
        final = false;
        for (let k = k0; k < k0 + n; k++) { const l = this._key(k, b); if (l === l) { v.push(l); if (L.kst[k] === FIN) final = true; } }
        this.open = had;                                                    // (one final reading is enough for a level surface)
        if (!final && x !== undefined) { const l = this._read(x, z, STILL, RSTILL); if (l === l) { v.length = 0; v.push(l); final = this._final(x, z, RSTILL); } }
        v.sort((p, q) => p - q);
        if (x !== undefined && final && v[v.length - 1] - v[0] > 2) {      // (two basins, one of them hardly in sight yet: the one asked for)
          let e = Infinity, l0 = 0;
          for (let k = k0; k < k0 + n; k++) { const l = this._key(k, b), f = (W[k * 3] - x) ** 2 + (W[k * 3 + 1] - z) ** 2; if (l === l && f < e) { e = f; l0 = l; } }
          this.open = had;
          const near = v.filter((l) => Math.abs(l - l0) < 1.5);
          if (near.length >= 3 && near[0] > v[0] + 1.5 && near.length > v.length / 2) { v.length = 0; v.push(...near); }
        }
        y = v.length ? v[Math.floor(0.1 * (v.length - 1) + 0.5)] : t.heightAt(W[k0 * 3], W[k0 * 3 + 1]) - 0.5;
        // docks and harbour basins are open to the sea
        if (B[o + 1] !== 1 && B[o + 10] > 30000 * WS * WS && y >= -1 && y <= 0.6) y = 0;
        // one basin mapped as two areas: the largest of those that touch has its own level, the others take it
        const U = this.w.touch, more = (p, q) => B[p * BODY + 10] - B[q * BODY + 10] || q - p, T = [];
        for (let q = 0; q < U.length; q += 2) { const e = U[q] === b ? U[q + 1] : U[q + 1] === b ? U[q] : -1; if (e >= 0 && B[e * BODY] === STILL && more(e, b) > 0) T.push(e); }
        for (const e of T.sort((p, q) => more(q, p))) { const l = this.still(e); if (L.bst[e] !== FIN) final = false; if (Math.abs(l - y) < 0.3) { y = l; break; } }
      }
    }
    L.body[b] = y;
    if (final) L.bst[b] = FIN; else { L.bst[b] = this.h.serial; this.open = true; }
    return y;
  }
  /**
   * Two basins the map shows as one (外濠 at 市ヶ谷: the moat steps down 7 m under the bridge): the levels read along the
   * shore fall into two groups that lie apart. { x, z, nx, nz, lo, hi }: the line between them, the higher one on the
   * side of the normal; null for every other body.
   */
  step(b) {
    const S = this.L.step, had = S.get(b), wide = this.open;
    if (had && (had.final || had.serial === this.h.serial)) { if (!had.final) this.open = true; return had.r; }
    const B = this.w.body, W = this.w.key, o = b * BODY, k0 = B[o + 3], v = [];
    let all = true;
    if (B[o + 10] >= 2000 * WS * WS && B[o + 4] >= 8) for (let k = k0; k < k0 + B[o + 4]; k++) {
      const x = W[k * 3], z = W[k * 3 + 1], l = this._key(k, b);
      if (l === l && this.L.kst[k] === FIN) v.push([l, x, z]); else all = false;
    }
    this.open = wide || !all;
    v.sort((p, q) => p[0] - q[0]);
    const n = v.length;
    let g = 0, gi = 0, r = null;
    for (let i = 1; i < n; i++) if (v[i][0] - v[i - 1][0] > g) { g = v[i][0] - v[i - 1][0]; gi = i; }
    if (g > 2 && gi >= Math.max(3, n * 0.2) && n - gi >= Math.max(3, n * 0.2)) {
      let d = Infinity, p = null, apart = true;
      for (let i = 0; i < n && apart; i++) {
        let e = Infinity, c = -1;
        for (let j = 0; j < n; j++) if (j !== i) { const f = (v[i][1] - v[j][1]) ** 2 + (v[i][2] - v[j][2]) ** 2; if (f < e) { e = f; c = j; } if (i < gi && j >= gi && f < d) { d = f; p = [v[i], v[j]]; } }
        if ((i < gi) !== (c < gi)) apart = false;
      }
      if (apart) {
        // between the two groups, across the line that joins their middles
        let ax = 0, az = 0, bx = 0, bz = 0;
        for (let i = 0; i < n; i++) if (i < gi) { ax += v[i][1] / gi; az += v[i][2] / gi; } else { bx += v[i][1] / (n - gi); bz += v[i][2] / (n - gi); }
        const l = Math.sqrt((bx - ax) ** 2 + (bz - az) ** 2) || 1;
        r = { x: (p[0][1] + p[1][1]) / 2, z: (p[0][2] + p[1][2]) / 2, nx: (bx - ax) / l, nz: (bz - az) / l, lo: v[Math.floor(0.1 * gi)][0], hi: v[gi + Math.floor(0.1 * (n - gi))][0] };
        const y = this.still(b);                     // (one of the two was in use before the other came to light)
        if (Math.abs(y - r.lo) < 1) r.lo = y; else if (Math.abs(y - r.hi) < 1) r.hi = y;
      }
    }
    S.set(b, { r, final: r ? this.L.bst[b] === FIN : all, serial: this.h.serial });
    return r;
  }
  // The level of a pond that goes on on the next map tiles: the one that any of its parts has already, or else that of its
  // largest part at hand (NaN: that is b itself). The levels are kept when a map tile goes: hydro.levels
  _adopt(b) {
    const h = this.h, M = this.L.still;
    let p0 = 0;
    while (p0 < M.length && M[p0] !== b) p0 += PART;
    if (p0 >= M.length) return NaN;
    const Q = [this.tx, this.ty, this.L, p0];        // parts found so far [map tile, its levels, place in their list, …]
    let T = this, top = p0;
    for (let q = 0; q < Q.length; q += 4) {
      const N = Q[q + 2].still, p = Q[q + 3];
      for (let e = 0; e < 4; e++) {
        if (!(N[p + 7] & 1 << e)) continue;
        const tx = Q[q] + (e === 0 ? -1 : e === 1 ? 1 : 0), ty = Q[q + 1] + (e === 2 ? -1 : e === 3 ? 1 : 0), nt = h.at(tx, ty), L = nt ? nt.L : h.levels.get(tx * KEYM + ty);
        if (!L) continue;
        const U = L.still, a = e < 2 ? 3 : 2;        // extent along the border: z for the west / east side, x for the others
        for (let k = 0; k < U.length; k += PART) {
          if (U[k + 1] !== N[p + 1] || !(U[k + 7] & 1 << (e ^ 1)) || U[k + a] >= N[p + a + 2] || U[k + a + 2] <= N[p + a]) continue;
          let had = false;
          for (let i = 0; i < Q.length && !had; i += 4) had = Q[i + 2] === L && Q[i + 3] === k;
          if (had) continue;
          if (L.bst[U[k]] === FIN) return L.body[U[k]];
          Q.push(tx, ty, L, k);
          const V = T.L.still;
          if (nt && (U[k + 6] - V[top + 6] || T.tile.key - nt.tile.key || V[top] - U[k]) > 0) { T = nt; top = k; }
        }
      }
    }
    const c = T.L.still[top];
    if (T === this && c === b) return NaN;
    const was = T.open, y = T.still(c, undefined, undefined, true);
    T.open = was;
    return T.L.bst[c] === FIN ? y : NaN;
  }
  // the level points of the river that body b is a part of: [point, body, …]
  _group(b) {
    const B = this.w.body;
    if (!this.groups) {
      this.groups = new Map();
      for (let q = 0; q < this.nb; q++) {
        if (B[q * BODY] !== RIVER && B[q * BODY] !== LINEW) continue;
        const gq = B[q * BODY + 9];
        let l = this.groups.get(gq);
        if (!l) this.groups.set(gq, l = []);
        for (let k = 0; k < B[q * BODY + 4]; k++) l.push(B[q * BODY + 3] + k, q);
      }
    }
    return this.groups.get(B[b * BODY + 9]) || [];
  }
  // level of flowing water: from the level points around the place (js/levels.js)
  _flow(b, x, z) {
    const f = flowAt(this.w.key, this._group(b), this._keyAt || (this._keyAt = (k, q) => this._key(k, q)), x, z);
    if (f === f) return f;
    const y = this._read(x, z, this.w.body[b * BODY], RFLOW, true);
    if (!this._final(x, z, this.reach)) this.open = true;
    return y === y ? y : this.t.heightAt(x, z) - 0.5;
  }
  /** Height (world y) of the surface of body b at a place. */
  level(b, x, z) {
    const c = this.cls(b);
    if (c === SEA) return 0;
    if (c === STILL || c === POOL) {
      const s = c === STILL ? this.step(b) : null;
      return s ? ((x - s.x) * s.nx + (z - s.z) * s.nz > 0 ? s.hi : s.lo) : this.still(b, x, z);
    }
    const E = 1e-6;
    if (Math.abs(x - this.x0) < E || Math.abs(x - this.x1) < E || Math.abs(z - this.z0) < E || Math.abs(z - this.z1) < E) {
      // on the border of the map tile both tiles read the data at that very place
      const m = this.L.edge, k = Math.round(x * 20) + ',' + Math.round(z * 20), had = m.get(k);
      if (had && (had.st === FIN || had.st === this.h.serial)) { if (had.st !== FIN) this.open = true; return had.y; }
      const y = this._read(x, z, c, RFLOW, true), final = this._final(x, z, this.reach);
      if (y !== y) return this._flow(b, x, z);
      if (!final) this.open = true;
      m.set(k, { y, st: final ? FIN : this.h.serial });
      return y;
    }
    return this._flow(b, x, z);
  }
  /** Writes down the levels of the open water of a finished cell, so that js/levels.js (waterY) can tell them without the map tile: cell.levels. */
  keep(cell) {
    const W = this.w.key, had = this.open, of = [], flow = [], at = new Map(), R = 110 * WS;
    for (let i = 0; i < cell.waterBody.length; i++) {
      const b = cell.waterBody[i], c = this.cls(b), r = cell.water[i], g = this.w.body[b * BODY + 9], st = c === STILL ? this.step(b) : null;
      if (st) { of.push({ x: st.x, z: st.z, nx: st.nx, nz: st.nz, lo: st.lo, hi: st.hi }); continue; }
      const y = this.level(b, r[0], r[1]);
      if (c !== RIVER && c !== LINEW) { of.push(y); continue; }
      let k = at.get(g);
      if (k === undefined) {
        const l = this._group(b), P = [];
        for (let q = 0; q < l.length; q += 2) {
          const d = rectDist(cell, W[l[q] * 3], W[l[q] * 3 + 1]);
          if (!(d < R || (d < 2.5 * R && this.L.kst[l[q]] >= 0))) continue;       // (what is close, and what is known of the rest)
          const v = this._key(l[q], l[q + 1]);
          if (v === v) P.push(W[l[q] * 3], W[l[q] * 3 + 1], v);
        }
        at.set(g, k = flow.length);
        flow.push({ W: Float64Array.from(P), l: Int32Array.from({ length: P.length / 3 * 2 }, (v, q) => (q & 1 ? 0 : q >> 1)) });
      }
      of.push({ at: k, y });
    }
    this.open = had;
    cell.levels = { of, flow };
  }

  // ------------------------------------------------------------------------------------------------ banks
  // raw elevation (world y) at a place, bilinear over the pixels that hold ground; PV = share of them. NaN: all of it water
  _raw(x, z) {
    const t = this.t, u = t._u(x, z), v = t._v(x, z), i = Math.floor(u), j = Math.floor(v), fu = u - i, fv = v - j, one = (i & 255) < 255 && (j & 255) < 255 ? t._tile(i >> 8, j >> 8) : undefined;      // (nearly always all four pixels lie in one tile)
    let s = 0, w = 0;
    for (let q = 0; q < 4; q++) {
      const a = i + (q & 1), b = j + (q >> 1), T = one !== undefined ? one : t._tile(a >> 8, b >> 8);
      if (!T) { PR.ok = false; continue; }
      const k = (b & 255) * 256 + (a & 255);
      if (T.flags[k] & 128) continue;
      if (T.quality < Q_FULL) PR.ok = false;
      const g = ((q & 1) ? fu : 1 - fu) * ((q >> 1) ? fv : 1 - fv);
      s += T.h[k] * g; w += g;
    }
    return w > 0.35 ? s / w * t.vs : NaN;
  }
  // The bank at a point of a shore, landward normal (nx, nz), water level W:
  // PR.T height of its top at the water's edge, PR.D how far out the ground is lifted to it, PR.wall: a wall stands there,
  // PR.E the ground right at the edge as the data has it, PR.G how wide the bank is (m), PR.dam: the ground falls off behind it,
  // PR.L how steeply the ground goes on rising behind the edge.
  _profile(b, x, z, nx, nz, W) {
    const r = this._ramp(b, x, z, nx, nz, W);
    PR.L = Math.max(0, Math.min(0.9, (HP[6] - PR.T) / (6 * WS)));
    return r;
  }
  _ramp(b, x, z, nx, nz, W) {
    const c = this.cls(b), N = 20, low = W + 0.4, still = c === STILL, moat = this.moat(b);
    PR.ok = true; PR.T = W + FREEBOARD; PR.D = 0; PR.wall = false; PR.E = NaN; PR.G = N; PR.dam = false;
    for (let d = 0; d <= N; d++) { const h = this._raw(x + nx * d * WS, z + nz * d * WS); HV[d] = h === h ? 1 : 0; HP[d] = h === h ? h : W; }
    if (HV[0]) PR.E = HP[0];
    // the foot of the bank: past the pixels without data and the low strip where the mapped edge and the real one differ
    let a = 0;
    while (a <= 9 && (!HV[a] || HP[a] < low)) a++;
    if (a > 9) return PR;                                                     // a wide low shore
    // from there up to where it levels off
    let top = -1;
    for (let d = Math.max(a, 1); d <= a + 8; d++) if (HV[d] && HP[d + 2] - HP[d] < 0.5 && HP[d] - HP[d - 1] < 0.45) { top = d; break; }
    // the steepest 4 m of it: earth and grass lie at 0.85 or less, the walls of the castle and the revetments show 1.0 and more
    let st = 0, sd = 0;
    for (let d = Math.max(0, a - 1); d <= Math.min(N - 4, a + 5); d++) { const v = (HP[d + 4] - HP[d]) / 4; if (v > st) { st = v; sd = d; } }
    PR.T = Math.max(W + FREEBOARD, HV[0] ? HP[0] : HP[a] < low + 0.6 ? HP[a] : W + FREEBOARD);
    if (top >= 0) PR.G = Math.min(N, top + 2);
    let T = 0, wall = false;
    if (top >= 0) {
      T = Math.max(HP[top], HP[top + 1], HP[top + 2]);
      const rise = T - W, steep = (T - HP[a]) / Math.max(1, top - a);
      if (still) wall = rise < (moat ? 1.6 : 1.4);
      else if (c === SEA) wall = rise < 1.2 || steep > 0.3;
      else wall = this.rural || this.width(b) > WIDE ? rise < 1.8 || steep > 0.8 : true;
    }
    if (!wall && st > 0.95) {                                                 // up to where the steep part ends; what lies above it stays
      let d = sd + 1;
      while (d < N - 2 && HP[d + 2] - HP[d] > 1.4) d++;
      if (top < d || HP[top] - HP[d] > 1.2) { top = d; T = Math.max(HP[d], HP[d + 1]); }
      wall = true;
    }
    const dam = HP[N] < T - 1 && HP[N] < HP[N - 3] - 0.5;
    if (!wall || (this.rural && c !== SEA && T - W > HILLW && !dam)) return PR;
    PR.T = Math.max(T, W + FREEBOARD); PR.D = top + 0.5; PR.wall = T - W > 0.6; PR.G = 4;
    PR.dam = dam;
    return PR;
  }
  // A shore run resampled every STEP m: p the points, s the length along the run, v 1 at a corner of the outline itself;
  // readings of the elevation data at every point (T0, D0, E0, G0, L0, f0, w0: 0 / 1, 255 not known yet), and the bank made of
  // them: W water level, T, D (see _profile), E what is added to the ground at the edge, G, L, F dam, wall (0 / 1, 255 not known yet)
  _shore(r) {
    let S = this.shores[r];
    if (S) return S;
    const R = this.w.run, o = r * RUN, p = this.C, a = R[o], n = R[o + 1], q = [p[a], p[a + 1]], s = [0], v = [1];
    for (let i = 1; i < n; i++) {
      const ax = p[a + i * 2 - 2], az = p[a + i * 2 - 1], ex = p[a + i * 2] - ax, ez = p[a + i * 2 + 1] - az, l = Math.sqrt(ex * ex + ez * ez), m = Math.max(1, Math.round(l / STEP)), s0 = s[s.length - 1];
      for (let k = 1; k <= m; k++) { q.push(ax + ex * k / m, az + ez * k / m); s.push(s0 + l * k / m); v.push(k === m ? 1 : 0); }
    }
    const N = s.length, F = () => new Float32Array(N), U = () => new Uint8Array(N).fill(255);
    return (this.shores[r] = { p: Float64Array.from(q), n: N, s: Float64Array.from(s), v: Uint8Array.from(v), b: R[o + 2], closed: R[o + 3] === 1, T0: F(), D0: F(), E0: F(), G0: F(), L0: F(), r0: U(), w0: U(), f0: new Uint8Array(N), F: new Uint8Array(N), T: F(), D: F(), E: F(), G: F(), L: F(), W: F(), wall: U(), st: null, sb: null, tw: null });
  }
  // index of a point of a run (round the end of a closed one), −1 beyond its ends
  static ix(S, k) { if (k >= 0 && k < S.n) return k; if (!S.closed || S.n < 3) return -1; const m = S.n - 1; return ((k % m) + m) % m; }
  // reads the bank at point k off the elevation data; false: some of that is missing yet (the reading holds until more arrives)
  _probe(S, k) {
    if (S.w0[k] !== 255) return true;
    if (S.st && S.st[k] === this.h.serial) return false;
    const p = S.p, i = TileWater.ix(S, k - 1), j = TileWater.ix(S, k + 1), a = i < 0 ? k : i, c = j < 0 ? k : j, dx = p[c * 2] - p[a * 2], dz = p[c * 2 + 1] - p[a * 2 + 1], l = Math.sqrt(dx * dx + dz * dz) || 1;
    const had = this.open;
    this.open = false;
    const W = this.level(S.b, p[k * 2], p[k * 2 + 1]), o = this._profile(S.b, p[k * 2], p[k * 2 + 1], dz / l, -dx / l, W), ok = o.ok && !this.open;
    this.open = had;
    S.W[k] = W; S.T0[k] = o.T; S.L0[k] = o.L; S.D0[k] = o.D; S.E0[k] = o.E; S.G0[k] = o.G; S.r0[k] = o.wall ? 1 : 0; S.f0[k] = o.dam ? 1 : 0;
    if (ok) { S.w0[k] = S.r0[k]; return true; }
    if (!S.st) S.st = new Int32Array(S.n).fill(-1);
    S.st[k] = this.h.serial;
    return false;
  }
  // The bank at point k of a run: what the readings up to 12 m to either side agree on. The data has one value every 4 m and the
  // mapped edge lies a metre or two beside the real one, so a single reading jumps up and down along a steep bank.
  _bank(S, k) {
    if (S.wall[k] !== 255) return S.wall[k];
    if (S.sb && S.sb[k] === this.h.serial) { this.open = true; return S.tw[k]; }
    const R = 4, J = [], had = this.open;
    let ok = this._probe(S, k), nw = 0, nf = 0;
    for (let i = -R; i <= R; i++) {
      const j = TileWater.ix(S, k + i);
      if (j < 0 || (S.closed && S.n - 1 <= 2 * R && Math.abs(i) * 2 > S.n - 1)) continue;
      if (!this._probe(S, j)) ok = false;
      if (Math.abs(S.W[j] - S.W[k]) > 1.5 && i) continue;               // (beyond a weir)
      J.push(j, R + 1 - Math.abs(i)); nw += S.r0[j]; nf += S.f0[j];
    }
    S.F[k] = nf * 4 > J.length ? 1 : 0;
    const wall = nw * 4 > J.length ? 1 : 0, v = [];                      // (more than half of them)
    for (let q = 0; q < J.length; q += 2) if (S.r0[J[q]] === wall) v.push(S.T0[J[q]]);
    v.sort((x, y) => x - y);
    const med = v[v.length >> 1], m = wall ? 0.5 : 1;
    let sw = 0, t = 0, g = 0, d = 0, up = 0;
    for (let q = 0; q < J.length; q += 2) {
      const j = J[q], w = J[q + 1];
      if (S.r0[j] !== wall) continue;
      sw += w; t += w * Math.max(med - m, Math.min(med + m, S.T0[j])); g += w * S.G0[j]; up += w * S.L0[j]; d = Math.max(d, S.D0[j]);
    }
    S.T[k] = Math.max(t / sw, S.W[k] + FREEBOARD); S.G[k] = g / sw; S.L[k] = up / sw;
    S.D[k] = wall ? (S.r0[k] ? S.D0[k] : Math.min(d, 6)) : 0;
    // on a slope the ground beside the edge is moved with it, as far as the data has any there
    const e = S.E0[k];
    S.E[k] = wall || e !== e ? 0 : Math.max(-2, Math.min(2, S.T[k] - Math.max(e, S.W[k] + FREEBOARD)));
    this.open = had;
    if (ok) return (S.wall[k] = wall);
    if (!S.sb) { S.sb = new Int32Array(S.n).fill(-1); S.tw = new Uint8Array(S.n); }
    S.sb[k] = this.h.serial; S.tw[k] = wall; this.open = true;
    return wall;
  }

  // ------------------------------------------------------------------------------------------------ waterways mapped as a line
  // the lowest ground across line l at its point q (NaN: only water there)
  _bed(l, q) {
    const G = this.beds || (this.beds = new Array(this.nl)), L = this.w.line, o = l * LINE, a = L[o], n = L[o + 1], p = this.C;
    let g = G[l];
    if (!g) {
      g = G[l] = { y: new Float32Array(n), st: new Int32Array(n).fill(-1), s: new Float64Array(n) };
      for (let i = 1; i < n; i++) g.s[i] = g.s[i - 1] + Math.sqrt((p[a + i * 2] - p[a + i * 2 - 2]) ** 2 + (p[a + i * 2 + 1] - p[a + i * 2 - 1]) ** 2);
    }
    if (g.st[q] === FIN || g.st[q] === this.h.serial) { if (g.st[q] !== FIN) this.open = true; return g.y[q]; }
    const i = Math.max(0, q - 1), j = Math.min(n - 1, q + 1), dx = p[a + j * 2] - p[a + i * 2], dz = p[a + j * 2 + 1] - p[a + i * 2 + 1], dl = Math.sqrt(dx * dx + dz * dz) || 1, had = PR.ok;
    let lo = Infinity;
    PR.ok = true;
    for (let e = -5; e <= 5; e++) { const h = this._raw(p[a + q * 2] - dz / dl * e * WS, p[a + q * 2 + 1] + dx / dl * e * WS); if (h < lo) lo = h; }
    g.st[q] = PR.ok ? FIN : this.h.serial; if (!PR.ok) this.open = true;
    PR.ok = had;
    return (g.y[q] = lo < Infinity ? lo : NaN);
  }
  // Water level at point q of line l. In the low town it comes from the shore readings around (level): the canals there lie
  // deeper than the elevation data can show. On higher ground streams fall too fast for those: there the water lies just
  // below the lowest ground across the line, evened out over FALL m either way.
  _fall(l, q) {
    const L = this.w.line, o = l * LINE, a = L[o], n = L[o + 1], x = this.C[a + q * 2], z = this.C[a + q * 2 + 1], s = this._long(l).s;
    let i0 = q, i1 = q;
    while (i0 > 0 && s[q] - s[i0 - 1] < FALL) i0--;
    while (i1 < n - 1 && s[i1 + 1] - s[q] < FALL) i1++;
    // the middle one of three readings; then what stands up between two lower places (a road bank, a bridge) goes: the highest
    // of the lowest ones, which leaves a steady fall as it is
    const H = 5, j0 = Math.max(0, i0 - 2 * H), m = Math.min(n - 1, i1 + 2 * H) - j0 + 1, e = new Float64Array(m), f = new Float64Array(m + 2 * H);
    for (let i = 0; i < m; i++) {
      let c = 0, u = NaN, v = NaN, w = NaN;
      for (let k = Math.max(0, j0 + i - 1); k <= Math.min(n - 1, j0 + i + 1); k++) { const y = this._bed(l, k); if (y === y) { if (c === 0) u = y; else if (c === 1) v = y; else w = y; c++; } }
      e[i] = c === 3 ? Math.max(Math.min(u, v), Math.min(Math.max(u, v), w)) : c === 2 ? Math.max(u, v) : u;
    }
    for (let i = -H; i < m + H; i++) { let y = Infinity; for (let k = Math.max(0, i - H); k <= Math.min(m - 1, i + H); k++) if (e[k] < y) y = e[k]; f[i + H] = y; }   // (beyond the ends of the line, too)
    let sw = 0, sx = 0, sy = 0, xx = 0, xy = 0, c = 0;
    for (let i = i0; i <= i1; i++) {
      let y = -Infinity;
      for (let k = i - j0; k <= i - j0 + 2 * H; k++) if (f[k] < Infinity && f[k] > y) y = f[k];
      if (y === -Infinity) continue;
      const d = (s[i] - s[q]) / FALL, w = (1 - d * d) * (1 - d * d);
      sw += w; sx += w * d; sy += w * y; xx += w * d * d; xy += w * d * y; c++;
    }
    if (c >= 4) {
      const det = xx * sw - sx * sx, g = det > 1e-6 ? (xy * sw - sx * sy) / det : 0, y = (sy - g * sx) / sw;
      const t = Math.max(0, Math.min(1, (y - 45) / 15));
      if (t >= 1) return y - 0.35;
      if (t > 0) return (y - 0.35) * t + this.level(L[o + 2], x, z) * (1 - t);
    }
    return this.level(L[o + 2], x, z);
  }
  // … and where the line ends in another water, or meets another line, the level there
  _lineAt(l, q) {
    const L = this.w.line, o = l * LINE, a = L[o], n = L[o + 1], p = this.C, x = p[a + q * 2], z = p[a + q * 2 + 1];
    if (q > 0 && q < n - 1) return this._fall(l, q);
    const m = this.bodyAt(x, z);
    if (m >= 0) return this.level(m, x, z);
    let sum = this._fall(l, q), c = 1;
    const E = 1.2 * WS;
    for (let k = 0; k < this.nl; k++) {
      const e = k * LINE, b = L[e], N = L[e + 1];
      if (k === l || x < L[e + 5] - E || z < L[e + 6] - E || x > L[e + 7] + E || z > L[e + 8] + E) continue;
      let best = E * E, bi = -1, bt = 0;
      for (let i = 0; i + 1 < N; i++) {
        const ax = p[b + i * 2], az = p[b + i * 2 + 1], ex = p[b + i * 2 + 2] - ax, ez = p[b + i * 2 + 3] - az, l2 = ex * ex + ez * ez;
        if (l2 < 1e-9) continue;
        const t = Math.max(0, Math.min(1, ((x - ax) * ex + (z - az) * ez) / l2)), d = (ax + ex * t - x) ** 2 + (az + ez * t - z) ** 2;
        if (d < best) { best = d; bi = i; bt = t; }
      }
      if (bi < 0) continue;
      const len = this._long(k), s = len.s[bi] + (len.s[bi + 1] - len.s[bi]) * bt;
      if (s > E && s < len.s[N - 1] - E) return this._fall(k, bi) * (1 - bt) + this._fall(k, bi + 1) * bt;     // (it joins that one)
      sum += this._fall(k, s > E ? N - 1 : 0); c++;                                                          // (end to end)
    }
    return sum / c;
  }
  _long(l) { this._bed(l, 0); return this.beds[l]; }
  // Channel of line l at its point q, side k (0 left, 1 right): { w half width, T, wall, W, h the ground beside it, ok }
  _channel(l, q, k) {
    const F = this.fits[l] || (this.fits[l] = new Array(this.w.line[l * LINE + 1] * 2));
    const old = F[q * 2 + k];
    if (old && (old.ok || old.serial === this.h.serial)) return old;
    const had = this.open;
    this.open = false;
    const L = this.w.line, o = l * LINE, p = this.C, a = L[o], n = L[o + 1], hw = L[o + 3], lim = this.w.lim[L[o + 4] + q * 4 + k * 2], kind = this.w.lim[L[o + 4] + q * 4 + k * 2 + 1];
    const x = p[a + q * 2], z = p[a + q * 2 + 1], i = Math.max(0, q - 1), j = Math.min(n - 1, q + 1), dx = p[a + j * 2] - p[a + i * 2], dz = p[a + j * 2 + 1] - p[a + i * 2 + 1], dl = Math.sqrt(dx * dx + dz * dz) || 1;
    const nx = (k ? -dz : dz) / dl, nz = (k ? dx : -dx) / dl, W = this._lineAt(l, q), N = 30, r = { w: hw, T: W + FREEBOARD, wall: false, ok: true, W, kind, h: new Float32Array(N + 1), serial: this.h.serial };
    F[q * 2 + k] = r;
    PR.ok = !this.open;
    this.open = this.open || had;
    for (let d = 0; d <= N; d++) { const h = this._raw(x + nx * d * WS, z + nz * d * WS); HV[d] = h === h ? 1 : 0; HP[d] = h === h ? h : W; r.h[d] = h; }
    r.ok = PR.ok;
    // the water: as far as there is no data; between banks also as far as the ground lies hardly above its level
    let gap = 0;
    while (gap < 16 && !HV[gap]) gap++;
    let wet = gap;
    while (wet < 16 && (!HV[wet] || HP[wet] < W + (this.rural ? 0.35 : 0.6))) wet++;
    // the bank: up to where it levels off
    let top = -1;
    for (let d = Math.max(1, wet); d <= wet + 12 && d < N - 2; d++) if (HV[d] && HP[d + 2] - HP[d] < 0.5 && HP[d] - HP[d - 1] < 0.45 && HP[d] > W + 0.5) { top = d; break; }
    const room = Math.max(hw, Math.min(lim, REACHW));
    if (top >= 0) {
      const T = Math.max(HP[top], HP[top + 1], HP[top + 2]), steep = (T - W) / Math.max(1, top - wet + 2);
      if (T - W >= DUG && (!this.rural || (steep > 1.2 && T - W <= HILLW))) {
        // the wall stands where the ramp in the data is half way up
        let m = wet;
        while (m < top && HP[m] < (W + T) / 2) m++;
        const f = m > 0 && HP[m] > HP[m - 1] ? m - 1 + Math.max(0, Math.min(1, ((W + T) / 2 - HP[m - 1]) / (HP[m] - HP[m - 1]))) : m;
        r.w = Math.max(hw, Math.min(room, Math.min(f, m) * WS)); r.T = Math.max(T, W + FREEBOARD); r.wall = T - W > 0.6;
        return r;
      }
    }
    r.w = Math.max(hw, Math.min(room, gap * WS));                              // (a brook in a park, a stream among gravel: the usual width of its class)
    if (this.rural) {                                                         // (in the hills: out to where a bank of 45 degrees comes up to the ground)
      const at = (d) => { const i = Math.min(N - 1, Math.floor(d / WS)); return HP[i] + (HP[i + 1] - HP[i]) * Math.min(1, d / WS - i); }, m = Math.min(room, r.w + SIDEW);
      let d = r.b = r.w;
      while (d < m && at(d) - W > d - r.b + FREEBOARD) d = Math.min(m, d + 0.5 * WS);
      r.w = d;
    }
    const e = Math.min(N, Math.ceil(r.w / WS));
    r.T = Math.max(W + FREEBOARD, HV[e] ? HP[e] : W + FREEBOARD);
    return r;
  }
  // Half width and bank there, as _halfWidth and _top say; kept like the channel itself (every piece of every cell asks again)
  _sideAt(l, q, k) {
    const A = this.sideOf || (this.sideOf = []), F = A[l] || (A[l] = new Array(this.w.line[l * LINE + 1] * 2)), old = F[q * 2 + k];
    if (old && (!old.open || old.serial === this.h.serial)) { if (old.open) this.open = true; return old; }
    const had = this.open;
    this.open = false;
    const w = this._halfWidth(l, q, k), [T0, D, wall] = this._top(l, q, k), r = F[q * 2 + k] = { w, T0, D, wall, open: this.open, serial: this.h.serial };
    this.open = this.open || had;
    return r;
  }
  // The bank beside it: [T height of its top, D how far out the ground is lifted to that, wall]. A wall goes on where the
  // data shows none or one of another height at a single point (a bridge pier, a ramp, trees).
  _top(l, q, k) {
    const n = this.w.line[l * LINE + 1], r = this._channel(l, q, k), v = [];
    let c = 0;
    for (let m = -3; m <= 3; m++) { const a = q + m; if (a < 0 || a >= n) continue; const e = this._channel(l, a, k); if (!e.ok) this.open = true; c++; if (e.wall) v.push(e.T); }
    if (v.length * 2 <= c) return r.wall ? [r.W + FREEBOARD, 0, false] : [r.T, 0, false];
    v.sort((x, y) => x - y);
    const med = v[v.length >> 1], T = r.wall && Math.abs(r.T - med) < 1 ? r.T : med;
    let d = Math.floor(r.w / WS);
    const e = Math.min(30, d + 14);
    while (d < e && !(r.h[d] >= T - 0.3)) d++;
    return [T, Math.max(0, d + 0.5 - r.w / WS), true];
  }
  // smoothed half width at a point (running median and mean of its neighbours, kept clear of what stands beside it)
  _halfWidth(l, q, k) {
    const n = this.w.line[l * LINE + 1], hw = this.w.line[l * LINE + 3], v = [];
    let sum = 0, c = 0;
    for (let m = -2; m <= 2; m++) { const a = q + m; if (a < 0 || a >= n) continue; const c = this._channel(l, a, k); if (!c.ok) this.open = true; v.push(c.w); }
    const s = v.slice().sort((x, y) => x - y), med = s[s.length >> 1];
    for (let m = 0; m < v.length; m++) { sum += Math.max(med * 0.6, Math.min(med * 1.4, v[m])); c++; }
    const lim = this.w.lim, o = this.w.line[l * LINE + 4];
    let w = Math.min(sum / c, Math.max(hw, lim[o + q * 4 + k * 2]));
    // in a bend the inner edge must not fold over
    const p = this.C, a = this.w.line[l * LINE];
    if (q > 0 && q < n - 1) {
      const ax = p[a + q * 2] - p[a + q * 2 - 2], az = p[a + q * 2 + 1] - p[a + q * 2 - 1], bx = p[a + q * 2 + 2] - p[a + q * 2], bz = p[a + q * 2 + 3] - p[a + q * 2 + 1];
      const la = Math.sqrt(ax * ax + az * az), lb = Math.sqrt(bx * bx + bz * bz), cr = ax * bz - az * bx, dt = ax * bx + az * bz, th = Math.atan2(Math.abs(cr), dt);
      const inner = cr > 0 ? 1 : 0;                  // turning right (z points south): the right-hand side is inside
      if (th > 0.05 && inner === k) w = Math.min(w, Math.max(0.8, 0.5 * Math.min(la, lb) / Math.tan(Math.min(th, 3) / 2)));
    }
    if (this._spring(l)) { this._bed(l, 0); w *= Math.min(1, 0.12 + 0.88 * this.beds[l].s[q] / SPRING); }
    return w;
  }
  // Does waterway l begin in the open, in the hills: not in another water, nor at the border of the map tile?
  _spring(l) {
    const F = this.springs || (this.springs = new Int8Array(this.nl).fill(-1)), L = this.w.line, p = this.C, a = L[l * LINE], x = p[a], z = p[a + 1], E = 2 * WS;
    if (F[l] >= 0) return F[l] === 1;
    let free = this.rural && x > this.x0 + E && x < this.x1 - E && z > this.z0 + E && z < this.z1 - E && this.bodyAt(x, z) < 0;
    for (let m = 0; m < this.nl && free; m++) {
      const o = m * LINE;
      if (m === l || x < L[o + 5] - E || x > L[o + 7] + E || z < L[o + 6] - E || z > L[o + 8] + E) continue;
      for (let i = 0, q = L[o]; i + 1 < L[o + 1] && free; i++, q += 2) {
        const ex = p[q + 2] - p[q], ez = p[q + 3] - p[q + 1], l2 = ex * ex + ez * ez || 1, t = Math.max(0, Math.min(1, ((x - p[q]) * ex + (z - p[q + 1]) * ez) / l2));
        if ((x - p[q] - ex * t) ** 2 + (z - p[q + 1] - ez * t) ** 2 < E * E) free = false;
      }
    }
    F[l] = free ? 1 : 0;
    return free;
  }
  /**
   * The channels of the lines that come near a rectangle, as pieces: [{ b, n, ring, sides: [left edge, right edge],
   * open0, open1 }]; an edge is { p, n, T, D, W, wall, rail }, the left one runs with the line, the right one against
   * it, so that the water is on the right-hand side of both; ring = both together.
   */
  channels(x0, z0, x1, z1) {
    const out = [], L = this.w.line, p = this.C;
    for (let l = 0; l < this.nl; l++) {
      const o = l * LINE, m = REACHW + 8;
      if (L[o + 5] - m > x1 || L[o + 7] + m < x0 || L[o + 6] - m > z1 || L[o + 8] + m < z0) continue;
      const a = L[o], n = L[o + 1];
      for (let q = 0; q < n;) {
        const hit = (i) => { const x = p[a + i * 2], z = p[a + i * 2 + 1]; return x > x0 - m && x < x1 + m && z > z0 - m && z < z1 + m; };
        const seg = (i) => i >= 0 && i < n - 1 && (hit(i) || hit(i + 1));
        while (q < n - 1 && !seg(q)) q++;
        if (q >= n - 1) break;
        const q0 = q;
        while (seg(q)) q++;
        out.push(this._channelPiece(l, q0, q));
        q++;
      }
    }
    return out;
  }
  _channelPiece(l, q0, q1) {
    const L = this.w.line, o = l * LINE, p = this.C, a = L[o], n = L[o + 1], b = L[o + 2], m = q1 - q0 + 1, sides = [], had = this.open;
    for (let k = 0; k < 2; k++) {
      this.open = false;
      const S = { b, n: m, p: new Float64Array(m * 2), T: new Float32Array(m), D: new Float32Array(m), W: new Float32Array(m), wall: new Uint8Array(m), rail: new Uint8Array(m), R: new Float32Array(m), ok: true };
      for (let i = 0; i < m; i++) {
        const q = q0 + i, c = this._channel(l, q, k), { w, T0, D, wall } = this._sideAt(l, q, k), s = k ? -1 : 1;
        let T = T0;
        if (this.rural && !wall) { const e = Math.min(29, Math.floor(w / WS)), a = c.h[e], b = c.h[e + 1], h = a === a && b === b ? a + (b - a) * (w / WS - e) : a === a ? a : b; T = Math.max(c.W + FREEBOARD, h === h ? h : 0); }
        // mitre at the point
        const i0 = Math.max(0, q - 1), i1 = Math.min(n - 1, q + 1), x = p[a + q * 2], z = p[a + q * 2 + 1];
        let ax = x - p[a + i0 * 2], az = z - p[a + i0 * 2 + 1], bx = p[a + i1 * 2] - x, bz = p[a + i1 * 2 + 1] - z;
        const la = Math.sqrt(ax * ax + az * az), lb = Math.sqrt(bx * bx + bz * bz);
        if (la > 1e-6) { ax /= la; az /= la; } if (lb > 1e-6) { bx /= lb; bz /= lb; }
        if (la <= 1e-6) { ax = bx; az = bz; } if (lb <= 1e-6) { bx = ax; bz = az; }
        let mx = az + bz, mz = -(ax + bx);
        const ml = Math.sqrt(mx * mx + mz * mz) || 1; mx /= ml; mz /= ml;
        const f = 1 / Math.max(0.6, mx * az - mz * ax), j = k ? m - 1 - i : i;
        S.p[j * 2] = x + s * mx * w * f; S.p[j * 2 + 1] = z + s * mz * w * f;
        S.T[j] = T; S.D[j] = D; S.W[j] = c.W; S.wall[j] = wall ? 1 : 0; if (!c.ok) S.ok = false;
        S.R[j] = Math.max(0.15, w - Math.min(c.b === undefined ? w : c.b, w * 0.6));     // (R: the share of the width that its sloping bank may take)
        const lk = L[o + 4] + q * 4 + k * 2;
        // (a railing in the city, but not under a bridge or where a building stands right on the wall; js/meshers.js leaves
        // it out where the drop is small)
        S.rail[j] = !this.rural && c.kind !== 3 && (c.kind !== 2 || this.w.lim[lk] - w > 1.5 * WS) ? 1 : 0;
      }
      if (this.open) S.ok = false;
      sides.push(S);
    }
    this.open = had;
    const A = sides[0], B = sides[1], ring = new Float64Array(m * 4);
    ring.set(A.p, 0); ring.set(B.p, m * 2);
    // (which ends of the piece are ends of the waterway itself)
    return { b, n: m, ring, sides, open0: q0 === 0, open1: q1 === n - 1 };
  }

  // ------------------------------------------------------------------------------------------------ ground
  /** Works out, in small steps, the level points and the banks that cook(cx, cy) asks for. */
  * warm(cx, cy) {
    const had = this.cooks[cy * K + cx];
    if (had !== undefined && (had === null || had.full || had.serial === this.h.serial)) return;
    const d = this.data, B = this.w.body, W = this.w.key, L = this.L, G = BAND + RFLOW + 10 * WS, was = this.open;
    const x0 = d.xb[cx] - G, x1 = d.xb[cx + 1] + G, z0 = d.zb[cy] - G, z1 = d.zb[cy + 1] + G;
    for (let b = 0; b < this.nb; b++) {
      const o = b * BODY, c = this.cls(b);
      if (c === SEA || c === POOL || B[o + 5] > x1 || B[o + 7] < x0 || B[o + 6] > z1 || B[o + 8] < z0) continue;
      for (let k = B[o + 3], e = k + B[o + 4]; k < e; k++) {
        if (L.kst[k] === FIN || L.kst[k] === this.h.serial) continue;
        if (c !== STILL && (W[k * 3] < x0 || W[k * 3] > x1 || W[k * 3 + 1] < z0 || W[k * 3 + 1] > z1)) continue;
        this._key(k, b);
        if (due()) { this.open = was; yield; }
      }
    }
    const P = this.t.pixelsPerCell(K), R = this.w.run, X = BAND + M * (d.xb[cx + 1] - d.xb[cx]) / P, Z = BAND + M * (d.zb[cy + 1] - d.zb[cy]) / P;
    const X0 = d.xb[cx] - X, X1 = d.xb[cx + 1] + X, Z0 = d.zb[cy] - Z, Z1 = d.zb[cy + 1] + Z;
    for (let r = 0; r < this.nr; r++) {
      const o = r * RUN;
      if (!R[o + 1] || this.cls(R[o + 2]) === POOL || R[o + 4] > X1 || R[o + 6] < X0 || R[o + 5] > Z1 || R[o + 7] < Z0) continue;
      const S = this._shore(r), p = S.p;
      for (let k = 0; k + 1 < S.n; k++) {
        const ax = p[k * 2], az = p[k * 2 + 1], bx = p[k * 2 + 2], bz = p[k * 2 + 3];
        if (Math.min(ax, bx) > X1 || Math.max(ax, bx) < X0 || Math.min(az, bz) > Z1 || Math.max(az, bz) < Z0) continue;
        this._bank(S, k); this._bank(S, k + 1);
        if (due()) { this.open = was; yield; }
      }
    }
    if (this.nl) for (let q = 0; q < 16; q++) {
      const w = (X1 - X0) / 4, h = (Z1 - Z0) / 4, x = X0 + w * (q & 3), z = Z0 + h * (q >> 2);
      this.channels(x, z, x + w, z + h);
      if (due()) { this.open = was; yield; }
    }
    this.open = was;
  }
  /** Elevation pixels of cell (cx, cy) of the tile with the banks put in: { d, v, e, full }, null where there is no shore near. */
  cook(cx, cy) {
    const ci = cy * K + cx, had = this.cooks[ci];
    if (had !== undefined && (had === null || had.full || had.serial === this.h.serial)) return had;
    const t = this.t, t0 = performance.now(), P = t.pixelsPerCell(K), N = P + 2 * M, d = this.data;
    const x0 = d.xb[cx], x1 = d.xb[cx + 1], z0 = d.zb[cy], z1 = d.zb[cy + 1], px = (x1 - x0) / P, pz = (z1 - z0) / P;
    const X0 = x0 - M * px, X1 = x1 + M * px, Z0 = z0 - M * pz, Z1 = z1 + M * pz, R = this.w.run;
    const banks = [];
    for (let r = 0; r < this.nr; r++) {
      const o = r * RUN, c = this.cls(R[o + 2]);
      if (!R[o + 1] || c === POOL || R[o + 4] - BAND > X1 || R[o + 6] + BAND < X0 || R[o + 5] - BAND > Z1 || R[o + 7] + BAND < Z0) continue;
      const S = this._shore(r), p = S.p;
      let any = false;
      for (let k = 0; k < S.n && !any; k++) any = p[k * 2] > X0 - BAND && p[k * 2] < X1 + BAND && p[k * 2 + 1] > Z0 - BAND && p[k * 2 + 1] < Z1 + BAND;
      if (any) banks.push(S);
    }
    if (this.nl) for (const c of this.channels(X0 - BAND, Z0 - BAND, X1 + BAND, Z1 + BAND)) banks.push(c.sides[0], c.sides[1]);
    if (!banks.length) return (this.cooks[ci] = null);
    const I0 = (this.tx * K + cx) * P - M, J0 = (this.ty * K + cy) * P - M, win = t.windowPx(I0, J0, N, N), D = win.data, V = win.voids, vs = t.vs || 1;
    let full = win.quality >= Q_FULL;
    // nearest shore of every pixel within BAND: distance², side (> 0 land), bank height, reach of the lift, water level
    const n2 = N * N, E = CK.e, SD = CK.s, TT = CK.t, TD = CK.d, TW = CK.w, TE = CK.m, TL = CK.l;
    if (E.length < n2) throw new Error('cell size');
    E.fill(BAND * BAND, 0, n2); SD.fill(0, 0, n2);
    for (const S of banks) {
      const p = S.p, lazy = S.s !== undefined;
      if (!lazy && !S.ok) full = false;
      for (let k = 0; k + 1 < S.n; k++) {
        const ax = p[k * 2], az = p[k * 2 + 1], bx = p[k * 2 + 2], bz = p[k * 2 + 3];
        if (Math.min(ax, bx) - BAND > X1 || Math.max(ax, bx) + BAND < X0 || Math.min(az, bz) - BAND > Z1 || Math.max(az, bz) + BAND < Z0) continue;
        if (lazy) { this._bank(S, k); this._bank(S, k + 1); if (S.wall[k] === 255 || S.wall[k + 1] === 255) full = false; }
        const ex = bx - ax, ez = bz - az, l2 = ex * ex + ez * ez;
        if (l2 < 1e-9) continue;
        const l = Math.sqrt(l2), nx = ez / l, nz = -ex / l;
        const i0 = Math.max(0, Math.ceil((Math.min(ax, bx) - BAND - X0) / px - 0.5)), i1 = Math.min(N - 1, Math.floor((Math.max(ax, bx) + BAND - X0) / px - 0.5));
        const j0 = Math.max(0, Math.ceil((Math.min(az, bz) - BAND - Z0) / pz - 0.5)), j1 = Math.min(N - 1, Math.floor((Math.max(az, bz) + BAND - Z0) / pz - 0.5));
        for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
          const x = X0 + (i + 0.5) * px - ax, z = Z0 + (j + 0.5) * pz - az;
          let f = (x * ex + z * ez) / l2;
          const end = f <= 0 ? -1 : f >= 1 ? 1 : 0;
          f = f < 0 ? 0 : f > 1 ? 1 : f;
          const qx = x - ex * f, qz = z - ez * f, e2 = qx * qx + qz * qz, q = j * N + i;
          if (e2 >= E[q]) continue;
          let sx = nx, sz = nz;
          if (end) {                                     // nearest to a corner: the side is that of the two edges together
            const o = end < 0 ? k - 1 : k + 1, wrap = S.closed ? (end < 0 && k === 0 ? S.n - 2 : end > 0 && k + 2 === S.n ? 0 : o) : o;
            if (wrap >= 0 && wrap + 1 < S.n) {
              const hx = p[wrap * 2 + 2] - p[wrap * 2], hz = p[wrap * 2 + 3] - p[wrap * 2 + 1], hl = Math.sqrt(hx * hx + hz * hz) || 1;
              sx += hz / hl; sz -= hx / hl;
            }
          }
          E[q] = e2; SD[q] = qx * sx + qz * sz >= 0 ? 1 : -1;
          TT[q] = S.T[k] + (S.T[k + 1] - S.T[k]) * f; TW[q] = S.W[k] + (S.W[k + 1] - S.W[k]) * f;
          TD[q] = S.D[k] + (S.D[k + 1] - S.D[k]) * f; TE[q] = lazy ? S.E[k] + (S.E[k + 1] - S.E[k]) * f : 0; TL[q] = lazy ? S.L[k] + (S.L[k + 1] - S.L[k]) * f : 0;
        }
      }
    }
    for (let j = 0; j < N; j++) {
      let last = 0;
      for (let i = 0; i < N; i++) {
        const q = j * N + i;
        if (!SD[q]) { if (last < 0 && V[q] === 0) V[q] = 3; continue; }      // (3: open water the survey saw; turned round below unless land follows)
        last = SD[q];
        if (V[q] === 2) continue;
        const e = Math.sqrt(E[q]), T = TT[q] / vs, lo = (TW[q] + FREEBOARD) / vs;
        if (SD[q] > 0) {
          if (V[q] === 1) D[q] = T;
          else if (TD[q] > 0) { if (e <= TD[q] * WS) D[q] = Math.max(D[q], T); }
          else if (TE[q] && e < EASE) D[q] += TE[q] / vs * (1 - e / EASE) * Math.max(0, 1 - Math.abs(D[q] * vs - TT[q] + TE[q]) / 2);
          if (D[q] < lo) D[q] = lo;
          V[q] = e < WETPX ? BANK : 0;
        } else { D[q] = T - TL[q] / vs * Math.min(e, 11 * WS); V[q] = e < WETPX ? BANK : 1; }       // (a slope goes on below the water: its edge stays even on the squares of the surface)
      }
      last = 0;
      for (let i = N - 1; i >= 0; i--) {
        const q = j * N + i;
        if (SD[q]) last = SD[q]; else if (V[q] === 3) V[q] = last > 0 ? 0 : 1;
      }
    }
    // (e: distance to the nearest shore in 0.1 m, 255 beyond BAND)
    const near = new Uint8Array(n2);
    for (let q = 0; q < n2; q++) near[q] = SD[q] ? Math.min(254, Math.round(Math.sqrt(E[q]) * 10 / WS)) : 255;
    const ck = this.cooks[ci] = { d: D, v: V, e: near, full, serial: this.h.serial };
    this.h.stats.cooks++; this.h.stats.cookMs += performance.now() - t0;
    return ck;
  }

  // ------------------------------------------------------------------------------------------------ for the mesh builder
  /** Open water at a place anywhere in or around this map tile (waterways mapped as a line are not looked at). */
  inWater(x, z) {
    if (x < this.x0 || x > this.x1 || z < this.z0 || z > this.z1) {
      const nt = this.h.at(this.tx + (x < this.x0 ? -1 : x > this.x1 ? 1 : 0), this.ty + (z < this.z0 ? -1 : z > this.z1 ? 1 : 0));
      return nt && x >= nt.x0 && x <= nt.x1 && z >= nt.z0 && z <= nt.z1 ? nt.inWater(x, z) : false;
    }
    return this.bodyAt(x, z) >= 0;
  }
  // the mapped water area at a place in this map tile, −1 for none
  bodyAt(x, z) {
    if (x < this.x0 || x > this.x1 || z < this.z0 || z > this.z1) return -1;
    const d = this.data;
    let cx = 0, cy = 0;
    while (cx < K - 1 && x > d.xb[cx + 1]) cx++;
    while (cy < K - 1 && z > d.zb[cy + 1]) cy++;
    const ib = ((cy * K + cx) * d.kinds + 3) * 2;
    for (let i = d.idx[ib], e = i + d.idx[ib + 1]; i < e; i += 3) if (inRing(this.C.subarray(d.nums[i], d.nums[i] + d.nums[i + 1] * 2), x, z)) return d.nums[i + 2];
    return -1;
  }
  /** What colours the water of a body: { cls, moat, width (mean, m), area, rural }. */
  look(b) { const B = this.w.body, o = b * BODY; return { cls: B[o], moat: this.moat(b), width: this.width(b), area: B[o + 10], rural: this.rural }; }
  /** Does a deck other than d pass within `pad` of (x, z) at about the height y (the other carriageway, a footway beside it)? */
  beside(d, x, z, y, pad) {
    this._graph();
    const D = this.w.deck, C = this.C;
    if (!this.boxes) {
      const B = this.boxes = new Float64Array(this.nd * 4);
      for (let i = 0; i < this.nd; i++) {
        const o = i * DECK, a = D[o], n = D[o + 1], m = D[o + 4] + D[o + 5];
        let x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity;
        for (let k = a; k < a + n * 2; k += 2) { x0 = Math.min(x0, C[k]); x1 = Math.max(x1, C[k]); z0 = Math.min(z0, C[k + 1]); z1 = Math.max(z1, C[k + 1]); }
        B[i * 4] = x0 - m; B[i * 4 + 1] = z0 - m; B[i * 4 + 2] = x1 + m; B[i * 4 + 3] = z1 + m;
      }
    }
    const B = this.boxes;
    // (which decks come near a square of 32 m, the largest pad included, in their order: a cell asks thousands of times)
    let L = null;
    if (pad <= 1) {
      const M = this.nearDecks || (this.nearDecks = new Map()), u = Math.floor(x / 32), v = Math.floor(z / 32), q = sq(u, v);
      L = M.get(q);
      if (!L) { L = []; const m = 1.01 + MATE, x0 = u * 32 - m, x1 = u * 32 + 32 + m, z0 = v * 32 - m, z1 = v * 32 + 32 + m; for (let i = 0; i < this.nd; i++) if (!(x1 < B[i * 4] || z1 < B[i * 4 + 1] || x0 > B[i * 4 + 2] || z0 > B[i * 4 + 3])) L.push(i); M.set(q, L); }
    }
    for (let j = 0, e = L ? L.length : this.nd; j < e; j++) {
      const i = L ? L[j] : j;
      if (i === d || x < B[i * 4] - pad - MATE || z < B[i * 4 + 1] - pad - MATE || x > B[i * 4 + 2] + pad + MATE || z > B[i * 4 + 3] + pad + MATE) continue;
      const m = this._beside(i);
      if (m && m.in) continue;                             // (it is the pavement of that bridge)
      const o = i * DECK, Q = m ? m.p : C, a = m ? 0 : D[o], n = m ? m.s.length : D[o + 1], c = m ? m.s : this.cum[i], l = m ? m.half : D[o + 4] + D[o + 5], r = D[o + 6] === 1 ? D[o + 4] : l;
      for (let k = 0; k + 1 < n; k++) {
        const ax = Q[a + k * 2], az = Q[a + k * 2 + 1], ex = Q[a + k * 2 + 2] - ax, ez = Q[a + k * 2 + 3] - az, L = Math.sqrt(ex * ex + ez * ez);
        if (L < 1e-6) continue;
        const t = ((x - ax) * ex + (z - az) * ez) / (L * L);
        if (t * L < -0.3 || (t - 1) * L > 0.3) continue;
        const q = ((x - ax) * ez - (z - az) * ex) / L;
        if (q > l + pad || -q > r + pad) continue;
        const P = this.deck(i);
        if (P && P.spans.length && Math.abs(TileWater.yAt(P, c[k] + t * (c[k + 1] - c[k])) - y) < 1.2) return true;
      }
    }
    return Math.abs(this.plateAt(x, z) - y) < 1.2;
  }
  // ------------------------------------------------------------------------------------------------ bridges mapped as an area
  // Some wide bridges are an area on the map (夢の大橋, 和田倉橋) with a way along it: flag −2 − d of their records
  // (js/tileworker.js). The area is level across the bridge and lies at the height of deck d, for as long as that is off the
  // ground or the area over water. Beyond that it is paving on the ground.
  _arc(d, x, z) {
    const D = this.w.deck;
    return arcAt(this.C, D[d * DECK], D[d * DECK + 1], this.cum[d], x, z);
  }
  // where along deck d the area is carried: [from, to]; w0, w1: where it is over water
  _reach(d, w0, w1) {
    const S = this.deck(d).spans;
    let a = w0 - 0.5, b = w1 + 0.5;
    for (let q = 0; q < S.length; q += 4) if (S[q] < b && S[q + 1] > a) { a = Math.min(a, S[q]); b = Math.max(b, S[q + 1]); }
    return [a, b];
  }
  /**
   * The carried part of such an area in a cell (ar: its record there): { ring, at(x, z): its height, along: the same as data
   * (js/levels.js: plateY), arc(x, z): where along the deck, parts: [{ ring, a, b }] the same in pieces that are plane, a and b the arc lengths where one was cut from the next
   * (±Infinity: at the end of the area) }, or null.
   */
  carried(ar) {
    this._graph();
    const d = -2 - ar.flag, P = this.deck(d), [a, b] = this._reach(d, ar.lx, ar.lz), D = this.w.deck, o = D[d * DECK], n = D[d * DECK + 1], C = this.C, c = this.cum[d];
    // the part of a ring on one side of the line across the deck at arc length s
    const cut = (r, s, side) => {
      let k = 0;
      while (k < n - 2 && c[k + 1] <= s) k++;
      const l = c[k + 1] - c[k] || 1, ux = (C[o + k * 2 + 2] - C[o + k * 2]) / l, uz = (C[o + k * 2 + 3] - C[o + k * 2 + 1]) / l;
      return halfRing(r, C[o + k * 2] + ux * (s - c[k]), C[o + k * 2 + 1] + uz * (s - c[k]), ux, uz, side);
    };
    const ring = cut(cut(ar.ring, a, 1), b, -1), parts = [];
    if (ring.length < 6) return null;
    const at = [];
    for (const s of P.s) if (s > a + 0.1 && s < b - 0.1) at.push(s);
    for (let k = 1; k + 1 < n; k++) if (c[k] > a + 0.1 && c[k] < b - 0.1) at.push(c[k]);
    at.sort((p, q) => p - q);
    let from = -Infinity;
    for (const s of at.concat(Infinity)) {
      if (s - from < 0.05) continue;
      let r = ring;
      if (from > -Infinity) r = cut(r, from, 1);
      if (s < Infinity && r.length >= 6) r = cut(r, s, -1);
      if (r.length >= 6) parts.push({ ring: r, a: from, b: s });
      from = s;
    }
    return { ring, parts, arc: (x, z) => this._arc(d, x, z), at: (x, z) => TileWater.yAt(P, this._arc(d, x, z)), along: { p: C.subarray(o, o + n * 2), c, s: P.s, y: P.y } };
  }
  /** Height of a bridge that is mapped as an area at a place, NaN: there is none. */
  plateAt(x, z) {
    if (x < this.x0 || x > this.x1 || z < this.z0 || z > this.z1) {
      const nt = this.h.at(this.tx + (x < this.x0 ? -1 : x > this.x1 ? 1 : 0), this.ty + (z < this.z0 ? -1 : z > this.z1 ? 1 : 0));
      return nt && x >= nt.x0 && x <= nt.x1 && z >= nt.z0 && z <= nt.z1 ? nt.plateAt(x, z) : NaN;
    }
    this._graph();
    for (const q of this.plates || (this.plates = this._plates())) {
      if (x < q.x0 || x > q.x1 || z < q.z0 || z > q.z1 || !inRing(q.ring, x, z)) continue;
      const s = this._arc(q.d, x, z), [a, b] = this._reach(q.d, q.w0, q.w1);
      if (s >= a && s <= b) return TileWater.yAt(this.deck(q.d), s);
    }
    return NaN;
  }
  _plates() {
    const d = this.data, out = [];
    for (let i = 0; i < K * K; i++) for (let j = d.idx[(i * d.kinds + 7) * 2], e = j + d.idx[(i * d.kinds + 7) * 2 + 1]; j < e; j += 6) {
      if (d.nums[j + 3] > -2) continue;
      const r = this.C.subarray(d.nums[j], d.nums[j] + d.nums[j + 1] * 2), q = { ring: r, d: -2 - d.nums[j + 3], w0: d.nums[j + 4], w1: d.nums[j + 5], x0: Infinity, z0: Infinity, x1: -Infinity, z1: -Infinity };
      for (let k = 0; k < r.length; k += 2) { q.x0 = Math.min(q.x0, r[k]); q.x1 = Math.max(q.x1, r[k]); q.z0 = Math.min(q.z0, r[k + 1]); q.z1 = Math.max(q.z1, r[k + 1]); }
      out.push(q);
    }
    return out;
  }

  // ------------------------------------------------------------------------------------------------ decks
  _graph() {
    if (this.ends) return;
    const D = this.w.deck, N = this.w.node, C = this.C;
    this.ends = []; this.comps = new Map();
    for (let i = 0; i < this.nn; i++) this.ends.push([]);
    this.cum = [];
    for (let i = 0; i < this.nd; i++) {
      const o = i * DECK, a = D[o], n = D[o + 1], c = new Float64Array(n);
      for (let k = 1; k < n; k++) { const dx = C[a + k * 2] - C[a + k * 2 - 2], dz = C[a + k * 2 + 1] - C[a + k * 2 - 1]; c[k] = c[k - 1] + Math.sqrt(dx * dx + dz * dz); }
      this.cum.push(c);
      // direction in which the piece leaves its two ends
      const dir = (k, s) => { const x = C[a + (k + s) * 2] - C[a + k * 2], z = C[a + (k + s) * 2 + 1] - C[a + k * 2 + 1], l = Math.sqrt(x * x + z * z) || 1; return [x / l, z / l]; };
      const d0 = dir(0, 1), d1 = dir(n - 1, -1);
      this.ends[D[o + 2]].push({ d: i, e: 0, x: d0[0], z: d0[1], c: D[o + 8], mate: null });
      this.ends[D[o + 3]].push({ d: i, e: 1, x: d1[0], z: d1[1], c: D[o + 8], mate: null });
      const cp = N[D[o + 2] * NODE + 4];
      let l = this.comps.get(cp);
      if (!l) this.comps.set(cp, l = []);
      l.push(i);
    }
    // at a joint every piece goes on in the one that leaves most nearly straight ahead
    for (let i = 0; i < this.nn; i++) {
      const E = this.ends[i];
      if (E.length < 2) continue;
      const pairs = [];
      for (let a = 0; a < E.length; a++) for (let b = a + 1; b < E.length; b++) if (E[a].d !== E[b].d) pairs.push([E[a].x * E[b].x + E[a].z * E[b].z + (E[a].c === E[b].c ? 0 : 0.3), a, b]);
      pairs.sort((p, q) => p[0] - q[0]);
      for (const [s, a, b] of pairs) if ((s < -0.3 || E.length === 2) && !E[a].mate && !E[b].mate && !this._step(E[a], E[b])) { E[a].mate = E[b]; E[b].mate = E[a]; }
    }
  }
  // A footway along a street bridge is part of it, though the map draws a line of its own for it, often half on top of the
  // pavement or a metre or two away from it. For such a footway d: at every sample of _under (arc lengths s) the street deck
  // beside it (e, −1: none) and the arc length there (at); p: its line moved to where its deck joins the edge of the street's,
  // half: its half width there, in: it lies on the street's own pavement, lift: from its surface up to that of the pavement.
  // null: d stands alone. (Footways further away from the edge of the street belong to it if there is one on either side:
  // then the bridge is simply wider than its class suggests.)
  _beside(d) {
    const D = this.w.deck;
    if (D[d * DECK + 8] !== PATH) return null;
    const M = this._row(d);
    if (!M || M.gap <= 3.2 * WS) return M;
    if (M.pair === undefined) {
      M.pair = false;
      for (let q = 0; q < this.nd && !M.pair; q++) if (q !== d && D[q * DECK + 8] === PATH) { const r = this._row(q); if (r && r.of === M.of && r.side !== M.side) M.pair = true; }
    }
    return M.pair ? M : null;
  }
  _row(d) {
    const U = this.mates || (this.mates = new Array(this.nd));
    if (U[d] !== undefined) return U[d];
    U[d] = null;
    this._graph();
    const D = this.w.deck, o = d * DECK, C = this.C;
    const a = D[o], n = D[o + 1], c = this.cum[d], L = c[n - 1], m = Math.max(2, Math.ceil(L / DS)), h = D[o + 4], G = 4.7 * WS;
    let x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity;
    for (let k = a; k < a + n * 2; k += 2) { x0 = Math.min(x0, C[k]); x1 = Math.max(x1, C[k]); z0 = Math.min(z0, C[k + 1]); z1 = Math.max(z1, C[k + 1]); }
    const near = [];
    for (let e = 0; e < this.nd; e++) {
      const q = e * DECK, A = D[q], N = D[q + 1], w = D[q + 4] + D[q + 5] + h + G;
      if (D[q + 8] < 1 || D[q + 8] >= PATH) continue;
      let a0 = Infinity, b0 = Infinity, a1 = -Infinity, b1 = -Infinity;
      for (let k = A; k < A + N * 2; k += 2) { a0 = Math.min(a0, C[k]); a1 = Math.max(a1, C[k]); b0 = Math.min(b0, C[k + 1]); b1 = Math.max(b1, C[k + 1]); }
      if (a0 - w < x1 && a1 + w > x0 && b0 - w < z1 && b1 + w > z0) near.push(e);
    }
    if (!near.length) return null;
    const M = { s: new Float64Array(m + 1), e: new Int32Array(m + 1).fill(-1), at: new Float64Array(m + 1), p: new Float64Array(m * 2 + 2), half: h, in: false, lift: 0, of: -1, side: 0, gap: 0 };
    const gaps = [], off = new Float64Array(m + 1), edge = new Float64Array(m + 1), ux = new Float64Array(m + 1), uz = new Float64Array(m + 1);
    let hit = 0, reach = 0, k = 0, paved = 0;
    for (let i = 0; i <= m; i++) {
      const s = M.s[i] = L * i / m;
      while (k < n - 2 && c[k + 1] < s) k++;
      const l = c[k + 1] - c[k] || 1, f = (s - c[k]) / l, dx = C[a + k * 2 + 2] - C[a + k * 2], dz = C[a + k * 2 + 3] - C[a + k * 2 + 1], x = C[a + k * 2] + dx * f, z = C[a + k * 2 + 1] + dz * f;
      M.p[i * 2] = x; M.p[i * 2 + 1] = z;
      let best = G;
      for (const e of near) {
        const q = e * DECK, A = D[q], N = D[q + 1], ce = this.cum[e], wide = D[q + 4] + D[q + 5];
        for (let j = 0; j + 1 < N; j++) {
          const ax = C[A + j * 2], az = C[A + j * 2 + 1], ex = C[A + j * 2 + 2] - ax, ez = C[A + j * 2 + 3] - az, le = ce[j + 1] - ce[j];
          if (le < 1e-6 || Math.abs(ex * dx + ez * dz) < 0.94 * le * l) continue;
          const t = ((x - ax) * ex + (z - az) * ez) / (le * le);
          if (t * le < -0.6 || (t - 1) * le > 0.6) continue;
          const v = ((x - ax) * ez - (z - az) * ex) / le, w = v < 0 && D[q + 6] === 1 ? D[q + 4] : wide, gap = Math.abs(v) - w - h;
          if (gap >= best || this._apart(d, s, e, ce[j] + le * Math.max(0, Math.min(1, t)))) continue;
          best = gap;
          const g = v < 0 ? -1 : 1;
          M.e[i] = e; M.at[i] = ce[j] + le * Math.max(0, Math.min(1, t)); off[i] = Math.abs(v); edge[i] = w; ux[i] = ez / le * g; uz[i] = -ex / le * g;
        }
      }
      if (M.e[i] < 0) continue;
      hit++; reach = Math.max(reach, best + 2 * h); gaps.push(best);
      if (edge[i] > D[M.e[i] * DECK + 4]) paved++;
    }
    if (hit < 0.6 * (m + 1)) return null;
    gaps.sort((p, q) => p - q); M.gap = gaps[gaps.length >> 1];
    const mid = M.e.reduce((v, e, i) => e >= 0 && (v < 0 || Math.abs(i * 2 - m) < Math.abs(v * 2 - m)) ? i : v, -1), q = M.e[mid] * DECK;      // (which street, on which side of it)
    M.of = M.e[mid]; M.side = ux[mid] * (C[D[q] + 3] - C[D[q] + 1]) - uz[mid] * (C[D[q] + 2] - C[D[q]]) > 0 ? 1 : -1;
    const on = reach < 0.9 * WS;
    M.in = on && hit > m;
    M.lift = paved * 2 > hit ? 0.12 : 0.025;               // (js/meshers.js: Y_SW, ROAD_Y above Y_PATH)
    if (on && !M.in) M.lift -= 0.03;                       // (it goes on where the street's deck ends: a deck of its own, just below that pavement)
    const lap = 0.25;                                      // (its deck reaches this far under the edge of the street's)
    if (!on) M.half = (reach + lap) / 2;
    if (!on) for (let i = 0; i <= m; i++) {
      let j = i;                                           // (where no street runs beside it: moved like the nearest place where one does)
      for (let q = 1; M.e[j] < 0; q++) j = i + q <= m && M.e[i + q] >= 0 ? i + q : i - q >= 0 && M.e[i - q] >= 0 ? i - q : j;
      const t = Math.max(-MATE, Math.min(MATE, edge[j] - lap + M.half - off[j]));
      M.p[i * 2] += ux[j] * t; M.p[i * 2 + 1] += uz[j] * t;
    }
    return (U[d] = M);
  }
  _endAt(node, d, e) { for (const q of this.ends[node]) if (q.d === d && q.e === e) return q; return null; }
  // The stretches of deck d that lie over water, [from, to, …]: those of the tile worker, and across a waterway mapped as a
  // line as wide as the channel is made (over the full width of the deck).
  _wet(d) {
    const U = this.wets || (this.wets = new Array(this.nd));
    if (U[d] && (U[d].final || U[d].serial === this.h.serial)) return U[d].w;
    const D = this.w.deck, o = d * DECK, at = D[o + 9], n = D[o + 10], w = Array.from(this.w.wet.subarray(at, at + n));
    let final = true;
    if (n && this.nl) {
      const C = this.C, a = D[o], m = D[o + 1], c = this.cum[d], half = D[o + 4] + D[o + 5], L = c[m - 1], G = REACHW + 6, had = this.open;
      let x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity, k = 0;
      const spot = (s) => {
        while (k > 0 && c[k] > s) k--;
        while (k < m - 2 && c[k + 1] < s) k++;
        const l = c[k + 1] - c[k] || 1, f = (s - c[k]) / l, ex = (C[a + k * 2 + 2] - C[a + k * 2]) / l, ez = (C[a + k * 2 + 3] - C[a + k * 2 + 1]) / l;
        return [C[a + k * 2] + ex * l * f, C[a + k * 2 + 1] + ez * l * f, ez, -ex];
      };
      for (let q = 0; q < n; q++) { const [x, z] = spot(w[q]); x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z); }
      this.open = false;
      const ch = this.channels(x0 - G, z0 - G, x1 + G, z1 + G);
      if (this.open) final = false;
      this.open = had;
      if (ch.length) {
        for (const e of ch) if (!e.sides[0].ok || !e.sides[1].ok) final = false;
        const over = (s) => { const [x, z, nx, nz] = spot(s); for (const e of ch) for (let i = -1; i <= 1; i++) if (inRing(e.ring, x + nx * half * i, z + nz * half * i)) return true; return false; };
        for (let q = 0; q < n; q += 2) {
          for (let i = 0; i < 60 && w[q] > 0 && over(w[q] - 0.1); i++) w[q] = Math.max(0, w[q] - 0.25);
          for (let i = 0; i < 60 && w[q + 1] < L && over(w[q + 1] + 0.1); i++) w[q + 1] = Math.min(L, w[q + 1] + 0.25);
        }
        for (let q = 2; q < w.length;) if (w[q] <= w[q - 1] + 0.3) { w[q - 1] = Math.max(w[q - 1], w[q + 1]); w.splice(q, 2); } else q += 2;
      }
    }
    U[d] = { w, final, serial: this.h.serial };
    return w;
  }
  // The end of a bridge at the edge of a cutting or on a quay. The elevation data shows that edge as a ramp of several metres; the
  // street would run down it and the bridge start at its foot. The street further back tells the true height: over its last
  // APPROACH metres it stays on the line on which it came. { y: height at the end (NaN: nothing to correct), m: rise per metre
  // away from it, x, z, p: the points of the street up to there }
  abut(i) {
    const U = this.abuts || (this.abuts = new Array(this.nn)), had = U[i];
    if (had && (had.final || had.serial === this.h.serial)) return had;
    const N = this.w.node, o = this.w.lead[i * 2], n = this.w.lead[i * 2 + 1], P = this.w.way, x = N[i * NODE], z = N[i * NODE + 1], k = APPROACH / 4;
    const r = U[i] = { y: NaN, m: 0, x, z, p: null, final: true, serial: this.h.serial };
    if (n < k) return r;
    const at = (q) => this.h.groundAt(P[o + q * 2 - 2], P[o + q * 2 - 1]), a = at(k), b = n > k ? at(n) : a, m = n > k ? Math.max(-0.12, Math.min(0.12, (b - a) / ((n - k) * 4))) : 0;
    r.final = this._final(x, z) && this._final(P[o + n * 2 - 2], P[o + n * 2 - 1]);
    if (a - m * APPROACH - this.h.groundAt(x, z) > MINFALL) { r.y = a - m * APPROACH; r.m = m; r.p = [x, z, ...P.subarray(o, o + k * 2)]; }
    return r;
  }
  /** Those of them within a rectangle that need it (see abut); … .open is set when one is not final. */
  abutments(x0, z0, x1, z1) {
    const N = this.w.node, out = [];
    for (let i = 0; i < this.nn; i++) {
      const o = i * NODE;
      if (N[o + 2] !== 0 || !this.w.lead[i * 2 + 1] || N[o] < x0 || N[o] > x1 || N[o + 1] < z0 || N[o + 1] > z1) continue;
      const q = this.abut(i);
      if (!q.final) this.open = true;
      if (q.p) out.push(q);
    }
    return out;
  }
  /**
   * The known heights of deck d: { s, y, rel }, or null: they are found by the string. rel: they are heights above the ground (an
   * expressway whose elevation nobody knows), not elevations.
   */
  known(d) {
    const w = this.w, i = w.dp ? w.dp[d] : -1;
    if (!(i >= 0)) return null;
    const L = this.fixed || (this.fixed = []);
    return L[i] || (L[i] = profileIn(w, i));
  }
  // … its height at the arc length s, over the place (x, z). A viaduct stands on the ground averaged over 64 m, so it does not dip into
  // a hollow or a cutting that it crosses, but never closer than 2 m to what is right under it
  _knownAt(P, s, x, z) {
    const v = profileY(P, s);
    if (!P.rel) return v;
    const g = this.h.groundAt(x, z);
    if (!(v > 0.05)) return g + v;
    let m = g;
    for (let i = 0; i < 6; i++) { const a = i * Math.PI / 3, c = Math.cos(a), b = Math.sin(a); m += this.h.groundAt(x + c * 32, z + b * 32) + this.h.groundAt(x + c * 64, z + b * 64); }
    return Math.max(g + Math.min(v, 2), g + v + Math.min(1, v / 4) * (m / 13 - g));
  }
  // Height of the lowest known street (js/tileworker.js: low) that runs less than m beside a place in a cutting; Infinity: none.
  _lowAt(x, z, m) {
    const W = this.w.low, B = 32;
    if (!W || !W.length) return Infinity;
    if (!this.lowBy) {
      this.lowBy = new Map();
      for (let o = 0; o < W.length; o += 7) for (let i = Math.floor((Math.min(W[o], W[o + 2]) - 16) / B); i <= (Math.max(W[o], W[o + 2]) + 16) / B; i++) for (let j = Math.floor((Math.min(W[o + 1], W[o + 3]) - 16) / B); j <= (Math.max(W[o + 1], W[o + 3]) + 16) / B; j++) {
        const k = i * 100003 + j, l = this.lowBy.get(k); if (l) l.push(o); else this.lowBy.set(k, [o]);
      }
    }
    let y = Infinity;
    for (const o of this.lowBy.get(Math.floor(x / B) * 100003 + Math.floor(z / B)) || []) {
      const ex = W[o + 2] - W[o], ez = W[o + 3] - W[o + 1], l = ex * ex + ez * ez, t = l > 0 ? Math.max(0, Math.min(1, ((x - W[o]) * ex + (z - W[o + 1]) * ez) / l)) : 0, r = W[o + 6] + m;
      if ((W[o] + ex * t - x) ** 2 + (W[o + 1] + ez * t - z) ** 2 < r * r) y = Math.min(y, W[o + 4] + (W[o + 5] - W[o + 4]) * t);
    }
    return y;
  }
  // do two decks end at one place at different known heights (a stairhead and what passes above it)?
  _step(a, b) {
    const P = this.known(a.d), Q = this.known(b.d);
    return !!P && !!Q && !P.rel && !Q.rel && Math.abs(P.y[a.e ? P.y.length - 1 : 0] - Q.y[b.e ? Q.y.length - 1 : 0]) > 0.3;
  }
  // do the decks d and e pass over each other where s and at are places on them?
  _apart(d, s, e, at) {
    const P = this.known(d), Q = this.known(e);
    return !!P && !!Q && !P.rel && !Q.rel && Math.abs(profileY(P, s) - profileY(Q, at)) > 0.6;
  }
  // Samples along deck d: { s, g, h, wet, tie, fix (1: h is the known height of the deck) } with s from its first point, g the ground, h what the deck is stretched over
  // there (tie: that is the height of the street bridge it belongs to, also over water).
  // For a railway that is its own level (js/tracks.js; NaN: unknown); a street below a railway bridge gets room to pass. Where
  // a track runs below a street the ground is the track's: the elevation data may still contain the bridge itself.
  _under(d) {
    const U = this.unders || (this.unders = new Array(this.nd));
    if (U[d] && (U[d].final || U[d].serial === this.h.serial)) return U[d];
    for (const g = this._sampled(d); ;) { const r = g.next(); if (r.done) return r.value; }
  }
  * _sampled(d) {
    const U = this.unders || (this.unders = new Array(this.nd)), serial = this.h.serial;
    const D = this.w.deck, o = d * DECK, a = D[o], n = D[o + 1], C = this.C, c = this.cum[d], L = c[n - 1], W = this._wet(d), KN = this.known(d), S = [];
    for (let i = 0, k = Math.max(2, Math.ceil(L / DS)); i <= k; i++) S.push(L * i / k);
    if (KN) { for (const v of KN.s) if (v > 0.1 && v < L - 0.1) S.push(v); S.sort((p, q) => p - q); for (let i = S.length - 2; i > 0; i--) if (S[i + 1] - S[i] < 0.08) S.splice(i, 1); }
    const m = S.length - 1, walls = this.tile.walls, ordinary = (p) => walls.mark[p] !== 1 && walls.mark[p] !== 2;
    const s = new Float64Array(m + 1), g = new Float64Array(m + 1), h = new Float64Array(m + 1), wet = new Uint8Array(m + 1), fin = new Uint8Array(m + 1), tie = new Uint8Array(m + 1), fix = new Uint8Array(m + 1);
    const T = this.h.w.tracks, rail = !!T && D[o + 8] >= 8, had = T && T.open, B = KN ? null : this._beside(d);
    const near = [2, 3].map((e) => (this.w.node[D[o + e] * NODE + 2] === 0 ? 6 : -1));      // (where the next bridge begins there is no bank)
    let k = 0, final = this.wets[d].final;
    const sample = (i) => {      // (not a part of the generator: there the engine never makes it fast)
      const at = S[i];
      while (k < n - 2 && c[k + 1] < at) k++;
      const f = c[k + 1] > c[k] ? (at - c[k]) / (c[k + 1] - c[k]) : 0, x = C[a + k * 2] + (C[a + k * 2 + 2] - C[a + k * 2]) * f, z = C[a + k * 2 + 1] + (C[a + k * 2 + 3] - C[a + k * 2 + 1]) * f;
      s[i] = at; h[i] = g[i] = this.h.groundAt(x, z);
      let ok = this._final(x, z);
      { const l = this._lowAt(x, z, (D[o + 4] + D[o + 5]) * 0.7); if (g[i] - l > 1.5) h[i] = g[i] = l; }
      // (a viaduct on ground as high as itself: the data holds the deck. The ground is what lies beside it)
      if (KN && KN.kind === 1 && !KN.rel && (D[o + 8] === 0 || D[o + 8] >= 8) && profileY(KN, at) - g[i] < 3 && at > near[0] && at < L - near[1]) {
        const l = c[k + 1] - c[k] || 1, nx = -(C[a + k * 2 + 3] - C[a + k * 2 + 1]) / l, nz = (C[a + k * 2 + 2] - C[a + k * 2]) / l;
        let v = Infinity;
        for (const e of [8, 12, 16]) for (const q of [-e, e]) { v = Math.min(v, this.h.groundAt(x + nx * q, z + nz * q)); ok = ok && this._final(x + nx * q, z + nz * q); }
        if (profileY(KN, at) - v > 2 && v < g[i]) h[i] = g[i] = v;
      }
      if (T) {
        T.open = false;
        const tx = (C[a + k * 2 + 2] - C[a + k * 2]) / (c[k + 1] - c[k] || 1), tz = (C[a + k * 2 + 3] - C[a + k * 2 + 1]) / (c[k + 1] - c[k] || 1), half = D[o + 4] + D[o + 5];
        if (rail) { if (!KN) h[i] = T.level(x, z, tx, tz); }
        else if (!isNaN(T.at(x, z, half + 3))) {     // (at any place across the street)
          let l = Infinity;
          for (let q = -2; q <= 2; q++) { const v = T.at(x + tz * half * q / 2, z - tx * half * q / 2, 2.8); if (v < l) l = v; }
          if (g[i] - l > 2) h[i] = g[i] = l;
        }
        if (T.open) ok = false;
      }
      for (let q = 0; q < W.length; q += 2) if (at > W[q] - 0.3 && at < W[q + 1] + 0.3) wet[i] = 1;
      if (KN) {
        h[i] = this._knownAt(KN, at, x, z); fix[i] = tie[i] = 1;
        // (the elevation data holds the bridge as ground, but it stands before its abutment or a quay wall: the ground ends at that wall)
        if (!rail && !KN.rel && walls && h[i] - g[i] < 1.5) { const v = walls.nearest(x, z, 8, ordinary); if (v && v.side < 0 && v.foot < h[i] - 1 && Math.abs(v.head - h[i]) < 1.6) g[i] = v.foot; }
      }
      if (B && B.e[i] >= 0) {                              // (a footway of a street bridge: at the height of that)
        const e = B.e[i], u = this._under(e), S = u.s, l = S.length, own = this.w.node[D[e * DECK + 2] * NODE + 4] === this.w.node[D[o + 2] * NODE + 4], P = own ? this.prof[e] : this.deck(e);
        let q = 0;
        while (q < l - 2 && S[q + 1] < B.at[i]) q++;
        const v = S[q + 1] > S[q] ? Math.max(0, Math.min(1, (B.at[i] - S[q]) / (S[q + 1] - S[q]))) : 0;
        h[i] = u.h[q] + (u.h[q + 1] - u.h[q]) * v; g[i] = u.g[q] + (u.g[q + 1] - u.g[q]) * v; wet[i] = wet[i] || u.wet[v < 0.5 ? q : q + 1];
        ok = !!(u.fin[q] && u.fin[q + 1]);
        if (P && (P.final || P.serial === this.h.serial)) { h[i] = Math.max(TileWater.yAt(P, B.at[i]), g[i]); tie[i] = 1; ok = P.final; } else if (own) ok = false;
      }
      if (ok) fin[i] = 1; else final = false;
    };
    for (let i = 0; i <= m; i++) { sample(i); if (due()) { if (T) T.open = had; yield; } }
    if (T) T.open = had;
    if (!rail) for (let e = 0; e < 2; e++) {
      const N = this.w.node, k = D[o + 2 + e] * NODE, i = e ? m : 0;
      if (N[k + 2] === 0 && (N[k + 3] & 1)) wet[i] = 0;     // (a way goes on there on the ground: this end stands on the bank)
      if (KN || (B && B.e[i] >= 0)) continue;
      const q = N[k + 2] === 0 ? this.abut(D[o + 2 + e]) : null;
      if (!q) continue;
      if (!q.final) { fin[i] = 0; final = false; }
      if (q.y > h[i]) h[i] = g[i] = q.y;
    }
    return (U[d] = { s, g, h, wet, fin, tie, fix, final, serial });
  }
  // the pieces along the way that leaves a border node into this tile, up to SPAN: [deck, end it is entered at, …]
  _along(node) {
    const out = [];
    let E = this.ends[node][0], at = 0;
    for (let guard = 0; E && at < SPAN && guard < 64; guard++) {
      out.push(E.d, E.e);
      const c = this.cum[E.d], far = this._endAt(this.w.deck[E.d * DECK + (E.e ? 2 : 3)], E.d, E.e ? 0 : 1);
      at += c[c.length - 1];
      E = far ? far.mate : null;
    }
    return out;
  }
  // distances and ground heights of the dry samples along it
  _arm(node) {
    const out = { d: [], g: [], final: true }, A = this._along(node);
    let at = 0;
    for (let a = 0; a < A.length; a += 2) {
      const u = this._under(A[a]), back = A[a + 1] === 1, n = u.s.length, L = u.s[n - 1];
      if (!u.final) out.final = false;
      for (let i = a ? 1 : 0; i < n; i++) { const q = back ? n - 1 - i : i, d = at + (back ? L - u.s[q] : u.s[q]); if (!u.wet[q] && u.h[q] === u.h[q] && d <= SPAN) { out.d.push(d); out.g.push(u.h[q]); } }
      at += L;
    }
    return out;
  }
  // The other half of a deck that the border of the map tile cuts: { tw, k: its node there }, null where it has none,
  // undefined while that tile is not there. (The nearest cut of a way of the same class: the two tiles round their coordinates separately.)
  _partner(node) {
    const N = this.w.node, o = node * NODE, x = N[o], z = N[o + 1], E = 1e-3;
    const sx = Math.abs(x - this.x0) < E ? -1 : Math.abs(x - this.x1) < E ? 1 : 0, sz = Math.abs(z - this.z0) < E ? -1 : Math.abs(z - this.z1) < E ? 1 : 0;
    const nt = this.h.at(this.tx + sx, this.ty + sz), cls = this.w.deck[this.ends[node][0].d * DECK + 8];
    if (!nt) return undefined;
    nt._graph();
    const M2 = nt.w.node;
    let e = 0.9 * WS, k = -1;
    for (let i = 0; i < nt.nn; i++) {
      if (M2[i * NODE + 2] !== 2 || Math.abs(M2[i * NODE] - x) > e || Math.abs(M2[i * NODE + 1] - z) > e || !nt.ends[i].length || nt.w.deck[nt.ends[i][0].d * DECK + 8] !== cls) continue;
      const f = Math.max(Math.abs(M2[i * NODE] - x), Math.abs(M2[i * NODE + 1] - z));
      if (f < e) { e = f; k = i; }
    }
    return k >= 0 ? { tw: nt, k } : null;
  }
  // Height of a deck where the border of the map tile cuts it: both tiles find the same from what lies on both sides.
  _cut(node) {
    const N = this.w.node, o = node * NODE, x = N[o], z = N[o + 1], out = { y: 0, final: true, up: false };
    const p = this._partner(node);
    for (const [t, k] of p ? [[this, node], [p.tw, p.k]] : [[this, node]]) {      // (known on one side of the border: known)
      const q = t.ends[k][0], u = q && t.known(q.d) ? t._under(q.d) : null;
      if (!u) continue;
      const i = q.e ? u.s.length - 1 : 0;
      out.y = u.h[i]; out.up = !!u.wet[i] || u.h[i] - u.g[i] > RAISED; out.final = !!u.fin[i];
      return out;
    }
    const A = this._arm(node), B = p ? p.tw._arm(p.k) : null;
    if (p === undefined) out.final = false;
    const dry = A.d.length > 0 && A.d[0] === 0, own = this.h.groundAt(x, z);
    let y = dry ? A.g[0] : -Infinity;
    if (B && B.d.length && B.d[0] === 0 && B.g[0] > y) y = B.g[0];
    if (B) for (let i = 0; i < A.d.length; i++) for (let j = 0; j < B.d.length; j++) {
      const s = A.d[i] + B.d[j];
      if (s > SPAN || s === 0) continue;
      const v = (A.g[i] * B.d[j] + B.g[j] * A.d[i]) / s;
      if (v > y) y = v;
    }
    if (y === -Infinity) {
      const p = A.d.length > 0, q = !!B && B.d.length > 0;
      // the two banks lie further apart than SPAN: straight between them; support on one side only: level from there
      y = p && q ? (A.g[0] * B.d[0] + B.g[0] * A.d[0]) / (A.d[0] + B.d[0]) : p ? A.g[0] : q ? B.g[0] : own;
    }
    let of = NaN;                                          // (a footway of a street bridge: the height of that)
    for (const [t, k] of p ? [[this, node], [p.tw, p.k]] : [[this, node]]) {
      const q = t.ends[k][0], M = q && t._beside(q.d), i = M && q.e ? M.s.length - 1 : 0;
      if (!M || M.e[i] < 0) continue;
      const P = t.deck(M.e[i]), v = P ? TileWater.yAt(P, M.at[i]) : NaN;
      if (P && !P.final) out.final = false;
      if (v === v && !(of >= v)) of = v;
    }
    if (of === of) y = of;
    if (!A.final || (B && !B.final)) out.final = false;
    out.y = y; out.up = !dry || y - own > RAISED || y - A.g[0] > RAISED;
    return out;
  }
  // works out, in small steps, what _under(d) asks for along the deck
  * _ahead(d, busy) {
    const U = this.unders && this.unders[d], T = this.h.w.tracks;
    if (!T || (U && (U.final || U.serial === this.h.serial))) return;
    const kn = this.known(d);
    const D = this.w.deck, B = kn ? null : this._beside(d);
    // (a footway takes the height of the street bridge beside it: that one first)
    if (B) for (const e of new Set(B.e)) if (e >= 0) { if (this._comp(e) === this._comp(d)) yield* this._ahead(e, busy); else yield* this.prepare([e], busy); }
    const o = d * DECK, a = D[o], n = D[o + 1], C = this.C, c = this.cum[d], L = c[n - 1], m = Math.max(1, Math.ceil(L / 27)), rail = D[o + 8] >= 8, half = D[o + 4] + D[o + 5];
    if (!(kn && rail)) for (let i = 0, k = 0; i <= m; i++) {
      const at = L * i / m;
      while (k < n - 2 && c[k + 1] < at) k++;
      const f = c[k + 1] > c[k] ? (at - c[k]) / (c[k + 1] - c[k]) : 0;
      yield* T.ready(C[a + k * 2] + (C[a + k * 2 + 2] - C[a + k * 2]) * f, C[a + k * 2 + 1] + (C[a + k * 2 + 3] - C[a + k * 2 + 1]) * f, rail ? 60 : half + 45, rail ? Infinity : half + 24);
    }
    yield* this._sampled(d);
  }
  _comp(d) { return this.w.node[this.w.deck[d * DECK + 2] * NODE + 4]; }
  /** Works out the heights of some decks in small steps (deck() then answers at once). busy: components under way. */
  * prepare(list, busy = new Set()) {
    if (!this.nd) return;
    this._graph();
    for (const d of list) {
      const P = this.prof[d];
      if (P && (P.final || P.serial === this.h.serial)) continue;
      const nodes = new Set(), cp = this._comp(d);
      if (busy.has(cp)) continue;
      busy.add(cp);
      for (const q of this.comps.get(cp)) {
        yield* this._ahead(q, busy);
        this._under(q);
        for (let e = 2; e < 4; e++) { const n = this.w.deck[q * DECK + e]; if (this.w.node[n * NODE + 2] === 2) nodes.add(n); }
        yield;
      }
      for (const n of nodes) { const p = this._partner(n); if (p) { const A = p.tw._along(p.k); for (let a = 0; a < A.length; a += 2) { yield* p.tw._ahead(A[a], busy); p.tw._under(A[a]); yield; } } }
      this.deck(d);
      busy.delete(cp);
      yield;
    }
  }
  // Heights of all decks of one component.
  _solve(cp) {
    const t0 = performance.now(), D = this.w.deck, N = this.w.node, list = this.comps.get(cp), done = new Map(), chains = [];
    const used = new Set();
    // chains of pieces, each from one end that nothing continues to the next
    const walk = (E) => {
      const ch = [];
      let e = E;
      while (e && !used.has(e.d)) {
        used.add(e.d); ch.push({ d: e.d, rev: e.e === 1 });
        const o = e.d * DECK, far = this._endAt(D[o + (e.e ? 2 : 3)], e.d, e.e ? 0 : 1);
        e = far ? far.mate : null;
      }
      return ch;
    };
    for (const d of list) {
      if (used.has(d)) continue;
      const a = this._endAt(D[d * DECK + 2], d, 0), b = this._endAt(D[d * DECK + 3], d, 1);
      if (a && !a.mate) chains.push(walk(a)); else if (b && !b.mate) chains.push(walk(b));
    }
    for (const d of list) if (!used.has(d)) chains.push(walk(this._endAt(D[d * DECK + 2], d, 0)));     // (closed rings)
    const later = (c) => c.some((p) => this._beside(p.d)) ? 1 : 0;       // (the footways of a bridge take its height)
    chains.sort((p, q) => later(p) - later(q) || q.length - p.length);
    const endOf = (c, last) => { const q = last ? c[c.length - 1] : c[0], o = q.d * DECK; return (q.rev !== last) ? D[o + 3] : D[o + 2]; };
    const through = new Map();                       // node → chain that passes through it
    for (const c of chains) for (let i = 1; i < c.length; i++) through.set(endOf([c[i]], false), c);
    const queue = chains.slice();
    for (let guard = 0; queue.length && guard < 4 * chains.length + 4; guard++) {
      const c = queue.shift(), n0 = endOf(c, false), n1 = endOf(c, true);
      // an end that joins another chain waits for its height
      const wait = (n) => N[n * NODE + 2] === 1 && through.has(n) && through.get(n) !== c && !done.has(n);
      if ((wait(n0) || wait(n1)) && guard < 3 * chains.length) { queue.push(c); continue; }
      this._chain(c, n0, n1, done);
    }
    this.h.stats.decks += list.length; this.h.stats.deckMs += performance.now() - t0;
  }
  // One chain: samples of the ground, the taut string over them, and the stretches where it leaves the ground.
  _chain(c, n0, n1, done) {
    const D = this.w.deck, N = this.w.node, s = [], g = [], t = [], wet = [], fin = [], tie = [], fix = [], joint = [], rail = D[c[0].d * DECK + 8] >= 8;
    let at = 0;
    for (let i = 0; i < c.length; i++) {
      const u = this._under(c[i].d), n = u.s.length, L = u.s[n - 1];
      c[i].at = at; c[i].L = L;
      for (let k = i ? 1 : 0; k < n; k++) { const q = c[i].rev ? n - 1 - k : k; s.push(at + (c[i].rev ? L - u.s[q] : u.s[q])); g.push(u.g[q]); t.push(u.h[q]); wet.push(u.wet[q]); fin.push(u.fin[q]); tie.push(u.tie[q]); fix.push(u.fix[q]); }
      if (i < c.length - 1) joint.push(s.length - 1, (c[i].rev ? D[c[i].d * DECK + 2] : D[c[i].d * DECK + 3]));
      at += L;
    }
    const n = s.length, y = new Float64Array(n).fill(-Infinity), sup = new Uint8Array(n), h = Float64Array.from(t);
    for (let i = 0; i < n; i++) sup[i] = h[i] !== h[i] || (wet[i] && !tie[i]) ? 0 : 1;
    let up0 = false, up1 = false;                    // the string arrives at that end above the ground, by order
    const atEnd = (i, node, first) => {
      const ty = N[node * NODE + 2];
      if (fix[i]) return ty !== 0 && (!!wet[i] || h[i] - g[i] > RAISED);
      if (ty === 2) { const q = this._cut(node); if (!q.final) fin[i] = 0; h[i] = q.y; sup[i] = 1; return q.up; }
      if (ty === 1 && done.has(node)) { const q = done.get(node); if (!q.fin) fin[i] = 0; h[i] = q.y; sup[i] = 1; return h[i] - g[i] > RAISED || h[i] - t[i] > RAISED || !!wet[i]; }
      return false;
    };
    up0 = atEnd(0, n0, true); up1 = atEnd(n - 1, n1, false);
    const bank = (node) => N[node * NODE + 2] === 0 && !!(N[node * NODE + 3] & 1);      // (a way goes on there on the ground)
    if (tie[0] && !bank(n0) && (wet[0] || h[0] - g[0] > RAISED)) up0 = true;       // (it ends in the middle of the bridge)
    if (tie[n - 1] && !bank(n1) && (wet[n - 1] || h[n - 1] - g[n - 1] > RAISED)) up1 = true;
    const pull = (a, b) => {
      for (let i = a; i <= b; i++) y[i] = sup[i] ? h[i] : -Infinity;
      for (let i = a; i < b; i++) {
        if (!sup[i]) continue;
        let e = i + 1, best = -Infinity;
        while (e <= b && s[e] - s[i] <= SPAN) e++;
        for (let k = e - 1; k > i; k--) {
          if (sup[k]) { const m = (h[k] - h[i]) / (s[k] - s[i]); if (m > best) best = m; }
          if (best > -Infinity) { const v = h[i] + best * (s[k] - s[i]); if (v > y[k]) y[k] = v; }
        }
      }
      // beyond the last support (a pier): level
      let f = a; while (f <= b && y[f] === -Infinity) f++;
      let l = b; while (l >= a && y[l] === -Infinity) l--;
      if (f > b) { let w = -Infinity; for (let i = a; i <= b; i++) w = Math.max(w, g[i]); for (let i = a; i <= b; i++) y[i] = w; }
      else { for (let i = a; i < f; i++) y[i] = y[f]; for (let i = l + 1; i <= b; i++) y[i] = y[l]; for (let i = f + 1; i < l; i++) if (y[i] === -Infinity) y[i] = y[i - 1]; }
    };
    // (known heights are what they are; the string runs between them)
    const some = fix.indexOf(1) >= 0;
    if (!some) pull(0, n - 1);
    else for (let i = 0; i < n;) {
      if (fix[i]) { y[i] = h[i]; i++; continue; }
      let e = i; while (e < n - 1 && !fix[e]) e++;
      pull(Math.max(0, i - 1), e); i = Math.max(e, i + 1);
      if (e === n - 1) break;
    }
    // a way on the ground that joins in between brings the deck down to it, unless it only passes below
    const stops = [0];
    for (let q = 0; q < joint.length; q += 2) { const i = joint[q]; if ((N[joint[q + 1] * NODE + 3] & 1) && !wet[i] && y[i] - g[i] <= 4) stops.push(i); }
    stops.push(n - 1);
    if (!some && stops.length > 2) for (let q = 0; q + 1 < stops.length; q++) if (stops[q + 1] > stops[q]) pull(stops[q], stops[q + 1]);
    // a height is final when everything within SPAN of it is
    const ok = new Uint8Array(n);
    for (let i = 0, last = -Infinity; i < n; i++) { if (!fin[i]) last = s[i]; ok[i] = s[i] - last > SPAN ? 1 : 0; }
    for (let i = n - 1, last = Infinity; i >= 0; i--) { if (!fin[i]) last = s[i]; if (last - s[i] <= SPAN) ok[i] = 0; }
    if (some) for (let i = 0; i < n; i++) if (fix[i]) ok[i] = fin[i];
    for (let q = 0; q < joint.length; q += 2) done.set(joint[q + 1], { y: y[joint[q]], fin: ok[joint[q]] });
    if (!done.has(n0)) done.set(n0, { y: y[0], fin: ok[0] });
    if (!done.has(n1)) done.set(n1, { y: y[n - 1], fin: ok[n - 1] });
    // stretches off the ground
    const over = [];
    for (const p of c) { const o = p.d * DECK; for (let q = 0; q < D[o + 12]; q++) { const v = this.w.over[D[o + 11] + q]; over.push(p.at + (p.rev ? p.L - v : v)); } }
    // (a railway keeps to its own level on the ground: a bridge of it ends where the string comes down to that)
    const lift = (i) => wet[i] || y[i] - g[i] > RAISED || (rail && !(y[i] - h[i] < 0.02)), spans = [];
    for (let i = 0; i < n;) {
      if (!lift(i)) { i++; continue; }
      let a = i, b = i, water = false, gap = 0, kn = 0;
      while (b < n && lift(b)) { if (wet[b]) water = true; else gap = Math.max(gap, y[b] - g[b]); if (fix[b]) kn = Math.max(kn, y[b] - g[b]); b++; }
      i = b; b--;
      let ok = water || (a === 0 && up0) || (b === n - 1 && up1);
      if (kn > 0.4) ok = true;                             // (it is known to be up there)
      if (!ok && gap >= MINGAP) {
        ok = true;
        for (const v of over) if (v > s[a] && v < s[b]) { let k = a; while (k < b && s[k + 1] < v) k++; if (y[k] - g[k] < HEADROOM) { ok = false; break; } }
      }
      if (!ok) continue;
      const lost = (i) => fix[i] && y[i] - g[i] > 1.5;     // (known to end up there: it does not come down)
      const c0 = a > 0 ? 1 : !up0 && !wet[0] && !lost(0) ? 1 : 0, c1 = b < n - 1 ? 1 : !up1 && !wet[n - 1] && !lost(n - 1) ? 1 : 0;   // the string touches the ground there
      if (a > 0) a--; if (b < n - 1) b++;
      // (it touches the ground for a few metres only and no other way joins it there: one bridge)
      const l = spans[spans.length - 1], near = l && l.b < a && s[a] - s[l.b] < 12 * WS && !joint.some((v, q) => q % 2 === 0 && v >= l.b && v <= a) && !over.some((v) => v > s[l.b] - 1 && v < s[a] + 1);
      if (near || (l && l.b >= a)) { l.b = b; l.c1 = c1; } else spans.push({ a, b, c0, c1 });
    }
    if (rail) for (let i = 0, q = 0; i < n; i++) { while (q < spans.length && spans[q].b < i) q++; if (!(q < spans.length && spans[q].a <= i) && h[i] === h[i]) y[i] = h[i]; }
    // back to the pieces: profile [s, y] with only the points where it bends, spans [from, to, touches ground, touches ground]
    for (const p of c) {
      const P = { s: [], y: [], spans: [], final: true, bad: null, serial: this.h.serial, known: this.known(p.d) !== null }, e = p.at + p.L;
      for (const q of spans) {
        const a = Math.max(s[q.a], p.at), b = Math.min(s[q.b], e);
        if (b - a < 0.02) continue;
        const u = p.rev ? e - b : a - p.at, v = p.rev ? e - a : b - p.at, ca = a === s[q.a] ? q.c0 : 0, cb = b === s[q.b] ? q.c1 : 0;
        P.spans.push(u, v, p.rev ? cb : ca, p.rev ? ca : cb);
      }
      if (p.rev) { const t = P.spans; P.spans = []; for (let q = t.length - 4; q >= 0; q -= 4) P.spans.push(t[q], t[q + 1], t[q + 2], t[q + 3]); }
      let i0 = 0; while (i0 < n - 1 && s[i0] < p.at - 1e-6) i0++;
      let i1 = i0; while (i1 < n - 1 && s[i1] < e - 1e-6) i1++;
      const S = [], Y = [];
      for (let i = i0; i <= i1; i++) {
        if (!ok[i]) { P.final = false; (P.bad || (P.bad = [])).push(p.rev ? e - s[i] : s[i] - p.at); }
        if (S.length > 1) {          // drop the middle one of three points in line
          const a = S.length - 2, f = (S[a + 1] - S[a]) / (s[i] - S[a]);
          if (Math.abs(Y[a] + (y[i] - Y[a]) * f - Y[a + 1]) < 0.004) { S.pop(); Y.pop(); }
        }
        S.push(s[i]); Y.push(y[i]);
      }
      if (p.rev) for (let i = S.length - 1; i >= 0; i--) { P.s.push(e - S[i]); P.y.push(Y[i]); } else for (let i = 0; i < S.length; i++) { P.s.push(S[i] - p.at); P.y.push(Y[i]); }
      this.prof[p.d] = P;
    }
  }
  /** Heights of deck d: { s, y } the points where its line bends, spans [from, to, …] where it is off the ground. */
  deck(d) {
    const P = this.prof[d];
    if (P && (P.final || P.serial === this.h.serial)) return P;
    this._graph();
    this._solve(this.w.node[this.w.deck[d * DECK + 2] * NODE + 4]);
    return this.prof[d];
  }
  // the ground below deck d at the arc length s
  _groundOf(d, s) { const u = this._under(d); return profileY({ s: u.s, y: u.g }, s); }
  /** From the ways that pass below deck d to its top, where that is least (Infinity: nothing passes there). */
  clearance(d) {
    const D = this.w.deck, o = d * DECK;
    if (!D[o + 12]) return Infinity;
    const P = this.deck(d), u = this._under(d), n = u.s.length;
    let r = Infinity;
    for (let q = 0; q < D[o + 12]; q++) {
      const v = this.w.over[D[o + 11] + q];
      let k = 0;
      while (k < n - 2 && u.s[k + 1] < v) k++;
      const f = u.s[k + 1] > u.s[k] ? Math.max(0, Math.min(1, (v - u.s[k]) / (u.s[k + 1] - u.s[k]))) : 0, e = TileWater.yAt(P, v) - u.g[k] - (u.g[k + 1] - u.g[k]) * f;
      if (e > 1 && e < r) r = e;
    }
    return r;
  }
  /** How thick railway deck d can be, so that all that passes below keeps its room (js/tracks.js). */
  slab(d) {
    const D = this.w.deck, o = d * DECK, a = D[o], e = a + D[o + 1] * 2 - 2, C = this.C, c = this.cum[d], W = this.h.w, T = W.tracks, cells = new Map();
    let r = Infinity;
    if (!T) return r;
    for (let k = a; k < e; k += 2) for (let q = 0, n = Math.ceil((c[(k - a) / 2 + 1] - c[(k - a) / 2]) / 60); q <= n; q++) {
      const g = W._cellCoord(C[k] + (C[k + 2] - C[k]) * q / (n || 1), C[k + 1] + (C[k + 3] - C[k + 1]) * q / (n || 1));
      cells.set(g.gx + ',' + g.gy, [g.gx, g.gy]);
    }
    const P = this.deck(d), had = T.open;
    let x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity;
    for (let k = a; k <= e; k += 2) { x0 = Math.min(x0, C[k]); x1 = Math.max(x1, C[k]); z0 = Math.min(z0, C[k + 1]); z1 = Math.max(z1, C[k + 1]); }
    x0 -= 0.81; z0 -= 0.81; x1 += 0.81; z1 += 0.81;
    for (const [gx, gy] of cells.values()) {
      const S = T._samples(gx, gy);
      if (S) for (const l of S.over.values()) for (const w of l) if (w.x >= x0 && w.x <= x1 && w.z >= z0 && w.z <= z1) for (let k = a; k < e; k += 2) {
        const ex = C[k + 2] - C[k], ez = C[k + 3] - C[k + 1], l2 = ex * ex + ez * ez || 1;
        let t = ((w.x - C[k]) * ex + (w.z - C[k + 1]) * ez) / l2; t = t < 0 ? 0 : t > 1 ? 1 : t;
        if (Math.abs(C[k] + ex * t - w.x) + Math.abs(C[k + 1] + ez * t - w.z) > 0.8) continue;
        const y = TileWater.yAt(P, c[(k - a) / 2] + Math.sqrt(l2) * t) - w.y;
        if (y > 1) r = Math.min(r, y - w.room + SLAB);
      }
    }
    T.open = had;
    return r;
  }
  static yAt(P, s) { return profileY(P, s); }
  /** Height of deck d at arc length s where it is off the ground, NaN where it lies on it. */
  lifted(d, s) {
    const P = this.deck(d);
    if (!P.final) this.open = true;
    for (let q = 0; q < P.spans.length; q += 4) if (s > P.spans[q] - 0.01 && s < P.spans[q + 1] + 0.01) return TileWater.yAt(P, s);
    return NaN;
  }
  /**
   * Crossing c of a track and a way (data.water.cross; −1: neither is a bridge, they cross at (x, z)):
   * { up: the track is on a bridge there, apart: one passes over the other, y: height of the track }.
   */
  crossing(c, x, z) {
    const X = this.w.cross, o = c * 6, T = this.h.w.tracks;
    if (c >= 0) { x = X[o]; z = X[o + 1]; }
    let a = c < 0 || X[o + 2] < 0 ? NaN : this.lifted(X[o + 2], X[o + 3]), b = c < 0 || X[o + 4] < 0 ? NaN : this.lifted(X[o + 4], X[o + 5]);
    const up = a === a;
    let g = this.h.groundAt(x, z);
    if (T) {
      const had = T.open; T.open = false;
      if (!up) a = T.at(x, z);
      if (b !== b) { const w = T.crossed(x, z); if (w) g = w.y0; }        // (the street as it is laid below a bridge)
      if (T.open) this.open = true; T.open = had;
    }
    if (a !== a) a = g;
    if (b !== b) b = g;
    return { up, apart: Math.abs(a - b) > 1.5, y: a };
  }
  /**
   * Cuts a road or pavement record that belongs to a bridge into the parts that lie on the ground and the parts that are
   * a deck. A deck part gets ey (height of its reference line at each of its points), wet (1 at a point over water), over
   * (1 for a piece over water) and touch [first, last]: it meets the ground there. rec: { pts, di, s0, … }; returns [rec]
   * when there is nothing to cut.
   */
  cut(rec) {
    if (!(rec.di >= 0)) return [rec];
    const P = this.deck(rec.di), p = rec.pts, n = p.length >> 1, c = new Float64Array(n);
    if (!P || !P.spans.length) return [rec];
    c[0] = rec.s0;
    for (let i = 1; i < n; i++) { const dx = p[i * 2] - p[i * 2 - 2], dz = p[i * 2 + 1] - p[i * 2 - 1]; c[i] = c[i - 1] + Math.sqrt(dx * dx + dz * dz); }
    const s0 = c[0], s1 = c[n - 1], out = [], W = this._wet(rec.di);
    const isWet = (s) => { for (let q = 0; q < W.length; q += 2) if (s > W[q] + 0.02 && s < W[q + 1] - 0.02) return 1; return 0; };
    const part = (a, b, span) => {
      if (b - a < 0.05) return;
      const at = [a], pts = [], ey = [], wet = [], over = [], sv = [];
      for (let i = 0; i < n; i++) if (c[i] > a + 0.01 && c[i] < b - 0.01) at.push(c[i]);
      if (span >= 0) {
        for (let i = 0; i < P.s.length; i++) if (P.s[i] > a + 0.01 && P.s[i] < b - 0.01) at.push(P.s[i]);
        for (const v of W) if (v > a + 0.01 && v < b - 0.01) at.push(v);
        // on dry ground close enough that the deck can stay above the drawn surface (the same places for a street and its
        // pavements), closer where it meets the ground
        const A = P.spans[span], Z = P.spans[span + 1];
        for (const v of [A + 0.6, A + 1.2, Z - 1.2, Z - 0.6]) if (v > a + 0.05 && v < b - 0.05) at.push(v);
        const high = P.known ? (v) => TileWater.yAt(P, v) - this._groundOf(rec.di, v) > 2.5 : () => false;
        for (let v = Math.floor(a / 2) * 2 + 2; v < b - 0.01; v += 2) if (!high(v) && (v - A < 8 || Z - v < 8 || (v % 6 === 0 && !isWet(v)) || W.some((w) => Math.abs(v - w) < 6))) at.push(v);
      }
      at.push(b); at.sort((x, y) => x - y);
      let k = 0, last = a;
      for (let i = 0; i < at.length; i++) {
        const v = at[i];
        if (i && v - at[i - 1] < 0.01 && i < at.length - 1) continue;
        while (k < n - 2 && c[k + 1] < v) k++;
        const f = c[k + 1] > c[k] ? Math.max(0, Math.min(1, (v - c[k]) / (c[k + 1] - c[k]))) : 0;
        sv.push(v);
        pts.push(p[k * 2] + (p[k * 2 + 2] - p[k * 2]) * f, p[k * 2 + 1] + (p[k * 2 + 3] - p[k * 2 + 1]) * f);
        if (span >= 0) { if (ey.length) over.push(isWet((last + v) / 2)); ey.push(TileWater.yAt(P, v)); wet.push(isWet(v)); last = v; }
      }
      const r = Object.assign({}, rec, { pts: Float64Array.from(pts), len: b - a, s0: a });
      if (span >= 0) {
        const q = P.spans;
        r.ey = Float32Array.from(ey); r.wet = Uint8Array.from(wet); over.push(0); r.over = Uint8Array.from(over);
        r.touch = [q[span + 2] && a - q[span] < 0.02 ? 1 : 0, q[span + 3] && q[span + 1] - b < 0.02 ? 1 : 0];
        if (P.known) r.known = true;
        const B = this._beside(rec.di);
        if (B) {                                           // (a footway of a street bridge: at the edge of its deck)
          r.of = B; r.width = B.half * 2;
          for (let i = 0, k = 0; i < sv.length; i++) {
            while (k < B.s.length - 2 && B.s[k + 1] < sv[i]) k++;
            const f = Math.max(0, Math.min(1, (sv[i] - B.s[k]) / (B.s[k + 1] - B.s[k] || 1)));
            r.pts[i * 2] = B.p[k * 2] + (B.p[k * 2 + 2] - B.p[k * 2]) * f; r.pts[i * 2 + 1] = B.p[k * 2 + 1] + (B.p[k * 2 + 3] - B.p[k * 2 + 1]) * f;
          }
        }
      } else r.di = -1;
      out.push(r);
    };
    let pos = s0;
    for (let q = 0; q < P.spans.length; q += 4) {
      const a = Math.max(s0, P.spans[q]), b = Math.min(s1, P.spans[q + 1]);
      if (b - a < 0.05) continue;
      part(pos, a, -1); part(a, b, q); pos = b;
    }
    part(pos, s1, -1);
    return out;
  }
}
/**
 * Seats a deck part (see cut) on the drawn surface `lat` of its cell: where it meets the ground it starts at that very
 * height (the highest across its width, but for a bank beside it), and over land it never sinks into it. half: reach of the
 * deck to either side of its reference line; wetAt(x, z): is that open water? (An edge of the water that runs askew leaves
 * land under one side of the deck where its line is over the water already.)
 */
export function seatDeck(rd, lat, half, wetAt) {
  const p = rd.pts, n = p.length >> 1, y = rd.ey, c = new Float64Array(n);
  for (let i = 1; i < n; i++) { const dx = p[i * 2] - p[i * 2 - 2], dz = p[i * 2 + 1] - p[i * 2 - 1]; c[i] = c[i - 1] + Math.sqrt(dx * dx + dz * dz); }
  const L = c[n - 1], B = Math.min(12 * WS, L) || 1, inside = (x, z) => x >= lat.x0 && x <= lat.x1 && z >= lat.z0 && z <= lat.z1;
  const end = (i, k) => {
    const x = p[i * 2], z = p[i * 2 + 1], dx = p[k * 2] - x, dz = p[k * 2 + 1] - z, l = Math.sqrt(dx * dx + dz * dz) || 1, h = lat.heightAt(x, z);
    let m = h;
    for (let q = -4; q <= 4; q++) { const a = x + dz / l * half * q / 4, b = z - dx / l * half * q / 4; if (inside(a, b)) { const v = lat.heightAt(a, b); if (v > m && v < h + 0.2) m = v; } }
    return m - y[i];
  };
  const d0 = rd.touch[0] ? end(0, 1) : 0, d1 = rd.touch[1] ? end(n - 1, n - 2) : 0;
  const y0 = rd.known ? new Float64Array(n) : null, y1 = rd.known ? new Float64Array(n) : null;       // (lifts, and the heights before)
  for (let i = 0; i < n; i++) {
    if (d0 && c[i] < B) y[i] += d0 * (1 - c[i] / B);
    if (d1 && L - c[i] < B) y[i] += d1 * (1 - (L - c[i]) / B);
    const x = p[i * 2], z = p[i * 2 + 1], wet = rd.wet[i], top = wet ? y[i] + 0.6 : Infinity;
    if (y1) y1[i] = y[i];
    if (wet && !wetAt) continue;
    let g = wet ? -Infinity : lat.heightAt(x, z);
    if (i > 0 && i < n - 1) {                       // (the ends are shared with the next part: the line itself decides there)
      const dx = p[i * 2 + 2] - p[i * 2 - 2], dz = p[i * 2 + 3] - p[i * 2 - 1], l = Math.sqrt(dx * dx + dz * dz) || 1, nx = dz / l * half, nz = -dx / l * half;
      for (let s = -1; s <= 1; s += 0.25) {
        const a = x + nx * s, b = z + nz * s;
        if (!s || !inside(a, b) || (wetAt && wetAt(a, b))) continue;
        const v = lat.heightAt(a, b);
        if (v > g && v < top) g = v;
      }
      g += 0.02;
    }
    if (y0) { y1[i] = y[i]; y0[i] = Math.max(0, g < y[i] + 1.2 ? g - y[i] : 0); }     // (ground that much higher belongs to something beside it)
    else if (y[i] < g) y[i] = g;
  }
  // no steps where a point had to be lifted: its neighbours follow (not the ends, which the next part shares)
  if (rd.known) {                                   // (its own shape is kept, stairs for example)
    for (let i = 1; i < n - 1; i++) y0[i] = Math.max(y0[i], y0[i - 1] - RISE * (c[i] - c[i - 1]));
    for (let i = n - 2; i > 0; i--) y0[i] = Math.max(y0[i], y0[i + 1] - RISE * (c[i + 1] - c[i]));
    for (let i = 1; i < n - 1; i++) y[i] = y1[i] + y0[i];
    return;
  }
  for (let i = 1; i < n - 1; i++) y[i] = Math.max(y[i], y[i - 1] - RISE * (c[i] - c[i - 1]));
  for (let i = n - 2; i > 0; i--) y[i] = Math.max(y[i], y[i + 1] - RISE * (c[i + 1] - c[i]));
}
// The stretches of a shore piece { p, n, lv, … } whose land side no other water covers, as pieces of the same kind. waters:
// [{ r: outline, y: (x, z) → level }]. Where one covers it and lies lower, a step between the two is put into `steps`.
function uncovered(S, waters, steps) {
  const p = S.p, out = [];
  let bx0 = p[0], bx1 = p[0], bz0 = p[1], bz1 = p[1];
  for (let i = 0; i < S.n; i++) { bx0 = Math.min(bx0, p[i * 2]); bx1 = Math.max(bx1, p[i * 2]); bz0 = Math.min(bz0, p[i * 2 + 1]); bz1 = Math.max(bz1, p[i * 2 + 1]); }
  const near = waters.filter(({ r }) => { let a = Infinity, b = Infinity, c = -Infinity, d = -Infinity; for (let i = 0; i < r.length; i += 2) { a = Math.min(a, r[i]); c = Math.max(c, r[i]); b = Math.min(b, r[i + 1]); d = Math.max(d, r[i + 1]); } return a < bx1 + 0.2 && c > bx0 - 0.2 && b < bz1 + 0.2 && d > bz0 - 0.2; });
  if (!near.length) return [S];
  let q = [], y = [], cut = false, s = S.s0, a0 = 0, a1 = 0, open = false;
  for (let k = 0; k < S.i0; k++) s += Math.sqrt((S.P[k * 2 + 2] - S.P[k * 2]) ** 2 + (S.P[k * 2 + 3] - S.P[k * 2 + 1]) ** 2);
  const put = (x, z, v) => { q.push(x, z); y.push(v); };
  // (a natural bank closes up where another water cuts it off, see buildShore)
  const flush = (end) => { if (y.length > 1) { const p = Float64Array.from(q); out.push(Object.assign({}, S, { p, n: y.length, lv: Float32Array.from(y), P: p, i0: 0, s0: a0, t0: open ? Math.max(a0, S.t0) : S.t0, t1: end ? Math.min(a1, S.t1) : S.t1 })); } q = []; y = []; };
  for (let i = 0; i + 1 < S.n; i++) {
    const ax = p[i * 2], az = p[i * 2 + 1], ex = p[i * 2 + 2] - ax, ez = p[i * 2 + 3] - az, l = Math.sqrt(ex * ex + ez * ez);
    if (l < 1e-6) continue;
    const ox = ax + ez / l * 0.08, oz = az - ex / l * 0.08, T = [0, 1];
    for (const { r } of near) for (let a = 0, n = r.length >> 1, b = n - 1; a < n; b = a++) {
      const hx = r[a * 2] - r[b * 2], hz = r[a * 2 + 1] - r[b * 2 + 1], dn = ex * hz - ez * hx;
      if (Math.abs(dn) < 1e-9) continue;
      const wx = r[b * 2] - ox, wz = r[b * 2 + 1] - oz, t = (wx * hz - wz * hx) / dn, u = (wx * ez - wz * ex) / dn;
      if (t > 0 && t < 1 && u >= 0 && u <= 1) T.push(t);
    }
    T.sort((a, b) => a - b);
    for (let k = 0; k + 1 < T.length; k++) {
      if ((T[k + 1] - T[k]) * l < 0.02 && T.length > 2) continue;
      const m = (T[k] + T[k + 1]) / 2, mx = ox + ex * m, mz = oz + ez * m, v = (t) => S.lv[i] + (S.lv[i + 1] - S.lv[i]) * t;
      const by = near.filter((o) => inRing(o.r, mx, mz));
      if (by.length) {
        cut = true; flush(true); open = true;
        if (steps && !S.rail) {
          const p0x = ax + ex * T[k], p0z = az + ez * T[k], p1x = ax + ex * T[k + 1], p1z = az + ez * T[k + 1];
          let y0 = -Infinity, y1 = -Infinity;
          for (const o of by) { y0 = Math.max(y0, o.y(p0x, p0z)); y1 = Math.max(y1, o.y(p1x, p1z)); }
          stepFace(steps, S.b, Float64Array.of(p1x, p1z, p0x, p0z), [y1, y0], [v(T[k + 1]), v(T[k])]);
        }
        continue;
      }
      if (!y.length) { put(ax + ex * T[k], az + ez * T[k], v(T[k])); a0 = s + l * T[k]; }
      put(ax + ex * T[k + 1], az + ez * T[k + 1], v(T[k + 1])); a1 = s + l * T[k + 1];
    }
    s += l;
  }
  if (!cut) return [S];
  flush(false);
  return out;
}
// the face between two waters along a line, the lower one (level lv at each point) on its right, the higher one (top) on its left
const LEAST = 0.02;
function stepFace(out, b, p, lv, top) {
  if (!lv.some((y, i) => top[i] - y > LEAST)) return;
  out.push({ p, n: lv.length, lv: Float32Array.from(lv), top: Float32Array.from(top), face: FACE.WEIR, rail: false, b, P: p, i0: 0, s0: 0, t0: -Infinity, t1: Infinity });
}
// a shore line { p, y: water level at each point, s0 } cut where it passes the weir st between two basins (TileWater.step)
function atWeir(L, st) {
  const p = L.p, n = p.length >> 1, out = [];
  let q = [], y = [], s = L.s0, s0 = s;
  const side = (x, z) => (x - st.x) * st.nx + (z - st.z) * st.nz;
  const flush = () => { if (y.length > 1) out.push({ p: Float64Array.from(q), y: Float32Array.from(y), s0 }); q = []; y = []; };
  for (let i = 0; i < n; i++) {
    const x = p[i * 2], z = p[i * 2 + 1];
    if (i) {
      const ax = p[i * 2 - 2], az = p[i * 2 - 1], a = side(ax, az), b = side(x, z), l = Math.sqrt((x - ax) ** 2 + (z - az) ** 2);
      if ((a > 0) !== (b > 0)) {
        const f = a / (a - b), cx = ax + (x - ax) * f, cz = az + (z - az) * f;
        q.push(cx, cz); y.push(L.y[i - 1]); flush();
        s0 = s + l * f; q.push(cx, cz); y.push(L.y[i]);
      }
      s += l;
    }
    q.push(x, z); y.push(L.y[i]);
  }
  flush();
  return out;
}

// kinds of bank faces
export const FACE = { CONCRETE: 0, STONE: 1, EARTH: 2, GRAVEL: 3, SAND: 4, POOL: 5, WEIR: 6, ROCK: 7 };
const inRing = (r, x, z) => {
  let c = false;
  for (let i = 0, n = r.length >> 1, j = n - 1; i < n; j = i++) { const a = r[i * 2 + 1], b = r[j * 2 + 1]; if ((a > z) !== (b > z) && x < (r[j * 2] - r[i * 2]) * (z - a) / (b - a) + r[i * 2]) c = !c; }
  return c;
};
// the part of a ring on the side of the line (x, z) that its normal n·s points to
function halfRing(r, x, z, nx, nz, s) {
  const out = [], n = r.length >> 1;
  for (let i = 0, j = n - 1; i < n; j = i++) {
    const a = ((r[j * 2] - x) * nx + (r[j * 2 + 1] - z) * nz) * s, b = ((r[i * 2] - x) * nx + (r[i * 2 + 1] - z) * nz) * s;
    if ((a > 0) !== (b > 0)) { const f = a / (a - b); out.push(r[j * 2] + (r[i * 2] - r[j * 2]) * f, r[j * 2 + 1] + (r[i * 2 + 1] - r[j * 2 + 1]) * f); }
    if (b > 0) out.push(r[i * 2], r[i * 2 + 1]);
  }
  return Float64Array.from(out);
}
// stretches of the line (x, z) + t (−nz, nx) inside a ring: [t0, t1, …]
function chord(r, x, z, nx, nz) {
  const T = [], n = r.length >> 1;
  for (let i = 0, j = n - 1; i < n; j = i++) {
    const a = (r[j * 2] - x) * nx + (r[j * 2 + 1] - z) * nz, b = (r[i * 2] - x) * nx + (r[i * 2 + 1] - z) * nz;
    if ((a > 0) !== (b > 0)) { const f = a / (a - b); T.push(-(r[j * 2] + (r[i * 2] - r[j * 2]) * f - x) * nz + (r[j * 2 + 1] + (r[i * 2 + 1] - r[j * 2 + 1]) * f - z) * nx); }
  }
  return T.sort((p, q) => p - q);
}
/**
 * The open water of a cell. water: records [offset, n, body]…, shore: records [offset, n, run, arc, kind]… of the tile
 * worker (kind 0 a shore, 1 a railing, 2 the mouth of a waterway mapped as a line: whatever its channel does not take up
 * is closed by a wall; 3 the contact of two water areas, 4096 · one + the other instead of a run). Sets on the cell
 *   water    outlines of the water, flat [x, z, …] (collision, props, minimap);  waterBody  the body of each
 *   shores   real shores [{ p, n, lv: water level at each point, face: FACE kind, rail, b, P: the line p is a part of (from
 *            its point i0 on), s0: length along the shore where P starts, t0, t1: lengths at which a natural bank ends at a
 *            wall (±Infinity: it goes on) }], water on the right-hand side; with face WEIR a step between two waters, top: the
 *            level of the higher one at each point
 *   lawns    banks the map leaves blank, for grass: quads [ax, az, bx, bz, cx, cz, dx, dz]…, not cut at the cell
 *   opening  what the ground opens for (js/opening.js) and the water in it: { rings, quads: [{ p: 4 corners, y, b }],
 *            edges: the shores without the weirs, surf: [{ ring, y: level at each vertex, b }] }
 *   probes   [body, x, z, level]… and levelsFinal: to see later whether better data changes anything
 */
TileWater.prototype.fill = function* (cell, water, shore) {
  const B = this.w.body, C = this.C, R = this.w.run, own = [], open = { rings: [], quads: [], edges: null, surf: [] }, probes = [];
  let n = 0, final = true;
  const lv = (b, x, z) => { this.open = false; const y = this.level(b, x, z); if (this.open) final = false; return y; };
  cell.water = []; cell.waterBody = []; cell.shores = []; cell.lawns = []; cell.opening = null;
  for (let i = 0; i < water.length; i += 3) {
    const ring = C.subarray(water[i], water[i] + water[i + 1] * 2), b = water[i + 2], cls = B[b * BODY];
    cell.water.push(ring); cell.waterBody.push(b); open.rings.push(ring); own.push({ r: ring, y: (x, z) => lv(b, x, z) });
    this.open = false;
    const st = cls === STILL ? this.step(b) : null, k = ring.length >> 1;
    if (this.open) final = false;
    const T = st ? chord(ring, st.x, st.z, st.nx, st.nz) : null;
    if (T && T.length > 1) {
      for (const s of [1, -1]) { const r = halfRing(ring, st.x, st.z, st.nx, st.nz, s); if (r.length >= 6) open.surf.push({ ring: r, y: new Float32Array(r.length >> 1).fill(s > 0 ? st.hi : st.lo), b }); }
      // the weir between the two basins, seen from the lower one
      for (let q = 0; q + 1 < T.length; q += 2) if (T[q + 1] - T[q] > 0.05) {
        const p = Float64Array.of(st.x - st.nz * T[q], st.z + st.nx * T[q], st.x - st.nz * T[q + 1], st.z + st.nx * T[q + 1]);
        stepFace(cell.shores, b, p, [st.lo, st.lo], [st.hi, st.hi]);
      }
    } else {
      const y = new Float32Array(k);
      if (cls === RIVER) for (let q = 0; q < k; q++) { y[q] = lv(b, ring[q * 2], ring[q * 2 + 1]); if ((++n & 15) === 0) yield; }
      else y.fill(lv(b, ring[0], ring[1]));
      open.surf.push({ ring, y, b });
      probes.push(b, ring[0], ring[1], y[0]);
    }
    yield;
  }
  // real shores: cut where the kind of bank changes, and at a weir
  for (let i = 0; i < shore.length; i += 5) {
    const p = C.subarray(shore[i], shore[i] + shore[i + 1] * 2), m = p.length >> 1, r = shore[i + 2];
    if (shore[i + 4] === 3) {
      const b = Math.floor(r / 4096), e = r % 4096, y0 = [], y1 = [], q = [];
      for (let k = 0; k < m; k++) { y0.push(lv(b, p[k * 2], p[k * 2 + 1])); y1.push(lv(e, p[k * 2], p[k * 2 + 1])); }
      for (let k = m - 1; k >= 0; k--) q.push(p[k * 2], p[k * 2 + 1]);
      stepFace(cell.shores, b, p, y0, y1); stepFace(cell.shores, e, Float64Array.from(q), y1.slice().reverse(), y0.slice().reverse());
      continue;
    }
    const b = R[r * RUN + 2], c = B[b * BODY], rail = shore[i + 4] === 1, mouth = shore[i + 4] === 2, moat = this.moat(b), st = c === STILL ? this.step(b) : null;
    const y = new Float32Array(m);
    for (let q = 0; q < m; q++) y[q] = lv(b, p[q * 2], p[q * 2 + 1]);
    for (const L of st ? atWeir({ p, y, s0: shore[i + 3] }, st) : [{ p, y, s0: shore[i + 3] }]) {
      if (c === POOL || rail) { cell.shores.push({ p: L.p, n: L.y.length, lv: L.y, face: rail ? -1 : FACE.POOL, rail, b, P: L.p, i0: 0, s0: L.s0, t0: -Infinity, t1: Infinity }); continue; }
      if (mouth) { cell.shores.push({ p: L.p, n: L.y.length, lv: L.y, face: this._faceOf(b, c, moat, true), rail: false, b, P: L.p, i0: 0, s0: L.s0, t0: -Infinity, t1: Infinity }); continue; }
      yield* this._faces(cell.shores, this._shore(r), L, b, c, moat);
    }
    if ((++n & 7) === 0) yield;
  }
  yield* this._lawns(cell);
  // waterways mapped as a line, with the channel the elevation data shows
  if (this.nl) {
    const ch = this.channels(cell.x0, cell.z0, cell.x1, cell.z1);
    yield;
    // no bank where the water of another part lies behind it (a confluence, the mouth of a stream)
    const steps = [], wat = ch.map((c) => {
      const [A, D] = c.sides, m = c.n, mid = new Float64Array(m * 2);
      for (let q = 0; q < m; q++) for (let e = 0; e < 2; e++) mid[q * 2 + e] = (A.p[q * 2 + e] + D.p[(m - 1 - q) * 2 + e]) / 2;
      return { r: c.ring, y: (x, z) => deckAt(mid, A.W, x, z) };
    });
    if (ch.length) { cell.shores = [].concat(...cell.shores.map((S) => S.face === FACE.WEIR ? [S] : uncovered(S, wat, steps))); yield; }
    for (const c of ch) {
      const rest = own.concat(wat.filter((q) => q.r !== c.ring));
      const [A, D] = c.sides, m = c.n, y = A.W, cls = LINEW;
      if (!D.ok || !A.ok) final = false;
      cell.water.push(c.ring); cell.waterBody.push(c.b);
      for (let q = 0; q + 1 < m; q++) {
        const u = (m - 2 - q) * 2, v = u + 2;
        open.quads.push({ p: Float64Array.of(A.p[q * 2], A.p[q * 2 + 1], A.p[q * 2 + 2], A.p[q * 2 + 3], D.p[u], D.p[u + 1], D.p[v], D.p[v + 1]), y: Float32Array.of(y[q], y[q + 1], y[q + 1], y[q]), b: c.b });
      }
      for (const S of c.sides) {
        const s = new Float64Array(m), first = S === A ? c.open0 : c.open1, last = S === A ? c.open1 : c.open0;
        for (let q = 1; q < m; q++) s[q] = s[q - 1] + Math.sqrt((S.p[q * 2] - S.p[q * 2 - 2]) ** 2 + (S.p[q * 2 + 1] - S.p[q * 2 - 1]) ** 2);
        for (let q = 0; q + 1 < m;) {
          let e = q + 1; const w = S.wall[q] || S.wall[q + 1];
          while (e + 1 < m && (S.wall[e] || S.wall[e + 1]) === w) e++;
          cell.shores.push(...uncovered({ p: S.p.subarray(q * 2, e * 2 + 2), n: e - q + 1, lv: S.W.subarray(q, e + 1), face: this._faceOf(c.b, cls, false, !!w), rail: false, room: this.rural ? (x, z) => deckAt(S.p, S.R, x, z) : null, b: c.b, P: S.p, i0: q, s0: 0, t0: q > 0 || (first && !this.rural) ? s[q] : -Infinity, t1: e < m - 1 || last ? s[e] : Infinity }, rest, steps));
          q = e;
        }
        for (let g = 0; g + 1 < m;) { if (!S.rail[g] || !S.rail[g + 1]) { g++; continue; } let f = g + 1; while (f + 1 < m && S.rail[f + 1]) f++; cell.shores.push(...uncovered({ p: S.p.subarray(g * 2, f * 2 + 2), n: f - g + 1, lv: S.W.subarray(g, f + 1), face: -1, rail: true, b: c.b, P: S.p, i0: g, s0: 0, t0: -Infinity, t1: Infinity }, rest)); g = f; }
        if ((++n & 3) === 0) yield;
      }
      // the end of the waterway itself (it goes underground, or rises there): a wall across
      for (const e of [0, 1]) {
        if (!(e ? c.open1 : c.open0)) continue;
        const q = e ? m - 1 : 0, lx = A.p[q * 2], lz = A.p[q * 2 + 1], rx = D.p[(m - 1 - q) * 2], rz = D.p[(m - 1 - q) * 2 + 1], p = e ? Float64Array.of(lx, lz, rx, rz) : Float64Array.of(rx, rz, lx, lz);
        cell.shores.push(...uncovered({ p, n: 2, lv: Float32Array.of(y[q], y[q]), face: this._faceOf(c.b, cls, false, !this.rural), rail: false, b: c.b, P: p, i0: 0, s0: 0, t0: -Infinity, t1: Infinity }, rest, steps));
        if (A.rail[q] || D.rail[m - 1 - q]) cell.shores.push(...uncovered({ p, n: 2, lv: Float32Array.of(y[q], y[q]), face: -1, rail: true, b: c.b, P: p, i0: 0, s0: 0, t0: -Infinity, t1: Infinity }, rest));
      }
    }
    cell.shores.push(...steps);
  }
  if (open.rings.length || open.quads.length) { open.edges = cell.shores.filter((S) => !S.rail && S.face !== FACE.WEIR); cell.opening = open; }
  cell.probes = probes; cell.levelsFinal = final;
};
export const TAPER = 4 * WS;            // a natural bank draws in to a vertical face over this length before a wall
const NATURAL = (f) => f === FACE.EARTH || f === FACE.GRAVEL || f === FACE.SAND || f === FACE.ROCK;
// The faces of one shore line L { p, y, s0 } of run S: pieces of one kind each. Where they meet is a matter of the run alone,
// so the cells on both sides of a border agree.
TileWater.prototype._faces = function* (out, S, L, b, c, moat) {
  const p = L.p, m = L.y.length, arc = new Float64Array(m);
  arc[0] = L.s0;
  for (let q = 1; q < m; q++) arc[q] = arc[q - 1] + Math.sqrt((p[q * 2] - p[q * 2 - 2]) ** 2 + (p[q * 2 + 1] - p[q * 2 - 1]) ** 2);
  const end = arc[m - 1], N = S.n;
  if (end - arc[0] < 1e-3) return;
  let h0 = 0, z = N - 1, n = 0;
  while (z - h0 > 1) { const h = (h0 + z) >> 1; if (S.s[h] > arc[0] + 0.01) z = h; else h0 = h; }
  const kindAt = (h) => { const w = this._bank(S, h) + this._bank(S, h + 1) > 0; return this._faceOf(b, c, moat, w, w && S.F[h] + S.F[h + 1] > 0); };
  const G = [];                          // [arc length, kind] where a kind begins
  let h1 = h0;
  for (let h = h0; h < N - 1 && (h === h0 || S.s[h] < end - 0.01); h++) {
    const k = kindAt(h);
    if (!G.length || G[G.length - 1][1] !== k) G.push([h === h0 ? arc[0] : S.s[h], k]);
    h1 = h;
    if ((++n & 15) === 0) yield;
  }
  // where the first and the last kind end beyond this piece
  let t0 = -Infinity, t1 = Infinity;
  if (NATURAL(G[0][1])) for (let h = h0, a = S.s[h0]; arc[0] - a < TAPER;) {
    let q = h - 1;
    if (q < 0) { if (!S.closed) { if (!this.rural) t0 = a; break; } q = N - 2; }        // (at the border of the map tile; in the hills the slope is the same on both sides)
    if (kindAt(q) !== G[0][1]) { t0 = a; break; }
    a -= S.s[q + 1] - S.s[q]; h = q;
    if (q === h0) break;
  }
  if (NATURAL(G[G.length - 1][1])) for (let h = h1, a = S.s[h1 + 1]; a - end < TAPER;) {
    let q = h + 1;
    if (q > N - 2) { if (!S.closed) { if (!this.rural) t1 = a; break; } q = 0; }
    if (kindAt(q) !== G[G.length - 1][1]) { t1 = a; break; }
    a += S.s[q + 1] - S.s[q]; h = q;
    if (q === h1) break;
  }
  // the line with the points put in where a kind begins and where a natural bank starts to draw in
  const cut = [];
  G.forEach((g, i) => {
    const a = i ? g[0] : t0, e = i + 1 < G.length ? G[i + 1][0] : t1;
    if (i) cut.push(g[0]);
    if (NATURAL(g[1])) { if (e - a > 2 * TAPER) cut.push(a + TAPER, e - TAPER); else if (e - a > 1) cut.push((a + e) / 2); }
  });
  cut.sort((x, y) => x - y);
  const P = [], Y = [], A = [];
  let q = 0;
  while (q < cut.length && !(cut[q] > arc[0] + 0.02)) q++;
  for (let i = 0; i < m; i++) {
    if (i) for (; q < cut.length && cut[q] < arc[i] + 0.02; q++) {
      const f = (cut[q] - arc[i - 1]) / (arc[i] - arc[i - 1]);
      if (cut[q] > arc[i] - 0.02 || cut[q] - A[A.length - 1] < 0.02) continue;
      P.push(p[i * 2 - 2] + (p[i * 2] - p[i * 2 - 2]) * f, p[i * 2 - 1] + (p[i * 2 + 1] - p[i * 2 - 1]) * f); Y.push(L.y[i - 1] + (L.y[i] - L.y[i - 1]) * f); A.push(cut[q]);
    }
    P.push(p[i * 2], p[i * 2 + 1]); Y.push(L.y[i]); A.push(arc[i]);
  }
  const line = Float64Array.from(P), lev = Float32Array.from(Y);
  const at = (a) => { let k = 0; while (k < A.length - 1 && A[k + 1] - a < a - A[k]) k++; return k; };
  for (let i = 0; i < G.length; i++) {
    const k0 = i ? at(G[i][0]) : 0, k1 = i + 1 < G.length ? at(G[i + 1][0]) : A.length - 1;
    if (k1 <= k0) continue;
    out.push({ p: line.subarray(k0 * 2, k1 * 2 + 2), n: k1 - k0 + 1, lv: lev.subarray(k0, k1 + 1), face: G[i][1], rail: false, b, P: line, i0: k0, s0: L.s0, t0: i ? G[i][0] : t0, t1: i + 1 < G.length ? G[i + 1][0] : t1 });
  }
};
// The banks of the palace moats and of the wide rivers that the map says nothing about: grass, as wide as the slope is.
TileWater.prototype._lawns = function* (cell) {
  const R = this.w.run, W = 21 * WS;
  if (this.rural) return;                                                    // (there the ground is green anyway)
  for (let r = 0, c = 0; r < this.nr; r++) {
    const o = r * RUN, b = R[o + 2], k = this.cls(b);
    if (!R[o + 1] || !(k === STILL ? this.moat(b) : k === RIVER && this.width(b) > WIDE) || R[o + 4] - W > cell.x1 || R[o + 6] + W < cell.x0 || R[o + 5] - W > cell.z1 || R[o + 7] + W < cell.z0) continue;
    const S = this._shore(r), p = S.p, moat = this.moat(b);
    const near = (k) => p[k * 2] > cell.x0 - W && p[k * 2] < cell.x1 + W && p[k * 2 + 1] > cell.z0 - W && p[k * 2 + 1] < cell.z1 + W;
    const spot = (k) => {
      this._bank(S, k);
      const i = TileWater.ix(S, k - 1), j = TileWater.ix(S, k + 1), N = [];
      for (const [a, e] of [[i, k], [k, j]]) { if (a < 0 || e < 0) continue; const x = p[e * 2] - p[a * 2], z = p[e * 2 + 1] - p[a * 2 + 1], l = Math.sqrt(x * x + z * z); if (l > 1e-6) N.push(z / l, -x / l); }
      let x = N.length > 2 ? N[0] + N[2] : N[0], z = N.length > 2 ? N[1] + N[3] : N[1];
      const l = Math.sqrt(x * x + z * z) || 1, g = S.G[k] * WS / Math.max(0.5, (x * N[0] + z * N[1]) / l);
      x = p[k * 2] + x / l * g; z = p[k * 2 + 1] + z / l * g;
      return [x, z];
    };
    for (let k = 0; k + 1 < S.n;) {
      if (!near(k) && !near(k + 1)) { k++; continue; }
      let e = k + 1;
      while (e < S.n - 1 && e % 3 && !S.v[e]) e++;                           // (the same quads in every cell)
      const w = this._bank(S, k) + this._bank(S, e);
      if (!w || moat) { const a = spot(k), d = spot(e); cell.lawns.push(p[k * 2], p[k * 2 + 1], p[e * 2], p[e * 2 + 1], d[0], d[1], a[0], a[1]); }   // (a river wall has a street or a terrace behind it)
      k = e;
      if ((++c & 7) === 0) yield;
    }
  }
};
// what the bank of a body looks like
TileWater.prototype._faceOf = function (b, c, moat, wall, dam) {
  if (moat) return FACE.STONE;                                               // 石垣, on grass banks the low stone foot at the waterline
  if (wall && this.rural && !dam && c !== SEA) return FACE.ROCK;             // a gorge, the steep shore of a reservoir; its dam is of concrete
  if (c === STILL) {
    if (this.w.body[b * BODY + 1] === 2) return FACE.CONCRETE;               // a basin or a tank
    // in town the edge of a pond is laid with stones (assumed: the data does not say); in the hills, and around a lake, only steep banks are walled
    return this.rural || this.w.body[b * BODY + 10] > 60000 * WS * WS ? (wall ? FACE.CONCRETE : FACE.EARTH) : FACE.STONE;
  }
  if (wall || (!this.rural && c !== SEA && this.width(b) <= WIDE)) return FACE.CONCRETE;   // (a town river has its revetment where the bank above it is a green slope, too)
  if (c === SEA) return FACE.SAND;
  return this.width(b) > WIDE || this.rural ? FACE.GRAVEL : FACE.EARTH;
};
// scratch of cook()
const CKN = 80 * 80, CK = { e: new Float32Array(CKN), s: new Int8Array(CKN), t: new Float32Array(CKN), d: new Float32Array(CKN), w: new Float32Array(CKN), m: new Float32Array(CKN), l: new Float32Array(CKN) };
