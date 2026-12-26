// What the structure data (js/structdata.js, js/structlevels.js) makes of the ways of a map tile, for js/tileworker.js.
//
// The map marks some bridges and tunnels, forgets others and never says how high one is. The data does: along every way that is not
// simply on the ground it knows what it is there and how high it lies. byData() cuts the ways at the places where that changes and
// marks each piece the way the rest of the tile worker reads it:
//   raised   (viaduct, bridge, ramp, footbridge, deck)   bridge, with its heights: a deck of js/water.js
//   ground   (also embankment, cutting, underpass)       neither bridge nor tunnel. Railways, expressways and all that is dug in or
//                                                        banked up have their heights as well: the ground gives way to them
//   down     (tunnel, indoors)                           tunnel
// Where nothing is known the map counts.
//
// A plain script, no imports: importScripts() in the tile worker, import in Node. It puts TWWays on globalThis.
(function (root) {
  'use strict';
  var UP = 1, GROUND = 0, DOWN = 2, NONE = 3, MODE = [GROUND, UP, UP, UP, GROUND, GROUND, GROUND, DOWN, UP, UP, DOWN];
  var STEP = 0.3;            // two heights at one place that differ by more than this (m) are two ends and not one way
  var GAP = 8;               // where the data leaves out no more than this (m) between two pieces of a kind it goes on straight
  // Railways that the map and the data have on a viaduct that no train uses yet: [x0, z0, x1, z1, what]. They stay on the ground.
  var NOT_YET = [[-15720, 1130, -14190, 1780, 'Keio line, Chitose-Karasuyama to Sengawa: the viaduct is being built, the station and its level crossings are at street level (July 2026)']];
  // Streets whose data is wrong: the scan took something above them for the carriageway. The ground of the game counts.
  var WRONG = [[-9672, 938, -9612, 966, 'Koshu Kaido, west-bound, below Kannana-dori: 37 m all along, no hump of 1.9 m']];
  function within(list, pts) {
    var x = 0, z = 0, n = pts.length >> 1;
    for (var i = 0; i < n; i++) { x += pts[i * 2] / n; z += pts[i * 2 + 1] / n; }
    return list.some(function (b) { return x > b[0] && x < b[2] && z > b[1] && z < b[3]; });
  }
  // A tunnel whose mouths are both known has a height all along; one no longer than this (m) is open to walk and drive through: its floor goes
  // out with it (deep), for js/lowways.js. All others end at a dark portal.
  var DEEP = 320;
  var TINY = 0.6;            // no piece is shorter than this (m)

  /** Height of a profile { s, y } at arc length s (flat beyond its ends); null: NaN. */
  function heightAt(P, s) {
    if (!P) return NaN;
    var S = P.s, Y = P.y, n = S.length, lo = 0, hi = n - 1;
    if (s <= S[0]) return Y[0]; if (s >= S[hi]) return Y[hi];
    while (hi - lo > 1) { var m = lo + hi >> 1; if (S[m] <= s) lo = m; else hi = m; }
    return Y[lo] + (Y[hi] - Y[lo]) * (s - S[lo]) / (S[hi] - S[lo] || 1);
  }
  /** The profile of the stretch a … b of a way, counted from a (open: see byData). */
  function slice(P, a, b) {
    var s = [0], y = [heightAt(P, a)];
    for (var i = 0; i < P.s.length; i++) if (P.s[i] > a + 0.05 && P.s[i] < b - 0.05) { s.push(P.s[i] - a); y.push(P.y[i]); }
    s.push(b - a); y.push(heightAt(P, b));
    var L = P.s[P.s.length - 1] || 1;
    return { s: s, y: y, tails: P.tails ? P.tails.map(function (t) { return t.slice(0, 5).concat(t[5] + (t[6] - t[5]) * a / L, t[5] + (t[6] - t[5]) * b / L); }) : null, open: (a < 0.05 ? P.open & 1 : 0) | (b > P.s[P.s.length - 1] - 0.05 ? P.open & 2 : 0) };
  }
  // the pieces of one answer of the reader: [{ m, a, b, kind, src, s, y }] from one end of the line to the other, without a gap
  function pieces(r, len, wide) {
    var out = [], i, k, p, cur = null, at = 0, path = wide < 0;
    function none(b) { if (b - at > 0.05) out.push({ m: NONE, a: at, b: b, kind: -1, src: 3, s: null, y: null }); }
    for (i = 0; i < r.parts.length; i++) {
      p = r.parts[i];
      var a = Math.max(at, Math.min(len, p.q0)), b = Math.min(len, p.q1), s = [], y = [], m = path && p.kind === 4 ? UP : MODE[p.kind];          // (a path on a bank is a deck that may touch the ground: the ground itself follows streets, not paths)
      if (b - a < 0.05) continue;
      // (roads and paths at grade take the ground of the game)
      if (m !== GROUND || p.kind >= 4 || wide > 0) for (k = p.a; k <= p.b; k++) {
        if (r.y[k] !== r.y[k] || r.q[k] < p.q0 - 0.05 || r.q[k] > p.q1 + 0.05) continue;
        if (s.length && r.q[k] - s[s.length - 1] < 0.05) { if (k < p.b) y[y.length - 1] = r.y[k]; continue; }
        s.push(r.q[k]); y.push(r.y[k]);
      }
      if (s.length < 2) { s = y = null; if (m === UP) m = NONE; }
      var joined = cur && cur.m === m && !!cur.s === !!s && (m !== GROUND || !s || (cur.kind >= 5) === (p.kind >= 5));
      if (joined && a - cur.b < (s ? GAP : 0.05) && (!s || Math.abs(s[0] - cur.s[cur.s.length - 1]) > 1 || Math.abs(y[0] - cur.y[cur.y.length - 1]) <= STEP)) {
        if (s) for (k = 0; k < s.length; k++) if (s[k] > cur.s[cur.s.length - 1] + 0.05) { cur.s.push(s[k]); cur.y.push(y[k]); }
        if (b - a > cur.long) { cur.long = b - a; cur.kind = p.kind; cur.src = p.src; }
        cur.b = at = b;
        continue;
      }
      none(a);
      cur = { m: m, a: a, b: b, kind: p.kind, src: p.src, s: s, y: y, long: b - a };
      out.push(cur); at = b;
    }
    none(len);
    if (!out.length) return out;
    for (i = 0; i < out.length && out.length > 1; i++) {
      if (out[i].b - out[i].a >= TINY) continue;
      if (i && (i === out.length - 1 || out[i - 1].m !== NONE)) out[i - 1].b = out[i].b; else out[i + 1].a = out[i].a;
      out.splice(i--, 1);
    }
    out[0].a = 0; out[out.length - 1].b = len;
    return out;
  }
  // the boxes of a list of ways in one row: they are compared with thousands of others
  function boxes(list, box) {
    var F = new Float64Array(list.length * 4);
    for (var i = 0; i < list.length; i++) F.set(box(list[i]), i * 4);
    return F;
  }
  // Two ways on the ground, and the data says that one of them lies APART or more below the other: a street under a railway that the map
  // takes for a level crossing. The upper one is a bridge there, as long as the lower one is wide.
  var APART = 2.2;
  function passOver(all, R, T) {
    var low = [], cuts = new Map(), i, k, a, b, flat = null;
    function box(q) { if (q.bb) return q.bb; var B = [1e9, 1e9, -1e9, -1e9]; for (var i = 0; i < q.pts.length; i += 2) { B[0] = Math.min(B[0], q.pts[i]); B[2] = Math.max(B[2], q.pts[i]); B[1] = Math.min(B[1], q.pts[i + 1]); B[3] = Math.max(B[3], q.pts[i + 1]); } return q.bb = B; }
    for (i = 0; i < all.length; i++) if (all[i].prof && !all[i].bridge && !all[i].tunnel && all[i].kind >= 5) low.push(all[i]);
    // (a railway on a bank that the map has on a bridge there: streets nothing is known about pass below it, too)
    var plain = all.filter(function (q) { return !q.prof && !q.bridge && !q.tunnel && q.ci >= 1 && q.ci <= 6; }), nLow = low.length;
    low = low.concat(plain);
    for (i = 0; i < all.length; i++) {
      var U = all[i], r = R[U.line], marked = (U.ci >= 8 || (U.ci === 0 && U.bridge)) && U.onMap && U.prof;
      if ((U.bridge && !marked) || U.tunnel || U.sub === 'platform' || !r || (U.prof && U.kind >= 6)) continue;
      var bu = box(U), cu = null, F = flat || (flat = boxes(low, box));
      for (k = U.bridge ? nLow : 0; k < (marked ? low.length : nLow); k++) {
        if (F[k * 4] > bu[2] || F[k * 4 + 2] < bu[0] || F[k * 4 + 1] > bu[3] || F[k * 4 + 3] < bu[1]) continue;
        var W = low[k];
        if (W === U || (k >= nLow && W.layer >= U.onMap)) continue;
        var cw = T.cumLen(W.pts, W.n); cu = cu || T.cumLen(U.pts, U.n);
        for (a = 0; a + 1 < U.n; a++) for (b = 0; b + 1 < W.n; b++) {
          var ax = U.pts[a * 2], az = U.pts[a * 2 + 1], ex = U.pts[a * 2 + 2] - ax, ez = U.pts[a * 2 + 3] - az, bx = W.pts[b * 2], bz = W.pts[b * 2 + 1], fx = W.pts[b * 2 + 2] - bx, fz = W.pts[b * 2 + 3] - bz, den = ex * fz - ez * fx;
          if (Math.abs(den) < 1e-9) continue;
          var t = ((bx - ax) * fz - (bz - az) * fx) / den, u = ((bx - ax) * ez - (bz - az) * ex) / den;
          if (t < 0 || t > 1 || u < 0 || u > 1) continue;
          var su = cu[a] + (cu[a + 1] - cu[a]) * t, y = U.prof ? heightAt(U.prof, su) : heightOf(r, U.from + su), yw = !W.prof ? -Infinity : heightAt(W.prof, cw[b] + (cw[b + 1] - cw[b]) * u);
          if (!(y - yw > APART)) continue;
          if (k >= nLow) (W.under || (W.under = [])).push(cw[b] + (cw[b + 1] - cw[b]) * u);
          if (U.bridge) continue;
          var sin = Math.abs(den) / Math.sqrt((ex * ex + ez * ez) * (fx * fx + fz * fz)), h = Math.min(30, (W.width / 2 + W.sw0 + 1.5) / Math.max(0.25, sin)), l = cuts.get(U);
          if (!l) cuts.set(U, l = []);
          l.push([su - h, su + h]);
        }
      }
    }
    if (!cuts.size) return all;
    var out = [];
    all.forEach(function (q) {
      var l = cuts.get(q);
      if (!l) { out.push(q); return; }
      l.sort(function (a, b) { return a[0] - b[0]; });
      var c = T.cumLen(q.pts, q.n), L = c[q.n - 1], at = 0, r = R[q.line];
      function put(a, b, up) {
        if (b - a < 0.05) return;
        var o = {}, key;
        for (key in q) o[key] = q[key];
        o.bb = o.under = null; o.pts = Array.from(T.sliceLine(q.pts, c, q.n, a, b)); o.n = o.pts.length >> 1; o.from = q.from + a;
        o.prof = q.prof ? slice(q.prof, a, b) : null;
        if (up) {
          o.bridge = true; o.layer = Math.max(1, q.layer); o.kind = 2; o.veh = q.veh && q.ci !== 0;
          if (!o.prof) { var y0 = heightOf(r, q.from + a), y1 = heightOf(r, q.from + b); if (y0 === y0 && y1 === y1) o.prof = { s: [0, b - a], y: [y0, y1], open: 0 }; }
        }
        out.push(o);
      }
      for (var i = 0; i < l.length; i++) {
        var a = Math.max(at, l[i][0]), b = Math.min(L, l[i][1]);
        while (i + 1 < l.length && l[i + 1][0] < b + 8) b = Math.min(L, Math.max(b, l[++i][1]));
        if (a - at < 1.5) a = at; if (L - b < 1.5) b = L;
        if (b - a < 0.05) continue;
        put(at, a, false); put(a, b, true); at = b;
      }
      put(at, L, false);
    });
    return out;
  }
  // Below a railway or an expressway the elevation data holds a hump (its bank, its deck) that reaches some metres further than the
  // cutting of the data. The streets that go on where a dug-in stretch of a street ends keep its level for RUN metres.
  var RUN = 10;
  function runOut(all, T) {
    var ends = new Map(), out = [], any = false, i, k;
    function key(x, z) { return Math.round(x * 4) * 1e8 + Math.round(z * 4); }
    function street(q) { return q.ci >= 1 && q.ci <= 6 && !q.bridge && !q.tunnel; }
    for (i = 0; i < all.length; i++) {
      var q = all[i];
      if (!street(q) || !q.prof || q.kind !== 5) continue;
      for (k = 0; k < 2; k++) { ends.set(key(q.pts[k ? q.n * 2 - 2 : 0], q.pts[k ? q.n * 2 - 1 : 1]), q.prof.y[k ? q.prof.y.length - 1 : 0]); any = true; }
    }
    if (!any) return all;
    all.forEach(function (q) {
      var y0, y1;
      if (!street(q) || q.prof || ((y0 = ends.get(key(q.pts[0], q.pts[1]))) === undefined & (y1 = ends.get(key(q.pts[q.n * 2 - 2], q.pts[q.n * 2 - 1]))) === undefined)) { out.push(q); return; }
      var c = T.cumLen(q.pts, q.n), L = c[q.n - 1], a = y0 === undefined ? 0 : RUN, b = y1 === undefined ? 0 : RUN, u = (q.under || []).sort(function (a, b) { return a - b; });
      // (and as far as the next tracks of the same railway cross it)
      for (i = 0; a && i < u.length; i++) if (u[i] > a - RUN && u[i] < a + 20) a = u[i] + RUN;
      for (i = u.length - 1; b && i >= 0; i--) if (L - u[i] > b - RUN && L - u[i] < b + 20) b = L - u[i] + RUN;
      function put(s0, s1, ya, yb) {
        var o = {}, f;
        for (f in q) o[f] = q[f];
        o.bb = o.under = null; o.pts = Array.from(T.sliceLine(q.pts, c, q.n, s0, s1)); o.n = o.pts.length >> 1; o.from = q.from + s0;
        if (ya !== undefined) { o.kind = 5; o.prof = { s: [0, s1 - s0], y: [ya, yb], open: 0 }; }
        out.push(o);
      }
      if (L < a + b + 3) { put(0, L, y0 === undefined ? y1 : y0, y1 === undefined ? y0 : y1); return; }
      if (a) put(0, a, y0, y0);
      put(a, L - b);
      if (b) put(L - b, L, y1, y1);
    });
    return out;
  }
  // The width of a street is an estimate: an abutment that would stand in the carriageway below its bridge gives way, and the bridge begins
  // where that street ends (its next piece on the ground becomes a bridge for as many metres).
  var MOST = 14;
  function overStreets(all, T) {
    var want = new Map(), low = [], out = [], i, k, a, b, flat = null;
    function key(x, z) { return Math.round(x * 4) * 1e8 + Math.round(z * 4); }
    function box(q) { if (q.bb) return q.bb; var B = [1e9, 1e9, -1e9, -1e9]; for (var i = 0; i < q.pts.length; i += 2) { B[0] = Math.min(B[0], q.pts[i]); B[2] = Math.max(B[2], q.pts[i]); B[1] = Math.min(B[1], q.pts[i + 1]); B[3] = Math.max(B[3], q.pts[i + 1]); } return q.bb = B; }
    all.forEach(function (q) { if (!q.bridge && !q.tunnel && q.ci !== 7 && q.sub !== 'platform') low.push(q); });
    all.forEach(function (U) {
      if (!U.bridge || !U.prof || U.ci === 7 || U.ci === 0) return;
      var bu = box(U), cu = null, F = flat || (flat = boxes(low, box));
      for (k = 0; k < low.length; k++) {
        if (F[k * 4] > bu[2] || F[k * 4 + 2] < bu[0] || F[k * 4 + 1] > bu[3] || F[k * 4 + 3] < bu[1]) continue;
        var W = low[k];
        if (!W.prof && !(U.onMap > W.layer)) continue;
        cu = cu || T.cumLen(U.pts, U.n);
        var cw = W.prof ? T.cumLen(W.pts, W.n) : null;
        for (a = 0; a + 1 < U.n; a++) for (b = 0; b + 1 < W.n; b++) {
          var ax = U.pts[a * 2], az = U.pts[a * 2 + 1], ex = U.pts[a * 2 + 2] - ax, ez = U.pts[a * 2 + 3] - az, bx = W.pts[b * 2], bz = W.pts[b * 2 + 1], fx = W.pts[b * 2 + 2] - bx, fz = W.pts[b * 2 + 3] - bz, den = ex * fz - ez * fx;
          if (Math.abs(den) < 1e-9) continue;
          var t = ((bx - ax) * fz - (bz - az) * fx) / den, u = ((bx - ax) * ez - (bz - az) * ex) / den, sin = Math.abs(den) / Math.sqrt((ex * ex + ez * ez) * (fx * fx + fz * fz));
          if (t < 0 || t > 1 || u < 0 || u > 1 || sin < 0.35) continue;
          var su = cu[a] + (cu[a + 1] - cu[a]) * t, L = cu[U.n - 1], h = (W.width / 2 + W.sw0 + 1.5) / sin;
          if (cw && !(heightAt(U.prof, su) - heightAt(W.prof, cw[b] + (cw[b + 1] - cw[b]) * u) > APART)) continue;
          for (var e = 0; e < 2; e++) {
            var need = h - (e ? L - su : su), at = e ? U.n * 2 - 2 : 0, in_ = e ? at - 2 : 2, id = key(U.pts[at], U.pts[at + 1]), was = want.get(id);
            if (need > 0.5 && (!was || need > was.len)) want.set(id, { len: Math.min(MOST, need), y: heightAt(U.prof, e ? L : 0), dx: U.pts[at] - U.pts[in_], dz: U.pts[at + 1] - U.pts[in_ + 1], ci: U.ci, layer: U.layer });
          }
        }
      }
    });
    if (!want.size) return all;
    all.forEach(function (q) {
      if (q.bridge || q.tunnel || q.ci === 7 || q.ci === 0 || q.sub === 'platform') { out.push(q); return; }
      var ends = [0, 1].map(function (k) {
        var e = k ? q.n * 2 - 2 : 0, j = k ? e - 2 : 2, w = want.get(key(q.pts[e], q.pts[e + 1])), dx = q.pts[j] - q.pts[e], dz = q.pts[j + 1] - q.pts[e + 1];
        return w && (w.ci >= 8) === (q.ci >= 8) && dx * w.dx + dz * w.dz > 0.7 * Math.sqrt((dx * dx + dz * dz) * (w.dx * w.dx + w.dz * w.dz)) && (!q.prof || Math.abs(heightAt(q.prof, k ? 1e9 : 0) - w.y) < 0.5) ? w : null;
      });
      if (!ends[0] && !ends[1]) { out.push(q); return; }
      var c = T.cumLen(q.pts, q.n), L = c[q.n - 1], a = ends[0] ? ends[0].len : 0, b = ends[1] ? ends[1].len : 0;
      if (a + b > L - 2) { a = ends[0] ? L : 0; b = L - a; }
      function put(s0, s1, w) {
        if (s1 - s0 < 0.05) return;
        var o = {}, f;
        for (f in q) o[f] = q[f];
        o.bb = null; o.pts = Array.from(T.sliceLine(q.pts, c, q.n, s0, s1)); o.n = o.pts.length >> 1; o.from = q.from + s0;
        if (q.prof) o.prof = slice(q.prof, s0, s1);
        if (w) { o.bridge = true; o.layer = w.layer; o.kind = 2; if (!o.prof) o.prof = { s: [0, s1 - s0], y: [w.y, w.y], open: 0 }; }
        out.push(o);
      }
      put(0, a, ends[0]); put(a, L - b, null); put(L - b, L, ends[1]);
    });
    return out;
  }
  // The map draws stairs up to the middle line of the footbridge they lead to. They begin at its edge: as far as they lie on it they are
  // level with it, and the steps take the rest of their length.
  function landings(all, T) {
    var at = new Map(), k;
    function key(x, z) { return Math.round(x * 2) * 1e7 + Math.round(z * 2); }
    function up(q) { return q.bridge && q.prof && q.ci === 7; }
    all.forEach(function (q) {
      if (!up(q)) return;
      var c = null;
      for (var i = 0; i < q.n; i++) { var h = key(q.pts[i * 2], q.pts[i * 2 + 1]), l = at.get(h); if (!l) at.set(h, l = []); c = c || T.cumLen(q.pts, q.n); l.push(q, i, c[i]); }
    });
    all.forEach(function (q) {
      if (!up(q) || q.kind !== 3) return;
      var P = q.prof, L = P.s[P.s.length - 1], room = [0, 0], n = q.n;
      for (k = 0; k < 2; k++) {
        var e = k ? n * 2 - 2 : 0, j = k ? e - 2 : 2, x = q.pts[e], z = q.pts[e + 1], ux = q.pts[j] - x, uz = q.pts[j + 1] - z, ul = Math.sqrt(ux * ux + uz * uz) || 1, l = at.get(key(x, z)), y = P.y[k ? P.y.length - 1 : 0], mid = P.y[k ? 0 : P.y.length - 1];
        if (mid > y - 0.5) continue;                      // (their head, not their foot)
        for (var i = 0; l && i < l.length; i += 3) {
          var o = l[i], a = l[i + 1];
          if (o === q || o.kind === 3 || Math.abs(heightAt(o.prof, l[i + 2]) - y) > 0.6) continue;
          for (var s = -1; s <= 1; s += 2) {
            if (a + s < 0 || a + s >= o.n) continue;
            var vx = o.pts[(a + s) * 2] - o.pts[a * 2], vz = o.pts[(a + s) * 2 + 1] - o.pts[a * 2 + 1], vl = Math.sqrt(vx * vx + vz * vz) || 1, cr = Math.abs(ux * vz - uz * vx) / ul / vl;
            if ((ux * vx + uz * vz) / ul / vl > -0.1) room[k] = Math.max(room[k], Math.min(5, L * 0.35, o.width / 2 / Math.max(cr, 0.2)));
          }
        }
      }
      if (!(room[0] + room[1] > 0.1)) return;
      var f = (L - room[0] - room[1]) / L, S = [], Y = [];
      if (room[0]) { S.push(0); Y.push(P.y[0]); }
      for (k = 0; k < P.s.length; k++) { S.push(room[0] + P.s[k] * f); Y.push(P.y[k]); }
      if (room[1]) { S.push(L); Y.push(P.y[P.y.length - 1]); }
      q.prof = { s: S, y: Y, open: P.open };
    });
  }
  // Where the knowledge about a street ends on the ground, it goes over into the ground of the game, along all that is known of it (over as
  // many metres as the difference asks for: js/streets.js _known). Each such end is noted in the pieces it can be reached through within
  // FARTHEST metres: tails [x, z, direction outwards, height, metres from it to the first point of the piece, … to its last]. Not where
  // another way goes on at that height, not at a tunnel, not where the map tile ends. open: 1 the first, 2 the last point of the piece.
  var FARTHEST = 120;
  function openEnds(all, box, T) {
    var at = new Map(), i, k;
    function put(q, k) { var e = k ? q.n * 2 - 2 : 0, h = Math.round(q.pts[e]) * 1e6 + Math.round(q.pts[e + 1]), l = at.get(h); if (!l) at.set(h, l = []); l.push(q, k); }
    function end(q, k) { return q.prof ? q.prof.y[k ? q.prof.y.length - 1 : 0] : NaN; }
    function meet(q, k) {
      var e = k ? q.n * 2 - 2 : 0, x = q.pts[e], z = q.pts[e + 1], out = [];
      for (var a = -1; a <= 1; a++) for (var b = -1; b <= 1; b++) {
        var l = at.get((Math.round(x) + a) * 1e6 + Math.round(z) + b);
        for (var j = 0; l && j < l.length; j += 2) { var o = l[j], f = l[j + 1] ? o.n * 2 - 2 : 0; if ((o !== q || l[j + 1] !== k) && Math.abs(o.pts[f] - x) + Math.abs(o.pts[f + 1] - z) < 0.3) out.push(o, l[j + 1]); }
      }
      return out;
    }
    function street(q) { return q.ci >= 1 && q.ci <= 6 && !q.bridge && !q.tunnel && q.prof; }
    for (i = 0; i < all.length; i++) if (all[i].prof || all[i].tunnel) { put(all[i], 0); put(all[i], 1); }
    for (i = 0; i < all.length; i++) if (all[i].prof) for (k = 0; k < 2; k++) {
      var q = all[i], y = end(q, k), e = k ? q.n * 2 - 2 : 0, x = q.pts[e], z = q.pts[e + 1], M = meet(q, k), on = false;
      for (var j = 0; j < M.length; j += 2) on = on || (M[j].tunnel ? street(q) : Math.abs(end(M[j], M[j + 1]) - y) < 0.5);
      if (on) continue;
      q.prof.open |= k ? 2 : 1;
      if (!street(q) || (box && (x < box[0] - 20 || x > box[2] + 20 || z < box[1] - 20 || z > box[3] + 20))) continue;
      var dx = x - q.pts[k ? e - 2 : 2], dz = z - q.pts[k ? e - 1 : 3], l = Math.sqrt(dx * dx + dz * dz) || 1, seen = new Set([q]), Q = [q, k, 0];
      for (var n = 0; n < Q.length; n += 3) {
        var o = Q[n], f = Q[n + 1], d = Q[n + 2], L = o.prof.s[o.prof.s.length - 1];
        (o.prof.tails || (o.prof.tails = [])).push([x, z, dx / l, dz / l, y, f ? d + L : d, f ? d : d + L]);
        if (d + L > FARTHEST) continue;
        var N = meet(o, 1 - f), h = end(o, 1 - f);
        for (var g = 0; g < N.length; g += 2) if (street(N[g]) && !seen.has(N[g]) && Math.abs(end(N[g], N[g + 1]) - h) < 0.5) { seen.add(N[g]); Q.push(N[g], N[g + 1], d + L); }
      }
    }
  }
  // Passages for people that hang together below the ground over more than ROOMS metres, or lead indoors, belong to a station: they stay shut.
  // A short one is a passage below a street.
  var ROOMS = 160;
  function stationRooms(all, T) {
    var at = new Map(), list = [], i, k;
    function key(x, z) { return Math.round(x * 2) * 1e7 + Math.round(z * 2); }
    all.forEach(function (q) { if (q.ci === 7 && q.tunnel) list.push(q); });
    if (!list.length) return;
    var up = list.map(function (q, i) { return i; });
    function root(i) { while (up[i] !== i) i = up[i] = up[up[i]]; return i; }
    for (i = 0; i < list.length; i++) for (k = 0; k < list[i].n; k++) { var h = key(list[i].pts[k * 2], list[i].pts[k * 2 + 1]), j = at.get(h); if (j === undefined) at.set(h, i); else up[root(i)] = root(j); }
    var len = new Map();
    for (i = 0; i < list.length; i++) { var q = list[i], r = root(i), l = q.kind === 10 || (!q.deep && q.sub !== 'steps') ? ROOMS : T.cumLen(q.pts, q.n)[q.n - 1]; len.set(r, (len.get(r) || 0) + l); }
    for (i = 0; i < list.length; i++) if (list[i].deep && len.get(root(i)) > ROOMS) list[i].deep = null;
  }
  // height that the reader gives at q metres along a line of the map
  function heightOf(r, q) {
    for (var k = 0; k + 1 < r.n; k++) if (r.q[k] <= q + 1e-6 && r.q[k + 1] >= q && r.q[k + 1] > r.q[k]) return r.y[k] + (r.y[k + 1] - r.y[k]) * (q - r.q[k]) / (r.q[k + 1] - r.q[k]);
    return NaN;
  }
  /**
   * known: a tile of the structure data; lines: all lines of the map tile as they are, { pts, class, subclass, brunnel, layer, oneway, ramp };
   * roads: the records of js/tileworker.js made of them (line: number of the line); T: its { cumLen, sliceLine }. The records, cut.
   */
  function byData(known, lines, roads, T) {
    var R = known.ways(lines), out = [];
    for (var i = 0; i < roads.length; i++) {
      var rd = roads[i], r = R[rd.line];
      if (rd.ci >= 8 && rd.bridge && within(NOT_YET, rd.pts)) { rd.bridge = false; rd.layer = 0; out.push(rd); continue; }
      if (!r || !r.parts.length) { out.push(rd); continue; }
      var pts = r.pts || rd.pts, n = pts.length >> 1, cum = T.cumLen(pts, n), L = cum[n - 1], wide = rd.ci === 0 || rd.ci >= 8 ? 1 : rd.ci === 7 ? -1 : 0, P = pieces(r, L, wide);
      for (var k = 0; k < P.length; k++) {
        var p = P[k], q = {}, key;
        for (key in rd) q[key] = rd[key];
        q.onMap = rd.bridge ? Math.max(1, rd.layer) : 0; q.from = p.a; q.pts = P.length === 1 ? pts : Array.from(T.sliceLine(pts, cum, n, p.a, p.b)); q.n = q.pts.length >> 1;
        if (p.m !== NONE) {
          q.kind = p.kind; q.src = p.src; q.bridge = p.m === UP; q.tunnel = p.m === DOWN; q.elevated = false;
          q.layer = p.m === UP ? Math.max(1, rd.layer) : p.m === DOWN ? Math.min(-1, rd.layer) : 0;
          if (rd.tunnel && p.m !== UP && p.m !== DOWN && rd.ci >= 1 && rd.ci <= 6) q.surf = (rd.surf || 0) | 64;      // (level with the ground, and built over: models are opened above it)
          q.sw = q.tunnel || p.kind === 6 ? 0 : rd.sw0;     // (a ramp between walls has no pavement: js/lowways.js)
          q.veh = rd.ci <= 5 && !q.tunnel && !(rd.ci === 0 && q.bridge);
          if (p.kind === 1 && rd.ci && rd.ci < 7 && within(WRONG, q.pts)) { q.bridge = false; q.layer = 0; q.kind = -1; q.veh = rd.ci <= 5; out.push(q); continue; }
          if (p.s && p.m !== DOWN) q.prof = slice(p, p.a, p.b);
          else if (p.s && p.kind === 7 && rd.ci >= 1 && rd.ci <= 7 && rd.sub !== 'steps' && p.b - p.a <= DEEP && p.s[0] < p.a + 1 && p.s[p.s.length - 1] > p.b - 1) q.deep = slice(p, p.a, p.b);
        }
        out.push(q);
      }
    }
    out = passOver(out, R, T);
    out = overStreets(runOut(out, T), T);
    landings(out, T);
    stationRooms(out, T);
    openEnds(out, T.box, T);
    return out;
  }
  root.TWWays = { byData: byData, slice: slice, heightAt: heightAt };
})(typeof globalThis !== 'undefined' ? globalThis : self);
