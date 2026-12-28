// The ground of a cell with its walls as steps: where a wall runs, the squares of the cell's height lattice (js/lattice.js) are
// replaced by triangles that end at the wall, at its foot below and at its head above. Everything farther away stays as it is.
//
// A plain script like walldata.js (it puts TWWallGround on globalThis), no three.js; works on a field() of walldata.js.
//
//   const G = globalThis.TWWallGround, F = TWWalls.field(tiles, window), fine = G.touch(F, rect, 32);      // 32 squares of 7.75 m a side
//   const bed = G.beds(F, streets, …);                               // streets made level up to the walls beside them (instead of _streetBeds)
//   … build the lattice with fine (only the smallest blocks there) and, in its adjust step, G.nodes(F, lat, bed) …
//   const S = G.surface(F, lat, G.touch(F, rect, lat.n), bed);       // or run the generators G.nodeSteps(…) and G.steps(…) in slices
//   S.quad[j * n + i] >= 0: this square is drawn by S and not by the lattice; its triangles: S.cnt[j * n + i] from number S.first[j * n + i] on
//   S.each((t, quad) => …)       triangle t: S.tri[9 t …] = corners x, y, z, x, y, z, x, y, z, counter-clockwise seen from above; x and z count from the
//                                 north-west corner of the cell (S.x0, S.z0), y is the elevation
//   S.heightAt(x, z)              the height one walks on; NaN where the lattice itself is the ground
//
// Neighbouring cells get the same points and heights on their common edge, and a square of S meets a square of the lattice without a
// gap, as long as both cells use the same raster and the same wall files (a cell at the edge of a map tile needs those of the neighbour).
//
// WHERE THE STEP IS. walldata.js gives the middle of a wall's face. A wall may lean: its foot lies run / 2 in front of that line and
// its upper edge run / 2 behind it. The ground is cut along the UPPER EDGE: the high ground ends there, the low ground goes on level under
// the leaning face. The face itself, from the line -run / 2 (foot) to +run / 2 (head), is for the caller to draw (TWWalls.Tile.strip). At the free end of a
// wall the step goes on as a short slope of the ground, see ends().
// BANKS (TWWalls.Tile.bank: 2 m or more from foot to head, gentler than about 53 degrees) are no steps: the ground itself bends along their foot line and their head
// line and climbs in between. There is no face to draw, at most a skin (slope frame, sprayed concrete) a few centimetres above the ground.
(function (root) {
  'use strict';
  var REACH = 3, FAR = 9, SNAP = 0.7, NEAR = 0.3, ARM = 0.7, ARMS = 6, WIDE = 12.1, CLOSE = 0.05, TINY = 0.004, LOOP = 3;      // the ground runs to the foot or head within REACH m; nodes farther than FAR from a wall keep the lattice's own height; 

  /** Height of the ground at a place, a wall being a step along its upper edge. Without a wall within reach: the terrace there. at.near = its distance or 1e9 */
  // (n: what F.wall(x, z, FAR) says, if that is known already)
  var HV = new Uint8Array(1024), CD = new Float64Array(1024), CK = new Int32Array(1024), ED = new Float64Array(0), EK = new Int32Array(0), EX = new Float64Array(2048);      // (for surface(): work space of a small square)
  function level(F, x, z, n) {
    if (n === undefined) n = F.wall(x, z, FAR); var v = F.terrace(x, z), r, a, b, e, w, T, p; level.near = n ? n.d : 1e9; level.slope = false; if (!n) return v; T = n.tile; p = n.part; r = T.run[p] / 2; if (r < 0.13) r = 0; a = n.side > 0 ? n.d : -n.d; if (n.t > 0 && n.t < 1) a = n.across;
    if (T.bank(p)) {      // on the slope, or beyond one of its ends (e: how far)
      e = (n.t <= 0 && n.k === T.first[p] && T.end0[p] !== 7) || (n.t >= 1 && n.k === T.first[p] + T.count[p] - 2 && T.end1[p] !== 7) ? Math.sqrt(Math.max(0, n.d * n.d - n.across * n.across)) : 0; if (e) a = n.across;
      b = Math.max(0, Math.abs(a) - r); level.slope = !b && e < 0.3; w = n.foot + (n.head - n.foot) * Math.max(0, Math.min(1, (a + r) / (2 * r))); e = Math.sqrt(e * e + b * b) / REACH; return e >= 1 ? v : w + (v - w) * e;
    }
    w = a >= r ? n.head : n.foot; e = a >= r ? a - r : Math.max(0, -a - r); e /= REACH; return e >= 1 ? v : w + (v - w) * e;
  }
  /** the ground with what the caller changes (streets made level): never on the slope of a bank */
  function ground(F, x, z, adjust) { var y = level(F, x, z); return adjust && !level.slope ? adjust(x, z, y) : y; }

  // ---- the lines along which the ground is cut, near a rectangle: pieces that only meet at common points
  // gx, gz: the lines of the fine grid; a point nearer than 4 mm to one lies on it
  function line(v, g) { var n = g.length - 1, i = Math.round((v - g[0]) / (g[n] - g[0]) * n), a = i < 0 || i > n ? NaN : g[i]; return Math.abs(v - a) < TINY ? a : v; }
  function graph(F, x0, z0, x1, z1, gx, gz, adjust) { var g = graphSteps(F, x0, z0, x1, z1, gx, gz, adjust), r; do r = g.next(); while (!r.done); return r.value; }
  function* graphSteps(F, x0, z0, x1, z1, gx, gz, adjust) {
    var A = [], q, i, k, p, seen, cell = new Map(), C = 6, key = function (a, b) { return a * 65537 + b; };      // A: ax, az, bx, bz, f0, h0, f1, h1, chain id, end code at a, end code at b, run
    for (q = 0; q < F.tiles.length; q++) {
      var T = F.tiles[q], ok = F.ok[q], list = []; if (x1 < T.x0 - WIDE || x0 > T.x1 + WIDE || z1 < T.z0 - WIDE || z0 > T.z1 + WIDE) continue; T.each(x0 - WIDE, z0 - WIDE, x1 + WIDE, z1 + WIDE, function (p) { if (ok(p)) list.push(p); });      // (the upper edge of a leaning wall lies beside its middle line; and see ends())
      for (i = 0; i < list.length; i++) {
        if ((i & 7) === 7) yield 1; p = list[i]; var r = T.run[p] / 2, k0 = T.first[p], n = T.count[p], goes = T.end1[p] === 7 && p + 1 < T.parts && ok(p + 1); if (goes && (T.bank(p) || T.bank(p + 1))) joint(T, p, q * 1e6 + T.chain[p]); if (T.bank(p)) { slope(T, p, q * 1e6 + T.chain[p]); continue; } var L = r < 0.13 ? T.P.subarray(k0 * 2, (k0 + n) * 2) : T.offset(p, r), id = q * 1e6 + T.chain[p], e0 = T.end0[p], e1 = T.end1[p];
        for (k = 0; k + 1 < n; k++) { var ax = L[k * 2], az = L[k * 2 + 1], bx = L[k * 2 + 2], bz = L[k * 2 + 3]; if (Math.abs(bx - ax) + Math.abs(bz - az) < 1e-4) { L = Float32Array.from(L); L[k * 2 + 2] = ax; L[k * 2 + 3] = az; continue; } A.push([ax, az, bx, bz, T.F[k0 + k], T.H[k0 + k], T.F[k0 + k + 1], T.H[k0 + k + 1], id, k ? 7 : e0, k + 2 < n ? 7 : e1, r < 0.13 ? 0 : 2 * r]); }
        // the next part of the chain leans differently: a short piece joins the two upper edges
        if (goes && !T.bank(p + 1)) { var r2 = T.run[p + 1] / 2, m = T.first[p + 1]; if (r2 < 0.13) r2 = 0; if ((r < 0.13 ? 0 : r) !== r2) { var L2 = r2 ? T.offset(p + 1, r2) : T.P.subarray(m * 2, m * 2 + 2), ux = L[n * 2 - 2], uz = L[n * 2 - 1]; if (Math.abs(L2[0] - ux) + Math.abs(L2[1] - uz) > 1e-4) A.push([ux, uz, L2[0], L2[1], T.F[k0 + n - 1], T.H[k0 + n - 1], T.F[m], T.H[m], id, 7, 7, 0]); } }
      }
    }
    // a bank: creases of the ground along its foot line and its head line (run = -1; wide = from one to the other)
    function crease(ax, az, a, bx, bz, b, id, wide) { if (Math.abs(bx - ax) + Math.abs(bz - az) > 1e-4) A.push([ax, az, bx, bz, a, a, b, b, id, 7, 7, -1, wide]); }
    function slope(T, p, id) { var r = T.run[p] / 2, k0 = T.first[p], n = T.count[p], j, k, L, y; for (j = 0; j < 2; j++) { L = T.offset(p, j ? r : -r); y = j ? T.H : T.F; for (k = 0; k + 1 < n; k++) crease(L[k * 2], L[k * 2 + 1], y[k0 + k], L[k * 2 + 2], L[k * 2 + 3], y[k0 + k + 1], id, 2 * r); } }
    // where part p of a chain and the next one meet and one of them is a bank: foot goes on to foot and head to head; a wall ends in the cross-section of the bank
    function joint(T, p, id) {
      var o = p + 1, a = T.first[o] - 1, b = a + 1, end = function (q, d) { var r = T.run[q] / 2, L = r < 0.13 ? T.P.subarray(T.first[q] * 2, (T.first[q] + T.count[q]) * 2) : T.offset(q, d * r), k = q === p ? L.length - 2 : 0; return [L[k], L[k + 1]]; }, U = end(p, 1), V = end(o, 1), P = T.bank(p), Q = T.bank(o), w, W, D, E, t, y, k;
      if (P && Q) { w = Math.max(T.run[p], T.run[o]); crease(U[0], U[1], T.H[a], V[0], V[1], T.H[b], id, w); U = end(p, -1); V = end(o, -1); crease(U[0], U[1], T.F[a], V[0], V[1], T.F[b], id, w); return; }
      k = P ? a : b; w = T.run[P ? p : o]; E = P ? V : U; W = P ? U : V; D = end(P ? p : o, -1); t = Math.pow(W[0] - D[0], 2) + Math.pow(W[1] - D[1], 2); t = t > 0 ? ((E[0] - D[0]) * (W[0] - D[0]) + (E[1] - D[1]) * (W[1] - D[1])) / t : 0; y = T.F[k] + (T.H[k] - T.F[k]) * Math.max(0, Math.min(1, t)); crease(D[0], D[1], T.F[k], E[0], E[1], y, id, w); crease(E[0], E[1], y, W[0], W[1], T.H[k], id, w);
    }
    // hash of the pieces, for the joints
    function put(i) { var s = A[i], a = Math.floor(Math.min(s[0], s[2]) / C), b = Math.floor(Math.max(s[0], s[2]) / C), c = Math.floor(Math.min(s[1], s[3]) / C), d = Math.floor(Math.max(s[1], s[3]) / C), u, v, l; for (u = a; u <= b; u++) for (v = c; v <= d; v++) { l = cell.get(key(u, v)); if (!l) cell.set(key(u, v), l = []); l.push(i); } }
    function around(x, z, r, f) { var a = Math.floor((x - r) / C), b = Math.floor((x + r) / C), c = Math.floor((z - r) / C), d = Math.floor((z + r) / C), u, v, l, i; for (u = a; u <= b; u++) for (v = c; v <= d; v++) { l = cell.get(key(u, v)); if (l) for (i = 0; i < l.length; i++) f(l[i]); } }
    for (i = 0; i < A.length; i++) put(i);
    var cuts = new Map(); function cutAt(i, t, x, z) { if (t < 1e-6 || t > 1 - 1e-6) return; var l = cuts.get(i); if (!l) cuts.set(i, l = []); l.push([t, x, z]); }
    // Pieces that cross are cut at the crossing. What sticks out beyond it by less than SNAP (an end at another wall) or CLOSE (any other end) goes.
    // (Nothing else moves: what lies outside of one cell must not change what its neighbour sees.)
    var stub = new Map(); function trim(i, t, len) { var s = A[i], e, d, lim, h; for (e = 0; e < 2; e++) { if (s[9 + e] === 7) continue; d = (e ? 1 - t : t) * len; lim = s[9 + e] === 1 ? SNAP : CLOSE; if (d < lim && d < 0.5 * len) { h = i * 2 + e; if (!stub.has(h) || Math.abs(t - e) < Math.abs(stub.get(h) - e)) stub.set(h, t); } } }
    yield 1; for (i = 0; i < A.length; i++) { if ((i & 31) === 31) yield 1; seen = new Set(); var s1 = A[i], xa = Math.min(s1[0], s1[2]), xb = Math.max(s1[0], s1[2]), za = Math.min(s1[1], s1[3]), zb = Math.max(s1[1], s1[3]), u0 = Math.floor(xa / C), u1 = Math.floor(xb / C), v0 = Math.floor(za / C), v1 = Math.floor(zb / C), u, v, l, j; for (u = u0; u <= u1; u++) for (v = v0; v <= v1; v++) { l = cell.get(key(u, v)); if (!l) continue; for (k = 0; k < l.length; k++) { j = l[k]; if (j <= i || seen.has(j)) continue; seen.add(j); var o = A[j]; if (Math.max(o[0], o[2]) < xa || Math.min(o[0], o[2]) > xb || Math.max(o[1], o[3]) < za || Math.min(o[1], o[3]) > zb) continue;
      if ((o[0] === s1[0] && o[1] === s1[1]) || (o[0] === s1[2] && o[1] === s1[3]) || (o[2] === s1[0] && o[3] === s1[1]) || (o[2] === s1[2] && o[3] === s1[3])) continue; var ex = s1[2] - s1[0], ez = s1[3] - s1[1], fx = o[2] - o[0], fz = o[3] - o[1], det = ex * fz - ez * fx; if (Math.abs(det) < 1e-9) continue; var t = ((o[0] - s1[0]) * fz - (o[1] - s1[1]) * fx) / det, w = ((o[0] - s1[0]) * ez - (o[1] - s1[1]) * ex) / det; if (t < 0 || t > 1 || w < 0 || w > 1) continue; var cx = s1[0] + ex * t, cz = s1[1] + ez * t; cutAt(i, t, cx, cz); cutAt(j, w, cx, cz); trim(i, t, Math.sqrt(ex * ex + ez * ez)); trim(j, w, Math.sqrt(fx * fx + fz * fz)); } } }
    // an end that stops short of another wall (within SNAP when the file says it ends there, else within CLOSE) is joined to it by a short piece
    yield 1; var more = []; for (i = 0; i < A.length; i++) for (k = 0; k < 2; k++) {
      if (!k && (i & 63) === 63) yield 1;
      var s = A[i], R = s[9 + k] === 1 ? SNAP : CLOSE; if (s[9 + k] === 7 || stub.has(i * 2 + k)) continue; var x = s[k * 2], z = s[k * 2 + 1], best = null; seen = new Set(); around(x, z, R, function (j) { if (j === i || seen.has(j)) return; seen.add(j); var o = A[j], ex = o[2] - o[0], ez = o[3] - o[1], l = ex * ex + ez * ez, t = ((x - o[0]) * ex + (z - o[1]) * ez) / l; if (o[8] === s[8] && (Math.abs(o[0] - x) + Math.abs(o[1] - z) < 1e-4 || Math.abs(o[2] - x) + Math.abs(o[3] - z) < 1e-4)) return; l = Math.sqrt(l); t = t * l < CLOSE ? 0 : (1 - t) * l < CLOSE ? 1 : t; if (t === 0 && stub.has(j * 2)) t = stub.get(j * 2); else if (t === 1 && stub.has(j * 2 + 1)) t = stub.get(j * 2 + 1); var px = o[0] + ex * t, pz = o[1] + ez * t, d = Math.pow(px - x, 2) + Math.pow(pz - z, 2); if (d < R * R && (!best || d < best.d - 1e-9)) best = { d: d, j: j, t: t, x: t === 1 ? o[2] : px, z: t === 1 ? o[3] : pz }; });
      if (!best) continue; cutAt(best.j, best.t, best.x, best.z); if (Math.abs(x - best.x) < TINY && Math.abs(z - best.z) < TINY) continue; var f_ = s[4 + k * 2], h_ = s[5 + k * 2]; more.push(k ? [x, z, best.x, best.z, f_, h_, f_, h_, s[8], 7, 7, 0] : [best.x, best.z, x, z, f_, h_, f_, h_, s[8], 7, 7, 0]);
    }
    for (i = 0; i < more.length; i++) { A.push(more[i]); put(A.length - 1); }
    // points and pieces
    var B = [], V = new Map(), vx = [], vz = [], point = function (x, z) { x = line(x, gx); z = line(z, gz); var a = Math.floor(x * 100), b = Math.floor(z * 100), u, v, l, i; for (u = a - 1; u <= a + 1; u++) for (v = b - 1; v <= b + 1; v++) { l = V.get(u * 16777259 + v); if (l) for (i = 0; i < l.length; i++) if (Math.abs(vx[l[i]] - x) < TINY && Math.abs(vz[l[i]] - z) < TINY) return l[i]; } l = V.get(a * 16777259 + b); if (!l) V.set(a * 16777259 + b, l = []); l.push(vx.length); vx.push(x); vz.push(z); return vx.length - 1; };
    yield 1; for (i = 0; i < A.length; i++) { if ((i & 63) === 63) yield 1; var a = A[i], c = cuts.get(i), last = [0, a[0], a[1]]; c = c ? c.sort(function (p, q) { return p[0] - q[0]; }) : []; c.push([1, a[2], a[3]]); var q0 = stub.has(i * 2) ? stub.get(i * 2) - 1e-9 : -1, q1 = stub.has(i * 2 + 1) ? stub.get(i * 2 + 1) + 1e-9 : 2; for (k = 0; k < c.length; k++) { var t0 = last[0], t1 = c[k][0]; if ((t0 + t1) / 2 < q0 || (t0 + t1) / 2 > q1) { last = c[k]; continue; } var pa = point(last[1], last[2]), pb = point(c[k][1], c[k][2]); if (pa !== pb) B.push({ a: pa, b: pb, ax: vx[pa], az: vz[pa], bx: vx[pb], bz: vz[pb], f0: a[4] + (a[6] - a[4]) * t0, h0: a[5] + (a[7] - a[5]) * t0, f1: a[4] + (a[6] - a[4]) * t1, h1: a[5] + (a[7] - a[5]) * t1, c0: k ? 7 : a[9], c1: k + 1 < c.length ? 7 : a[10], run: a[11], wide: a[12] || 0, of: i }); last = c[k]; } }
    yield 1; unloop(); yield* prune(); yield* ends(); yield 1;
    // around every point: the pieces that leave it, by angle, with the heights to their left and right
    var inc = new Array(vx.length); for (i = 0; i < inc.length; i++) inc[i] = []; for (i = 0; i < B.length; i++) { var g = B[i], th = Math.atan2(g.az - g.bz, g.bx - g.ax); inc[g.a].push([th, g.h0, g.f0]); inc[g.b].push([th > 0 ? th - Math.PI : th + Math.PI, g.f1, g.h1]); }
    // only steps part the ground at a point; where there is none it has one height
    for (i = 0; i < inc.length; i++) { l = inc[i].filter(function (e) { return Math.abs(e[1] - e[2]) > 1e-6; }); if (l.length) inc[i] = l.sort(function (p, q) { return p[0] - q[0]; }); else if (inc[i].length) { for (last = 0, k = 0; k < inc[i].length; k++) last += inc[i][k][1]; last /= inc[i].length; inc[i] = [[0, last, last]]; } }
    return { pieces: B, vx: vx, vz: vz, inc: inc };

    // A chain that crosses itself or runs back at a corner of the survey (loops of some decimetres, spikes) would have the ground of its one side between pieces of the
    // other, and the triangles beside it would climb from the foot to half the height of the wall: what lies between two visits of one point goes.
    function unloop() {
      var out = [], at = new Map(), len = 0, chain = NaN, last = -1, i, k, s, c;
      for (i = 0; i < B.length; i++) {
        s = B[i]; c = A[s.of][8]; if (s.run < 0 || c !== chain || s.a !== last) { at.clear(); chain = s.run < 0 ? NaN : c; len = 0; if (s.run >= 0) at.set(s.a, [out.length, 0]); }
        out.push(s); last = s.b; if (s.run < 0) continue; len += Math.sqrt(Math.pow(s.bx - s.ax, 2) + Math.pow(s.bz - s.az, 2)); k = at.get(s.b);
        if (k && len - k[1] < LOOP) { while (out.length > k[0]) { c = out.pop(); if (c.b !== s.b) at.delete(c.b); } len = k[1]; } else at.set(s.b, [out.length, len]);
      }
      // two pieces between the same two points (ends that were both joined to each other): one is enough, and of a pair there and back none
      var by = new Map(), g; for (i = 0; i < out.length; i++) { s = out[i]; if (s.run < 0) continue; k = Math.min(s.a, s.b) * 67108864 + Math.max(s.a, s.b); g = by.get(k); if (g === undefined) by.set(k, i); else if (out[g]) { if (out[g].a !== s.a) out[g] = null; out[i] = null; } }
      B = out.filter(Boolean);
      // a last piece too short to be closed at its end (see ends()): the wall ends one point earlier
      var deg = new Map(), next = function (p, e) { return (p.a === e ? 1 : 0) + (p.b === e ? 2 : 0); }; for (i = 0; i < B.length; i++) { deg.set(B[i].a, (deg.get(B[i].a) || 0) + 1); deg.set(B[i].b, (deg.get(B[i].b) || 0) + 1); }
      for (i = 0; i < B.length; i++) for (k = -1; k <= 1; k += 2) {
        for (g = i; ; g += k) { s = B[g]; c = B[g + k]; if (!s || !c || s.run < 0 || c.run < 0 || (k > 0 ? s.c0 : s.c1) > 2 || deg.get(k > 0 ? s.a : s.b) !== 1 || deg.get(k > 0 ? s.b : s.a) !== 2 || next(c, k > 0 ? s.b : s.a) !== (k > 0 ? 1 : 2) || Math.sqrt(Math.pow(s.bx - s.ax, 2) + Math.pow(s.bz - s.az, 2)) >= 0.2) break; if (k > 0) { c.c0 = s.c0; deg.set(s.b, 1); } else { c.c1 = s.c1; deg.set(s.a, 1); } s.run = -2; }
      }
      B = B.filter(function (p) { return p.run !== -2; });
    }

    // Loose ends: a crease that sticks out beyond a wall or another bank by less than its own width goes, and so does what a wall has inside the slope of a bank it ends at.
    function* prune() {
      var adj = [], i, j, q, s, v, path, len, hit, soft, gone = new Uint8Array(B.length), any = false; for (i = 0; i < B.length; i++) if (B[i].run < 0) any = true; if (!any) return; for (i = 0; i < vx.length; i++) adj.push([]); for (i = 0; i < B.length; i++) { adj[B[i].a].push(i); adj[B[i].b].push(i); }
      for (i = 0; i < vx.length; i++) {
        if ((i & 127) === 127) yield 1; if (adj[i].length !== 1) continue; q = adj[i][0]; s = B[q]; soft = s.run < 0; if (!soft && (s.a === i ? s.c0 : s.c1) > 2) continue; path = []; len = 0; v = i; hit = false; var most = soft ? s.wide + 1 : 8;
        for (;;) { s = B[q]; if (!soft && !onBank((s.ax + s.bx) / 2, (s.az + s.bz) / 2)) break; path.push(q); len += Math.sqrt(Math.pow(s.bx - s.ax, 2) + Math.pow(s.bz - s.az, 2)); if (len > most) break; v = s.a === v ? s.b : s.a; if (adj[v].length !== 2) { for (j = 0; j < adj[v].length; j++) if (adj[v][j] !== q && (soft || B[adj[v][j]].run < 0)) hit = true; break; } j = adj[v][0] === q ? adj[v][1] : adj[v][0]; if (B[j].run < 0 !== soft) { hit = true; break; } q = j; }
        if (hit) for (j = 0; j < path.length; j++) gone[path[j]] = 1;
      }
      B = B.filter(function (_, i) { return !gone[i]; });
    }
    function onBank(x, z) { for (var q = 0; q < F.tiles.length; q++) { var T = F.tiles[q], ok = F.ok[q], n = T.nearest(x, z, 6, function (p) { return ok(p) && T.bank(p); }); if (n && n.t > 0 && n.t < 1 && Math.abs(n.across) < T.run[n.part] / 2 - 0.02) return true; } return false; }

    // FREE ENDS. In the survey the ground is level at the foot and at the head up to the very end of a wall; beyond it the two meet. So here they meet in the end point,
    // but only over the last 0.3 m of the wall and along a line square to it (an arm on either side): a slope as wide as the wall's own lean, at least 1.4 m, from the
    // level of the foot in front to that of the head behind. What a leaning face covers thus goes on as a slope of the ground.
    function* ends() {
      var deg = new Uint16Array(vx.length), soft = new Uint16Array(vx.length), sum = new Float64Array(vx.length), E = [], n = B.length, i, j, k, s, e, l, ux, uz, a, b, c; for (i = 0; i < n; i++) { s = B[i]; if (s.run < 0) { soft[s.a]++; sum[s.a] += s.f0; soft[s.b]++; sum[s.b] += s.f1; } else { deg[s.a]++; deg[s.b]++; } }
      // a wall that ends at a crease (or goes over into a bank) closes there at the height of the slope
      for (i = 0; i < n; i++) for (k = 0; k < 2; k++) { s = B[i]; j = k ? s.b : s.a; if (s.run < 0 || deg[j] !== 1 || !soft[j]) continue; l = Math.sqrt(Math.pow(s.bx - s.ax, 2) + Math.pow(s.bz - s.az, 2)); shut(s, k, l, sum[j] / soft[j]); }
      yield 1; for (i = 0; i < n; i++) for (k = 0; k < 2; k++) { if (!k && (i & 63) === 63) yield 1; s = B[i]; j = k ? s.b : s.a; if (s.run < 0 || (k ? s.c1 : s.c0) > 2 || deg[j] !== 1 || soft[j]) continue; ux = s.bx - s.ax; uz = s.bz - s.az; l = Math.sqrt(ux * ux + uz * uz); if (l < 0.2) continue; ux /= l; uz /= l; e = { i: i, k: k, x: k ? s.bx : s.ax, z: k ? s.bz : s.az, l: l, way: (k ? s.c1 : s.c0) === 2, arm: [] }; for (j = 0; j < 2; j++) { c = j ? -1 : 1; b = reach(s.run, j); e.arm.push([uz * c, -ux * c, b < 0.1 ? 0 : clear(e.x, e.z, uz * c, -ux * c, b + 0.3, s.of) - 0.3]); } E.push(e); }      // arm 0 behind (high), 1 in front (low)
      // an arm that meets another one goes, and so does the other
      var H = new Map(), K = []; for (i = 0; i < E.length; i++) for (j = 0; j < 2; j++) { a = E[i].arm[j]; if (a[2] < 0.3) { a[2] = 0; continue; } K.push([E[i].x, E[i].z, E[i].x + a[0] * a[2], E[i].z + a[1] * a[2], a, false]); b = key(Math.floor(E[i].x / C), Math.floor(E[i].z / C)); l = H.get(b); if (!l) H.set(b, l = []); l.push(K.length - 1); }
      for (i = 0; i < K.length; i++) { a = K[i]; var u0 = Math.floor(a[0] / C), v0 = Math.floor(a[1] / C), u, v; for (u = u0 - 2; u <= u0 + 2; u++) for (v = v0 - 2; v <= v0 + 2; v++) { l = H.get(key(u, v)); if (l) for (j = 0; j < l.length; j++) if (l[j] > i && meet(a, K[l[j]])) a[5] = K[l[j]][5] = true; } }
      for (i = 0; i < K.length; i++) if (K[i][5]) K[i][4][2] = 0;
      for (i = 0; i < E.length; i++) {
        if ((i & 7) === 7) yield 1; e = E[i]; s = B[e.i]; k = e.k; if (!e.arm[0][2] && !e.arm[1][2]) continue; var F1 = k ? s.f1 : s.f0, H1 = k ? s.h1 : s.h0, m = own(e, e.x, e.z, F1 + (H1 - F1) * Math.min(1, 0.5 + s.run / 4 / ARM)), p = k ? s.b : s.a, x, z, q; if (!shut(s, k, e.l, m)) continue;
        for (j = 0; j < 2; j++) { a = e.arm[j]; if (!a[2]) continue; x = e.x + a[0] * a[2]; z = e.z + a[1] * a[2]; b = own(e, x, z, j ? F1 : H1); q = point(x, z); if (q !== p) B.push(piece(p, q, m, m, b, b)); }
      }
    }
    // foot and head of piece s meet at height m in its end k, over the last 0.3 m (l: its length before anything was cut off)
    function shut(s, k, l, m) {
      var ux = s.bx - s.ax, uz = s.bz - s.az, c = Math.min(0.3, 0.4 * l) / Math.sqrt(ux * ux + uz * uz), x, z, f, h, q, p = k ? s.b : s.a; if (!(c <= 0.5)) return false; if (k) c = 1 - c; x = s.ax + ux * c; z = s.az + uz * c; f = s.f0 + (s.f1 - s.f0) * c; h = s.h0 + (s.h1 - s.h0) * c; q = point(x, z); if (q === p || q === (k ? s.a : s.b)) return false;
      B.push(k ? piece(q, p, f, h, m, m) : piece(p, q, m, m, f, h)); if (k) { s.b = q; s.bx = vx[q]; s.bz = vz[q]; s.f1 = f; s.h1 = h; } else { s.a = q; s.ax = vx[q]; s.az = vz[q]; s.f0 = f; s.h0 = h; } return true;
    }
    function reach(run, j) { var r = run / 2, w = Math.max(r, ARM); return j ? Math.min(ARMS, r + w) : w - r; }      // length of the arm behind (0) and in front (1)
    function own(e, x, z, y) { return adjust ? adjust(x, z, y) : y; }      // where a way goes through the wall or past its end the ground is that of the way
    function piece(a, b, f0, h0, f1, h1) { return { a: a, b: b, ax: vx[a], az: vz[a], bx: vx[b], bz: vz[b], f0: f0, h0: h0, f1: f1, h1: h1, c0: 7, c1: 7, run: 0, of: -1 }; }
    /** free length from (x, z) in the direction (ux, uz) before another wall (all but piece no. of) comes in the way, at most r */
    function clear(x, z, ux, uz, r, of) { var best = r; around(x + ux * r / 2, z + uz * r / 2, r / 2 + 0.1, function (j) { if (j === of) return; var o = A[j], fx = o[2] - o[0], fz = o[3] - o[1], det = ux * fz - uz * fx, t, w; if (Math.abs(det) < 1e-9) return; t = ((o[0] - x) * fz - (o[1] - z) * fx) / det; w = ((o[0] - x) * uz - (o[1] - z) * ux) / det; if (t > 0.02 && t < best && w >= -0.05 && w <= 1.05) best = t; }); return best; }
    function meet(p, q) { var ex = p[2] - p[0], ez = p[3] - p[1], fx = q[2] - q[0], fz = q[3] - q[1], det = ex * fz - ez * fx, t, w; if (Math.abs(det) < 1e-9) return false; t = ((q[0] - p[0]) * fz - (q[1] - p[1]) * fx) / det; w = ((q[0] - p[0]) * ez - (q[1] - p[1]) * ex) / det; return t > -0.1 && t < 1.1 && w > -0.1 && w < 1.1; }
  }
  // height at a point of a wall for a triangle that lies in the direction th (seen from above, counter-clockwise from east)
  function sector(I, th) { var n = I.length, i = 0; while (i < n && I[i][0] <= th) i++; return (I[(i + n - 1) % n][1] + I[i % n][2]) / 2; }

  /** n x n squares of the rectangle: 1 where a wall passes or comes nearer than 0.3 m, and beside its free ends */
  function touch(F, rect, n) {
    var out = new Uint8Array(n * n), sx = (rect.x1 - rect.x0) / n, sz = (rect.z1 - rect.z0) / n, q; for (q = 0; q < F.tiles.length; q++) (function (T, ok) {
      if (rect.x1 < T.x0 - 9 || rect.x0 > T.x1 + 9 || rect.z1 < T.z0 - 9 || rect.z0 > T.z1 + 9) return; T.each(rect.x0 - 6, rect.z0 - 6, rect.x1 + 6, rect.z1 + 6, function (p) { if (!ok(p)) return; var r = T.run[p] / 2, k0 = T.first[p], m = T.count[p], bank = T.bank(p), L = r < 0.13 ? T.P.subarray(k0 * 2, (k0 + m) * 2) : T.offset(p, r), k, M = NEAR + r, i, j; if (bank) { M = NEAR; var D = T.offset(p, -r); for (k = 0; k + 1 < m; k++) { mark(L[k * 2], L[k * 2 + 1], L[k * 2 + 2], L[k * 2 + 3]); mark(D[k * 2], D[k * 2 + 1], D[k * 2 + 2], D[k * 2 + 3]); } mark(L[0], L[1], D[0], D[1]); k = m * 2 - 2; mark(L[k], L[k + 1], D[k], D[k + 1]); if (T.end1[p] === 7 && p + 1 < T.parts && ok(p + 1)) next(p + 1, 0, L[k], L[k + 1], D[k], D[k + 1]); if (T.end0[p] === 7 && p > 0 && ok(p - 1)) next(p - 1, 1, L[0], L[1], D[0], D[1]); return; } for (k = 0; k + 1 < m; k++) mark(L[k * 2], L[k * 2 + 1], L[k * 2 + 2], L[k * 2 + 3]); if (T.end0[p] < 3) arms(L[0], L[1], L[2] - L[0], L[3] - L[1]); if (T.end1[p] < 3) arms(L[m * 2 - 2], L[m * 2 - 1], L[m * 2 - 2] - L[m * 2 - 4], L[m * 2 - 1] - L[m * 2 - 3]);
        function next(o, last, lx, lz, dx, dz) { var w = T.run[o] / 2, a, b, e; if (w < 0.13) w = 0; a = T.offset(o, w); b = T.offset(o, -w); e = last ? a.length - 2 : 0; mark(lx, lz, a[e], a[e + 1]); mark(dx, dz, b[e], b[e + 1]); }
        function arms(x, z, ux, uz) { var l = Math.sqrt(ux * ux + uz * uz) || 1, q = r < 0.13 ? 0 : r, w = Math.max(q, ARM), lo = Math.min(ARMS, q + w), up = w - q; ux /= l; uz /= l; M = NEAR; mark(x + uz * up, z - ux * up, x - uz * lo, z + ux * lo); }
        function mark(ax, az, bx, bz) { var i0 = Math.max(0, Math.floor((Math.min(ax, bx) - M - rect.x0) / sx)), i1 = Math.min(n - 1, Math.floor((Math.max(ax, bx) + M - rect.x0) / sx)), j0 = Math.max(0, Math.floor((Math.min(az, bz) - M - rect.z0) / sz)), j1 = Math.min(n - 1, Math.floor((Math.max(az, bz) + M - rect.z0) / sz));
        for (j = j0; j <= j1; j++) for (i = i0; i <= i1; i++) if (!out[j * n + i] && inBox(ax, az, bx, bz, rect.x0 + i * sx - M, rect.z0 + j * sz - M, rect.x0 + (i + 1) * sx + M, rect.z0 + (j + 1) * sz + M)) out[j * n + i] = 1; } }); })(F.tiles[q], F.ok[q]);
    return out;
  }
  var T0 = 0, T1 = 0; function inBox(ax, az, bx, bz, x0, z0, x1, z1) {
    var t0 = 0, t1 = 1, i, t, d, r; if ((ax < x0 && bx < x0) || (ax > x1 && bx > x1) || (az < z0 && bz < z0) || (az > z1 && bz > z1)) return false;
    for (i = 0; i < 4; i++) { if (i === 0) { d = ax - bx; r = ax - x0; } else if (i === 1) { d = bx - ax; r = x1 - ax; } else if (i === 2) { d = az - bz; r = az - z0; } else { d = bz - az; r = z1 - az; } if (d === 0) { if (r < 0) return false; } else { t = r / d; if (d < 0) { if (t > t0) t0 = t; } else if (t < t1) t1 = t; if (t0 > t1) return false; } } T0 = t0; T1 = t1; return true;
  }

  /**
   * Heights of the lattice's free nodes near a wall: the ground on the node's own side of the wall. For buildLattice's adjust step.
   * adjust (optional): (x, z, y) => height, applied to all free nodes, see beds(). vs: vertical scale of the lattice. nodeSteps: the same as a generator, a row at a time
   */
  function nodes(F, lat, adjust, vs) { var g = nodeSteps(F, lat, adjust, vs), r; do r = g.next(); while (!r.done); return r.value; }
  function* nodeSteps(F, lat, adjust, vs) { var n = lat.n, N1 = n + 1, i, j, k, x, z, y, c = 0; vs = vs || 1; for (j = 0; j <= n; j++) { for (i = 0; i <= n; i++) { k = j * N1 + i; if (lat.free && !lat.free[k]) continue; x = lat.x0 + (lat.x1 - lat.x0) * (i / n); z = lat.z0 + (lat.z1 - lat.z0) * (j / n); y = NaN; if (F.wall(x, z, FAR)) { y = ground(F, x, z, adjust); c++; } else if (adjust) y = adjust(x, z, lat.h[k] / vs); if (y === y) lat.h[k] = y * vs; } yield 1; } return c; }

  /**
   * Streets on the ground made level across their width, up to the walls beside them: _streetBeds of js/world.js as a function of the place, with walls.
   *   ways   [{ pts: [x, z, x, z, …], width, cap }] near the cell: middle lines, best after room() of walldata.js; cap: bit 1 = the way goes on as a bridge
   *          before its first point, bit 2 = after its last one
   *   o      flat 8, blend 8   level this far beyond the edge of the way, back to the terrain over the next metres; also functions of (x, z), smaller near water
   *          reach 16          the largest flat + blend
   *          step 4            the height is the mean of five places this far apart along the way
   *          cap 11.2          before a bridge the bed goes on this far
   *          along             (x, z) => height along a way; default: the ground of F
   * -> (x, z, y) => height with the streets made level: for the free nodes of the lattice, and as adjust of surface().
   * A street does not lift or lower what lies behind a wall, and its own height does not come from there either.
   */
  function beds(F, ways, o) {
    o = o || {}; var fl = o.flat === undefined ? 8 : o.flat, bl = o.blend === undefined ? 8 : o.blend, RE = o.reach || (typeof fl === 'number' && typeof bl === 'number' ? fl + bl : 16), ST = o.step || 4, CAP = o.cap || 11.2, along = o.along || function (x, z) { return F.at(x, z); };
    var C = 16, cell = new Map(), S = [], i, k, u, v, l, R, ok = F.tiles.map(function (t, q) { return F._notHouse(q); });
    for (i = 0; i < ways.length; i++) {
      var p = ways[i].pts, hw = ways[i].width / 2, cap = ways[i].cap | 0, len = 0, arc = 0; R = hw + RE + (cap ? CAP : 0); for (k = 0; k + 3 < p.length; k += 2) len += Math.sqrt(Math.pow(p[k + 2] - p[k], 2) + Math.pow(p[k + 3] - p[k + 1], 2));
      for (k = 0; k + 3 < p.length; k += 2) { var ax = p[k], az = p[k + 1], dx = p[k + 2] - ax, dz = p[k + 3] - az, L = Math.sqrt(dx * dx + dz * dz); if (!(L > 1e-3)) continue; var u0 = Math.floor((Math.min(ax, ax + dx) - R) / C), u1 = Math.floor((Math.max(ax, ax + dx) + R) / C), v0 = Math.floor((Math.min(az, az + dz) - R) / C), v1 = Math.floor((Math.max(az, az + dz) + R) / C);
        for (u = u0; u <= u1; u++) for (v = v0; v <= v1; v++) { l = cell.get(u * 65537 + v); if (!l) cell.set(u * 65537 + v, l = []); l.push(S.length); } S.push([ax, az, dx / L, dz / L, L, hw, k === 0 && (cap & 1), k + 5 >= p.length && (cap & 2), cap & 1 ? arc : Infinity, cap & 2 ? len - arc : Infinity]); arc += L; }
    }
    function wall(ax, az, bx, bz) { for (var q = 0; q < F.tiles.length; q++) { var T = F.tiles[q]; if (Math.max(ax, bx) < T.x0 || Math.min(ax, bx) > T.x1 || Math.max(az, bz) < T.z0 || Math.min(az, bz) > T.z1) continue; if (T.cross(ax, az, bx, bz, ok[q])) return true; } return false; }
    return function (x, z, y) {
      var l = cell.get(Math.floor(x / C) * 65537 + Math.floor(z / C)), c = [], i, s, t, q, qx, qz, e, past, side, w, sum, last, d, h, n, f, b; if (!l) return y;
      for (i = 0; i < l.length; i++) { s = S[l[i]]; t = (x - s[0]) * s[2] + (z - s[1]) * s[3]; past = s[6] && t < 0 ? -t : s[7] && t > s[4] ? t - s[4] : 0; if (past > CAP) continue; q = past ? Math.abs((x - s[0]) * s[3] - (z - s[1]) * s[2]) : 0; t = t < 0 ? 0 : t > s[4] ? s[4] : t; qx = s[0] + s[2] * t; qz = s[1] + s[3] * t; side = (past ? q : Math.sqrt((x - qx) * (x - qx) + (z - qz) * (z - qz))) - s[5]; if (side < RE) c.push([side + past, qx, qz, s[2], s[3], side, s[8] + t, s[9] - t]); }
      if (!c.length) return y; c.sort(function (p, q) { return p[0] - q[0] || p[1] - q[1] || p[2] - q[2] || p[3] - q[3] || p[4] - q[4]; });      // (the same way in every cell)
      for (i = 0; i < c.length; i++) if (!wall(c[i][1], c[i][2], x, z)) break; if (i === c.length) return y; s = c[i]; e = s[5]; f = typeof fl === 'number' ? fl : fl(x, z); b = typeof bl === 'number' ? bl : bl(x, z); if (e >= f + b) return y; w = e <= f ? 1 : 1 - (e - f) / b; w = w * w * (3 - 2 * w);
      h = sum = along(s[1], s[2]); for (n = -1; n <= 1; n += 2) for (last = h, q = 0, t = 1; t <= 2; t++) { d = Math.max(-s[6], Math.min(s[7], n * t * ST)); if (q !== null && !wall(s[1] + s[3] * q, s[2] + s[4] * q, s[1] + s[3] * d, s[2] + s[4] * d)) { last = along(s[1] + s[3] * d, s[2] + s[4] * d); q = d; } else q = null; sum += last; }
      return y + w * (sum / 5 - y);
    };
  }

  /**
   * The squares with walls as triangles. lat: { n, x0, z0, x1, z1, h } with the heights of nodes(); quads: result of touch() for lat.n;
   * adjust (optional): (x, z, y) => height for the points between the lattice's nodes, where the caller changes the ground: see beds();
   * sub: every square is divided sub x sub: 1 (default) or 2 = more than twice the triangles, a little more exact (0.22 instead of 0.25 m rms within 2 m of a wall).
   * Neighbouring cells need the same sub.
   */
  function surface(F, lat, quads, adjust, sub) { var g = steps(F, lat, quads, adjust, sub), r; do r = g.next(); while (!r.done); return r.value; }
  function* steps(F, lat, quads, adjust, sub, rims) {      // rims: the marks of the cells to the north, east, south and west, where they are known
    var SUB = sub || 1, n = lat.n, N1 = n + 1, h = lat.h, ox = lat.x0, oz = lat.z0, W = lat.x1 - lat.x0, D = lat.z1 - lat.z0, m = n * SUB, X = new Float64Array(m + 1), Z = new Float64Array(m + 1), quad = new Int32Array(n * n + 1).fill(-1), i, j, a, b, k, q, OT = new Float32Array(9216), nt = 0, first = new Int32Array(m * m), cnt = new Uint16Array(m * m), y = new Float32Array((m + 1) * (m + 1)).fill(NaN);
    for (i = 0; i <= m; i++) { X[i] = lat.x0 + W * (i / m); Z[i] = lat.z0 + D * (i / m); } var G = yield* graphSteps(F, lat.x0 - 2, lat.z0 - 2, lat.x1 + 2, lat.z1 + 2, X, Z, adjust), B = G.pieces; yield 1;
    // pieces by small square
    var by = new Map(); for (q = 0; q < B.length; q++) { var s = B[q], i0 = Math.max(0, Math.floor((Math.min(s.ax, s.bx) - lat.x0) / W * m - 1e-6)), i1 = Math.min(m - 1, Math.floor((Math.max(s.ax, s.bx) - lat.x0) / W * m + 1e-6)), j0 = Math.max(0, Math.floor((Math.min(s.az, s.bz) - lat.z0) / D * m - 1e-6)), j1 = Math.min(m - 1, Math.floor((Math.max(s.az, s.bz) - lat.z0) / D * m + 1e-6)); for (j = j0; j <= j1; j++) for (i = i0; i <= i1; i++) if (inBox(s.ax, s.az, s.bx, s.bz, X[i], Z[j], X[i + 1], Z[j + 1])) { k = j * m + i; var l = by.get(k); if (!l) by.set(k, l = []); l.push(q); } }
    var isQuad = function (i, j, e) { return i < 0 || j < 0 || i >= n || j >= n ? e : quads[j * n + i] === 1; };
    // border squares: the neighbour cell marks its squares by the same rule
    var rim = rims || [], side; for (side = 0; side < 4 && !rims; side++) { yield 1; rim.push(touch(F, side === 0 ? { x0: lat.x0, x1: lat.x1, z0: lat.z0 - D, z1: lat.z0 } : side === 1 ? { x0: lat.x1, x1: lat.x1 + W, z0: lat.z0, z1: lat.z1 } : side === 2 ? { x0: lat.x0, x1: lat.x1, z0: lat.z1, z1: lat.z1 + D } : { x0: lat.x0 - W, x1: lat.x0, z0: lat.z0, z1: lat.z1 }, n)); } yield 1;
    var both = function (i, j, i2, j2) { var o = i2 < 0 ? rim[3][j2 * n + n - 1] : i2 >= n ? rim[1][j2 * n] : j2 < 0 ? rim[0][(n - 1) * n + i2] : j2 >= n ? rim[2][i2] : quads[j2 * n + i2]; return isQuad(i, j, false) && o === 1; };
    /** height of point (a, b) of the fine grid; on an edge between a square with walls and one without it lies on the straight line between the nodes */
    function node(a, b) {
      var k = b * (m + 1) + a, v = y[k]; if (v === v) return v; var ia = a % SUB, ib = b % SUB, own = function () { return ground(F, X[a], Z[b], adjust); }, i = (a - ia) / SUB, j = (b - ib) / SUB; if (!ia && !ib) v = h[j * N1 + i]; else if (ia && ib) v = own();
      else if (ia) v = (j > 0 ? both(i, j - 1, i, j) : both(i, j, i, j - 1)) ? own() : h[j * N1 + i] + (h[j * N1 + i + 1] - h[j * N1 + i]) * (ia / SUB);
      else v = (i > 0 ? both(i - 1, j, i, j) : both(i, j, i - 1, j)) ? own() : h[j * N1 + i] + (h[(j + 1) * N1 + i] - h[j * N1 + i]) * (ib / SUB);
      return y[k] = v;
    }
    // ---- one small square with walls: its corners, the points where walls enter, the points of walls inside; walls and border are edges, the rest is filled with the shortest edges that fit
    var px = new Float64Array(256), pz = new Float64Array(256), pk = new Int32Array(256), pi = new Int32Array(256), np, EA = [], EB = [];
    function add(x, z, kind, id) { for (var i = 0; i < np; i++) if (Math.abs(px[i] - x) + Math.abs(pz[i] - z) < 1e-3) { if (kind === 1 && pk[i] !== 1 && pk[i] !== 0) { pk[i] = 1; pi[i] = id; } return i; } if (np >= 255) return -1; px[np] = x; pz[np] = z; pk[np] = kind; pi[np] = id; return np++; }
    function cross(a, b, c, d) { if (a === c || a === d || b === c || b === d) return false; var ax = px[a], az = pz[a], ex = px[b] - ax, ez = pz[b] - az, u = ex * (pz[c] - az) - ez * (px[c] - ax), v = ex * (pz[d] - az) - ez * (px[d] - ax); if ((u > 1e-9 && v > 1e-9) || (u < -1e-9 && v < -1e-9)) return false;
      if (u < 1e-9 && u > -1e-9 && v < 1e-9 && v > -1e-9) { var l = ex * ex + ez * ez, s = ((px[c] - ax) * ex + (pz[c] - az) * ez) / l, t = ((px[d] - ax) * ex + (pz[d] - az) * ez) / l; return Math.max(0, Math.min(s, t)) < Math.min(1, Math.max(s, t)) - 1e-6; }      // on one line: only where they overlap
      var gx = px[d] - px[c], gz = pz[d] - pz[c]; u = gx * (az - pz[c]) - gz * (ax - px[c]); v = gx * (pz[b] - pz[c]) - gz * (px[b] - px[c]); return !((u > 1e-9 && v > 1e-9) || (u < -1e-9 && v < -1e-9)); }
    function through(a, b) { var ex = px[b] - px[a], ez = pz[b] - pz[a], l = ex * ex + ez * ez, i, t, d; for (i = 0; i < np; i++) { if (i === a || i === b) continue; t = ((px[i] - px[a]) * ex + (pz[i] - pz[a]) * ez) / l; if (t <= 0 || t >= 1) continue; d = (px[i] - px[a]) * ez - (pz[i] - pz[a]) * ex; if (d * d < 1e-10 * l) return i; } return -1; }      // a point that lies on the edge a, b
    // what CD and CK hold, by CD (equal ones stay in their order)
    function byKey(l) {
      var i, j, d, k, s, e, w, a, b, D = CD, K = CK, t; for (s = 0; s < l; s += 12) { e = s + 12 < l ? s + 12 : l; for (i = s + 1; i < e; i++) { d = D[i]; k = K[i]; for (j = i - 1; j >= s && D[j] > d; j--) { D[j + 1] = D[j]; K[j + 1] = K[j]; } D[j + 1] = d; K[j + 1] = k; } }
      if (l <= 12) return; if (ED.length < CD.length) { ED = new Float64Array(CD.length); EK = new Int32Array(CD.length); } var D2 = ED, K2 = EK;
      for (w = 12; w < l; w *= 2) { for (s = 0; s < l; s += 2 * w) { a = s; e = s + w < l ? s + w : l; b = e; j = b + w < l ? b + w : l; for (i = s; i < j; i++) if (a < e && (b >= j || D[a] <= D[b])) { D2[i] = D[a]; K2[i] = K[a++]; } else { D2[i] = D[b]; K2[i] = K[b++]; } } t = D; D = D2; D2 = t; t = K; K = K2; K2 = t; }
      if (D !== CD) { CD.set(D.subarray(0, l)); CK.set(K.subarray(0, l)); }
    }
    function bound(i, u, v) { if (i * 4 + 4 > EX.length) { var T = new Float64Array(EX.length * 2); T.set(EX); EX = T; } i *= 4; EX[i] = Math.min(px[u], px[v]); EX[i + 1] = Math.max(px[u], px[v]); EX[i + 2] = Math.min(pz[u], pz[v]); EX[i + 3] = Math.max(pz[u], pz[v]); }
    function square(a, b, list) {
      var x0 = X[a], x1 = X[a + 1], z0 = Z[b], z1 = Z[b + 1], i, j, e, edge = 0, on = [[0, 1], [1, 2], [3, 2], [0, 3]], rims = [[], [], [], []]; np = 0; EA.length = EB.length = 0; add(x0, z0, 0, b * (m + 1) + a); add(x0, z1, 0, (b + 1) * (m + 1) + a); add(x1, z1, 0, (b + 1) * (m + 1) + a + 1); add(x1, z0, 0, b * (m + 1) + a + 1);      // NW SW SE NE
      function end(s, t, q) { // point of piece s at t: inside a point of the graph, on the border of the square computed from the coordinate of that border (never one the piece runs along)
        if (t <= 0) { return add(s.ax, s.az, 1, s.a); } if (t >= 1) return add(s.bx, s.bz, 1, s.b); var x = s.ax + (s.bx - s.ax) * t, z = s.az + (s.bz - s.az) * t, up = s.ax === s.bx, dw = up ? 1e9 : Math.abs(x - x0), de = up ? 1e9 : Math.abs(x - x1), flat = s.az === s.bz, dn = flat ? 1e9 : Math.abs(z - z0), ds = flat ? 1e9 : Math.abs(z - z1), d = Math.min(dw, de, dn, ds), t2; if (d === dw || d === de) { x = d === dw ? x0 : x1; t2 = (x - s.ax) / (s.bx - s.ax); z = s.az + (s.bz - s.az) * t2; } else { z = d === dn ? z0 : z1; t2 = (z - s.az) / (s.bz - s.az); x = s.ax + (s.bx - s.ax) * t2; } return add(x, z, 2 + q, Math.round(t2 * 1e6)); }
      for (i = 0; i < list.length; i++) { var s = B[list[i]]; if (!inBox(s.ax, s.az, s.bx, s.bz, x0, z0, x1, z1)) continue; if (T1 - T0 < 1e-9) { if (T0 <= 0) add(s.ax, s.az, 1, s.a); else if (T1 >= 1) add(s.bx, s.bz, 1, s.b); continue; } var t0 = T0, t1 = T1, u = end(s, t0, list[i]), v = end(s, t1, list[i]); if (u < 0 || v < 0 || u === v) continue; EA.push(u); EB.push(v); }
      // border of the square in order
      for (i = 0; i < np; i++) { if (Math.abs(px[i] - x0) < 1e-6 && i !== 0 && i !== 1) rims[0].push(i); else if (Math.abs(pz[i] - z1) < 1e-6 && i > 3) rims[1].push(i); else if (Math.abs(px[i] - x1) < 1e-6 && i > 3) rims[2].push(i); else if (Math.abs(pz[i] - z0) < 1e-6 && i > 3) rims[3].push(i); }
      for (e = 0; e < 4; e++) { var R = rims[e], vert = e === 0 || e === 2; R.sort(function (p, q) { return vert ? pz[p] - pz[q] : px[p] - px[q]; }); R.unshift(on[e][0]); R.push(on[e][1]); edge += R.length - 1; for (i = 0; i + 1 < R.length; i++) { EA.push(R[i]); EB.push(R[i + 1]); } }
      // a crease that turns back runs over itself: the points on an edge part it
      for (i = 0; i < EA.length; i++) if ((j = through(EA[i], EB[i])) >= 0) { EA.push(j); EB.push(EB[i]); EB[i--] = j; }
      // doubles out, then the other edges, short ones first
      if (HV.length < np * np) HV = new Uint8Array(np * np); var have = HV.fill(0, 0, np * np), na = 0; for (i = 0; i < EA.length; i++) { u = EA[i]; v = EB[i]; if (have[u * np + v]) continue; have[u * np + v] = have[v * np + u] = 1; EA[na] = u; EB[na++] = v; } EA.length = EB.length = na;
      var nc = 0; if (CD.length < np * np) { CD = new Float64Array(np * np); CK = new Int32Array(np * np); } for (i = 0; i < np; i++) for (j = i + 1; j < np; j++) if (!have[i * np + j]) { u = px[i] - px[j]; v = pz[i] - pz[j]; CK[nc] = i * 256 + j; CD[nc++] = u * u + v * v; } byKey(nc);
      // so many edges and it is all triangles: no need to try the long ones (unless two walls cross where the graph has no point)
      var full = 3 * np - 3 - edge; for (i = 0; i < na && full; i++) { u = EA[i]; v = EB[i]; var ex0 = Math.min(px[u], px[v]) - 1e-3, ex1 = Math.max(px[u], px[v]) + 1e-3, ez0 = Math.min(pz[u], pz[v]) - 1e-3, ez1 = Math.max(pz[u], pz[v]) + 1e-3; for (j = i + 1; j < na; j++) { k = EA[j]; q = EB[j]; if ((px[k] > ex1 && px[q] > ex1) || (px[k] < ex0 && px[q] < ex0) || (pz[k] > ez1 && pz[q] > ez1) || (pz[k] < ez0 && pz[q] < ez0)) continue; if (cross(u, v, k, q)) { full = 0; break; } } }
      for (i = 0; i < na; i++) bound(i, EA[i], EB[i]);
      for (i = 0; i < nc && EA.length !== full; i++) {
        u = CK[i] >> 8; v = CK[i] & 255; if (through(u, v) >= 0) continue; var ulo = Math.min(px[u], px[v]), uhi = Math.max(px[u], px[v]), vlo = Math.min(pz[u], pz[v]), vhi = Math.max(pz[u], pz[v]);
        for (j = 0, k = EA.length; j < k; j++) { q = j * 4; if (EX[q] > uhi || EX[q + 1] < ulo || EX[q + 2] > vhi || EX[q + 3] < vlo) continue; if (cross(u, v, EA[j], EB[j])) break; }
        if (j < k) continue; bound(k, u, v); EA.push(u); EB.push(v); have[u * np + v] = have[v * np + u] = 1; }
      // triangles: neighbours of a point in order of their angle
      for (i = 0; i < np; i++) { nc = 0; for (j = 0; j < np; j++) if (have[i * np + j]) { CK[nc] = j; CD[nc++] = Math.atan2(pz[i] - pz[j], px[j] - px[i]); } byKey(nc); for (j = 0; j < nc; j++) { u = CK[j]; v = CK[(j + 1) % nc]; if (i > u || i > v || u === v || !have[u * np + v]) continue; if ((px[u] - px[i]) * (pz[i] - pz[v]) - (pz[i] - pz[u]) * (px[v] - px[i]) <= 1e-7) continue; tri(i, u, v); } }
    }
    function yAt(i, cx, cz) { var k = pk[i], s, t; if (k === 0) return node(pi[i] % (m + 1), Math.floor(pi[i] / (m + 1))); if (k === 1) return sector(G.inc[pi[i]], Math.atan2(pz[i] - cz, cx - px[i])); s = B[k - 2]; t = pi[i] / 1e6; return (cx - px[i]) * (s.bz - s.az) - (cz - pz[i]) * (s.bx - s.ax) > 0 ? s.h0 + (s.h1 - s.h0) * t : s.f0 + (s.f1 - s.f0) * t; }
    function room() { if (nt + 9 > OT.length) { var T = new Float32Array(OT.length * 2); T.set(OT); OT = T; } }
    function tri(a, b, c) { room(); var cx = (px[a] + px[b] + px[c]) / 3, cz = (pz[a] + pz[b] + pz[c]) / 3; OT[nt] = px[a] - ox; OT[nt + 1] = yAt(a, cx, cz); OT[nt + 2] = pz[a] - oz; OT[nt + 3] = px[b] - ox; OT[nt + 4] = yAt(b, cx, cz); OT[nt + 5] = pz[b] - oz; OT[nt + 6] = px[c] - ox; OT[nt + 7] = yAt(c, cx, cz); OT[nt + 8] = pz[c] - oz; nt += 9; }
    function plain(a, b, c, d, e, f) { room(); OT[nt] = X[a] - ox; OT[nt + 1] = node(a, b); OT[nt + 2] = Z[b] - oz; OT[nt + 3] = X[c] - ox; OT[nt + 4] = node(c, d); OT[nt + 5] = Z[d] - oz; OT[nt + 6] = X[e] - ox; OT[nt + 7] = node(e, f); OT[nt + 8] = Z[f] - oz; nt += 9; }
    // (a row of small squares; outside of the generator, where the engine makes it fast)
    function row(a0, b) { var a, w = 0, list; for (a = a0; a < a0 + SUB; a++) { first[b * m + a] = nt / 9; list = by.get(b * m + a); if (list) { square(a, b, list); w += 16; } else { plain(a, b, a, b + 1, a + 1, b + 1); plain(a, b, a + 1, b + 1, a + 1, b); w++; } cnt[b * m + a] = nt / 9 - first[b * m + a]; } return w; }
    var count = 0; for (j = 0; j < n; j++) for (i = 0; i < n; i++) {
      if (!quads[j * n + i]) continue; quad[j * n + i] = nt / 9; for (b = j * SUB; b < (j + 1) * SUB; b++) { count += row(i * SUB, b); if (count > 15) { count = 0; yield 1; } }
    }
    return new Surface(lat, SUB, quad, first, cnt, OT.slice(0, nt), G);
  }
  function Surface(lat, sub, quad, first, cnt, tri, g) { this.n = lat.n; this.sub = sub; this.m = lat.n * sub; this.x0 = lat.x0; this.z0 = lat.z0; this.x1 = lat.x1; this.z1 = lat.z1; this.quad = quad; this.first = first; this.cnt = cnt; this.tri = tri; this.count = tri.length / 9; this.graph = g; }
  Surface.prototype = {
    /** f(triangle, square): every triangle; its corners are tri[9 t …] */
    each: function (f) { var n = this.n, m = this.m, SUB = this.sub, i, j, a, b, t, e; for (j = 0; j < n; j++) for (i = 0; i < n; i++) { if (this.quad[j * n + i] < 0) continue; for (b = j * SUB; b < (j + 1) * SUB; b++) for (a = i * SUB; a < (i + 1) * SUB; a++) { t = this.first[b * m + a]; for (e = this.cnt[b * m + a]; e > 0; e--, t++) f(t, j * n + i); } } },
    /** height of the ground at a place, NaN where no wall is near and the lattice is the ground */
    heightAt: function (x, z) {
      var m = this.m, n = this.n, SUB = this.sub, a = Math.floor((x - this.x0) / (this.x1 - this.x0) * m), b = Math.floor((z - this.z0) / (this.z1 - this.z0) * m), T = this.tri, t, e, best = NaN, bd = -1e9; if (a < 0) a = 0; else if (a >= m) a = m - 1; if (b < 0) b = 0; else if (b >= m) b = m - 1; if (this.quad[Math.floor(b / SUB) * n + Math.floor(a / SUB)] < 0) return NaN; x -= this.x0; z -= this.z0;
      for (t = this.first[b * m + a], e = this.cnt[b * m + a]; e > 0; e--, t++) { var o = t * 9, ax = T[o], az = T[o + 2], ex = T[o + 3] - ax, ez = T[o + 5] - az, fx = T[o + 6] - ax, fz = T[o + 8] - az, det = ex * fz - ez * fx, u = ((x - ax) * fz - (z - az) * fx) / det, v = ((z - az) * ex - (x - ax) * ez) / det, w = Math.min(u, v, 1 - u - v); if (w > bd) { bd = w; best = T[o + 1] + (T[o + 4] - T[o + 1]) * u + (T[o + 7] - T[o + 1]) * v; if (w >= 0) break; } } return best;
    }
  };
  root.TWWallGround = { level: level, touch: touch, nodes: nodes, nodeSteps: nodeSteps, beds: beds, surface: surface, steps: steps, graph: graph };
})(typeof globalThis !== 'undefined' ? globalThis : self);
