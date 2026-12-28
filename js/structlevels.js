// Heights of all ways that are not simply on the ground: railways, expressways, roads, footways and stairs, and pedestrian decks.
// Finds the ways of a decoded map tile in the data by position, direction, class and layer. The files are those of structdata.js, which has to be loaded first:
//
//   const t = await R.ready(tx, ty);                   // see structdata.js; t.levels is a tile of this reader or null
//   const rs = t.ways([{ pts, class, subclass, brunnel, layer, oneway, ramp }, ...]);     // all lines of the map tile at once
//   const r = t.levels.match(points, { class: 'path', subclass: 'footway', brunnel: 'bridge', layer: 1, oneway: 0 });      // a single one
//
// A plain script without imports or exports: it puts one object, TWLevels, on globalThis. The same file serves the page
// (import './structlevels.js?v=N'), a classic worker (importScripts) and Node (import). No three.js.
//
// World frame of the game: metres, +x east, -z north, y = elevation T.P. "Left" is seen from above in the direction of the line.
// A damaged block is the same as "nothing known": no function here throws because of data.
(function (root) {
  'use strict';
  var B7 = root.TWStruct, QS = 0.25, QY = 0.02, NONE = -1; if (!B7) return; var Bytes = B7.Bytes;
  // what a stretch is (index = code in the file)
  var DOWN = [0.35, 0.8, 1.4, 2.3]; // metres the sides of a raised surface go down to end inside the body below it
  var KIND = ['ground', 'viaduct', 'bridge', 'ramp', 'embankment', 'cutting', 'underpass', 'tunnel', 'footbridge', 'deck', 'indoor'];
  var SRC = ['measured', 'interpolated', 'model', 'assumed'];
  // class groups that never answer for each other
  var RAIL = 0, ROAD = 1, FOOT = 2, STEPS = 3, MOTORWAY = 4;
  function groupOf(c) { return c < 10 ? RAIL : c < 20 ? MOTORWAY : c < 40 ? ROAD : c === 48 ? STEPS : FOOT; }
  var CLASS = { motorway: 10, trunk: 20, primary: 22, secondary: 24, tertiary: 26, minor: 28, service: 29, track: 30, raceway: 31, busway: 31, bus_guideway: 31 };
  var PATH = { footway: 40, path: 41, pedestrian: 42, cycleway: 43, corridor: 44, bridleway: 45, platform: 46, steps: 48 };
  var RAILS = { subway: 1, light_rail: 2, monorail: 3, tram: 4, funicular: 5 };
  /** class and subclass of the map tile -> code; -1: not a way */
  function classCode(cls, sub, ramp) {
    cls = String(cls || ''); if (cls.length > 13 && cls.slice(-13) === '_construction') cls = cls.slice(0, -13);
    if (cls === 'rail' || cls === 'transit') return RAILS[sub] || 0;
    if (cls === 'path') return PATH[sub] || 41;
    var c = CLASS[cls];
    return c === undefined ? NONE : ramp && c < 28 ? c + 1 : c;
  }

  // ------------------------------------------------------------------ a tile
  /** north-west corner of a map tile (zoom 14) in decimetres of the world frame */
  function origin(tx, ty) { return [Math.round(B7.xOf(tx, 14) * 10), Math.round(B7.zOf(ty, 14) * 10)]; }
  function sgn(o) { return o === 1 || o === '1' || o === true ? 1 : o === -1 || o === '-1' ? 3 : 0; }

  /** bytes of one tile -> Tile or null */
  function decode(b, tx, ty) {
    try { return new Tile(b, +tx, +ty); } catch (e) { return null; }
  }
  /** a tile that came from the worker as plain data gets its methods back */
  function revive(o) { return o && o.xz && o.rv ? Object.setPrototypeOf(o, Tile.prototype) : null; }
  function Tile(b, tx, ty) {
    var i, j, k, all = new Bytes(b), q = all.parts(9), flat = q[0], num = q[1], pos = q[2], ks_ = q[3], ky_ = q[4], byt = q[5], cut_ = q[6], es_ = q[7], ev_ = q[8]; all.done();
    var O = origin(tx, ty), n = num.u(), np = 0, nk = 0, x = 0, z = 0, y0 = 0;
    this.tx = tx; this.ty = ty; this.n = n; this.ox = O[0] / 10; this.oz = O[1] / 10;
    var cls = this.cls = new Uint8Array(n), br = this.br = new Uint8Array(n), lay = this.lay = new Int8Array(n), ow = this.ow = new Uint8Array(n), P0 = this.p0 = new Int32Array(n + 1), H0 = this.h0 = new Int32Array(n + 1), R0 = this.r0 = new Int32Array(n + 1);
    var MO = [], M0 = this.m0 = new Int32Array(n + 1), XZ = [], KS = [], KY = [], HR = [], RV = [], RS = [], S = [], ST = [0, 1, 2].map(function () { return { l0: new Int32Array(n + 1), f: [], k: [0], s: [], a: [], b: [] }; });
    for (i = 0; i < n; i++) {
      var c = flat.byte(), f = flat.byte(), l = flat.byte(); cls[i] = c; br[i] = f & 3; ow[i] = f >> 2 & 3; lay[i] = l - 16; P0[i] = np; H0[i] = HR.length / 2; R0[i] = RV.length; M0[i] = MO.length / 3; for (k = 0; k < 3; k++) ST[k].l0[i] = ST[k].f.length;
      var m = num.u(); if (m < 2) throw 0; x += pos.i(); z += pos.i(); var ax = x, az = z, s = 0; XZ.push(ax / 10 + this.ox, az / 10 + this.oz); S.push(0);
      for (j = 1; j < m; j++) { var dx = pos.i(), dz = pos.i(); ax += dx; az += dz; s += Math.sqrt(dx * dx + dz * dz) / 10; XZ.push(ax / 10 + this.ox, az / 10 + this.oz); S.push(s); }
      np += m;
      if (f & 32) {
        var nh = num.u(), lk = 0; for (k = 0; k < nh; k++) {
          m = num.u(); var ks = lk + ks_.i(), ky = y0 + ky_.i(); y0 = ky; HR.push(nk, nk + m); KS.push(ks * QS); KY.push(ky * QY); for (j = 1; j < m; j++) { ks += ks_.u(); ky += ky_.i(); KS.push(ks * QS); KY.push(ky * QY); } lk = ks; nk += m;
        }
      }
      m = num.u(); for (j = 0; j < m; j++) RV.push(byt.byte()); k = 0; for (j = 0; j < m - 1; j++) { k += cut_.u(); RS.push(k / 10); } if (m) RS.push(s);
      if (f & 64) for (k = 0; k < 3; k++) { // deck edges, walls, cross slope: knots with straight lines between them
        var t = ST[k], ns = num.u(), es = 0, va = 0, vb = 0; for (; ns > 0; ns--) {
          var fl = k < 2 ? byt.byte() : 1; m = num.u(); es += es_.i(); for (j = 0; j < m; j++) { if (j) es += es_.u(); if (fl & 1) va += ev_.i(); if (fl & 2) vb += ev_.i(); t.s.push(es / 2); t.a.push(fl & 1 ? k < 2 ? va / 10 : va / 4 : NaN); t.b.push(fl & 2 ? vb / 10 : NaN); }
          t.f.push(fl); t.k.push(t.s.length);
        }
      }
      if (f & 128) { k = 0; for (m = num.u(); m > 0; m--) { k += es_.i(); var fy = ev_.i() / 10; MO.push(k / 10, fy, fy + ev_.u() / 10); } } // tunnel mouths
    }
    P0[n] = np; H0[n] = HR.length / 2; R0[n] = RV.length; M0[n] = MO.length / 3; this.mo = new Float32Array(MO); for (k = 0; k < 3; k++) { t = ST[k]; t.l0[n] = t.f.length; t.f = new Uint8Array(t.f); t.k = new Int32Array(t.k); t.s = new Float32Array(t.s); t.a = new Float32Array(t.a); t.b = new Float32Array(t.b); }
    this.xz = new Float64Array(XZ); this.s = new Float32Array(S); this.hr = new Int32Array(HR); this.ks = new Float32Array(KS); this.ky = new Float32Array(KY); this.km = null; this.rv = new Uint8Array(RV); this.rs = new Float32Array(RS); this.edge = ST[0]; this.wall = ST[1]; this.cross = ST[2]; this.grid = null; this.areas = [];
    for (m = num.u(); m > 0; m--) { // decks: a plane and what is left on a grid
      c = flat.byte(); f = flat.byte(); l = flat.byte(); var v = byt.byte(), bx = pos.i() / 10 + this.ox, bz = pos.i() / 10 + this.oz, bw = pos.u() / 10, bh = pos.u() / 10, A = { code: c, br: f >> 2 & 1, layer: l - 16, kind: v & 15, src: v >> 4 & 3, conf: v >> 6, x0: bx, z0: bz, x1: bx + bw, z1: bz + bh, area: num.u(), px: bx + pos.i() / 10, pz: bz + pos.i() / 10, c: [ky_.i() * QY, ky_.i() / 1000, ky_.i() / 1000], g: [0, 32, 16, 8][f & 3], nx: 0, nz: 0, r: null };
      if (A.g) { A.nx = num.u(); A.nz = num.u(); if (A.nx * A.nz > 4000) throw 0; A.r = new Float32Array(A.nx * A.nz); k = 0; for (j = 0; j < A.r.length; j++) { k += ky_.i(); A.r[j] = k * QY; } }
      this.areas.push(A);
    }
    for (i = 0; i < 9; i++) q[i].done(); // everything read, nothing left: the block is whole
  }
  /** a strip (edge, wall, cross) of line i at chainage s: o[0], o[1] = left, right value (NaN: not known); returns its flags, 0 where there is none */
  function strip(t, i, s, o) {
    for (var c = t.l0[i], e = t.l0[i + 1]; c < e; c++) {
      var a = t.k[c], b = t.k[c + 1] - 1; if (s < t.s[a] - 0.6 || s > t.s[b] + 0.6) continue; if (s > t.s[b] && c + 1 < e && s >= t.s[t.k[c + 1]] - 0.01) continue;
      while (b - a > 1) { var m = a + b >> 1; if (t.s[m] <= s) a = m; else b = m; }
      var w = t.s[b] - t.s[a], u = w > 0 ? (s - t.s[a]) / w : 0; u = u < 0 ? 0 : u > 1 ? 1 : u; o[0] = t.a[a] + (t.a[b] - t.a[a]) * u; o[1] = t.b[a] + (t.b[b] - t.b[a]) * u; return t.f[c] | 16;
    }
    o[0] = o[1] = NaN; return 0;
  }
  /** deck and walls of line i at chainage s, seen in the direction of the line: { l, r: metres to the edge of the deck; sl, sr: true = no edge there, the deck goes on to the
   *  neighbour whose half begins at l / r; wl, wr: top of the wall, railing or noise barrier above the road (0: none seen); cs: cross slope of expressways in per cent, + = left
   *  side higher (0: under 1 % or not measured) }. NaN = not measured: use halfWidth() and WALL */
  Tile.prototype.deck = function (i, s) {
    var o = [0, 0], f = strip(this.edge, i, s, o), R = { l: o[0], r: o[1], sl: !!(f & 4), sr: !!(f & 8), wl: NaN, wr: NaN, cs: 0, bare: f & 32 ? 1 : f >> 6 ? 2 : 0, down: f & 32 ? 0 : DOWN[f >> 6] }; strip(this.wall, i, s, o); R.wl = o[0]; R.wr = o[1]; if (strip(this.cross, i, s, o)) R.cs = o[0]; return R;
  };

  /** tangents of the monotone cubic (Fritsch - Butland); the packer uses the same formula */
  Tile.prototype.tangents = function () {
    var K = this.ks, Y = this.ky, M = this.km = new Float32Array(K.length), R = this.hr;
    function end(h0, h1, d0, d1) { var v = ((2 * h0 + h1) * d0 - h0 * d1) / (h0 + h1); return v * d0 <= 0 ? 0 : d0 * d1 <= 0 && Math.abs(v) > 3 * Math.abs(d0) ? 3 * d0 : v; }
    for (var r = 0; r < R.length; r += 2) {
      var a = R[r], b = R[r + 1], n = b - a; if (n < 2) continue;
      if (n === 2) { M[a] = M[a + 1] = (Y[a + 1] - Y[a]) / (K[a + 1] - K[a]); continue; }
      for (var i = a + 1; i < b - 1; i++) { var h0 = K[i] - K[i - 1], h1 = K[i + 1] - K[i], d0 = (Y[i] - Y[i - 1]) / h0, d1 = (Y[i + 1] - Y[i]) / h1; if (d0 * d1 > 0) { var w1 = 2 * h1 + h0, w2 = h1 + 2 * h0; M[i] = (w1 + w2) / (w1 / d0 + w2 / d1); } }
      M[a] = end(K[a + 1] - K[a], K[a + 2] - K[a + 1], (Y[a + 1] - Y[a]) / (K[a + 1] - K[a]), (Y[a + 2] - Y[a + 1]) / (K[a + 2] - K[a + 1]));
      M[b - 1] = end(K[b - 1] - K[b - 2], K[b - 2] - K[b - 3], (Y[b - 1] - Y[b - 2]) / (K[b - 1] - K[b - 2]), (Y[b - 2] - Y[b - 3]) / (K[b - 2] - K[b - 3]));
    }
    return M;
  };
  /** height (m T.P.) of line i at chainage s; NaN where none is known */
  Tile.prototype.height = function (i, s) {
    var K = this.ks, Y = this.ky, M = this.km || this.tangents(), R = this.hr, h = this.h0[i], he = this.h0[i + 1], end = this.lengthOf(i), x = s < 0 ? s : s > end ? s - end : 0; // x: metres beyond the end of the line
    if (x) { if (x < -NEXT || x > NEXT) return NaN; s -= x; }
    for (; h < he; h++) {
      var a = R[h * 2], b = R[h * 2 + 1] - 1; if (s < K[a] - 0.6 || s > K[b] + 0.6) continue;
      if (a === b) return Y[a];
      var lo = a, hi = b; while (hi - lo > 1) { var m = lo + hi >> 1; if (K[m] <= s) lo = m; else hi = m; }
      var w = K[hi] - K[lo], t = (s - K[lo]) / w; t = t < 0 ? 0 : t > 1 ? 1 : t; var t2 = t * t, t3 = t2 * t;
      return (2 * t3 - 3 * t2 + 1) * Y[lo] + (t3 - 2 * t2 + t) * w * M[lo] + (3 * t2 - 2 * t3) * Y[hi] + (t3 - t2) * w * M[hi] + (x && this.cls[i] !== 48 ? x * Math.max(-0.12, Math.min(0.12, M[x < 0 ? a : b])) : 0); // straight on
    }
    return NaN;
  };
  /** what the first question would build: the search grid and the tangents (worker) */
  Tile.prototype.prepare = function () { if (this.n) { if (!this.grid) this.index(); if (!this.km) this.tangents(); } return true; };
  /** index of the stretch of line i at chainage s (into rv, rs) */
  Tile.prototype.stretch = function (i, s) { var a = this.r0[i], b = this.r0[i + 1] - 1; while (a < b && this.rs[a] <= s) a++; return a; };
  Tile.prototype.lengthOf = function (i) { return this.s[this.p0[i + 1] - 1]; };

  // ------------------------------------------------------------------ finding a line of the map
  var CELL = 16;
  Tile.prototype.index = function () { // squares of 16 m -> pieces of lines
    var X = this.xz, x0 = 1e9, z0 = 1e9, x1 = -1e9, z1 = -1e9, i, j, n = X.length;
    for (i = 0; i < n; i += 2) { if (X[i] < x0) x0 = X[i]; if (X[i] > x1) x1 = X[i]; if (X[i + 1] < z0) z0 = X[i + 1]; if (X[i + 1] > z1) z1 = X[i + 1]; }
    var g = { x: x0 - 4, z: z0 - 4, w: Math.max(1, Math.ceil((x1 - x0 + 8) / CELL)), h: Math.max(1, Math.ceil((z1 - z0 + 8) / CELL)) }, head = g.head = new Int32Array(g.w * g.h).fill(-1), next = [], seg = [], lin = g.line = new Int32Array(n / 2);
    for (i = 0; i < this.n; i++) for (j = this.p0[i]; j < this.p0[i + 1]; j++) {
      lin[j] = i; if (j + 1 >= this.p0[i + 1]) continue;
      var ax = X[j * 2], az = X[j * 2 + 1], dx = X[j * 2 + 2] - ax, dz = X[j * 2 + 3] - az, m = Math.ceil(Math.sqrt(dx * dx + dz * dz) / 12) || 1, last = -1;
      for (var k = 0; k < m; k++) {
        var ux = ax + dx * k / m, uz = az + dz * k / m, vx = ax + dx * (k + 1) / m, vz = az + dz * (k + 1) / m, a = Math.floor((Math.min(ux, vx) - g.x) / CELL), c = Math.floor((Math.max(ux, vx) - g.x) / CELL), d = Math.floor((Math.min(uz, vz) - g.z) / CELL), e = Math.floor((Math.max(uz, vz) - g.z) / CELL);
        for (var r = d; r <= e; r++) for (var q = a; q <= c; q++) { var cell = r * g.w + q; if (head[cell] >= 0 && seg[head[cell]] === j) continue; seg.push(j); next.push(head[cell]); head[cell] = seg.length - 1; }
      }
    }
    g.next = new Int32Array(next); g.seg = new Int32Array(seg); g.mark = new Int32Array(n / 2); g.now = 0; g.grp = new Uint8Array(n / 2); for (j = 0; j < n / 2; j++) g.grp[j] = groupOf(this.cls[lin[j]]); var bit = g.bit = new Uint8Array(g.w * g.h);   // which class groups are in a square or next to it
    for (i = 0; i < g.h; i++) for (j = 0; j < g.w; j++) { var v = 0; for (k = head[i * g.w + j]; k >= 0; k = g.next[k]) v |= 1 << groupOf(this.cls[lin[g.seg[k]]]); if (v) for (r = Math.max(0, i - 1); r <= Math.min(g.h - 1, i + 1); r++) for (q = Math.max(0, j - 1); q <= Math.min(g.w - 1, j + 1); q++) bit[r * g.w + q] |= v; }
    return this.grid = g;
  };
  /** calls f(j) for the pieces (point j to j + 1) in the squares within r of a place; a piece may come more than once */
  Tile.prototype.near = function (x, z, r, f) {
    var g = this.grid || this.index(), a = Math.max(0, Math.floor((x - r - g.x) / CELL)), b = Math.min(g.w - 1, Math.floor((x + r - g.x) / CELL)), c = Math.max(0, Math.floor((z - r - g.z) / CELL)), d = Math.min(g.h - 1, Math.floor((z + r - g.z) / CELL));
    for (var i = c; i <= d; i++) for (var j = a; j <= b; j++) for (var k = g.head[i * g.w + j]; k >= 0; k = g.next[k]) f(g.seg[k]);
  };

  // While all lines of a map tile are looked up (matchAll) most of them run where the data has only ways of another bridge mark and another
  // layer, and those are never taken (their cost is above NIL + 0.5). So for each pair of marks there is a map of the squares with a way that can
  // be taken, made like grid.bit. The squares next to one count, too: 16 m, more than the 11 m between a place looked at and a way it can reach
  var USE = null;
  function usable(T, at) {
    var k = at.br * 512 + at.lay, b = USE.get(k); if (b) return b;
    var G = T.grid, w = G.w, h = G.h, head = G.head, next = G.next, seg = G.seg, lin = G.line, grp = G.grp, br = T.br, lay = T.lay; b = new Uint8Array(w * h); USE.set(k, b);
    for (var i = 0, c = 0; i < h; i++) for (var j = 0; j < w; j++, c++) {
      var v = 0, e, l; for (e = head[c]; e >= 0; e = next[e]) { l = lin[seg[e]]; if (br[l] === at.br || lay[l] === at.lay) v |= 1 << grp[seg[e]]; }
      if (v) for (var r = i ? i - 1 : 0, r1 = i + 1 < h ? i + 1 : i; r <= r1; r++) for (var q = j ? j - 1 : 0, q1 = j + 1 < w ? j + 1 : j; q <= q1; q++) b[r * w + q] |= v;
    }
    return b;
  }
  // cost of one place of the map line (every 5 m): distance, other class, other bridge or layer mark; NIL = not found
  var STEP = 5, NIL = 6, BEST = 6, NEXT = 3.6, B = null, TI = new Int32Array(64), TS = new Float64Array(64), TW = new Float64Array(64), TD = new Int8Array(64);
  // work space, kept from line to line: places (x, z, direction, metres along the line, length of its piece) and for every place up to 6 lines and "nothing" (-1): line, chainage, cost, direction, sum, where from.
  // (large enough from the start: the engine throws its fast code away when these change)
  function Space(n) { var m = n * (BEST + 1); this.n = n; this.on = new Int32Array(n); this.q = new Float64Array(n * 6); this.off = new Int32Array(n + 1); this.i = new Int32Array(m); this.s = new Float64Array(m); this.w = new Float64Array(m); this.d = new Int8Array(m); this.sum = new Float64Array(m); this.from = new Int8Array(m); }
  var NOWHERE = [];           // (no way of the data is near: a looser round finds none either)
  // The search in small steps, each a function of its own: a tile is looked through once, while the engine still runs most code slowly, and it
  // makes small functions fast much sooner than one large one.
  // does a line come through the squares marked in bit? (most run where nothing is known: out at once)
  function passes(p, G, bit, g) {
    var gx = G.x, gz = G.z, w = G.w, h = G.h;
    for (var i = 0, n = p.length - 2; i < n; i += 2) {
      var ax = p[i], az = p[i + 1], ex = p[i + 2] - ax, ez = p[i + 3] - az, c = Math.ceil(Math.sqrt(ex * ex + ez * ez) / CELL) || 1;
      for (var k = 0; k <= c; k++) { var a = Math.floor((ax + ex * k / c - gx) / CELL), b = Math.floor((az + ez * k / c - gz) / CELL); if (a >= 0 && b >= 0 && a < w && b < h && bit[b * w + a] >> g & 1) return true; }
    }
    return false;
  }
  function placesOn(p) { var m = 0; for (var i = 0, n = p.length - 2; i < n; i += 2) { var ex = p[i + 2] - p[i], ez = p[i + 3] - p[i + 1], l = Math.sqrt(ex * ex + ez * ez); if (l >= 1e-6) m += Math.ceil(l / STEP); } return m; }
  // the places into Q; the length of the line
  function places(p, Q) {
    var h = 0, len = 0;
    for (var i = 0, n = p.length - 2; i < n; i += 2) {
      var ax = p[i], az = p[i + 1], ex = p[i + 2] - ax, ez = p[i + 3] - az, l = Math.sqrt(ex * ex + ez * ez); if (l < 1e-6) continue;
      for (var k = 0, c = Math.ceil(l / STEP); k < c; k++, h += 6) { var t = (k + 0.5) / c; Q[h] = ax + ex * t; Q[h + 1] = az + ez * t; Q[h + 2] = ex / l; Q[h + 3] = ez / l; Q[h + 4] = len + l * t; Q[h + 5] = l; } len += l;
    }
    return len;
  }
  // the ways that a place (number o in Q) can lie on: into TI, TS, TW, TD; how many
  function reachable(T, at, g, Q, o, reach, sig2, taken) {
    var G = T.grid, X = T.xz, Sg = T.s, p0 = T.p0, cls = T.cls, brs = T.br, lays = T.lay, ows = T.ow, grp = G.grp, lin = G.line, mark = G.mark, seg = G.seg, next = G.next, head = G.head, w_ = G.w, far = reach + 1e-6, got = 0;
    var px = Q[o], pz = Q[o + 1], ox = Q[o + 2], oz = Q[o + 3], ol = Q[o + 5], qa = Math.max(0, Math.floor((px - reach - G.x) / CELL)), qb = Math.min(w_ - 1, Math.floor((px + reach - G.x) / CELL)), ra0 = Math.max(0, Math.floor((pz - reach - G.z) / CELL)), ra1 = Math.min(G.h - 1, Math.floor((pz + reach - G.z) / CELL)), now = ++G.now;
    for (var r = ra0; r <= ra1; r++) for (var q = qa; q <= qb; q++) for (var k = head[r * w_ + q]; k >= 0; k = next[k]) {
      var j = seg[k]; if (grp[j] !== g || mark[j] === now) continue; mark[j] = now;
      var li = lin[j], cl = cls[li], sure = (brs[li] !== at.br ? 5 : 0) + (lays[li] !== at.lay ? 4 : 0) + (cl === at.code ? 0 : (cl ^ 1) === at.code ? 0.5 : 1.5); if (sure >= NIL + 0.5) continue; // what the marks alone cost
      var ax = X[j * 2], az = X[j * 2 + 1], bx = X[j * 2 + 2], bz = X[j * 2 + 3];
      if (ax > px + far && bx > px + far || ax < px - far && bx < px - far || az > pz + far && bz > pz + far || az < pz - far && bz < pz - far) continue; // most of a square is too far away
      var ex = bx - ax, ez = bz - az, L = Math.sqrt(ex * ex + ez * ez); if (!L) continue;
      var co = (ex * ox + ez * oz) / L; if ((co < 0 ? -co : co) < ((L < ol ? L : ol) > 4 ? 0.9 : 0.6)) continue;
      var u = ((px - ax) * ex + (pz - az) * ez) / L, v = u < 0 ? 0 : u > L ? L : u, dx = px - ax - ex / L * v, dz = pz - az - ez / L * v, d = Math.sqrt(dx * dx + dz * dz); if (d > reach) continue;
      if (u < -0.6 && j === p0[li] || u > L + 0.6 && j + 2 === p0[li + 1]) continue; // beyond the end of the line
      var w = d * d / sig2, ow = ows[li]; if (brs[li] !== at.br) w += 5; if (lays[li] !== at.lay) w += 4; if (cl !== at.code) w += (cl ^ 1) === at.code ? 0.5 : 1.5; if (at.ow && ow) { if ((at.ow === ow) !== co > 0) w += 5; } else if (at.ow || ow) w += 0.7; // the tiles keep the direction of one-way lines
      var sq = Sg[j] + v; if (w < NIL + 0.5 && taken && taken(li, sq)) w += 4;
      if (w >= NIL + 0.5) continue; for (var e = 0; e < got; e++) if (TI[e] === li) break; if (e < got) { if (TW[e] <= w) continue; } else { if (got >= 64) continue; got++; }
      TI[e] = li; TS[e] = sq; TW[e] = w; TD[e] = co > 0 ? 1 : -1;
    }
    return got;
  }
  // … in the order of the lines, of more than 6 the cheapest, to number m and on in the work space; where it goes on
  function keep(W, got, m) {
    for (var e = 0; e < got && e < BEST; e++) { var f = -1; for (var k = 0; k < got; k++) if (TI[k] >= 0 && (f < 0 || (got > BEST ? TW[k] < TW[f] || TW[k] === TW[f] && TI[k] < TI[f] : TI[k] < TI[f]))) f = k; W.i[m] = TI[f]; W.s[m] = TS[f]; W.w[m] = TW[f]; W.d[m] = TD[f]; m++; TI[f] = -1; }
    return m;
  }
  // the cheapest way through the N places: number of the last one
  function cheapest(T, W, N) {
    var Q = W.q, off = W.off, CI = W.i, CS = W.s, CW = W.w, CD = W.d, sum = W.sum, from = W.from, S = T.s, p0 = T.p0;
    for (var i = 0; i < N; i++) {
      var dq = i ? Q[i * 6 + 4] - Q[i * 6 - 2] : 0, b0 = i ? off[i - 1] : 0, b1 = off[i];
      for (var j = off[i]; j < off[i + 1]; j++) {
        var own = CW[j], bi = CI[j], bestc = i ? 1e18 : own, bf = 0;
        for (var k = b0; k < b1; k++) {
          var ai = CI[k], tr;
          if (ai < 0 || bi < 0) tr = ai === bi ? 0 : 1.5;
          else if (ai === bi && CD[k] === CD[j]) { var er = (CS[j] - CS[k]) * CD[j] - dq; if (er < 0) er = -er; tr = er < 1.5 + 0.3 * dq ? 0 : 6; }
          else { var ra = CD[k] > 0 ? S[p0[ai + 1] - 1] - CS[k] : CS[k], rb = CD[j] > 0 ? CS[j] : S[p0[bi + 1] - 1] - CS[j]; tr = Math.abs(ra + rb - dq) < 3 ? 0.4 : 4; }
          var v2 = sum[k] + tr + own; if (v2 < bestc) { bestc = v2; bf = k - b0; }
        }
        sum[j] = bestc; from[j] = bf;
      }
    }
    var at_ = off[N - 1]; for (j = at_ + 1; j < off[N]; j++) if (sum[j] < sum[at_]) at_ = j;
    return at_;
  }
  // what every place of the line can lie on, into the work space; false: nothing anywhere
  function look(T, at, g, bit, N, reach, sig2, taken) {
    var W = B, Q = W.q, off = W.off, CI = W.i, G = T.grid, m = 0, any = false, X = G.x, Z = G.z, w = G.w, h = G.h;
    for (var i = 0; i < N; i++) {
      off[i] = m; var gx = Math.floor((Q[i * 6] - X) / CELL), gz = Math.floor((Q[i * 6 + 1] - Z) / CELL);
      if (gx >= 0 && gz >= 0 && gx < w && gz < h && bit[gz * w + gx] >> g & 1) { var got = reachable(T, at, g, Q, i * 6, reach, sig2, taken); if (got) { any = true; m = keep(W, got, m); } }
      CI[m] = -1; W.w[m] = NIL; m++;
    }
    off[N] = m; return any;
  }
  // parts: places on one line in a row (last: number of the last place on the cheapest way)
  function partsOf(W, N, last) {
    var on = W.on, off = W.off, from = W.from, Q = W.q, CI = W.i, CS = W.s, CW = W.w, CD = W.d, out = [], cur = null, i;
    for (i = N - 1; i >= 0; i--) { on[i] = last; if (i) last = off[i - 1] + from[last]; }
    for (i = 0; i < N; i++) {
      var h = on[i], l = CI[h]; if (l < 0) { cur = null; continue; }
      var z = Q[i * 6 + 4], s = CS[h], d = CD[h], n = cur ? cur.q.length - 1 : 0;
      if (cur && cur.i === l && cur.dir === d && Math.abs((s - cur.s[n]) * d - (z - cur.q[n])) < 4 + 0.3 * (z - cur.q[n])) { cur.q.push(z); cur.s.push(s); cur.w += CW[h]; cur.last = i; }
      else { cur = { i: l, dir: d, q: [z], s: [s], w: CW[h], first: i, last: i, q0: 0, q1: 0 }; out.push(cur); }
    }
    return out;
  }
  /** path of the line p (x z …) through the lines of the tile: list of { i line, dir, q0 q1 along p, a b: chainage of the line = a + b * q } */
  Tile.prototype.trace = function (p, at, sigma, taken) {
    var g = groupOf(at.code), G = this.grid || this.index(), bit = USE ? usable(this, at) : G.bit;
    if (!passes(p, G, bit, g)) return USE ? NOWHERE : [];
    var N = placesOn(p); if (!B || B.n < N) B = new Space(Math.max(1024, N * 2));
    var len = places(p, B.q); if (!look(this, at, g, bit, N, sigma * 2.5, sigma * sigma, taken)) return [];
    var out = partsOf(B, N, cheapest(this, B, N)); if (out.length) this.ends(p, at, out, N, len);
    return out;
  };
  // the ends of the parts are the ends of the lines
  Tile.prototype.ends = function (p, at, out, N, len) {
    var Q = B.q, n = p.length >> 1, i;
    for (i = 0; i < out.length; i++) {
      var c0 = out[i], L0 = this.lengthOf(c0.i), nq = c0.q.length, before = c0.dir > 0 ? c0.s[0] : L0 - c0.s[0], after = c0.dir > 0 ? L0 - c0.s[nq - 1] : c0.s[nq - 1];
      var lo = c0.first ? Q[c0.first * 6 - 2] : -1e-9, hi = c0.last + 1 < N ? Q[c0.last * 6 + 10] : len + 1e-9;
      c0.q0 = Math.max(0, lo, c0.q[0] - Math.max(0, before)); c0.q1 = Math.min(len, hi, c0.q[nq - 1] + Math.max(0, after));
      // ends of the map line: 1.2 m are rounding; tracks always go on, others where another line of the data begins (raw ways and lines of the tile are cut at different vertices)
      if (!c0.first && c0.q0 > 0 && (c0.q0 < 1.2 || c0.q0 < NEXT && (at.code < 20 || this.goesOn(p[0], p[1], c0, 0)))) c0.q0 = 0;
      if (c0.last === N - 1 && c0.q1 < len && (len - c0.q1 < 1.2 || len - c0.q1 < NEXT && (at.code < 20 || this.goesOn(p[n * 2 - 2], p[n * 2 - 1], c0, len)))) c0.q1 = len;
    }
    for (i = 0; i + 1 < out.length; i++) if (out[i + 1].first === out[i].last + 1 || out[i + 1].q0 - out[i].q1 < 6 && Math.abs(this.height(out[i].i, along(out[i], out[i].q1)) - this.height(out[i + 1].i, along(out[i + 1], out[i + 1].q0))) < 0.6) { var mid = Math.max(out[i].q[out[i].q.length - 1], Math.min(out[i + 1].q[0], (out[i].q1 + out[i + 1].q0) / 2)); out[i].q1 = out[i + 1].q0 = mid; }
  };
  /** does another line of the same group pass the end of a map line at the height of the part c? */
  Tile.prototype.goesOn = function (x, z, c, q) {
    var X = this.xz, S = this.s, G = this.grid, self = this, y = this.height(c.i, along(c, q)), g = groupOf(this.cls[c.i]), yes = false;
    this.near(x, z, 1.5, function (j) {
      var i = G.line[j]; if (yes || i === c.i || G.grp[j] !== g && !(g > 1 && g < 4 && G.grp[j] > 1 && G.grp[j] < 4)) return; var ax = X[j * 2], az = X[j * 2 + 1], ex = X[j * 2 + 2] - ax, ez = X[j * 2 + 3] - az, l2 = ex * ex + ez * ez; if (!l2) return;
      var t = Math.max(0, Math.min(1, ((x - ax) * ex + (z - az) * ez) / l2)); if (Math.abs(ax + ex * t - x) + Math.abs(az + ez * t - z) < 1.5 && Math.abs(self.height(i, S[j] + t * Math.sqrt(l2)) - y) < 0.6) yes = true;
    });
    return yes;
  };
  /** chainage of the data line for a place q of a part */
  function along(c, q) { var a = c.q, n = a.length; if (n === 1 || q <= a[0]) return c.s[0] + (q - a[0]) * c.dir; if (q >= a[n - 1]) return c.s[n - 1] + (q - a[n - 1]) * c.dir; var lo = 0, hi = n - 1; while (hi - lo > 1) { var m = lo + hi >> 1; if (a[m] <= q) lo = m; else hi = m; } return c.s[lo] + (c.s[hi] - c.s[lo]) * (q - a[lo]) / (a[hi] - a[lo]); }
  function back(c, s) { var a = c.s, n = a.length, d = c.dir; if (n === 1 || (s - a[0]) * d <= 0) return c.q[0] + (s - a[0]) * d; if ((s - a[n - 1]) * d >= 0) return c.q[n - 1] + (s - a[n - 1]) * d; var lo = 0, hi = n - 1; while (hi - lo > 1) { var m = lo + hi >> 1; if ((a[m] - s) * d <= 0) lo = m; else hi = m; } var w = a[hi] - a[lo]; return w ? c.q[lo] + (c.q[hi] - c.q[lo]) * (s - a[lo]) / w : c.q[lo]; }

  function attrs(a) { var r = +a.ramp ? 1 : 0; return { code: a.code !== undefined ? a.code : classCode(a['class'] || a.cls, a.subclass || a.sub, r), br: a.brunnel === 'bridge' ? 1 : a.brunnel === 'tunnel' ? 2 : 0, lay: a.layer === undefined || a.layer === null || a.layer === '' ? a.brunnel === 'bridge' ? 1 : a.brunnel === 'tunnel' ? -1 : 0 : +a.layer || 0, ow: sgn(a.oneway) }; }

  /** One line of the map tile: pts = [x0, z0, x1, z1, …], a = its attributes as in the tile { class, subclass, brunnel, layer, oneway, ramp }.
   *  null: nothing known, the whole line lies on the ground. Else the line with the cut points and heights put in, see build(). */
  Tile.prototype.match = function (pts, a, opt) {
    var at = attrs(a); if (at.code < 0 || !this.n) return null;
    var P = this.trace(pts, at, 0.6); if (!P.length && opt && opt.loose) P = this.trace(pts, at, 1.2);
    return P.length ? this.build(pts, P, opt) : null;
  };
  /** All lines of a tile at once: list of { pts, class, … } -> list of results. A second, looser round (lines moved by up to 2.5 m)
   *  only looks at lines that found nothing and gives them only what no other line has taken. */
  Tile.prototype.matchAll = function (list, opt) {
    var res = [], tr = [], got = new Array(this.n), i, k;
    function take(P, o) { for (var k = 0; k < P.length; k++) { var c = P[k], u = along(c, c.q0), v = along(c, c.q1); (got[c.i] || (got[c.i] = [])).push(Math.min(u, v), Math.max(u, v), o); } }
    function taken(li, s) { var g = got[li]; if (g) for (var k = 0; k < g.length; k += 3) if (g[k + 2] !== me && s > g[k] + 0.5 && s < g[k + 1] - 0.5) return true; return false; }
    function found(P) { var m = 0; for (var k = 0; k < P.length; k++) m += P[k].q1 - P[k].q0; return m; }
    var me = -1, A = []; if (this.n) { if (!this.grid) this.index(); USE = new Map(); }
    try {
    for (i = 0; i < list.length; i++) { var at = attrs(list[i]); A.push(at); tr.push(at.code < 0 || !this.n ? [] : this.trace(list[i].pts, at, 0.6)); take(tr[i], i); }
    for (i = 0; i < list.length; i++) {
      at = A[i]; if (at.code < 0 || !this.n || tr[i] === NOWHERE) continue;
      var L = 0, p = list[i].pts, all = found(tr[i]), marked = at.br || at.lay || at.code < 20; if (marked) for (k = 2; k < p.length; k += 2) L += Math.hypot(p[k] - p[k - 2], p[k + 1] - p[k - 1]);
      if (marked ? all > 0.97 * L : tr[i].length) continue;
      me = i; var P = this.trace(p, at, marked ? 1.2 : 0.9, taken); if (found(P) > all + 1) { tr[i] = P; take(P, i); }
    }
    } finally { USE = null; }
    for (i = 0; i < list.length; i++) res.push(tr[i].length ? this.build(list[i].pts, tr[i], opt) : null);
    return res;
  };

  /** The answer for one line:
   *  n points q (metres along the line), x, z (on the line of the map), y (height T.P.; NaN: on the ground of the game, nothing known);
   *  line[k], kind[k], src[k], conf[k] (0 … 3) belong to the piece from point k to k + 1: line = index of the data line or -1 when nothing
   *  is known about that piece (it lies on the ground); s[k] is the chainage of the point on the data line;
   *  parts: { q0, q1, a, b (first and last point), kind, src, conf, line } in order, without the pieces on which nothing is known;
   *  cover: metres of the line that were found. opt.brief: only n, q, y and parts. Straight lines between the points stay within opt.tol (0.03 m) of the smooth height. */
  Tile.prototype.build = function (p, P, opt) {
    var tol = opt && opt.tol || 0.03, n = p.length >> 1, V = [0], i, j, k, self = this, out = [], parts = [], cover = 0; // V: chainage of the points of the map line
    for (i = 1; i < n; i++) V.push(V[i - 1] + Math.hypot(p[i * 2] - p[i * 2 - 2], p[i * 2 + 1] - p[i * 2 - 1])); var len = V[n - 1];
    var qs = [];
    function pos(q) { var lo = 0, hi = n - 1; while (hi - lo > 1) { var m = lo + hi >> 1; if (V[m] <= q) lo = m; else hi = m; } var w = V[hi] - V[lo], t = w ? (q - V[lo]) / w : 0; t = t < 0 ? 0 : t > 1 ? 1 : t; return [p[lo * 2] + (p[hi * 2] - p[lo * 2]) * t, p[lo * 2 + 1] + (p[hi * 2 + 1] - p[lo * 2 + 1]) * t]; }
    function put(q, c, y, r) { out.push({ q: q, y: y, r: r, c: c }); }
    var vi = 0;
    function ground(q0, q1) { for (var i = 0; i < n; i++) if (V[i] > q0 + 0.05 && V[i] < q1 - 0.05 || q0 === 0 && i === 0 || q1 === len && i === n - 1) put(V[i], null, NaN, -1); }
    var end = 0, MO = [];
    for (i = 0; i < P.length; i++) {
      var c = P[i]; if (c.q1 - c.q0 < 0.2) continue; if (c.q0 > end + 0.05) { ground(end, c.q0); }
      cover += c.q1 - c.q0; var s0 = along(c, c.q0), s1 = along(c, c.q1), lo = Math.min(s0, s1), hi = Math.max(s0, s1), cut = [c.q0, c.q1];
      for (j = this.r0[c.i]; j < this.r0[c.i + 1] - 1; j++) if (this.rs[j] > lo + 0.1 && this.rs[j] < hi - 0.1) cut.push(back(c, this.rs[j]));
      for (j = this.m0[c.i]; j < this.m0[c.i + 1]; j++) { var sm = this.mo[j * 3]; if (sm > lo - 0.5 && sm < hi + 0.5) { var qm = Math.max(c.q0, Math.min(c.q1, back(c, sm))), pm = pos(qm); MO.push({ q: qm, x: pm[0], z: pm[1], floor: this.mo[j * 3 + 1], top: this.mo[j * 3 + 2] }); } }
      cut.sort(function (a, b) { return a - b; });
      for (j = 0; j + 1 < cut.length; j++) {
        var u = cut[j], v = cut[j + 1]; if (v - u < 0.05) continue; var rr = this.stretch(c.i, along(c, (u + v) / 2)), rv = this.rv[rr], h = [u]; for (k = 0; k < n; k++) if (V[k] > u + 0.05 && V[k] < v - 0.05) h.push(V[k]); h.push(v);
        if (opt && opt.edges) for (var w = 0; w < 3; w++) { var st = w ? w > 1 ? this.cross : this.wall : this.edge, us = along(c, u), vs = along(c, v), l0 = Math.min(us, vs), l1 = Math.max(us, vs); for (k = st.l0[c.i]; k < st.l0[c.i + 1]; k++) for (var kk = st.k[k]; kk < st.k[k + 1]; kk++) if (st.s[kk] > l0 + 0.3 && st.s[kk] < l1 - 0.3) h.push(back(c, st.s[kk])); }
        if (h.length > 2) { h.sort(function (a, b) { return a - b; }); for (k = h.length - 2; k > 0; k--) if (h[k] - h[k - 1] < 0.25 || h[h.length - 1] - h[k] < 0.05) h.splice(k, 1); }
        var a0 = out.length; for (k = 0; k + 1 < h.length; k++) { var ya = self.height(c.i, along(c, h[k])); put(h[k], c, ya, rv); split(h[k], ya, h[k + 1], self.height(c.i, along(c, h[k + 1])), 0); }
        parts.push({ q0: u, q1: v, a: a0, b: out.length, kind: rv & 15, src: rv >> 4 & 3, conf: rv >> 6, line: c.i });
        if (j + 2 === cut.length || cut[j + 2] - v < 0) put(v, c, self.height(c.i, along(c, v)), i + 1 < P.length && P[i + 1].q0 <= c.q1 + 0.05 ? rv : -1);
      }
      end = c.q1;
    }
    function split(qa, ya, qb, yb, d) {
      if (qb - qa < 4 || d > 6 || !(ya === ya && yb === yb)) return; var bad = 0, w = 0, m; for (var t = 0.25; t < 0.8; t += 0.25) { m = qa + (qb - qa) * t; var e = Math.abs(self.height(c.i, along(c, m)) - ya - (yb - ya) * t); if (e > bad) { bad = e; w = t; } }
      if (bad <= tol) return; m = qa + (qb - qa) * w; var ym = self.height(c.i, along(c, m)); split(qa, ya, m, ym, d + 1); put(m, c, ym, rv); split(m, ym, qb, yb, d + 1);
    }
    if (end < len - 0.05) ground(end, len);
    if (opt && opt.brief) { var B_ = { n: out.length, q: new Float32Array(out.length), y: new Float32Array(out.length), parts: parts }; for (i = 0; i < out.length; i++) { B_.q[i] = out[i].q; B_.y[i] = out[i].y; } return B_; }
    var m = out.length, R = { n: m, len: len, cover: cover, q: new Float32Array(m), x: new Float64Array(m), z: new Float64Array(m), y: new Float32Array(m), s: new Float32Array(m), line: new Int32Array(m), kind: new Uint8Array(m), src: new Uint8Array(m), conf: new Uint8Array(m), l: new Float32Array(m), r: new Float32Array(m), wl: new Float32Array(m), wr: new Float32Array(m), cs: new Float32Array(m), share: new Uint8Array(m), bare: new Uint8Array(m), down: new Float32Array(m), dir: new Int8Array(m), parts: parts, mouths: MO }, two = [0, 0];
    for (i = 0; i < m; i++) { var o = out[i], w = pos(o.q); R.q[i] = o.q; R.x[i] = w[0]; R.z[i] = w[1]; R.y[i] = o.y; R.line[i] = o.r >= 0 ? o.c.i : -1; R.s[i] = o.c ? along(o.c, o.q) : 0; if (o.r >= 0) { R.kind[i] = o.r & 15; R.src[i] = o.r >> 4 & 3; R.conf[i] = o.r >> 6; } this.side(R, i, o.c, two); if (opt && opt.edges && o.r >= 0 && i + 1 < m) { var mark = strip(this.edge, o.c.i, Math.max(0, Math.min(this.lengthOf(o.c.i), along(o.c, (o.q + out[i + 1].q) / 2))), two); R.bare[i] = mark & 32 ? 1 : mark >> 6 ? 2 : 0; R.down[i] = mark & 32 ? 0 : DOWN[mark >> 6]; } }
    return R;
  };

  // deck, walls and cross slope at point i of an answer, turned into the direction of the line of the map
  Tile.prototype.side = function (R, i, c, o) {
    R.l[i] = R.r[i] = R.wl[i] = R.wr[i] = NaN; if (!c) return; var s = Math.max(0, Math.min(this.lengthOf(c.i), R.s[i])), d = c.dir > 0; R.dir[i] = c.dir;
    var f = strip(this.edge, c.i, s, o); if (f) { R.l[i] = o[d ? 0 : 1]; R.r[i] = o[d ? 1 : 0]; R.share[i] = d ? f >> 2 & 3 : f >> 3 & 1 | f >> 1 & 2; }
    if (strip(this.wall, c.i, s, o)) { R.wl[i] = o[d ? 0 : 1]; R.wr[i] = o[d ? 1 : 0]; } if (strip(this.cross, c.i, s, o)) R.cs[i] = d ? o[0] : -o[0];
  };

  // ------------------------------------------------------------------ decks (polygons) and single places
  /** A polygon of the map tile (class path: pedestrian, footway, …): ring = its outline [x0, z0, x1, z1, …] in world metres, a = its attributes.
   *  null: nothing known, it lies on the ground. Else { kind, src, conf, layer, y(x, z): height of the surface, area } */
  Tile.prototype.area = function (ring, a) {
    var x0 = 1e9, z0 = 1e9, x1 = -1e9, z1 = -1e9, i, best = null, bs = 0.35, at = attrs(a);
    for (i = 0; i + 1 < ring.length; i += 2) { if (ring[i] < x0) x0 = ring[i]; if (ring[i] > x1) x1 = ring[i]; if (ring[i + 1] < z0) z0 = ring[i + 1]; if (ring[i + 1] > z1) z1 = ring[i + 1]; }
    for (i = 0; i < this.areas.length; i++) {
      var A = this.areas[i]; if (A.layer !== at.lay) continue; var w = Math.min(x1, A.x1) - Math.max(x0, A.x0), h = Math.min(z1, A.z1) - Math.max(z0, A.z0); if (w <= 0 || h <= 0) continue;
      var v = w * h / ((x1 - x0) * (z1 - z0) + (A.x1 - A.x0) * (A.z1 - A.z0) - w * h) - (A.code === at.code ? 0 : 0.1); if (v > bs) { bs = v; best = A; }
    }
    return best && { kind: best.kind, src: best.src, conf: best.conf, layer: best.layer, area: best, y: function (x, z) { return areaY(best, x, z); } };
  };
  function areaY(A, x, z) {
    var u = Math.max(0, Math.min(A.x1 - A.px, x - A.px)), v = Math.max(0, Math.min(A.z1 - A.pz, z - A.pz)), y = A.c[0] + A.c[1] * u + A.c[2] * v; if (!A.g) return y;
    var a = u / A.g, b = v / A.g, i = Math.min(A.nx - 2, a | 0), j = Math.min(A.nz - 2, b | 0); a = Math.min(1, a - i); b = Math.min(1, b - j); var k = j * A.nx + i, R = A.r;
    return y + (R[k] * (1 - a) + R[k + 1] * a) * (1 - b) + (R[k + A.nx] * (1 - a) + R[k + A.nx + 1] * a) * b;
  }
  /** Height of a surface that carries several ways, for outlines without a record of their own (man_made=bridge): from the lines of the same layer inside the ring.
   *  null when no line with a height runs there. */
  Tile.prototype.over = function (ring, layer) {
    var P = [], n = ring.length >> 1, self = this, x0 = 1e9, z0 = 1e9, x1 = -1e9, z1 = -1e9, i, j, k; for (i = 0; i < n; i++) { x0 = Math.min(x0, ring[i * 2]); x1 = Math.max(x1, ring[i * 2]); z0 = Math.min(z0, ring[i * 2 + 1]); z1 = Math.max(z1, ring[i * 2 + 1]); }
    function inside(x, z) { var c = false; for (var a = 0, b = n - 1; a < n; b = a++) { var az = ring[a * 2 + 1], bz = ring[b * 2 + 1]; if (az > z !== bz > z && x < (ring[b * 2] - ring[a * 2]) * (z - az) / (bz - az) + ring[a * 2]) c = !c; } return c; }
    for (i = 0; i < this.n; i++) { if (this.lay[i] !== layer) continue; for (j = this.p0[i]; j + 1 < this.p0[i + 1]; j++) { var X = this.xz, dx = X[j * 2 + 2] - X[j * 2], dz = X[j * 2 + 3] - X[j * 2 + 1], m = Math.ceil((this.s[j + 1] - this.s[j]) / 8) || 1; for (k = 0; k <= m; k++) { var x = X[j * 2] + dx * k / m, z = X[j * 2 + 1] + dz * k / m; if (x < x0 || x > x1 || z < z0 || z > z1 || !inside(x, z)) continue; var s = self.s[j] + (self.s[j + 1] - self.s[j]) * k / m, y = self.height(i, s), kd = self.rv[self.stretch(i, s)] & 15; if (y === y && kd !== 7) P.push(x, z, y); } } }
    if (!P.length) return null;
    return function (x, z) { var a = 0, b = 0; for (var i = 0; i < P.length; i += 3) { var u = P[i] - x, v = P[i + 1] - z, w = 1 / (u * u + v * v + 0.5); w *= w; a += w * P[i + 2]; b += w; } return a / b; };
  };
  /** What is known at a place: list of { line, s, d (metres beside the line), kind, y, code, layer }, highest first */
  Tile.prototype.at = function (x, z, r) {
    var self = this, X = this.xz, best = {}, out = [], k; r = r || 3; if (!this.n) return out;
    this.near(x, z, r, function (j) { var ax = X[j * 2], az = X[j * 2 + 1], ex = X[j * 2 + 2] - ax, ez = X[j * 2 + 3] - az, l = ex * ex + ez * ez || 1, u = Math.max(0, Math.min(1, ((x - ax) * ex + (z - az) * ez) / l)), d = Math.hypot(x - ax - ex * u, z - az - ez * u), i = self.grid.line[j]; if (d <= r && !(best[i] && best[i].d <= d)) best[i] = { line: i, s: self.s[j] + (self.s[j + 1] - self.s[j]) * u, d: d }; });
    for (k in best) { var b = best[k], v = this.rv[this.stretch(b.line, b.s)]; b.y = this.height(b.line, b.s); b.kind = v & 15; b.src = v >> 4 & 3; b.conf = v >> 6; b.code = this.cls[b.line]; b.layer = this.lay[b.line]; out.push(b); }
    return out.sort(function (a, b) { return (b.y || -1e9) - (a.y || -1e9); });
  };

  // ------------------------------------------------------------------ numbers for what is not measured
  // half width (line to edge) of decks: railways, expressways and roads the median of the measured edges, paths and stairs their lower quarter
  // (narrow ones are measured less often); tram, funicular, track, raceway, bridleway and platform are usual sizes, not measured
  var HALF = { 0: 3.2, 1: 3.0, 2: 2.3, 3: 0.45, 4: 1.9, 5: 1.9, 10: 5.0, 11: 4.5, 20: 5.3, 21: 4.7, 22: 5.7, 23: 4.4, 24: 6.6, 25: 4.6, 26: 6.7, 27: 5.3, 28: 4.6, 29: 3.5, 30: 1.8, 31: 3.5, 40: 1.5, 41: 1.9, 42: 2.2, 43: 1.8, 44: 1.7, 45: 1.2, 46: 1.6, 48: 1.1 };
  /** half width of the deck (m) for a class code where none is measured */
  function halfWidth(code) { return HALF[code] || 2; }
  /** height of the parapet above the road or track bed where none is measured */
  function wallHeight(code) { return code < 10 ? 1.0 : code < 20 ? 0.85 : code < 40 ? 1.0 : 1.1; }
  /** structure depth (m) below the road, deck or track bed: class values, not measured. span: metres between supports, when known */
  function depth(code, kind, span) { var d = code < 10 ? 2.0 : code < 20 ? 3.1 : code < 40 ? 1.6 : 0.9; if (kind === 3) d = Math.min(d, 1.2); return span ? Math.max(0.5, Math.min(d, span / 18)) : d; }

  root.TWLevels = { KIND: KIND, SRC: SRC, classCode: classCode, groupOf: groupOf, decode: decode, revive: revive, origin: origin, Tile: Tile, halfWidth: halfWidth, wallHeight: wallHeight, depth: depth };
})(typeof globalThis !== 'undefined' ? globalThis : self);
