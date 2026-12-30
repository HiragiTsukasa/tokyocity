/* Tokyo Walk — tile worker (classic Worker).
 * Fetches OpenFreeMap z14 vector tiles (OpenMapTiles schema, © OpenStreetMap contributors),
 * decodes them, converts to absolute in-game world metres (same math as js/geo.js; WORLD_SCALE is 1 = true scale,
 * a smaller value would compress positions × WORLD_SCALE and road widths / building heights × √WORLD_SCALE), clips to
 * the tile, fits every street's corridor between the real building frontages, builds the road-junction graph,
 * sidewalk strips / corners / stop lines, and buckets everything
 * into CELLS×CELLS cells. Results are posted back as flat typed arrays (transferred): all per-cell record
 * lists are packed into one Float64Array `nums`, indexed by `idx` = [offset, length] per (cell, kind).
 *
 * Messages in :  {type:'port'} with a MessagePort: everything else comes in and goes out through it (js/celllink.js connects
 *                this worker to the cell worker, which builds the cells from these tiles); without it: the worker itself
 *                {type:'init', tilejson, CELLS, LON0, LAT0, WORLD_SCALE, structBase (address of data/struct/)}
 *                {type:'load', id, tx, ty} | {type:'cancel', id}
 * Messages out:  {type:'tile', id, tx, ty, ok:true, data, struct (js/structdata.js: TWStruct.page().take)} | {type:'tile', id, tx, ty, ok:false, error}
 *                {type:'net', bytes}   what arrived since the last such message (at most two a second)
 */
'use strict';

// What is known about the structures of the real city (js/structdata.js): the heights of all ways that are not simply on the ground.
// Without these scripts, or without the file of a map tile, the tile is made from the map alone.
try { importScripts('structdata.js?v=11', 'structlevels.js?v=11', 'structshapes.js?v=11', 'walldata.js?v=11', 'stationdata.js?v=11', 'waysplit.js?v=11', 'wallfit.js?v=11'); } catch (e) { /* (js/cellbuilder.js: _startHere brings its own) */ }
var KNOW_WAIT = 2500;             // a map tile waits this long for its structure data (ms)
var known = null;                 // the loader of the structure data
var LATE_AGAIN = 30000;           // … and where its request has failed, it is made again at once and then every so often (ms): see owe()

var CFG = { tilejson: 'https://tiles.openfreemap.org/planet', CELLS: 8, LON0: 139.7671, LAT0: 35.6812, WORLD_SCALE: 1, MX: 0, MZ: 0, N: 16384 };
// WS: layout scale (in-game metres per real metre); WF: width factor for roads / tracks; HF: building height factor
var WS = 1, WF = 1, HF = 1, AREAL = 1;
var tplPromise = null, tplValue = null;
var utf8 = new TextDecoder('utf-8');
var peer = self;                  // where the answers go: the page, or the port of the cell worker

// ---------------------------------------------------------------------------------------------
// MVT decoder (identical to js/mvt.js)
// ---------------------------------------------------------------------------------------------
function inlineDecodeMVT(buffer, wanted) {
  var b = buffer instanceof Uint8Array ? buffer : new Uint8Array(buffer);
  var p = 0, out = {};
  var dv = new DataView(b.buffer, b.byteOffset, b.byteLength);
  function varint() {
    var v = 0, s = 0, c;
    do {
      c = b[p++];
      if (s < 28) v |= (c & 127) << s; else v += (c & 127) * Math.pow(2, s);
      s += 7;
    } while (c & 128);
    return s <= 28 ? v >>> 0 : (v < 0 ? v + 4294967296 : v);
  }
  function skip(wt) {
    if (wt === 0) { while (b[p++] & 128); }
    else if (wt === 1) p += 8;
    else if (wt === 2) { var l = varint(); p += l; }
    else if (wt === 5) p += 4;
    else throw new Error('MVT: bad wire type ' + wt);
  }
  function str(len) { var s = utf8.decode(b.subarray(p, p + len)); p += len; return s; }
  function readValue(end) {
    var val = null;
    while (p < end) {
      var tag = varint(), f = tag >> 3, wt = tag & 7;
      if (f === 1) { var l = varint(); val = str(l); }
      else if (f === 2) { val = dv.getFloat32(p, true); p += 4; }
      else if (f === 3) { val = dv.getFloat64(p, true); p += 8; }
      else if (f === 4 || f === 5) { val = varint(); if (f === 4 && val > 9223372036854775807) val -= 18446744073709551616; }
      else if (f === 6) { var u = varint(); val = (u % 2 === 1) ? -(u + 1) / 2 : u / 2; }
      else if (f === 7) { val = varint() !== 0; }
      else skip(wt);
    }
    return val;
  }
  function readGeom(end, type) {
    var rings = [], cur = null, x = 0, y = 0, v;
    while (p < end) {
      var cmd = varint(), id = cmd & 7, n = cmd >> 3;
      if (id === 1) {
        while (n-- > 0) {
          v = varint(); x += (v >>> 1) ^ -(v & 1);
          v = varint(); y += (v >>> 1) ^ -(v & 1);
          if (type === 1) rings.push([x, y]);
          else { cur = [x, y]; rings.push(cur); }
        }
      } else if (id === 2) {
        while (n-- > 0) {
          v = varint(); x += (v >>> 1) ^ -(v & 1);
          v = varint(); y += (v >>> 1) ^ -(v & 1);
          if (cur) cur.push(x, y);
        }
      } else if (id === 7) cur = null;
      else break;
    }
    p = end;
    return rings;
  }
  function readLayer(end) {
    var name = '', extent = 4096, keyPos = [], valPos = [], featPos = [], i, tag, f, wt, l;
    while (p < end) {
      tag = varint(); f = tag >> 3; wt = tag & 7;
      if (wt === 2) {
        l = varint();
        if (f === 1) { name = str(l); continue; }
        if (f === 2) featPos.push(p, p + l);
        else if (f === 3) keyPos.push(p, p + l);
        else if (f === 4) valPos.push(p, p + l);
        p += l;
      } else if (f === 5) extent = varint();
      else skip(wt);
    }
    if (wanted && !wanted[name]) { p = end; return; }
    var keys = [], vals = [], feats = [];
    for (i = 0; i < keyPos.length; i += 2) { p = keyPos[i]; keys.push(str(keyPos[i + 1] - keyPos[i])); }
    for (i = 0; i < valPos.length; i += 2) { p = valPos[i]; vals.push(readValue(valPos[i + 1])); }
    for (i = 0; i < featPos.length; i += 2) {
      p = featPos[i];
      var fend = featPos[i + 1], type = 0, props = {}, gs = 0, ge = 0;
      while (p < fend) {
        tag = varint(); f = tag >> 3; wt = tag & 7;
        if (f === 2 && wt === 2) {
          l = varint(); var lim = p + l;
          while (p < lim) { var k = varint(), v = varint(); props[keys[k]] = vals[v]; }
        } else if (f === 3 && wt === 0) type = varint();
        else if (f === 4 && wt === 2) { l = varint(); gs = p; ge = p + l; p = ge; }
        else skip(wt);
      }
      var geom = [];
      if (ge > gs) { p = gs; geom = readGeom(ge, type); }
      feats.push({ type: type, props: props, geom: geom });
    }
    out[name] = { extent: extent, features: feats };
    p = end;
  }
  while (p < b.length) {
    var tag = varint(), f = tag >> 3, wt = tag & 7;
    if (f === 3 && wt === 2) { var l = varint(); readLayer(p + l); }
    else skip(wt);
  }
  return out;
}
var decodeMVT = (typeof self !== 'undefined' && self.decodeMVT) || inlineDecodeMVT;

