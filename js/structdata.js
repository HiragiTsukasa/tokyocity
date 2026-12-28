// Structures of the real city (heights of ways, bridges, piers, stairs, retaining walls, platforms): loads the files of data/struct/ and hands them to the readers.
//
// One file per map tile of zoom 14 holds everything that is known there; small neighbours share a file. This script finds the file, fetches it with a time limit, unpacks and
// checks it, and keeps the last tiles. What is inside is read by structlevels.js (heights and kinds of ways), structshapes.js (piers, spans, stairs, lifts, names, landmarks),
// walldata.js and wallground.js (retaining walls and the ground beside them) and stationdata.js (platforms): all of them take the frame, the byte reader and the unpacking from here.
//
// Plain scripts without imports or exports, no three.js. Order: this one first, then the readers. They put TWStruct, TWLevels, TWShapes, TWWalls, TWWallGround, TWStations on globalThis.
//   module    import './structdata.js?v=N'; import './structlevels.js?v=N'; ...
//   worker    try { importScripts('structdata.js?v=N', 'structlevels.js?v=N', ...); } catch (e) { /* the game goes on without */ }
//   Node      await import('.../js/structdata.js'); ...
//
// THREE ANSWERS, everywhere: a tile; null = nothing is known there, for certain; undefined = there is a file, but it is not here (still on its way, too slow, damaged, no network).
// After undefined the game builds what it can build without the data, and nothing throws; the next request after 30 s tries once more.
//
// IN THE TILE WORKER                                                                       base: absolute address, the page sends it (new URL('data/struct/', document.baseURI).href)
//   const R = self.TWStruct && TWStruct.worker({ base, query: '?v=N' });
//   R.begin(tx, ty);                                 // when the page asks for the tile, beside the request for the map tile
//   const t = await R.ready(tx, ty, 2500);           // when the map tile is decoded; undefined when it is not here within 2.5 s
//   const r = t && t.ways(lines);                    // heights and kinds of all ways of the map tile, see TWLevels
//   const g = R.give(tx, ty);                        // everything unpacked, to be handed over: postMessage({ ..., struct: g && g.data }, [...buffers, ...(g ? g.buffers : [])]); the worker forgets the tile
//   R.drop(tx, ty);                                  // nobody wants it any more
// WHERE THE CELLS ARE BUILT (the page, or a module worker: nothing here needs a page; in a worker base has to be absolute)
//   const P = TWStruct.page({ base: 'data/struct/', query: '?v=N' });
//   P.take(e.data.struct);                           // from the worker -> tile (nothing or a broken one: null)
//   const t = P.tile(tx, ty);                        // what is here; asks nobody
//   P.load(tx, ty);                                  // Promise: loads and unpacks it right here (only where no tile worker does it)
//   P.near(x, z, r)                                  // the tiles within r metres of a place that are here
//   P.deckAt(x, z, y)                                // the slab under a place, whichever tile it belongs to
//   t.levels, t.shapes, t.walls, t.stations          // each one or null
//   P.landmarks                                      // see TWShapes.landmarks()
//
// World frame of the game: metres, +x east, -z north, y = elevation T.P.
(function (root) {
  'use strict';
  var FORMAT = 1, PARTS = ['levels', 'shapes', 'walls', 'stations', 'course'];

  // ------------------------------------------------------------------ frame of js/geo.js
  var LON0 = 139.7671, LAT0 = 35.6812, D = Math.PI / 180, S0 = Math.sin(LAT0 * D), E2 = 0.00669438002290, W0 = Math.sqrt(1 - E2 * S0 * S0), MX = 6378137 / W0 * Math.cos(LAT0 * D) * D, MZ = 6378137 * (1 - E2) / (W0 * W0 * W0) * D;
  /** west and north edge of a column / row of map tiles */
  function xOf(t, zoom) { return (t / Math.pow(2, zoom) * 360 - 180 - LON0) * MX; }
  function zOf(t, zoom) { return (LAT0 - Math.atan(Math.sinh(Math.PI * (1 - 2 * t / Math.pow(2, zoom)))) / D) * MZ; }
  /** the map tile of zoom 14 at a place: [tx, ty], with fractions */
  function tileAt(x, z) { var s = Math.sin((LAT0 - z / MZ) * D); return [(x / MX + LON0 + 180) / 360 * 16384, (0.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI)) * 16384]; }

  // ------------------------------------------------------------------ bytes
  /** reads b[p] ... b[e - 1]: whole numbers of 7 bits a byte, lowest first, 128 = more follows; signed ones as 0, -1, 1, -2, ... Reading past the end throws; the readers catch it */
  function Bytes(b, p, e) { this.b = b; this.p = p || 0; this.e = e === undefined ? b.length : e; }
  Bytes.prototype = {
    byte: function () { if (this.p >= this.e) throw new Error('cut off'); return this.b[this.p++]; },
    u: function () { var b = this.b, p = this.p, c = b[p++], v, m; if (c < 128 && p <= this.e) { this.p = p; return c; } v = c & 127; m = 128; for (;;) { if (p >= this.e) throw new Error('cut off'); c = b[p++]; v += (c & 127) * m; if (c < 128) break; m *= 128; } this.p = p; return v; },
    i: function () { var v = this.u(); return v & 1 ? -(v + 1) / 2 : v / 2; },
    /** the next n bytes as a reader of their own */
    part: function (n) { var p = this.p; if (!(n >= 0) || p + n > this.e) throw new Error('cut off'); this.p = p + n; return new Bytes(this.b, p, p + n); },
    text: function () { var n = this.u(), p = this.p; if (p + n > this.e) throw new Error('cut off'); this.p = p + n; return utf8(this.b.subarray(p, p + n)); },
    /** n blocks, each with its length in front of all of them */
    parts: function (n) { var l = [], r = [], i; for (i = 0; i < n; i++) l.push(this.u()); for (i = 0; i < n; i++) r.push(this.part(l[i])); return r; },
    done: function () { if (this.p !== this.e) throw new Error('something is left'); }
  };
  var DECODER = null; function utf8(b) { return (DECODER = DECODER || new TextDecoder()).decode(b); }

  // ------------------------------------------------------------------ gzip
  var LB = [3, 4, 5, 6, 7, 8, 9, 10, 11, 13, 15, 17, 19, 23, 27, 31, 35, 43, 51, 59, 67, 83, 99, 115, 131, 163, 195, 227, 258], LX = [0, 0, 0, 0, 0, 0, 0, 0, 1, 1, 1, 1, 2, 2, 2, 2, 3, 3, 3, 3, 4, 4, 4, 4, 5, 5, 5, 5, 0];
  var DB = [1, 2, 3, 4, 5, 7, 9, 13, 17, 25, 33, 49, 65, 97, 129, 193, 257, 385, 513, 769, 1025, 1537, 2049, 3073, 4097, 6145, 8193, 12289, 16385, 24577], DX = [0, 0, 0, 0, 1, 1, 2, 2, 3, 3, 4, 4, 5, 5, 6, 6, 7, 7, 8, 8, 9, 9, 10, 10, 11, 11, 12, 12, 13, 13];
  var CO = [16, 17, 18, 0, 8, 7, 9, 6, 10, 5, 11, 4, 12, 3, 13, 2, 14, 1, 15], CRC = null, FIX = null;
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
  /** the content of a gzip file, or null when it is damaged (length and checksum are looked at). At once, for browsers without DecompressionStream */
  function gunzipSync(b) {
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
        var T = lt.t, TM = lt.m, D_ = dt.t, DM = dt.m;
        for (;;) {
          while (nb < 15) { if (p > e + 16) return null; hold |= (p < e ? b[p] : 0) << nb; p++; nb += 8; }
          var s = T[hold & TM], sl = s & 15; if (!sl) return null; hold >>>= sl; nb -= sl; s >>= 4;
          if (s < 256) { if (o >= size) return null; out[o++] = s; continue; }
          if (s === 256) break;
          s -= 257; if (s > 28) return null; var L = LB[s]; if (LX[s]) L += bits(LX[s]);
          while (nb < 15) { hold |= (p < e ? b[p] : 0) << nb; p++; nb += 8; }
          var d = D_[hold & DM], dl = d & 15; if (!dl) return null; hold >>>= dl; nb -= dl; d >>= 4; if (d > 29) return null; var ds = DB[d]; if (DX[d]) ds += bits(DX[d]);
          if (ds > o || o + L > size) return null; for (i = 0; i < L; i++, o++) out[o] = out[o - ds];
        }
      }
    } catch (x) { return null; }
    if (o !== size) return null;
    if (!CRC) { CRC = new Int32Array(256); for (i = 0; i < 256; i++) { var c = i; for (var k = 0; k < 8; k++) c = c & 1 ? c >>> 1 ^ 0xedb88320 : c >>> 1; CRC[i] = c; } }
    var r = -1; for (i = 0; i < size; i++) r = r >>> 8 ^ CRC[(r ^ out[i]) & 255];
    return (r ^ -1) === (b[e] | b[e + 1] << 8 | b[e + 2] << 16 | b[e + 3] << 24) ? out : null;
  }
  /** the same as a promise, with the browser's own DecompressionStream where there is one (it checks length and checksum too) */
  function gunzip(b) {
    if (!b || b.length < 20 || b[0] !== 31 || b[1] !== 139) return Promise.resolve(null);
    if (API.streams && typeof DecompressionStream === 'function' && typeof Response === 'function') try { return new Response(new Response(b).body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer().then(function (a) { return new Uint8Array(a); }, function () { return null; }); } catch (e) { /* the own one */ }
    return Promise.resolve(gunzipSync(b));
  }

  // ------------------------------------------------------------------ a file: 'TWST', format, number of tiles n, 0, 0, n x { x, y (2 bytes each), 5 lengths (4 bytes each) }, then the parts one after the other
  /** bytes of an unpacked file -> { '<x>_<y>': { levels, shapes, walls, stations, course: bytes or null }, ... } or null */
  function open(b) {
    if (!b || b.length < 8 || b[0] !== 84 || b[1] !== 87 || b[2] !== 83 || b[3] !== 84 || b[4] !== FORMAT) return null;
    var n = b[5], p = 8, k = PARTS.length, o = 8 + n * (4 + 4 * k), out = {}, i, j, l, t; if (o > b.length) return null;
    for (i = 0; i < n; i++) {
      t = out[(b[p] | b[p + 1] << 8) + '_' + (b[p + 2] | b[p + 3] << 8)] = {}; p += 4;
      for (j = 0; j < k; j++, p += 4) { l = (b[p] | b[p + 1] << 8 | b[p + 2] << 16 | b[p + 3] << 24) >>> 0; if (o + l > b.length) return null; t[PARTS[j]] = l ? b.subarray(o, o + l) : null; o += l; }
    }
    return o === b.length ? out : null;
  }
  // the files that exist (join/pack.mjs writes this list): zoom, then rows with ranges of columns. For other places nothing is asked from the server
  var FILES = /*FILES*/'12/1610:3629-3630,3632 12/1611:3629 12/1612:3629 12/1613:3631 12/1614:3632 12/1615:3638 13/3221:7262-7263 13/3222:7260-7264,7266,7270-7271,7273-7274,7276-7278 13/3223:7261-7264,7266-7268,7271-7273,7278 13/3224:7260-7264,7267-7272,7279 13/3225:7260-7266,7269-7271,7279 13/3226:7264,7279 13/3227:7264,7271-7272,7277-7278 13/3228:7266,7276-7277 13/3229:7268,7270,7274,7277 14/6440:14515 14/6441:14525 14/6443:14525,14532 14/6444:14522-14523,14525-14526,14530-14532,14554 14/6445:14520,14528-14531,14534,14547-14551,14553,14558 14/6446:14529-14531,14534,14538-14541,14546-14555,14557-14558 14/6447:14521,14530-14532,14535,14538-14542,14544-14545,14548-14555,14557-14558 14/6448:14521,14523-14524,14528,14530-14533,14537,14545-14558 14/6449:14521,14525,14528,14530-14533,14535,14539,14541-14543,14545-14557 14/6450:14523,14530,14534-14557 14/6451:14529-14530,14532-14537,14544-14558 14/6452:14523,14530-14557 14/6453:14529-14557 14/6454:14529-14541,14544-14554 14/6455:14530-14540,14546-14553 14/6456:14534-14540,14546-14552 14/6457:14535-14541,14548-14552 14/6458:14537-14539,14548,14550-14553 14/6459:14538-14539,14550-14553 14/6460:14538-14540 14/6461:14539-14540 14/6462:14556'/*END*/, INDEX = null;
  function index() { if (!INDEX) { INDEX = {}; FILES.split(' ').forEach(function (r) { var a = r.split(/[/:]/); if (a[2]) a[2].split(',').forEach(function (q) { var e = q.split('-').map(Number), x; for (x = e[0]; x <= e[e.length - 1]; x++) INDEX[a[0] + '_' + x + '_' + a[1]] = 1; }); }); } return INDEX; }
  /** name of the file that holds the map tile (tx, ty) of zoom 14, or null */
  function fileOf(tx, ty) { var I = index(), z, n; for (z = 0; z < 3; z++) { n = (14 - z) + '_' + (tx >> z) + '_' + (ty >> z); if (I[n]) return n; } return null; }

  // ------------------------------------------------------------------ a tile
  var READER = { levels: 'TWLevels', shapes: 'TWShapes', walls: 'TWWalls', stations: 'TWStations' };
  function Tile(tx, ty, raw) { this.tx = tx; this.ty = ty; this.x0 = xOf(tx, 14); this.z0 = zOf(ty, 14); this.x1 = xOf(tx + 1, 14); this.z1 = zOf(ty + 1, 14); this._raw = {}; for (var k in raw) this._raw[k] = raw[k]; this._part = {}; }  // a list of its own: the bytes are let go once they are read, but the file may be asked for the same tile again
  // a part is unpacked when somebody asks for it for the first time
  function part(t, name) {
    var v = t._part[name], r, b; if (v !== undefined) return v; b = t._raw[name]; if (!b) return (t._part[name] = null); r = root[READER[name]]; if (!r) return null;
    try { v = r.decode(b, t.tx, t.ty); } catch (e) { v = null; } t._raw[name] = null; return (t._part[name] = v || null);
  }
  Object.keys(READER).forEach(function (name) { Object.defineProperty(Tile.prototype, name, { get: function () { return part(this, name); } }); });
  /** heights and kinds of all lines of the map tile at once: TWLevels matchAll(), after the few ways whose course is wrong on the map got the measured one (r.pts then holds it). List of { pts: [x, z, ...], class, subclass, brunnel, layer, oneway, ramp } -> list of results or nulls */
  Tile.prototype.ways = function (list, opt) {
    var L = this.levels, self = this, moved = [], q, r; if (!L) return list.map(function () { return null; });
    q = this._raw.course ? list.map(function (a, i) { var p = self.course(a.pts, a); if (!p) return a; moved[i] = p; r = {}; for (var k in a) r[k] = a[k]; r.pts = p; return r; }) : list;
    r = L.matchAll(q, opt); moved.forEach(function (p, i) { if (r[i]) r[i].pts = p; }); return r;
  };
  /** the measured course of a line that the map draws in a wrong place, or null for all others */
  Tile.prototype.course = function (pts, a) {
    if (this._course === undefined) { this._course = []; try { var r = new Bytes(this._raw.course), n = r.u(), i, j, k, m, l, x, z; for (i = 0; i < n; i++) { l = []; for (j = 0; j < 2; j++) { m = r.u(); k = []; x = z = 0; while (m--) { x += r.i(); z += r.i(); k.push(this.x0 + x / 10, this.z0 + z / 10); } l.push(k); } this._course.push(l); } r.done(); } catch (e) { this._course = []; } }
    for (var c = 0; c < this._course.length; c++) { var o = follow(this._course[c][0], this._course[c][1], pts, a); if (o) return o; } return null;
  };
  function lengths(p) { var s = [0], i; for (i = 2; i < p.length; i += 2) s.push(s[s.length - 1] + Math.sqrt(Math.pow(p[i] - p[i - 2], 2) + Math.pow(p[i + 1] - p[i - 1], 2))); return s; }
  function foot(p, s, x, z) { var b = null, i, dx, dz, l, u, d; for (i = 0; i + 3 < p.length; i += 2) { dx = p[i + 2] - p[i]; dz = p[i + 3] - p[i + 1]; l = dx * dx + dz * dz || 1; u = Math.max(0, Math.min(1, ((x - p[i]) * dx + (z - p[i + 1]) * dz) / l)); d = Math.sqrt(Math.pow(p[i] + dx * u - x, 2) + Math.pow(p[i + 1] + dz * u - z, 2)); if (!b || d < b[0]) b = [d, s[i / 2] + Math.sqrt(l) * u]; } return b; }
  // old, neu: the wrong and the measured course, equal at both ends. The part of pts that lies on the old one (vertices within 1 m of it, and its ends within 1 m of pts, whose vertices can be far apart) is replaced by the same part of the new one
  function follow(old, neu, pts, a) {
    if (a && a['class'] && a['class'] !== 'path') return null; var so = lengths(old), sn = lengths(neu), sp = lengths(pts), L = so[so.length - 1], M = sn[sn.length - 1], on = [], K = [], i, f, n = pts.length / 2, m = old.length;
    for (i = 0; i < n; i++) { f = foot(old, so, pts[i * 2], pts[i * 2 + 1]); on.push(f[0] < 1); if (f[0] < 1) K.push([sp[i], f[1]]); }
    f = foot(pts, sp, old[0], old[1]); if (f[0] < 1) K.push([f[1], 0]); f = foot(pts, sp, old[m - 2], old[m - 1]); if (f[0] < 1) K.push([f[1], L]);
    if (K.length < 2) return null; K.sort(function (u, v) { return u[0] - v[0]; }); var p = K[0], q = K[K.length - 1]; if (Math.abs(q[1] - p[1]) < 4) return null;
    for (i = 0; i < n; i++) if (!on[i] && sp[i] > p[0] && sp[i] < q[0]) return null;
    for (i = 1; i < K.length; i++) if (K[i][0] - K[i - 1][0] > 4) { f = place(pts, sp, (K[i][0] + K[i - 1][0]) / 2); if (foot(old, so, f[0], f[1])[0] > 1) return null; }      // a line that only touches both ends
    var o = [], lo = p[1] / L * M, hi = q[1] / L * M, add = function (s) { f = place(neu, sn, s); o.push(f[0], f[1]); };
    for (i = 0; i < n && sp[i] < p[0] - 0.05; i++) o.push(pts[i * 2], pts[i * 2 + 1]);
    add(lo); if (lo < hi) { for (i = 0; i < sn.length; i++) if (sn[i] > lo + 0.5 && sn[i] < hi - 0.5) o.push(neu[i * 2], neu[i * 2 + 1]); } else for (i = sn.length - 1; i >= 0; i--) if (sn[i] < lo - 0.5 && sn[i] > hi + 0.5) o.push(neu[i * 2], neu[i * 2 + 1]);
    add(hi); for (i = 0; i < n; i++) if (sp[i] > q[0] + 0.05) o.push(pts[i * 2], pts[i * 2 + 1]); return o;
  }
  // the point of polyline p (lengths s) at the metre t
  function place(p, s, t) { var k = 1; while (k < s.length - 1 && s[k] < t) k++; var u = Math.max(0, Math.min(1, (t - s[k - 1]) / (s[k] - s[k - 1] || 1))); return [p[k * 2 - 2] + (p[k * 2] - p[k * 2 - 2]) * u, p[k * 2 - 1] + (p[k * 2 + 1] - p[k * 2 - 1]) * u]; }
  /** bytes held (about) */
  Object.defineProperty(Tile.prototype, 'bytes', { get: function () { var s = 0; buffersOf(this._part).forEach(function (b) { s += b.byteLength; }); buffersOf(this._raw).forEach(function (b) { s += b.byteLength; }); return s; } });

  // ---- from the worker to the page: typed arrays are handed over, not copied
  function buffersOf(o) {
    var l = [], seen = new Set(); (function f(o, d) { if (!o || typeof o !== 'object' || d > 9) return; if (o.buffer && o.byteLength !== undefined) { if (!seen.has(o.buffer)) { seen.add(o.buffer); l.push(o.buffer); } return; } if (seen.has(o)) return; seen.add(o); if (Array.isArray(o)) { if (typeof o[0] === 'object') for (var i = 0; i < o.length; i++) f(o[i], d + 1); } else for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) f(o[k], d + 1); })(o, 0); return l;
  }
  /** everything of a tile, unpacked, as plain data: { data, buffers } for postMessage. The tile is empty afterwards */
  function pack(t) {
    var d = { tx: t.tx, ty: t.ty, part: {}, course: t._raw.course ? t._raw.course.slice() : null }, name; for (name in READER) { var v = t[name], r = root[READER[name]]; if (!v) { if (t._raw[name]) (d.raw = d.raw || {})[name] = t._raw[name].slice(); continue; } if (v.prepare) v.prepare(0); d.part[name] = r.plain ? r.plain(v) : v; }
    var b = buffersOf(d); t._part = {}; t._raw = {}; return { data: d, buffers: b };
  }
  function unpack(d) {
    try { if (!d || !(d.tx >= 0) || !(d.ty >= 0) || !d.part) return null; var t = new Tile(d.tx, d.ty, d.raw || {}), name; t._raw.course = d.course || null; for (name in READER) if (d.part[name]) { var r = root[READER[name]]; t._part[name] = r && r.revive(d.part[name]) || null; } return t; } catch (e) { return null; }
  }

  // ------------------------------------------------------------------ network
  /** get(name, json, fresh, job): bytes (or the object of a JSON file), null = there is no such file, undefined = no network, or not usable, or nothing has arrived for o.limit ms (20 s; what still arrives is not
   *  cut off, however slow). fresh: past the browser's cache. job: { got: counts the pieces that arrive, stop(): give it up }. o: base, query, fetch (address, options -> Response, bytes or null), news (bytes that have just arrived) */
  function getter(o) {
    var F = o.fetch || function (u, i) { return root.fetch(u, i); }, step = (o.limit || 20000) / 20;
    return function (name, json, fresh, job) {
      var c = typeof AbortController === 'function' ? new AbortController() : null, timer = null, idle = 0, end;
      job = job || {}; job.got = 0;
      var over = new Promise(function (ok) { end = ok; });
      job.stop = function () { clearTimeout(timer); end(undefined); if (c) try { c.abort(); } catch (e) { /* old browser */ } };
      // (steps are counted, not the clock: while this thread computes something else nothing can arrive)
      (function tick() { if (++idle > 20) job.stop(); else timer = setTimeout(tick, step); })();
      function heard(n) { idle = 0; job.got++; if (o.news) o.news(n); }
      function body(r) {
        if (!r.body || !r.body.getReader) return r.arrayBuffer().then(function (a) { heard(a.byteLength); return new Uint8Array(a); });
        var rd = r.body.getReader(), parts = [], n = 0;
        return (function next() {
          return rd.read().then(function (q) {
            if (!q.done) { parts.push(q.value); n += q.value.length; heard(q.value.length); return next(); }
            var u = new Uint8Array(n), i, p = 0; for (i = 0; i < parts.length; i++) { u.set(parts[i], p); p += parts[i].length; } return u;
          });
        })();
      }
      var init = c ? { signal: c.signal } : {}; if (fresh) init.cache = 'reload';
      var run = Promise.resolve().then(function () { return F((o.base || '') + name + (o.query || ''), init); }).then(function (r) {
        if (r === null || r === undefined) return r; if (r.byteLength !== undefined) return r.buffer ? r : new Uint8Array(r);      // (bytes)
        if (r.status === 404 || r.status === 410) return null; if (!r.ok) return undefined; heard(0); return body(r);
      }).then(function (b) { return b && json ? JSON.parse(utf8(b)) : b; }).catch(function () { return undefined; });
      return Promise.race([run, over]).then(function (v) { clearTimeout(timer); return v; });
    };
  }
  /** Keeps tiles. o: base, query, fetch, limit, keep (number of tiles, 9), again (ms until a failed file is asked for once more, 30000), max (files under way at the same time, 4) */
  function Store(o) { o = o || {}; this.get = getter({ base: o.base === undefined ? 'data/struct/' : o.base, query: o.query, fetch: o.fetch, limit: o.limit, news: o.news }); this.keep = o.keep || 9; this.again = o.again === undefined ? 30000 : o.again; this.tiles = new Map(); this.files = new Map(); this.max = o.max || 4; this.busy = 0; this.queue = []; this.loaded = 0; }
  Store.prototype = {
    /** is there a file for this map tile? */
    has: function (tx, ty) { return fileOf(tx, ty) !== null; },
    _old: function (e) { return e.bad && Date.now() - e.t >= this.again; },
    // a file -> { p: Promise of its tiles or of null, bad, damaged }
    _file: function (name) {
      var self = this, f = this.files.get(name); if (f && !this._old(f)) return f; var fresh = !!(f && f.damaged);
      f = { t: Date.now(), bad: false, damaged: false, p: null, job: { got: 0 }, wait: true, off: false, want: new Set() }; this.files.set(name, f);
      f.p = new Promise(function (go) { if (self.busy < self.max) { self.busy++; go(); } else self.queue.push(go); }).then(function () { f.wait = false; return f.off ? undefined : self.get(name + '.bin', false, fresh, f.job); }).then(function (b) { var n = self.queue.shift(); f.off = true; if (n) n(); else self.busy--; if (!b) { f.bad = true; return null; } self.loaded += b.length; return gunzip(b).then(open).then(function (q) { if (!q) f.bad = f.damaged = true; return q; }); }).catch(function () { f.bad = true; return null; });
      while (this.files.size > 6) { var k = this.files.keys().next().value; if (k === name) break; this.files.delete(k); } return f;      // a file is needed only until its tiles are taken out of it
    },
    /** Promise of the tile, of null or of undefined, see above */
    load: function (tx, ty) {
      var k = tx + '_' + ty, e = this.tiles.get(k), name; if (e && !this._old(e)) { this.tiles.delete(k); this.tiles.set(k, e); return e.p; }
      name = fileOf(tx, ty); if (!name) return Promise.resolve(null); e = { p: null, v: undefined, bad: false, t: Date.now() }; this.tiles.set(k, e); this._trim(k);
      var f = this._file(name); f.want.add(k); e.p = f.p.then(function (q) { if (q && !q[k] && name === '14_' + k) { f.bad = f.damaged = true; q = null; } e.bad = f.bad; e.t = f.t; e.v = !q ? undefined : q[k] ? new Tile(tx, ty, q[k]) : null; return e.v; }); return e.p;
    },
    _trim: function (k) { while (this.tiles.size > this.keep) { var o = this.tiles.keys().next().value; if (o === k) break; this.tiles.delete(o); } },
    /** what is here, without waiting and without asking for it */
    peek: function (tx, ty) { if (!this.has(tx, ty)) return null; var e = this.tiles.get(tx + '_' + ty); return e ? e.v : undefined; },
    /** like load(), but gives undefined when the tile is not here within ms, or, as long as its file is arriving, when nothing more has come for ms (most: the longest wait in all, 6 times ms). Only the time in which this
     *  thread is free counts: while it computes other tiles nothing can arrive, and a tile on a slow phone would be built without its data, though that is there */
    within: function (tx, ty, ms, most) {
      var self = this, v = this.peek(tx, ty), p, f; if (v !== undefined) return Promise.resolve(v); p = this.load(tx, ty); f = this.files.get(fileOf(tx, ty)); most = most || ms * 6;
      return new Promise(function (ok) {
        var n = 0, all = 0, got = -1, t = 0;
        (function tick() {
          var g = !f ? 0 : f.wait ? self.pieces() : f.job.got; if (g !== got) { got = g; n = 0; }       // (one that stands in the queue: as long as those before it are arriving)
          if (++n > 10 || ++all > most / ms * 10) ok(undefined); else t = setTimeout(tick, ms / 10);
        })();
        p.then(function (v) { clearTimeout(t); ok(v); });
      });
    },
    pieces: function () { var s = 0; this.files.forEach(function (f) { s += f.job.got; }); return s; },
    put: function (t) { var k = t.tx + '_' + t.ty; this.tiles.delete(k); this.tiles.set(k, { p: Promise.resolve(t), v: t, bad: false, t: Date.now() }); this._trim(k); return t; },
    /** nobody wants the tile any more: it is forgotten, and its file is not loaded to the end when no other tile waits for that */
    drop: function (tx, ty) {
      var k = tx + '_' + ty, name = fileOf(tx, ty), f = this.files.get(name); this.tiles.delete(k);
      if (!f || !f.want.delete(k) || f.want.size || f.off) return;
      f.off = true; this.files.delete(name); if (f.job.stop) f.job.stop();
    }
  };

  /** entry for the tile worker, see above */
  function worker(o) {
    var s = new Store(Object.assign({ keep: 8 }, o)); return {
      store: s,
      /** asks for the tile. It is here before its map tile as a rule: what the worker will need of it is unpacked in that time, one part after the other, unless there is other work (busy) */
      begin: function (tx, ty, busy) {
        s.load(tx, ty).then(function (t) {
          var l = Object.keys(READER);
          if (t) (function next() {
            if (!l.length || s.peek(tx, ty) !== t || busy && busy()) return;
            var n = l.shift(), v = t[n]; if (n === 'levels' && v) try { v.prepare(); } catch (e) { /* (so does the first question) */ }
            setTimeout(next, 0);
          })();
        });
      },
      ready: function (tx, ty, ms) { return s.within(tx, ty, ms === undefined ? 2500 : ms); },
      /** a tile that ready() had no answer for: the request that is still under way, or, where that one has failed, a new one now. Promise as of ready() */
      retry: function (tx, ty) { var e = s.tiles.get(tx + '_' + ty), f = s.files.get(fileOf(tx, ty)); if (e && e.bad) e.t = -1e15; if (f && f.bad) f.t = -1e15; return s.load(tx, ty); },
      give: function (tx, ty) { var t = s.peek(tx, ty); if (!t) return null; s.drop(tx, ty); try { return pack(t); } catch (e) { return null; } },
      drop: function (tx, ty) { s.drop(tx, ty); }
    };
  }
  /** entry for the page, see above */
  function page(o) {
    o = o || {}; var s = new Store(Object.assign({ keep: 12 }, o)), marks = null; var P = {
      store: s,
      take: function (d) { var t = unpack(d); return t ? s.put(t) : null; },
      tile: function (tx, ty) { return s.peek(tx, ty); },
      load: function (tx, ty) { return s.load(tx, ty); },
      /** the tiles that are here within r metres of a place */
      near: function (x, z, r) { var a = tileAt(x - r, z - r), b = tileAt(x + r, z + r), l = [], i, j, t; for (j = Math.floor(a[1]); j <= Math.floor(b[1]); j++) for (i = Math.floor(a[0]); i <= Math.floor(b[0]); i++) if ((t = s.peek(i, j))) l.push(t); return l; },
      /** the slab that carries something at (x, z) near the height y: TWShapes deckAt() of all tiles that are here, with `tile`, or null. A span belongs to the tile of its first support and reaches up to 130 m into the next one, so one tile alone does not know every slab near its borders */
      deckAt: function (x, z, y, tol) { var b = null, m = 1e9; P.near(x, z, 140).forEach(function (t) { var d = t.shapes && t.shapes.deckAt(x, z, y, tol), e = d && d.beside + Math.abs(d.y - y); if (d && e < m) { m = e; b = d; b.tile = t; } }); return b; },
      drop: function (tx, ty) { s.drop(tx, ty); }
    };
    Object.defineProperty(P, 'landmarks', { get: function () { if (!marks && root.TWShapes) marks = root.TWShapes.landmarks({ base: (o.base === undefined ? 'data/struct/' : o.base) + 'landmarks/', query: o.query, fetch: o.fetch, limit: o.limit, max: o.marks }); return marks; } });
    return P;
  }

  var API = root.TWStruct = { FORMAT: FORMAT, PARTS: PARTS, streams: true, MX: MX, MZ: MZ, LON0: LON0, LAT0: LAT0, xOf: xOf, zOf: zOf, tileAt: tileAt, Bytes: Bytes, utf8: utf8, gunzip: gunzip, gunzipSync: gunzipSync, open: open, fileOf: fileOf, getter: getter, buffersOf: buffersOf, pack: pack, unpack: unpack, Tile: Tile, Store: Store, worker: worker, page: page,
    /** for tests: another list of files */
    files: function (s) { FILES = s; INDEX = null; } };
})(typeof globalThis !== 'undefined' ? globalThis : self);
