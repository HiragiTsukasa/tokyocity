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

  /** T: walls of a tile; roads: [{ pts, n, width, sw, swSide, skip }]. Changes T; tells what it did: { moved, cut } in metres of wall */
  function fit(T, roads) {
    var G = new Map(), S = [], i, j, k, p, u, v, l, out = { moved: 0, cut: 0, most: 0 };
    for (i = 0; i < roads.length; i++) {
      var R = roads[i], q = R.pts, L = R.width / 2 + R.sw, M = L + 1.5; if (R.skip) continue;
      for (k = 0; k + 1 < R.n; k++) {
        var ax = q[k * 2], az = q[k * 2 + 1], ex = q[k * 2 + 2] - ax, ez = q[k * 2 + 3] - az, e = Math.sqrt(ex * ex + ez * ez); if (e < 1e-3) continue;
        for (u = Math.floor((Math.min(ax, ax + ex) - M) / CELL); u <= Math.floor((Math.max(ax, ax + ex) + M) / CELL); u++) for (v = Math.floor((Math.min(az, az + ez) - M) / CELL); v <= Math.floor((Math.max(az, az + ez) + M) / CELL); v++) { l = G.get(u * 65537 + v); if (!l) G.set(u * 65537 + v, l = []); l.push(S.length); }
        S.push([ax, az, ex / e, ez / e, e, L, R.swSide === 1 ? R.width / 2 : L, i, R.width / 2]);
      }
    }
    if (!S.length) return out;
    // how deep a place lies in the footprint of a street (D; negative: outside), the way out (NX, NZ), and whether that is too deep to be moved
    var D = 0, NX = 0, NZ = 0, FAR = false, MID = false, IN = 2.4;
    function depth(x, z) {
      var l = G.get(Math.floor(x / CELL) * 65537 + Math.floor(z / CELL)), i, s, t, cr, d, w, b = null, lane = 0, sg; D = -1e9; FAR = MID = false; if (!l) return;
      for (i = 0; i < l.length; i++) {
        s = S[l[i]]; t = (x - s[0]) * s[2] + (z - s[1]) * s[3]; if (t < 0 || t > s[4]) continue; cr = (x - s[0]) * s[3] - (z - s[1]) * s[2]; w = cr > 0 ? s[5] : s[6]; d = w - Math.abs(cr);
        if (d > D) { D = d; NX = cr > 0 ? s[3] : -s[3]; NZ = cr > 0 ? -s[2] : s[2]; FAR = d > Math.min(DEEP, SHARE * w); b = s; lane = s[8] - Math.abs(cr); }
      }
      if (!FAR) return;
      // a street on the other side, along the same line
      for (i = 0; i < l.length; i++) {
        s = S[l[i]]; if (s[7] === b[7] || Math.abs(s[2] * b[2] + s[3] * b[3]) < 0.9) continue;
        t = (x - s[0]) * s[2] + (z - s[1]) * s[3]; if (t < 0 || t > s[4]) continue; cr = (x - s[0]) * s[3] - (z - s[1]) * s[2]; sg = cr > 0 ? 1 : -1;
        if ((s[3] * NX - s[2] * NZ) * sg > -0.9) continue;            // (it lies on the same side)
        w = cr > 0 ? s[5] : s[6]; d = w - Math.abs(cr); if (d < -1) continue;
        t = (D - d) / 2; if (t > DEEP || lane - t > IN || s[8] - Math.abs(cr) + t > IN) continue;      // (it would stand in a lane)
        FAR = false; MID = true; D = t; return;
      }
    }
    var P = T.P, first = T.first, count = T.count, n = T.vertices, VX = new Float32Array(n), VZ = new Float32Array(n), gone = null, need = function (k, x, z, d) { if (d * d > VX[k] * VX[k] + VZ[k] * VZ[k]) { VX[k] = x * d; VZ[k] = z * d; } };
    var counts = function (p) { return T.mark[p] === 0 || T.mark[p] === 3 || T.mark[p] === 6; };
    var walk = function (f) { for (var p = 0; p < T.parts; p++) { if (!counts(p)) continue; for (var k = first[p]; k < first[p] + count[p] - 1; k++) { var ax = P[k * 2], az = P[k * 2 + 1], ex = P[k * 2 + 2] - ax, ez = P[k * 2 + 3] - az, L = Math.sqrt(ex * ex + ez * ez); if (L > 1e-3) f(p, k, ax, az, ex, ez, L, Math.max(1, Math.ceil(L / STEP))); } } };
    walk(function (p, k, ax, az, ex, ez, L, m) {
      var q, r = Math.min(0.6, T.run[p] / 2) + FREE;
      for (q = 0; q <= m; q++) { depth(ax + ex * q / m, az + ez * q / m); if (MID) { need(q <= m * 0.6 ? k : k + 1, NX, NZ, D); continue; } if (D > -r && !FAR) { if (q <= m * 0.6) need(k, NX, NZ, D + r); if (q >= m * 0.4) need(k + 1, NX, NZ, D + r); } }
    });
    // the same point at the joint of two parts of a chain; ends on the border of the tile do not move
    for (p = 0; p < T.parts; p++) {
      i = first[p]; j = i + count[p] - 1; if (T.end0[p] > 2 && T.end0[p] < 7) VX[i] = VZ[i] = 0; if (T.end1[p] > 2 && T.end1[p] < 7) VX[j] = VZ[j] = 0;
      if (T.end1[p] === 7 && p + 1 < T.parts) { k = first[p + 1]; if (VX[k] * VX[k] + VZ[k] * VZ[k] > VX[j] * VX[j] + VZ[j] * VZ[j]) { VX[j] = VX[k]; VZ[j] = VZ[k]; } else { VX[k] = VX[j]; VZ[k] = VZ[j]; } }
      for (k = i; k < j; k++) if (P[k * 2] === P[k * 2 + 2] && P[k * 2 + 1] === P[k * 2 + 3]) { if (VX[k] * VX[k] + VZ[k] * VZ[k] > VX[k + 1] * VX[k + 1] + VZ[k + 1] * VZ[k + 1]) { VX[k + 1] = VX[k]; VZ[k + 1] = VZ[k]; } else { VX[k] = VX[k + 1]; VZ[k] = VZ[k + 1]; } }      // (a step in the height of a wall)
    }
    for (k = 0; k < n; k++) if (VX[k] || VZ[k]) {
      var x = P[k * 2] + VX[k], z = P[k * 2 + 1] + VZ[k], d; depth(P[k * 2], P[k * 2 + 1]); d = D; j = MID; depth(x, z);
      if (D > 0.1 && D > d && !j && !MID) continue;                    // (no room: it would only come to stand in the next street)
      P[k * 2] = x; P[k * 2 + 1] = z; d = Math.sqrt(VX[k] * VX[k] + VZ[k] * VZ[k]); if (d > out.most) out.most = d;
    }
    walk(function (p, k, ax, az, ex, ez, L, m) {
      if (VX[k] || VZ[k] || VX[k + 1] || VZ[k + 1]) out.moved += L;
      for (var q = 0, far = 0; q <= m; q++) { depth(ax + ex * q / m, az + ez * q / m); if (FAR) far++; }
      if (far > 0 && far >= m * 0.25) { (gone = gone || new Uint8Array(n))[k] = 1; out.cut += L; }
    });
    if (gone) cut(T, gone);
    T._idx = null; T._bank = null;
    return out;
  }
  // takes pieces out of the parts: what is left of a part are parts of their own, with free ends at the gap
  function cut(T, gone) {
    var K = [], p, k, a, e, c = -1, was = -1, open = false, V = 0, i, q;       // K: part, from, to (vertices), chain, end0, end1
    for (p = 0; p < T.parts; p++) {
      a = T.first[p]; e = a + T.count[p] - 1; if (T.chain[p] !== was) { was = T.chain[p]; open = false; }
      for (k = a; k < e;) {
        if (gone[k]) { if (open) K[K.length - 1][5] = 0; open = false; k++; continue; }
        i = k; while (k < e && !gone[k]) k++; var on = open && i === a; if (!on) c++; K.push([p, i, k, c, on ? 7 : i === a && T.end0[p] !== 7 ? T.end0[p] : 0, k === e ? T.end1[p] : 0]); V += k - i + 1; open = k === e;
      }
      if (open && T.end1[p] !== 7) open = false;
    }
    if (K.length && K[K.length - 1][5] === 7) K[K.length - 1][5] = 0;
    var P = new Float32Array(V * 2), F = new Float32Array(V), H = new Float32Array(V), n = K.length, first = new Int32Array(n + 1), count = new Uint16Array(n), chain = new Int32Array(n), names = ['kind', 'mark', 'run', 'top', 'ev', 'end0', 'end1'], N = {}; names.forEach(function (s) { N[s] = new T[s].constructor(n); });
    for (V = 0, q = 0; q < n; q++) { p = K[q][0]; a = K[q][1]; e = K[q][2] + 1; first[q] = V; count[q] = e - a; chain[q] = K[q][3]; P.set(T.P.subarray(a * 2, e * 2), V * 2); F.set(T.F.subarray(a, e), V); H.set(T.H.subarray(a, e), V); names.forEach(function (s) { N[s][q] = T[s][p]; }); N.end0[q] = K[q][4]; N.end1[q] = q + 1 < n && K[q + 1][3] === K[q][3] ? 7 : K[q][5] === 7 ? 0 : K[q][5]; V += e - a; }
    first[n] = V; T.P = P; T.F = F; T.H = H; T.first = first; T.count = count; T.chain = chain; names.forEach(function (s) { T[s] = N[s]; }); T.parts = n; T.vertices = V; T.chains = c + 1;
  }
  // Where a mapped way goes through a wall there is a way through: the wall is open there, a little wider than the way (few are left, most
  // openings are in the data). ways: [{ pts, n, width, skip }]
  function gaps(T, ways) {
    var G = new Map(), B = [], p, k, i, j, u, v, l, P = T.P, at = [], num = 0;
    var span = function (ax, az, bx, bz, f) { for (var u = Math.floor(Math.min(ax, bx) / CELL); u <= Math.floor(Math.max(ax, bx) / CELL); u++) for (var v = Math.floor(Math.min(az, bz) / CELL); v <= Math.floor(Math.max(az, bz) / CELL); v++) f(u * 65537 + v); };
    for (p = 0; p < T.parts; p++) if (T.mark[p] === 0 || T.mark[p] === 3 || T.mark[p] === 6) for (k = T.first[p]; k < T.first[p] + T.count[p] - 1; k++) { i = B.length; B.push([p, k]); span(P[k * 2], P[k * 2 + 1], P[k * 2 + 2], P[k * 2 + 3], function (c) { l = G.get(c); if (l) l.push(i); else G.set(c, [i]); }); }
    for (i = 0; i < ways.length; i++) {
      var W = ways[i], q = W.pts, h = Math.max(0.9, W.width / 2) + 0.4; if (W.skip) continue;
      for (k = 0; k + 1 < W.n; k++) {
        var ax = q[k * 2], az = q[k * 2 + 1], ex = q[k * 2 + 2] - ax, ez = q[k * 2 + 3] - az, e = Math.sqrt(ex * ex + ez * ez), seen = new Set(); if (e < 1e-3) continue;
        span(ax, az, ax + ex, az + ez, function (c) { var L = G.get(c), z; if (L) for (z = 0; z < L.length; z++) seen.add(L[z]); });
        seen.forEach(function (b) {
          var m = B[b][1], cx = P[m * 2], cz = P[m * 2 + 1], fx = P[m * 2 + 2] - cx, fz = P[m * 2 + 3] - cz, x = ex * fz - ez * fx, f = Math.sqrt(fx * fx + fz * fz); if (f < 0.01 || Math.abs(x) < 0.2 * e * f) return;
          var t = ((cx - ax) * fz - (cz - az) * fx) / x, s = ((cx - ax) * ez - (cz - az) * ex) / x; if (t < 0 || t > 1 || s < 0 || s > 1) return;
          num++; open(B[b][0], m, s * f, h * e * f / Math.abs(x));
        });
      }
    }
    // opens w metres to both sides of the place s on piece m, on into the next pieces of the same part
    function open(p, m, s, w) {
      var a = T.first[p], z = a + T.count[p] - 1, k, l, from = s - w, to = s + w, o = 0;
      for (k = m; k >= a && from < o; k--) { if (k < m) o -= len(k); l = len(k); if (l > 0) at.push([k, Math.max(0, from - o) / l, k === m ? Math.min(1, to / l) : 1]); }
      for (k = m + 1, o = len(m); k < z && to > o; k++) { l = len(k); if (l > 0) at.push([k, 0, Math.min(1, (to - o) / l)]); o += l; }
    }
    function len(k) { return Math.hypot(P[k * 2 + 2] - P[k * 2], P[k * 2 + 3] - P[k * 2 + 1]); }
    if (!at.length) return 0;
    // the pieces are divided at the ends of the openings, then the middle is taken out
    var by = new Map(); at.forEach(function (a) { l = by.get(a[0]); if (l) l.push(a); else by.set(a[0], [a]); });
    var Q = [], F = [], H = [], gone = [], first = new Int32Array(T.parts + 1), count = new Uint16Array(T.parts), put = function (k, t, g) { Q.push(P[k * 2] + (t ? (P[k * 2 + 2] - P[k * 2]) * t : 0), P[k * 2 + 1] + (t ? (P[k * 2 + 3] - P[k * 2 + 1]) * t : 0)); F.push(T.F[k] + (t ? (T.F[k + 1] - T.F[k]) * t : 0)); H.push(T.H[k] + (t ? (T.H[k + 1] - T.H[k]) * t : 0)); gone.push(g ? 1 : 0); };
    for (p = 0; p < T.parts; p++) {
      first[p] = F.length; var z = T.first[p] + T.count[p] - 1;
      for (k = T.first[p]; k < z; k++) {
        l = by.get(k); if (!l) { put(k, 0, 0); continue; }
        var c = [0, 1]; l.forEach(function (a) { c.push(a[1], a[2]); }); c.sort(function (a, b) { return a - b; });
        for (j = 0; j + 1 < c.length; j++) { if (c[j + 1] - c[j] < 1e-4) continue; var mid = (c[j] + c[j + 1]) / 2; put(k, c[j], l.some(function (a) { return mid > a[1] && mid < a[2]; })); }
      }
      put(z, 0, 0); count[p] = F.length - first[p];
    }
    first[T.parts] = F.length; T.P = new Float32Array(Q); T.F = new Float32Array(F); T.H = new Float32Array(H); T.first = first; T.count = count; T.vertices = F.length;
    cut(T, gone); T._idx = null; T._bank = null;
    return num;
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
  root.TWWallFit = { fit: fit, gaps: gaps, join: join };
})(typeof globalThis !== 'undefined' ? globalThis : self);
