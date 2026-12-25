// Retaining walls: reads data/walls/<x>_<y>.json (one file per map tile of zoom 14) and answers questions about them.
//
// A plain script without imports or exports: it puts one object, TWWalls, on globalThis. That way the same file serves the
// page (import './walldata.js?v=1'), a classic worker (importScripts) and Node (import). Nothing here needs three.js.
//
//   const W = globalThis.TWWalls, store = new W.Store({ base: 'data/walls/', query: '?v=1' });
//   const t = await store.get(tx, ty);      // null: no file, a broken one or no network: nothing is known, nothing is drawn
//   t.each(x0, z0, x1, z1, (part) => t.clip(part, x0, z0, x1, z1, (line, from, to) => …));      // the walls of a cell, cut at its borders
//   const g = W.field([t, …], raster);      // the ground beside the walls: g.at(x, z), see field()
//   t.cross(ax, az, bx, bz)                 // the first wall between two places; t.nearest(x, z, r); t.look(part): assumed material
//   t.strip(part, x0, z0, x1, z1, (S, from, to) => …)      // face and coping of a wall in a cell, ready for triangles
//   t.bank(part)                            // true: no wall but a slope of the ground (2 m or more from foot to head): no face to draw where wallground.js makes the ground
//   t.slope(part)                           // height / run: under about 0.9 one can walk up
//
// World frame of the game: metres, +x east, -z north, y = elevation T.P.
//
// WALLS. A chain is a line without gaps; it consists of parts, each of one kind, with its own heights. The line is the middle
// of the wall's face, seen from above. THE HIGH SIDE IS ON THE LEFT when one walks along the line (at (x, z) with direction
// (dx, dz) the unit vector (dz, -dx) points to the high side). Vertices of part i: k = first[i] … first[i] + count[i] - 1,
//   P[2k], P[2k + 1]  place      F[k]  ground at the foot      H[k]  ground at the head      (H ≥ F)
// The last vertex of a part and the first one of the next part of its chain lie at one place, but may differ in height: the
// lot behind the wall, or the ground in front of it, is stepped there.
//   run[i]   how far the face leans back, foot to head, in metres (0 = upright)
//   kind[i]  KIND, mark[i] MARK, top[i] TOP_IS: what the map shows on the upper edge, ev[i] barrier of the map beside it
//   end0[i], end1[i]  END: how the line begins and ends there
// OPENINGS are places where a wall is interrupted: open[8j …] = x, z, type (OPEN), width, dx, dz (up, across the wall), foot, head.
//   Type 8 is a hole instead: a tunnel, an underpass or a track under a bridge comes out of the wall there; foot = its floor, the wall goes on above it.
// MARK 4, abutment: a railway, street or footway passes over the upper edge of this part, on a bridge that begins there.
(function (root) {
  'use strict';
  var MAGIC = 'TWWALL', VERSION = 1, N = 10000;
  var KIND = ['lot', 'street below', 'street above', 'temple or shrine', 'cemetery', 'castle', 'park', 'school or hospital', 'public', 'sport', 'farm', 'works', 'open', 'wood', 'water', 'stairs'];
  var MARK = ['none', 'river or moat bank', 'side of a railway', 'side of an expressway', 'bridge abutment', 'inside a building', 'scarp'];
  var END = ['free', 'at another wall', 'opening', 'west border', 'east border', 'north border', 'south border', 'goes on'];
  var OPEN = ['', 'street', 'stairs of the map', 'path', 'notch', 'level', 'ramp', 'steep, like stairs', 'mouth of a tunnel', 'track'];
  // frame of js/geo.js
  var LON0 = 139.7671, LAT0 = 35.6812, D = Math.PI / 180, S0 = Math.sin(LAT0 * D), E2 = 0.00669438002290, W0 = Math.sqrt(1 - E2 * S0 * S0), MX = 6378137 / W0 * Math.cos(LAT0 * D) * D, MZ = 6378137 * (1 - E2) / (W0 * W0 * W0) * D;
  function xOf(t, z) { return (t / Math.pow(2, z) * 360 - 180 - LON0) * MX; }
  function zOf(t, z) { return (LAT0 - Math.atan(Math.sinh(Math.PI * (1 - 2 * t / Math.pow(2, z)))) / D) * MZ; }

  var DEC = new Int8Array(128); (function () { var a = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_', i; for (i = 0; i < 128; i++) DEC[i] = -1; for (i = 0; i < 64; i++) DEC[a.charCodeAt(i)] = i; })();
  function Reader(s) { this.s = s; this.p = 0; }
  Reader.prototype.u = function () { var v = 0, m = 1, c; for (;;) { c = DEC[this.s.charCodeAt(this.p++) & 127]; if (!(c >= 0) || this.p > this.s.length) throw new Error('cut off'); v += (c & 31) * m; if (c < 32) return v; m *= 32; } };
  Reader.prototype.i = function () { var v = this.u(); return v & 1 ? -(v + 1) / 2 : v / 2; };
  function sumOf(list) { var h = 0x811c9dc5, i, j, s; for (j = 0; j < list.length; j++) for (s = list[j], i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193); } return h >>> 0; }

  /** Text (or the parsed object) of a file -> tile, or null when it is not a complete file for this map tile. Never throws. */
  function decode(src, tx, ty) {
    try {
      var d = typeof src === 'string' ? JSON.parse(src) : src; if (!d || d.magic !== MAGIC || d.v !== VERSION || !d.c || d.t[0] !== tx || d.t[1] !== ty || sumOf(d.c) !== d.sum) return null;
      return new Tile(d);
    } catch (e) { return null; }
  }
  /**
   * Decoding away from the main thread: a worker calls decode() and, if wanted, tile.prepare(0), posts the tile with buffers(tile) as the transfer list, and
   * the page calls revive(event.data): the plain copy gets its methods back.
   */
  function buffers(t) { var l = [], f = function (o) { for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) { var v = o[k]; if (v && v.buffer && l.indexOf(v.buffer) < 0) l.push(v.buffer); else if (k === '_idx' && v) f(v); } }; if (t) f(t); return l; }
  function revive(o) { return o && o.P && o.first ? Object.setPrototypeOf(o, Tile.prototype) : null; }
  function Tile(d) {
    var tx = this.tx = d.t[0], ty = this.ty = d.t[1], x0 = this.x0 = xOf(tx, 14), x1 = this.x1 = xOf(tx + 1, 14), z0 = this.z0 = zOf(ty, 14), z1 = this.z1 = zOf(ty + 1, 14), ux = (x1 - x0) / N, uz = (z1 - z0) / N;
    var nc = this.chains = d.n[0], np = this.parts = d.n[1], nv = d.n[2], no = this.openings = d.n[3], total = nv + np - nc, c = d.c.map(function (s) { return new Reader(s); }), A = c[0], G = c[1], CX = c[2], CY = c[3], CF = c[4], CR = c[5], K = c[6], S = c[7], E = c[8], O = c[9];
    var P = this.P = new Float32Array(total * 2), F = this.F = new Float32Array(total), H = this.H = new Float32Array(total); this.vertices = total;
    this.first = new Int32Array(np + 1); this.count = new Uint16Array(np); this.chain = new Int32Array(np); this.kind = new Uint8Array(np); this.mark = new Uint8Array(np); this.run = new Float32Array(np); this.top = new Uint8Array(np); this.ev = new Uint8Array(np); this.end0 = new Uint8Array(np); this.end1 = new Uint8Array(np);
    var X = 0, Z = 0, lf = 0, lh = 0, v = 0, p = 0, i, j, k, n, m, dx, dz, a, b, l, w, f0, h0, f1, h1, ends, L = new Float64Array(4096);
    for (i = 0; i < nc; i++) {
      m = A.u(); ends = A.u(); X = Math.round(X) + A.i(); Z = Math.round(Z) + A.i(); dx = 1; dz = 0;
      for (j = 0; j < m; j++, p++) {
        w = K.u(); this.kind[p] = w >> 3; this.mark[p] = w & 7; w = S.u(); this.run[p] = (w >> 3) / 4; this.top[p] = w >> 1 & 3; if (w & 1) this.ev[p] = S.u();
        n = G.u() + 2; if (v + n > total) throw new Error('counts'); if (n > L.length) L = new Float64Array(n * 2); this.first[p] = v; this.count[p] = n; this.chain[p] = i; this.end0[p] = j ? 7 : ends >> 3; this.end1[p] = j < m - 1 ? 7 : ends & 7; L[0] = 0;
        for (k = 0; k < n; k++) {
          if (k) { a = CX.i(); b = CY.i(); if (a || b) { var vx = a * dx - b * dz, vz = a * dz + b * dx; l = Math.sqrt(vx * vx + vz * vz); X += vx; Z += vz; dx = vx / l; dz = vz / l; } else l = 0; L[k] = L[k - 1] + l; }
          P[(v + k) * 2] = x0 + X * ux; P[(v + k) * 2 + 1] = z0 + Z * uz;
        }
        f0 = lf + CF.i(); h0 = lh + CF.i(); f1 = f0 + CF.i(); h1 = h0 + CF.i(); lf = f1; lh = h1; l = L[n - 1] || 1;
        for (k = 0; k < n; k++) { w = L[k] / l; a = f0 + (f1 - f0) * w; b = h0 + (h1 - h0) * w; if (k && k < n - 1) { a += CR.i(); b += CR.i(); } F[v + k] = a / 10; H[v + k] = (a + Math.max(0, b)) / 10; }
        v += n;
      }
      // ends on the border of the map tile: both tiles hold the same numbers
      for (k = 0; k < 2; k++) { w = k ? ends & 7 : ends >> 3; if (w < 3) continue; a = E.u(); f0 = E.i(); h0 = E.u(); b = k ? v - 1 : this.first[p - m]; P[b * 2] = w === 3 ? x0 : w === 4 ? x1 : x0 + (x1 - x0) * a / N; P[b * 2 + 1] = w === 5 ? z0 : w === 6 ? z1 : z0 + (z1 - z0) * a / N; F[b] = f0 / 10; H[b] = (f0 + h0) / 10; }
    }
    if (v !== total || p !== np) throw new Error('counts'); this.first[np] = v;
    var o = this.open = new Float32Array(no * 8), q; X = 0; Z = 0; for (i = 0; i < no; i++) { X += O.i(); Z += O.i(); q = i * 8; o[q] = x0 + X * ux; o[q + 1] = z0 + Z * uz; o[q + 2] = O.u(); o[q + 3] = O.u() / 4; w = O.u() / 32 * Math.PI; o[q + 4] = Math.cos(w); o[q + 5] = Math.sin(w); f0 = O.i(); o[q + 6] = f0 / 10; o[q + 7] = (f0 + O.u()) / 10; }
    this._idx = null;
  }
  Tile.prototype = {
    /** bytes held */
    get bytes() { var s = 0, k, v; for (k in this) if (Object.prototype.hasOwnProperty.call(this, k)) { v = this[k]; if (v && v.byteLength) s += v.byteLength; else if (k === '_idx' && v) s += v.start.byteLength + v.seg.byteLength + v.box.byteLength + v.of.byteLength; } return s; },
    // Squares of 16 m with the pieces (vertex k to k + 1) that touch them. The first question builds it (3 to 11 ms on a desktop computer);
    // prepare(ms) does it beforehand in slices: call it until it returns true.
    prepare: function (ms) {
      if (this._idx) return true; var C = 16, x0 = this.x0, z0 = this.z0, P = this.P, J = this._job, end = ms > 0 ? now() + ms : Infinity, w, h, cnt, seg, of, box, k, e, r, c, p;
      if (!J) { w = Math.ceil((this.x1 - x0) / C) + 1; h = Math.ceil((this.z1 - z0) / C) + 1; J = this._job = { w: w, h: h, cnt: new Uint32Array(w * h + 1), seg: null, of: new Uint32Array(this.vertices), box: new Float32Array(this.parts * 4), pass: 0, p: 0 }; }
      w = J.w; h = J.h; cnt = J.cnt; of = J.of; box = J.box;
      for (; J.pass < 2; J.pass++) {
        seg = J.seg; for (; J.p < this.parts; J.p++) {
          if (!(J.p & 15) && end !== Infinity && now() > end) return false; p = J.p; var a = 1e9, b = 1e9, c1_ = -1e9, d = -1e9;
          for (k = this.first[p], e = k + this.count[p] - 1; k < e; k++) {
            var ax = P[k * 2], az = P[k * 2 + 1], bx = P[k * 2 + 2], bz = P[k * 2 + 3], lx = ax < bx ? ax : bx, hx = ax < bx ? bx : ax, lz = az < bz ? az : bz, hz = az < bz ? bz : az, c0 = Math.max(0, Math.floor((lx - x0) / C)), c1 = Math.min(w - 1, Math.floor((hx - x0) / C)), r0 = Math.max(0, Math.floor((lz - z0) / C)), r1 = Math.min(h - 1, Math.floor((hz - z0) / C)), ex = bx - ax, ez = bz - az, l = ex * ex + ez * ez;
            if (!seg) { of[k] = p; if (lx < a) a = lx; if (hx > c1_) c1_ = hx; if (lz < b) b = lz; if (hz > d) d = hz; }
            for (r = r0; r <= r1; r++) for (c = c0; c <= c1; c++) { if (c1 > c0 && r1 > r0) { var mx = x0 + (c + 0.5) * C, mz = z0 + (r + 0.5) * C, t = ((mx - ax) * ex + (mz - az) * ez) / l; t = t < 0 ? 0 : t > 1 ? 1 : t; if (Math.abs(ax + ex * t - mx) + Math.abs(az + ez * t - mz) > C * 1.01) continue; } if (seg) seg[--cnt[r * w + c]] = k; else cnt[r * w + c]++; }
          }
          if (!seg) { box[p * 4] = a; box[p * 4 + 1] = b; box[p * 4 + 2] = c1_; box[p * 4 + 3] = d; }
        }
        if (!J.pass) { var s = 0; for (k = 0; k < w * h; k++) { s += cnt[k]; cnt[k] = s; } cnt[w * h] = s; J.seg = new Uint32Array(s); } J.p = 0;
      }
      this._job = null; this._mark = new Uint32Array(this.vertices); this._q = 0; this._idx = { C: C, w: w, h: h, start: cnt, seg: J.seg, of: of, box: box }; return true;
    },
    _index: function () { if (!this._idx) this.prepare(0); return this._idx; },
    /** f(part) for every part whose box touches the rectangle */
    each: function (x0, z0, x1, z1, f) { var b = this._index().box, i; for (i = 0; i < this.parts; i++) if (b[i * 4] <= x1 && b[i * 4 + 2] >= x0 && b[i * 4 + 1] <= z1 && b[i * 4 + 3] >= z0) f(i); },
    /** f(vertex k, part) for every piece k … k + 1 near a rectangle (some may lie a little outside); each once */
    pieces: function (x0, z0, x1, z1, f) {
      var I = this._index(), C = I.C, M = this._mark, q = ++this._q, c0 = Math.max(0, Math.floor((x0 - this.x0) / C)), c1 = Math.min(I.w - 1, Math.floor((x1 - this.x0) / C)), r0 = Math.max(0, Math.floor((z0 - this.z0) / C)), r1 = Math.min(I.h - 1, Math.floor((z1 - this.z0) / C)), r, c, i, e, k;
      for (r = r0; r <= r1; r++) for (c = c0; c <= c1; c++) for (i = I.start[r * I.w + c], e = I.start[r * I.w + c + 1]; i < e; i++) { k = I.seg[i]; if (M[k] !== q) { M[k] = q; f(k, I.of[k]); } }
    },
    /**
     * The wall nearest to a place within r: { part, k, t, d, side (1 on the high side, -1 on the low side), across, x, z, foot, head } or null.
     * across: distance from the line of the wall, + on the high side (at a corner or an end smaller than d). ok(part): walls that count.
     * Where a wall ends at another one its last point may lie up to 0.7 m beyond that wall: seen from there the other wall is the one that counts.
     */
    nearest: function (x, z, r, ok) {
      var P = this.P, F = this.F, H = this.H, T = this, best = null, r2 = r * r, bd = r2, bg = 1e18, ba = 0, bk = -1, bt = 0, bp = 0;
      this.pieces(x - r, z - r, x + r, z + r, function (k, p) {
        if (ok && !ok(p)) return; var ax = P[k * 2], az = P[k * 2 + 1], ex = P[k * 2 + 2] - ax, ez = P[k * 2 + 3] - az, l = ex * ex + ez * ez; if (!(l > 0)) return; var t = ((x - ax) * ex + (z - az) * ez) / l; t = t < 0 ? 0 : t > 1 ? 1 : t;
        var dx = x - ax - ex * t, dz = z - az - ez * t, d = dx * dx + dz * dz, g = d; if (d > r2 || d > bg + 1e-3) return;
        if ((t === 0 && T.end0[p] === 1 && k === T.first[p]) || (t === 1 && T.end1[p] === 1 && k === T.first[p] + T.count[p] - 2)) { g = Math.sqrt(d) + 0.7; g *= g; if (g > bg + 1e-3) return; }
        var a = ((x - ax) * ez - (z - az) * ex) / Math.sqrt(l); if (g > bg - 1e-3 && bk >= 0 && Math.abs(a) <= Math.abs(ba)) return; if (g < bg) { bg = g; bd = d; } bk = k; ba = a; bt = t; bp = p;       // at a corner two pieces are equally near: the one seen more from the side knows the side
      });
      if (bk >= 0) best = { part: bp, k: bk, t: bt, d: Math.sqrt(bd), side: ba >= 0 ? 1 : -1, across: ba, x: P[bk * 2] + (P[bk * 2 + 2] - P[bk * 2]) * bt, z: P[bk * 2 + 1] + (P[bk * 2 + 3] - P[bk * 2 + 1]) * bt, foot: F[bk] + (F[bk + 1] - F[bk]) * bt, head: H[bk] + (H[bk + 1] - H[bk]) * bt }; return best;
    },
    /**
     * first wall on the way from a to b: { part, k, t (0 … 1 along the way), up (true: climbs it), x, z, foot, head } or null.
     * y (optional): level of somebody's feet: walls are no obstacle where a mouth (opening type 8) lies at that level
     */
    cross: function (ax, az, bx, bz, ok, y) {
      var P = this.P, F = this.F, H = this.H, self = this, bt = 2, bk = -1, bu = 0, bp = 0; this.pieces(Math.min(ax, bx), Math.min(az, bz), Math.max(ax, bx), Math.max(az, bz), function (k, p) { if (ok && !ok(p)) return; var u = cut(ax, az, bx, bz, P, k), t = T_; if (u >= 0 && t < bt && !(y !== undefined && self.mouth(ax + (bx - ax) * t, az + (bz - az) * t, y, P[k * 2 + 3] - P[k * 2 + 1], P[k * 2] - P[k * 2 + 2]) >= 0)) { bt = t; bk = k; bu = u; bp = p; } });
      if (bk < 0) return null; var ex = P[bk * 2 + 2] - P[bk * 2], ez = P[bk * 2 + 3] - P[bk * 2 + 1]; return { part: bp, k: bk, t: bt, up: (bx - ax) * ez - (bz - az) * ex > 0, x: ax + (bx - ax) * bt, z: az + (bz - az) * bt, foot: F[bk] + (F[bk + 1] - F[bk]) * bu, head: H[bk] + (H[bk + 1] - H[bk]) * bu };
    },
    /** the mouth (opening type 8) at a place on a wall, for feet at level y (left out: at any level): its number j in open[8j …], or -1. nx, nz (optional): direction across the wall that is asked about: a side wall that runs along the tunnel is no mouth */
    mouth: function (x, z, y, nx, nz) { var o = this.open, j, q, dx, dz; for (j = 0; j < this.openings; j++) { q = j * 8; if (o[q + 2] !== 8) continue; dx = x - o[q]; dz = z - o[q + 1]; if (nx !== undefined && Math.abs(nx * o[q + 4] + nz * o[q + 5]) < 0.14 * Math.sqrt(nx * nx + nz * nz)) continue; if (Math.abs(dx * o[q + 5] - dz * o[q + 4]) <= o[q + 3] / 2 + 0.2 && Math.abs(dx * o[q + 4] + dz * o[q + 5]) < 1.5 + o[q + 3] * 0.15 && (y === undefined || (y > o[q + 6] - 1 && y < o[q + 7] - 1))) return j; } return -1; },
    /** sum of the heights of the walls crossed from a to b, + where the way climbs */
    rise: function (ax, az, bx, bz, ok) { var s = 0, P = this.P, F = this.F, H = this.H; this.pieces(Math.min(ax, bx), Math.min(az, bz), Math.max(ax, bx), Math.max(az, bz), function (k, p) { if (!ok || ok(p)) s += riseOf(ax, az, bx, bz, P, F, H, k); }); return s; },
    /** line of part p moved by d metres, + towards the high side, corners mitred; parts that follow each other in a chain meet. -> Float32Array x, z, x, z, … */
    offset: function (p, d) {
      var P = this.P, k0 = this.first[p], n = this.count[p], o = new Float32Array(n * 2), i, k, a, b, ax, az, bx, bz, l, c;
      for (i = 0; i < n; i++) {
        k = k0 + i; a = k; while (i ? a > k0 : 0) { a--; if (P[a * 2] !== P[k * 2] || P[a * 2 + 1] !== P[k * 2 + 1]) break; } b = k; while (i < n - 1 ? b < k0 + n - 1 : 0) { b++; if (P[b * 2] !== P[k * 2] || P[b * 2 + 1] !== P[k * 2 + 1]) break; }
        if (!i && p && this.chain[p - 1] === this.chain[p]) a = k - 2; if (i === n - 1 && p < this.parts - 1 && this.chain[p + 1] === this.chain[p]) b = k + 2;       // k - 1 and k + 1 are the same place there
        ax = P[k * 2] - P[a * 2]; az = P[k * 2 + 1] - P[a * 2 + 1]; bx = P[b * 2] - P[k * 2]; bz = P[b * 2 + 1] - P[k * 2 + 1]; l = Math.sqrt(ax * ax + az * az); if (l > 0) { ax /= l; az /= l; } l = Math.sqrt(bx * bx + bz * bz); if (l > 0) { bx /= l; bz /= l; } if (!ax && !az) { ax = bx; az = bz; } if (!bx && !bz) { bx = ax; bz = az; }
        c = Math.max(0.3, 1 + ax * bx + az * bz); o[i * 2] = P[k * 2] + (az + bz) / c * d; o[i * 2 + 1] = P[k * 2 + 1] - (ax + bx) / c * d;
      }
      return o;
    },
    /**
     * The pieces of part p inside a rectangle: f(line, from, to) with line = Float32Array x, z, foot, head, … ; from, to = true where the piece
     * begins or ends at an end of the part, false on the edge of the rectangle. Rectangles side by side get the same numbers at their common edge.
     */
    clip: function (p, x0, z0, x1, z1, f) {
      var P = this.P, F = this.F, H = this.H, a = this.first[p], e = a + this.count[p] - 1, k, L = null, from = false; function done(to) { if (L && L.length >= 8) f(new Float32Array(L), from, to); L = null; }
      for (k = a; k < e; k++) {
        var ax = P[k * 2], az = P[k * 2 + 1], dx = P[k * 2 + 2] - ax, dz = P[k * 2 + 3] - az, t0 = 0, t1 = 1, i, q, r, t, out = false; for (i = 0; i < 4 && !out; i++) { q = i === 0 ? -dx : i === 1 ? dx : i === 2 ? -dz : dz; r = i === 0 ? ax - x0 : i === 1 ? x1 - ax : i === 2 ? az - z0 : z1 - az; if (q === 0) { if (r < 0) out = true; } else { t = r / q; if (q < 0) { if (t > t0) t0 = t; } else if (t < t1) t1 = t; if (t0 > t1) out = true; } }
        if (out || (t1 <= t0 && (dx || dz))) { done(false); continue; }
        if (t0 > 0) done(false); if (!L) { L = [ax + dx * t0, az + dz * t0, F[k] + (F[k + 1] - F[k]) * t0, H[k] + (H[k + 1] - H[k]) * t0]; from = k === a && t0 === 0; } if (t1 < 1 || dx || dz) L.push(ax + dx * t1, az + dz * t1, F[k] + (F[k + 1] - F[k]) * t1, H[k] + (H[k + 1] - H[k]) * t1); if (t1 < 1) done(false);
      }
      done(true);
    },
    /**
     * What there is to draw of part p inside a rectangle: f(S, from, to) with S = Float32Array of 9 numbers per point:
     *   ax, ay, az  foot of the face, carried on `deep` metres into the ground (0.5 m, leaning walls 1 m, banks 0.3 m)      bx, by, bz  its upper edge, where the high ground ends
     *   cx, cz      back of the coping, `cap` (0.25 m) behind the edge, level by         s           metres along the chain, for a texture that goes on
     * Between two points i, j: face = triangles ai aj bj, ai bj bi, coping = bi bj cj, bi cj ci (counter-clockwise from outside). Where the next part of the chain is
     * higher, lower or leans differently its first point is the last one here: no gap. At the end of a leaning wall the face turns back to the edge (one more point),
     * so nobody looks under it. A bank() needs no face where wallground.js makes the ground. from, to and the common edge of two rectangles: as in clip().
     */
    strip: function (p, x0, z0, x1, z1, f, deep, cap) {
      var T = this, soft = this.bank(p), D = deep !== undefined ? deep : soft ? 0.3 : this.run[p] < 0.5 ? 0.5 : 1, C = cap === undefined ? 0.25 : cap, P = this.P, k0 = this.first[p], n = this.count[p], q = p, s = 0, L = null, from = false, i, m, c, l, dx, dz, last;
      while (q > 0 && this.chain[q - 1] === this.chain[p]) { q--; s += lengthOf(this, q); } m = lines(p);
      function lines(p) { var r = T.run[p] / 2; return { k: T.first[p], a: T.offset(p, -r), b: T.offset(p, r), c: T.offset(p, r + C) }; }
      function point(m, i, t, s) {
        var u = i * 2, j = t > 0 ? u + 2 : u, k = m.k + i, e = t > 0 ? k + 1 : k, F = T.F[k] + (T.F[e] - T.F[k]) * t, H = T.H[k] + (T.H[e] - T.H[k]) * t, ax = m.a[u] + (m.a[j] - m.a[u]) * t, az = m.a[u + 1] + (m.a[j + 1] - m.a[u + 1]) * t, bx = m.b[u] + (m.b[j] - m.b[u]) * t, bz = m.b[u + 1] + (m.b[j + 1] - m.b[u + 1]) * t, g = Math.min(1, D / Math.max(0.05, H - F));
        return [ax + (ax - bx) * g, F - D, az + (az - bz) * g, bx, H, bz, m.c[u] + (m.c[j] - m.c[u]) * t, m.c[u + 1] + (m.c[j + 1] - m.c[u + 1]) * t, s];
      }
      function done(to) { if (L && L.length >= 18) f(new Float32Array(L), from, to); L = null; }
      function side(o, d) { return [L[o + 3], L[o + 1], L[o + 5], L[o + 3], L[o + 4], L[o + 5], L[o + 6], L[o + 7], L[o + 8] + d]; }      // under the edge, at the level of the foot
      for (i = 0; i + 1 < n; i++) {
        c = k0 + i; dx = P[c * 2 + 2] - P[c * 2]; dz = P[c * 2 + 3] - P[c * 2 + 1]; l = Math.sqrt(dx * dx + dz * dz); if (!l) continue; if (!inside(P[c * 2], P[c * 2 + 1], dx, dz, x0, z0, x1, z1)) { done(false); s += l; continue; }
        var t0 = T_, t1 = U_; if (t0 > 0) done(false); if (!L) { L = point(m, i, t0, s + l * t0); from = i === 0 && t0 === 0; if (from && !soft && this.run[p] > 0.13 && this.end0[p] < 3) L = side(0, -this.run[p]).concat(L); else if (from && !soft && this.end0[p] === 7 && p && this.chain[p - 1] === this.chain[p] && this.bank(p - 1)) L = point(lines(p - 1), this.count[p - 1] - 2, 1, s).concat(L); } L.push.apply(L, point(m, i, t1, s + l * t1)); s += l; if (t1 < 1) done(false);
      }
      if (L && this.end1[p] === 7 && p + 1 < this.parts && this.chain[p + 1] === this.chain[p]) { last = L.slice(-9); c = point(lines(p + 1), 0, 0, last[8]); for (i = 0; i < 8; i++) if (Math.abs(c[i] - last[i]) > 0.01) { L.push.apply(L, c); break; } }
      else if (L && !soft && this.run[p] > 0.13 && this.end1[p] < 3) L.push.apply(L, side(L.length - 9, this.run[p]));
      done(true);
    },
    /** mean height of part p from foot to head */
    height: function (p) { return heightOf(this, p); },
    /** how steep the face of part p is: height / run, Infinity when it stands upright. Under about 0.9 (42 degrees) it is a bank one can walk up: the level on it is field().at() */
    slope: function (p) { return this.run[p] > 0.2 ? heightOf(this, p) / this.run[p] : Infinity; },
    /** true: not a wall but a slope of the ground, 2 m or more from foot to head and gentler than about 53 degrees. wallground.js makes it part of the ground mesh, no face is needed */
    bank: function (p) { var b = this._bank || (this._bank = new Uint8Array(this.parts)); return (b[p] || (b[p] = this.run[p] >= 2 && heightOf(this, p) < 1.35 * this.run[p] ? 2 : 1)) === 2; },
    /** what the wall probably looks like: see LOOK. An assumption, except where given says otherwise. The same place always gives the same answer */
    look: function (p) { return look(this, p); }
  };
  // Does the way a … b cross piece k? Place along the piece (0 … 1) or -1; T_ = place along the way. A way through a corner crosses one of the two pieces
  var T_ = 0, U_ = 1;
  // The stretch T_ … U_ of the line from (ax, az) by (dx, dz) that lies in a rectangle; false: none
  function inside(ax, az, dx, dz, x0, z0, x1, z1) { var t0 = 0, t1 = 1, i, q, r, t; for (i = 0; i < 4; i++) { q = i === 0 ? -dx : i === 1 ? dx : i === 2 ? -dz : dz; r = i === 0 ? ax - x0 : i === 1 ? x1 - ax : i === 2 ? az - z0 : z1 - az; if (q === 0) { if (r < 0) return false; } else { t = r / q; if (q < 0) { if (t > t0) t0 = t; } else if (t < t1) t1 = t; if (t0 > t1) return false; } } T_ = t0; U_ = t1; return t1 > t0; }
  function cut(ax, az, bx, bz, P, k) { var cx = P[k * 2], cz = P[k * 2 + 1], ex = bx - ax, ez = bz - az, fx = P[k * 2 + 2] - cx, fz = P[k * 2 + 3] - cz, det = ex * fz - ez * fx; if (Math.abs(det) < 1e-9) return -1; var t = ((cx - ax) * fz - (cz - az) * fx) / det; if (t < 0 || t > 1) return -1; var u = ((cx - ax) * ez - (cz - az) * ex) / det; T_ = t; return u >= 0 && u < 1 ? u : -1; }
  function riseOf(ax, az, bx, bz, P, F, H, k) { var u = cut(ax, az, bx, bz, P, k); if (u < 0) return 0; var h = H[k] - F[k] + (H[k + 1] - F[k + 1] - H[k] + F[k]) * u; return (bx - ax) * (P[k * 2 + 3] - P[k * 2 + 1]) - (bz - az) * (P[k * 2 + 2] - P[k * 2]) > 0 ? h : -h; }
  function now() { return typeof performance !== 'undefined' ? performance.now() : Date.now(); }

  /**
   * GROUND BESIDE WALLS. A pixel of the elevation tiles (zoom 15, 3.9 m) holds the mean height of its area, so a wall is smeared
   * over it. field() takes the walls out again and gives the ground as it is: level terraces that end at the wall, its foot
   * height below, its head height above.
   *   tiles   decoded wall files that cover the window (null ones are skipped)
   *   R       window of the raster: { i0, j0, w, h, data }: pixel (i, j) = data[(j - j0) * w + i - i0], i and j counted over the
   *           whole world at zoom 15 (tile number x 256 + column or row)
   *   ok(tile, part)  walls that count; without it all but those of other modules: river banks, railways, expressways
   * -> pixel(i, j)  height of the terrace the middle of the pixel lies on       at(x, z)  ground at a place      cook()  all pixels at once
   */
  function field(tiles, R, ok) { return new Field(tiles, R, ok); }
  function Field(tiles, R, ok) {
    this.tiles = tiles.filter(function (t) { return !!t; }); this.R = R; this.ok = this.tiles.map(function (t) { return function (p) { return ok ? ok(t, p) : t.mark[p] < 1 || t.mark[p] > 3; }; }); var n = R.w * R.h, i; this.c = new Float32Array(n); this.done = new Uint8Array(n); this.X = new Float64Array(R.w); this.Z = new Float64Array(R.h);
    for (i = 0; i < R.w; i++) this.X[i] = xOf((R.i0 + i + 0.5) / 512, 14); for (i = 0; i < R.h; i++) this.Z[i] = zOf((R.j0 + i + 0.5) / 512, 14); this.hx = R.w > 1 ? (this.X[1] - this.X[0]) / 2 : 1.93; this.hz = R.h > 1 ? (this.Z[1] - this.Z[0]) / 2 : 1.93; this.list = []; this.n = 0;
  }
  Field.prototype = {
    // pieces near a box
    _near: function (x0, z0, x1, z1) { var L = this.list, self = this, n = 0, q; for (q = 0; q < this.tiles.length; q++) { var T = this.tiles[q], P = T.P, ok = this.ok[q]; if (x1 < T.x0 - 1 || x0 > T.x1 + 1 || z1 < T.z0 - 1 || z0 > T.z1 + 1) continue; T.pieces(x0, z0, x1, z1, function (k, p) { var a = P[k * 2], b = P[k * 2 + 2], c = P[k * 2 + 1], d = P[k * 2 + 3]; if ((a < x0 && b < x0) || (a > x1 && b > x1) || (c < z0 && d < z0) || (c > z1 && d > z1) || !ok(p)) return; L[n++] = T; L[n++] = k; }); } self.n = n; return n; },
    _rise: function (ax, az, bx, bz) { var s = 0, L = this.list, i; for (i = 0; i < this.n; i += 2) s += riseOf(ax, az, bx, bz, L[i].P, L[i].F, L[i].H, L[i + 1]); return s; },
    pixel: function (i, j) { var R = this.R; i -= R.i0; j -= R.j0; if (i < 0 || j < 0 || i >= R.w || j >= R.h) return NaN; return this._px(j * R.w + i, i, j); },
    _px: function (o, i, j) { if (this.done[o]) return this.c[o]; var x = this.X[i], z = this.Z[j], hx = this.hx, hz = this.hz, v = this.R.data[o], s = 0, a, b; if (this._near(x - hx, z - hz, x + hx, z + hz)) { for (a = 0; a < 4; a++) for (b = 0; b < 4; b++) s += this._rise(x, z, x + (a - 1.5) / 2 * hx, z + (b - 1.5) / 2 * hz); v -= s / 16; } this.done[o] = 1; return this.c[o] = v; },
    cook: function () { var R = this.R, i, j; for (j = 0; j < R.h; j++) for (i = 0; i < R.w; i++) this._px(j * R.w + i, i, j); return this.c; },
    /** ground without the last metres before a wall being drawn to its foot or head */
    terrace: function (x, z) {
      var R = this.R, a = (x - this.X[0]) / (this.hx * 2), Z = this.Z, j = Math.floor((z - Z[0]) / (this.hz * 2)), i, s, u, k, v = 0, w, c = [0, 0, 0, 0]; i = Math.floor(a); if (i < 0) i = 0; if (i > R.w - 2) i = R.w - 2; if (j < 0) j = 0; if (j > R.h - 2) j = R.h - 2; while (j > 0 && Z[j] > z) j--; while (j < R.h - 2 && Z[j + 1] <= z) j++; s = a - i; u = (z - Z[j]) / (Z[j + 1] - Z[j]); s = s < 0 ? 0 : s > 1 ? 1 : s; u = u < 0 ? 0 : u > 1 ? 1 : u;
      for (k = 0; k < 4; k++) c[k] = this._px((j + (k >> 1)) * R.w + i + (k & 1), i + (k & 1), j + (k >> 1));
      this._near(Math.min(x, this.X[i]), Math.min(z, Z[j]), Math.max(x, this.X[i + 1]), Math.max(z, Z[j + 1])); for (k = 0; k < 4; k++) { w = (k & 1 ? s : 1 - s) * (k >> 1 ? u : 1 - u); if (w) v += w * (c[k] - (this.n ? this._rise(x, z, this.X[i + (k & 1)], Z[j + (k >> 1)]) : 0)); } return v;
    },
    at: function (x, z) { var v = this.terrace(x, z), n = this.wall(x, z, 3 + 5), r, a, l, e; if (!n) return v; r = n.tile.run[n.part] / 2; a = n.d > 1e-6 ? n.across / n.d : n.side; a = a < -1 ? -1 : a > 1 ? 1 : a; if (n.t > 0 && n.t < 1) a = n.side; l = n.d < r ? n.d / r * a : a; l = (n.foot + n.head) / 2 + (n.head - n.foot) / 2 * l; e = n.d - r; e = e <= 0 ? 0 : e / 3; return e >= 1 ? v : l + (v - l) * e; },
    /**
     * ROOM OF A STREET between its walls. The walls are measured, the middle line of a street in the map is often 1 to 3 m off, so a street drawn with
     * its full width around that line may stand in a wall, or the line itself slips to the wrong side of it for some metres.
     *   line  x, z, x, z, … middle line       half  half the width the street would like to have
     * -> null when no wall is near (draw it as always), or { n, x, z, nx, nz, left, right }: places at most 4 m apart, the unit vector to the left, and how far
     *    the street reaches to the left and to the right of the line there (may be negative: then both edges lie on one side of it). The width stays
     *    2 x half where there is room for it, otherwise the street is as narrow as it really is. Edges: (x + nx left, z + nz left), (x - nx right, z - nz right).
     */
    room: function (line, half) {
      var X = [], Z = [], U = [], V = [], i, j, n = line.length / 2, a, b, l, m, M = 2 * half + 3, MARGIN = 0.1, self = this, lo, hi, side, any = false, q, e;
      for (i = 0; i < n; i++) { if (i && !(Math.abs(line[i * 2] - line[i * 2 - 2]) + Math.abs(line[i * 2 + 1] - line[i * 2 - 1]) > 1e-3)) continue; if (X.length) { a = X[X.length - 1]; b = Z[Z.length - 1]; l = Math.sqrt(Math.pow(line[i * 2] - a, 2) + Math.pow(line[i * 2 + 1] - b, 2)); m = Math.ceil(l / 4); for (j = 1; j < m; j++) { X.push(a + (line[i * 2] - a) * j / m); Z.push(b + (line[i * 2 + 1] - b) * j / m); } } X.push(line[i * 2]); Z.push(line[i * 2 + 1]); }
      n = X.length; if (n < 2) return null; for (i = 0; i < n; i++) { a = X[Math.min(n - 1, i + 1)] - X[Math.max(0, i - 1)]; b = Z[Math.min(n - 1, i + 1)] - Z[Math.max(0, i - 1)]; l = Math.sqrt(a * a + b * b) || 1; U.push(b / l); V.push(-a / l); }
      // first wall from place i to one side (s = 1 left, -1 right), beginning at distance d0; up: only one that climbs (true) or falls (false)
      function look_(i, s, d0, up) { var x = X[i], z = Z[i], u = U[i] * s, v = V[i] * s, k, c, best = null; for (k = 0; k < self.tiles.length; k++) { c = self.tiles[k].cross(x + u * d0, z + v * d0, x + u * M, z + v * M, function (p) { return self.ok[k](p) && self.tiles[k].mark[p] !== 5; }); if (c && (up === undefined || c.up === up)) { c.at = d0 + (M - d0) * c.t; c.half = self.tiles[k].run[c.part] / 2 + MARGIN; if (!best || c.at < best.at) best = c; } } return best; }
      // does the line itself slip through a wall and come back?
      side = new Int8Array(n); e = []; for (i = 1; i < n; i++) for (q = 0; q < this.tiles.length; q++) { a = this.tiles[q].cross(X[i - 1], Z[i - 1], X[i], Z[i], this._notHouse(q)); if (a) e.push({ i: i, up: a.up, h: a.head - a.foot }); }
      for (i = 0; i + 1 < e.length; i++) { a = e[i]; b = e[i + 1]; if (a.up !== b.up && (b.i - a.i) * 4 < 100 && b.i - a.i < n - (b.i - a.i) && Math.min(a.h, b.h) > 0.4 * Math.max(a.h, b.h)) { for (j = a.i; j < b.i; j++) side[j] = a.up ? 1 : -1; i++; } }       // 1: it has climbed to the wrong side, -1: it has dropped there
      lo = new Float64Array(n); hi = new Float64Array(n);
      for (i = 0; i < n; i++) {
        var L, R; if (side[i]) { L = look_(i, 1, 0, side[i] < 0); R = look_(i, -1, 0, side[i] < 0); if (L && (!R || L.at <= R.at)) { a = L.at + L.half; q = look_(i, 1, L.at + 0.05); lo[i] = a; hi[i] = q ? Math.max(a + 0.5, q.at - q.half) : M; any = true; continue; } if (R) { a = R.at + R.half; q = look_(i, -1, R.at + 0.05); hi[i] = -a; lo[i] = q ? Math.min(-a - 0.5, -(q.at - q.half)) : -M; any = true; continue; } }
        L = look_(i, 1, 0); R = look_(i, -1, 0); hi[i] = L ? Math.max(0.2, L.at - L.half) : M; lo[i] = R ? -Math.max(0.2, R.at - R.half) : -M; if (hi[i] < half || lo[i] > -half) any = true;
      }
      if (!any) return null; var C = new Float64Array(n), W = new Float64Array(n), h, k, o = { n: n, x: new Float32Array(X), z: new Float32Array(Z), nx: new Float32Array(U), nz: new Float32Array(V), left: new Float32Array(n), right: new Float32Array(n) };
      for (i = 0; i < n; i++) { h = hi[i]; l = lo[i]; for (k = -1; k <= 1; k += 2) { j = i + k; if (j >= 0 && j < n && Math.min(h, hi[j]) - Math.max(l, lo[j]) > 1) { h = Math.min(h, hi[j]); l = Math.max(l, lo[j]); } } if (h - l >= 2 * half) { C[i] = Math.min(h - half, Math.max(l + half, 0)); W[i] = half; } else { C[i] = (h + l) / 2; W[i] = (h - l) / 2; } }
      for (k = 0; k < 2; k++) { a = C.slice(); b = W.slice(); for (i = 0; i < n; i++) { j = Math.max(0, i - 1); m = Math.min(n - 1, i + 1); C[i] = (a[j] + 2 * a[i] + a[m]) / 4; W[i] = (b[j] + 2 * b[i] + b[m]) / 4; } }
      for (i = 0; i < n; i++) { o.left[i] = C[i] + W[i]; o.right[i] = W[i] - C[i]; } return o;
    },
    _notHouse: function (q) { var T = this.tiles[q], ok = this.ok[q]; return function (p) { return ok(p) && T.mark[p] !== 5; }; },
    /** the nearest wall that counts, over all tiles: as nearest() and tile */
    wall: function (x, z, r) { var b = null, q, n; for (q = 0; q < this.tiles.length; q++) { var T = this.tiles[q]; if (x < T.x0 - r || x > T.x1 + r || z < T.z0 - r || z > T.z1 + r) continue; n = T.nearest(x, z, r, this.ok[q]); if (n && (!b || n.d < b.d)) { b = n; b.tile = T; } } return b; }
  };

  // ---- ASSUMED LOOK. No source says what a wall is made of or when it was built (only a few barriers of the map do: given). These are the usual ways of
  // building by place, use, height and batter: natural stone and tuff in the old quarters inside the Yamanote line, concrete blocks laid diagonally
  // (間知ブロック) on leaning walls, plain or patterned concrete on upright ones, hollow blocks on low ones, slope frames and grass on high leaning ones.
  var MATERIAL = ['concrete', 'concrete blocks, diagonal', 'natural stone, diagonal', 'tuff (Oya)', 'cobbles', 'hollow blocks', 'large cut stone', 'patterned concrete', 'rough stone', 'slope frame', 'grass', 'sprayed concrete', 'earth and rock'];
  var ON_TOP = ['nothing', 'curb', 'block wall', 'fence', 'guard rail', 'pipe rail', 'hedge', 'high net', 'stone fence'], TOP_H = [0, 0.15, 1.2, 1.2, 0.8, 1.1, 1.3, 4, 1];
  function rnd(x, z, q) { var h = Math.imul(Math.round(x * 2) ^ 0x9e3779b9, 0x85ebca6b) ^ Math.imul(Math.round(z * 2) + 0x3c6ef372 + q, 0xc2b2ae35); h ^= h >>> 15; h = Math.imul(h, 0x2c1b3c6d); h ^= h >>> 12; h = Math.imul(h, 0x297a2d39); h ^= h >>> 15; return (h >>> 0) / 4294967296; }
  function pick(r, t) { var s = 0, i; for (i = 1; i < t.length; i += 2) s += t[i]; r *= s; for (i = 0; i < t.length; i += 2) { r -= t[i + 1]; if (r < 0) return t[i]; } return t[t.length - 2]; }
  function lengthOf(t, p) { var P = t.P, k = t.first[p], e = k + t.count[p] - 1, l = 0; for (; k < e; k++) l += Math.sqrt(Math.pow(P[k * 2 + 2] - P[k * 2], 2) + Math.pow(P[k * 2 + 3] - P[k * 2 + 1], 2)); return l; }
  function heightOf(t, p) { var P = t.P, a = t.first[p], e = a + t.count[p] - 1, H = 0, l = 0, i, d; for (i = a; i < e; i++) { d = Math.sqrt(Math.pow(P[i * 2 + 2] - P[i * 2], 2) + Math.pow(P[i * 2 + 3] - P[i * 2 + 1], 2)); H += d * (t.H[i] - t.F[i] + t.H[i + 1] - t.F[i + 1]) / 2; l += d; } return l ? H / l : t.H[a] - t.F[a]; }
  function look(t, p) {
    // a wall on both sides of an abutment is one wall: the look of the first piece
    while (p > 1 && t.mark[p] !== 4 && t.mark[p - 1] === 4 && t.chain[p - 2] === t.chain[p] && t.mark[p - 2] === t.mark[p] && t.kind[p - 2] === t.kind[p] && t.run[p - 2] === t.run[p] && t.top[p - 2] === t.top[p] && t.ev[p - 2] === t.ev[p]) p -= 2;
    var k0 = t.first[p], n = t.count[p], P = t.P, x = P[k0 * 2], z = P[k0 * 2 + 1], H = heightOf(t, p), i, kind = t.kind[p], run = t.run[p], g, m = -1, o = 0, given = 0, ev = t.ev[p] & 7, em = t.ev[p] >> 3, top = t.top[p];
    g = run > 0.2 ? H / run : 99;
    // the seed is the end of the part on the border of the map tile, if it has one: the same wall goes on in the next file
    if (t.end1[p] > 2 && t.end1[p] < 7) { i = k0 + n - 1; x = P[i * 2]; z = P[i * 2 + 1]; } var r1 = rnd(x, z, 1), r2 = rnd(x, z, 2), r3 = rnd(x, z, 3), inner = Math.sqrt(Math.pow(x + 2200, 2) + Math.pow(z + 1200, 2)) < 6500, wards = x > -16500, west = x < -22000;
    if (ev === 1 || ev === 5) { m = em === 2 ? 2 : em === 3 ? 5 : em === 1 ? 0 : -1; if (m >= 0) given = 1; }
    if (m < 0) {
      if (t.mark[p] === 4) m = pick(r1, [0, 8, 6, 1]); else if (kind === 5) m = 6; else if (kind === 13) m = run >= 1 || r1 < 0.6 ? 12 : pick(r1, [8, 1, 2, 1]); else if (run >= 2 && g < 1.35) m = H > 5 ? pick(r1, [9, 4, 10, 5, 11, 1]) : 10; else if (kind === 3) m = pick(r1, [2, 5, 8, 2, 0, 2, 3, 1]); else if (kind === 6) m = pick(r1, [2, 3, 1, 3, 8, 1.5, 0, 2.5]);
      else if (H < 1) m = pick(r1, wards ? [0, 4, 5, 4, 3, 1, 2, 1] : [0, 4, 5, 5, 3, 0.5]); else if (H > 6) m = g < 4.5 ? pick(r1, [1, 6, 0, 2, 2, 2]) : 0;
      else if (g < 4.5 || run > 0.45) m = pick(r1, inner ? [2, 4, 1, 4, 0, 1, 4, 0.4] : wards ? [1, 5, 2, 2.5, 0, 1.5, 4, 0.4] : [1, 7, 0, 2, 2, 1, 4, west ? 0.6 : 0.2]);
      else m = pick(r1, kind >= 7 && kind <= 9 ? [0, 6, 1, 2, 2, 1.5] : inner ? [0, 4.5, 3, 2, 2, 2.5, 7, 1] : wards ? [0, 5, 3, 1.8, 2, 1, 7, 1.2, 1, 1] : [0, 6, 7, 1.5, 3, 0.6, 1, 1.9]);
    }
    if (t.mark[p] === 4) o = 0;
    else if (ev && ev < 5) { o = ev === 1 ? 2 : ev === 2 ? 3 : ev === 3 ? 6 : 4; given |= 2; }
    else if (t.mark[p] === 5 || top === 1 || m === 10 || m === 12 || kind === 5 || kind === 10 || kind === 13) o = 0;
    else if (kind === 2 || top > 1) o = H < 0.6 ? 0 : top === 3 ? (H > 2 ? 5 : 4) : pick(r2, [4, 3, 5, 5, 3, 3]);
    else if (H < 0.7) o = pick(r2, [0, 5, 2, 2.5, 3, 1.5, 6, 1]); else if (kind === 3 || kind === 4) o = pick(r2, [8, 3, 2, 3, 3, 3, 6, 1]); else if (kind === 6) o = pick(r2, [3, 5, 6, 2, 5, 2, 0, 1]); else if (kind === 7 || kind === 9 || kind === 11) o = pick(r2, [7, 7, 2, 1.5, 3, 1.5]);
    else o = pick(r2, wards ? [2, 4, 3, 4, 6, 1.2, 1, 0.8] : [2, 3, 3, 5, 6, 1.2, 1, 0.8]);
    var a = [[5, 45], [25, 40], [45, 45], [55, 40], [50, 40], [30, 25], [200, 180], [5, 30], [50, 60], [10, 40], [20, 40], [15, 40], [0, 0]][m];
    return { material: m, onTop: o, topH: TOP_H[o], age: Math.round(a[0] + a[1] * r3), given: given, height: H, batter: run > 0.2 ? run / Math.max(H, 0.3) : 0 };
  }

  // ---- files. Map tiles that have one: rows of zoom 14 with ranges of columns
  var FILES = /*FILES*/'6443:14525 6444:14521-14523,14525-14526,14530-14532,14542,14547-14549,14552-14556 6445:14520,14523,14526,14528-14534,14540-14542,14546-14558 6446:14529-14534,14537-14542,14544-14558 6447:14523,14531-14533,14535,14538-14558 6448:14521,14523-14524,14528,14530-14559 6449:14521-14522,14524-14525,14528,14530-14559 6450:14519,14523-14524,14530,14533-14559 6451:14529-14559 6452:14530-14558 6453:14529-14558 6454:14527,14529-14557 6455:14528,14531-14540,14544-14553 6456:14529-14530,14532-14540,14546-14552 6457:14535-14541,14548-14553 6458:14536-14540,14548-14552 6459:14537-14540,14549-14552 6460:14538-14540,14553 6461:14539-14540'/*END*/;
  var has = (function () { var m = null; return function (tx, ty) { if (!m) { m = {}; FILES.split(' ').forEach(function (r) { var a = r.split(':'); if (a[1]) m[a[0]] = a[1].split(',').map(function (q) { return q.split('-').map(Number); }); }); } var r = m[ty], i; if (!FILES) return true; if (r) for (i = 0; i < r.length; i++) if (tx >= r[i][0] && tx <= r[i][r[i].length - 1]) return true; return false; }; })();
  /** Loads files on demand and keeps the last ones. o: { base, query, fetch (address -> Promise of a Response or of the text), max: number of files kept } */
  function Store(o) { o = o || {}; this.base = o.base || 'data/walls/'; this.query = o.query || ''; this.max = o.max || 12; this.fetch = o.fetch || function (u) { return fetch(u); }; this.map = new Map(); }
  Store.prototype = {
    /** file of the map tile (tx, ty) of zoom 14 -> Promise of the tile or of null (no file, a broken one, no network). A failed load is tried again on the next call after 30 s */
    get: function (tx, ty) {
      var k = tx + '_' + ty, m = this.map, e = m.get(k), self = this, t = Date.now(); if (e && !(e.bad && t - e.t > 30000)) { m.delete(k); m.set(k, e); return e.p; } if (!has(tx, ty)) return Promise.resolve(null);
      e = { p: null, v: undefined, bad: false, t: t }; e.p = Promise.resolve().then(function () { return self.fetch(self.base + k + '.json' + self.query); }).then(function (r) { if (typeof r === 'string') return r; if (!r || r.status === 404) return null; if (!r.ok) throw new Error('status'); return r.text(); }).then(function (s) { return s === null ? null : decode(s, tx, ty) || (e.bad = true, null); }).catch(function () { e.bad = true; return null; }).then(function (v) { e.v = v; return v; });
      m.set(k, e); while (m.size > this.max) m.delete(m.keys().next().value); return e.p;
    },
    /** what is loaded already, without waiting: the tile, null, or undefined when it is not there yet */
    peek: function (tx, ty) { if (!has(tx, ty)) return null; var e = this.map.get(tx + '_' + ty); return e ? e.v : undefined; }
  };

  root.TWWalls = { MAGIC: MAGIC, VERSION: VERSION, KIND: KIND, MARK: MARK, END: END, OPEN: OPEN, MATERIAL: MATERIAL, ON_TOP: ON_TOP, decode: decode, buffers: buffers, revive: revive, field: field, look: look, has: has, Store: Store, Tile: Tile, xOf: xOf, zOf: zOf };
})(typeof globalThis !== 'undefined' ? globalThis : self);
