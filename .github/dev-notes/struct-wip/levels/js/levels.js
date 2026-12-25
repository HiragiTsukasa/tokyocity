// Heights of all ways that are not simply on the ground: railways, expressways, roads, footways and stairs, and pedestrian decks.
// Reads data/levels/*.bin (made by .github/dev-tools/structures) and finds the ways of a decoded map tile in them by position,
// direction, class and layer.
//
// A plain script without imports or exports: it puts one object, TWLevels, on globalThis. The same file serves the page
// (import './levels.js?v=1'), a classic worker (importScripts) and Node (import or require). No dependencies, no three.js.
//
//   const L = globalThis.TWLevels, store = new L.Store({ base: 'data/levels/', query: '?v=1' });
//   const t = await store.load(14552, 6451);           // the map tile of zoom 14; null: nothing is known there
//   const r = t.match(points, { class: 'path', subclass: 'footway', brunnel: 'bridge', layer: 1, oneway: 0 });
//   const rs = t.matchAll([{ pts, class, … }, …]);     // better: all lines of the tile at once
//
// World frame of the game: metres, +x east, -z north, y = elevation T.P. "Left" is seen from above in the direction of the line.
// A missing, truncated or foreign file is the same as "nothing known": no function here throws because of data.
(function (root) {
  'use strict';
  var FORMAT = 1, QS = 0.25, QY = 0.02, NONE = -1;
  // what a stretch is (index = code in the file)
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
    cls = String(cls || '').replace(/_construction$/, '');
    if (cls === 'rail' || cls === 'transit') return RAILS[sub] || 0;
    if (cls === 'path') return PATH[sub] || 41;
    var c = CLASS[cls];
    return c === undefined ? NONE : ramp && c < 28 ? c + 1 : c;
  }

  // ------------------------------------------------------------------ gzip
  var LB = [3, 4, 5, 6, 7, 8, 9, 10, 11, 13, 15, 17, 19, 23, 27, 31, 35, 43, 51, 59, 67, 83, 99, 115, 131, 163, 195, 227, 258], LX = [0, 0, 0, 0, 0, 0, 0, 0, 1, 1, 1, 1, 2, 2, 2, 2, 3, 3, 3, 3, 4, 4, 4, 4, 5, 5, 5, 5, 0];
  var DB = [1, 2, 3, 4, 5, 7, 9, 13, 17, 25, 33, 49, 65, 97, 129, 193, 257, 385, 513, 769, 1025, 1537, 2049, 3073, 4097, 6145, 8193, 12289, 16385, 24577], DX = [0, 0, 0, 0, 1, 1, 2, 2, 3, 3, 4, 4, 5, 5, 6, 6, 7, 7, 8, 8, 9, 9, 10, 10, 11, 11, 12, 12, 13, 13];
  var CO = [16, 17, 18, 0, 8, 7, 9, 6, 10, 5, 11, 4, 12, 3, 13, 2, 14, 1, 15], CRC = null;
  function huff(len, n) { // code lengths -> table: entry = symbol << 4 | length, indexed by the next bits
    var max = 1, i, cnt = new Uint16Array(17), nxt = new Uint16Array(17), code = 0;
    for (i = 0; i < n; i++) { cnt[len[i]]++; if (len[i] > max) max = len[i]; }
    cnt[0] = 0;
    for (i = 1; i <= 15; i++) { code = (code + cnt[i - 1]) << 1; nxt[i] = code; }
    var t = new Uint16Array(1 << max);
    for (i = 0; i < n; i++) {
      var l = len[i]; if (!l) continue;
      var c = nxt[l]++, r = 0, k; for (k = 0; k < l; k++) { r = r << 1 | c & 1; c >>= 1; }
      for (k = r; k < t.length; k += 1 << l) t[k] = i << 4 | l;
    }
    return { t: t, m: (1 << max) - 1 };
  }
  var FIX = null;
  /** the content of a gzip file, or null when it is damaged */
  function gunzip(b) {
    if (!b || b.length < 20 || b[0] !== 31 || b[1] !== 139 || b[2] !== 8) return null;
    var p = 10, f = b[3], e = b.length - 8, i;
    if (f & 4) p += 2 + (b[p] | b[p + 1] << 8);
    if (f & 8) { while (p < e && b[p++]); }
    if (f & 16) { while (p < e && b[p++]); }
    if (f & 2) p += 2;
    var size = (b[e + 4] | b[e + 5] << 8 | b[e + 6] << 16 | b[e + 7] << 24) >>> 0;
    if (size > 6e7) return null;
    var out = new Uint8Array(size), o = 0, hold = 0, nb = 0, last = 0;
    function bits(n) { while (nb < n) { if (p > e + 4) throw 0; hold |= (p < e ? b[p] : 0) << nb; p++; nb += 8; } var v = hold & (1 << n) - 1; hold >>>= n; nb -= n; return v; }
    try {
      while (!last) {
        last = bits(1); var ty = bits(2), lt, dt;
        if (ty === 0) {
          p -= nb >> 3; hold = nb = 0; var n = b[p] | b[p + 1] << 8; if ((n ^ 65535) !== (b[p + 2] | b[p + 3] << 8)) return null; p += 4;
          if (p + n > e || o + n > size) return null; out.set(b.subarray(p, p + n), o); p += n; o += n; continue;
        }
        if (ty === 3) return null;
        if (ty === 1) {
          if (!FIX) { var fl = new Uint8Array(288), fd = new Uint8Array(30); for (i = 0; i < 288; i++) fl[i] = i < 144 ? 8 : i < 256 ? 9 : i < 280 ? 7 : 8; fd.fill(5); FIX = [huff(fl, 288), huff(fd, 30)]; }
          lt = FIX[0]; dt = FIX[1];
        } else {
          var hl = bits(5) + 257, hd = bits(5) + 1, hc = bits(4) + 4, cl = new Uint8Array(19), ll = new Uint8Array(320); for (i = 0; i < hc; i++) cl[CO[i]] = bits(3);
          var ct = huff(cl, 19); i = 0;
          while (i < hl + hd) {
            while (nb < 15) { if (p > e + 4) return null; hold |= (p < e ? b[p] : 0) << nb; p++; nb += 8; }
            var q = ct.t[hold & ct.m], w = q & 15, y = q >> 4; if (!w) return null; hold >>>= w; nb -= w;
            if (y < 16) ll[i++] = y;
            else { var pv = 0, rp; if (y === 16) { if (!i) return null; pv = ll[i - 1]; rp = 3 + bits(2); } else if (y === 17) rp = 3 + bits(3); else rp = 11 + bits(7); if (i + rp > hl + hd) return null; while (rp--) ll[i++] = pv; }
          }
          lt = huff(ll, hl); dt = huff(ll.subarray(hl, hl + hd), hd);
        }
        var T = lt.t, TM = lt.m, D = dt.t, DM = dt.m;
        for (;;) {
          while (nb < 15) { if (p > e + 16) return null; hold |= (p < e ? b[p] : 0) << nb; p++; nb += 8; }
          var s = T[hold & TM], sl = s & 15; if (!sl) return null; hold >>>= sl; nb -= sl; s >>= 4;
          if (s < 256) { if (o >= size) return null; out[o++] = s; continue; }
          if (s === 256) break;
          s -= 257; if (s > 28) return null; var L = LB[s]; if (LX[s]) L += bits(LX[s]);
          while (nb < 15) { hold |= (p < e ? b[p] : 0) << nb; p++; nb += 8; }
          var d = D[hold & DM], dl = d & 15; if (!dl) return null; hold >>>= dl; nb -= dl; d >>= 4; if (d > 29) return null; var ds = DB[d]; if (DX[d]) ds += bits(DX[d]);
          if (ds > o || o + L > size) return null; for (i = 0; i < L; i++, o++) out[o] = out[o - ds];
        }
      }
    } catch (x) { return null; }
    if (o !== size) return null;
    if (!CRC) { CRC = new Int32Array(256); for (i = 0; i < 256; i++) { var c = i; for (var k = 0; k < 8; k++) c = c & 1 ? c >>> 1 ^ 0xedb88320 : c >>> 1; CRC[i] = c; } }
    var r = -1; for (i = 0; i < size; i++) r = r >>> 8 ^ CRC[(r ^ out[i]) & 255];
    return (r ^ -1) === (b[e] | b[e + 1] << 8 | b[e + 2] << 16 | b[e + 3] << 24) ? out : null;
  }

  // ------------------------------------------------------------------ a file
  /** bytes of a .bin file -> { '<x>_<y>': bytes of the tile, … } or null */
  function unpack(buf) {
    var a = buf instanceof Uint8Array ? buf : buf ? new Uint8Array(buf) : null, b = a && gunzip(a);
    if (!b || b.length < 6 || b[0] !== 84 || b[1] !== 87 || b[2] !== 76 || b[3] !== 86 || b[4] !== FORMAT) return null; // 'TWLV'
    var n = b[5], p = 6, o = 6 + n * 8, out = {};
    for (var i = 0; i < n; i++, p += 8) { var l = (b[p + 4] | b[p + 5] << 8 | b[p + 6] << 16 | b[p + 7] << 24) >>> 0; if (o + l > b.length) return null; out[(b[p] | b[p + 1] << 8) + '_' + (b[p + 2] | b[p + 3] << 8)] = b.subarray(o, o + l); o += l; }
    return out;
  }

  // ------------------------------------------------------------------ a tile
  var D2R = Math.PI / 180, LON0 = 139.7671, LAT0 = 35.6812, E2 = 0.00669438002290, SI = Math.sin(LAT0 * D2R), WW = Math.sqrt(1 - E2 * SI * SI);
  var MX = 6378137 / WW * Math.cos(LAT0 * D2R) * D2R, MZ = 6378137 * (1 - E2) / (WW * WW * WW) * D2R;
  /** north-west corner of a map tile (zoom 14) in decimetres of the world frame */
  function origin(tx, ty) {
    var lon = tx / 16384 * 360 - 180, lat = Math.atan(Math.sinh(Math.PI * (1 - 2 * ty / 16384))) / D2R;
    return [Math.round((lon - LON0) * MX * 10), Math.round(-(lat - LAT0) * MZ * 10)];
  }
  function sgn(o) { return o === 1 || o === '1' || o === true ? 1 : o === -1 || o === '-1' ? 3 : 0; }

  /** bytes of one tile -> Tile or null */
  function decode(b, tx, ty) {
    try { return new Tile(b, +tx, +ty); } catch (e) { return null; }
  }
  function Tile(b, tx, ty) {
    var p = 0, NS = 9, i, j, k, q = [], e = [];
    function rd(s) { var v = 0, m = 1, c; do { if (q[s] >= e[s]) throw 0; c = b[q[s]++]; v += (c & 127) * m; m *= 128; } while (c & 128); return v; }
    function rz(s) { var v = rd(s); return v & 1 ? -(v + 1) / 2 : v / 2; }
    q[NS] = 0; e[NS] = b.length; var len = []; for (i = 0; i < NS; i++) len.push(rd(NS)); p = q[NS]; for (i = 0; i < NS; i++) { q[i] = p; e[i] = p += len[i]; }
    if (p !== b.length) throw 0;
    var O = origin(tx, ty), n = rd(1), np = 0, nk = 0, x = 0, z = 0, y0 = 0;
    this.tx = tx; this.ty = ty; this.n = n; this.ox = O[0] / 10; this.oz = O[1] / 10;
    var cls = this.cls = new Uint8Array(n), br = this.br = new Uint8Array(n), lay = this.lay = new Int8Array(n), ow = this.ow = new Uint8Array(n), P0 = this.p0 = new Int32Array(n + 1), H0 = this.h0 = new Int32Array(n + 1), R0 = this.r0 = new Int32Array(n + 1);
    var MO = [], M0 = this.m0 = new Int32Array(n + 1), XZ = [], KS = [], KY = [], HR = [], RV = [], RS = [], S = [], ST = [0, 1, 2].map(function () { return { l0: new Int32Array(n + 1), f: [], k: [0], s: [], a: [], b: [] }; });
    for (i = 0; i < n; i++) {
      var c = b[q[0]++], f = b[q[0]++], l = b[q[0]++]; cls[i] = c; br[i] = f & 3; ow[i] = f >> 2 & 3; lay[i] = l - 16; P0[i] = np; H0[i] = HR.length / 2; R0[i] = RV.length; M0[i] = MO.length / 3; for (k = 0; k < 3; k++) ST[k].l0[i] = ST[k].f.length;
      var m = rd(1); if (m < 2) throw 0; x += rz(2); z += rz(2); var ax = x, az = z, s = 0; XZ.push(ax / 10 + this.ox, az / 10 + this.oz); S.push(0);
      for (j = 1; j < m; j++) { var dx = rz(2), dz = rz(2); ax += dx; az += dz; s += Math.sqrt(dx * dx + dz * dz) / 10; XZ.push(ax / 10 + this.ox, az / 10 + this.oz); S.push(s); }
      np += m;
      if (f & 32) {
        var nh = rd(1), lk = 0; for (k = 0; k < nh; k++) {
          m = rd(1); var ks = lk + rz(3), ky = y0 + rz(4); y0 = ky; HR.push(nk, nk + m); KS.push(ks * QS); KY.push(ky * QY); for (j = 1; j < m; j++) { ks += rd(3); ky += rz(4); KS.push(ks * QS); KY.push(ky * QY); } lk = ks; nk += m;
        }
      }
      m = rd(1); for (j = 0; j < m; j++) RV.push(b[q[5]++]); k = 0; for (j = 0; j < m - 1; j++) { k += rd(6); RS.push(k / 10); } if (m) RS.push(s);
      if (f & 64) for (k = 0; k < 3; k++) { // deck edges, walls, cross slope: knots with straight lines between them
        var t = ST[k], ns = rd(1), es = 0, va = 0, vb = 0; for (; ns > 0; ns--) {
          var fl = k < 2 ? b[q[5]++] : 1; m = rd(1); es += rz(7); for (j = 0; j < m; j++) { if (j) es += rd(7); if (fl & 1) va += rz(8); if (fl & 2) vb += rz(8); t.s.push(es / 2); t.a.push(fl & 1 ? k < 2 ? va / 10 : va / 4 : NaN); t.b.push(fl & 2 ? vb / 10 : NaN); }
          t.f.push(fl); t.k.push(t.s.length);
        }
      }
      if (f & 128) { k = 0; for (m = rd(1); m > 0; m--) { k += rz(7); var fy = rz(8) / 10; MO.push(k / 10, fy, fy + rd(8) / 10); } } // tunnel mouths
    }
    P0[n] = np; H0[n] = HR.length / 2; R0[n] = RV.length; M0[n] = MO.length / 3; this.mo = new Float32Array(MO); for (k = 0; k < 3; k++) { t = ST[k]; t.l0[n] = t.f.length; t.f = new Uint8Array(t.f); t.k = new Int32Array(t.k); t.s = new Float32Array(t.s); t.a = new Float32Array(t.a); t.b = new Float32Array(t.b); }
    this.xz = new Float64Array(XZ); this.s = new Float32Array(S); this.hr = new Int32Array(HR); this.ks = new Float32Array(KS); this.ky = new Float32Array(KY); this.km = null; this.rv = new Uint8Array(RV); this.rs = new Float32Array(RS); this.edge = ST[0]; this.wall = ST[1]; this.cross = ST[2]; this.grid = null; this.areas = [];
    for (m = rd(1); m > 0; m--) { // decks: a plane and what is left on a grid
      c = b[q[0]++]; f = b[q[0]++]; l = b[q[0]++]; var v = b[q[5]++], bx = rz(2) / 10 + this.ox, bz = rz(2) / 10 + this.oz, bw = rd(2) / 10, bh = rd(2) / 10, A = { code: c, br: f >> 2 & 1, layer: l - 16, kind: v & 15, src: v >> 4 & 3, conf: v >> 6, x0: bx, z0: bz, x1: bx + bw, z1: bz + bh, area: rd(1), px: bx + rz(2) / 10, pz: bz + rz(2) / 10, c: [rz(4) * QY, rz(4) / 1000, rz(4) / 1000], g: [0, 32, 16, 8][f & 3], nx: 0, nz: 0, r: null };
      if (A.g) { A.nx = rd(1); A.nz = rd(1); if (A.nx * A.nz > 4000) throw 0; A.r = new Float32Array(A.nx * A.nz); k = 0; for (j = 0; j < A.r.length; j++) { k += rz(4); A.r[j] = k * QY; } }
      this.areas.push(A);
    }
    for (i = 0; i < NS; i++) if (q[i] !== e[i]) throw 0; // everything read, nothing left: the block is whole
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
    var o = [0, 0], f = strip(this.edge, i, s, o), R = { l: o[0], r: o[1], sl: !!(f & 4), sr: !!(f & 8), wl: NaN, wr: NaN, cs: 0 }; strip(this.wall, i, s, o); R.wl = o[0]; R.wr = o[1]; if (strip(this.cross, i, s, o)) R.cs = o[0]; return R;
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
    var K = this.ks, Y = this.ky, M = this.km || this.tangents(), R = this.hr, h = this.h0[i], he = this.h0[i + 1];
    for (; h < he; h++) {
      var a = R[h * 2], b = R[h * 2 + 1] - 1; if (s < K[a] - 0.6 || s > K[b] + 0.6) continue;
      if (a === b) return Y[a];
      var lo = a, hi = b; while (hi - lo > 1) { var m = lo + hi >> 1; if (K[m] <= s) lo = m; else hi = m; }
      var w = K[hi] - K[lo], t = (s - K[lo]) / w; t = t < 0 ? 0 : t > 1 ? 1 : t; var t2 = t * t, t3 = t2 * t;
      return (2 * t3 - 3 * t2 + 1) * Y[lo] + (t3 - 2 * t2 + t) * w * M[lo] + (3 * t2 - 2 * t3) * Y[hi] + (t3 - t2) * w * M[hi];
    }
    return NaN;
  };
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
    g.next = new Int32Array(next); g.seg = new Int32Array(seg); var bit = g.bit = new Uint8Array(g.w * g.h);   // which class groups are in a square or next to it
    for (i = 0; i < g.h; i++) for (j = 0; j < g.w; j++) { var v = 0; for (k = head[i * g.w + j]; k >= 0; k = g.next[k]) v |= 1 << groupOf(this.cls[lin[g.seg[k]]]); if (v) for (r = Math.max(0, i - 1); r <= Math.min(g.h - 1, i + 1); r++) for (q = Math.max(0, j - 1); q <= Math.min(g.w - 1, j + 1); q++) bit[r * g.w + q] |= v; }
    return this.grid = g;
  };
  /** calls f(j) for the pieces (point j to j + 1) in the squares within r of a place; a piece may come more than once */
  Tile.prototype.near = function (x, z, r, f) {
    var g = this.grid || this.index(), a = Math.max(0, Math.floor((x - r - g.x) / CELL)), b = Math.min(g.w - 1, Math.floor((x + r - g.x) / CELL)), c = Math.max(0, Math.floor((z - r - g.z) / CELL)), d = Math.min(g.h - 1, Math.floor((z + r - g.z) / CELL));
    for (var i = c; i <= d; i++) for (var j = a; j <= b; j++) for (var k = g.head[i * g.w + j]; k >= 0; k = g.next[k]) f(g.seg[k]);
  };

  // cost of one place of the map line (every 5 m): distance, other class, other bridge or layer mark; NIL = not found
  var STEP = 5, NIL = 6, NOTHING = [null];
  /** path of the line p (x z …) through the lines of the tile: list of { i line, dir, q0 q1 along p, a b: chainage of the line = a + b * q } */
  Tile.prototype.trace = function (p, at, sigma, taken) {
    var self = this, X = this.xz, Sg = this.s, n = p.length >> 1, g = groupOf(at.code), Q = [], q = 0, i, j, k, reach = sigma * 2.5, G = this.grid || this.index(), hit = false;
    for (i = 0; i + 1 < n && !hit; i++) { // most lines run where nothing is known: out at once
      var ex = p[i * 2 + 2] - p[i * 2], ez = p[i * 2 + 3] - p[i * 2 + 1], c = Math.ceil(Math.sqrt(ex * ex + ez * ez) / CELL) || 1;
      for (k = 0; k <= c; k++) { var a = Math.floor((p[i * 2] + ex * k / c - G.x) / CELL), b = Math.floor((p[i * 2 + 1] + ez * k / c - G.z) / CELL); if (a >= 0 && b >= 0 && a < G.w && b < G.h && G.bit[b * G.w + a] >> g & 1) { hit = true; break; } }
    }
    if (!hit) return [];
    for (i = 0; i + 1 < n; i++) { var dx = p[i * 2 + 2] - p[i * 2], dz = p[i * 2 + 3] - p[i * 2 + 1], l = Math.sqrt(dx * dx + dz * dz); if (l < 1e-6) continue; var m = Math.ceil(l / STEP); for (k = 0; k < m; k++) { var t = (k + 0.5) / m; Q.push([p[i * 2] + dx * t, p[i * 2 + 1] + dz * t, dx / l, dz / l, q + l * t, l]); } q += l; }
    var len = q, C = [], any = false;
    for (i = 0; i < Q.length; i++) {
      var o = Q[i], best = {}, list = [], gx = Math.floor((o[0] - G.x) / CELL), gz = Math.floor((o[1] - G.z) / CELL); if (gx < 0 || gz < 0 || gx >= G.w || gz >= G.h || !(G.bit[gz * G.w + gx] >> g & 1)) { C.push(NOTHING); continue; }
      this.near(o[0], o[1], reach, function (j) {
        var li = self.grid.line[j]; if (groupOf(self.cls[li]) !== g) return;
        var ax = X[j * 2], az = X[j * 2 + 1], ex = X[j * 2 + 2] - ax, ez = X[j * 2 + 3] - az, L = Math.sqrt(ex * ex + ez * ez); if (!L) return;
        var c = (ex * o[2] + ez * o[3]) / L; if (Math.abs(c) < (Math.min(L, o[5]) > 4 ? 0.9 : 0.6)) return;
        var u = ((o[0] - ax) * ex + (o[1] - az) * ez) / L, v = u < 0 ? 0 : u > L ? L : u, ox = o[0] - ax - ex / L * v, oz = o[1] - az - ez / L * v, d = Math.sqrt(ox * ox + oz * oz); if (d > reach) return;
        if (u < -0.6 && j === self.p0[li] || u > L + 0.6 && j + 2 === self.p0[li + 1]) return; // beyond the end of the line
        var w = d * d / (sigma * sigma); if (self.br[li] !== at.br) w += 5; if (self.lay[li] !== at.lay) w += 4; if (self.cls[li] !== at.code) w += (self.cls[li] ^ 1) === at.code ? 0.5 : 1.5; if (at.ow && self.ow[li]) { if ((at.ow === self.ow[li]) !== c > 0) w += 5; } else if (at.ow || self.ow[li]) w += 0.7; // the tiles keep the direction of one-way lines
        var sq = Sg[j] + v; if (taken && taken(li, sq)) w += 4;
        if (w >= NIL + 0.5 || best[li] && best[li].w <= w) return; best[li] = { i: li, s: sq, w: w, dir: c > 0 ? 1 : -1 };
      });
      for (k in best) list.push(best[k]); if (list.length > 6) { list.sort(function (a, b) { return a.w - b.w; }); list.length = 6; }
      if (list.length) any = true; list.push(null); C.push(list);
    }
    if (!any) return [];
    // cheapest path
    var cost = [], from = [], prev = null;
    for (i = 0; i < Q.length; i++) {
      var A = C[i], cs = new Float64Array(A.length), fr = new Int32Array(A.length), dq = i ? Q[i][4] - Q[i - 1][4] : 0;
      for (j = 0; j < A.length; j++) {
        var b = A[j], own = b ? b.w : NIL, bestc = i ? 1e18 : own, bi = 0;
        if (i) for (k = 0; k < C[i - 1].length; k++) {
          var a = C[i - 1][k], tr;
          if (!a || !b) tr = a === b ? 0 : 1.5;
          else if (a.i === b.i && a.dir === b.dir) { var ds = (b.s - a.s) * b.dir, er = Math.abs(ds - dq); tr = er < 1.5 + 0.3 * dq ? 0 : 6; }
          else { var ra = a.dir > 0 ? this.lengthOf(a.i) - a.s : a.s, rb = b.dir > 0 ? b.s : this.lengthOf(b.i) - b.s; tr = Math.abs(ra + rb - dq) < 3 ? 0.4 : 4; }
          var v2 = prev[k] + tr + own; if (v2 < bestc) { bestc = v2; bi = k; }
        }
        cs[j] = bestc; fr[j] = bi;
      }
      cost.push(cs); from.push(fr); prev = cs;
    }
    var at_ = 0; for (j = 1; j < prev.length; j++) if (prev[j] < prev[at_]) at_ = j;
    var path = new Array(Q.length); for (i = Q.length - 1; i >= 0; i--) { path[i] = C[i][at_]; at_ = from[i][at_]; }
    // parts: places on one line in a row; their ends are the ends of the lines
    var out = [], cur = null;
    for (i = 0; i < path.length; i++) {
      var h = path[i], z = Q[i][4];
      if (h && cur && cur.i === h.i && cur.dir === h.dir && Math.abs((h.s - cur.s[cur.s.length - 1]) * h.dir - (z - cur.q[cur.q.length - 1])) < 4 + 0.3 * (z - cur.q[cur.q.length - 1])) { cur.q.push(z); cur.s.push(h.s); cur.w += h.w; }
      else if (h) { cur = { i: h.i, dir: h.dir, q: [z], s: [h.s], w: h.w, first: i, last: i }; out.push(cur); }
      if (h) cur.last = i; else cur = null;
    }
    for (i = 0; i < out.length; i++) {
      var c0 = out[i], L0 = this.lengthOf(c0.i), nq = c0.q.length, before = c0.dir > 0 ? c0.s[0] : L0 - c0.s[0], after = c0.dir > 0 ? L0 - c0.s[nq - 1] : c0.s[nq - 1];
      var lo = c0.first ? Q[c0.first - 1][4] : -1e-9, hi = c0.last + 1 < Q.length ? Q[c0.last + 1][4] : len + 1e-9;
      c0.q0 = Math.max(0, lo, c0.q[0] - Math.max(0, before)); c0.q1 = Math.min(len, hi, c0.q[nq - 1] + Math.max(0, after));
      if (!c0.first && c0.q0 < 1.2) c0.q0 = 0; if (c0.last === Q.length - 1 && len - c0.q1 < 1.2) c0.q1 = len;
    }
    for (i = 0; i + 1 < out.length; i++) if (out[i + 1].first === out[i].last + 1) { var mid = Math.max(out[i].q[out[i].q.length - 1], Math.min(out[i + 1].q[0], (out[i].q1 + out[i + 1].q0) / 2)); out[i].q1 = out[i + 1].q0 = mid; }
    return out;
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
    var self = this, res = [], tr = [], got = [], i, k;
    for (i = 0; i < this.n; i++) got.push([]);
    function take(P, o) { for (var k = 0; k < P.length; k++) { var c = P[k], u = along(c, c.q0), v = along(c, c.q1); got[c.i].push(Math.min(u, v), Math.max(u, v), o); } }
    function taken(li, s) { var g = got[li]; for (var k = 0; k < g.length; k += 3) if (g[k + 2] !== me && s > g[k] + 0.5 && s < g[k + 1] - 0.5) return true; return false; }
    function found(P) { var m = 0; for (var k = 0; k < P.length; k++) m += P[k].q1 - P[k].q0; return m; }
    var me = -1, A = [];
    for (i = 0; i < list.length; i++) { var at = attrs(list[i]); A.push(at); tr.push(at.code < 0 || !this.n ? [] : this.trace(list[i].pts, at, 0.6)); take(tr[i], i); }
    for (i = 0; i < list.length; i++) {
      at = A[i]; if (at.code < 0 || !this.n) continue;
      var L = 0, p = list[i].pts, all = found(tr[i]), marked = at.br || at.lay || at.code < 20; for (k = 2; k < p.length; k += 2) L += Math.hypot(p[k] - p[k - 2], p[k + 1] - p[k - 1]);
      if (marked ? all > 0.97 * L : tr[i].length) continue;
      me = i; var P = this.trace(p, at, marked ? 1.2 : 0.9, taken); if (found(P) > all + 1) { tr[i] = P; take(P, i); }
    }
    for (i = 0; i < list.length; i++) res.push(tr[i].length ? this.build(list[i].pts, tr[i], opt) : null);
    return res;
  };

  /** The answer for one line:
   *  n points q (metres along the line), x, z (on the line of the map), y (height T.P.; NaN: on the ground of the game, nothing known);
   *  line[k], kind[k], src[k], conf[k] (0 … 3) belong to the piece from point k to k + 1: line = index of the data line or -1 when nothing
   *  is known about that piece (it lies on the ground); s[k] is the chainage of the point on the data line;
   *  parts: { q0, q1, a, b (first and last point), kind, src, conf, line } in order, without the pieces on which nothing is known;
   *  cover: metres of the line that were found. Straight lines between the points stay within opt.tol (0.03 m) of the smooth height. */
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
    var m = out.length, R = { n: m, len: len, cover: cover, q: new Float32Array(m), x: new Float64Array(m), z: new Float64Array(m), y: new Float32Array(m), s: new Float32Array(m), line: new Int32Array(m), kind: new Uint8Array(m), src: new Uint8Array(m), conf: new Uint8Array(m), l: new Float32Array(m), r: new Float32Array(m), wl: new Float32Array(m), wr: new Float32Array(m), cs: new Float32Array(m), share: new Uint8Array(m), dir: new Int8Array(m), parts: parts, mouths: MO }, two = [0, 0];
    for (i = 0; i < m; i++) { var o = out[i], w = pos(o.q); R.q[i] = o.q; R.x[i] = w[0]; R.z[i] = w[1]; R.y[i] = o.y; R.line[i] = o.r >= 0 ? o.c.i : -1; R.s[i] = o.c ? along(o.c, o.q) : 0; if (o.r >= 0) { R.kind[i] = o.r & 15; R.src[i] = o.r >> 4 & 3; R.conf[i] = o.r >> 6; } this.side(R, i, o.c, two); }
    return R;
  };

  // deck, walls and cross slope at point i of an answer, turned into the direction of the line of the map
  Tile.prototype.side = function (R, i, c, o) {
    R.l[i] = R.r[i] = R.wl[i] = R.wr[i] = NaN; if (!c) return; var s = R.s[i], d = c.dir > 0; R.dir[i] = c.dir;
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

  // ------------------------------------------------------------------ files
  /** Loads the files of data/levels and keeps the last tiles. o = { base: 'data/levels/', query: '?v=4', keep: 40, fetch }.
   *  fetch(url) -> Promise of a Response (default: the fetch of the page or worker), or of an ArrayBuffer / Uint8Array (Node) */
  function Store(o) { o = o || {}; this.base = o.base || 'data/levels/'; this.query = o.query || ''; this.keep = o.keep || 40; this.get = o.fetch || function (u) { return fetch(u); }; this.idx = null; this.files = new Map(); this.tiles = new Map(); this.bad = 0; }
  Store.prototype.bytes = function (name) { var self = this; return Promise.resolve().then(function () { return self.get(self.base + name + self.query); }).then(function (r) { return !r ? null : r.arrayBuffer ? r.ok === false ? null : r.arrayBuffer() : r; }).then(function (b) { return b ? b instanceof Uint8Array ? b : new Uint8Array(b) : null; }).catch(function () { return null; }); };
  Store.prototype.index = function () { var self = this; if (!this.idx) this.idx = this.bytes('index.json').then(function (b) { var j = null; try { var t = ''; for (var i = 0; b && i < b.length; i++) t += String.fromCharCode(b[i]); j = JSON.parse(t); } catch (e) { j = null; } if (!j || j.format !== FORMAT || !j.files) { self.idx = null; self.bad++; return null; } var s = {}; for (var k = 0; k < j.files.length; k++) s[j.files[k]] = 1; return s; }); return this.idx; };
  /** the tile (zoom 14) -> Promise of a Tile, or of null: no file, damaged, not reachable. A failed file is asked for again with the next call. */
  Store.prototype.load = function (x, y) {
    var self = this, key = x + '_' + y, t = this.tiles.get(key); if (t) { this.tiles.delete(key); this.tiles.set(key, t); return t.p; }
    var rec = { v: undefined, p: null }; rec.p = this.index().then(function (s) {
      if (!s) { self.tiles.delete(key); return null; } var n = '14_' + x + '_' + y; if (!s[n]) n = '13_' + (x >> 1) + '_' + (y >> 1); if (!s[n]) n = '12_' + (x >> 2) + '_' + (y >> 2); if (!s[n]) return rec.v = null;
      var f = self.files.get(n); if (!f) { f = self.bytes(n + '.bin').then(function (b) { var u = b && unpack(b); if (!u) { self.files.delete(n); self.bad++; } return u; }); self.files.set(n, f); while (self.files.size > 12) self.files.delete(self.files.keys().next().value); }
      return f.then(function (u) { if (!u) { self.tiles.delete(key); return null; } var b = u[key]; return rec.v = b ? decode(b, x, y) : null; });
    });
    this.tiles.set(key, rec); while (this.tiles.size > this.keep) this.tiles.delete(this.tiles.keys().next().value); return rec.p;
  };
  /** the tile when it is there already: Tile, null (nothing known) or undefined (not loaded) */
  Store.prototype.peek = function (x, y) { var t = this.tiles.get(x + '_' + y); return t ? t.v : undefined; };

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

  root.TWLevels = { FORMAT: FORMAT, KIND: KIND, SRC: SRC, classCode: classCode, groupOf: groupOf, gunzip: gunzip, unpack: unpack, decode: decode, origin: origin, Tile: Tile, Store: Store, halfWidth: halfWidth, wallHeight: wallHeight, depth: depth };
  if (typeof module === 'object' && module && module.exports) module.exports = root.TWLevels;
})(typeof globalThis !== 'undefined' ? globalThis : typeof self !== 'undefined' ? self : this);
