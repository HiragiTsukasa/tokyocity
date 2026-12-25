// Platforms that are open to the sky: reads data/stations/<x>_<y>.json (one file per map tile of zoom 12).
//
// A plain script without imports or exports: it puts one object, TWStations, on globalThis. The same file serves the page
// (import './stationdata.js?v=1'), a classic worker (importScripts) and Node (import). It needs neither three.js nor walldata.js.
//
//   const S = globalThis.TWStations, store = new S.Store({ base: 'data/stations/', query: '?v=1' });
//   const t = await store.get(tx, ty);            // the file for a map tile of zoom 14; null: nothing is known there
//   for (const p of t.platforms) { … }
//
// World frame of the game: metres, +x east, -z north, y = elevation T.P. "Left" is always seen from above.
//
// PLATFORM  id       way of the raw map, or a negative number: not on the map, made here (then made = 1 … 3, see MADE)
//   name, ref, kind  station, track numbers as signed ('3;4'), KIND
//   lineOnly         the map has the platform as a line: its width is assumed        byHand  bed level taken from the neighbourhood
//   measured         the floor is visible in the scan and its level comes from there; otherwise from the bed of the tracks + HEIGHT[kind]
//   unsure           the beds of the tracks on the two sides differ by more than 0.25 m and the floor is not visible: the mean was taken
//   closed           not open to the public (training tracks, depots)
//   longer           the outline of the map ended before the platform does and was lengthened along the track: the scan shows floor or canopy going on, or (a few, list in the notes) it is hidden and was made as long as its trains
//   tracks[]         { line, chain, side, s0, s1, ref, door, doorH }: tracks served. chain, s0, s1: chain of the track data (st-viaducts)
//                    and stretch along it in metres; side 1 = the platform is on the left of the direction of the chain.
//                    door: DOOR, doorH height of the doors above the platform where measured, else 0. door 5: the side is closed by a fence, trains of this
//                    track stop at another platform or pass; edges() still gives the edge (the fence stands along it, no tactile paving)
//   rings[]          { hole, x, z, y, edge }: outline, THE FLOOR IS ON THE LEFT when one walks along it. edge[i] belongs to the piece
//                    from point i to i + 1 (the last one leads back to point 0): -1 or index in tracks: a train stops there
//   base             { x, z, y, a, b, c, v }: line along the edge of the main track (tracks[main]), the platform on its left.
//                    v metres along it, y level of the platform, a and b distance of the near and the far edge from the line,
//                    c: how much higher the far edge is (0 almost everywhere)
//   length           of the platform, = the last v
//   roofs[]          { v0, v1, w, u, h }: canopy between v0 and v1 with one cross-section: points u across, h above the platform
//                    (underside and top are not told apart). w: width of the platform for which u counts, see roofAt()
//   state(v)         what is over the platform at v, STATE; above(v): height of the structure over it where the state is 'below a structure'
//   back             height of the wall behind a side platform as far as the scan shows it, else 0;  backShare: how much of it was seen
(function (root) {
  'use strict';
  var MAGIC = 'TWSTAT', VERSION = 1, PU = 0.05, YU = 0.02;
  var KIND = ['rail', 'shinkansen', 'tokyo monorail', 'tama monorail', 'agt', 'tram', 'setagaya', 'funicular'];
  var HEIGHT = [1.26, 1.42, 1.55, 1.14, 1.08, 0.86, 0.86, 0.9], EDGE = [1.56, 1.76, 1.58, 1.58, 1.32, 1.2, 1.35, 1.4];      // platform above the bed of its tracks, and edge from their centre line
  var MADE = ['on the map', 'from the scan', 'side from the scan, length as usual on the line', 'side and length as usual on the line'];
  var DOOR = ['none', 'half-height, seen', 'none, looked for', 'likely (rule by line)', 'unlikely (rule by line)', 'a fence: no train stops at this side'];
  var STATE = ['unknown', 'canopy, seen', 'canopy, between two seen ones', 'canopy of the map, height assumed', 'inside a building of the map', 'below a structure', 'open sky, seen'];
  var LON0 = 139.7671, LAT0 = 35.6812, D = Math.PI / 180, S0 = Math.sin(LAT0 * D), E2 = 0.00669438002290, W0 = Math.sqrt(1 - E2 * S0 * S0), MX = 6378137 / W0 * Math.cos(LAT0 * D) * D, MZ = 6378137 * (1 - E2) / (W0 * W0 * W0) * D;
  function xOf(t, z) { return (t / Math.pow(2, z) * 360 - 180 - LON0) * MX; }
  function zOf(t, z) { return (LAT0 - Math.atan(Math.sinh(Math.PI * (1 - 2 * t / Math.pow(2, z)))) / D) * MZ; }
  var DEC = new Int8Array(128); (function () { var a = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_', i; for (i = 0; i < 128; i++) DEC[i] = -1; for (i = 0; i < 64; i++) DEC[a.charCodeAt(i)] = i; })();
  function Reader(s) { this.s = s; this.p = 0; }
  Reader.prototype.u = function () { var v = 0, m = 1, c; for (;;) { c = DEC[this.s.charCodeAt(this.p++) & 127]; if (!(c >= 0) || this.p > this.s.length) throw new Error('cut off'); v += (c & 31) * m; if (c < 32) return v; m *= 32; } };
  Reader.prototype.i = function () { var v = this.u(); return v & 1 ? -(v + 1) / 2 : v / 2; };
  function sumOf(list) { var h = 0x811c9dc5, i, j, s; for (j = 0; j < list.length; j++) for (s = list[j], i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193); } return h >>> 0; }

  /** Text (or the parsed object) of a file -> { tx, ty, platforms, bytes }, or null when it is not a complete file for this tile of zoom 12. Never throws. */
  function decode(src, tx, ty) {
    try {
      var d = typeof src === 'string' ? JSON.parse(src) : src; if (!d || d.magic !== MAGIC || d.v !== VERSION || !d.c || !d.s || d.t[0] !== tx || d.t[1] !== ty || sumOf(d.s.concat(d.c)) !== d.sum) return null;
      return read(d);
    } catch (e) { return null; }
  }
  function read(d) {
    var X0 = xOf(d.t[0], 12), Z0 = zOf(d.t[1], 12), c = d.c.map(function (s) { return new Reader(s); }), A = c[0], B = c[1], R = c[2], X = c[3], Y = c[4], V = c[5], F = c[6], T = c[7], S = d.s, px = 0, pz = 0, py = 0, out = [], i, j, k, m, n, q, bytes = 0;
    for (i = 0; i < d.n[0]; i++) {
      var p = new Platform(), id = A.u(); p.id = id % 2 ? -(id - 1) / 2 : id / 2; p.name = S[A.u()]; p.ref = S[A.u()]; p.kind = A.u(); q = A.u(); p.made = q & 3; p.lineOnly = !!(q & 4); p.byHand = !!(q & 8); p.measured = !!(q & 16); p.unsure = !!(q & 32); p.closed = !!(q & 64); p.longer = !!(q & 128); p.length = A.u() / 2;
      var nt = A.u(); p.main = A.u(); var nr = A.u(), nb = A.u(), nf = A.u(); q = A.u(); p.back = q ? (q - 1) / 10 : 0; p.backShare = q ? A.u() / 100 : 0;
      for (j = 0; j < nt; j++) { var t = { line: S[B.u()], chain: B.i(), side: 1, s0: 0, s1: 0, ref: '', door: 0, doorH: 0 }; q = B.u(); t.side = q & 1 ? 1 : -1; t.door = q >> 1; t.s0 = B.u(); t.s1 = t.s0 + B.u(); t.ref = S[B.u()]; t.doorH = B.u() / 20; p.tracks.push(t); }
      for (j = 0; j < nr; j++) {
        q = R.u(); n = q >> 1; var g = { hole: q & 1, x: new Float32Array(n), z: new Float32Array(n), y: new Float32Array(n), edge: new Int8Array(n) }; for (k = 0; k < n;) { q = R.u() - 1; m = R.u(); if (!(m > 0)) throw new Error('runs'); while (m-- && k < n) g.edge[k++] = q; }
        for (k = 0; k < n; k++) { px += X.i(); pz += X.i(); py += Y.i(); g.x[k] = X0 + px * PU; g.z[k] = Z0 + pz * PU; g.y[k] = py * YU; } p.rings.push(g); bytes += n * 13;
      }
      var b = p.base = { x: new Float32Array(nb), z: new Float32Array(nb), y: new Float32Array(nb), a: new Float32Array(nb), b: new Float32Array(nb), c: new Float32Array(nb), v: new Float32Array(nb) }, l0 = 0, l1 = 0, l2 = 0; for (k = 0; k < nb; k++) { px += V.i(); pz += V.i(); py += V.i(); l0 += V.i(); l1 += V.i(); l2 += V.i(); b.c[k] = l2 * YU; b.x[k] = X0 + px * PU; b.z[k] = Z0 + pz * PU; b.y[k] = py * YU; b.a[k] = l0 / 10; b.b[k] = l1 / 10; if (k) b.v[k] = b.v[k - 1] + Math.sqrt(Math.pow(b.x[k] - b.x[k - 1], 2) + Math.pow(b.z[k] - b.z[k - 1], 2)); }
      q = nb && b.v[nb - 1] ? p.length / b.v[nb - 1] : 1; for (k = 0; k < nb; k++) b.v[k] *= q; bytes += nb * 28;      // v counts along the track: in a curve the edge is a little longer or shorter
      var e = 0; for (j = 0; j < nf; j++) { var r = { v0: 0, v1: 0, w: 0, u: null, h: null }; r.v0 = (e += F.i()) / 2; r.v1 = (e += F.u()) / 2; r.w = F.u() / 10; n = F.u(); r.u = new Float32Array(n); r.h = new Float32Array(n); var u = 0, h = 0; for (k = 0; k < n; k++) { r.u[k] = (u += F.i()) / 10; r.h[k] = (h += F.i()) / 20; } p.roofs.push(r); bytes += n * 8; }
      n = T.u(); p.states = new Uint8Array(n); p._top = null; for (k = 0; k < n;) { q = T.u(); m = Math.floor(q / 7); q = q % 7; var top = q === 5 ? T.u() / 5 : 0; if (!(m > 0)) throw new Error('runs'); while (m-- && k < n) { p.states[k] = q; if (top) { if (!p._top) p._top = new Float32Array(n); p._top[k] = top; } k++; } } bytes += n;
      out.push(p); bytes += 400;
    }
    return { tx: d.t[0], ty: d.t[1], platforms: out, bytes: bytes, each: function (x0, z0, x1, z1, f) { for (var i = 0; i < out.length; i++) { var b = out[i].box(); if (b[0] <= x1 && b[2] >= x0 && b[1] <= z1 && b[3] >= z0) f(out[i]); } } };
  }
  function Platform() { this.id = 0; this.name = ''; this.ref = ''; this.kind = 0; this.made = 0; this.lineOnly = false; this.byHand = false; this.measured = false; this.unsure = false; this.closed = false; this.longer = false; this.length = 0; this.main = 0; this.tracks = []; this.rings = []; this.base = null; this.roofs = []; this.states = null; this.back = 0; this.backShare = 0; this._box = null; this._top = null; }
  Platform.prototype = {
    box: function () { if (this._box) return this._box; var b = [1e9, 1e9, -1e9, -1e9], i, k, r; for (i = 0; i < this.rings.length; i++) for (r = this.rings[i], k = 0; k < r.x.length; k++) { b[0] = Math.min(b[0], r.x[k]); b[1] = Math.min(b[1], r.z[k]); b[2] = Math.max(b[2], r.x[k]); b[3] = Math.max(b[3], r.z[k]); } return this._box = b; },
    state: function (v) { var n = this.states.length; return n ? this.states[Math.max(0, Math.min(n - 1, Math.floor(v / this.length * n)))] : 0; },
    above: function (v) { var n = this.states.length; return this._top ? this._top[Math.max(0, Math.min(n - 1, Math.floor(v / this.length * n)))] : 0; },
    /** place on the base line: { x, z, y, a, b, nx, nz } with (nx, nz) = across, towards the platform */
    at: function (v) { var b = this.base, n = b.v.length, i = 0, t, dx, dz, l; while (i < n - 2 && b.v[i + 1] < v) i++; t = (v - b.v[i]) / (b.v[i + 1] - b.v[i] || 1); t = t < 0 ? 0 : t > 1 ? 1 : t; dx = b.x[i + 1] - b.x[i]; dz = b.z[i + 1] - b.z[i]; l = Math.sqrt(dx * dx + dz * dz) || 1; return { x: b.x[i] + dx * t, z: b.z[i] + dz * t, y: b.y[i] + (b.y[i + 1] - b.y[i]) * t, a: b.a[i] + (b.a[i + 1] - b.a[i]) * t, b: b.b[i] + (b.b[i + 1] - b.b[i]) * t, nx: dz / l, nz: -dx / l }; },
    /** cross-section of roof r at v: [x, y, z, x, y, z, …] from the near to the far side */
    roofAt: function (r, v) { var q = this.at(v), o = new Float32Array(r.u.length * 3), i, u, last = -1e9; for (i = 0; i < r.u.length; i++) { u = r.u[i] <= r.w / 2 ? q.a + r.u[i] : q.b + r.u[i] - r.w; if (u < last) u = last; last = u; o[i * 3] = q.x + q.nx * u; o[i * 3 + 1] = q.y + r.h[i]; o[i * 3 + 2] = q.z + q.nz * u; } return o; },
    /** is the place on the platform? */
    inside: function (x, z) { var on = false, i, k, j, r; for (i = 0; i < this.rings.length; i++) for (r = this.rings[i], j = r.x.length - 1, k = 0; k < r.x.length; j = k++) if ((r.z[k] > z) !== (r.z[j] > z) && x < (r.x[j] - r.x[k]) * (z - r.z[k]) / (r.z[j] - r.z[k]) + r.x[k]) on = !on; return on; },
    /** level of the floor at a place on the platform, NaN beside it. levelAt: the same without asking whether the place is on it */
    level: function (x, z) { return this.inside(x, z) ? this.levelAt(x, z) : NaN; },
    levelAt: function (x, z) { var b = this.base, n = b.v.length, i, best = 1e18, y = b.y[0]; for (i = 0; i < n - 1; i++) { var ex = b.x[i + 1] - b.x[i], ez = b.z[i + 1] - b.z[i], l = ex * ex + ez * ez || 1, t = ((x - b.x[i]) * ex + (z - b.z[i]) * ez) / l; t = t < 0 ? 0 : t > 1 ? 1 : t; var dx = b.x[i] + ex * t - x, dz = b.z[i] + ez * t - z, d = dx * dx + dz * dz; if (d < best) { best = d; y = b.y[i] + (b.y[i + 1] - b.y[i]) * t; var c = b.c[i] + (b.c[i + 1] - b.c[i]) * t; if (c) { var u = ((x - b.x[i]) * ez - (z - b.z[i]) * ex) / Math.sqrt(l), p0 = b.a[i] + (b.a[i + 1] - b.a[i]) * t, p1 = b.b[i] + (b.b[i + 1] - b.b[i]) * t; u = (u - p0) / Math.max(0.5, p1 - p0); y += c * (u < 0 ? 0 : u > 1 ? 1 : u); } } } return y; },
    /** the edges at which trains stop: [{ track, x, z, y }], the floor on the left; off = distance the line is moved towards the floor (0.9 for the tactile strip) */
    edges: function (off) {
      var out = [], i, k, r, n, s, e, L; for (i = 0; i < this.rings.length; i++) { r = this.rings[i]; n = r.x.length; s = 0; while (s < n && r.edge[s] === r.edge[(s + n - 1) % n]) s++; if (s === n) { if (r.edge[0] < 0) continue; s = 0; }
        for (k = 0; k < n;) { e = r.edge[(s + k) % n]; var m = 0; while (k + m < n && r.edge[(s + k + m) % n] === e) m++; if (e >= 0) { L = { track: e, x: new Float32Array(m + 1), z: new Float32Array(m + 1), y: new Float32Array(m + 1) }; for (var j = 0; j <= m; j++) { var q = (s + k + j) % n; L.x[j] = r.x[q]; L.z[j] = r.z[q]; L.y[j] = r.y[q]; } out.push(off ? shift(L, off) : L); } k += m; } }
      return out;
    }
  };
  // a line moved to its left by d, with mitred corners
  function shift(L, d) { var n = L.x.length, X = new Float32Array(n), Z = new Float32Array(n), i, ax, az, bx, bz, l, c; for (i = 0; i < n; i++) { ax = i ? L.x[i] - L.x[i - 1] : L.x[1] - L.x[0]; az = i ? L.z[i] - L.z[i - 1] : L.z[1] - L.z[0]; bx = i < n - 1 ? L.x[i + 1] - L.x[i] : ax; bz = i < n - 1 ? L.z[i + 1] - L.z[i] : az; l = Math.sqrt(ax * ax + az * az) || 1; ax /= l; az /= l; l = Math.sqrt(bx * bx + bz * bz) || 1; bx /= l; bz /= l; c = Math.max(0.35, 1 + ax * bx + az * bz); X[i] = L.x[i] + (az + bz) / c * d; Z[i] = L.z[i] - (ax + bx) / c * d; } return { track: L.track, x: X, z: Z, y: L.y }; }

  // The files that exist (packst.mjs writes this list): for other places nothing is asked from the server.
  var FILES = /*FILES*/'3630_1611 3631_1611 3632_1611 3632_1612 3632_1613 3633_1611 3633_1612 3633_1613 3633_1614 3634_1611 3634_1612 3634_1613 3634_1614 3634_1615 3635_1611 3635_1612 3635_1613 3635_1614 3635_1615 3636_1611 3636_1612 3636_1613 3637_1611 3637_1612 3637_1613 3637_1614 3638_1611 3638_1612 3638_1613 3638_1614 3639_1611 3639_1612 3639_1613'/*END*/;
  function has(tx, ty) { return !FILES || (' ' + FILES + ' ').indexOf(' ' + (tx >> 2) + '_' + (ty >> 2) + ' ') >= 0; }

  /** Loads files on demand and keeps the last ones. o: { base, query, fetch (address -> Promise of a Response or of the text), max, list (names of the files, else the list above) } */
  function Store(o) { o = o || {}; this.base = o.base || 'data/stations/'; this.query = o.query || ''; this.max = o.max || 6; this.fetch = o.fetch || function (u) { return fetch(u); }; this.map = new Map(); this.list = o.list || null; }
  Store.prototype = {
    /** file for the map tile (tx, ty) of zoom 14 -> Promise of the decoded file or of null. A failed load is tried again on the next call after 30 s */
    get: function (tx, ty) {
      var x = tx >> 2, y = ty >> 2, k = x + '_' + y, m = this.map, e = m.get(k), self = this, now = Date.now(); if (e && !(e.bad && now - e.t > 30000)) { m.delete(k); m.set(k, e); return e.p; } if (this.list ? this.list.indexOf(k) < 0 : !has(tx, ty)) return Promise.resolve(null);
      e = { p: null, v: undefined, bad: false, t: now }; e.p = Promise.resolve().then(function () { return self.fetch(self.base + k + '.json' + self.query); }).then(function (r) { if (typeof r === 'string') return r; if (!r || r.status === 404) return null; if (!r.ok) throw new Error('status'); return r.text(); }).then(function (s) { return s === null ? null : decode(s, x, y) || (e.bad = true, null); }).catch(function () { e.bad = true; return null; }).then(function (v) { e.v = v; return v; });
      m.set(k, e); while (m.size > this.max) m.delete(m.keys().next().value); return e.p;
    },
    /** what is loaded already, without waiting: the decoded file, null, or undefined when it is not there yet */
    peek: function (tx, ty) { var e = this.map.get((tx >> 2) + '_' + (ty >> 2)); return e ? e.v : (this.list ? this.list.indexOf((tx >> 2) + '_' + (ty >> 2)) >= 0 : has(tx, ty)) ? undefined : null; }
  };
  root.TWStations = { MAGIC: MAGIC, VERSION: VERSION, KIND: KIND, HEIGHT: HEIGHT, EDGE: EDGE, MADE: MADE, DOOR: DOOR, STATE: STATE, decode: decode, has: has, Store: Store, shift: shift, xOf: xOf, zOf: zOf };
})(typeof globalThis !== 'undefined' ? globalThis : self);