// ---------------------------------------------------------------------------------------------
// Geometry helpers (flat [x,z,...] arrays, world metres)
// ---------------------------------------------------------------------------------------------
function ringArea(a, n) { // signed; > 0 for MVT exterior rings (x east, z south)
  var s = 0, j = n - 1;
  for (var i = 0; i < n; j = i++) s += a[j * 2] * a[i * 2 + 1] - a[i * 2] * a[j * 2 + 1];
  return s * 0.5;
}
var SA = [], SB = [];
// Sutherland–Hodgman against an axis-aligned rect. Returns Float64Array or null.
function clipPoly(pts, n, x0, z0, x1, z1) {
  var src = SA, dst = SB, i, m = n * 2, t;
  src.length = 0;
  for (i = 0; i < m; i++) src.push(pts[i]);
  for (var e = 0; e < 4; e++) {
    dst.length = 0;
    var cnt = src.length >> 1;
    if (cnt < 3) return null;
    var ax = src[(cnt - 1) * 2], az = src[(cnt - 1) * 2 + 1], ain;
    ain = e === 0 ? ax >= x0 : e === 1 ? ax <= x1 : e === 2 ? az >= z0 : az <= z1;
    for (i = 0; i < cnt; i++) {
      var bx = src[i * 2], bz = src[i * 2 + 1];
      var bin = e === 0 ? bx >= x0 : e === 1 ? bx <= x1 : e === 2 ? bz >= z0 : bz <= z1;
      if (bin !== ain) {
        if (e < 2) { var xe = e === 0 ? x0 : x1; t = (xe - ax) / (bx - ax); dst.push(xe, az + (bz - az) * t); }
        else { var ze = e === 2 ? z0 : z1; t = (ze - az) / (bz - az); dst.push(ax + (bx - ax) * t, ze); }
      }
      if (bin) dst.push(bx, bz);
      ax = bx; az = bz; ain = bin;
    }
    t = src; src = dst; dst = t;
  }
  return cleanRing(src);
}
function cleanRing(src) { // drop consecutive duplicates; returns Float64Array or null
  var cnt = src.length >> 1, out = [], i;
  for (i = 0; i < cnt; i++) {
    var x = src[i * 2], z = src[i * 2 + 1], k = out.length;
    if (k && Math.abs(out[k - 2] - x) < 1e-4 && Math.abs(out[k - 1] - z) < 1e-4) continue;
    out.push(x, z);
  }
  while (out.length >= 4 && Math.abs(out[0] - out[out.length - 2]) < 1e-4 && Math.abs(out[1] - out[out.length - 1]) < 1e-4) out.length -= 2;
  if (out.length < 6) return null;
  return new Float64Array(out);
}
// Liang–Barsky polyline clip. Pushes {p:number[], y:number[]|null, s: arc length of the line where the piece starts} into out.
function clipLine(pts, n, ys, x0, z0, x1, z1, out) {
  var cur = null, cy = null, acc = 0, sl = 0;
  for (var i = 0; i < n - 1; i++) {
    var ax = pts[i * 2], az = pts[i * 2 + 1], bx = pts[i * 2 + 2], bz = pts[i * 2 + 3];
    var dx = bx - ax, dz = bz - az, t0 = 0, t1 = 1, ok = true, pp, q, r;
    acc += sl; sl = Math.sqrt(dx * dx + dz * dz);
    for (var e = 0; e < 4 && ok; e++) {
      if (e === 0) { pp = -dx; q = ax - x0; } else if (e === 1) { pp = dx; q = x1 - ax; }
      else if (e === 2) { pp = -dz; q = az - z0; } else { pp = dz; q = z1 - az; }
      if (pp === 0) { if (q < 0) ok = false; }
      else { r = q / pp; if (pp < 0) { if (r > t1) ok = false; else if (r > t0) t0 = r; } else { if (r < t0) ok = false; else if (r < t1) t1 = r; } }
    }
    if (!ok || t1 - t0 <= 0) { cur = null; continue; }
    var sx = ax + dx * t0, sz = az + dz * t0, ex = ax + dx * t1, ez = az + dz * t1;
    if (!cur || t0 > 0) {
      cur = [sx, sz]; cy = ys ? [ys[i] + (ys[i + 1] - ys[i]) * t0] : null;
      out.push({ p: cur, y: cy, s: acc + sl * t0 });
    }
    cur.push(ex, ez);
    if (cy) cy.push(ys[i] + (ys[i + 1] - ys[i]) * t1);
    if (t1 < 1) cur = null;
  }
}
function cumLen(pts, n) {
  var c = new Float64Array(n), s = 0;
  for (var i = 1; i < n; i++) { var dx = pts[i * 2] - pts[i * 2 - 2], dz = pts[i * 2 + 1] - pts[i * 2 - 1]; s += Math.sqrt(dx * dx + dz * dz); c[i] = s; }
  return c;
}
var PT = [0, 0];
function pointAt(pts, cum, n, s) {
  if (s <= 0) { PT[0] = pts[0]; PT[1] = pts[1]; return PT; }
  if (s >= cum[n - 1]) { PT[0] = pts[n * 2 - 2]; PT[1] = pts[n * 2 - 1]; return PT; }
  var lo = 0, hi = n - 1;
  while (hi - lo > 1) { var m = (lo + hi) >> 1; if (cum[m] <= s) lo = m; else hi = m; }
  var t = (s - cum[lo]) / ((cum[hi] - cum[lo]) || 1);
  PT[0] = pts[lo * 2] + (pts[hi * 2] - pts[lo * 2]) * t; PT[1] = pts[lo * 2 + 1] + (pts[hi * 2 + 1] - pts[lo * 2 + 1]) * t;
  return PT;
}
function sliceLine(pts, cum, n, s0, s1) {
  var out = [], p = pointAt(pts, cum, n, s0);
  out.push(p[0], p[1]);
  for (var i = 1; i < n - 1; i++) if (cum[i] > s0 + 0.01 && cum[i] < s1 - 0.01) out.push(pts[i * 2], pts[i * 2 + 1]);
  p = pointAt(pts, cum, n, s1);
  out.push(p[0], p[1]);
  return out;
}
// A way, or a piece of one. Every one of them has all fields from the start, in this order (undefined: not set yet): the loops below read them
// millions of times, and that is two to three times as fast when all have the same layout. A new field belongs in here.
function Road(r) {
  this.pts = r.pts; this.n = r.n; this.cum = r.cum; this.cls = r.cls; this.ci = r.ci; this.sub = r.sub;
  this.width = r.width; this.hw = r.hw; this.sw = r.sw; this.swSide = r.swSide; this.bridge = r.bridge; this.tunnel = r.tunnel;
  this.oneway = r.oneway; this.layer = r.layer; this.name = r.name; this.ys = r.ys; this.elevated = r.elevated; this.surf = r.surf;
  this.veh = r.veh; this.cutL = r.cutL; this.cutR = r.cutR; this.line = r.line; this.sw0 = r.sw0; this.prof = r.prof;
  this.kind = r.kind; this.onMap = r.onMap; this.from = r.from; this.src = r.src; this.deep = r.deep; this.under = r.under;
  this.bb = r.bb; this.deck = r.deck; this.di = r.di; this.wet = r.wet; this.ends = r.ends; this.pid = r.pid;
  this.na = r.na; this.nb = r.nb; this.over = r.over; this.deckAt0 = r.deckAt0; this.deckAt1 = r.deckAt1; this.e0 = r.e0;
  this.e1 = r.e1;
}
function copyRoad(r) { return new Road(r); }
// Squares of G metres over the map tile (box: [x0, z0, x1, z1]), each with a list of numbers in the order they came. For the entries of square
// (u, v) = (floor(x / G), floor(z / G)):  for (e = g.first(u, v); e >= 0; e = g.next[e]) … g.what[e]
function Squares(G, box) {
  this.G = G; this.u0 = Math.floor(box[0] / G) - 2; this.v0 = Math.floor(box[1] / G) - 2;
  this.w = Math.floor(box[2] / G) + 3 - this.u0; this.h = Math.floor(box[3] / G) + 3 - this.v0;
  this.head = new Int32Array(this.w * this.h); this.tail = new Int32Array(this.w * this.h);      // number of an entry + 1; 0: nothing
  this.n = 0; this.next = new Int32Array(2048); this.what = new Int32Array(2048);
}
function longer(A) { var B = new A.constructor(A.length * 4); B.set(A); return B; }
Squares.prototype.first = function (u, v) { u -= this.u0; v -= this.v0; return u >= 0 && v >= 0 && u < this.w && v < this.h ? this.head[v * this.w + u] - 1 : -1; };
Squares.prototype.put = function (u, v, what) {
  if (u < this.u0 || v < this.v0 || u >= this.u0 + this.w || v >= this.v0 + this.h) this.grow(u, v);
  var c = (v - this.v0) * this.w + u - this.u0, e = this.n++;
  if (e >= this.next.length) { this.next = longer(this.next); this.what = longer(this.what); }
  this.next[e] = -1; this.what[e] = what;
  if (this.head[c]) this.next[this.tail[c] - 1] = e; else this.head[c] = e + 1;
  this.tail[c] = e + 1;
};
Squares.prototype.grow = function (u, v) {      // (something lies beyond the box)
  var u0 = Math.min(this.u0, u - 8), v0 = Math.min(this.v0, v - 8), w = Math.max(this.u0 + this.w, u + 9) - u0, h = Math.max(this.v0 + this.h, v + 9) - v0, H = new Int32Array(w * h), T = new Int32Array(w * h);
  for (var r = 0; r < this.h; r++) for (var c = 0; c < this.w; c++) { var a = r * this.w + c, b = (r + this.v0 - v0) * w + c + this.u0 - u0; H[b] = this.head[a]; T[b] = this.tail[a]; }
  this.u0 = u0; this.v0 = v0; this.w = w; this.h = h; this.head = H; this.tail = T;
};
// enters a number in all squares that the box of the line a … b touches
Squares.prototype.span = function (ax, az, bx, bz, what) {
  var G = this.G, u0 = Math.floor(Math.min(ax, bx) / G), u1 = Math.floor(Math.max(ax, bx) / G), v0 = Math.floor(Math.min(az, bz) / G), v1 = Math.floor(Math.max(az, bz) / G);
  for (var u = u0; u <= u1; u++) for (var v = v0; v <= v1; v++) this.put(u, v, what);
};
function hash01(x, z) { // deterministic 0..1 from a world position (≈0.1 m lattice)
  var a = Math.round(x * 10) | 0, b = Math.round(z * 10) | 0;
  var h = (Math.imul(a, 374761393) + Math.imul(b, 668265263)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}
// is (x, z) nearer than d to the line from corner k to corner j of the ring q?
function nearSide(q, k, j, x, z, d) {
  var ex = q[j] - q[k], ez = q[j + 1] - q[k + 1], l2 = ex * ex + ez * ez || 1, t = ((x - q[k]) * ex + (z - q[k + 1]) * ez) / l2;
  t = t > 0 ? t < 1 ? t : 1 : 0;
  ex = q[k] + ex * t - x; ez = q[k + 1] + ez * t - z;
  return ex < d && ex > -d && ez < d && ez > -d && Math.hypot(ex, ez) < d;
}
// is it in the ring or nearer than d to its outline?
function nearRing(q, x, z, d) {
  if (pointInRing(q, q.length >> 1, x, z)) return true;
  for (var j = 0, k = q.length - 2; j < q.length; k = j, j += 2) if (nearSide(q, k, j, x, z, d)) return true;
  return false;
}
// are all corners of p further than d from the outline of q?
function gapOver(p, q, d) {
  for (var i = 0; i < p.length; i += 2) for (var j = 0, k = q.length - 2; j < q.length; k = j, j += 2) if (nearSide(q, k, j, p[i], p[i + 1], d)) return false;
  return true;
}
function pointInRing(r, n, x, z) {
  var inside = false, j = n - 1;
  for (var i = 0; i < n; j = i++) {
    var zi = r[i * 2 + 1], zj = r[j * 2 + 1];
    if ((zi > z) !== (zj > z) && x < (r[j * 2] - r[i * 2]) * (z - zi) / (zj - zi) + r[i * 2]) inside = !inside;
  }
  return inside;
}

// ---------------------------------------------------------------------------------------------
// Road classification
// ---------------------------------------------------------------------------------------------
var CLS = ['motorway', 'trunk', 'primary', 'secondary', 'tertiary', 'minor', 'service', 'path', 'rail', 'transit'];
var CLSI = {}; CLS.forEach(function (c, i) { CLSI[c] = i; });
//            motorway trunk primary secondary tertiary minor service
// The map carries no road widths, so each class starts from the nominal real-world cross-section of a Japanese road
// of that kind (道路構造令: 3.0–3.25 m lanes, 0.5 m shoulders, sidewalks of 2 m and more): four lanes for an undivided
// national / main prefectural road, two wide lanes for a prefectural road, two lanes for a collector, a 5 m
// residential street. The corridor pass in processTile() then narrows every block to the space that really exists
// between the building frontages. applyScale() derives the in-game tables (× WF if the layout is ever compressed,
// with minimums that keep every street drivable / walkable; at true scale they are the nominal values themselves).
var WIDTH0 = [14, 16, 14, 9, 7, 5, 4];
var SIDEW0 = [0, 4, 3.5, 3, 2, 0, 0];
var ONEW0  = [8, 9.5, 8.5, 6.5, 6, 4.5, 3.5]; // one-way carriageways (halves of divided roads): two expressway lanes, three lanes, two wide lanes, two lanes, one lane + margin, …
var HALFMAX0 = [0, 13, 13, 10];                // widest one-way half of a divided road: four lanes, three on a prefectural road
var RURAL0 = [14, 7, 7, 6, 5.5, 4, 3.5];      // two-way roads in mountain valleys: two plain lanes, no sidewalks, single-track lanes
var WMIN   = [6, 6, 6, 5.5, 5, 4, 3];
var WIDTH = WIDTH0.slice(), SIDEW = SIDEW0.slice(), ONEW = ONEW0.slice(), RURAL = RURAL0.slice(), HALFMAX = HALFMAX0.slice();
var W_ALLEY = 3.2, W_RAMP0 = 7, W_RAMP = 6, W_STEPS = 2.5, W_PED = 5, W_PIER = 4, W_PATH = 3, W_RAIL = 3.8, RAIL_OFF = 2.3;
var ELEV_Y = 9;                   // an expressway on a viaduct whose height is not known lies this far above the ground (m)
// Narrowest carriageway half-widths the corridor pass may fall back to. HC: a plain two-lane road (one lane for a
// one-way street) that still leaves room for sidewalks. HFLOOR: the least a road of the class really is (two narrow
// lanes; one lane where one-way; a 2.7 m back street, as narrow as 2項道路 get; a driveway; an alley a person walks
// through; a footpath). Frontages closer than the floor mean that the map disagrees with itself.
var HC = [3.25, 3.25, 3.25, 3, 2.75, 1.5, 1.2], HC_ONE = 1.6;
var HFLOOR = [3, 3, 3, 2.75, 2.5, 1.35, 1.1], HFLOOR_ONE = 1.5, HFLOOR_ALLEY = 0.9, HFLOOR_PATH = 0.6;
function applyScale() {
  WS = +CFG.WORLD_SCALE > 0 ? +CFG.WORLD_SCALE : 1;
  WF = Math.sqrt(WS); HF = Math.sqrt(WS); AREAL = 1 / (WS * WS);
  // metres per degree at LAT0 on the GRS80 ellipsoid (the same frame as js/geo.js)
  var s0 = Math.sin(CFG.LAT0 * Math.PI / 180), w0 = Math.sqrt(1 - 0.00669438002290 * s0 * s0);
  CFG.MX = 6378137 / w0 * Math.cos(CFG.LAT0 * Math.PI / 180) * Math.PI / 180 * WS;
  CFG.MZ = 6378137 * (1 - 0.00669438002290) / (w0 * w0 * w0) * Math.PI / 180 * WS;
  for (var i = 0; i < 7; i++) {
    WIDTH[i] = Math.min(WIDTH0[i], Math.max(WMIN[i], WIDTH0[i] * WF));
    ONEW[i] = Math.min(ONEW0[i], Math.max(i >= 5 ? WMIN[i] : 4.6, ONEW0[i] * WF));
    RURAL[i] = Math.min(RURAL0[i], Math.max(Math.min(WMIN[i], RURAL0[i]), RURAL0[i] * WF));
    SIDEW[i] = SIDEW0[i] > 0 ? Math.min(SIDEW0[i], Math.max(1.8, SIDEW0[i] * WF)) : 0;
    if (i < HALFMAX0.length) HALFMAX[i] = Math.max(ONEW[i], HALFMAX0[i] * WF);
  }
  W_ALLEY = Math.min(3.2, Math.max(2.6, 3.2 * WF));
  W_RAMP0 = Math.min(7, Math.max(5, 7 * WF)); W_RAMP = Math.min(6, Math.max(4.4, 6 * WF));
  W_STEPS = Math.min(2.5, Math.max(2, 2.5 * WF)); W_PED = Math.min(5, Math.max(3, 5 * WF));
  W_PIER = Math.min(4, Math.max(2.6, 4 * WF)); W_PATH = Math.min(3, Math.max(2, 3 * WF));
  // one track bed: tracks of a double line lie 3.8 m apart, so neighbouring beds join into one ballast surface
  W_RAIL = Math.min(3.8, Math.max(2.6, 3.8 * WF)); RAIL_OFF = W_RAIL / 2 + 0.4;
}
applyScale();

// Real facade colour (OSM building:colour → OpenMapTiles `colour`): '#rgb', '#rrggbb' or a CSS colour name → 0xRRGGBB, -1 if unknown
var CSS_COLOURS = 'aliceblue:f0f8ff,antiquewhite:faebd7,aqua:00ffff,aquamarine:7fffd4,azure:f0ffff,beige:f5f5dc,bisque:ffe4c4,black:000000,blanchedalmond:ffebcd,blue:0000ff,blueviolet:8a2be2,brown:a52a2a,burlywood:deb887,cadetblue:5f9ea0,chartreuse:7fff00,chocolate:d2691e,coral:ff7f50,cornflowerblue:6495ed,cornsilk:fff8dc,crimson:dc143c,cyan:00ffff,darkblue:00008b,darkcyan:008b8b,darkgoldenrod:b8860b,darkgray:a9a9a9,darkgreen:006400,darkgrey:a9a9a9,darkkhaki:bdb76b,darkmagenta:8b008b,darkolivegreen:556b2f,darkorange:ff8c00,darkorchid:9932cc,darkred:8b0000,darksalmon:e9967a,darkseagreen:8fbc8f,darkslateblue:483d8b,darkslategray:2f4f4f,darkslategrey:2f4f4f,darkturquoise:00ced1,darkviolet:9400d3,deeppink:ff1493,deepskyblue:00bfff,dimgray:696969,dimgrey:696969,dodgerblue:1e90ff,firebrick:b22222,floralwhite:fffaf0,forestgreen:228b22,fuchsia:ff00ff,gainsboro:dcdcdc,ghostwhite:f8f8ff,gold:ffd700,goldenrod:daa520,gray:808080,green:008000,greenyellow:adff2f,grey:808080,honeydew:f0fff0,hotpink:ff69b4,indianred:cd5c5c,indigo:4b0082,ivory:fffff0,khaki:f0e68c,lavender:e6e6fa,lavenderblush:fff0f5,lawngreen:7cfc00,lemonchiffon:fffacd,lightblue:add8e6,lightcoral:f08080,lightcyan:e0ffff,lightgoldenrodyellow:fafad2,lightgray:d3d3d3,lightgreen:90ee90,lightgrey:d3d3d3,lightpink:ffb6c1,lightsalmon:ffa07a,lightseagreen:20b2aa,lightskyblue:87cefa,lightslategray:778899,lightslategrey:778899,lightsteelblue:b0c4de,lightyellow:ffffe0,lime:00ff00,limegreen:32cd32,linen:faf0e6,magenta:ff00ff,maroon:800000,mediumaquamarine:66cdaa,mediumblue:0000cd,mediumorchid:ba55d3,mediumpurple:9370db,mediumseagreen:3cb371,mediumslateblue:7b68ee,mediumspringgreen:00fa9a,mediumturquoise:48d1cc,mediumvioletred:c71585,midnightblue:191970,mintcream:f5fffa,mistyrose:ffe4e1,moccasin:ffe4b5,navajowhite:ffdead,navy:000080,oldlace:fdf5e6,olive:808000,olivedrab:6b8e23,orange:ffa500,orangered:ff4500,orchid:da70d6,palegoldenrod:eee8aa,palegreen:98fb98,paleturquoise:afeeee,palevioletred:db7093,papayawhip:ffefd5,peachpuff:ffdab9,peru:cd853f,pink:ffc0cb,plum:dda0dd,powderblue:b0e0e6,purple:800080,red:ff0000,rosybrown:bc8f8f,royalblue:4169e1,saddlebrown:8b4513,salmon:fa8072,sandybrown:f4a460,seagreen:2e8b57,seashell:fff5ee,sienna:a0522d,silver:c0c0c0,skyblue:87ceeb,slateblue:6a5acd,slategray:708090,slategrey:708090,snow:fffafa,springgreen:00ff7f,steelblue:4682b4,tan:d2b48c,teal:008080,thistle:d8bfd8,tomato:ff6347,turquoise:40e0d0,violet:ee82ee,wheat:f5deb3,white:ffffff,whitesmoke:f5f5f5,yellow:ffff00,yellowgreen:9acd32';
var CSS_MAP = null;
function parseColour(v) {
  if (v === undefined || v === null) return -1;
  var s = String(v).toLowerCase().replace(/[\s_-]/g, '');
  if (!s) return -1;
  if (s.charAt(0) !== '#') {
    if (!CSS_MAP) { CSS_MAP = {}; var parts = CSS_COLOURS.split(','); for (var i = 0; i < parts.length; i++) { var kv = parts[i].split(':'); CSS_MAP[kv[0]] = kv[1]; } }
    if (!CSS_MAP[s]) return -1;
    s = '#' + CSS_MAP[s];
  }
  if (/^#[0-9a-f]{3}$/.test(s)) s = '#' + s.charAt(1) + s.charAt(1) + s.charAt(2) + s.charAt(2) + s.charAt(3) + s.charAt(3);
  return /^#[0-9a-f]{6}$/.test(s) ? parseInt(s.slice(1), 16) : -1;
}

function classifyRoad(p, rural) {
  var c = p['class'], sub = p.subclass || '', ramp = +p.ramp === 1;
  var r = { cls: '', sub: sub, width: 0, sidewalk: 0, swSide: 0 };
  var ow = +p.oneway === 1 || +p.oneway === -1;
  switch (c) {
    case 'motorway': case 'trunk': case 'primary': case 'secondary': case 'tertiary': case 'minor': case 'service':
      r.cls = c; break;
    case 'busway': r.cls = 'minor'; break;
    case 'track': case 'raceway': r.cls = 'service'; r.sub = r.sub || c; break;
    case 'path': r.cls = 'path'; break;
    case 'pier': r.cls = 'path'; r.sub = 'pier'; break;
    case 'rail': r.cls = 'rail'; break;
    case 'transit': r.cls = 'transit'; break;
    default: return null; // ferry, aerialway, *_construction, ...
  }
  var i = CLSI[r.cls];
  if (i <= 6) {
    r.width = ow ? ONEW[i] : rural ? RURAL[i] : WIDTH[i];
    r.sidewalk = rural && !ow ? 0 : SIDEW[i];
    if (ramp) { r.width = Math.min(r.width, i === 0 ? W_RAMP0 : W_RAMP); if (i <= 1) r.sidewalk = 0; }
    if (ow && i >= 1 && i <= 3 && r.sidewalk > 0) r.swSide = 1; // divided road half: kerb side only (left-hand traffic)
    if (r.sub === 'alley') r.width = W_ALLEY;
  } else if (r.cls === 'path') {
    r.width = sub === 'steps' ? W_STEPS : sub === 'pedestrian' ? W_PED : sub === 'pier' ? W_PIER : W_PATH;
  } else {
    r.width = W_RAIL;
  }
  return r;
}

// ---------------------------------------------------------------------------------------------
// Tile processing
// ---------------------------------------------------------------------------------------------
var WANTED = { building: 1, transportation: 1, transportation_name: 1, water: 1, water_name: 1, waterway: 1, landcover: 1, landuse: 1, park: 1, place: 1, poi: 1 };
var LU_KINDS = { railway: 1, school: 2, university: 2, college: 2, kindergarten: 2, cemetery: 3, pitch: 4, track: 4, stadium: 4, playground: 5, commercial: 6, retail: 6, industrial: 7, hospital: 8, bus_station: 9, garages: 9, dam: 10 };

// record kinds, in the order world.js reads them: buildings, roads, nodes, water, shore, green, land use, paved areas,
// sidewalk strips, corner patches, stop lines, junction boxes, track fences, level-crossing plates, crossing barriers
var KINDS = ['b', 'r', 'n', 'w', 'sh', 'g', 'lu', 'ar', 'wk', 'pt', 'st', 'jx', 'fn', 'xr', 'gd'];
function emptyCells(K) {
  var cells = new Array(K * K);
  for (var i = 0; i < K * K; i++) {
    var c = { pois: [], places: [] };
    for (var k = 0; k < KINDS.length; k++) c[KINDS[k]] = [];
    cells[i] = c;
  }
  return cells;
}
function packCells(cells) {
  var NK = KINDS.length, total = 0, i, k;
  for (i = 0; i < cells.length; i++) for (k = 0; k < NK; k++) total += cells[i][KINDS[k]].length;
  var nums = new Float64Array(total), idx = new Int32Array(cells.length * NK * 2), o = 0, slim = new Array(cells.length);
  for (i = 0; i < cells.length; i++) {
    for (k = 0; k < NK; k++) {
      var a = cells[i][KINDS[k]], m = a.length;
      idx[(i * NK + k) * 2] = o; idx[(i * NK + k) * 2 + 1] = m;
      for (var q = 0; q < m; q++) nums[o + q] = a[q];
      o += m;
    }
    slim[i] = { pois: cells[i].pois, places: cells[i].places };
  }
  return { nums: nums, idx: idx, cells: slim };
}

// the retaining walls of a tile and what is around them (js/wallfit.js); each list holds only the ways that count there
function standWalls(walls, roads, fronts, heads) {
  var F = self.TWWallFit, tracks = [], streets = [], stairs = [], ways = [];
  for (var i = 0; i < roads.length; i++) {
    var R = roads[i], rail = R.cls === 'rail' || R.cls === 'transit', open = !R.bridge && !R.tunnel;
    if (rail && !R.tunnel && R.sub !== 'platform') tracks.push(R);
    if (open && !rail && R.cls !== 'path') streets.push(new Strip(R, R.sw, R.swSide));
    if (open && R.sub === 'steps') stairs.push(new Strip(R, 0, 0));      // (a wall beside a flight of stairs stands at its edge)
    if (open && !rail && R.sub !== 'platform') ways.push(R);
  }
  F.yards(walls, tracks); F.join(walls); F.fronts(walls, fronts); F.heads(walls, heads);
  F.fit(walls, streets); F.fit(walls, stairs); F.gaps(walls, ways);
}
function Strip(R, sw, side) { this.pts = R.pts; this.n = R.n; this.width = R.width; this.sw = sw; this.swSide = side; }
function processTile(buf, tx, ty, known) {
  var N = CFG.N, K = CFG.CELLS, D2R = Math.PI / 180, i, j, k, f, g, fi;
  var bxs = 360 / N / 4096 * CFG.MX, axs = ((tx / N * 360 - 180) - CFG.LON0) * CFG.MX;
  function zOf(py) { var lat = Math.atan(Math.sinh(Math.PI * (1 - 2 * (ty + py / 4096) / N))) / D2R; return -(lat - CFG.LAT0) * CFG.MZ; }
  var ZMIN = -2048, ZN = 8193, zt = new Float64Array(ZN);
  for (i = 0; i < ZN; i++) zt[i] = zOf(i + ZMIN);
  function X(px) { return axs + px * bxs; }
  function Z(py) { var q = py - ZMIN; return (q >= 0 && q < ZN && q === (q | 0)) ? zt[q] : zOf(py); }
  var TX0 = X(0), TX1 = X(4096), TZ0 = Z(0), TZ1 = Z(4096);
  var xb = new Float64Array(K + 1), zb = new Float64Array(K + 1);
  for (i = 0; i <= K; i++) { xb[i] = X(i * 4096 / K); zb[i] = Z(i * 4096 / K); }
  function cellX(x) { var c = Math.floor((x - TX0) / (TX1 - TX0) * K); return c < 0 ? 0 : c >= K ? K - 1 : c; }
  function cellZ(z) {
    var c = Math.floor((z - TZ0) / (TZ1 - TZ0) * K); c = c < 0 ? 0 : c >= K ? K - 1 : c;
    while (c > 0 && z < zb[c]) c--;
    while (c < K - 1 && z >= zb[c + 1]) c++;
    return c;
  }
  function inTile(x, z) { return x >= TX0 && x < TX1 && z >= TZ0 && z < TZ1; }

  // output accumulators
  var CB = new Float64Array(1 << 17), CN = 0;
  function pushCoords(a, m) { // m = number of values
    if (CN + m > CB.length) { var nb = new Float64Array(Math.max(CB.length * 2, CN + m + 1024)); nb.set(CB.subarray(0, CN)); CB = nb; }
    var off = CN;
    for (var q = 0; q < m; q++) CB[CN++] = a[q];
    return off;
  }
  var strs = [''], strMap = { '': 0 };
  function S(s) { if (s == null) s = ''; s = String(s); var q = strMap[s]; if (q === undefined) { q = strs.length; strs.push(s); strMap[s] = q; } return q; }
  for (i = 0; i < CLS.length; i++) S(CLS[i]);
  var cells = emptyCells(K);
  var tilePlaces = [];

  var layers = buf ? decodeMVT(buf, WANTED) : {};
  function feats(name) { return layers[name] ? layers[name].features : []; }
  function toWorld(ring, closed) {
    var out = [], m = ring.length, lx = NaN, lz = NaN;
    for (var q = 0; q < m; q += 2) {
      var x = X(ring[q]), z = Z(ring[q + 1]);
      if (x === lx && z === lz) continue;
      out.push(x, z); lx = x; lz = z;
    }
    if (closed) while (out.length >= 4 && out[0] === out[out.length - 2] && out[1] === out[out.length - 1]) out.length -= 2;
    return out;
  }
  function bbox(a, n, bb) {
    var x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity;
    for (var q = 0; q < n; q++) { var x = a[q * 2], z = a[q * 2 + 1]; if (x < x0) x0 = x; if (x > x1) x1 = x; if (z < z0) z0 = z; if (z > z1) z1 = z; }
    bb[0] = x0; bb[1] = z0; bb[2] = x1; bb[3] = z1;
    return bb;
  }
  var BB = [0, 0, 0, 0];

  // ---- segment grids (water, viaduct profile, railways)
  var BOX = [TX0 - 200, TZ0 - 200, TX1 + 200, TZ1 + 200];      // (the ways and houses of a tile reach a little beyond it)
  function SegGrid(G) { this.G = G; this.g = new Squares(G, BOX); this.n = 0; this.s = new Float64Array(5 * 1024); this.seen = new Int32Array(1024); this.qid = 0; }      // n: so many pieces, 5 numbers each in s (it is another array after more of them have come)
  SegGrid.prototype.add = function (ax, az, bx, bz, r) {
    var id = this.n++, o = id * 5;
    if (o + 5 > this.s.length) { this.s = longer(this.s); this.seen = longer(this.seen); }
    var S = this.s; S[o] = ax; S[o + 1] = az; S[o + 2] = bx; S[o + 3] = bz; S[o + 4] = r;
    this.g.span(ax, az, bx, bz, id);
  };
  SegGrid.prototype.addRoad = function (R, r) { for (var q = 0; q < R.n - 1; q++) this.add(R.pts[q * 2], R.pts[q * 2 + 1], R.pts[q * 2 + 2], R.pts[q * 2 + 3], r); };
  // calls fn(segOffset) once for every stored segment whose grid cells touch the box
  SegGrid.prototype.each = function (x0, z0, x1, z1, fn) {
    if (!this.n) return;
    var G = this.G, g = this.g, next = g.next, what = g.what, gx0 = Math.floor(x0 / G), gx1 = Math.floor(x1 / G), gz0 = Math.floor(z0 / G), gz1 = Math.floor(z1 / G), seen = this.seen, id = ++this.qid;
    for (var gx = gx0; gx <= gx1; gx++) for (var gz = gz0; gz <= gz1; gz++) for (var e = g.first(gx, gz); e >= 0; e = next[e]) {
      var q = what[e];
      if (seen[q] === id) continue;
      seen[q] = id;
      fn(q * 5);
    }
  };
  // true when a stored segment may touch the box
  SegGrid.prototype.any = function (x0, z0, x1, z1) {
    var G = this.G;
    if (this.n) for (var gx = Math.floor(x0 / G); gx <= Math.floor(x1 / G); gx++) for (var gz = Math.floor(z0 / G); gz <= Math.floor(z1 / G); gz++) if (this.g.first(gx, gz) >= 0) return true;
    return false;
  };
  // proper intersection of segment a with segment b: returns the parameter along a (0..1) or -1; IU receives the parameter along b
  var IU = 0;
  function segHit(ax, az, bx, bz, cx, cz, dx, dz) {
    var d1x = bx - ax, d1z = bz - az, d2x = dx - cx, d2z = dz - cz, den = d1x * d2z - d1z * d2x;
    if (Math.abs(den) < 1e-9) return -1;
    var t = ((cx - ax) * d2z - (cz - az) * d2x) / den, u = ((cx - ax) * d1z - (cz - az) * d1x) / den;
    if (t < 0 || t > 1 || u < 0 || u > 1) return -1;
    IU = u;
    return t;
  }
  function segDist(px, pz, ax, az, bx, bz) {
    var ex = bx - ax, ez = bz - az, l2 = ex * ex + ez * ez, t = l2 > 0 ? ((px - ax) * ex + (pz - az) * ez) / l2 : 0;
    t = t < 0 ? 0 : t > 1 ? 1 : t;
    var dx = px - ax - ex * t, dz = pz - az - ez * t;
    return Math.sqrt(dx * dx + dz * dz);
  }

  // ------------------------------------------------------------------ open water
  // Decoded before the streets, because they keep clear of it. A BODY is one outer ring of a water area with its islands, or
  // a waterway that is only mapped as a line, given the usual width of its class. SHORE RUNS are the parts of the outlines
  // with land on the other side: not the cuts at the tile buffer, nor the lines where one mapped piece of a river meets the
  // next. cls: 0 river or canal, 1 still water, 2 sea, 3 swimming pool, 4 line.
  // MOUTHS are the stretches between two runs where a waterway mapped as a line comes in: js/water.js closes what its channel
  // leaves of them. CONTACTS are the lines along which two waters touch that need not lie at one level.
  var bodies = [], shore = [], mouths = [], contacts = [], waterGrid = new SegGrid(32), shoreGrid = new SegGrid(16), WBB = [Infinity, Infinity, -Infinity, -Infinity];
  var LINEW = { river: 6 * WF, canal: 5 * WF, stream: Math.max(1.6, 2.4 * WF) };
  // even-odd test against a set of rings, with the edges sorted into rows (a river has thousands of them)
  function RowIndex(rings) {
    var a, q, m = 0, bb = [Infinity, Infinity, -Infinity, -Infinity], t = [0, 0, 0, 0];
    for (a = 0; a < rings.length; a++) {
      m += rings[a].length >> 1; bbox(rings[a], rings[a].length >> 1, t);
      bb[0] = Math.min(bb[0], t[0]); bb[1] = Math.min(bb[1], t[1]); bb[2] = Math.max(bb[2], t[2]); bb[3] = Math.max(bb[3], t[3]);
    }
    this.bb = bb; this.R = Math.max(1, Math.min(512, m >> 2)); this.h = (bb[3] - bb[1]) / this.R || 1; this.rows = [];
    for (a = 0; a < this.R; a++) this.rows.push([]);
    for (a = 0; a < rings.length; a++) for (var r = rings[a], n = r.length >> 1, i = 0, j = n - 1; i < n; j = i++) {
      var az = r[j * 2 + 1], bz = r[i * 2 + 1];
      if (az === bz) continue;
      var r0 = this.row(Math.min(az, bz)), r1 = this.row(Math.max(az, bz));
      for (q = r0; q <= r1; q++) this.rows[q].push(r[j * 2], az, r[i * 2], bz);
    }
  }
  RowIndex.prototype.row = function (z) { var q = Math.floor((z - this.bb[1]) / this.h); return q < 0 ? 0 : q >= this.R ? this.R - 1 : q; };
  RowIndex.prototype.has = function (x, z) {
    var bb = this.bb, c = false;
    if (x < bb[0] || x > bb[2] || z < bb[1] || z > bb[3]) return false;
    var l = this.rows[this.row(z)];
    for (var i = 0; i < l.length; i += 4) { var az = l[i + 1], bz = l[i + 3]; if ((az > z) !== (bz > z) && x < (l[i + 2] - l[i]) * (z - az) / (bz - az) + l[i]) c = !c; }
    return c;
  };
  // the body (never a swimming pool) that covers a point, or −1
  function waterAt(x, z) {
    if (x < WBB[0] || x > WBB[2] || z < WBB[1] || z > WBB[3]) return -1;
    for (var q = 0; q < bodies.length; q++) if (bodies[q].cls !== 3 && bodies[q].idx.has(x, z)) return q;
    return -1;
  }
  function addBody(o, holes, cls, id, area) {
    var B = { o: o, holes: holes, cls: cls, id: id, moat: false, area: area, idx: new RowIndex([o].concat(holes)), len: 0, keys: [] }, bb = B.idx.bb;
    bodies.push(B);
    if (cls !== 3) { WBB[0] = Math.min(WBB[0], bb[0]); WBB[1] = Math.min(WBB[1], bb[1]); WBB[2] = Math.max(WBB[2], bb[2]); WBB[3] = Math.max(WBB[3], bb[3]); }
    return B;
  }
  // Is an outline drawn with ruler or compasses: no more than five sides, or nearly all of it in two directions at right angles,
  // or a circle? Then the water is a basin or a tank; ponds and garden waters wind.
  function builtOutline(o) {
    var n = o.length >> 1, ar = 0, len = 0, c = 0, s = 0, along = 0, i, j, dx, dz, l, t, m;
    for (i = 0, j = n - 1; i < n; j = i++) {
      dx = o[i * 2] - o[j * 2]; dz = o[i * 2 + 1] - o[j * 2 + 1]; l = Math.sqrt(dx * dx + dz * dz); t = Math.atan2(dz, dx) * 4;
      ar += o[j * 2] * o[i * 2 + 1] - o[i * 2] * o[j * 2 + 1]; len += l; c += l * Math.cos(t); s += l * Math.sin(t);
    }
    if (n <= 5 || Math.abs(ar) * 2 * Math.PI > 0.96 * len * len) return true;
    m = Math.atan2(s, c);
    for (i = 0, j = n - 1; i < n; j = i++) {
      dx = o[i * 2] - o[j * 2]; dz = o[i * 2 + 1] - o[j * 2 + 1];
      if (Math.cos(Math.atan2(dz, dx) * 4 - m) > 0.91) along += Math.sqrt(dx * dx + dz * dz);          // (within 6 degrees)
    }
    return along > 0.8 * len;
  }
  // Joins the islands of a body to its outer ring by seams (out and back along the same line), so that one ring says it
  // all: it can be cut at cell borders and triangulated like any other.
  function seamRing(outer, holes) {
    var ring = outer.slice(), hs = [], q, k, sg = 0;
    for (q = 0, k = ring.length - 2; q < ring.length; k = q, q += 2) sg += ring[k] * ring[q + 1] - ring[q] * ring[k + 1];
    // does the line from corner i of the ring to (x, z) start out into its inside?
    var inward = function (i, x, z) {
      var n = ring.length >> 1, a = (i + n - 1) % n, b = (i + 1) % n, cx = ring[i * 2], cz = ring[i * 2 + 1], s = sg > 0 ? 1 : -1;
      var ax = cx - ring[a * 2], az = cz - ring[a * 2 + 1], bx = ring[b * 2] - cx, bz = ring[b * 2 + 1] - cz, dx = x - cx, dz = z - cz;
      var u = s * (ax * dz - az * dx) > 0, v = s * (bx * dz - bz * dx) > 0;
      return s * (ax * bz - az * bx) > 0 ? u && v : u || v;
    };
    for (q = 0; q < holes.length; q++) {
      var h = holes[q], best = 0;
      for (k = 1; k < h.length >> 1; k++) if (h[k * 2] > h[best * 2]) best = k;
      hs.push({ r: h, m: best, x: h[best * 2] });
    }
    hs.sort(function (a, b) { return b.x - a.x; });          // from the right-most: a ray to the right meets the outer ring or an island joined before
    for (q = 0; q < hs.length; q++) {
      var H = hs[q].r, hn = H.length >> 1, mx = H[hs[q].m * 2], mz = H[hs[q].m * 2 + 1], n = ring.length >> 1, bx = Infinity, bi = -1, i, j;
      for (i = 0, j = n - 1; i < n; j = i++) {               // nearest edge to the right
        var az = ring[j * 2 + 1], cz = ring[i * 2 + 1];
        if ((az > mz) === (cz > mz)) continue;
        var ix = ring[j * 2] + (ring[i * 2] - ring[j * 2]) * (mz - az) / (cz - az);
        if (ix >= mx - 1e-9 && ix < bx) { bx = ix; bi = ring[j * 2] > ring[i * 2] ? j : i; }
      }
      if (bi < 0) continue;
      // the end of that edge can be hidden behind a corner of the ring inside the triangle: the corner nearest in angle is taken then
      var px = ring[bi * 2], pz = ring[bi * 2 + 1], tan = Infinity, pick = bi;
      for (i = 0; i < n; i++) {
        var x = ring[i * 2], z = ring[i * 2 + 1];
        if (x < mx - 1e-9 || x > Math.max(px, bx) || i === bi) continue;
        if (!inTri(x, z, mx, mz, bx, mz, px, pz)) continue;
        var tn = Math.abs(z - mz) / (x - mx + 1e-9);
        if (tn < tan || (tn === tan && x < ring[pick * 2])) { tan = tn; pick = i; }
      }
      // (a corner at which a seam ends already comes more than once: the one between whose edges the new seam lies)
      for (i = 0; i < n; i++) if (ring[i * 2] === ring[pick * 2] && ring[i * 2 + 1] === ring[pick * 2 + 1] && inward(i, mx, mz)) { pick = i; break; }
      var out = ring.slice(0, pick * 2 + 2);
      for (k = 0; k <= hn; k++) { var o = ((hs[q].m + k) % hn) * 2; out.push(H[o], H[o + 1]); }
      for (k = pick * 2; k < ring.length; k++) out.push(ring[k]);
      ring = out;
    }
    return ring;
  }
  function inTri(x, z, ax, az, bx, bz, cx, cz) {
    var d1 = (bx - ax) * (z - az) - (bz - az) * (x - ax), d2 = (cx - bx) * (z - bz) - (cz - bz) * (x - bx), d3 = (ax - cx) * (z - cz) - (az - cz) * (x - cx);
    return (d1 >= 0 && d2 >= 0 && d3 >= 0) || (d1 <= 0 && d2 <= 0 && d3 <= 0);
  }
  function ribbonRing(pts, hw) {
    var n = pts.length >> 1, L = [], R = [];
    for (var q = 0; q < n; q++) {
      var ax = pts[Math.max(0, q - 1) * 2], az = pts[Math.max(0, q - 1) * 2 + 1], bx = pts[Math.min(n - 1, q + 1) * 2], bz = pts[Math.min(n - 1, q + 1) * 2 + 1];
      var dx = bx - ax, dz = bz - az, dl = Math.sqrt(dx * dx + dz * dz) || 1;
      dx /= dl; dz /= dl;
      L.push(pts[q * 2] + dz * hw, pts[q * 2 + 1] - dx * hw);
      R.push(pts[q * 2] - dz * hw, pts[q * 2 + 1] + dx * hw);
    }
    var ring = L.slice();
    for (q = n - 1; q >= 0; q--) ring.push(R[q * 2], R[q * 2 + 1]);
    if (ringArea(ring, ring.length >> 1) < 0) { var rv = []; for (q = ring.length - 2; q >= 0; q -= 2) rv.push(ring[q], ring[q + 1]); ring = rv; }
    return ring;
  }
  (function () {
    var wf = feats('water'), nf = feats('water_name'), lf = feats('waterway'), a, q, b, k, i, w, f, cur, seen = {}, B, bb;
    for (a = 0; a < wf.length; a++) {
      f = wf[a];
      var wc = f.props['class'];
      if (f.type !== 3 || f.props.brunnel === 'tunnel') continue;
      cur = null;
      for (q = 0; q < f.geom.length; q++) {
        if (f.geom[q].length < 6) continue;
        w = toWorld(f.geom[q], true);
        var wa = w.length >= 6 ? ringArea(w, w.length >> 1) : 0;
        if (wa > 0) {
          cur = null;
          if (wa < 4) continue;
          bbox(w, w.length >> 1, BB);
          var sig = Math.round(BB[0]) + '|' + Math.round(BB[1]) + '|' + Math.round(BB[2]) + '|' + Math.round(BB[3]) + '|' + Math.round(wa);
          if (seen[sig]) continue;                            // some rivers are mapped twice (as an area and as its relation)
          seen[sig] = 1;
          cur = { o: w, holes: [], cls: wc === 'river' ? 0 : wc === 'ocean' ? 2 : wc === 'swimming_pool' ? 3 : 1, id: f.props.id, area: wa };
          bodies.push(cur);
        } else if (wa < -3 && cur) cur.holes.push(w);
      }
    }
    var raw = bodies; bodies = [];
    for (b = 0; b < raw.length; b++) addBody(raw[b].o, raw[b].holes, raw[b].cls, raw[b].id, raw[b].area);
    // Castle moats. The map names them (… 濠, … 堀, … 淵; the parts of one moat share its map id); the few unnamed ones all
    // lie around the palace.
    var ids = {}, PX = (139.7528 - CFG.LON0) * CFG.MX, PZ = -(35.6852 - CFG.LAT0) * CFG.MZ;
    for (a = 0; a < nf.length; a++) {
      var nm = nf[a].props['name:ja'] || nf[a].props.name;
      if (nf[a].type !== 1 || !nm || !/[濠堀淵]$/.test(nm)) continue;
      var nx = X(nf[a].geom[0][0]), nz = Z(nf[a].geom[0][1]);
      for (b = 0; b < bodies.length; b++) if (bodies[b].cls === 1 && bodies[b].idx.has(nx, nz)) { bodies[b].moat = true; if (bodies[b].id) ids[bodies[b].id] = 1; }
    }
    for (b = 0; b < bodies.length; b++) {
      B = bodies[b]; bb = B.idx.bb;
      if (B.cls === 1 && !B.moat && (ids[B.id] || Math.sqrt(Math.pow((bb[0] + bb[2]) / 2 - PX, 2) + Math.pow((bb[1] + bb[3]) / 2 - PZ, 2)) < 1150 * WS)) B.moat = true;
    }
    // small waterways without a mapped water area become narrow bodies of their own; a line that runs into an area ends 1 m inside it
    for (a = 0; a < bodies.length; a++) if (bodies[a].cls !== 3) for (q = -1; q < bodies[a].holes.length; q++) {
      var r0 = q < 0 ? bodies[a].o : bodies[a].holes[q];
      for (i = 0, k = r0.length - 2; i < r0.length; k = i, i += 2) waterGrid.add(r0[k], r0[k + 1], r0[i], r0[i + 1], a);
    }
    var lines = [];
    for (a = 0; a < lf.length; a++) {
      f = lf[a];
      var wid = LINEW[f.props['class']];
      if (!wid || f.type !== 2 || f.props.brunnel === 'tunnel' || +f.props.intermittent === 1) continue;
      for (q = 0; q < f.geom.length; q++) {
        w = toWorld(f.geom[q], false);
        if (w.length < 4) continue;
        var wn = w.length >> 1, wcum = cumLen(w, wn), runs = dryRuns(w, wn, wcum);
        for (k = 0; k < runs.length; k += 2) if (runs[k + 1] - runs[k] > 3) lines.push(sliceLine(w, wcum, wn, Math.max(0, runs[k] - 1), Math.min(wcum[wn - 1], runs[k + 1] + 1)), wid);
      }
    }
    for (a = 0; a < lines.length; a += 2) {
      var rr = ribbonRing(lines[a], lines[a + 1] / 2);
      B = addBody(rr, [], 4, undefined, Math.abs(ringArea(rr, rr.length >> 1)));
      B.line = lines[a]; B.hw = lines[a + 1] / 2;
      for (i = 0, k = rr.length - 2; i < rr.length; k = i, i += 2) waterGrid.add(rr[k], rr[k + 1], rr[i], rr[i + 1], bodies.length - 1);
    }
    // outlines: the shore runs, and points for the water level (every 40 m along a river, at most 32 around still water).
    // Flowing bodies that touch make one group and share their level points; where they meet still water or the sea, the
    // level there is one more point (ref: that body, −1 for an ordinary point).
    var lim = X(60) - X(0), OFF = 0.6, up = [], meet = [];
    function find(n) { while (up[n] !== n) n = up[n] = up[up[n]]; return n; }
    function flows(c) { return c === 0 || c === 4; }
    for (b = 0; b < bodies.length; b++) up.push(b);
    for (b = 0; b < bodies.length; b++) {
      B = bodies[b];
      for (q = -1; q < B.holes.length; q++) {
        var r = q < 0 ? B.o : B.holes[q], n = r.length >> 1, run = null, first = null, gap = null, touch = null, s = 0;
        for (i = 0; i < n; i++) {
          var j = (i + 1) % n, ax = r[i * 2], az = r[i * 2 + 1], ex = r[j * 2] - ax, ez = r[j * 2 + 1] - az, L = Math.sqrt(ex * ex + ez * ez);
          s += L;
          if (L < 1e-6) continue;
          // cut by the tile buffer: both ends on one of its four lines, 31 m outside the tile
          var cut = (ax < TX0 - lim && ax + ex < TX0 - lim) || (ax > TX1 + lim && ax + ex > TX1 + lim) || (az < TZ0 - lim && az + ez < TZ0 - lim) || (az > TZ1 + lim && az + ez > TZ1 + lim);
          var m = Math.max(1, Math.ceil(L / 4)), ox = ez / L * OFF, oz = -ex / L * OFF;
          for (k = 0; k < m; k++) {
            var other = cut ? -1 : waterAt(ax + ex * (k + 0.5) / m + ox, az + ez * (k + 0.5) / m + oz), land = !cut && other < 0;
            if (other >= 0 && other !== b && B.cls !== 3 && flows(B.cls)) {
              if (flows(bodies[other].cls)) up[find(b)] = find(other);
              else meet.push(b, other, ax + ex * (k + 0.5) / m, az + ez * (k + 0.5) / m);
            }
            if (!land) {
              if (cut || B.cls === 3 || B.cls === 4 || other < b || bodies[other].cls === 4 || (flows(B.cls) && flows(bodies[other].cls))) touch = null;
              else { if (!touch || touch.o !== other) contacts.push(touch = { b: b, o: other, p: [ax + ex * k / m, az + ez * k / m] }); touch.p.push(ax + ex * (k + 1) / m, az + ez * (k + 1) / m); }
              if (cut || B.cls === 3 || B.cls === 4 || bodies[other].cls !== 4) gap = null;
              else { if (!gap) gap = { run: run, p: [ax + ex * k / m, az + ez * k / m] }; gap.p.push(ax + ex * (k + 1) / m, az + ez * (k + 1) / m); }
              run = null; continue;
            }
            touch = null;
            if (!run) { shore.push(run = { b: b, p: [ax + ex * k / m, az + ez * k / m], closed: false }); if (i === 0 && k === 0) first = run; }
            if (gap) { if (!gap.run) gap.run = run; mouths.push(gap); gap = null; }
            if (k === m - 1 || waterAt(ax + ex * (k + 1.5) / m + ox, az + ez * (k + 1.5) / m + oz) >= 0) run.p.push(ax + ex * (k + 1) / m, az + ez * (k + 1) / m);
          }
        }
        if (gap && gap.run) mouths.push(gap);
        if (first && run) {                                   // the ring starts in the middle of a run: join its two halves
          if (first === run) run.closed = true;
          else { for (k = 2; k < first.p.length; k++) run.p.push(first.p[k]); shore.splice(shore.indexOf(first), 1); for (k = 0; k < mouths.length; k++) if (mouths[k].run === first) mouths[k].run = run; }
        }
        B.len += s;
      }
      // level points
      if (B.cls === 2) continue;
      var on = B.o.concat([B.o[0], B.o[1]]), oc = cumLen(on, on.length >> 1), OL = oc[oc.length - 1];
      var cnt = B.cls === 3 ? 6 : B.cls === 1 ? Math.min(32, Math.max(3, Math.ceil(OL / 25))) : Math.max(2, Math.ceil(OL / 40));
      for (k = 0; k < cnt; k++) { var kp = pointAt(on, oc, oc.length, OL * (k + 0.5) / cnt); B.keys.push(kp[0], kp[1], -1); }
    }
    for (k = 0; k < meet.length; k += 4) bodies[meet[k]].keys.push(meet[k + 2], meet[k + 3], meet[k + 1]);
    for (b = 0; b < bodies.length; b++) bodies[b].grp = find(b);
    // where two bodies meet, the corners at which their shores end can lie half a metre apart: they end in one point then
    var ends = [], SNAP = 0.8;
    for (k = 0; k < shore.length; k++) if (!shore[k].closed && bodies[shore[k].b].cls !== 3 && shore[k].p.length >= 4) ends.push({ r: shore[k], o: 0, d: SNAP, e: null }, { r: shore[k], o: shore[k].p.length - 2, d: SNAP, e: null });
    for (k = 0; k < ends.length; k++) for (i = k + 1; i < ends.length; i++) {
      var ea = ends[k], eb = ends[i], el = Math.sqrt(Math.pow(ea.r.p[ea.o] - eb.r.p[eb.o], 2) + Math.pow(ea.r.p[ea.o + 1] - eb.r.p[eb.o + 1], 2));
      if (el >= SNAP || (ea.r === eb.r && ea.r.p.length < 8)) continue;
      if (el < ea.d) { ea.d = el; ea.e = eb; }
      if (el < eb.d) { eb.d = el; eb.e = ea; }
    }
    for (k = 0; k < ends.length; k++) if (ends[k].e && ends[k].e.e === ends[k] && ends[k].d > 1e-3) {
      var e0 = ends[k], e1 = e0.e, sx = (e0.r.p[e0.o] + e1.r.p[e1.o]) / 2, sz = (e0.r.p[e0.o + 1] + e1.r.p[e1.o + 1]) / 2;
      e0.r.p[e0.o] = e1.r.p[e1.o] = sx; e0.r.p[e0.o + 1] = e1.r.p[e1.o + 1] = sz; e0.e = e1.e = null;
    }
    for (k = 0; k < shore.length; k++) {
      if (bodies[shore[k].b].cls === 3) continue;
      for (i = 0; i + 3 < shore[k].p.length; i += 2) shoreGrid.add(shore[k].p[i], shore[k].p[i + 1], shore[k].p[i + 2], shore[k].p[i + 3], k);
    }
  })();
  // the parts [s0, s1, …] of a line that lie outside all water areas
  function dryRuns(pts, n, cum) {
    var at = [0], L = cum[n - 1], out = [];
    for (var i = 0; i < n - 1; i++) waterHits(pts[i * 2], pts[i * 2 + 1], pts[i * 2 + 2], pts[i * 2 + 3], cum[i], cum[i + 1] - cum[i], at);
    at.push(L); at.sort(function (a, b) { return a - b; });
    for (i = 0; i < at.length - 1; i++) {
      if (at[i + 1] - at[i] < 0.02) continue;
      var p = pointAt(pts, cum, n, (at[i] + at[i + 1]) / 2);
      if (waterAt(p[0], p[1]) >= 0) continue;
      if (out.length && at[i] - out[out.length - 1] < 0.05) out[out.length - 1] = at[i + 1]; else out.push(at[i], at[i + 1]);
    }
    return out;
  }
  // arc lengths at which one piece of a line (from arc length s, l long) crosses the outline of a water area
  function waterHits(ax, az, bx, bz, s, l, at) {
    waterGrid.each(Math.min(ax, bx), Math.min(az, bz), Math.max(ax, bx), Math.max(az, bz), function (o) {
      var S = waterGrid.s, t = segHit(ax, az, bx, bz, S[o], S[o + 1], S[o + 2], S[o + 3]);
      if (t >= 0) at.push(s + t * l);
    });
  }

  // ------------------------------------------------------------------ buildings
  var bf = feats('building'), blds = [], fronts = [], frontArea = [], strips = [], builtArea = 0;
  // mean width of a footprint: twice its area over the length of its outline (holes included)
  function meanWidth(po) {
    var P = 0, A = po.a;
    for (var k = -1; k < po.holes.length; k++) {
      var r = k < 0 ? po.o : po.holes[k], n = r.length >> 1;
      if (k >= 0) A -= Math.abs(ringArea(r, n));
      for (var i = 0, j = n - 1; i < n; j = i++) P += Math.sqrt((r[i * 2] - r[j * 2]) * (r[i * 2] - r[j * 2]) + (r[i * 2 + 1] - r[j * 2 + 1]) * (r[i * 2 + 1] - r[j * 2 + 1]));
    }
    return P > 0 ? 2 * A / P : 0;
  }
  for (fi = 0; fi < bf.length; fi++) {
    f = bf[fi];
    if (f.type !== 3 || f.props.hide_3d) continue;
    var rh = +f.props.render_height || 5, rmin = +f.props.render_min_height || 0;
    var fcol = parseColour(f.props.colour);
    if (rmin >= rh) rmin = Math.max(0, rh - 3);
    var polys = [], cur = null;
    for (j = 0; j < f.geom.length; j++) {
      if (f.geom[j].length < 6) continue;
      var w = toWorld(f.geom[j], true), wn = w.length >> 1;
      if (wn < 3) continue;
      var a = ringArea(w, wn);
      if (a > 0) {
        cur = { o: w, a: a, holes: [], f: -1, over: false }; polys.push(cur);
        if (rmin < 3 && rmin * HF < 2.4 && a * AREAL >= 5) { cur.f = fronts.length; fronts.push(w); frontArea.push(a * AREAL); } // walls that stand on the ground (tile buffer included)
      }
      else if (a < 0 && cur) cur.holes.push(w);
    }
    for (j = 0; j < polys.length; j++) {
      var po = polys[j], ring = po.o, rn = ring.length >> 1, holes = po.holes;
      if (po.f >= 0 && meanWidth(po) < 1.5 * WS) strips.push(po);   // no wider than a wall: see "structures over a street"
      bbox(ring, rn, BB);
      if (BB[2] <= TX0 || BB[0] >= TX1 || BB[3] <= TZ0 || BB[1] >= TZ1) continue;
      if (BB[0] < TX0 || BB[2] > TX1 || BB[1] < TZ0 || BB[3] > TZ1) {
        ring = clipPoly(ring, rn, TX0, TZ0, TX1, TZ1);
        if (!ring) continue;
        var nh = [];
        for (k = 0; k < holes.length; k++) { var ch = clipPoly(holes[k], holes[k].length >> 1, TX0, TZ0, TX1, TZ1); if (ch) nh.push(ch); }
        holes = nh;
      } else {
        ring = cleanRing(ring);
        if (!ring) continue;
        var nh2 = [];
        for (k = 0; k < holes.length; k++) { var c2 = cleanRing(holes[k]); if (c2) nh2.push(c2); }
        holes = nh2;
      }
      rn = ring.length >> 1;
      var area = Math.abs(ringArea(ring, rn));
      for (k = 0; k < holes.length; k++) area -= Math.abs(ringArea(holes[k], holes[k].length >> 1));
      if (rn < 3 || area * AREAL < 5) continue; // sheds below 5 real m²
      // centroid (area weighted, outer ring) and bounding radius
      var cxs = 0, czs = 0, as = 0, q, pj = rn - 1;
      for (q = 0; q < rn; pj = q++) {
        var cr = ring[pj * 2] * ring[q * 2 + 1] - ring[q * 2] * ring[pj * 2 + 1];
        as += cr; cxs += (ring[pj * 2] + ring[q * 2]) * cr; czs += (ring[pj * 2 + 1] + ring[q * 2 + 1]) * cr;
      }
      var cx, cz;
      if (Math.abs(as) > 1e-6) { cx = cxs / (3 * as); cz = czs / (3 * as); }
      else { bbox(ring, rn, BB); cx = (BB[0] + BB[2]) / 2; cz = (BB[1] + BB[3]) / 2; }
      var rad = 0;
      for (q = 0; q < rn; q++) { var ddx = ring[q * 2] - cx, ddz = ring[q * 2 + 1] - cz, dd = ddx * ddx + ddz * ddz; if (dd > rad) rad = dd; }
      rad = Math.sqrt(rad);
      var h = rh, est = 0, thin = false;
      if (rh === 5 && rmin === 0) { // none mapped: see guessHeights below
        est = 1;
        // long thin footprints without a mapped height are platform canopies, arcades and sheds: keep them low
        thin = area * AREAL > 150 && area < 0.11 * Math.PI * rad * rad;
        if (thin) h = 5.2;
      }
      // the skyline shrinks with √scale; parts that leave headroom in reality (decks, overpasses) keep it
      var smin = rmin * HF;
      if (rmin >= 3 && smin < 2.7) smin = Math.min(rmin, 2.7);
      h = Math.max(3, h * HF, smin + (rh - rmin >= 2.5 ? 2.5 : 1));
      blds.push({ ring: ring, holes: holes, h: h, minH: smin, cx: cx, cz: cz, rad: rad, area: area, est: est, guess: est === 1 && !thin, low: false, col: fcol, src: po });
      builtArea += area;
    }
  }
  // Heights the map does not know. The guess follows the place: the mapped heights and the built share of the land within
  // 150 m, and the footprint itself. Fitted to the real models (PLATEAU) that stand on 7,000 such footprints in 19 districts:
  // half of the guesses lie within a factor of 1.4 of the real height. A guess never makes a tower: 31 m at most, and one or
  // two storeys in palace grounds, parks, gardens, woods and cemeteries, and for the hall of a temple or shrine.
  var roofs = [];                  // (footprints of the roofs over the stairs to a station)
  (function guessHeights() {
    var C = 50 * WS, nx = Math.ceil((TX1 - TX0) / C), nz = Math.ceil((TZ1 - TZ0) / C), built = new Float32Array(nx * nz), hs = [], open = [], ctx = [], a, b, m, u, v;
    function cellOf(x, z) { return Math.max(0, Math.min(nz - 1, (z - TZ0) / C | 0)) * nx + Math.max(0, Math.min(nx - 1, (x - TX0) / C | 0)); }
    for (a = 0; a < blds.length; a++) {
      b = blds[a]; m = cellOf(b.cx, b.cz); built[m] += b.area;
      if (b.guess) (open[m] || (open[m] = [])).push(b); else if (!b.est) (hs[m] || (hs[m] = [])).push(b.h / HF);
    }
    // the buildings without a height whose centre lies in a box of the tile
    function each(x0, z0, x1, z1, fn) {
      var i0 = Math.max(0, (x0 - TX0) / C | 0), i1 = Math.min(nx - 1, (x1 - TX0) / C | 0), j0 = Math.max(0, (z0 - TZ0) / C | 0), j1 = Math.min(nz - 1, (z1 - TZ0) / C | 0);
      for (var j = j0; j <= j1; j++) for (var i = i0; i <= i1; i++) {
        var L = open[j * nx + i];
        if (L) for (var q = 0; q < L.length; q++) if (L[q].cx >= x0 && L[q].cx <= x1 && L[q].cz >= z0 && L[q].cz <= z1) fn(L[q]);
      }
    }
    function lowLand(layer, is) {
      var L = feats(layer), G, sx = 4096 / (TX1 - TX0), sz = 4096 / (TZ1 - TZ0);
      function mark(o) {
        if (o.low) return;
        for (var q = 0, odd = false; q < G.length; q++) if (pointInRing(G[q], G[q].length >> 1, (o.cx - TX0) * sx, (o.cz - TZ0) * sz)) odd = !odd;
        o.low = odd;
      }
      for (var e = 0; e < L.length; e++) {
        if (L[e].type !== 3 || !is(L[e].props['class'], L[e].props.subclass)) continue;
        G = L[e].geom;
        var x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity;
        for (var q = 0; q < G.length; q++) { bbox(G[q], G[q].length >> 1, BB); x0 = Math.min(x0, BB[0]); z0 = Math.min(z0, BB[1]); x1 = Math.max(x1, BB[2]); z1 = Math.max(z1, BB[3]); }
        each(TX0 + x0 / sx, TZ0 + z0 / sz, TX0 + x1 / sx, TZ0 + z1 / sz, mark);
      }
    }
    lowLand('landuse', function (c) { return c === 'official_residence' || c === 'park' || c === 'cemetery' || c === 'zoo' || c === 'theme_park' || c === 'playground'; });
    lowLand('landcover', function (c, sub) { return c === 'wood' || (c === 'grass' && (sub === 'park' || sub === 'garden' || sub === 'village_green' || sub === 'recreation_ground' || sub === 'golf_course')); });
    var P = feats('poi');
    for (a = 0; a < P.length; a++) {
      if (P[a].type !== 1 || !P[a].geom.length || P[a].props['class'] !== 'place_of_worship' || (P[a].props.subclass !== 'buddhist' && P[a].props.subclass !== 'shinto')) continue;
      var px = X(P[a].geom[0][0]), pz = Z(P[a].geom[0][1]);
      each(px - 60 * WS, pz - 60 * WS, px + 60 * WS, pz + 60 * WS, function (o) { if (!o.low && pointInRing(o.ring, o.ring.length >> 1, px, pz)) o.low = true; });
    }
    function around(at) { // built area, land, number and median of the mapped heights within 150 m of a cell
      var ci = at % nx, cj = (at - ci) / nx, A = 0, S = 0, L = [];
      for (v = -3; v <= 3; v++) for (u = -3; u <= 3; u++) {
        if (u * u + v * v > 9 || ci + u < 0 || cj + v < 0 || ci + u >= nx || cj + v >= nz) continue;
        var q = (cj + v) * nx + ci + u;
        A += built[q]; S += C * C;
        if (hs[q]) for (var i = 0; i < hs[q].length; i++) L.push(hs[q][i]);
      }
      L = new Float64Array(L).sort();
      return { A: A, S: S, w: L.length / (L.length + 4), med: L.length ? L[L.length >> 1] : 9 };
    }
    for (a = 0; a < blds.length; a++) {
      b = blds[a];
      if (!b.guess) continue;
      var area = b.area * AREAL, r = hash01(b.cx, b.cz), h;
      if (b.low) h = area < 160 ? 3.4 + r * 1.2 : area < 1000 ? 6.6 + r * 1.4 : 7.6 + r * 1.6;
      else if (area < 16) h = 3 + r * 1.2;
      else {
        m = cellOf(b.cx, b.cz);
        var t = ctx[m] || (ctx[m] = around(m));
        h = Math.exp(1.635 + 0.256 * Math.log(Math.min(2500, Math.max(20, area)) / 100) + 0.564 * t.w * Math.log(Math.min(60, Math.max(3, t.med)) / 9) + 1.154 * Math.max(0, t.A - b.area) / t.S + (r - 0.5) * 0.3);
        h = Math.min(31, Math.max(1, Math.round((h - 0.9) / 3.1)) * 3.1 + 0.5 + r * 0.8);
      }
      b.h = Math.max(3, h * HF);
    }
    // A small footprint of unknown height beside a stair or a lift of a station is no house: it is the roof over the way down, or the shaft
    // (js/stairs.js draws both); another one that stands by itself is a hut, a kiosk or a vent, not a tower.
    var S = known && known.shapes, stairs = [], spots = new Squares(16, BOX), at = [], gone = 0, squares = null;
    for (a = 0; a < P.length; a++) if (P[a].type === 1 && P[a].geom.length && P[a].props.subclass === 'subway_entrance') { px = X(P[a].geom[0][0]); pz = Z(P[a].geom[0][1]); spot(px, pz, -2); }
    // at[]: x, z of a place and what is there: a stair (its number), a lift (-1), a door (-2)
    function spot(x, z, what) { spots.put(Math.floor(x / 16), Math.floor(z / 16), at.length); at.push(x, z, what); }
    if (S && S.inBox) {
      m = S.inBox(-Infinity, -Infinity, Infinity, Infinity);
      for (u = 0; u < m.lifts.length; u++) { v = S.lift(m.lifts[u]); spot(v.x, v.z, -1); }
      for (u = 0; u < m.stairs.length; u++) { v = S.stair(m.stairs[u]); if (v && v.path && v.path.length) { spot(v.path[0].x, v.path[0].z, stairs.length); stairs.push(v); } }
    }
    // what lies at a small house: 0 nothing, 1 a stair of the data, 2 the way down to something below the ground (whatever else is there), 3 a lift; 4 more: a door
    function wayIn(b, R) {
      var x0 = b.cx - R, z0 = b.cz - R, x1 = b.cx + R, z1 = b.cz + R, u1 = Math.floor(x1 / 16), v1 = Math.floor(z1 / 16), lift = false, door = false, k = 0;
      for (var u = Math.floor(x0 / 16); u <= u1; u++) for (var v = Math.floor(z0 / 16); v <= v1; v++) for (var e = spots.first(u, v); e >= 0; e = spots.next[e]) {
        var i = spots.what[e], x = at[i], z = at[i + 1], what = at[i + 2];
        if (what === -2) { if (!door && Math.abs(x - b.cx) < R && Math.abs(z - b.cz) < R && Math.hypot(x - b.cx, z - b.cz) < R) door = nearRing(b.ring, x, z, 1); }
        else if (x < x0 || x >= x1 || z < z0 || z >= z1) continue;
        else if (what === -1) lift = lift || nearRing(b.ring, x, z, 3);
        else if (k < 2 && onStair(b.ring, stairs[what].path)) k = stairs[what].build === 'under' ? 2 : 1;
      }
      return (k === 2 ? 2 : lift ? 3 : k) + (door ? 4 : 0);   // (lift and way down share a house: it is the roof over the stair)
    }
    function onStair(ring, L) {
      for (var i = 0; i < L.length; i++) if (nearRing(ring, L[i].x, L[i].z, 3) || (i && nearRing(ring, (L[i].x + L[i - 1].x) / 2, (L[i].z + L[i - 1].z) / 2, 3))) return true;
      return false;
    }
    // Does b stand by itself? The buildings whose circle comes within 1.5 m of that of b are listed in the square of 50 m that holds its middle:
    // every building is listed in the squares that its circle reaches with the largest that is asked for here (below 45 m2) around it
    function alone(b) {
      var i, o, r, most = 0;
      if (!squares) {
        squares = new Squares(50, BOX);
        for (i = 0; i < blds.length; i++) if (blds[i].guess && blds[i].area * AREAL < 45) most = Math.max(most, blds[i].rad);
        for (i = 0; i < blds.length; i++) { o = blds[i]; r = o.rad + most + 1.5; squares.span(o.cx - r, o.cz - r, o.cx + r, o.cz + r, i); }
      }
      for (i = squares.first(Math.floor(b.cx / 50), Math.floor(b.cz / 50)); i >= 0; i = squares.next[i]) {
        o = blds[squares.what[i]]; r = o.rad + b.rad + 1.5;
        if (o !== b && Math.abs(o.cx - b.cx) < r && Math.abs(o.cz - b.cz) < r && Math.hypot(o.cx - b.cx, o.cz - b.cz) < r && !(gapOver(b.ring, o.ring, 1.5) && gapOver(o.ring, b.ring, 1.5))) return false;
      }
      return true;
    }
    function small(b) {
      var what = wayIn(b, b.rad + 3), door = what > 3;
      if (what & 3) { b.h = (what & 3) === 2 ? -2 : -1; gone++; return; }
      if ((b.h <= 5.9 * HF && !door) || !alone(b)) return;
      if (door) { b.h = -2; gone++; }     // (the entrance of an underground station on the pavement: js/entrances.js)
      else b.h = Math.max(3, (3 + hash01(b.cx, b.cz) * 1.2) * HF);
    }
    for (a = 0; a < blds.length; a++) if (blds[a].guess && blds[a].area * AREAL < 45) small(blds[a]);
    if (gone) for (a = 0, u = 0; a <= blds.length; a++) if (a === blds.length) { blds.length = u; break; } else if (blds[a].h > 0) blds[u++] = blds[a]; else if (blds[a].h < -1) roofs.push(blds[a]);
  })();
  // Mountain valleys (奥多摩, 檜原 …): hardly any buildings, mostly forest. Undivided national and prefectural roads
  // there are plain two-lane roads and the lanes between the houses are single-track, unlike the streets of the city.
  var rural = false;
  if (builtArea < 0.07 * (TX1 - TX0) * (TZ1 - TZ0)) {
    var woodArea = 0, lcf = feats('landcover');
    for (fi = 0; fi < lcf.length; fi++) {
      if (lcf[fi].type !== 3 || lcf[fi].props['class'] !== 'wood') continue;
      for (j = 0; j < lcf[fi].geom.length; j++) { var wr = toWorld(lcf[fi].geom[j], true); woodArea += ringArea(wr, wr.length >> 1); } // holes count negative
    }
    rural = woodArea > 0.3 * (TX1 - TX0) * (TZ1 - TZ0);
  }

  // ------------------------------------------------------------------ transportation
  var tf = feats('transportation'), lines = [], roads = [], areas = [], platforms = [];
  for (fi = 0; fi < tf.length; fi++) {
    f = tf[fi];
    var p = f.props;
    if (f.type === 3) {
      var kind = p['class'] === 'bridge' ? 'bridge' : p['class'] === 'pier' ? 'pier' : p.subclass === 'platform' ? 'platform' : 'pedestrian';
      if (p.brunnel === 'tunnel' || +p.layer < 0 || p.indoor) continue;
      for (j = 0; j < f.geom.length; j++) {
        var aw = toWorld(f.geom[j], true);
        if (aw.length < 6 || ringArea(aw, aw.length >> 1) <= 2) continue;
        if (kind === 'platform') platforms.push(aw);
        if (kind === 'platform' && +p.layer > 0) continue; // elevated platforms sit above the flat ground plane
        areas.push({ ring: aw, kind: kind });
      }
      continue;
    }
    if (f.type !== 2) continue;
    var rc = classifyRoad(p, rural);
    var nr = [], courses = [];                     // (numbers of its lines among all of them; their courses)
    for (j = 0; j < f.geom.length; j++) {
      var kl = toWorld(f.geom[j], false);
      if (kl.length < 4) continue;
      if (+p.oneway === -1) { var kr = []; for (k = kl.length - 2; k >= 0; k -= 2) kr.push(kl[k], kl[k + 1]); kl = kr; }
      courses[j] = kl;
      if (!known) continue;
      lines.push({ pts: kl, 'class': p['class'], subclass: p.subclass, brunnel: p.brunnel, layer: p.layer, oneway: +p.oneway === 1 || +p.oneway === -1 ? 1 : 0, ramp: p.ramp });
      nr[j] = lines.length - 1;
    }
    if (!rc) continue;
    var layer = +p.layer || 0, bridge = p.brunnel === 'bridge', tunnel = p.brunnel === 'tunnel';
    if (rc.cls === 'path' && (layer < 0 || p.indoor)) tunnel = true;
    if ((rc.cls === 'rail' || rc.cls === 'transit') && layer < 0) tunnel = true;
    var oneway = +p.oneway === 1 || +p.oneway === -1;
    for (j = 0; j < f.geom.length; j++) {
      var lw = courses[j];
      if (!lw) continue;
      var ci = CLSI[rc.cls];
      roads.push(new Road({
        pts: lw, n: lw.length >> 1, cum: null, cls: rc.cls, ci: ci, sub: rc.sub, width: rc.width, hw: rc.width / 2,
        sw: tunnel ? 0 : rc.sidewalk, swSide: rc.swSide, bridge: bridge, tunnel: tunnel, oneway: oneway, layer: layer,
        name: null, ys: null, elevated: ci === 0 && bridge, surf: p.surface === 'unpaved' ? 16 : p.surface === 'paved' ? 32 : 0,
        veh: ci <= 5 && !tunnel && !(ci === 0 && bridge), cutL: null, cutR: null,
        line: known ? nr[j] : -1, sw0: rc.sidewalk, prof: null, kind: -1        // (prof: its measured heights { s, y } along it, kind: what the data says it is; js/waysplit.js)
      }));
    }
  }
  if (known) roads = self.TWWays.byData(known, lines, roads, { cumLen: cumLen, sliceLine: sliceLine, copy: copyRoad, box: [TX0, TZ0, TX1, TZ1] });
  // Platforms of underground stations are often mapped without a layer. One that lies along a track in a tunnel, with none
  // on the surface beside it, belongs to that station and not on the street above it.
  if (platforms.length) (function () {
    var up = new SegGrid(16), down = new SegGrid(16), i;
    for (i = 0; i < roads.length; i++) if (roads[i].ci >= 8) (roads[i].tunnel ? down : up).addRoad(roads[i], i);
    if (!down.n) return;
    // share of an outline that has a track of grid g beside it (one that leads across the platform is on another level)
    function beside(g, r) {
      var m = r.length >> 1, all = 0, by = 0, x, z, hit, B = bbox(r, m, [0, 0, 0, 0]), S = g.s, across = {};
      g.each(B[0], B[1], B[2], B[3], function (o) {
        var ex = S[o + 2] - S[o], ez = S[o + 3] - S[o + 1], q = Math.ceil(Math.hypot(ex, ez) / 2);
        for (var j = 0; j <= q && !across[S[o + 4]]; j++) if (pointInRing(r, m, S[o] + ex * j / q, S[o + 1] + ez * j / q)) across[S[o + 4]] = true;
      });
      function near(o) { if (!hit && !across[S[o + 4]] && segDist(x, z, S[o], S[o + 1], S[o + 2], S[o + 3]) < 4) hit = true; }
      for (var k = 0; k < m; k++) {
        var n = (k + 1) % m, dx = r[n * 2] - r[k * 2], dz = r[n * 2 + 1] - r[k * 2 + 1], c = Math.max(1, Math.ceil(Math.hypot(dx, dz) / 4));
        for (var j = 0; j < c; j++) {
          x = r[k * 2] + dx * (j + 0.5) / c; z = r[k * 2 + 1] + dz * (j + 0.5) / c; hit = false;
          g.each(x - 4, z - 4, x + 4, z + 4, near);
          all++; if (hit) by++;
        }
      }
      return by / all;
    }
    platforms = platforms.filter(function (r) { return beside(down, r) < 0.4 || beside(up, r) > 0.2; });
    areas = areas.filter(function (a) { return a.kind !== 'platform' || platforms.indexOf(a.ring) >= 0; });
  })();
  // elevated motorway polylines get vertices every ≤12 m so decks can follow a height profile
  for (i = 0; i < roads.length; i++) {
    var er = roads[i];
    if (!er.elevated) continue;
    var dn = [er.pts[0], er.pts[1]];
    for (j = 1; j < er.n; j++) {
      var x0 = er.pts[j * 2 - 2], z0 = er.pts[j * 2 - 1], x1 = er.pts[j * 2], z1 = er.pts[j * 2 + 1];
      var sl = Math.sqrt((x1 - x0) * (x1 - x0) + (z1 - z0) * (z1 - z0)), parts = Math.ceil(sl / 12);
      for (k = 1; k <= parts; k++) dn.push(x0 + (x1 - x0) * k / parts, z0 + (z1 - z0) * k / parts);
    }
    er.pts = dn; er.n = dn.length >> 1;
  }
  for (i = 0; i < roads.length; i++) roads[i].cum = cumLen(roads[i].pts, roads[i].n);

  // ---- divided roads: OSM maps each direction as its own one-way line. Widen each half so the two
  //      carriageways meet at the median (the twin runs on the right-hand side under left-hand traffic), but to no
  //      more than four lanes (three on a prefectural road): halves further apart than that have a real median
  //      between them (planting, a fence, the piers of an expressway), and it stays open. Nor beyond the middle between it and
  //      another carriageway of its own direction (a ramp, a frontage road), which has its own width and often its own height.
  (function () {
    var G = 32, grid = new Map(), segs = [];
    function eligible(R) { return R.oneway && R.ci >= 1 && R.ci <= 3 && !R.tunnel && R.sub !== 'alley'; }
    for (var r = 0; r < roads.length; r++) {
      var R = roads[r];
      if (!eligible(R)) continue;
      for (var s = 0; s < R.n - 1; s++) {
        var ax = R.pts[s * 2], az = R.pts[s * 2 + 1], bx = R.pts[s * 2 + 2], bz = R.pts[s * 2 + 3], id = segs.length / 5;
        segs.push(ax, az, bx, bz, r);
        var gx0 = Math.floor(Math.min(ax, bx) / G), gx1 = Math.floor(Math.max(ax, bx) / G), gz0 = Math.floor(Math.min(az, bz) / G), gz1 = Math.floor(Math.max(az, bz) / G);
        for (var gx = gx0; gx <= gx1; gx++) for (var gz = gz0; gz <= gz1; gz++) {
          var key = gx * 100003 + gz, l = grid.get(key);
          if (!l) grid.set(key, l = []);
          l.push(id);
        }
      }
    }
    if (!segs.length) return;
    var widths = [];
    for (r = 0; r < roads.length; r++) {
      var R2 = roads[r];
      if (!eligible(R2) || R2.cum[R2.n - 1] < 12) continue;
      var L = R2.cum[R2.n - 1], found = [], most = Infinity;
      for (var q = 1; q <= 3; q++) {
        var p = pointAt(R2.pts, R2.cum, R2.n, L * q / 4), px = p[0], pz = p[1];
        var p2 = pointAt(R2.pts, R2.cum, R2.n, Math.min(L, L * q / 4 + 2)), ux = p2[0] - px, uz = p2[1] - pz, ul = Math.sqrt(ux * ux + uz * uz);
        if (ul < 0.01) continue;
        ux /= ul; uz /= ul;
        var best = 30 * WS, gxc = Math.floor(px / G), gzc = Math.floor(pz / G);
        for (var ox = -1; ox <= 1; ox++) for (var oz = -1; oz <= 1; oz++) {
          var l2 = grid.get((gxc + ox) * 100003 + gzc + oz);
          if (!l2) continue;
          for (var k = 0; k < l2.length; k++) {
            var o = l2[k] * 5;
            if (segs[o + 4] === r) continue;
            var sx = segs[o], sz = segs[o + 1], ex = segs[o + 2] - sx, ez = segs[o + 3] - sz, el = Math.sqrt(ex * ex + ez * ez);
            var along = el < 0.01 ? 0 : (ex * ux + ez * uz) / el;
            if (Math.abs(along) < 0.75) continue;
            var t = ((px - sx) * ex + (pz - sz) * ez) / (el * el); t = t < 0 ? 0 : t > 1 ? 1 : t;
            var dx = sx + ex * t - px, dz = sz + ez * t - pz, d = Math.sqrt(dx * dx + dz * dz);
            if (d < 3 * WS || dx * -uz + dz * ux < d * 0.8) continue;                   // must lie to the right
            if (along > 0) { if (along > 0.95) most = Math.min(most, 2 * d - roads[segs[o + 4]].width); }
            else if (d < best) best = d;
          }
        }
        if (best < 30 * WS) found.push(best);
      }
      if (found.length >= 2) { found.sort(function (a, b) { return a - b; }); widths.push(r, Math.min(HALFMAX[R2.ci], Math.max(ONEW[R2.ci], Math.min(most, found[found.length >> 1] + 0.2)))); }
    }
    for (var w = 0; w < widths.length; w += 2) { roads[widths[w]].width = widths[w + 1]; roads[widths[w]].hw = widths[w + 1] / 2; }
  })();

  // ---- blocks. The tiles merge a street into long lines, but the width of a street is a property of each block.
  //      Vehicle roads are cut where another road meets them, so that every block gets its own corridor below and
  //      every arm of a junction ends at that junction.
  (function () {
    var H = roadHits(), cuts = {}, out = [], q;
    for (q = 0; q < H.f.length; q++) (cuts[H.f[q]] || (cuts[H.f[q]] = [])).push(H.s[q]);
    for (var a = 0; a < roads.length; a++) {
      var R = roads[a], c = cuts[a];
      if (!c) { out.push(R); continue; }
      var L = R.cum[R.n - 1], at = [0];
      c.sort(function (x, y) { return x - y; });
      for (q = 0; q < c.length; q++) if (c[q] > at[at.length - 1] + 4 && c[q] < L - 4) at.push(c[q]);
      if (at.length === 1) { out.push(R); continue; }
      at.push(L);
      for (q = 0; q < at.length - 1; q++) {
        var P = new Road(R), pts = sliceLine(R.pts, R.cum, R.n, at[q], at[q + 1]);
        P.pts = pts; P.n = pts.length >> 1; P.cum = cumLen(pts, P.n);
        if (R.prof) P.prof = self.TWWays.slice(R.prof, at[q], at[q + 1]);
        if (R.deep) P.deep = self.TWWays.slice(R.deep, at[q], at[q + 1]);
        out.push(P);
      }
    }
    roads = out;
  })();

  // ---- decks. A bridge, and any other way where it crosses open water (a culvert, a pier, a gap in the data), is not laid on
  //      the ground but spans what lies below it. Those ways are cut out here: a bridge as it is mapped, another way from just
  //      before the bank to just behind the next one. The pieces and the points where they end or join make a graph; its
  //      heights need the elevation data and are found later (js/water.js).
  //      deck: 1 bridge, 2 other way over water. A node is an ANCHOR (one piece ends there: on the ground), FREE (pieces
  //      join in mid-air) or on the BORDER of the tile (the next tile has the rest).
  var decks = [], dnodes = [];
  (function () {
    var out = [], a, q, k, WETMIN = 0.6, BANK = 2, JOIN = 6;
    function num(x, y) { return x - y; }
    function part(R, s0, s1) {
      var P = new Road(R), pts = sliceLine(R.pts, R.cum, R.n, s0, s1);
      P.pts = pts; P.n = pts.length >> 1; P.cum = cumLen(pts, P.n);
      if (R.prof) P.prof = self.TWWays.slice(R.prof, s0, s1);
      if (R.deep) P.deep = self.TWWays.slice(R.deep, s0, s1);
      return P;
    }
    // stretches [s0, s1, …] of a line over open water, as arc lengths cum
    function wetOf(pts, n, cum) {
      var dry = dryRuns(pts, n, cum), L = cum[n - 1], runs = [], pos = 0;
      for (var i = 0; i < dry.length; i += 2) { if (dry[i] > pos + 0.02) runs.push(pos, dry[i]); pos = dry[i + 1]; }
      if (pos < L - 0.02) runs.push(pos, L);
      return runs;
    }
    // … of a way. Where it crosses the water at an angle one of its edges gets there before the middle does: those stretches
    // are grown to where both edges of its strip are on land again
    function wetRuns(R) {
      var h = R.hw + (R.ci <= 6 && R.sw > 0 ? R.sw : 0), L = R.cum[R.n - 1];
      bbox(R.pts, R.n, BB);
      if (BB[2] < WBB[0] || BB[0] > WBB[2] || BB[3] < WBB[1] || BB[1] > WBB[3]) return [];
      var runs = wetOf(R.pts, R.n, R.cum);
      if (!runs.length || h < 0.8) return runs;
      for (var k = 0; k < 2; k++) {
        var e = wetOf(edgeLine(R, (k ? -1 : 1) * (h - 0.1)), R.n, R.cum);
        for (var i = 0; i < runs.length; i += 2) for (var j = 0; j < e.length; j += 2) {
          if (e[j + 1] < runs[i] || e[j] > runs[i + 1]) continue;
          runs[i] = Math.min(runs[i], Math.max(e[j], runs[i] - 2.5 * h)); runs[i + 1] = Math.max(runs[i + 1], Math.min(e[j + 1], runs[i + 1] + 2.5 * h));
        }
      }
      var out = [Math.max(0, runs[0]), Math.min(L, runs[1])];
      for (i = 2; i < runs.length; i += 2) if (runs[i] <= out[out.length - 1]) out[out.length - 1] = Math.max(out[out.length - 1], Math.min(L, runs[i + 1])); else out.push(runs[i], Math.min(L, runs[i + 1]));
      return out;
    }
    // the edge of a way's strip d to the left of its line, point by point
    function edgeLine(R, d) {
      var p = R.pts, n = R.n, o = new Float64Array(n * 2);
      for (var i = 0; i < n; i++) {
        var a = i > 0 ? i - 1 : i, b = i < n - 1 ? i + 1 : i, ax = p[i * 2] - p[a * 2], az = p[i * 2 + 1] - p[a * 2 + 1], bx = p[b * 2] - p[i * 2], bz = p[b * 2 + 1] - p[i * 2 + 1];
        var la = Math.sqrt(ax * ax + az * az), lb = Math.sqrt(bx * bx + bz * bz);
        if (la > 1e-6) { ax /= la; az /= la; } else { ax = bx / (lb || 1); az = bz / (lb || 1); }
        if (lb > 1e-6) { bx /= lb; bz /= lb; } else { bx = ax; bz = az; }
        var mx = az + bz, mz = -(ax + bx), ml = Math.sqrt(mx * mx + mz * mz) || 1, f = d / Math.max(0.6, (mx * az - mz * ax) / ml) / ml;
        o[i * 2] = p[i * 2] + mx * f; o[i * 2 + 1] = p[i * 2 + 1] + mz * f;
      }
      return o;
    }
    // … and where it crosses the border of the tile: the neighbour draws what lies beyond
    function borderCuts(R) {
      var c = [];
      for (var i = 0; i < R.n - 1; i++) for (var e = 0; e < 4; e++) {
        var o = e < 2 ? 0 : 1, v = e === 0 ? TX0 : e === 1 ? TX1 : e === 2 ? TZ0 : TZ1, p = R.pts[i * 2 + o], n = R.pts[i * 2 + 2 + o];
        if ((p < v) === (n < v)) continue;
        c.push(R.cum[i] + (v - p) / (n - p) * (R.cum[i + 1] - R.cum[i]));
      }
      return c.sort(num);
    }
    // the ends of the bridges as they are mapped: some lie a hand's breadth before the bank
    var ends = new Set(), R;
    for (a = 0; a < roads.length; a++) if ((R = roads[a]).bridge && !R.tunnel) { ends.add(key(R.pts[0], R.pts[1])); ends.add(key(R.pts[R.n * 2 - 2], R.pts[R.n * 2 - 1])); }
    for (a = 0; a < roads.length; a++) {
      R = roads[a]; var L = R.cum[R.n - 1];
      R.deck = 0; R.di = -1; R.wet = null; R.ends = null;
      if (R.tunnel || R.sub === 'platform' || L < 0.05) { out.push(R); continue; }
      var wet = wetRuns(R), iv = [];
      if (R.bridge) iv.push(0, L);
      else {
        for (q = 0; q < wet.length; q += 2) {
          if (wet[q + 1] - wet[q] < WETMIN && !((wet[q] < 0.02 && ends.has(key(R.pts[0], R.pts[1]))) || (wet[q + 1] > L - 0.02 && ends.has(key(R.pts[R.n * 2 - 2], R.pts[R.n * 2 - 1]))))) continue;
          var s0 = Math.max(0, wet[q] - BANK), s1 = Math.min(L, wet[q + 1] + BANK);
          if (s0 < 1.5) s0 = 0;
          if (s1 > L - 1.5) s1 = L;
          if (iv.length && s0 - iv[iv.length - 1] < JOIN) iv[iv.length - 1] = s1; else iv.push(s0, s1);
        }
        if (!iv.length) { out.push(R); continue; }
      }
      var pos = 0, prev = null, made = [];
      for (q = 0; q < iv.length; q += 2) {
        if (iv[q] > pos + 1e-6) { prev = part(R, pos, iv[q]); prev.deck = 0; out.push(prev); if (made.length) made[made.length - 1].ends[1] = prev; }
        var bc = borderCuts(R), at = [iv[q]];
        for (k = 0; k < bc.length; k++) if (bc[k] > at[at.length - 1] + 1e-6 && bc[k] < iv[q + 1] - 1e-6) at.push(bc[k]);
        at.push(iv[q + 1]);
        for (k = 0; k < at.length - 1; k++) {
          var P = at.length === 2 && iv[q] === 0 && iv[q + 1] === L ? R : part(R, at[k], at[k + 1]), w = [];
          P.deck = R.bridge ? 1 : 2; P.ends = [k ? null : prev, null];
          for (var e = 0; e < wet.length; e += 2) if (wet[e + 1] > at[k] + 0.02 && wet[e] < at[k + 1] - 0.02) w.push(Math.max(0, wet[e] - at[k]), Math.min(at[k + 1], wet[e + 1]) - at[k]);
          P.wet = w;
          out.push(P); made.push(P);
        }
        pos = iv[q + 1]; prev = null;
      }
      if (pos < L - 1e-6) { prev = part(R, pos, L); prev.deck = 0; out.push(prev); if (made.length) made[made.length - 1].ends[1] = prev; }
    }
    roads = out;
    // the graph
    var ids = new Map(), up = [], some = new Uint8Array(4096);      // some: may there be a node in a square of 2 m (its place mod 64)?
    function key(x, z) { return Math.round(x * 20) * 1e8 + Math.round(z * 20); }
    function find(n) { while (up[n] !== n) n = up[n] = up[up[n]]; return n; }
    function node(x, z) {
      var kx = Math.round(x * 20), kz = Math.round(z * 20);
      for (var ox = -1; ox <= 1; ox++) for (var oz = -1; oz <= 1; oz++) {
        var id = ids.get((kx + ox) * 1e8 + kz + oz);
        if (id !== undefined && Math.abs(dnodes[id].x - x) < 0.06 && Math.abs(dnodes[id].z - z) < 0.06) return id;
      }
      id = dnodes.length;
      var E = 1e-3, border = Math.abs(x - TX0) < E || Math.abs(x - TX1) < E || Math.abs(z - TZ0) < E || Math.abs(z - TZ1) < E;
      dnodes.push({ x: x, z: z, deg: 0, border: border, land: 0, comp: 0 }); up.push(id);
      ids.set(key(x, z), id);
      for (ox = -1; ox <= 1; ox += 2) for (oz = -1; oz <= 1; oz += 2) some[(Math.floor((x + ox * 0.2) / 2) & 63) * 64 + (Math.floor((z + oz * 0.2) / 2) & 63)] = 1;
      return id;
    }
    for (a = 0; a < roads.length; a++) {
      R = roads[a];
      if (!R.deck) continue;
      var m = pointAt(R.pts, R.cum, R.n, R.cum[R.n - 1] / 2);
      if (!inTile(m[0], m[1])) continue;
      R.di = decks.length; decks.push(R);
      R.na = node(R.pts[0], R.pts[1]); R.nb = node(R.pts[R.n * 2 - 2], R.pts[R.n * 2 - 1]);
      dnodes[R.na].deg++; dnodes[R.nb].deg++;
      up[find(R.na)] = find(R.nb);
    }
    if (!decks.length) return;
    // ways on the ground that meet a node (an end or a vertex of theirs lies on it)
    for (a = 0; a < roads.length; a++) {
      R = roads[a];
      if (R.deck || R.tunnel || R.elevated) continue;
      for (q = 0; q < R.n; q++) {
        if (!some[(Math.floor(R.pts[q * 2] / 2) & 63) * 64 + (Math.floor(R.pts[q * 2 + 1] / 2) & 63)]) continue;
        var kx = Math.round(R.pts[q * 2] * 20), kz = Math.round(R.pts[q * 2 + 1] * 20);
        for (var ox = -1; ox <= 1; ox++) for (var oz = -1; oz <= 1; oz++) {
          var id = ids.get((kx + ox) * 1e8 + kz + oz);
          if (id === undefined) continue;
          if (R.sub !== 'steps') dnodes[id].land |= 1; else dnodes[id].land |= 2;
          if (R.sub !== 'steps' && (q === 0 || q === R.n - 1)) (dnodes[id].ways || (dnodes[id].ways = [])).push(R, q ? 1 : 0);
          if (q === 0) R.deckAt0 = true;
          if (q === R.n - 1) R.deckAt1 = true;
        }
      }
    }
    for (a = 0; a < dnodes.length; a++) dnodes[a].comp = find(a);
    // the way that leads up to the end of a bridge: points on it every 4 m, up to 24 m back
    var tips = null, AS = 4, AN = 6;
    function leave(R, e) { var i = e ? R.n - 1 : 0, j = e ? R.n - 2 : 1, x = R.pts[j * 2] - R.pts[i * 2], z = R.pts[j * 2 + 1] - R.pts[i * 2 + 1], l = Math.sqrt(x * x + z * z) || 1; return [x / l, z / l]; }
    function onward(l, dx, dz, not) {              // the way out of l that goes most nearly in direction (dx, dz)
      var best = 0.5, out = null;
      for (var i = 0; l && i < l.length; i += 2) { if (l[i] === not) continue; var v = leave(l[i], l[i + 1]), s = v[0] * dx + v[1] * dz; if (s > best) { best = s; out = [l[i], l[i + 1]]; } }
      return out;
    }
    for (a = 0; a < decks.length; a++) for (k = 0; k < 2; k++) {
      var D0 = decks[a], nd = dnodes[k ? D0.nb : D0.na];
      if (nd.deg !== 1 || nd.border || !nd.ways || D0.ci > 7) continue;
      var v0 = leave(D0, k), w0 = onward(nd.ways, -v0[0], -v0[1], null), ap = [], base = 0;
      for (var guard = 0; w0 && ap.length < AN * 2 && guard < 8; guard++) {
        var W = w0[0], WL = W.cum[W.n - 1];
        while (ap.length < AN * 2 && (ap.length / 2 + 1) * AS - base <= WL) { var s1 = (ap.length / 2 + 1) * AS - base, pt = pointAt(W.pts, W.cum, W.n, w0[1] ? WL - s1 : s1); ap.push(pt[0], pt[1]); }
        if (ap.length >= AN * 2) break;
        base += WL;
        if (!tips) {
          tips = new Map();
          for (q = 0; q < roads.length; q++) {
            R = roads[q];
            if (R.deck || R.tunnel || R.elevated || R.sub === 'steps' || R.ci > 7) continue;
            for (e = 0; e < 2; e++) { var tk = key(R.pts[e ? R.n * 2 - 2 : 0], R.pts[e ? R.n * 2 - 1 : 1]), tl = tips.get(tk); if (tl) tl.push(R, e); else tips.set(tk, [R, e]); }
          }
        }
        var ei = w0[1] ? 0 : W.n - 1, ve = leave(W, w0[1] ? 0 : 1);
        w0 = onward(tips.get(key(W.pts[ei * 2], W.pts[ei * 2 + 1])), -ve[0], -ve[1], W);
      }
      nd.lead = ap;
    }
    // where ways on the ground pass under (or, today, across) a deck: arc lengths along the deck
    var dg = new SegGrid(24);
    for (a = 0; a < decks.length; a++) dg.addRoad(decks[a], a);
    for (a = 0; a < roads.length; a++) {
      R = roads[a];
      if (R.deck || R.tunnel || R.elevated || R.sub === 'steps') continue;
      for (q = 0; q < R.n - 1; q++) {
        var x0 = R.pts[q * 2], z0 = R.pts[q * 2 + 1], x1 = R.pts[q * 2 + 2], z1 = R.pts[q * 2 + 3];
        dg.each(Math.min(x0, x1), Math.min(z0, z1), Math.max(x0, x1), Math.max(z0, z1), function (o) {
          var S = dg.s, D = decks[S[o + 4]], t = segHit(S[o], S[o + 1], S[o + 2], S[o + 3], x0, z0, x1, z1);
          if (t < 0) return;
          var j = 0;
          while (j < D.n - 1 && !(D.pts[j * 2] === S[o] && D.pts[j * 2 + 1] === S[o + 1] && D.pts[j * 2 + 2] === S[o + 2] && D.pts[j * 2 + 3] === S[o + 3])) j++;
          var at = D.cum[j] + t * (D.cum[j + 1] - D.cum[j]);
          if (at > 1 && at < D.cum[D.n - 1] - 1) (D.over || (D.over = [])).push(at);
        });
      }
    }
  })();

  // ---- shelters. A footprint without a mapped height, no wider than a platform, whose centre lies on one, or whose outline
  //      runs for the most part (60 %) right beside surface tracks (3.4 m from their centre: nothing but a platform is that
  //      near), is the roof of a platform (a tram stop, a station the real models do not have), not a house: a thin roof on
  //      posts, 2.9 to 3.2 m over the ground, or 4.7 to 5.1 m where it reaches over the cars (js/meshers.js draws the
  //      posts). It is no frontage. So is a narrow one (up to about 3.5 m, longer than twice its width, 8 to 60 m²) with its
  //      centre or a corner on the pedestrian area of a square: the shelter of a bus stop (赤羽).
  (function () {
    var L = roads.filter(function (r) { return r.sub === 'platform' && !r.tunnel; }), a, i, k, any = false;
    var T = new SegGrid(16), S, nT = 0, x, z, d;
    for (i = 0; i < roads.length; i++) if (roads[i].ci >= 8 && !roads[i].tunnel && roads[i].sub !== 'platform' && !(roads[i].layer > 0)) { T.addRoad(roads[i], i); nT++; }
    S = T.s;
    var squares = areas.filter(function (q) { return q.kind === 'pedestrian'; });
    if (!platforms.length && !L.length && !nT && !squares.length) return;
    function dist(o) { d = Math.min(d, segDist(x, z, S[o], S[o + 1], S[o + 2], S[o + 3])); }
    // [share of an outline within 3.4 m of a track, the nearest it comes to one]
    function beside(r) {
      var m = r.length >> 1, all = 0, by = 0, mn = 9;
      for (k = 0; k < m; k++) {
        var n = (k + 1) % m, dx = r[n * 2] - r[k * 2], dz = r[n * 2 + 1] - r[k * 2 + 1], c = Math.max(1, Math.ceil(Math.hypot(dx, dz) / 3)), w = Math.hypot(dx, dz) / c;
        for (i = 0; i < c; i++) { x = r[k * 2] + dx * (i + 0.5) / c; z = r[k * 2 + 1] + dz * (i + 0.5) / c; d = 9; T.each(x - 4, z - 4, x + 4, z + 4, dist); all += w; if (d < 3.4 * WS) by += w; if (d < mn) mn = d; }
      }
      return [by / (all || 1), mn];
    }
    function onPlatform(x, z) {
      for (i = 0; i < platforms.length; i++) if (pointInRing(platforms[i], platforms[i].length >> 1, x, z)) return true;
      for (i = 0; i < L.length; i++) for (k = 0; k + 1 < L[i].n; k++) if (segDist(x, z, L[i].pts[k * 2], L[i].pts[k * 2 + 1], L[i].pts[k * 2 + 2], L[i].pts[k * 2 + 3]) < Math.max(1.5, L[i].hw) * WS) return true;
      return false;
    }
    function busStop(B) {
      var w = meanWidth(B.src) / WS, m2 = B.src.a / WS / WS, r = B.src.o;
      if (w > 2.6 || m2 < 8 || m2 > 60 || m2 < 4.65 * w * w) return false;
      for (i = 0; i < squares.length; i++) for (k = -2; k < r.length; k += 2) if (pointInRing(squares[i].ring, squares[i].ring.length >> 1, k < 0 ? B.cx : r[k], k < 0 ? B.cz : r[k + 1])) return true;
      return false;
    }
    for (a = 0; a < blds.length; a++) {
      var B = blds[a];
      if (B.est !== 1 || B.minH > 0 || meanWidth(B.src) > 12 * WS) continue;
      var b = bbox(B.src.o, B.src.o.length >> 1, BB), near = T.any(b[0] - 5, b[1] - 5, b[2] + 5, b[3] + 5) ? beside(B.src.o) : [0, 9];
      if (near[0] < 0.6 && !onPlatform(B.cx, B.cz) && !busStop(B)) continue;
      if (near[1] < 1.9 * WS) { B.minH = 4.7; B.h = 5.1; } else { B.minH = 2.9; B.h = 3.2; }
      B.guess = false;
      if (B.src.f >= 0 && fronts[B.src.f]) { fronts[B.src.f] = null; any = true; }
    }
    if (!any) return;
    var nf = [], na = [], to = [];
    for (a = 0; a < fronts.length; a++) if (fronts[a]) { to[a] = nf.length; nf.push(fronts[a]); na.push(frontArea[a]); }
    for (a = strips.length - 1; a >= 0; a--) if (to[strips[a].f] === undefined) strips.splice(a, 1); else strips[a].f = to[strips[a].f];
    fronts = nf; frontArea = na;
  })();

  // ---- structures over a street. A footprint no wider than a wall (a strip of 1.5 m at most) that lies right across
  //      the centre line of a street is a signal gantry, a gate arch or a deck mapped without its height (the ring
  //      over the crossing in 西新宿六丁目, the arch of 歌舞伎町一番街): the street runs below it. It is not a frontage
  //      and does not stand on the ground, so it is raised to the headroom every carriageway keeps (4.5 m) instead
  //      of narrowing the street and walling it in. Its real height is not in the map: the 1 m band is an estimate.
  (function () {
    if (!strips.length) return;
    var G = 32, grid = new Map(), cut = new Uint8Array(strips.length), stamp = new Int32Array(strips.length), sid = 0, a, q, gx, gz, l, any = false;
    for (a = 0; a < strips.length; a++) {
      bbox(strips[a].o, strips[a].o.length >> 1, BB);
      for (gx = Math.floor(BB[0] / G); gx <= Math.floor(BB[2] / G); gx++) for (gz = Math.floor(BB[1] / G); gz <= Math.floor(BB[3] / G); gz++) {
        var key = gx * 100003 + gz;
        l = grid.get(key);
        if (!l) grid.set(key, l = []);
        l.push(a);
      }
    }
    for (var r = 0; r < roads.length; r++) {
      var R = roads[r];
      if (R.ci > 6 || (R.ci === 6 && R.sub !== 'alley') || R.tunnel || R.bridge || R.elevated || R.layer > 0) continue;
      for (q = 0; q < R.n - 1; q++) {
        var ax = R.pts[q * 2], az = R.pts[q * 2 + 1], bx = R.pts[q * 2 + 2], bz = R.pts[q * 2 + 3], ex = bx - ax, ez = bz - az;
        sid++;
        for (gx = Math.floor(Math.min(ax, bx) / G); gx <= Math.floor(Math.max(ax, bx) / G); gx++) for (gz = Math.floor(Math.min(az, bz) / G); gz <= Math.floor(Math.max(az, bz) / G); gz++) {
          l = grid.get(gx * 100003 + gz);
          if (!l) continue;
          for (var i = 0; i < l.length; i++) {
            a = l[i];
            if (cut[a] >= 2 || stamp[a] === sid) continue;
            stamp[a] = sid;
            // crossings of the centre line with the outline: in and out again makes two
            var ring = strips[a].o, n = ring.length >> 1;
            for (var k = 0, j = n - 1; k < n && cut[a] < 2; j = k++) {
              var px = ring[j * 2], pz = ring[j * 2 + 1], fx = ring[k * 2] - px, fz = ring[k * 2 + 1] - pz;
              var d1 = ex * (pz - az) - ez * (px - ax), d2 = ex * (pz + fz - az) - ez * (px + fx - ax);
              if ((d1 > 0) === (d2 > 0)) continue;
              var d3 = fx * (az - pz) - fz * (ax - px), d4 = fx * (bz - pz) - fz * (bx - px);
              if ((d3 > 0) !== (d4 > 0)) cut[a]++;
            }
          }
        }
      }
    }
    for (a = 0; a < strips.length; a++) if (cut[a] >= 2) { strips[a].over = true; fronts[strips[a].f] = null; any = true; }
    if (!any) return;
    var nf = [], na = [], up = Math.max(2.7, 4.5 * HF);
    for (a = 0; a < fronts.length; a++) if (fronts[a]) { nf.push(fronts[a]); na.push(frontArea[a]); }
    fronts = nf; frontArea = na;
    for (a = 0; a < blds.length; a++) {
      var B = blds[a];
      if (B.src.over) { B.minH = up; B.h = B.est ? up + 1 : Math.max(B.h, up + 1); }
    }
  })();

  // ---- corridors versus real frontages. Buildings stand at their real positions and none stands in a street, so the
  //      nearest frontage on either side bounds the road reserve of a block. Where that is closer than the nominal
  //      cross-section of the class, the sidewalks give way first, then the carriageway (down to two plain lanes),
  //      then the sidewalks go and the carriageway runs from wall to wall. A street is never drawn wider than its
  //      class and no footprint is moved for it. Pedestrian streets are paved from shop front to shop front, so
  //      they take the measured width instead.
  //      Small free-standing structures (subway entrances, police boxes, kiosks: under 30 m², nothing within 1.5 m)
  //      stand on the sidewalk in front of the building line. They are not the building line: the sidewalk runs past
  //      them, and only the carriageway keeps clear of them. Where the frontages leave a half of a divided road less
  //      room than its share up to the median, the half is narrowed and a paved median remains between the two.
  //      The water's edge bounds a street like a frontage, except right before a bridge, where the bank runs across.
  (function () {
    if (!fronts.length && !shoreGrid.n) return;
    var G = 16, grid = new Squares(G, BOX), fgrid = null, bgrid = new Squares(G, BOX), FB = new Float64Array(fronts.length * 4), W, Wr, wn = 0, a, q, gx, gz, e;
    for (a = 0; a < fronts.length; a++) wn += fronts[a].length >> 1;
    W = new Float64Array(wn * 4); Wr = new Int32Array(wn); wn = 0;
    for (a = 0; a < fronts.length; a++) {
      var ring = fronts[a], n = ring.length >> 1;
      bbox(ring, n, BB);
      bgrid.span(BB[0], BB[1], BB[2], BB[3], a); FB.set(BB, a * 4);
      for (q = 0; q < n; q++) {
        var ax = ring[q * 2], az = ring[q * 2 + 1], k2 = (q + 1) % n, bx = ring[k2 * 2], bz = ring[k2 * 2 + 1], id = wn * 4;
        W[id] = ax; W[id + 1] = az; W[id + 2] = bx; W[id + 3] = bz; Wr[wn++] = a;
        grid.span(ax, az, bx, bz, id);
      }
    }
    // free-standing small structures: no wall of another footprint within 1.5 m of their outline, and not inside one
    var FREE = 1.5, free = new Uint8Array(fronts.length), nfree = 0;
    function lonely(a, x, z) {
      for (var gx = Math.floor((x - FREE) / G); gx <= Math.floor((x + FREE) / G); gx++) for (var gz = Math.floor((z - FREE) / G); gz <= Math.floor((z + FREE) / G); gz++) {
        for (var i = grid.first(gx, gz); i >= 0; i = grid.next[i]) {
          var o = grid.what[i];
          if (Wr[o >> 2] === a) continue;
          var ex = W[o + 2] - W[o], ez = W[o + 3] - W[o + 1], l2 = ex * ex + ez * ez, t = l2 > 0 ? ((x - W[o]) * ex + (z - W[o + 1]) * ez) / l2 : 0;
          t = t < 0 ? 0 : t > 1 ? 1 : t;
          var dx = W[o] + ex * t - x, dz = W[o + 1] + ez * t - z;
          if (dx * dx + dz * dz < FREE * FREE) return false;
        }
      }
      return !indoors(x, z, a);
    }
    for (a = 0; a < fronts.length; a++) {
      if (frontArea[a] >= 30) continue;
      ring = fronts[a]; n = ring.length >> 1;
      var alone = true;
      for (q = 0; q < n && alone; q++) {
        k2 = (q + 1) % n;
        alone = lonely(a, ring[q * 2], ring[q * 2 + 1]) && lonely(a, (ring[q * 2] + ring[k2 * 2]) / 2, (ring[q * 2 + 1] + ring[k2 * 2 + 1]) / 2);
      }
      if (alone) { free[a] = 1; nfree++; }
    }
    if (nfree) {              // their walls move to a grid of their own
      grid = new Squares(G, BOX); fgrid = new Squares(G, BOX);
      for (a = 0; a < Wr.length; a++) (free[Wr[a]] ? fgrid : grid).span(W[a * 4], W[a * 4 + 1], W[a * 4 + 2], W[a * 4 + 3], a * 4);
    }
    // is a place inside a house (not number but)?
    function indoors(x, z, but) {
      for (var i = bgrid.first(Math.floor(x / G), Math.floor(z / G)); i >= 0; i = bgrid.next[i]) {
        var b = bgrid.what[i], o = b * 4;
        if (x >= FB[o] && x <= FB[o + 2] && z >= FB[o + 1] && z <= FB[o + 3] && b !== but && pointInRing(fronts[b], fronts[b].length >> 1, x, z)) return true;
      }
      return false;
    }
    // distance from (px,pz) to the first wall in grid g, at most `max`: along the unit vector (dx,dz) into RL, against it into RR
    var RL = 0, RR = 0;
    // (first gather(): the walls that can be met from a stretch of road, with the part of it across from which they stand)
    var near = new Float64Array(256), nn = 0;
    function gather(g, sx, sz, ux, uz, len, max) {
      var ex = sx + ux * len, ez = sz + uz * len, M = max + 0.1, x0 = Math.min(sx, ex) - M, x1 = Math.max(sx, ex) + M, z0 = Math.min(sz, ez) - M, z1 = Math.max(sz, ez) + M, gx1 = Math.floor(x1 / G), gz1 = Math.floor(z1 / G), next = g.next, what = g.what;
      nn = 0;
      for (var gx = Math.floor(x0 / G); gx <= gx1; gx++) for (var gz = Math.floor(z0 / G); gz <= gz1; gz++) for (var i = g.first(gx, gz); i >= 0; i = next[i]) {
        var o = what[i], ax = W[o] - sx, az = W[o + 1] - sz, bx = W[o + 2] - sx, bz = W[o + 3] - sz, a = ax * uz - az * ux, b = bx * uz - bz * ux;
        if ((a > M && b > M) || (a < -M && b < -M)) continue;
        a = ax * ux + az * uz; b = bx * ux + bz * uz;
        if ((a < -0.1 && b < -0.1) || (a > len + 0.1 && b > len + 0.1)) continue;
        if (nn + 3 > near.length) near = longer(near);
        near[nn] = o; near[nn + 1] = (a < b ? a : b) - 0.01; near[nn + 2] = (a < b ? b : a) + 0.01; nn += 3;
      }
    }
    function reach2(px, pz, dx, dz, at, max) {
      var l1 = max, l2 = max;
      for (var i = 0; i < nn; i += 3) {
        if (at < near[i + 1] || at > near[i + 2]) continue;
        var o = near[i], wx = W[o + 2] - W[o], wz = W[o + 3] - W[o + 1], den = dx * wz - dz * wx;
        if (den > -1e-9 && den < 1e-9) continue;
        var rx = W[o] - px, rz = W[o + 1] - pz, t = (rx * wz - rz * wx) / den;
        if (t >= 0 ? t >= l1 && t !== 0 : -t >= l2) continue;
        var u = (rx * dz - rz * dx) / den;
        if (u >= 0 && u <= 1) { if (t >= 0) { if (t < l1) l1 = t; if (t === 0) l2 = 0; } else l2 = -t; }
      }
      RL = l1; RR = l2;
    }
    // the same for the water's edge
    function shoreAt(px, pz, dx, dz, max) {
      var best = max, ex = px + dx * max, ez = pz + dz * max;
      shoreGrid.each(Math.min(px, ex), Math.min(pz, ez), Math.max(px, ex), Math.max(pz, ez), function (o) {
        var S = shoreGrid.s, t = segHit(px, pz, ex, ez, S[o], S[o + 1], S[o + 2], S[o + 3]);
        if (t >= 0 && t * max < best) best = t * max;
      });
      return best;
    }
    var STEP = 2.5, MARGIN = 0.2, NEAR = 8, cl = new Float64Array(1024), cr = new Float64Array(1024), both = new Float64Array(1024), nc = 0, nb = 0;
    // the corners of footprints beside a stretch of road; → hF, or the distance of a nearer corner of a free-standing small structure
    function corners(sx, sz, dx, dz, ux, uz, len, max, hF) {
      var ex = sx + dx, ez = sz + dz, w = W, next = grid.next, what = grid.what;
      var cx0 = Math.floor((Math.min(sx, ex) - max) / G), cx1 = Math.floor((Math.max(sx, ex) + max) / G), cz0 = Math.floor((Math.min(sz, ez) - max) / G), cz1 = Math.floor((Math.max(sz, ez) + max) / G);
      for (var gx = cx0; gx <= cx1; gx++) for (var gz = cz0; gz <= cz1; gz++) {
        var e = grid.first(gx, gz);
        if (e < 0) continue;
        for (; e >= 0; e = next[e]) {
          var k = what[e], vx = w[k] - sx, vz = w[k + 1] - sz, along = vx * ux + vz * uz;
          if (along < 0 || along > len) continue;
          var lat = vx * uz - vz * ux, dv = lat < 0 ? -lat : lat;   // lat > 0: left of the way's direction
          if (dv >= max || dv < 0.02) continue;
          if (nb === both.length) { cl = longer(cl); cr = longer(cr); both = longer(both); }
          both[nb++] = dv;
          if (lat > 0) cl[nc++] = dv;
        }
        if (nfree) hF = small(fgrid.first(gx, gz), sx, sz, ux, uz, len, hF);
      }
      return hF;
    }
    function small(e, sx, sz, ux, uz, len, hF) {
      for (; e >= 0; e = fgrid.next[e]) {
        var k = fgrid.what[e], vx = W[k] - sx, vz = W[k + 1] - sz, along = vx * ux + vz * uz;
        if (along < 0 || along > len) continue;
        var lat = vx * uz - vz * ux, dv = lat < 0 ? -lat : lat;
        if (dv < hF && dv >= 0.02) hF = dv;
      }
      return hF;
    }
    // the number at place k of the first n numbers of A in rising order
    function lowest(A, n, k) {
      if (k) { A.subarray(0, n).sort(); return A[k]; }
      var m = A[0]; for (var i = 1; i < n; i++) if (A[i] < m) m = A[i]; return m;
    }
    for (a = 0; a < roads.length; a++) {
      var R = roads[a];
      if (R.deck || R.ci > 7 || R.ci === 0 || R.tunnel || R.bridge || R.elevated || R.layer > 0 || R.sub === 'platform' || R.sub === 'pier') continue;
      var ped = R.ci === 7 && R.sub === 'pedestrian', H0 = R.hw, S0 = R.ci <= 6 ? R.sw : 0, max = ped ? 8 : H0 + S0 + MARGIN + 0.05;
      var half1 = R.swSide === 1 && S0 > 0;                // half of a divided road: only its left side has a sidewalk
      nc = nb = 0;
      var hF = max;                                        // nearest free-standing small structure
      bbox(R.pts, R.n, BB);
      var wet = shoreGrid.any(BB[0] - max, BB[1] - max, BB[2] + max, BB[3] + max);
      // clearance to the left and to the right, sampled every 2.5 m along the block
      for (q = 0; q < R.n - 1; q++) {
        var sx = R.pts[q * 2], sz = R.pts[q * 2 + 1], dx2 = R.pts[q * 2 + 2] - sx, dz2 = R.pts[q * 2 + 3] - sz, len = Math.sqrt(dx2 * dx2 + dz2 * dz2);
        if (len < 0.05) continue;
        var ux = dx2 / len, uz = dz2 / len, m = Math.max(1, Math.round(len / STEP));
        gather(grid, sx, sz, ux, uz, len, max);
        for (var k = 0; k < m; k++) {
          var px = sx + dx2 * (k + 0.5) / m, pz = sz + dz2 * (k + 0.5) / m;
          if (indoors(px, pz)) continue;       // a passage through or under a building mapped without a height says nothing
          reach2(px, pz, uz, -ux, len * (k + 0.5) / m, max);
          var dl = RL, dr = RR, sm = R.cum[q] + len * (k + 0.5) / m;
          if (wet && !(R.deckAt0 && sm < NEAR) && !(R.deckAt1 && sm > R.cum[R.n - 1] - NEAR)) {
            dl = Math.min(dl, shoreAt(px, pz, uz, -ux, dl)); dr = Math.min(dr, shoreAt(px, pz, -uz, ux, dr));
          }
          if (nb === both.length) { cl = longer(cl); cr = longer(cr); both = longer(both); }
          cl[nb] = dl; cr[nb] = dr; both[nb++] = dl < dr ? dl : dr;
        }
        if (nfree && fgrid.n) {
          gather(fgrid, sx, sz, ux, uz, len, hF);
          for (k = 0; k < m && nn; k++) { px = sx + dx2 * (k + 0.5) / m; pz = sz + dz2 * (k + 0.5) / m; if (indoors(px, pz)) continue; reach2(px, pz, uz, -ux, len * (k + 0.5) / m, hF); hF = Math.min(RL, RR); }
        }
      }
      var ns = nb;
      nc = nb;
      if (!ns) continue;
      // … plus every corner of a footprint that reaches into the nominal corridor between two samples
      if (!ped) for (q = 0; q < R.n - 1; q++) {
        sx = R.pts[q * 2]; sz = R.pts[q * 2 + 1]; dx2 = R.pts[q * 2 + 2] - sx; dz2 = R.pts[q * 2 + 3] - sz; len = Math.sqrt(dx2 * dx2 + dz2 * dz2);
        if (len < 0.05) continue;
        ux = dx2 / len; uz = dz2 / len;
        hF = corners(sx, sz, dx2, dz2, ux, uz, len, max, hF);
      }
      hF -= MARGIN;
      // the nearest frontage of the block; one stray 2.5 m sample per 50 m is not taken for the building line
      var skip = Math.floor(ns * 0.05), hw = H0, sw = S0;
      if (ped) both.subarray(0, nb).sort();
      var hC = (ped ? both[skip] : lowest(both, nb, skip)) - MARGIN, hS = hC;
      if (half1) hS = lowest(cl, nc, skip) - MARGIN;
      if (ped) {
        var cov = 0;
        for (q = 0; q < ns; q++) if (cl[q] < max && cr[q] < max) cov++;
        if (cov >= ns * 0.5) hw = Math.min(7, Math.max(1.2, both[Math.floor(ns * 0.25)] - 0.1));
        else if (hC < hw) hw = Math.max(1, hC);
      } else if (R.ci === 7) {
        if (hF < hC) hC = hF;
        if (hC < hw) hw = Math.max(Math.min(hw, HFLOOR_PATH), hC);
      } else {
        var hc = Math.min(H0, R.oneway ? HC_ONE : HC[R.ci]);
        var fl = Math.min(H0, R.sub === 'alley' ? HFLOOR_ALLEY : R.oneway ? Math.min(HFLOOR[R.ci], HFLOOR_ONE) : HFLOOR[R.ci]);
        if (sw > 0 && hS < hw + sw) {
          if (hS >= hw + 1.5) sw = hS - hw;
          else if (hS >= hc + 1.5) { hw = hS - 1.5; sw = 1.5; }
          else if (hS >= hc + 1) { hw = hc; sw = hS - hc; }
          else sw = 0;
        }
        if (hw > hC) hw = Math.max(fl, hC);
        if (hF < hw) {            // keep the carriageway clear of a kiosk on the sidewalk; the sidewalk takes the room
          var nh = Math.max(fl, hF);
          if (nh < hw) { if (sw > 0) sw += hw - nh; hw = nh; }
        }
      }
      R.hw = hw; R.width = hw * 2; R.sw = sw;
    }
    // a way that is carried over water has the cross-section of the street it continues
    for (a = 0; a < roads.length; a++) {
      R = roads[a];
      if (R.deck !== 2 || !R.ends || R.ci > 7) continue;
      var E0 = R.ends[0], E1 = R.ends[1], E = E0 && E1 ? (E0.hw + E0.sw > E1.hw + E1.sw ? E1 : E0) : E0 || E1;
      if (E) { R.hw = E.hw; R.width = E.width; R.sw = E.sw; }
    }
  })();

  // ---- railings along the water: where a street or a path runs beside a river or a canal with nothing built in between, and
  //      all along the narrow channels of the city, but for buildings that stand right on the wall (js/meshers.js puts them
  //      up where the bank really is a wall with level land behind it). Not across the end of a bridge.
  var rails = [], houseWalls = null;
  // the outlines of the houses in squares of 16 m
  function frontWalls() {
    if (houseWalls) return houseWalls;
    houseWalls = new SegGrid(16);
    for (var a = 0; a < fronts.length; a++) for (var r = fronts[a], n = r.length >> 1, i = 0, j = n - 1; i < n; j = i++) houseWalls.add(r[j * 2], r[j * 2 + 1], r[i * 2], r[i * 2 + 1], a);
    return houseWalls;
  }
  (function () {
    var a, q, k, ways = new SegGrid(16), walls, any = false, SIDE = 8, STEP = 4;
    for (a = 0; a < shore.length && !any; a++) any = bodies[shore[a].b].cls === 0 && !rural;
    if (!any) return;
    for (a = 0; a < roads.length; a++) if ((roads[a].ci <= 7 || roads[a].deck) && !roads[a].tunnel && !roads[a].elevated) ways.addRoad(roads[a], a);
    walls = frontWalls();
    for (a = 0; a < shore.length; a++) {
      if (bodies[shore[a].b].cls !== 0 || bodies[shore[a].b].moat) continue;
      var p = shore[a].p, m = p.length >> 1, cum = cumLen(p, m), L = cum[m - 1], cnt = Math.max(1, Math.round(L / STEP)), from = -1, last = -1, miss = -1, start = false, was = 0;
      var narrow = bodies[shore[a].b].len > 0 && 2 * bodies[shore[a].b].area / bodies[shore[a].b].len < 40 * WS;
      // 0 nobody walks there, 1 a railing, 2 a bridge
      var probe = function (s) {
        var seg = 0, ok = false, block = false;
        while (seg < m - 2 && cum[seg + 1] < s) seg++;
        var ax = p[seg * 2], az = p[seg * 2 + 1], ex = p[seg * 2 + 2] - ax, ez = p[seg * 2 + 3] - az, l = Math.sqrt(ex * ex + ez * ez) || 1, f = (s - cum[seg]) / l;
        var x = ax + ex * f, z = az + ez * f, nx = ez / l, nz = -ex / l, best = SIDE + 8, qx = 0, qz = 0;
        ways.each(x - best, z - best, x + best, z + best, function (o) {
          var S = ways.s, R = roads[S[o + 4]], d = segDist(x, z, S[o], S[o + 1], S[o + 2], S[o + 3]) - R.hw - R.sw;
          if (R.deck) { if (d < 0.6) block = true; return; }
          if (d >= SIDE || d >= best) return;
          var gx = S[o + 2] - S[o], gz = S[o + 3] - S[o + 1], g2 = gx * gx + gz * gz, t = g2 > 0 ? ((x - S[o]) * gx + (z - S[o + 1]) * gz) / g2 : 0;
          t = t < 0 ? 0 : t > 1 ? 1 : t;
          var cx = S[o] + gx * t, cz = S[o + 1] + gz * t;
          if ((cx - x) * nx + (cz - z) * nz < 0) return;     // across the water
          best = d; qx = cx; qz = cz; ok = true;
        });
        if (ok && !block) walls.each(Math.min(x, qx), Math.min(z, qz), Math.max(x, qx), Math.max(z, qz), function (o) {
          var S = walls.s;
          if (ok && segHit(x + nx * 0.05, z + nz * 0.05, qx, qz, S[o], S[o + 1], S[o + 2], S[o + 3]) >= 0) ok = false;
        });
        if (block) return 2;
        if (ok || !narrow) return ok ? 1 : 0;
        var free = true;
        walls.each(Math.min(x, x + nx * 1.5), Math.min(z, z + nz * 1.5), Math.max(x, x + nx * 1.5), Math.max(z, z + nz * 1.5), function (o) {
          var S = walls.s;
          if (free && segHit(x + nx * 0.05, z + nz * 0.05, x + nx * 1.5, z + nz * 1.5, S[o], S[o + 1], S[o + 2], S[o + 3]) >= 0) free = false;
        });
        return free ? 1 : 0;
      };
      // where the bridge begins between u (off it) and v (on it)
      var edge = function (u, v) { for (var i = 0; i < 4; i++) { var c = (u + v) / 2; if (probe(c) === 2) v = c; else u = c; } return u; };
      // how far the railing goes on from u (it is there) towards v (it is not)
      var turn = function (u, v) { for (var i = 0; i < 4; i++) { var c = (u + v) / 2; if (probe(c) === 1) u = c; else v = c; } return u; };
      for (k = 0; k <= cnt; k++) {
        var s = L * k / cnt, on = probe(s), end = on === 2;
        if (on === 1) { if (from < 0) { start = was === 2; from = k === 0 ? s : start ? edge(s, s - L / cnt) : turn(s, s - L / cnt); } last = s; miss = -1; }
        else if (!end && miss < 0) miss = s;
        if (end && was === 1) last = edge(last, s);
        else if (from >= 0 && miss > last && (end || k === cnt || s - last > 5)) last = turn(last, miss);
        if (from >= 0 && (end || k === cnt || (!on && s - last > 5))) {
          end = end && was === 1;                          // (between two bridges side by side there is none)
          if (last - from > (start && end ? 6 : start || end ? 1.5 : 4)) { var run = sliceLine(p, cum, m, from, last); run.run = a; rails.push(run); }
          from = -1;
        }
        was = on;
      }
    }
  })();

  // ---- room beside the waterways that are only mapped as a line. js/water.js gives them the width the elevation data shows
  //      (the real channel is mostly wider than the usual width of its class); here every point of the line gets the
  //      distance, along its normal, to what stands in the way on the left and on the right:
  //      kind 0 nothing within REACH, 1 a street or a path (its edge), 2 a building, 3 the point lies under a bridge.
  var REACH = 24;
  (function () {
    var a, q, i, j, k, ways = new SegGrid(16), walls, any = false;
    for (a = 0; a < bodies.length && !any; a++) any = bodies[a].cls === 4;
    if (!any) return;
    for (a = 0; a < roads.length; a++) if (roads[a].ci !== 0 && !roads[a].tunnel && !roads[a].elevated) ways.addRoad(roads[a], a);
    walls = frontWalls();
    for (a = 0; a < bodies.length; a++) {
      var B = bodies[a], src = B.line;
      if (!src) continue;
      // points every 6 m of the coordinate the line mostly runs along, counted from the origin of the world: the same
      // points in both tiles that have the line
      var pts = [src[0], src[1]];
      for (i = 2; i < src.length; i += 2) {
        var ax = src[i - 2], az = src[i - 1], ex = src[i] - ax, ez = src[i + 1] - az, e = Math.abs(ex) >= Math.abs(ez) ? ex : ez, o = Math.abs(ex) >= Math.abs(ez) ? ax : az;
        var d = e > 0 ? 1 : -1, g = d > 0 ? Math.floor(o / 6) + 1 : Math.ceil(o / 6) - 1, L = Math.sqrt(ex * ex + ez * ez), at = [], t;
        for (; d > 0 ? g * 6 < o + e : g * 6 > o + e; g += d) { t = (g * 6 - o) / e; if (t * L > 1 && (1 - t) * L > 1) at.push(t); }
        // (and one right on the border of the tile, where the two halves meet)
        if (ex) for (k = 0; k < 2; k++) { t = ((k ? TX1 : TX0) - ax) / ex; if (t > 0 && t < 1) at.push(t); }
        if (ez) for (k = 0; k < 2; k++) { t = ((k ? TZ1 : TZ0) - az) / ez; if (t > 0 && t < 1) at.push(t); }
        at.sort(function (p, q) { return p - q; });
        for (k = 0; k < at.length; k++) {
          var bx = ax + ex * at[k], bz = az + ez * at[k];
          pts.push(Math.abs(bx - TX0) < 1e-6 ? TX0 : Math.abs(bx - TX1) < 1e-6 ? TX1 : bx, Math.abs(bz - TZ0) < 1e-6 ? TZ0 : Math.abs(bz - TZ1) < 1e-6 ? TZ1 : bz);
        }
        pts.push(src[i], src[i + 1]);
      }
      var m = pts.length >> 1, lim = [];
      for (q = 0; q < m; q++) {
        var x = pts[q * 2], z = pts[q * 2 + 1], p0 = Math.max(0, q - 1), p1 = Math.min(m - 1, q + 1), dx = pts[p1 * 2] - pts[p0 * 2], dz = pts[p1 * 2 + 1] - pts[p0 * 2 + 1], dl = Math.sqrt(dx * dx + dz * dz) || 1;
        dx /= dl; dz /= dl;
        for (k = 0; k < 2; k++) {
          var nx = k ? -dz : dz, nz = k ? dx : -dx, best = REACH, kind = 0, fx = x + nx * REACH, fz = z + nz * REACH;
          walls.each(Math.min(x, fx), Math.min(z, fz), Math.max(x, fx), Math.max(z, fz), function (o) {
            var S = walls.s, t = segHit(x, z, fx, fz, S[o], S[o + 1], S[o + 2], S[o + 3]);
            if (t >= 0 && t * REACH - 0.2 < best) { best = t * REACH - 0.2; kind = 2; }
          });
          ways.each(Math.min(x, fx) - 6, Math.min(z, fz) - 6, Math.max(x, fx) + 6, Math.max(z, fz) + 6, function (o) {
            var S = ways.s, R = roads[S[o + 4]], w = R.hw + (R.ci <= 6 ? R.sw : 0);
            if (kind !== 3 && segDist(x, z, S[o], S[o + 1], S[o + 2], S[o + 3]) < w + 0.6) { if (R.deck === 1) kind = 3; else { best = 0; if (!kind) kind = 1; } return; }   // it crosses here
            if (R.deck) return;
            var t = segHit(x, z, fx, fz, S[o], S[o + 1], S[o + 2], S[o + 3]);
            var sx = S[o + 2] - S[o], sz = S[o + 3] - S[o + 1], sl = Math.sqrt(sx * sx + sz * sz) || 1, sin = Math.abs(nx * sz - nz * sx) / sl, d2 = REACH;
            if (t >= 0) d2 = t * REACH - w / Math.max(0.3, sin) - 0.3;
            else {
              // a way that leads away from the water, beyond the end of a bridge: the end of its strip
              var u0 = (S[o] - x) * nx + (S[o + 1] - z) * nz, v0 = (S[o] - x) * dx + (S[o + 1] - z) * dz, du = sx * nx + sz * nz, dv = sx * dx + sz * dz, band = 3.3 + w * Math.abs(du) / sl, ta = 0, tb = 1;
              if (Math.abs(dv) < 1e-9) { if (Math.abs(v0) > band) return; }
              else { var c0 = (-band - v0) / dv, c1 = (band - v0) / dv; ta = Math.max(0, Math.min(c0, c1)); tb = Math.min(1, Math.max(c0, c1)); if (ta >= tb) return; }
              var um = Math.min(u0 + du * ta, u0 + du * tb);
              if (um <= 0) return;
              d2 = um - w * sin - 0.3;
            }
            if (d2 < best) { best = d2; if (kind !== 3) kind = 1; }
          });
          lim.push(Math.max(B.hw, best), kind);
        }
      }
      B.pts = pts; B.lim = lim;
    }
  })();

  // ---- road names: nearest transportation_name segment to the road's midpoint
  (function () {
    var nf = feats('transportation_name'), G = 40, grid = new Map(), segs = [], names = [];
    for (var a = 0; a < nf.length; a++) {
      var nm = nf[a].props.name;
      if (!nm || nf[a].type !== 2 || nf[a].props['class'] === 'path') continue;
      var ni = names.length; names.push(String(nm).split(';')[0]);
      for (var b = 0; b < nf[a].geom.length; b++) {
        var w = toWorld(nf[a].geom[b], false);
        for (var c = 0; c + 3 < w.length; c += 2) {
          var si = segs.length / 5;
          segs.push(w[c], w[c + 1], w[c + 2], w[c + 3], ni);
          var gx0 = Math.floor(Math.min(w[c], w[c + 2]) / G), gx1 = Math.floor(Math.max(w[c], w[c + 2]) / G);
          var gz0 = Math.floor(Math.min(w[c + 1], w[c + 3]) / G), gz1 = Math.floor(Math.max(w[c + 1], w[c + 3]) / G);
          if ((gx1 - gx0) * (gz1 - gz0) > 400) continue;
          for (var gx = gx0; gx <= gx1; gx++) for (var gz = gz0; gz <= gz1; gz++) {
            var key = gx * 100003 + gz, l = grid.get(key);
            if (!l) grid.set(key, l = []);
            l.push(si);
          }
        }
      }
    }
    if (!segs.length) return;
    for (var r = 0; r < roads.length; r++) {
      var rd = roads[r];
      if (rd.ci > 6 && rd.sub !== 'pedestrian') continue;
      var m = pointAt(rd.pts, rd.cum, rd.n, rd.cum[rd.n - 1] / 2), mx = m[0], mz = m[1];
      var l2 = grid.get(Math.floor(mx / G) * 100003 + Math.floor(mz / G));
      if (!l2) continue;
      var best = 9, bi = -1;
      for (var q = 0; q < l2.length; q++) {
        var o = l2[q] * 5, sx = segs[o], sz = segs[o + 1], ex = segs[o + 2] - sx, ez = segs[o + 3] - sz;
        var t = ((mx - sx) * ex + (mz - sz) * ez) / (ex * ex + ez * ez || 1); t = t < 0 ? 0 : t > 1 ? 1 : t;
        var dx = mx - sx - ex * t, dz = mz - sz - ez * t, d = dx * dx + dz * dz;
        if (d < best) { best = d; bi = segs[o + 4]; }
      }
      if (bi >= 0) rd.name = names[bi];
    }
  })();

  // ---- where at-grade vehicle roads meet (service roads excluded: driveways do not break kerbs). Returns the hits as
  //      parallel lists: position, road index, arc length along that road (two entries per meeting point).
  function roadHits() {
    var G = 24, TOL = 0.6, grid = new Squares(G, BOX), order = [], sf = [], sidx = [], box = new Float64Array(4096);      // order: the squares, as they came into use
    var hx = [], hz = [], hf = [], hs = [];
    for (var r = 0; r < roads.length; r++) {
      var rd = roads[r];
      if (!rd.veh) continue;
      for (var s = 0; s < rd.n - 1; s++) {
        var id = sf.length; sf.push(r); sidx.push(s);
        var ax = rd.pts[s * 2], az = rd.pts[s * 2 + 1], bx = rd.pts[s * 2 + 2], bz = rd.pts[s * 2 + 3];
        if (id * 4 + 4 > box.length) box = longer(box);
        box[id * 4] = Math.min(ax, bx); box[id * 4 + 1] = Math.min(az, bz); box[id * 4 + 2] = Math.max(ax, bx); box[id * 4 + 3] = Math.max(az, bz);
        var gx0 = Math.floor((Math.min(ax, bx) - TOL) / G), gx1 = Math.floor((Math.max(ax, bx) + TOL) / G);
        var gz0 = Math.floor((Math.min(az, bz) - TOL) / G), gz1 = Math.floor((Math.max(az, bz) + TOL) / G);
        for (var gx = gx0; gx <= gx1; gx++) for (var gz = gz0; gz <= gz1; gz++) { if (grid.first(gx, gz) < 0) order.push(gx, gz); grid.put(gx, gz, id); }
      }
    }
    // two ways whose heights are known, where these pieces of them come together: does one lie above the other?
    function apartAt(A, i, B, k) {
      var W = self.TWWays, ax = A.pts[i * 2], az = A.pts[i * 2 + 1], ex = A.pts[i * 2 + 2] - ax, ez = A.pts[i * 2 + 3] - az, bx = B.pts[k * 2], bz = B.pts[k * 2 + 1], fx = B.pts[k * 2 + 2] - bx, fz = B.pts[k * 2 + 3] - bz;
      var den = ex * fz - ez * fx, lim = function (t) { return t < 0 ? 0 : t > 1 ? 1 : t; }, t, u;
      if (Math.abs(den) > 1e-6) { t = lim(((bx - ax) * fz - (bz - az) * fx) / den); u = lim(((bx - ax) * ez - (bz - az) * ex) / den); }
      else { t = lim(((bx - ax) * ex + (bz - az) * ez) / (ex * ex + ez * ez || 1)); u = lim(((ax + ex * t - bx) * fx + (az + ez * t - bz) * fz) / (fx * fx + fz * fz || 1)); }
      return Math.abs(W.heightAt(A.prof, A.cum[i] + (A.cum[i + 1] - A.cum[i]) * t) - W.heightAt(B.prof, B.cum[k] + (B.cum[k + 1] - B.cum[k]) * u)) > 1.5;
    }
    function hit(x, z, ra, sa, rb, sb) { hx.push(x, x); hz.push(z, z); hf.push(ra, rb); hs.push(sa, sb); }
    function vertexOnSeg(px, pz, pr, pvi, qr, qs, same) {
      // vertex pvi of road pr against segment qs of road qr
      var A = roads[pr], B = roads[qr];
      var ax = B.pts[qs * 2], az = B.pts[qs * 2 + 1], ex = B.pts[qs * 2 + 2] - ax, ez = B.pts[qs * 2 + 3] - az;
      var L2 = ex * ex + ez * ez; if (L2 < 1e-9) return;
      var t = ((px - ax) * ex + (pz - az) * ez) / L2; t = t < 0 ? 0 : t > 1 ? 1 : t;
      var dx = px - ax - ex * t, dz = pz - az - ez * t;
      if (dx * dx + dz * dz > TOL * TOL) return;
      if (!same) { // different levels only connect end to end
        var pEnd = pvi === 0 || pvi === A.n - 1;
        var qEnd = (qs === 0 && t < 0.02) || (qs === B.n - 2 && t > 0.98);
        if (!pEnd || !qEnd) return;
      }
      hit(px, pz, pr, A.cum[pvi], qr, B.cum[qs] + Math.sqrt(L2) * t);
    }
    // do the boxes of two pieces come within TOL of each other?
    function close(a, b) {
      a *= 4; b *= 4;
      return !(box[a + 2] + TOL < box[b] || box[b + 2] + TOL < box[a] || box[a + 3] + TOL < box[b + 1] || box[b + 3] + TOL < box[a + 1]);
    }
    function meet(ia, ib) {
      var ra = sf[ia], rb = sf[ib], A = roads[ra], B = roads[rb], sa = sidx[ia], sb = sidx[ib];
      var a1x = A.pts[sa * 2], a1z = A.pts[sa * 2 + 1], a2x = A.pts[sa * 2 + 2], a2z = A.pts[sa * 2 + 3];
      var b1x = B.pts[sb * 2], b1z = B.pts[sb * 2 + 1], b2x = B.pts[sb * 2 + 2], b2z = B.pts[sb * 2 + 3];
      var same = A.bridge === B.bridge && (A.layer === B.layer || !!(A.prof && B.prof));
      if (A.prof && B.prof && apartAt(A, sa, B, sb)) return;       // (one passes over the other)
      if (same) {
        var d1x = a2x - a1x, d1z = a2z - a1z, d2x = b2x - b1x, d2z = b2z - b1z, den = d1x * d2z - d1z * d2x;
        if (Math.abs(den) > 1e-9) {
          var t = ((b1x - a1x) * d2z - (b1z - a1z) * d2x) / den, u = ((b1x - a1x) * d1z - (b1z - a1z) * d1x) / den;
          if (t > 0 && t < 1 && u > 0 && u < 1) {
            hit(a1x + d1x * t, a1z + d1z * t, ra, A.cum[sa] + Math.sqrt(d1x * d1x + d1z * d1z) * t, rb, B.cum[sb] + Math.sqrt(d2x * d2x + d2z * d2z) * u);
            return;
          }
        }
      }
      vertexOnSeg(a1x, a1z, ra, sa, rb, sb, same); vertexOnSeg(a2x, a2z, ra, sa + 1, rb, sb, same);
      vertexOnSeg(b1x, b1z, rb, sb, ra, sa, same); vertexOnSeg(b2x, b2z, rb, sb + 1, ra, sa, same);
    }
    for (r = 0; r < order.length; r += 2) for (var a = grid.first(order[r], order[r + 1]); a >= 0; a = grid.next[a]) for (var b = grid.next[a]; b >= 0; b = grid.next[b]) {
      var ia = grid.what[a], ib = grid.what[b];
      if (sf[ia] !== sf[ib] && close(ia, ib)) meet(ia, ib);
    }
    return { x: hx, z: hz, f: hf, s: hs };
  }

  // ---- junction graph
  var junctions = [];
  (function () {
    var H = roadHits(), hx = H.x, hz = H.z, hf = H.f, hs = H.s;
    // cluster hits
    var cg = new Map(), CS = 1.2, clusters = [];
    for (var h = 0; h < hx.length; h++) {
      var x = hx[h], z = hz[h], gx2 = Math.floor(x / CS), gz2 = Math.floor(z / CS), found = null;
      for (var ox = -1; ox <= 1 && !found; ox++) for (var oz = -1; oz <= 1 && !found; oz++) {
        var cl = cg.get((gx2 + ox) * 100003 + gz2 + oz);
        if (cl) for (var q = 0; q < cl.length; q++) { var c = cl[q]; if ((c.x - x) * (c.x - x) + (c.z - z) * (c.z - z) < 1.0) { found = c; break; } }
      }
      if (!found) {
        found = { x: x, z: z, it: [] }; clusters.push(found);
        var k2 = gx2 * 100003 + gz2, l3 = cg.get(k2);
        if (!l3) cg.set(k2, l3 = []);
        l3.push(found);
      }
      var dup = false;
      for (var e = 0; e < found.it.length; e += 2) if (found.it[e] === hf[h] && Math.abs(found.it[e + 1] - hs[h]) < 2.5) { dup = true; break; }
      if (!dup) found.it.push(hf[h], hs[h]);
    }
    for (var ci2 = 0; ci2 < clusters.length; ci2++) {
      var cl2 = clusters[ci2], arms = [];
      for (var e2 = 0; e2 < cl2.it.length; e2 += 2) {
        var R = roads[cl2.it[e2]], s2 = cl2.it[e2 + 1], len = R.cum[R.n - 1];
        for (var dir = -1; dir <= 1; dir += 2) {
          var avail = dir > 0 ? len - s2 : s2;
          if (avail < 1.2) continue;
          var pp = pointAt(R.pts, R.cum, R.n, s2 + dir * Math.min(8, avail));
          var dx = pp[0] - cl2.x, dz = pp[1] - cl2.z, dl = Math.sqrt(dx * dx + dz * dz);
          if (dl < 0.5) continue;
          arms.push({ r: cl2.it[e2], s: s2, dir: dir, dx: dx / dl, dz: dz / dl, ang: Math.atan2(dz, dx), avail: avail, hw: R.hw, cutR: 0, cutL: 0 });
        }
      }
      if (arms.length < 3) continue;
      arms.sort(function (a, b) { return a.ang - b.ang; });
      // drop near-duplicate arms (overlapping ways)
      for (var q2 = arms.length - 1; q2 > 0; q2--) if (arms[q2].ang - arms[q2 - 1].ang < 0.06) arms.splice(roads[arms[q2].r].hw > roads[arms[q2 - 1].r].hw ? q2 - 1 : q2, 1);
      if (arms.length < 3) continue;
      junctions.push({ x: cl2.x, z: cl2.z, arms: arms });
    }
  })();

  // ---- sidewalk cuts, corner patches, stop lines
  var patches = [], stops = [], jboxes = [];
  function swOn(R, side) { // side: +1 left of feature direction, -1 right
    if (R.sw <= 0) return 0;
    if (R.swSide === 1 && side < 0) return 0;
    return R.sw;
  }
  function addCut(R, side, s0, s1) {
    var key = side > 0 ? 'cutL' : 'cutR';
    if (!R[key]) R[key] = [];
    R[key].push(s0, s1);
  }
  for (i = 0; i < junctions.length; i++) {
    var J = junctions[i], na = J.arms.length, nMajor = 0;
    for (j = 0; j < na; j++) if (roads[J.arms[j].r].ci <= 4) nMajor++;
    for (j = 0; j < na; j++) {
      var A = J.arms[j], B = J.arms[(j + 1) % na];
      var th = B.ang - A.ang; if (th <= 0) th += Math.PI * 2;
      if (th > 2.88) continue; // straight-through side: no corner
      var RA = roads[A.r], RB = roads[B.r];
      var sideA = -A.dir, sideB = B.dir; // A's right side, B's left side, expressed relative to feature direction
      var swA = swOn(RA, sideA), swB = swOn(RB, sideB);
      var hwA = RA.hw, hwB = RB.hw, WA = hwA + swA, WB = hwB + swB;
      var sn = Math.sin(th), cs = Math.cos(th), tight = th < 0.35;
      if (sn < 0.34) sn = 0.34;
      var tA = (hwB + hwA * cs) / sn, tB = (hwA + hwB * cs) / sn, TA = (WB + WA * cs) / sn, TB = (WA + WB * cs) / sn;
      var cutA = Math.min(30, Math.max(TA, tA, 0.3)), cutB = Math.min(30, Math.max(TB, tB, 0.3));
      A.cutR = cutA; B.cutL = cutB;
      if (swA > 0) addCut(RA, sideA, A.dir > 0 ? A.s : A.s - cutA, A.dir > 0 ? A.s + cutA : A.s);
      if (swB > 0) addCut(RB, sideB, B.dir > 0 ? B.s : B.s - cutB, B.dir > 0 ? B.s + cutB : B.s);
      if ((swA > 0 || swB > 0) && !tight && cutA < 29 && cutB < 29 && cutA <= A.avail + 0.5 && cutB <= B.avail + 0.5 && inTile(J.x, J.z)) {
        var nAx = -A.dz, nAz = A.dx, nBx = B.dz, nBz = -B.dx;
        patches.push(
          J.x + A.dx * tA + nAx * hwA, J.z + A.dz * tA + nAz * hwA,       // kerb corner
          J.x + A.dx * cutA + nAx * hwA, J.z + A.dz * cutA + nAz * hwA,   // kerb along A
          J.x + A.dx * cutA + nAx * WA, J.z + A.dz * cutA + nAz * WA,     // outer along A
          J.x + A.dx * TA + nAx * WA, J.z + A.dz * TA + nAz * WA,         // outer corner
          J.x + B.dx * cutB + nBx * WB, J.z + B.dz * cutB + nBz * WB,     // outer along B
          J.x + B.dx * cutB + nBx * hwB, J.z + B.dz * cutB + nBz * hwB    // kerb along B
        );
      }
    }
    var jr = 0;
    for (j = 0; j < na; j++) { var ja = J.arms[j]; jr = Math.max(jr, ja.cutR, ja.cutL, ja.hw); }
    jboxes.push(J.x, J.z, Math.min(jr, 24) + 0.6);
    // stop lines (left-hand traffic: the approaching lane is on the right of the outward arm direction)
    if (nMajor >= 1 && inTile(J.x, J.z)) {
      var signal = nMajor >= 3;
      for (j = 0; j < na; j++) {
        var M = J.arms[j], RM = roads[M.r];
        if (RM.ci === 0) continue;
        if (!signal && RM.ci <= 4) continue;       // priority road keeps flowing at unsignalised side-street junctions
        if (RM.oneway && M.dir > 0) continue;      // traffic only leaves the junction on this arm
        var dS = Math.max(M.cutR, M.cutL, 2) + (signal && RM.ci <= 4 ? 5.2 : 1.0);
        if (dS + 2 > M.avail) continue;
        var px = J.x + M.dx * dS, pz = J.z + M.dz * dS, rx = -M.dz, rz = M.dx;
        var o0 = RM.oneway ? -(RM.hw - 0.35) : 0.2, o1 = RM.hw - 0.35;
        stops.push(px + rx * o0, pz + rz * o0, px + rx * o1, pz + rz * o1);
      }
    }
  }

  // ---- nodes for the data contract (deduplicated, ≥3 arms)
  (function () {
    var list = [];
    for (var a = 0; a < junctions.length; a++) {
      var J = junctions[a];
      if (!inTile(J.x, J.z)) continue;
      var sc = 0, major = false;
      for (var b = 0; b < J.arms.length; b++) { var R = roads[J.arms[b].r]; sc += R.width + R.sw; if (R.ci >= 1 && R.ci <= 4) major = true; }
      list.push({ J: J, sc: sc, major: major });
    }
    list.sort(function (a, b) { return b.sc - a.sc; });
    var G = 12, grid = new Map();
    for (var c = 0; c < list.length; c++) {
      var J2 = list[c].J, gx = Math.floor(J2.x / G), gz = Math.floor(J2.z / G), clash = false;
      for (var ox = -1; ox <= 1 && !clash; ox++) for (var oz = -1; oz <= 1 && !clash; oz++) {
        var l = grid.get((gx + ox) * 100003 + gz + oz);
        if (l) for (var q = 0; q < l.length; q++) if ((l[q].x - J2.x) * (l[q].x - J2.x) + (l[q].z - J2.z) * (l[q].z - J2.z) < 144) { clash = true; break; }
      }
      if (clash) continue;
      var key = gx * 100003 + gz, l2 = grid.get(key);
      if (!l2) grid.set(key, l2 = []);
      l2.push(J2);
      var rec = cells[cellZ(J2.z) * K + cellX(J2.x)].n;
      rec.push(J2.x, J2.z, list[c].major ? 1 : 0, J2.arms.length);
      for (var d = 0; d < J2.arms.length; d++) { var ar = J2.arms[d], R2 = roads[ar.r]; rec.push(ar.dx, ar.dz, R2.width, R2.sw, R2.ci); }
    }
  })();

  // everything that lies on the ground and must keep clear headroom / may not be fenced over
  var surface = new SegGrid(24);
  for (i = 0; i < roads.length; i++) {
    var sr = roads[i];
    if (sr.tunnel || sr.elevated) continue;
    if (sr.ci <= 6 || sr.ci >= 8) surface.addRoad(sr, i);
  }

  // ---- footprints that really stand in a carriageway. Every block's corridor has been fitted between the real
  //      frontages above, so a footprint only overlaps a street where the map disagrees with itself (a way drawn
  //      through the corner of a building, a gap narrower than the least a street of that class can be, a kiosk
  //      mapped on the roadway). Only there is a wall touched: the part inside the carriageway of a street or alley
  //      is set back to its edge so that the street stays passable. Sidewalks, driveways and footpaths never move a
  //      wall. Footprints that genuinely span a road (stations, decks mapped without a height) are left alone;
  //      kiosks standing in the roadway are dropped.
  (function () {
    var corr = new SegGrid(24), CAP = 3.2, cand = [], a, q;
    for (a = 0; a < roads.length; a++) {
      var R = roads[a];
      if (R.ci > 6 || (R.ci === 6 && R.sub !== 'alley') || R.tunnel || R.bridge || R.elevated || R.layer > 0) continue;
      corr.addRoad(R, a);
    }
    var PX = 0, PZ = 0, PD = 0;
    // deepest penetration of (x,z) into any candidate corridor → PD (>0), PX/PZ = unit direction out of it
    function pen(x, z) {
      var best = 0, S = corr.s;
      for (var c = 0; c < cand.length; c++) {
        var o = cand[c], R = roads[S[o + 4]], ax = S[o], az = S[o + 1], ex = S[o + 2] - ax, ez = S[o + 3] - az, l2 = ex * ex + ez * ez;
        if (l2 < 1e-6) continue;
        var t = ((x - ax) * ex + (z - az) * ez) / l2, l = Math.sqrt(l2);
        if (t < 0 || t > 1) {
          // free ends of a way stop square; inner vertices are round joins
          var first = ax === R.pts[0] && az === R.pts[1], last = S[o + 2] === R.pts[R.n * 2 - 2] && S[o + 3] === R.pts[R.n * 2 - 1];
          if ((t < 0 && first) || (t > 1 && last)) continue;
          t = t < 0 ? 0 : 1;
        }
        var qx = ax + ex * t, qz = az + ez * t, dx = x - qx, dz = z - qz, d = Math.sqrt(dx * dx + dz * dz);
        var half = R.hw + 0.05, p = half - d;
        if (p <= best) continue;
        best = p;
        if (d > 1e-4) { PX = dx / d; PZ = dz / d; } else { PX = ez / l; PZ = -ex / l; }
      }
      PD = best;
      return best;
    }
    function onRoadway(x, z) {
      var S = corr.s;
      for (var c = 0; c < cand.length; c++) {
        var o = cand[c], R = roads[S[o + 4]];
        if (R.ci <= 5 && segDist(x, z, S[o], S[o + 1], S[o + 2], S[o + 3]) < R.hw) return true;
      }
      return false;
    }
    var E = 1e-6;
    for (var bi = 0; bi < blds.length; bi++) {
      var B = blds[bi];
      if (B.minH >= 2.4) continue;
      var ring = B.ring, n = ring.length >> 1;
      bbox(ring, n, BB);
      cand.length = 0;
      corr.each(BB[0] - 9.5, BB[1] - 9.5, BB[2] + 9.5, BB[3] + 9.5, function (o) { cand.push(o); });
      if (!cand.length) continue;
      // work list: original vertices plus samples on long edges that dip into a corridor between their ends
      var pts = [], moved = 0, inside = 0, maxPen = 0, any = false;
      for (q = 0; q < n; q++) {
        var ax = ring[q * 2], az = ring[q * 2 + 1], nx2 = ring[((q + 1) % n) * 2], nz2 = ring[((q + 1) % n) * 2 + 1];
        var p0 = pen(ax, az);
        if (p0 > 0) { inside++; if (p0 > maxPen) maxPen = p0; }
        pts.push(ax, az, 0);
        var el = Math.sqrt((nx2 - ax) * (nx2 - ax) + (nz2 - az) * (nz2 - az));
        if (el > 5) {
          var parts = Math.ceil(el / 4), tmp = [], dip = false;
          for (var k2 = 1; k2 < parts; k2++) {
            var sx = ax + (nx2 - ax) * k2 / parts, sz = az + (nz2 - az) * k2 / parts, ps = pen(sx, sz);
            tmp.push(sx, sz, 1);
            if (ps > 0.12) { dip = true; if (ps > maxPen) maxPen = ps; }
          }
          if (dip) for (k2 = 0; k2 < tmp.length; k2++) pts.push(tmp[k2]);
        }
      }
      if (maxPen <= 0.02) continue;
      if (inside === n) { // the whole footprint lies within a corridor
        if (onRoadway(B.cx, B.cz) && B.area * AREAL < 400) B.drop = true;
        continue;
      }
      if (maxPen > CAP) continue;
      var m = pts.length / 3, out = [];
      for (q = 0; q < m; q++) {
        var x = pts[q * 3], z = pts[q * 3 + 1], x0 = x, z0 = z;
        var lockX = Math.abs(x - TX0) < E || Math.abs(x - TX1) < E, lockZ = Math.abs(z - TZ0) < E || Math.abs(z - TZ1) < E;
        for (var it = 0; it < 3; it++) {
          if (pen(x, z) <= 0.01) break;
          x += PX * PD; z += PZ * PD;
          if (lockX) x = x0;
          if (lockZ) z = z0;
        }
        if (x !== x0 || z !== z0) { moved++; any = true; }
        else if (pts[q * 3 + 2] === 1) continue; // an untouched helper sample
        out.push(x, z);
      }
      if (!any) continue;
      var nr = cleanRing(out), ok = false, na = 0;
      if (nr && nr.length >= 6) { na = ringArea(nr, nr.length >> 1); ok = na > 0.45 * B.area && na * AREAL >= 5; }
      if (!ok) { if (B.area * AREAL < 120 && onRoadway(B.cx, B.cz)) B.drop = true; continue; }
      var rn2 = nr.length >> 1, cxs = 0, czs = 0, as = 0, pj = rn2 - 1;
      for (q = 0; q < rn2; pj = q++) {
        var cr = nr[pj * 2] * nr[q * 2 + 1] - nr[q * 2] * nr[pj * 2 + 1];
        as += cr; cxs += (nr[pj * 2] + nr[q * 2]) * cr; czs += (nr[pj * 2 + 1] + nr[q * 2 + 1]) * cr;
      }
      if (Math.abs(as) < 1e-6) continue;
      var ncx = cxs / (3 * as), ncz = czs / (3 * as), rad = 0;
      for (q = 0; q < rn2; q++) { var ddx = nr[q * 2] - ncx, ddz = nr[q * 2 + 1] - ncz, dd = ddx * ddx + ddz * ddz; if (dd > rad) rad = dd; }
      for (q = 0; q < B.holes.length; q++) na -= Math.abs(ringArea(B.holes[q], B.holes[q].length >> 1));
      B.ring = nr; B.cx = ncx; B.cz = ncz; B.rad = Math.sqrt(rad); B.area = Math.max(na, 1);
    }
  })();
  for (i = 0; i < blds.length; i++) {
    var bo = blds[i];
    if (bo.drop) continue;
    var brec = cells[cellZ(bo.cz) * K + cellX(bo.cx)].b, brn = bo.ring.length >> 1;
    brec.push(pushCoords(bo.ring, brn * 2), brn, bo.h, bo.minH, bo.cx, bo.cz, bo.rad, bo.area, bo.est + (bo.col >= 0 ? (bo.col + 1) * 2 : 0), bo.holes.length);
    for (k = 0; k < bo.holes.length; k++) brec.push(pushCoords(bo.holes[k], bo.holes[k].length), bo.holes[k].length >> 1);
  }

  for (i = 0; i < roofs.length; i++) { bo = roofs[i]; cells[cellZ(bo.cz) * K + cellX(bo.cx)].b.push(pushCoords(bo.ring, bo.ring.length), bo.ring.length >> 1, -2, 0, bo.cx, bo.cz, bo.rad, bo.area, 1, 0); }

  // ---- elevated motorway height profile. A viaduct only comes down where its free end really joins a road on the
  //      ground (on/off ramps); ends that merely stop in the data keep their height. Ramps are shortened so the deck
  //      has full headroom before the first street or track that passes underneath.
  (function () {
    var el = [];
    for (var a = 0; a < roads.length; a++) if (roads[a].elevated) el.push(roads[a]);
    if (!el.length) return;
    var G = 2, grid = new Map(), land = new Map(), RAMP = 70, CLEAR = 0.57; // CLEAR: share of a ramp below 4.5 m headroom
    function put(m, x, z, v) { var key = Math.floor(x / G) * 100003 + Math.floor(z / G), l = m.get(key); if (!l) m.set(key, l = []); l.push(x, z, v); }
    for (a = 0; a < el.length; a++) for (var b = 0; b < el[a].n; b++) put(grid, el[a].pts[b * 2], el[a].pts[b * 2 + 1], a);
    for (a = 0; a < roads.length; a++) {
      var lr = roads[a];
      if (lr.elevated || lr.ci > 6) continue;
      for (b = 0; b < lr.n; b++) put(land, lr.pts[b * 2], lr.pts[b * 2 + 1], a);
    }
    function near(m, x, z, self, rad) {
      var gx = Math.floor(x / G), gz = Math.floor(z / G), span = Math.ceil(rad / G);
      for (var ox = -span; ox <= span; ox++) for (var oz = -span; oz <= span; oz++) {
        var l = m.get((gx + ox) * 100003 + gz + oz);
        if (l) for (var q = 0; q < l.length; q += 3) if (l[q + 2] !== self && (l[q] - x) * (l[q] - x) + (l[q + 1] - z) * (l[q + 1] - z) < rad * rad) return true;
      }
      return false;
    }
    // endpoint clusters → distance from the nearest landing, relaxed through the chain of viaduct pieces
    var epKey = new Map(), dist = [], scale = [], members = [];
    function ep(x, z) {
      var gx = Math.round(x / 1.5), gz = Math.round(z / 1.5);
      for (var ox = -1; ox <= 1; ox++) for (var oz = -1; oz <= 1; oz++) { var v = epKey.get((gx + ox) * 100003 + gz + oz); if (v !== undefined) return v; }
      var id = dist.length; dist.push(Infinity); scale.push(1); members.push([]); epKey.set(gx * 100003 + gz, id); return id;
    }
    for (a = 0; a < el.length; a++) {
      var R = el[a], n = R.n;
      R.e0 = ep(R.pts[0], R.pts[1]); R.e1 = ep(R.pts[n * 2 - 2], R.pts[n * 2 - 1]);
      members[R.e0].push(a); if (R.e1 !== R.e0) members[R.e1].push(a);
    }
    // distance along the viaduct from endpoint cluster `e` to the first ground-level way crossing underneath (≤ budget)
    function firstCrossing(e, from, travelled, budget, depth) {
      var best = Infinity, list = members[e];
      for (var q = 0; q < list.length; q++) {
        if (list[q] === from) continue;
        var R = el[list[q]], fwd = R.e0 === e, L = R.cum[R.n - 1], hitAt = Infinity;
        for (var sgi = 0; sgi < R.n - 1 && hitAt === Infinity; sgi++) {
          var k = fwd ? sgi : R.n - 2 - sgi;
          var ax = R.pts[k * 2], az = R.pts[k * 2 + 1], bx = R.pts[k * 2 + 2], bz = R.pts[k * 2 + 3];
          var s0 = fwd ? R.cum[k] : L - R.cum[k + 1], sl = R.cum[k + 1] - R.cum[k];
          if (travelled + s0 > budget) break;
          surface.each(Math.min(ax, bx), Math.min(az, bz), Math.max(ax, bx), Math.max(az, bz), function (o) {
            var S = surface.s, t = segHit(ax, az, bx, bz, S[o], S[o + 1], S[o + 2], S[o + 3]);
            if (t < 0) return;
            var W = roads[S[o + 4]], d = travelled + s0 + (fwd ? t : 1 - t) * sl;
            if (d < 12) return; // the road the ramp merges into
            d -= W.ci >= 8 ? W_RAIL / 2 + 0.75 : W.hw + W.sw;
            if (d < hitAt) hitAt = d;
          });
        }
        if (hitAt < best) best = hitAt;
        else if (hitAt === Infinity && depth < 4 && travelled + L < budget) {
          var d2 = firstCrossing(fwd ? R.e1 : R.e0, list[q], travelled + L, budget, depth + 1);
          if (d2 < best) best = d2;
        }
      }
      return best;
    }
    var m = 20; // ends close to the data edge continue in the neighbouring tile
    function inner(x, z) { return x > TX0 - m && x < TX1 + m && z > TZ0 - m && z < TZ1 + m; }
    for (a = 0; a < el.length; a++) {
      var R1 = el[a], n1 = R1.n;
      for (var end = 0; end < 2; end++) {
        var ex = end ? R1.pts[n1 * 2 - 2] : R1.pts[0], ez = end ? R1.pts[n1 * 2 - 1] : R1.pts[1], e = end ? R1.e1 : R1.e0;
        if (!inner(ex, ez) || near(grid, ex, ez, a, 1.5) || !near(land, ex, ez, -1, 3)) continue;
        var dc = firstCrossing(e, -1, 0, RAMP * CLEAR, 0), sc = 1;
        if (dc < RAMP * CLEAR) sc = RAMP / Math.max(24, dc / CLEAR);
        if (dist[e] !== 0 || sc > scale[e]) { dist[e] = 0; scale[e] = sc; }
      }
    }
    for (var it = 0; it < 8; it++) {
      var ch = false;
      for (a = 0; a < el.length; a++) {
        var R2 = el[a], L = R2.cum[R2.n - 1];
        if (dist[R2.e0] + L * scale[R2.e0] < dist[R2.e1]) { dist[R2.e1] = dist[R2.e0] + L * scale[R2.e0]; scale[R2.e1] = scale[R2.e0]; ch = true; }
        if (dist[R2.e1] + L * scale[R2.e1] < dist[R2.e0]) { dist[R2.e0] = dist[R2.e1] + L * scale[R2.e1]; scale[R2.e0] = scale[R2.e1]; ch = true; }
      }
      if (!ch) break;
    }
    for (a = 0; a < el.length; a++) {
      var R3 = el[a], L3 = R3.cum[R3.n - 1], d0 = dist[R3.e0], d1 = dist[R3.e1], s0 = scale[R3.e0], s1 = scale[R3.e1];
      R3.ys = new Float32Array(R3.n);
      for (var v = 0; v < R3.n; v++) {
        var d = Math.min(d0 + R3.cum[v] * s0, d1 + (L3 - R3.cum[v]) * s1), t = d >= RAMP ? 1 : d / RAMP;
        R3.ys[v] = ELEV_Y * (t * t * (3 - 2 * t));
      }
    }
  })();

  // ---- railways on the ground: fences along the outer edge of the track bed (open where a street or path crosses,
  //      beside platforms and between parallel tracks) and paved plates at the crossings.
  //      Where one of the two is a bridge, only the heights of their decks tell whether they meet there or pass over each
  //      other (js/water.js: apart). Such a place gets a number (cross: [x, z, deck of the track, arc length on it, deck of
  //      the way, arc length on it]); fences, plates and barriers that depend on it carry it (cond: their lists of numbers).
  var fences = [], plates = [], guards = [], cross = [], cond = [];
  (function () {
    var rails = [], OFF = RAIL_OFF, STEP = 2.5, a, q;
    for (a = 0; a < roads.length; a++) { var R = roads[a]; if (R.ci >= 8 && !R.tunnel && R.sub !== 'tram') rails.push(a); }
    if (!rails.length) return;
    var tracks = new SegGrid(16), ways = new SegGrid(24), plat = new SegGrid(16);
    for (a = 0; a < roads.length; a++) {
      var W = roads[a];
      if (W.ci >= 8) { if (!W.tunnel) tracks.addRoad(W, a); continue; }
      if (W.elevated) continue;
      if (W.ci === 7) {
        if (W.sub === 'platform') { plat.addRoad(W, a); continue; }
        if (W.tunnel) continue;
      } else if (W.tunnel && (W.ci === 0 || W.cum[W.n - 1] > 150)) continue; // long road tunnels pass far below the tracks
      ways.addRoad(W, a); // short underpasses of streets count as crossings, so they stay passable on foot
    }
    var pbb = platforms.map(function (r) { return bbox(r, r.length >> 1, [0, 0, 0, 0]); });
    function onPlatform(x, z) {
      for (var k = 0; k < platforms.length; k++) {
        var b = pbb[k];
        if (x < b[0] || x > b[2] || z < b[1] || z > b[3]) continue;
        if (pointInRing(platforms[k], platforms[k].length >> 1, x, z)) return true;
      }
      var hit = false;
      plat.each(x - 2.2, z - 2.2, x + 2.2, z + 2.2, function (o) { var S = plat.s; if (!hit && segDist(x, z, S[o], S[o + 1], S[o + 2], S[o + 3]) < roads[S[o + 4]].hw + 0.5) hit = true; });
      return hit;
    }
    function trackBeside(px, pz, ux, uz, sx, sz, self) {
      var hit = false;
      tracks.each(px - 8, pz - 8, px + 8, pz + 8, function (o) {
        var S = tracks.s;
        if (hit || S[o + 4] === self) return;
        var ax = S[o], az = S[o + 1], ex = S[o + 2] - ax, ez = S[o + 3] - az, l2 = ex * ex + ez * ez;
        var t = l2 > 0 ? ((px - ax) * ex + (pz - az) * ez) / l2 : 0; t = t < 0 ? 0 : t > 1 ? 1 : t;
        var vx = ax + ex * t - px, vz = az + ez * t - pz, lat = vx * sx + vz * sz;
        if (lat > 0.3 && lat < 7.5 * WF && Math.abs(vx * ux + vz * uz) < 2.5) hit = true;
      });
      return hit;
    }
    function arcAt(W, x, z) {
      var best = Infinity, s = 0;
      for (var v = 0; v < W.n - 1; v++) {
        var ax = W.pts[v * 2], az = W.pts[v * 2 + 1], ex = W.pts[v * 2 + 2] - ax, ez = W.pts[v * 2 + 3] - az, l2 = ex * ex + ez * ez;
        if (!(l2 > 0)) continue;
        var t = ((x - ax) * ex + (z - az) * ez) / l2; t = t < 0 ? 0 : t > 1 ? 1 : t;
        var dx = ax + ex * t - x, dz = az + ez * t - z, d2 = dx * dx + dz * dz;
        if (d2 < best) { best = d2; s = W.cum[v] + (W.cum[v + 1] - W.cum[v]) * t; }
      }
      return s;
    }
    // number of the place where track r and way w come together (−1: neither of them is a bridge there)
    var pairs = new Map();
    function crossOf(r, w, x, z) {
      var A = roads[r], B = roads[w];
      if (A.di < 0 && B.di < 0) return -1;
      var key = r * 65536 + w, l = pairs.get(key), c = cross.length / 6;
      if (!l) pairs.set(key, l = []);
      for (var k = 0; k < l.length; k++) { var o = l[k] * 6, dx = cross[o] - x, dz = cross[o + 1] - z; if (dx * dx + dz * dz < 100) return l[k]; }
      cross.push(x, z, A.di, A.di < 0 ? 0 : arcAt(A, x, z), B.di, B.di < 0 ? 0 : arcAt(B, x, z)); l.push(c);
      return c;
    }
    // pass 1: every place where a street or path crosses a track → opening radius along the track + a paved plate
    var xs = [], XG = 32, XS = 8, xg = new Squares(XG, BOX);
    for (var ri = 0; ri < rails.length; ri++) {
      var R1 = roads[rails[ri]];
      for (var sg = 0; sg < R1.n - 1; sg++) {
        (function (ax, az, bx, bz) {
          var sl = Math.sqrt((bx - ax) * (bx - ax) + (bz - az) * (bz - az));
          if (sl < 1e-6) return;
          ways.each(Math.min(ax, bx), Math.min(az, bz), Math.max(ax, bx), Math.max(az, bz), function (o) {
            var S = ways.s, t = segHit(ax, az, bx, bz, S[o], S[o + 1], S[o + 2], S[o + 3]);
            if (t < 0) return;
            var W = roads[S[o + 4]], wx = S[o + 2] - S[o], wz = S[o + 3] - S[o + 1], wl = Math.sqrt(wx * wx + wz * wz);
            if (wl < 1e-6) return;
            wx /= wl; wz /= wl;
            var ux = (bx - ax) / sl, uz = (bz - az) / sl, sn = Math.abs(ux * wz - uz * wx), cs = Math.abs(ux * wx + uz * wz);
            if (sn < 0.2) sn = 0.2;
            var half = W.hw + (W.ci <= 6 ? W.sw : 0) + 0.6, ix = ax + (bx - ax) * t, iz = az + (bz - az) * t;
            var id = xs.length / XS, cn = crossOf(rails[ri], S[o + 4], ix, iz);
            xs.push(ix, iz, Math.min(14, (half + OFF * cs) / sn + 0.3), ux, uz, rails[ri], S[o + 4], cn);
            xg.put(Math.floor(ix / XG), Math.floor(iz / XG), id);
            if (inTile(ix, iz)) plates.push(ix, iz, wx, wz, W.hw, Math.min(9, (W_RAIL / 2 + 0.2) / sn), W.ci <= 6 ? 0 : 1, cn);
          });
        })(R1.pts[sg * 2], R1.pts[sg * 2 + 1], R1.pts[sg * 2 + 2], R1.pts[sg * 2 + 3]);
      }
    }
    function inOpening(x, z, slack, skipWay) {
      var gx = Math.floor(x / XG), gz = Math.floor(z / XG);
      for (var ox = -2; ox <= 2; ox++) for (var oz = -2; oz <= 2; oz++) {
        for (var k = xg.first(gx + ox, gz + oz); k >= 0; k = xg.next[k]) {
          var o = xg.what[k] * XS, dx = xs[o] - x, dz = xs[o + 1] - z, g = xs[o + 2] - slack;
          if (xs[o + 6] !== skipWay && dx * dx + dz * dz < g * g) return true;
        }
      }
      return false;
    }
    // Why the fence of track r has a gap at (x, z) on the track, (qx, qz) on the fence line: null: it has none, []: a way
    // crosses or runs there, else the numbers of the places where a bridge may keep all those ways apart from the track
    function gapAt(r, x, z, qx, qz) {
      var out = null, hard = false, gx = Math.floor(x / XG), gz = Math.floor(z / XG);
      function add(c) { if (c < 0) hard = true; else if (!out) out = [c]; else if (out.indexOf(c) < 0) out.push(c); }
      for (var ox = -2; ox <= 2 && !hard; ox++) for (var oz = -2; oz <= 2 && !hard; oz++) {
        for (var k = xg.first(gx + ox, gz + oz); k >= 0; k = xg.next[k]) {
          var o = xg.what[k] * XS, dx = xs[o] - x, dz = xs[o + 1] - z;
          if (dx * dx + dz * dz < xs[o + 2] * xs[o + 2]) add(xs[o + 5] === r ? xs[o + 7] : crossOf(r, xs[o + 6], x, z));
        }
      }
      if (!hard) ways.each(qx - 12.5, qz - 12.5, qx + 12.5, qz + 12.5, function (o) { var S = ways.s, W = roads[S[o + 4]]; if (!hard && segDist(qx, qz, S[o], S[o + 1], S[o + 2], S[o + 3]) < W.hw + (W.ci <= 6 ? W.sw : 0) + 0.3) add(crossOf(r, S[o + 4], qx, qz)); });
      return hard ? [] : out && out.sort(function (a, b) { return a - b; });
    }
    function onWay(x, z) {
      var hit = false;
      ways.each(x - 12.5, z - 12.5, x + 12.5, z + 12.5, function (o) { var S = ways.s, W = roads[S[o + 4]]; if (!hit && segDist(x, z, S[o], S[o + 1], S[o + 2], S[o + 3]) < W.hw + (W.ci <= 6 ? W.sw : 0) + 0.3) hit = true; });
      return hit;
    }
    function onTrack(x, z) {
      var hit = false;
      tracks.each(x - 1, z - 1, x + 1, z + 1, function (o) { var S = tracks.s; if (!hit && segDist(x, z, S[o], S[o + 1], S[o + 2], S[o + 3]) < 1) hit = true; });
      return hit;
    }
    // pass 2: fences
    function fence(run, di) {
      if (run.length < (run.on ? 4 : 6)) return;
      run.di = di; run.co = cond.length; run.cn = run.on ? run.on.length : 0;
      if (run.on) for (var c = 0; c < run.on.length; c++) cond.push(run.on[c]);
      fences.push(run);
    }
    for (ri = 0; ri < rails.length; ri++) {
      var R2 = roads[rails[ri]], L = R2.cum[R2.n - 1];
      if (L < 1) continue;
      var m = Math.max(1, Math.ceil(L / STEP)), st = L / m;
      for (var side = -1; side <= 1; side += 2) {
        var run = [];
        run.on = null;
        for (var k = 0; k <= m; k++) {
          var s = k * st, pa = pointAt(R2.pts, R2.cum, R2.n, Math.max(0, s - 0.6)), pax = pa[0], paz = pa[1];
          var pb = pointAt(R2.pts, R2.cum, R2.n, Math.min(L, s + 0.6)), ux = pb[0] - pax, uz = pb[1] - paz, ul = Math.sqrt(ux * ux + uz * uz);
          var pp = pointAt(R2.pts, R2.cum, R2.n, s), px = pp[0], pz = pp[1], on = ul > 1e-6;
          if (on) {
            ux /= ul; uz /= ul;
            var sx = uz * side, sz = -ux * side, qx = px + sx * OFF, qz = pz + sz * OFF;
            var gap = null;
            if (trackBeside(px, pz, ux, uz, sx, sz, rails[ri]) || onPlatform(qx, qz) || onPlatform(qx + sx * 1.3, qz + sz * 1.3)) on = false;
            else { gap = gapAt(rails[ri], px, pz, qx, qz); if (gap && !gap.length) on = false; }
            if (on && run.length && String(gap) !== String(run.on)) {      // from here on it stands on another condition
              var next = gap ? [run[run.length - 2], run[run.length - 1]] : [];
              if (!gap) run.push(qx, qz);
              fence(run, R2.di);
              run = next;
            }
            if (on) { if (!run.length || gap) run.on = gap; run.push(qx, qz); }
          }
          if (!on || k === m) { fence(run, R2.di); run = []; run.on = null; }
        }
      }
    }
    // pass 3: at both ends of every opening an unseen barrier closes the track bed between the fence ends, so a
    // crossing leads across the line and not onto it
    for (var xi = 0; xi < xs.length; xi += XS) {
      var cx = xs[xi], cz = xs[xi + 1], g = xs[xi + 2], vx = xs[xi + 3], vz = xs[xi + 4], self = xs[xi + 5];
      for (var dir = -1; dir <= 1; dir += 2) {
        var gx = cx + vx * g * dir, gz = cz + vz * g * dir;
        if (!onTrack(gx, gz) || inOpening(gx, gz, 0.2, xs[xi + 6])) continue;
        var ext0 = trackBeside(gx, gz, vx, vz, -vz, vx, self) ? OFF + 1.75 * WF : OFF, ext1 = trackBeside(gx, gz, vx, vz, vz, -vx, self) ? OFF + 1.75 * WF : OFF;
        var line = [], bestRun = null, STEPS = 6;
        for (var wi = 0; wi <= STEPS; wi++) {
          var w = -ext0 + (ext0 + ext1) * wi / STEPS, lx = gx + vz * w, lz = gz - vx * w;
          if (onWay(lx, lz)) { if (line.length >= 4 && (!bestRun || line.length > bestRun.length)) bestRun = line; line = []; continue; }
          // where the barrier meets a fence line it turns along it for one fence step, so no slot is left at the corner
          var tx = lx + vx * dir * (STEP + 0.4), tz = lz + vz * dir * (STEP + 0.4);
          var turn = ((wi === 0 && ext0 === OFF) || (wi === STEPS && ext1 === OFF)) && !onWay(tx, tz) && !inOpening(tx - vz * w, tz + vx * w, 0, xs[xi + 6]);
          if (turn && wi === 0) line.push(tx, tz);
          line.push(lx, lz);
          if (turn && wi === STEPS) line.push(tx, tz);
        }
        if (line.length >= 4 && (!bestRun || line.length > bestRun.length)) bestRun = line;
        if (bestRun) { bestRun.di = roads[self].di; bestRun.co = cond.length; bestRun.cn = xs[xi + 7] >= 0 ? 1 : 0; if (bestRun.cn) cond.push(xs[xi + 7]); guards.push(bestRun); }
      }
    }
  })();

  // Heights along ways, for js/water.js, js/tracks.js and js/streets.js. A profile: where its points [arc length, height, …] begin, how
  // many, whether the heights are elevations (1) or above the ground (2: an expressway without data), its kind (js/structlevels.js),
  // and at which ends the knowledge about the way ends (js/waysplit.js); tl: the number of the profile and one of its tails (there), row by row
  var pf = [], pfi = [], tl = [];
  function profile(R) {
    if (R.pid !== undefined) return R.pid;
    var F = R.prof || R.deep;               // (deep: the floor of a tunnel that is open to both sides)
    if (!F && !R.ys) return (R.pid = -1);
    R.pid = pfi.length / 5;
    pfi.push(pf.length, F ? F.s.length : R.n, F ? 1 : 2, R.kind, F ? F.open : 0);
    if (R.prof && R.prof.tails) R.prof.tails.forEach(function (t) { tl.push(R.pid); for (var a = 0; a < 7; a++) tl.push(t[a]); });
    if (F) for (var a = 0; a < F.s.length; a++) pf.push(F.s[a], F.y[a]); else for (a = 0; a < R.n; a++) pf.push(R.cum[a], R.ys[a]);
    return R.pid;
  }
  // the ends of the decks whose height is measured, where they come to the ground: place, direction to the land, half the width, height
  // (a last piece of a few metres after another one lies on the bank as a rule: js/water.js; the bridge begins behind it)
  function bridgeHeads() {
    var out = [], is = function (d) { return d.prof && d.kind !== 4 && d.n > 1 && d.cls !== 'rail' && d.cls !== 'transit' && d.sub !== 'platform'; };
    decks.forEach(function (d) {
      if (!is(d)) return;
      [0, 1].forEach(function (e) {
        var nd = dnodes[e ? d.nb : d.na], long = d.cum[d.n - 1], q = d, o = e, w = d.hw + (d.sw || 0);
        if (!nd || nd.border || nd.deg !== 1 || !nd.land) return;
        if (long < 6) decks.forEach(function (v) { if (v !== d && is(v) && v.cum[v.n - 1] >= 6) { var m = e ? d.na : d.nb; if (dnodes[m].deg === 2 && (v.na === m || v.nb === m)) { q = v; o = v.nb === m ? 1 : 0; } } });
        var k = o ? q.n - 1 : 0, j = o ? k - 1 : 1, x = q.pts[k * 2], z = q.pts[k * 2 + 1], ux = x - q.pts[j * 2], uz = z - q.pts[j * 2 + 1], l = Math.sqrt(ux * ux + uz * uz);
        if (l > 0.01) out.push({ x: x, z: z, ux: ux / l, uz: uz / l, w: Math.max(w, q.hw + (q.sw || 0)), y: self.TWWays.heightAt(q.prof, q.cum[k]), long: q.cum[q.n - 1] });
      });
    });
    return out;
  }
  // ---- bucket roads (clipped per cell)
  var pieces = [];
  function forCells(x0, z0, x1, z1, fn) {
    if (x1 <= TX0 || x0 >= TX1 || z1 <= TZ0 || z0 >= TZ1) return;
    var c0 = cellX(x0), c1 = cellX(x1), r0 = cellZ(z0), r1 = cellZ(z1);
    for (var r = r0; r <= r1; r++) for (var c = c0; c <= c1; c++) fn(c, r);
  }
  for (i = 0; i < roads.length; i++) {
    (function (R) {
      bbox(R.pts, R.n, BB);
      var flags = (R.bridge ? 1 : 0) | (R.tunnel ? 2 : 0) | (R.oneway ? 4 : 0) | (R.elevated ? 8 : 0) | (R.surf || 0);
      var pid = profile(R), ci = S(R.cls), si = S(R.sub), ni = R.name ? S(R.name) : 0;
      forCells(BB[0], BB[1], BB[2], BB[3], function (c, r) {
        pieces.length = 0;
        clipLine(R.pts, R.n, null, xb[c], zb[r], xb[c + 1], zb[r + 1], pieces);
        for (var q = 0; q < pieces.length; q++) {
          var pc = pieces[q].p, m = pc.length >> 1, len = 0;
          for (var v = 1; v < m; v++) len += Math.sqrt((pc[v * 2] - pc[v * 2 - 2]) * (pc[v * 2] - pc[v * 2 - 2]) + (pc[v * 2 + 1] - pc[v * 2 - 1]) * (pc[v * 2 + 1] - pc[v * 2 - 1]));
          if (len < 0.05) continue;
          cells[r * K + c].r.push(pushCoords(pc, m * 2), m, ci, si, R.width, R.sw, flags, R.layer, ni, len, R.swSide, pid, R.di, pieces[q].s);
        }
      });
      // sidewalk strips: centreline runs between junction cuts, one record per side
      if (R.sw > 0) {
        var L = R.cum[R.n - 1];
        for (var side = 1; side >= -1; side -= 2) {
          if (swOn(R, side) <= 0) continue;
          var cuts = side > 0 ? R.cutL : R.cutR, iv = [];
          if (cuts) for (var a = 0; a < cuts.length; a += 2) iv.push([Math.max(0, cuts[a]), Math.min(L, cuts[a + 1])]);
          iv.sort(function (p1, p2) { return p1[0] - p2[0]; });
          var pos = 0, keep = [];
          for (a = 0; a < iv.length; a++) { if (iv[a][0] > pos + 0.4) keep.push(pos, iv[a][0]); if (iv[a][1] > pos) pos = iv[a][1]; }
          if (L > pos + 0.4) keep.push(pos, L);
          for (a = 0; a < keep.length; a += 2) {
            var sub = (keep[a] <= 0 && keep[a + 1] >= L) ? R.pts : sliceLine(R.pts, R.cum, R.n, keep[a], keep[a + 1]);
            var sn = sub.length >> 1;
            bbox(sub, sn, BB);
            (function (sub, sn, side, sk) {
              forCells(BB[0], BB[1], BB[2], BB[3], function (c, r) {
                pieces.length = 0;
                clipLine(sub, sn, null, xb[c], zb[r], xb[c + 1], zb[r + 1], pieces);
                for (var q = 0; q < pieces.length; q++) {
                  var pc = pieces[q].p;
                  if (pc.length < 4) continue;
                  cells[r * K + c].wk.push(pushCoords(pc, pc.length), pc.length >> 1, R.hw, R.sw, side, R.di, sk + pieces[q].s);
                }
              });
            })(sub, sn, side, Math.max(0, keep[a]));
          }
        }
      }
    })(roads[i]);
  }
  for (i = 0; i < fences.length + guards.length; i++) {
    (function (fl, kind) {
      var fn = fl.length >> 1;
      bbox(fl, fn, BB);
      forCells(BB[0], BB[1], BB[2], BB[3], function (c, r) {
        pieces.length = 0;
        clipLine(fl, fn, null, xb[c], zb[r], xb[c + 1], zb[r + 1], pieces);
        for (var q = 0; q < pieces.length; q++) {
          var pc = pieces[q].p;
          if (pc.length >= 4) cells[r * K + c][kind].push(pushCoords(pc, pc.length), pc.length >> 1, fl.di === undefined ? -1 : fl.di, fl.co, fl.cn);
        }
      });
    })(i < fences.length ? fences[i] : guards[i - fences.length], i < fences.length ? 'fn' : 'gd');
  }
  for (i = 0; i < plates.length; i += 8) {
    var xcell = cells[cellZ(plates[i + 1]) * K + cellX(plates[i])].xr;
    for (j = 0; j < 8; j++) xcell.push(plates[i + j]);
  }
  for (i = 0; i < patches.length; i += 12) {
    var pcell = cells[cellZ(patches[i + 1]) * K + cellX(patches[i])].pt;
    for (j = 0; j < 12; j++) pcell.push(patches[i + j]);
  }
  for (i = 0; i < jboxes.length; i += 3) {
    (function (x, z, r) {
      forCells(x - r - 1, z - r - 1, x + r + 1, z + r + 1, function (c, rr) { cells[rr * K + c].jx.push(x, z, r); });
    })(jboxes[i], jboxes[i + 1], jboxes[i + 2]);
  }
  for (i = 0; i < stops.length; i += 4) {
    var mxs = (stops[i] + stops[i + 2]) / 2, mzs = (stops[i + 1] + stops[i + 3]) / 2;
    if (!inTile(mxs, mzs)) continue;
    cells[cellZ(mzs) * K + cellX(mxs)].st.push(stops[i], stops[i + 1], stops[i + 2], stops[i + 3]);
  }

  // ---- polygons clipped per cell
  function bucketPoly(ring, key, extra, more) {
    var n = ring.length >> 1;
    bbox(ring, n, BB);
    var bx0 = BB[0], bz0 = BB[1], bx1 = BB[2], bz1 = BB[3];
    forCells(bx0, bz0, bx1, bz1, function (c, r) {
      var out;
      if (bx0 >= xb[c] && bx1 <= xb[c + 1] && bz0 >= zb[r] && bz1 <= zb[r + 1]) out = cleanRing(ring);
      else out = clipPoly(ring, n, xb[c], zb[r], xb[c + 1], zb[r + 1]);
      if (!out) return;
      var m = out.length >> 1;
      if (Math.abs(ringArea(out, m)) < 1.5) return;
      var rec = cells[r * K + c][key];
      rec.push(pushCoords(out, m * 2), m);
      if (extra !== undefined) rec.push(extra);
      if (more) for (var e = 0; e < more.length; e++) rec.push(more[e]);
    });
  }
  // the arc length along a deck at which a place lies beside it (its line goes on straight beyond the ends)
  function arcBeside(D, x, z) {
    var best = Infinity, s = 0;
    for (var a = 0; a + 1 < D.n; a++) {
      var ax = D.pts[a * 2], az = D.pts[a * 2 + 1], ex = D.pts[a * 2 + 2] - ax, ez = D.pts[a * 2 + 3] - az, l2 = ex * ex + ez * ez;
      if (l2 < 1e-9) continue;
      var t = ((x - ax) * ex + (z - az) * ez) / l2;
      if (a > 0 && t < 0) t = 0;
      if (a + 2 < D.n && t > 1) t = 1;
      var qx = x - ax - ex * t, qz = z - az - ez * t, d = qx * qx + qz * qz;
      if (d < best) { best = d; s = D.cum[a] + Math.sqrt(l2) * t; }
    }
    return s;
  }
  // A paved area that reaches over water, as a whole: is it a bridge? Then at least 30 % of it lies over water, and most of what
  // some deck has over water runs inside it: [that deck, the arc lengths along it between which the area is over water]
  function areaBridge(ring, n, wet) {
    var b = [0, 0, 0, 0], inside = 0, w = 0, best = 0, di = -1, lo = Infinity, hi = -Infinity, q, v, x, z;
    bbox(ring, n, b);
    for (q = 0; q < 576; q++) {
      x = b[0] + (b[2] - b[0]) * (q % 24 + 0.5) / 24; z = b[1] + (b[3] - b[1]) * (Math.floor(q / 24) + 0.5) / 24;
      if (pointInRing(ring, n, x, z)) { inside++; if (waterAt(x, z) >= 0) w++; }
    }
    wet.share = inside ? w / inside : 0;
    if (wet.share < 0.3) return null;
    for (q = 0; q < decks.length; q++) {
      var D = decks[q], all = 0, own = 0;
      if (D.ci >= 8) continue;                                      // (a railway)
      for (v = 0; v + 1 < D.wet.length; v += 2) for (var m = Math.max(1, Math.ceil((D.wet[v + 1] - D.wet[v]) / 2)), k = 0; k < m; k++) {
        var p = pointAt(D.pts, D.cum, D.n, D.wet[v] + (D.wet[v + 1] - D.wet[v]) * (k + 0.5) / m), l = (D.wet[v + 1] - D.wet[v]) / m;
        all += l;
        if (p[0] > b[0] && p[0] < b[2] && p[1] > b[1] && p[1] < b[3] && pointInRing(ring, n, p[0], p[1])) own += l;
      }
      if (own * 2 >= all && own > best) { best = own; di = q; }
    }
    if (di < 0) return null;
    var put = function (x, z) { var s = arcBeside(decks[di], x, z); if (s < lo) lo = s; if (s > hi) hi = s; }, Q = shoreGrid.s;
    for (q = 0, v = n - 1; q < n; v = q++) {
      if (waterAt(ring[q * 2], ring[q * 2 + 1]) >= 0) put(ring[q * 2], ring[q * 2 + 1]);
      shoreGrid.each(Math.min(ring[v * 2], ring[q * 2]), Math.min(ring[v * 2 + 1], ring[q * 2 + 1]), Math.max(ring[v * 2], ring[q * 2]), Math.max(ring[v * 2 + 1], ring[q * 2 + 1]), function (o) {
        var h = segHit(ring[v * 2], ring[v * 2 + 1], ring[q * 2], ring[q * 2 + 1], Q[o], Q[o + 1], Q[o + 2], Q[o + 3]);
        if (h >= 0) put(ring[v * 2] + (ring[q * 2] - ring[v * 2]) * h, ring[v * 2 + 1] + (ring[q * 2 + 1] - ring[v * 2 + 1]) * h);
      });
    }
    shoreGrid.each(b[0], b[1], b[2], b[3], function (o) { if (pointInRing(ring, n, Q[o], Q[o + 1])) put(Q[o], Q[o + 1]); });
    return hi > lo ? [di, lo, hi] : null;
  }
  // paved areas. flag: 0 on the ground; 1 a small part of it reaches over water; −1 a pier, or nearly all of it is over water
  // (both followed by the place where its outline leaves the land, NaN where it never touches it); 2 + d the outline of the
  // bridge with deck d; −2 − d a bridge that is mapped as an area, with deck d running along it (followed by the arc lengths of
  // that one between which the area is over water). It is decided once for the whole outline: every cell says the same.
  for (i = 0; i < areas.length; i++) {
    var ag = areas[i].ring, an = ag.length >> 1, af = 0, alx = NaN, alz = NaN;
    bbox(ag, an, BB);
    if (areas[i].kind === 'bridge') {
      for (j = 0; j < decks.length && !af; j++) {
        var am = pointAt(decks[j].pts, decks[j].cum, decks[j].n, decks[j].cum[decks[j].n - 1] / 2);
        if (am[0] > BB[0] && am[0] < BB[2] && am[1] > BB[1] && am[1] < BB[3] && pointInRing(ag, an, am[0], am[1])) af = 2 + j;
      }
    } else if (BB[0] < WBB[2] && BB[2] > WBB[0] && BB[1] < WBB[3] && BB[3] > WBB[1]) {
      for (j = 0, k = an - 1; j < an && alx !== alx; k = j++) {
        if (waterAt(ag[j * 2], ag[j * 2 + 1]) >= 0) af = 1;
        shoreGrid.each(Math.min(ag[k * 2], ag[j * 2]), Math.min(ag[k * 2 + 1], ag[j * 2 + 1]), Math.max(ag[k * 2], ag[j * 2]), Math.max(ag[k * 2 + 1], ag[j * 2 + 1]), function (o) {
          var Q = shoreGrid.s, h = segHit(ag[k * 2], ag[k * 2 + 1], ag[j * 2], ag[j * 2 + 1], Q[o], Q[o + 1], Q[o + 2], Q[o + 3]);
          if (h >= 0) { af = 1; alx = ag[k * 2] + (ag[j * 2] - ag[k * 2]) * h; alz = ag[k * 2 + 1] + (ag[j * 2 + 1] - ag[k * 2 + 1]) * h; }
        });
      }
      if (af && areas[i].kind === 'pier') af = -1;
      else if (af) {
        var aw = { share: 0 }, ab = areaBridge(ag, an, aw);
        if (ab) { af = -2 - ab[0]; alx = ab[1]; alz = ab[2]; } else if (aw.share > 0.8) af = -1;
      }
    }
    bucketPoly(ag, 'ar', S(areas[i].kind), [af, alx, alz]);
  }

  // open water: one ring per body and cell, islands joined to it by a seam; the shore runs, cut the same way
  // (waterways mapped as a line go out as that line, see below)
  for (i = 0; i < bodies.length; i++) if (bodies[i].cls !== 4) bucketPoly(seamRing(bodies[i].o, bodies[i].holes), 'w', i);
  // (kind 1: a railing, i.e. a stretch of a shore run with 0.5 m of land behind it; kind 2: a mouth, with the run beside it;
  // kind 3: a contact, with 4096 · the body on its right + the one on its left instead of a run)
  for (i = 0; i < mouths.length; i++) { mouths[i].kind = 2; mouths[i].id = shore.indexOf(mouths[i].run); }
  for (i = 0; i < contacts.length; i++) mouths.push({ p: contacts[i].p, id: contacts[i].b * 4096 + contacts[i].o, kind: 3 });
  for (i = 0; i < rails.length; i++) mouths.push({ p: rails[i], id: rails[i].run, kind: 1 });
  for (i = 0; i < shore.length + mouths.length; i++) {
    if (i < shore.length && bodies[shore[i].b].cls === 4) continue;
    (function (p, id, kind) {
      var n = p.length >> 1;
      bbox(p, n, BB);
      forCells(BB[0], BB[1], BB[2], BB[3], function (c, r) {
        pieces.length = 0;
        clipLine(p, n, null, xb[c], zb[r], xb[c + 1], zb[r + 1], pieces);
        for (var q = 0; q < pieces.length; q++) cells[r * K + c].sh.push(pushCoords(pieces[q].p, pieces[q].p.length), pieces[q].p.length >> 1, id, pieces[q].s, kind);
      });
    })(i < shore.length ? shore[i].p : mouths[i - shore.length].p, i < shore.length ? i : mouths[i - shore.length].id, i < shore.length ? 0 : mouths[i - shore.length].kind);
  }
  // what js/water.js needs to find the levels, the bank tops and the heights of the decks
  var wt = { body: [], key: [], run: [], touch: [], deck: [], wet: [], over: [], node: [], lead: [], way: [], line: [], lim: [], cross: cross, cond: cond, rural: rural, dp: [], low: [], pf: null, pfi: null, tl: null };
  for (i = 0; i < contacts.length; i++) wt.touch.push(contacts[i].b, contacts[i].o);
  for (i = 0; i < bodies.length; i++) {
    var wb = bodies[i], wr = wb.idx.bb;
    wt.body.push(wb.cls, wb.moat ? 1 : wb.cls === 1 && builtOutline(wb.o) ? 2 : 0, wb.len > 0 ? 2 * wb.area / wb.len : 0, wt.key.length / 3, wb.keys.length / 3, wr[0], wr[1], wr[2], wr[3], wb.grp, wb.area, +wb.id || 0);
    for (j = 0; j < wb.keys.length; j++) wt.key.push(wb.keys[j]);
    if (wb.pts) {
      wt.line.push(pushCoords(wb.pts, wb.pts.length), wb.pts.length >> 1, i, wb.hw, wt.lim.length, wr[0], wr[1], wr[2], wr[3]);
      for (j = 0; j < wb.lim.length; j++) wt.lim.push(wb.lim[j]);
    }
  }
  for (i = 0; i < shore.length; i++) {
    if (bodies[shore[i].b].cls === 4) { wt.run.push(0, 0, shore[i].b, 0, 0, 0, 0, 0); continue; }
    bbox(shore[i].p, shore[i].p.length >> 1, BB);
    wt.run.push(pushCoords(shore[i].p, shore[i].p.length), shore[i].p.length >> 1, shore[i].b, shore[i].closed ? 1 : 0, BB[0], BB[1], BB[2], BB[3]);
  }
  for (i = 0; i < decks.length; i++) {
    var dk = decks[i];
    wt.deck.push(pushCoords(dk.pts, dk.n * 2), dk.n, dk.na, dk.nb, dk.hw, dk.sw, dk.swSide, dk.deck, dk.ci, wt.wet.length, dk.wet.length, wt.over.length, dk.over ? dk.over.length : 0);
    for (j = 0; j < dk.wet.length; j++) wt.wet.push(dk.wet[j]);
    if (dk.over) for (j = 0; j < dk.over.length; j++) wt.over.push(dk.over[j]);
    wt.dp.push(profile(dk));
  }
  for (i = 0; i < dnodes.length; i++) {
    var ld = dnodes[i].lead || [];
    wt.node.push(dnodes[i].x, dnodes[i].z, dnodes[i].border ? 2 : dnodes[i].deg > 1 ? 1 : 0, dnodes[i].land, dnodes[i].comp);
    wt.lead.push(wt.way.length, ld.length >> 1);
    for (j = 0; j < ld.length; j++) wt.way.push(ld[j]);
  }
  // (streets in cuttings and underpasses, [ax, az, bx, bz, height, height, half its width]: how far the ground below a bridge goes down)
  roads.forEach(function (R) {
    if (R.prof && !R.bridge && !R.tunnel && R.kind >= 5 && R.ci !== 0) for (var j = 0; j + 1 < R.n; j++) wt.low.push(R.pts[j * 2], R.pts[j * 2 + 1], R.pts[j * 2 + 2], R.pts[j * 2 + 3], self.TWWays.heightAt(R.prof, R.cum[j]), self.TWWays.heightAt(R.prof, R.cum[j + 1]), R.width / 2 + R.sw);
  });
  wt.pf = pf; wt.pfi = pfi; wt.tl = tl;
  // retaining walls that would stand in one of these streets (js/wallfit.js)
  if (known && known.walls && self.TWWallFit) { try { standWalls(known.walls, roads, fronts, bridgeHeads()); } catch (e) { /* (they stay where they are) */ } }
  for (k in wt) if (wt[k].length !== undefined) wt[k] = new Float64Array(wt[k]);

  // green: landcover + park
  var lf = feats('landcover');
  for (fi = 0; fi < lf.length; fi++) {
    f = lf[fi];
    if (f.type !== 3) continue;
    var lc = f.props['class'], ls = f.props.subclass || '', gk;
    if (lc === 'wood') gk = 1;
    else if (lc === 'grass') gk = (ls === 'park' || ls === 'garden' || ls === 'recreation_ground' || ls === 'village_green' || ls === 'flowerbed') ? 0 : 2;
    else if (lc === 'farmland') gk = 3;
    else if (lc === 'sand') gk = 4;
    else if (lc === 'wetland') gk = 2;
    else continue;
    for (j = 0; j < f.geom.length; j++) {
      if (f.geom[j].length < 6) continue;
      var gr = toWorld(f.geom[j], true);
      if (gr.length >= 6 && ringArea(gr, gr.length >> 1) > 3) bucketPoly(gr, 'g', gk);
    }
  }
  var uf = feats('landuse');
  for (fi = 0; fi < uf.length; fi++) {
    f = uf[fi];
    var lk = LU_KINDS[f.props['class']];
    if (f.type !== 3 || !lk) continue;
    for (j = 0; j < f.geom.length; j++) {
      if (f.geom[j].length < 6) continue;
      var ur = toWorld(f.geom[j], true);
      if (ur.length >= 6 && ringArea(ur, ur.length >> 1) > 3) bucketPoly(ur, 'lu', lk);
    }
  }

  // ---- points
  var pf = feats('poi');
  for (fi = 0; fi < pf.length; fi++) {
    f = pf[fi];
    if (f.type !== 1 || !f.geom.length) continue;
    var ppx = X(f.geom[0][0]), ppz = Z(f.geom[0][1]);
    if (!inTile(ppx, ppz)) continue;
    cells[cellZ(ppz) * K + cellX(ppx)].pois.push({ x: ppx, z: ppz, name: f.props.name ? String(f.props.name) : '', cls: f.props['class'] || '', sub: f.props.subclass || '', rank: +f.props.rank || 99 });
  }
  for (i = 0; i < cells.length; i++) {
    var pl = cells[i].pois;
    if (pl.length > 220) { pl.sort(function (a, b) { return (b.sub === 'subway_entrance') - (a.sub === 'subway_entrance') || a.rank - b.rank; }); pl.length = 220; }
  }
  var plf = feats('place');
  for (fi = 0; fi < plf.length; fi++) {
    f = plf[fi];
    if (f.type !== 1 || !f.geom.length || !f.props.name) continue;
    var plx = X(f.geom[0][0]), plz = Z(f.geom[0][1]);
    if (!inTile(plx, plz)) continue;
    var plo = { x: plx, z: plz, name: String(f.props.name), cls: f.props['class'] || '' };
    cells[cellZ(plz) * K + cellX(plx)].places.push(plo);
    tilePlaces.push(plo);
  }

  var packed = packCells(cells);
  return {
    tx: tx, ty: ty, K: K, coords: CB.slice(0, CN), strs: strs, xb: xb, zb: zb,
    kinds: KINDS.length, nums: packed.nums, idx: packed.idx, cells: packed.cells, places: tilePlaces, water: wt, known: !!known
  };
}

// ---------------------------------------------------------------------------------------------
// Networking
// ---------------------------------------------------------------------------------------------
function sleep(ms) { return new Promise(function (r) { setTimeout(r, ms); }); }
// What arrives is counted here and reported to the page twice a second: whoever waits for it can tell a slow link from a dead one.
var heard = 0, told = 0, fresh = 0;
function news(n, last) { heard = Date.now(); fresh += n; if (last || heard - told > 500) { told = heard; peer.postMessage({ type: 'net', bytes: fresh }); fresh = 0; } }
var packed = 0.6;                 // bytes on the wire per byte of a map tile as it arrives here, unpacked by the browser (corrected by every tile)
// → { status, ok, data: ArrayBuffer (null unless ok) }. The body is read piece by piece. A request is given up when nothing arrives
// for `quiet` ms, neither for it nor for another one of this worker (they may be served in turn), or nothing for it alone for three
// times as long; a slow link that still delivers is left alone, however long it takes. (js/terrainworker.js loads by the same rule.)
function fetchT(url, quiet, signal) {
  var ctl = typeof AbortController !== 'undefined' ? new AbortController() : null, last = Date.now(), timer = 0;
  function stop() { if (ctl) ctl.abort(); }
  function end() { clearInterval(timer); if (signal) signal.removeEventListener('abort', stop); }
  if (ctl) timer = setInterval(function () { var t = Date.now(); if (t - Math.max(last, heard) > quiet || t - last > 3 * quiet) stop(); }, 1000);
  if (signal) { if (signal.aborted) stop(); else signal.addEventListener('abort', stop); }
  return fetch(url, ctl ? { signal: ctl.signal } : undefined).then(function (r) {
    last = Date.now(); news(0);
    if (!r.ok || r.status === 204) return { status: r.status, ok: r.ok, data: null };
    if (!r.body || !r.body.getReader) return r.arrayBuffer().then(function (b) { news(b.byteLength * packed, true); return { status: r.status, ok: true, data: b }; });
    var rd = r.body.getReader(), parts = [], n = 0, wire = +r.headers.get('content-length') || 0;
    function next() {
      return rd.read().then(function (c) {
        if (!c.done) { parts.push(c.value); n += c.value.length; last = Date.now(); news(c.value.length * packed); return next(); }
        news(wire ? wire - n * packed : 0, true);
        if (wire && n > 50000) packed = Math.min(1, wire / n);
        var u = new Uint8Array(n);
        for (var i = 0, o = 0; i < parts.length; i++) { u.set(parts[i], o); o += parts[i].length; }
        return { status: r.status, ok: true, data: u.buffer };
      });
    }
    return next();
  }).then(function (v) { end(); return v; }, function (e) { end(); throw e; });
}
function template(force) {
  if (force) tplPromise = null;
  if (!tplPromise) {
    tplPromise = fetchT(CFG.tilejson, 15000).then(function (r) {
      if (!r.data) throw new Error('TileJSON HTTP ' + r.status);
      return JSON.parse(utf8.decode(r.data));
    }).then(function (j) {
      if (!j || !j.tiles || !j.tiles[0]) throw new Error('TileJSON has no tile URL');
      tplValue = j.tiles[0];
      return tplValue;
    });
    tplPromise.catch(function () { tplPromise = null; });
  }
  return tplPromise;
}
function fetchTile(tx, ty, signal) {
  var attempt = 0, refreshed = false;
  function once() {
    return template(false).then(function (tpl) {
      var url = tpl.replace('{z}', '14').replace('{x}', String(tx)).replace('{y}', String(ty));
      return fetchT(url, 25000, signal).then(function (r) {
        if (r.status === 204) return null;
        if (r.status === 404) {
          // either a genuinely empty tile, or the weekly dataset version rolled over: re-resolve once
          if (refreshed) return null;
          refreshed = true;
          return template(true).then(function (t2) { return t2 === tpl ? null : once(); });
        }
        if (!r.ok) throw new Error('HTTP ' + r.status);
        return r.data.byteLength ? r.data : null;
      });
    });
  }
  function loop() {
    return once().catch(function (err) {
      attempt++;
      if (attempt >= 3 || (signal && signal.aborted)) throw err;
      return sleep(attempt === 1 ? 700 : 1800).then(loop);
    });
  }
  return loop();
}

function transferList(d) {
  var w = d.water;
  return [d.coords.buffer, d.xb.buffer, d.zb.buffer, d.nums.buffer, d.idx.buffer, w.body.buffer, w.key.buffer, w.run.buffer, w.deck.buffer, w.wet.buffer, w.over.buffer, w.node.buffer, w.lead.buffer, w.way.buffer, w.line.buffer, w.lim.buffer, w.cross.buffer, w.cond.buffer, w.dp.buffer, w.low.buffer, w.pf.buffer, w.pfi.buffer, w.tl.buffer];
}

var jobs = {};                    // id → AbortController of a tile being loaded
var owed = {};                    // id → timer of a tile that was sent without its structure data
// A tile that had to be built from the map alone, because its structure data did not come in time or the request failed: when it is here, the
// tile is made again with it and sent a second time (late: true; js/cellbuilder.js builds its cells anew)
function owe(m, buf) {
  var n = 0;
  owed[m.id] = 1;
  (function ask() {
    known.retry(m.tx, m.ty).then(function (t) {
      if (!owed[m.id]) return;                                          // (cancelled; the tile may be wanted again by now)
      if (t === undefined) { owed[m.id] = setTimeout(ask, n++ ? LATE_AGAIN : 500); return; }
      delete owed[m.id];
      if (!t) return;                                                   // (there is nothing about this tile)
      var data = processTile(buf, m.tx, m.ty, t), g = known.give(m.tx, m.ty);
      peer.postMessage({ type: 'tile', id: m.id, tx: m.tx, ty: m.ty, ok: true, late: true, data: data, struct: g && g.data }, transferList(data).concat(g ? g.buffers : []));
    }).catch(function () { delete owed[m.id]; });                       // (it stays as it is)
  })();
}
self.__processTile = processTile; // exposed for the main-thread fallback / tooling
// Tiles that are here are worked out in the order in which they were asked for (the first one is where somebody waits), one at a time, and between
// two of them the messages are heard. One that was asked for earlier and is still on its way is waited for no longer than FIRST ms.
var FIRST = 300, come = [], turn = 0;
function waits() { return come.length > 0; }
function next() { if (!turn && come.length) turn = setTimeout(work, 0); }
function work() {
  turn = 0;
  if (!come.length) return;
  come.sort(function (a, b) { return a.m.id - b.m.id; });
  var c = come[0], left = c.t + FIRST - Date.now(), k;
  if (left > 0) for (k in jobs) if (+k < c.m.id) { turn = setTimeout(work, Math.min(left, 25)); return; }
  come.shift(); c.go(); next();
}

self.onmessage = function (e) {
  var m = e.data;
  if (lame) return;
  // (this is the second worker, beside one that has everything: without its scripts it would send tiles that lack what those of the other one have.
  // It says so, by failing, and is ended: js/celllink.js)
  if (m.type === 'spare') { if (self.TWStruct && self.TWWays && self.TWWallFit) return; lame = true; throw new Error('scripts are missing'); }
  if (m.type === 'port') { peer = e.ports[0]; peer.onmessage = self.onmessage; return; }
  if (m.type === 'init') {
    var same = known && m.structBase === CFG.structBase;
    for (var k in m) if (k !== 'type' && m[k] != null) CFG[k] = m[k];
    applyScale();
    if (!same && CFG.structBase && self.TWStruct && self.TWWays && WS === 1) known = self.TWStruct.worker({ base: CFG.structBase, query: '?v=11', news: news });
    if (!known && CFG.structBase && WS === 1) peer.postMessage({ type: 'lame' });      // (no second worker beside this one, for the same reason)
    return;
  }
  if (m.type === 'cancel') {
    if (owed[m.id]) { clearTimeout(owed[m.id]); delete owed[m.id]; if (known) known.drop(m.tx, m.ty); }
    for (var q = 0; q < come.length; q++) if (come[q].m.id === m.id) { come.splice(q, 1); if (known) known.drop(m.tx, m.ty); break; }
    if (jobs[m.id]) { jobs[m.id].abort(); if (known) known.drop(m.tx, m.ty); }
    return;
  }
  if (m.type === 'ahead') { if (!asked) load(ahead = { id: 0, tx: m.tx, ty: m.ty, held: [] }); return; }
  if (m.type === 'load') {
    var a = ahead;
    ahead = null; asked = true;
    var mine = a && a.tx === m.tx && a.ty === m.ty, last = a && a.held[a.held.length - 1];
    if (mine && last && last[0].ok === false) a = null;                  // (it has failed: asked for anew, as if nobody had been before)
    if (a && mine) {
      a.id = m.id; a.since = Date.now();
      if (jobs[0]) { jobs[m.id] = jobs[0]; delete jobs[0]; }
      for (var h = 0; h < a.held.length; h++) tell(a, a.held[h][0], a.held[h][1]);
      a.held = null;
      if (a.buf !== undefined) { owe(a, a.buf); a.buf = undefined; }
      return;
    }
    if (a) { if (jobs[0]) jobs[0].abort(); for (var n = 0; n < come.length; n++) if (come[n].m === a) { come.splice(n, 1); break; } if (known) known.drop(a.tx, a.ty); }
    load(m);
  }
};
// The page asks for the tile the game begins in before the cell worker is there to do it (js/early.js, 'ahead'): its answers wait for the request
// that names it.
var ahead = null, asked = false;      // (asked: the cell worker was quicker)
var lame = false;                     // a second worker without all of its scripts
function tell(m, d, list) { d.id = m.id; if (m.id) peer.postMessage(d, list || []); else if (m === ahead) m.held.push([d, list]); }
function load(m) {
  var ctl = typeof AbortController !== 'undefined' ? new AbortController() : null;
  if (ctl) jobs[m.id] = ctl;
  if (known) known.begin(m.tx, m.ty, waits);
  fetchTile(m.tx, m.ty, ctl && ctl.signal).then(function (buf) {
    return known ? known.ready(m.tx, m.ty, KNOW_WAIT).then(function (t) { return [buf, t]; }, function () { return [buf, null]; }) : [buf, null];
  }).then(function (r) {
    // (cancelled while only the structure data was still missing: whoever wants the tile by now shares that with this request, and must find it untouched)
    if (ctl && ctl.signal.aborted) throw new Error('cancelled');
    delete jobs[m.id];
    tell(m, { type: 'here', tx: m.tx, ty: m.ty });
    return new Promise(function (go) { come.push({ m: m, t: Date.now(), go: function () { go(r); } }); next(); });
  }).then(function (r) {
    var data;
    try { data = processTile(r[0], m.tx, m.ty, r[1]); } catch (e) { if (!r[1]) throw e; data = processTile(r[0], m.tx, m.ty, null); }      // (nothing in the structure data may cost the tile)
    var g = r[1] ? known.give(m.tx, m.ty) : null;
    tell(m, { type: 'tile', tx: m.tx, ty: m.ty, ok: true, owed: r[1] === undefined, data: data, struct: g && g.data }, transferList(data).concat(g ? g.buffers : []));
    if (r[1] === undefined) { if (m.id) owe(m, r[0]); else m.buf = r[0]; }
  }).catch(function (err) {
    if (ctl && jobs[m.id] === ctl) delete jobs[m.id];
    // (asked for by the page, and taken over by the cell worker during the last of its attempts: that one's own begin now)
    if (m.since && Date.now() - m.since < 2500 && !(ctl && ctl.signal.aborted)) { m.since = 0; load(m); return; }
    tell(m, { type: 'tile', tx: m.tx, ty: m.ty, ok: false, error: String((err && err.message) || err) });
  });
}
