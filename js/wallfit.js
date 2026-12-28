// Retaining walls and the streets of the map. The walls are measured (js/walldata.js), the middle lines of the streets come from the
// map and are often a metre off, and their widths are those of their class: some walls would stand on the pavement that is drawn, or
// in the carriageway. fit() moves such a wall back to the edge of the street, or takes the piece out where it stands so deep in the
// street that one of the two must be wrong. Between two streets side by side at different heights (the carriageways of a slope road) the
// wall is right and stays, midway between them.
//
// A plain script for the tile worker (it puts TWWallFit on globalThis) and for Node; no imports. It is run once for each map tile, with
// the streets of that tile alone, so all cells that look at a wall find it at the same place. Points on the border of the tile stay.
(function (root) {
  'use strict';
  var CELL = 16, STEP = 2, DEEP = 2.5, SHARE = 0.75, FREE = 0.06;     // looked at every STEP metres; pushed out from as deep as DEEP metres (in a narrow lane SHARE of its half width), FREE metres beyond the edge

  // Squares of CELL metres over the walls of a tile (those that count here). at[]: 0 where nobody will ever ask, because no wall stands in the
  // square; put() keeps a number for a square, in the order they come: the first one is head[square] - 1, the one after entry e is next[e].
  function walls(T, p) { var m = T.mark[p]; return m === 0 || m === 3 || m === 4 || m === 6; }
  function Squares(T, wide) {
    var P = T.P, x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity, p, k, e, x, z; this.any = false;
    for (p = 0; p < T.parts; p++) if (walls(T, p)) for (k = T.first[p], e = k + T.count[p]; k < e; k++) { x = P[k * 2]; z = P[k * 2 + 1]; if (x < x0) x0 = x; if (x > x1) x1 = x; if (z < z0) z0 = z; if (z > z1) z1 = z; this.any = true; }
    this.u0 = this.any ? Math.floor(x0 / CELL) - wide : 0; this.v0 = this.any ? Math.floor(z0 / CELL) - wide : 0; this.w = this.any ? Math.floor(x1 / CELL) + wide + 1 - this.u0 : 0; this.h = this.any ? Math.floor(z1 / CELL) + wide + 1 - this.v0 : 0;
    this.at = new Uint8Array(this.w * this.h); this.head = new Int32Array(this.w * this.h); this.tail = new Int32Array(this.w * this.h); this.next = []; this.what = [];
  }
  Squares.prototype.put = function (c, i) { var e = this.next.length; this.next.push(-1); this.what.push(i); if (this.head[c]) this.next[this.tail[c]] = e; else this.head[c] = e + 1; this.tail[c] = e; };
  // marks the squares with a wall, and those around them
  Squares.prototype.mark = function (T, wide) {
    var P = T.P, u0 = this.u0, v0 = this.v0, w = this.w, at = this.at;
    for (var p = 0; p < T.parts; p++) if (walls(T, p)) for (var k = T.first[p], e = k + T.count[p] - 1; k < e; k++) {
      var ax = P[k * 2], az = P[k * 2 + 1], bx = P[k * 2 + 2], bz = P[k * 2 + 3], a0 = Math.floor((ax < bx ? ax : bx) / CELL) - u0 - wide, a1 = Math.floor((ax < bx ? bx : ax) / CELL) - u0 + wide, b0 = Math.floor((az < bz ? az : bz) / CELL) - v0 - wide, b1 = Math.floor((az < bz ? bz : az) / CELL) - v0 + wide;
      for (var b = b0; b <= b1; b++) for (var a = a0; a <= a1; a++) at[b * w + a] = 1;
    }
    return this;
  };

  /** T: walls of a tile; roads: [{ pts, n, width, sw, swSide, skip }]. Changes T; tells what it did: { moved, cut } in metres of wall */
  function fit(T, roads) {
    var G = null, S = [], N = 0, i, j, k, p, u, v, l, out = { moved: 0, cut: 0, most: 0 };          // S: 10 numbers for each piece of a street
    for (i = 0; i < roads.length; i++) {
      var R = roads[i], q = R.pts, L = R.width / 2 + R.sw, M = L + 1.5, own = -1; if (R.skip) continue;
      // (a wall is moved by a few metres at most: it asks in its own squares and those next to them)
      if (!G) { G = new Squares(T, 1).mark(T, 1); if (!G.any) return out; }
      for (k = 0; k + 1 < R.n; k++) {
        var ax = q[k * 2], az = q[k * 2 + 1], ex = q[k * 2 + 2] - ax, ez = q[k * 2 + 3] - az, e = Math.sqrt(ex * ex + ez * ez); if (e < 1e-3) continue;
        var u0 = Math.max(0, Math.floor((Math.min(ax, ax + ex) - M) / CELL) - G.u0), u1 = Math.min(G.w - 1, Math.floor((Math.max(ax, ax + ex) + M) / CELL) - G.u0), v0 = Math.max(0, Math.floor((Math.min(az, az + ez) - M) / CELL) - G.v0), v1 = Math.min(G.h - 1, Math.floor((Math.max(az, az + ez) + M) / CELL) - G.v0), used = false;
        for (v = v0; v <= v1; v++) for (u = u0; u <= u1; u++) if (G.at[v * G.w + u]) { G.put(v * G.w + u, N * 10); used = true; }
        if (!used) continue;
        // (a street that goes on over a bridge is on top of the abutment, not in its way)
        if (own < 0) own = overBridge(T, q, R.n);
        S.push(ax, az, ex / e, ez / e, e, L, R.swSide === 1 ? R.width / 2 : L, i, R.width / 2, own); N++;
      }
    }
    if (!N) return out;
    S = new Float64Array(S); var gu = G.u0, gv = G.v0, gw = G.w, gh = G.h, head = G.head, next = G.next, what = G.what;
    // how deep a place lies in the footprint of a street (D; negative: outside), the way out (NX, NZ), and whether that is too deep to be moved
    var D = 0, NX = 0, NZ = 0, FAR = false, MID = false, IN = 2.4, CARS = 2.95, HEAD = false;      // HEAD: it is an abutment, those stand where heads() has put them
    function depth(x, z) {
      var u = Math.floor(x / CELL) - gu, v = Math.floor(z / CELL) - gv, h = u < 0 || v < 0 || u >= gw || v >= gh ? 0 : head[v * gw + u], e, s, t, cr, d, w, b = -1, lane = 0, sg; D = -1e9; FAR = MID = false; if (!h) return;
      for (e = h - 1; e >= 0; e = next[e]) {
        s = what[e]; if (HEAD && S[s + 9]) continue; t = (x - S[s]) * S[s + 2] + (z - S[s + 1]) * S[s + 3]; if (t < 0 || t > S[s + 4]) continue; cr = (x - S[s]) * S[s + 3] - (z - S[s + 1]) * S[s + 2]; w = cr > 0 ? S[s + 5] : S[s + 6]; d = w - Math.abs(cr);
        if (d > D) { D = d; NX = cr > 0 ? S[s + 3] : -S[s + 3]; NZ = cr > 0 ? -S[s + 2] : S[s + 2]; FAR = d > Math.min(DEEP, SHARE * w); b = s; lane = S[s + 8] - Math.abs(cr); }
      }
      if (!FAR) return;
      // a street on the other side, along the same line
      for (e = h - 1; e >= 0; e = next[e]) {
        s = what[e]; if (S[s + 7] === S[b + 7] || Math.abs(S[s + 2] * S[b + 2] + S[s + 3] * S[b + 3]) < 0.9) continue;
        t = (x - S[s]) * S[s + 2] + (z - S[s + 1]) * S[s + 3]; if (t < 0 || t > S[s + 4]) continue; cr = (x - S[s]) * S[s + 3] - (z - S[s + 1]) * S[s + 2]; sg = cr > 0 ? 1 : -1;
        if ((S[s + 3] * NX - S[s + 2] * NZ) * sg > -0.9) continue;            // (it lies on the same side)
        w = cr > 0 ? S[s + 5] : S[s + 6]; d = w - Math.abs(cr); if (d < -4) continue;
        t = (D - d) / 2;
        // (it would stand in a lane. Where the middle lines of the two are so close together that the widths of their class overlap, the wall
        // is right and the widths are not: it stays where it is measured, moved no more than cars need to pass on both sides)
        if (d < -1 || t > DEEP || lane - t > IN || S[s + 8] - Math.abs(cr) + t > IN) { w = S[b + 8] - lane; d = Math.abs(cr); if (HEAD || w + d < 2 * CARS) continue; t = w < CARS ? CARS - w : d < CARS ? d - CARS : 0; }
        FAR = false; MID = true; D = t; return;
      }
    }
    // is there a street in the squares of the piece k … k + 1 of a wall, and does it come near?
    function street(ax, az, bx, bz) {
      var u0 = Math.max(0, Math.floor((ax < bx ? ax : bx) / CELL - 1e-9) - gu), u1 = Math.min(gw - 1, Math.floor((ax < bx ? bx : ax) / CELL + 1e-9) - gu), v0 = Math.max(0, Math.floor((az < bz ? az : bz) / CELL - 1e-9) - gv), v1 = Math.min(gh - 1, Math.floor((az < bz ? bz : az) / CELL + 1e-9) - gv);
      for (var v = v0; v <= v1; v++) for (var u = u0; u <= u1; u++) for (var e = head[v * gw + u] - 1; e >= 0; e = next[e]) {
        // (both ends more than its half width and a metre beside the same side of its line, or both before or behind it: no place between them is looked at)
        var s = what[e], x = S[s + 2], z = S[s + 3], w = S[s + 5] + 1, a = (ax - S[s]) * z - (az - S[s + 1]) * x, b = (bx - S[s]) * z - (bz - S[s + 1]) * x; if (a > w && b > w || a < -w && b < -w) continue;
        a = (ax - S[s]) * x + (az - S[s + 1]) * z; b = (bx - S[s]) * x + (bz - S[s + 1]) * z; if (a < -0.1 && b < -0.1 || a > S[s + 4] + 0.1 && b > S[s + 4] + 0.1) continue;
        return true;
      }
      return false;
    }
    var P = T.P, first = T.first, count = T.count, n = T.vertices, VX = new Float32Array(n), VZ = new Float32Array(n), gone = null, need = function (k, x, z, d) { if (d * d > VX[k] * VX[k] + VZ[k] * VZ[k]) { VX[k] = x * d; VZ[k] = z * d; } };
    var r;
    for (p = 0; p < T.parts; p++) if (walls(T, p)) {
      HEAD = T.mark[p] === 4; r = Math.min(0.6, T.run[p] / 2) + FREE;
      for (k = first[p]; k < first[p] + count[p] - 1; k++) push(k, r);
    }
    // piece k of a wall: how far do its ends have to move?
    function push(k, r) {
      var ax = P[k * 2], az = P[k * 2 + 1], ex = P[k * 2 + 2] - ax, ez = P[k * 2 + 3] - az, L = Math.sqrt(ex * ex + ez * ez); if (!(L > 1e-3) || !street(ax, az, P[k * 2 + 2], P[k * 2 + 3])) return; var m = Math.max(1, Math.ceil(L / STEP));
      for (var i = 0; i <= m; i++) { depth(ax + ex * i / m, az + ez * i / m); if (MID) { need(i <= m * 0.6 ? k : k + 1, NX, NZ, D); continue; } if (D > -r && !FAR) { if (i <= m * 0.6) need(k, NX, NZ, D + r); if (i >= m * 0.4) need(k + 1, NX, NZ, D + r); } }
    }
    // the same point at the joint of two parts of a chain; ends on the border of the tile do not move
    for (p = 0; p < T.parts; p++) {
      i = first[p]; j = i + count[p] - 1; if (T.end0[p] > 2 && T.end0[p] < 7) VX[i] = VZ[i] = 0; if (T.end1[p] > 2 && T.end1[p] < 7) VX[j] = VZ[j] = 0;
      if (T.end1[p] === 7 && p + 1 < T.parts) { k = first[p + 1]; if (VX[k] * VX[k] + VZ[k] * VZ[k] > VX[j] * VX[j] + VZ[j] * VZ[j]) { VX[j] = VX[k]; VZ[j] = VZ[k]; } else { VX[k] = VX[j]; VZ[k] = VZ[j]; } }
      for (k = i; k < j; k++) if (P[k * 2] === P[k * 2 + 2] && P[k * 2 + 1] === P[k * 2 + 3]) { if (VX[k] * VX[k] + VZ[k] * VZ[k] > VX[k + 1] * VX[k + 1] + VZ[k + 1] * VZ[k + 1]) { VX[k + 1] = VX[k]; VZ[k + 1] = VZ[k]; } else { VX[k] = VX[k + 1]; VZ[k] = VZ[k + 1]; } }      // (a step in the height of a wall)
    }
    HEAD = false;
    for (k = 0; k < n; k++) if (VX[k] || VZ[k]) {
      var x = P[k * 2] + VX[k], z = P[k * 2 + 1] + VZ[k], d; depth(P[k * 2], P[k * 2 + 1]); d = D; j = MID; depth(x, z);
      if (D > 0.1 && D > d && !j && !MID) continue;                    // (no room: it would only come to stand in the next street)
      P[k * 2] = x; P[k * 2 + 1] = z; d = Math.sqrt(VX[k] * VX[k] + VZ[k] * VZ[k]); if (d > out.most) out.most = d;
    }
    for (p = 0; p < T.parts; p++) if (walls(T, p)) {
      HEAD = T.mark[p] === 4;
      for (k = first[p]; k < first[p] + count[p] - 1; k++) check(k);
    }
    // … and does it still stand too deep in a street?
    function check(k) {
      var ax = P[k * 2], az = P[k * 2 + 1], ex = P[k * 2 + 2] - ax, ez = P[k * 2 + 3] - az, L = Math.sqrt(ex * ex + ez * ez); if (!(L > 1e-3)) return;
      if (VX[k] || VZ[k] || VX[k + 1] || VZ[k + 1]) out.moved += L;
      if (!street(ax, az, P[k * 2 + 2], P[k * 2 + 3])) return; var m = Math.max(1, Math.ceil(L / STEP)), j = 0;
      for (var i = 0; i <= m; i++) { depth(ax + ex * i / m, az + ez * i / m); if (FAR) j++; }
      if (j > 0 && j >= m * 0.25) { (gone = gone || new Uint8Array(n))[k] = 1; out.cut += L; }
    }
    // a short piece between two that stay is no way through: it stays, too (an abutment is taken back at its ends only)
    if (gone) for (p = 0, i = null, l = 0; p < T.parts; p++) {
      if (!p || T.end1[p - 1] !== 7) i = null;
      for (k = first[p]; k < first[p] + count[p] - 1; k++) {
        if (gone[k]) { if (i) { i.push(k); l += Math.sqrt(Math.pow(P[k * 2 + 2] - P[k * 2], 2) + Math.pow(P[k * 2 + 3] - P[k * 2 + 1], 2)); } continue; }
        if (i && (l < 3 || T.mark[p] === 4)) for (j = 0; j < i.length; j++) gone[i[j]] = 0;
        i = []; l = 0;
      }
    }
    if (gone) cut(T, gone);
    T._idx = null; T._bank = null;
    return out;
  }
  function overBridge(T, q, n) {
    for (var k = 0, h; T.heads && k < T.heads.length; k++) { h = T.heads[k]; if (Math.abs(h.x - q[0]) + Math.abs(h.z - q[1]) < 3 || Math.abs(h.x - q[n * 2 - 2]) + Math.abs(h.z - q[n * 2 - 1]) < 3) return 1; }
    return 0;
  }
  // takes pieces out of the parts: what is left of a part are parts of their own, with free ends at the gap
  function cut(T, gone) {
    var most = T.parts, n = 0, c = -1, was = -1, open = false, V = 0, p, k, a, e, i, q, no = gone.length, next = gone.indexOf(1); for (i = next; i >= 0; i = gone.indexOf(1, i + 1)) most++; if (next < 0) next = no;
    var of = new Int32Array(most), from = new Int32Array(most), to = new Int32Array(most), ch = new Int32Array(most), e0 = new Uint8Array(most), e1 = new Uint8Array(most), first_ = T.first, count_ = T.count, chain_ = T.chain, end0 = T.end0, end1 = T.end1;       // part, from, to (vertices), chain, end0, end1
    for (p = 0; p < T.parts; p++) {
      a = first_[p]; e = a + count_[p] - 1; if (chain_[p] !== was) { was = chain_[p]; open = false; }
      for (k = a; k < e;) {
        if (next < k) { next = gone.indexOf(1, k); if (next < 0) next = no; }
        if (next === k) { if (open) e1[n - 1] = 0; open = false; k++; continue; }
        i = k; k = next < e ? next : e; var on = open && i === a; if (!on) c++;
        of[n] = p; from[n] = i; to[n] = k; ch[n] = c; e0[n] = on ? 7 : i === a && end0[p] !== 7 ? end0[p] : 0; e1[n++] = k === e ? end1[p] : 0; V += k - i + 1; open = k === e;
      }
      if (open && end1[p] !== 7) open = false;
    }
    if (n && e1[n - 1] === 7) e1[n - 1] = 0;
    var P = new Float32Array(V * 2), F = new Float32Array(V), H = new Float32Array(V), first = new Int32Array(n + 1), count = new Uint16Array(n);
    // (in runs: most parts stay as they are)
    for (V = 0, q = 0; q < n; q = i) {
      a = from[q]; e = a; k = V; for (i = q; i < n && (i === q || from[i] === e); i++) { first[i] = V; count[i] = to[i] - from[i] + 1; V += count[i]; e = to[i] + 1; }
      P.set(T.P.subarray(a * 2, e * 2), k * 2); F.set(T.F.subarray(a, e), k); H.set(T.H.subarray(a, e), k);
    }
    ['kind', 'mark', 'run', 'top', 'ev'].forEach(function (s) { T[s] = picked(T[s], of, n); });
    for (q = 0; q + 1 < n; q++) if (ch[q + 1] === ch[q]) e1[q] = 7; else if (e1[q] === 7) e1[q] = 0;
    first[n] = V; T.P = P; T.F = F; T.H = H; T.first = first; T.count = count; T.chain = ch.slice(0, n); T.end0 = e0.slice(0, n); T.end1 = e1.slice(0, n); T.parts = n; T.vertices = V; T.chains = c + 1;
  }
  function picked(a, of, n) { var b = new a.constructor(n); for (var q = 0; q < n; q++) b[q] = a[of[q]]; return b; }
  // Where a mapped way goes through a wall there is a way through: the wall is open there, a little wider than the way (few are left, most
  // openings are in the data). ways: [{ pts, n, width, skip }]
  function gaps(T, ways) {
    var G = new Squares(T, 0), PC = [], p, k, i, u, v, P = T.P, at = [], num = 0, gu = G.u0, gv = G.v0, gw = G.w, head = G.head, next = G.next, what = G.what; if (!G.any) return 0;
    for (p = 0; p < T.parts; p++) if (walls(T, p)) for (k = T.first[p]; k < T.first[p] + T.count[p] - 1; k++) {
      var cx = P[k * 2], cz = P[k * 2 + 1], fx = P[k * 2 + 2], fz = P[k * 2 + 3], u1 = Math.floor(Math.max(cx, fx) / CELL) - gu, v1 = Math.floor(Math.max(cz, fz) / CELL) - gv; i = PC.length; PC.push(p, k);
      for (v = Math.floor(Math.min(cz, fz) / CELL) - gv; v <= v1; v++) for (u = Math.floor(Math.min(cx, fx) / CELL) - gu; u <= u1; u++) G.put(v * gw + u, i);
    }
    var seen = new Int32Array(PC.length >> 1), now = 0;
    for (i = 0; i < ways.length; i++) {
      var W = ways[i], q = W.pts, h = Math.max(0.9, W.width / 2) + 0.4, own = -1; if (W.skip) continue;
      for (k = 0; k + 1 < W.n; k++) {
        var ax = q[k * 2], az = q[k * 2 + 1], ex = q[k * 2 + 2] - ax, ez = q[k * 2 + 3] - az, e = Math.sqrt(ex * ex + ez * ez); if (e < 1e-3) continue; now++;
        var c0 = Math.max(0, Math.floor(Math.min(ax, ax + ex) / CELL) - gu), c1 = Math.min(gw - 1, Math.floor(Math.max(ax, ax + ex) / CELL) - gu), r0 = Math.max(0, Math.floor(Math.min(az, az + ez) / CELL) - gv), r1 = Math.min(G.h - 1, Math.floor(Math.max(az, az + ez) / CELL) - gv);
        for (v = r0; v <= r1; v++) for (u = c0; u <= c1; u++) for (var z = head[v * gw + u] - 1; z >= 0; z = next[z]) {
          var b = what[z]; if (seen[b >> 1] === now) continue; seen[b >> 1] = now;
          var m = PC[b + 1]; cx = P[m * 2]; cz = P[m * 2 + 1]; fx = P[m * 2 + 2] - cx; fz = P[m * 2 + 3] - cz; var x = ex * fz - ez * fx, f = Math.sqrt(fx * fx + fz * fz); if (f < 0.01 || Math.abs(x) < 0.2 * e * f) continue;
          var t = ((cx - ax) * fz - (cz - az) * fx) / x, s = ((cx - ax) * ez - (cz - az) * ex) / x; if (t < 0 || t > 1 || s < 0 || s > 1) continue;
          if (T.mark[PC[b]] === 4) { if (own < 0) own = overBridge(T, q, W.n); if (own) continue; }
          num++; open(PC[b], m, s * f, h * e * f / Math.abs(x));
        }
      }
    }
    // opens w metres to both sides of the place s on piece m, on into the next pieces of the same part
    function open(p, m, s, w) {
      var a = T.first[p], z = a + T.count[p] - 1, k, l, from = s - w, to = s + w, o = 0;
      for (k = m; k >= a && from < o; k--) { if (k < m) o -= len(k); l = len(k); if (l > 0) at.push([k, Math.max(0, from - o) / l, k === m ? Math.min(1, to / l) : 1]); }
      for (k = m + 1, o = len(m); k < z && to > o; k++) { l = len(k); if (l > 0) at.push([k, 0, Math.min(1, (to - o) / l)]); o += l; }
    }
    function len(k) { return Math.hypot(P[k * 2 + 2] - P[k * 2], P[k * 2 + 3] - P[k * 2 + 1]); }
    if (at.length) part(T, at);
    return num;
  }
  // takes the pieces at: [[number of the piece, from, to (0 … 1)], …] out
  function part(T, at) {
    var P = T.P, p, k, j, l;
    // the pieces are divided at the ends of the openings, then the middle is taken out
    var by = new Map(); at.forEach(function (a) { l = by.get(a[0]); if (l) l.push(a); else by.set(a[0], [a]); });
    var most = T.vertices + at.length * 2, Q = new Float32Array(most * 2), F = new Float32Array(most), H = new Float32Array(most), gone = new Uint8Array(most), first = new Int32Array(T.parts + 1), count = new Uint16Array(T.parts), TF = T.F, TH = T.H, V = 0, done = 0;
    function same(to) { if (to > done) { Q.set(P.subarray(done * 2, to * 2), V * 2); F.set(TF.subarray(done, to), V); H.set(TH.subarray(done, to), V); V += to - done; } done = to; }
    var list = Int32Array.from(by.keys()).sort(), i = 0;
    for (p = 0; p < T.parts; p++) {
      var a0 = T.first[p], z = a0 + T.count[p] - 1; first[p] = V + a0 - done; while (i < list.length && list[i] < a0) i++;
      for (; i < list.length && list[i] < z; i++) {
        k = list[i]; l = by.get(k); same(k); done = k + 1;
        var c = [0, 1]; l.forEach(function (a) { c.push(a[1], a[2]); }); c.sort(function (a, b) { return a - b; });
        for (j = 0; j + 1 < c.length; j++) {
          if (c[j + 1] - c[j] < 1e-4) continue; var mid = (c[j] + c[j + 1]) / 2, t = c[j];
          Q[V * 2] = P[k * 2] + (t ? (P[k * 2 + 2] - P[k * 2]) * t : 0); Q[V * 2 + 1] = P[k * 2 + 1] + (t ? (P[k * 2 + 3] - P[k * 2 + 1]) * t : 0); F[V] = TF[k] + (t ? (TF[k + 1] - TF[k]) * t : 0); H[V] = TH[k] + (t ? (TH[k + 1] - TH[k]) * t : 0);
          gone[V++] = l.some(function (a) { return mid > a[1] && mid < a[2]; }) ? 1 : 0;
        }
      }
      count[p] = V + z + 1 - done - first[p];
    }
    same(T.vertices);
    first[T.parts] = V; T.P = Q; T.F = F; T.H = H; T.first = first; T.count = count; T.vertices = V;
    cut(T, gone); T._idx = null; T._bank = null;
  }
  // Two walls of the same height of which one begins where the other ends, a step or two apart, are one wall: the measurement lost it at a
  // corner or behind a tree. Not where an entrance, stairs or a lane is known to lie between them. Run before fit() and gaps(), which open it
  // again where a street or a way passes. Tells how many it joined.
  var REACH = 3.5, ALIKE = 1.2;
  function join(T) {
    var B = new Map(), E = [], next = new Int32Array(T.parts).fill(-1), prev = new Int32Array(T.parts).fill(-1), P = T.P, num = 0, p, k, q, u, v, l, key = function (x, z) { return Math.floor(x / 4) * 65537 + Math.floor(z / 4); };
    var ok = function (p) { return (T.mark[p] === 0 || T.mark[p] === 3 || T.mark[p] === 6) && T.count[p] > 1; };
    for (p = 0; p < T.parts; p++) if (ok(p) && T.end0[p] < 2) { k = T.first[p]; l = key(P[k * 2], P[k * 2 + 1]); if (B.has(l)) B.get(l).push(p); else B.set(l, [p]); }
    for (p = 0; p < T.parts; p++) {
      if (!ok(p) || T.end1[p] > 1) continue;
      k = T.first[p] + T.count[p] - 1; var x = P[k * 2], z = P[k * 2 + 1], dx = x - P[k * 2 - 2], dz = z - P[k * 2 - 1], dl = Math.sqrt(dx * dx + dz * dz) || 1;
      if (T.H[k] - T.F[k] < 0.6) continue;
      for (u = -1; u < 2; u++) for (v = -1; v < 2; v++) {
        l = B.get(key(x + u * 4, z + v * 4)); if (l) for (q = 0; q < l.length; q++) {
          var o = l[q], a = T.first[o], ex = P[a * 2] - x, ez = P[a * 2 + 1] - z, d = Math.sqrt(ex * ex + ez * ez); if (o === p || d < 0.05 || d > REACH || T.H[a] - T.F[a] < 0.6 || Math.abs(T.F[a] - T.F[k]) > ALIKE || Math.abs(T.H[a] - T.H[k]) > ALIKE) continue;
          var fx = P[a * 2 + 2] - P[a * 2], fz = P[a * 2 + 3] - P[a * 2 + 1], fl = Math.sqrt(fx * fx + fz * fz) || 1;
          if (ex * dx + ez * dz < -0.35 * d * dl || ex * fx + ez * fz < -0.35 * d * fl) continue;      // (it would turn back on itself)
          E.push([d, p, o]);
        }
      }
    }
    E.sort(function (a, b) { return a[0] - b[0] || a[1] - b[1] || a[2] - b[2]; });
    for (q = 0; q < E.length; q++) {
      p = E[q][1]; k = E[q][2]; if (next[p] >= 0 || prev[k] >= 0) continue;
      var m = T.first[p] + T.count[p] - 1, n = T.first[k], mx = (P[m * 2] + P[n * 2]) / 2, mz = (P[m * 2 + 1] + P[n * 2 + 1]) / 2, free = true;
      for (l = 0; l < T.openings && free; l++) { var dq = T.open[l * 8] - mx, dr = T.open[l * 8 + 1] - mz; if (dq * dq + dr * dr < 9) free = false; }
      if (!free) continue;
      next[p] = k; prev[k] = p; num++;
    }
    if (!num) return 0;
    var V = T.vertices + num, Q = new Float32Array(V * 2), F = new Float32Array(V), H = new Float32Array(V), first = new Int32Array(T.parts + 1);
    for (V = 0, p = 0; p < T.parts; p++) {
      var a0 = T.first[p], c = T.count[p]; first[p] = V; Q.set(P.subarray(a0 * 2, (a0 + c) * 2), V * 2); F.set(T.F.subarray(a0, a0 + c), V); H.set(T.H.subarray(a0, a0 + c), V); V += c;
      if (next[p] >= 0) { k = T.first[next[p]]; Q[V * 2] = P[k * 2]; Q[V * 2 + 1] = P[k * 2 + 1]; F[V] = T.F[k]; H[V] = T.H[k]; V++; }
    }
    first[T.parts] = V; for (p = 0; p < T.parts; p++) if (next[p] >= 0) { T.count[p]++; T.end1[p] = 1; T.end0[next[p]] = 1; }
    T.P = Q; T.F = F; T.H = H; T.first = first; T.vertices = V; T._idx = null; T._bank = null;
    return num;
  }
  // The abutments of bridges. The deck of a bridge begins where the street has come to the edge of the bank; the wall below it is measured
  // up to a few metres off, or only beside the street, and the surface, whose squares have 7.75 m there, would pull the last metres of the
  // street down to the ground below the bridge. So a wall that crosses the street there is led around it to the end of the deck, and where
  // only the walls beside the street are known they are joined across it. heads: [{ x, z, ux, uz, w, y, long }]: end of the deck, the direction
  // from there on to the land, half the width, height, length of the deck. Run before fit() and gaps(). Tells how many abutments it made.
  var BACK = 0.8, AHEAD = 7, UNDER = 10, SIDEWAYS = 6.5, SHORT = 14;
  function heads(T, list) {
    if (!list.length) { T.heads = list; return 0; }
    var P = T.P, C = CELL, G = new Squares(T, 0), at_ = G.at, gu = G.u0, gv = G.v0, gw = G.w, gh = G.h, of = [], new_ = [], done = [], num = 0, p, k, i, j, at = [];
    // (only the walls in the squares around the ends of the decks)
    list.forEach(function (h) { var R = AHEAD + h.w + 0.4 + 4, a1 = Math.min(gw - 1, Math.floor((h.x + R) / C) - gu), b1 = Math.min(gh - 1, Math.floor((h.z + R) / C) - gv); for (var a = Math.max(0, Math.floor((h.x - R) / C) - gu); a <= a1; a++) for (var b = Math.max(0, Math.floor((h.z - R) / C) - gv); b <= b1; b++) at_[b * gw + a] = 1; });
    function enter(p) {
      for (var k = T.first[p], z = k + T.count[p] - 1; k < z; k++) {
        var ax = P[k * 2], az = P[k * 2 + 1], bx = P[k * 2 + 2], bz = P[k * 2 + 3], u0 = Math.floor((ax < bx ? ax : bx) / C) - gu, u1 = Math.floor((ax < bx ? bx : ax) / C) - gu, v0 = Math.floor((az < bz ? az : bz) / C) - gv, v1 = Math.floor((az < bz ? bz : az) / C) - gv;
        for (var u = u0; u <= u1; u++) for (var v = v0; v <= v1; v++) if (at_[v * gw + u]) { G.put(v * gw + u, of.length); of.push(p, k); }
      }
    }
    for (p = 0; p < T.parts; p++) if (walls(T, p)) enter(p);
    var stamp = new Int32Array(T.vertices);
    T.heads = list; list = list.slice().sort(function (a, b) { return b.w - a.w || a.x - b.x || a.z - b.z; });
    for (i = 0; i < list.length; i++) {
      var h = list[i], back = Math.min(BACK, h.long / 3), W = h.w + 0.4, dx = -h.uz, dz = h.ux, across = [], side = null, best = SIDEWAYS, ends = [null, null], on = [0, 0], wing = [null, null], met = -1, a0, a1, b1, reach = [W, W], lo = W, hi = -W, under = 0, R = AHEAD + h.w + 0.4 + 4, a, b, c0 = Math.max(0, Math.floor((h.x - R) / C) - gu), c1 = Math.min(gw - 1, Math.floor((h.x + R) / C) - gu), r0 = Math.max(0, Math.floor((h.z - R) / C) - gv), r1 = Math.min(gh - 1, Math.floor((h.z + R) / C) - gv);
      for (a = c0; a <= c1; a++) for (b = r0; b <= r1; b++) for (var en = G.head[b * gw + a] - 1; en >= 0; en = G.next[en]) {
        p = of[G.what[en]]; var q = of[G.what[en] + 1]; if (stamp[q] === i + 1) continue; stamp[q] = i + 1;
        var ax = P[q * 2] - h.x, az = P[q * 2 + 1] - h.z, bx = P[q * 2 + 2] - h.x, bz = P[q * 2 + 3] - h.z, s0 = ax * h.ux + az * h.uz, s1 = bx * h.ux + bz * h.uz, t0 = ax * dx + az * dz, t1 = bx * dx + bz * dz, e = Math.sqrt((s1 - s0) * (s1 - s0) + (t1 - t0) * (t1 - t0)); if (e < 0.02) continue;
        var up = (T.H[q] + T.H[q + 1]) / 2, low = (T.F[q] + T.F[q + 1]) / 2; if (Math.abs(up - h.y) > 1.3 || low > h.y - 0.6) continue;
        // the piece of it that lies within the width of the street
        var f0 = 0, f1 = 1; if (Math.abs(t1 - t0) > 1e-6) { var m0 = (-W - t0) / (t1 - t0), m1 = (W - t0) / (t1 - t0); f0 = Math.max(0, Math.min(m0, m1)); f1 = Math.min(1, Math.max(m0, m1)); } else if (Math.abs(t0) > W) f1 = -1;
        if (f1 > f0) { var g0 = s0 + (s1 - s0) * f0, g1 = s0 + (s1 - s0) * f1, r = T.run[p] / 2; if (Math.max(g0, g1) + r > -back && Math.min(g0, g1) < AHEAD && (t1 - t0) > 0.3 * e) { across.push([p, q, f0, f1]); lo = Math.min(lo, t0 + (t1 - t0) * f0); hi = Math.max(hi, t0 + (t1 - t0) * f1); continue; }
          if (Math.max(g0, g1) + r <= -back && Math.min(g0, g1) > -UNDER && (t1 - t0) > 0.3 * e) { under += (t1 - t0) * (f1 - f0); continue; } }
        var w = -(ax * (bx - ax) + az * (bz - az)) / (e * e); w = Math.max(0, Math.min(1, w)); var d = Math.sqrt(Math.pow(ax + (bx - ax) * w, 2) + Math.pow(az + (bz - az) * w, 2)); if (d < best) { best = d; side = [low, p]; }
        // (how much of the walls beside the street goes on beside the deck)
        if (Math.abs(t1 - t0) < 0.5 * e && Math.abs(t0) < SIDEWAYS + W) { a0 = Math.max(-UNDER, -h.long, Math.min(s0, s1)); a1 = Math.min(-back, Math.max(s0, s1)); if (a1 > a0) on[t0 < 0 ? 0 : 1] += a1 - a0; }
        // a wall beside the street that stops short of the deck (its last metres are not measured below it): it goes on to the abutment
        if (Math.abs(t1 - t0) < 0.4 * e) {
          j = s1 < s0 && q + 2 === T.first[p] + T.count[p] && t1 < 0 ? 0 : s1 > s0 && q === T.first[p] && t0 > 0 ? 1 : -1;
          if (j >= 0) { a0 = j ? s0 : s1; a1 = Math.abs(j ? t0 : t1); b1 = j ? q : q + 1; if (a0 > -back && a0 < SHORT && a1 > 2.5 && a1 < W + 1 && (!wing[j] || a0 < wing[j][4]) && (j ? T.end0 : T.end1)[p] < 3) wing[j] = [P[b1 * 2], P[b1 * 2 + 1], T.F[b1], T.H[b1], a0, a1, p]; }
        }
        // … and how far it is along the end of the deck to a wall beside the street
        if ((s0 + back) * (s1 + back) <= 0 && s0 !== s1) { w = (-back - s0) / (s1 - s0); d = t0 + (t1 - t0) * w; j = d < 0 ? 0 : 1; if (Math.abs(d) >= W - 0.4 && Math.abs(d) < Math.max(W, h.w + 3)) reach[j] = Math.abs(d); }
      }
      for (j = 0; j < 2 && !side; j++) if (wing[j]) side = [wing[j][2], wing[j][6]];
      // (the measured one stands below the deck, across most of the street: the ground goes on up to it)
      if (under > 1.2 * h.w) continue;
      // (nothing is measured there, but the carriageway or the footway beside it has got its abutment: one more, as deep as that one)
      if (!across.length && !side) for (k = 0; k < done.length && !side; k++) { a = done[k][0]; b = Math.abs((a.x - h.x) * dx + (a.z - h.z) * dz); if (Math.abs(a.y - h.y) < 1.5 && Math.abs((a.x - h.x) * h.ux + (a.z - h.z) * h.uz) < 5 && b < W + a.w + 3) side = [done[k][2], done[k][3]]; }
      // (a wall that runs along beside the street and beside the deck: the bank does not end here, the deck lies on it or next to it)
      if (!across.length && side && Math.max(on[0], on[1]) > Math.min(4, h.long * 0.4)) continue;
      if (!across.length && !side) { if (!h.again) { h.again = true; list.push(h); } continue; }
      // (beside another bridge: up to that one; on it, as a footway is: nothing)
      for (k = 0, a = false; k < done.length; k++) {
        var o = done[k][0], ox = o.x - h.x, oz = o.z - h.z, ot = ox * dx + oz * dz; if (Math.abs(ox) + Math.abs(oz) > 40 || Math.abs(o.y - h.y) > 1.5 || o.ux * h.ux + o.uz * h.uz < 0.7 || Math.abs(ox * h.ux + oz * h.uz) > 8) continue;
        b = Math.abs(ot) - done[k][1][ot > 0 ? 0 : 1]; j = ot > 0 ? 1 : 0;
        // (its middle lies in one that is there: only what stands out on the far side, as where a wall beside the street says how far)
        if (b < 0.3) { if (across.length || !wing[1 - j] || wing[1 - j][5] + b < 1) { a = true; break; } met = j; }
        if (b < reach[j]) reach[j] = b;
      }
      if (a) continue;
      // (no wider than what is measured: beyond that the ground may be low)
      if (across.length) { if (lo > -W + 0.02) reach[0] = Math.min(reach[0], Math.max(0.5, -lo)); if (hi < W - 0.02) reach[1] = Math.min(reach[1], Math.max(0.5, hi)); }
      if (!across.length) for (j = 0; j < 2; j++) if (wing[j] && j !== met) { ends[j] = wing[j]; reach[j] = wing[j][5]; }
      var F0 = Infinity, F1 = Infinity, from = across.length ? across[0][0] : side[1];
      across.forEach(function (x) {
        var q = x[1], y0, t; at.push([q, x[2], x[3]]);
        [x[2], x[3]].forEach(function (f, o) { y0 = T.F[q] + (T.F[q + 1] - T.F[q]) * f; var X = P[q * 2] + (P[q * 2 + 2] - P[q * 2]) * f, Z = P[q * 2 + 1] + (P[q * 2 + 3] - P[q * 2 + 1]) * f; t = (X - h.x) * dx + (Z - h.z) * dz; if (t < 0) F0 = Math.min(F0, y0); else F1 = Math.min(F1, y0);
          if (Math.abs(Math.abs(t) - W) < 0.02 && !ends[o]) ends[o] = [X, Z, y0, T.H[q] + (T.H[q + 1] - T.H[q]) * f]; });
      });
      if (F0 > 1e8) F0 = F1 < 1e8 ? F1 : side[0]; if (F1 > 1e8) F1 = F0;
      var A = [h.x - h.ux * back - dx * reach[0], h.z - h.uz * back - dz * reach[0], F0, h.y], B = [h.x - h.ux * back + dx * reach[1], h.z - h.uz * back + dz * reach[1], F1, h.y], far = function (a, b) { return Math.pow(a[0] - b[0], 2) + Math.pow(a[1] - b[1], 2) > 0.04; }, run = [];
      if (ends[0] && far(ends[0], A)) run.push([[ends[0], A], T.mark[from] === 4 ? 4 : 0]);
      // (in pieces of a metre: fit() takes out what of it stands in a street beside the deck, and leaves the rest)
      var line = [A]; for (k = 1, j = Math.floor(Math.sqrt(Math.pow(A[0] - B[0], 2) + Math.pow(A[1] - B[1], 2))); k < j; k++) line.push([0, 1, 2, 3].map(function (i) { return A[i] + (B[i] - A[i]) * k / j; }));
      line.push(B); run.push([line, 4]);
      if (ends[1] && far(ends[1], B)) run.push([[B, ends[1]], T.mark[from] === 4 ? 4 : 0]);
      new_.push([run, from, T.kind[from]]); done.push([h, reach, Math.max(F0, F1), from]); num++;
    }
    if (at.length) part(T, at);
    if (new_.length) add(T, new_);
    return num;
  }
  // appends chains of parts: [[[points [x, z, foot, head]], mark], …], the part whose kind they take over (its number before anything was cut)
  function add(T, L) {
    var names = ['kind', 'mark', 'run', 'top', 'ev', 'end0', 'end1'], n = T.parts, V = T.vertices, c = T.chains, m = 0, v = 0; L.forEach(function (x) { x[0].forEach(function (r) { m++; v += r[0].length; }); });
    var P = new Float32Array((V + v) * 2), F = new Float32Array(V + v), H = new Float32Array(V + v), first = new Int32Array(n + m + 1), count = new Uint16Array(n + m), chain = new Int32Array(n + m); P.set(T.P.subarray(0, V * 2)); F.set(T.F.subarray(0, V)); H.set(T.H.subarray(0, V)); first.set(T.first.subarray(0, n)); count.set(T.count); chain.set(T.chain);
    names.forEach(function (s) { var a = new T[s].constructor(n + m); a.set(T[s]); T[s] = a; });
    L.forEach(function (x) { x[0].forEach(function (r, i) { first[n] = V; count[n] = r[0].length; chain[n] = c; T.kind[n] = x[2] || 0; T.mark[n] = r[1]; T.run[n] = 0; T.top[n] = 0; T.ev[n] = 0; T.end0[n] = i ? 7 : 1; T.end1[n] = i + 1 < x[0].length ? 7 : 1; r[0].forEach(function (q) { P[V * 2] = q[0]; P[V * 2 + 1] = q[1]; F[V] = q[2]; H[V] = q[3]; V++; }); n++; }); c++; });
    first[n] = V; T.P = P; T.F = F; T.H = H; T.first = first; T.count = count; T.chain = chain; T.parts = n; T.vertices = V; T.chains = c; T._idx = null; T._bank = null;
  }
  // Walls of railway land (mark 2) are made with the bed of the track beside them (js/beds.js), as far as that reaches. One that stands farther
  // off is a wall like any other: the edge of the plaza above a yard. rails: [{ pts, n }]. Tells how many metres.
  var BEDS = 3.2;
  function yards(T, rails) {
    var G = new Map(), C = 16, S = [], i, k, p, u, v, l, P = T.P, sum = 0;
    for (i = 0; i < rails.length; i++) for (k = 0; k + 1 < rails[i].n; k++) {
      var q = rails[i].pts, ax = q[k * 2], az = q[k * 2 + 1], bx = q[k * 2 + 2], bz = q[k * 2 + 3], M = BEDS + 2;
      for (u = Math.floor((Math.min(ax, bx) - M) / C); u <= Math.floor((Math.max(ax, bx) + M) / C); u++) for (v = Math.floor((Math.min(az, bz) - M) / C); v <= Math.floor((Math.max(az, bz) + M) / C); v++) { l = G.get(u * 65537 + v); if (!l) G.set(u * 65537 + v, l = []); l.push(S.length); }
      S.push([ax, az, bx - ax, bz - az]);
    }
    function near(x, z, r) { var l = G.get(Math.floor(x / C) * 65537 + Math.floor(z / C)), j, s, t, dx, dz; if (l) for (j = 0; j < l.length; j++) { s = S[l[j]]; t = ((x - s[0]) * s[2] + (z - s[1]) * s[3]) / (s[2] * s[2] + s[3] * s[3] || 1); t = t < 0 ? 0 : t > 1 ? 1 : t; dx = s[0] + s[2] * t - x; dz = s[1] + s[3] * t - z; if (dx * dx + dz * dz < r * r) return true; } return false; }
    for (p = 0; p < T.parts; p++) {
      if (T.mark[p] !== 2) continue;
      var r = BEDS + T.run[p] / 2, free = true, len = 0;
      for (k = T.first[p]; k < T.first[p] + T.count[p] - 1 && free; k++) { var ex = P[k * 2 + 2] - P[k * 2], ez = P[k * 2 + 3] - P[k * 2 + 1], L = Math.sqrt(ex * ex + ez * ez), m = Math.max(1, Math.ceil(L / 2)); len += L; for (i = 0; i <= m && free; i++) if (near(P[k * 2] + ex * i / m, P[k * 2 + 1] + ez * i / m, r)) free = false; }
      if (free) { T.mark[p] = 0; sum += len; }
    }
    return sum;
  }
  // Where a building stands in a slope with its front in the line of a wall, the survey has no ground and the wall ends on either side of it. Two
  // such ends in one line, with the same foot and the same head, are joined along the front: the ground behind it is inside of the house.
  // rings: outlines of buildings that stand on the ground. Tells how many it joined.
  var LONG = 25;
  // the boxes of the outlines, and how far beside the line of a wall the far end of one of their sides can lie when its near end is within 2 m of it
  function boxes(rings) {
    var B = new Float64Array(rings.length * 5);
    for (var r = 0; r < rings.length; r++) {
      var R = rings[r], x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity; for (var i = 0; i < R.length; i += 2) { var x = R[i], z = R[i + 1]; if (x < x0) x0 = x; if (x > x1) x1 = x; if (z < z0) z0 = z; if (z > z1) z1 = z; }
      B[r * 5] = x0; B[r * 5 + 1] = z0; B[r * 5 + 2] = x1; B[r * 5 + 3] = z1; B[r * 5 + 4] = 2.5 + 0.25 * (x1 - x0 + z1 - z0);
    }
    return B;
  }
  function fronts(T, rings) {
    var box = null, A = [], B = [], L = [], P = T.P, p, q, k, i, num = 0, good = function (p) { return (T.mark[p] === 0 || T.mark[p] === 6) && !T.bank(p); };
    // the free ends; a last piece of less than 3 m that climbs into the slope there does not count
    var len = function (p) { for (var k = T.first[p], l = 0; k < T.first[p] + T.count[p] - 1; k++) l += Math.sqrt(Math.pow(P[k * 2 + 2] - P[k * 2], 2) + Math.pow(P[k * 2 + 3] - P[k * 2 + 1], 2)); return l; };
    for (p = 0; p < T.parts; p++) {
      if (T.end0[p] < 2) { q = p; if (len(p) < 3 && T.end1[p] === 7) q = p + 1; if (good(q)) B.push([q, q === p ? -1 : p]); }
      if (T.end1[p] < 2) { q = p; if (len(p) < 3 && T.end0[p] === 7) q = p - 1; if (good(q)) A.push([q, q === p ? -1 : p]); }
    }
    var N = new Map(), key = function (x, z) { return Math.floor(x / LONG) * 65537 + Math.floor(z / LONG); }, near = []; B.forEach(function (o, k) { var b = T.first[o[0]], c = key(P[b * 2], P[b * 2 + 1]), l = N.get(c); if (l) l.push(k); else N.set(c, [k]); });
    for (i = 0; i < A.length; i++) { var m = T.first[A[i][0]] + T.count[A[i][0]] - 1; if (T.H[m] - T.F[m] < 1.5) continue; for (var u = -1; u < 2; u++) for (var v = -1; v < 2; v++) { var l = N.get(key(P[m * 2] + u * LONG, P[m * 2 + 1] + v * LONG)); if (l) for (k = 0; k < l.length; k++) near.push(i, l[k]); } }
    for (var c = 0; c < near.length; c += 2) {
      i = near[c]; k = near[c + 1]; p = A[i][0]; q = B[k][0]; if (p === q) continue;
      var a = T.first[p] + T.count[p] - 1, b = T.first[q], x = P[a * 2], z = P[a * 2 + 1], ex = P[b * 2] - x, ez = P[b * 2 + 1] - z, d = Math.sqrt(ex * ex + ez * ez);
      if (d < REACH || d > LONG || T.H[a] - T.F[a] < 1.5 || T.H[b] - T.F[b] < 1.5 || Math.abs(T.F[a] - T.F[b]) > ALIKE || Math.abs(T.H[a] - T.H[b]) > ALIKE) continue;
      var ux = x - P[a * 2 - 2], uz = z - P[a * 2 - 1], vx = P[b * 2 + 2] - P[b * 2], vz = P[b * 2 + 3] - P[b * 2 + 1]; ex /= d; ez /= d;
      if (ux * ex + uz * ez < 0.94 * Math.sqrt(ux * ux + uz * uz) || vx * ex + vz * ez < 0.94 * Math.sqrt(vx * vx + vz * vz)) continue;
      // (a front along at least two thirds of it, no farther than 2 m away, the house on the high side)
      box = box || boxes(rings); var lx = Math.min(x, P[b * 2]), hx = Math.max(x, P[b * 2]), lz = Math.min(z, P[b * 2 + 1]), hz = Math.max(z, P[b * 2 + 1]);
      var most = 0; for (var r = 0; r < rings.length; r++) { var w = box[r * 5 + 4]; if (box[r * 5] > hx + w || box[r * 5 + 2] < lx - w || box[r * 5 + 1] > hz + w || box[r * 5 + 3] < lz - w) continue;
        var R = rings[r], n = R.length >> 1, sum = 0; if (Math.abs(R[0] - x) + Math.abs(R[1] - z) > 400) continue;
        for (var j = 0, g = n - 1; j < n; g = j++) { var fx = R[j * 2] - R[g * 2], fz = R[j * 2 + 1] - R[g * 2 + 1], f = Math.sqrt(fx * fx + fz * fz); if (f < 0.5 || Math.abs(fx * ez - fz * ex) > 0.2 * f) continue; var ox = R[g * 2] - x, oz = R[g * 2 + 1] - z, t0 = ox * ex + oz * ez, t1 = t0 + fx * ex + fz * ez, off = ox * ez - oz * ex; if (Math.abs(off) > 2) continue; sum += Math.max(0, Math.min(d, Math.max(t0, t1)) - Math.max(0, Math.min(t0, t1))); }
        if (sum > most && inside(R, x + ex * d / 2 + ez * 3, z + ez * d / 2 - ex * 3)) most = sum; }
      if (most < d * 0.66) continue;
      L.push([d, i, k, a, b]);
    }
    L.sort(function (a, b) { return a[0] - b[0] || a[3] - b[3] || a[4] - b[4]; });
    var out = [], ua = new Set(), ub = new Set(); L.forEach(function (l) {
      if (ua.has(l[1]) || ub.has(l[2])) return; ua.add(l[1]); ub.add(l[2]); [A[l[1]][1], B[l[2]][1]].forEach(function (o) { if (o >= 0) T.mark[o] = 2; });
      out.push([[[[[P[l[3] * 2], P[l[3] * 2 + 1], T.F[l[3]], T.H[l[3]]], [P[l[4] * 2], P[l[4] * 2 + 1], T.F[l[4]], T.H[l[4]]]], 0]], 0, T.kind[A[l[1]][0]]]); num++;
    });
    if (out.length) add(T, out);
    return num;
  }
  function inside(R, x, z) { for (var c = false, n = R.length >> 1, i = 0, j = n - 1; i < n; j = i++) { var a = R[i * 2 + 1], b = R[j * 2 + 1]; if ((a > z) !== (b > z) && x < (R[j * 2] - R[i * 2]) * (z - a) / (b - a) + R[i * 2]) c = !c; } return c; }
  root.TWWallFit = { fronts: fronts, fit: fit, gaps: gaps, join: join, heads: heads, yards: yards };
})(typeof globalThis !== 'undefined' ? globalThis : self);
