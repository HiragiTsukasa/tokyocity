// Retaining walls that would stand across a stair or a way below the ground: the survey of the walls and the map are two measurements, and a wall runs on
// across the head of a stair, or over the ramp of an underpass, where in truth it has an opening. Here it gets one.
//
//   openFor(cell, S)     the strip S of a wall (js/wallfaces.js: 9 numbers a point) as the pieces that remain of it: [S] where nothing crosses it
//
// Runs in the cell worker: no three.js, no DOM.
const BEYOND = 1.0;                      // a way counts this far beyond its end (m)
const ALONG = 0.5;                       // sine of the least angle between way and wall: what runs along a wall does not cross it
const ROOM = { foot: 2.5, road: 4.2 };   // head room under what is left of the wall over the way (m)

const waysOf = (cell) => cell._through || (cell._through = cell.decks.filter((d) => d.pts && !d.ring && !d.rail && !d.motor && !d.lid && (d.low || d.under || d.stair)));

// Is there a tunnel or its mouth? The wall around a mouth is made with it (js/lowways.js)
function portal(cell, x, z) {
  for (const W of (cell.low && cell.low.ways) || []) {
    if (!W.tun) continue;
    for (let k = 0; k + 1 < W.n; k++) {
      const ex = W.X[k + 1] - W.X[k], ez = W.Z[k + 1] - W.Z[k], t = Math.max(0, Math.min(1, ((x - W.X[k]) * ex + (z - W.Z[k]) * ez) / (ex * ex + ez * ez || 1)));
      if (Math.hypot(x - W.X[k] - ex * t, z - W.Z[k] - ez * t) < 3) return true;
    }
  }
  return false;
}

export function openFor(cell, S) {
  const n = S.length / 9;
  if (n < 2) return [S];
  let x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity;
  for (let o = 0; o < S.length; o += 9) { x0 = Math.min(x0, S[o]); x1 = Math.max(x1, S[o]); z0 = Math.min(z0, S[o + 2]); z1 = Math.max(z1, S[o + 2]); }
  const cuts = [];                       // [from, to (arc of the strip), foot of what stays above, or Infinity]
  for (const d of waysOf(cell)) {
    if (x1 < d.x0 - 2 || x0 > d.x1 + 2 || z1 < d.z0 - 2 || z0 > d.z1 + 2) continue;
    const p = d.pts, m = p.length >> 1;
    for (let i = 0; i + 1 < m; i++) {
      let ax = p[i * 2], az = p[i * 2 + 1], ex = p[i * 2 + 2] - ax, ez = p[i * 2 + 3] - az;
      const l = Math.sqrt(ex * ex + ez * ez);
      if (l < 1e-3) continue;
      const ux = ex / l, uz = ez / l, s0 = i ? 0 : -BEYOND, s1 = i + 2 < m ? l : l + BEYOND;
      for (let k = 0; k + 1 < n; k++) {
        const o = k * 9, wx = S[o + 9] - S[o], wz = S[o + 11] - S[o + 2], L = Math.sqrt(wx * wx + wz * wz);
        if (L < 1e-3) continue;
        const sin = (ux * wz - uz * wx) / L;
        if (Math.abs(sin) < ALONG) continue;
        // way: a + u·s, wall: S + w·t
        const rx = S[o] - ax, rz = S[o + 2] - az, s = (rx * wz - rz * wx) / (sin * L), t = (rx * uz - rz * ux) / (sin * L);
        if (s < s0 || s > s1 || t < 0 || t > 1) continue;
        const h = d.ey[i] + (d.ey[i + 1] - d.ey[i]) * Math.max(0, Math.min(1, s / l)), foot = S[o + 1] + (S[o + 10] - S[o + 1]) * t, top = S[o + 4] + (S[o + 13] - S[o + 4]) * t;
        if (h < foot - 1 || h > top - 0.35) continue;      // (it passes below the wall, or over it)
        if (!d.low && portal(cell, S[o] + wx * t, S[o + 2] + wz * t)) continue;
        const c = S[o + 8] + (S[o + 17] - S[o + 8]) * t, left = (d.l - 0.05) / Math.abs(sin), right = (d.r - 0.05) / Math.abs(sin), over = h + (d.path || d.stair ? ROOM.foot : ROOM.road);
        // (the left side of the way, seen along it: towards the start or the end of the wall)
        const cut = sin > 0 ? [c - left, c + right] : [c - right, c + left];
        cuts.push([cut[0], cut[1], top > over + 0.4 ? over : Infinity]);
      }
    }
  }
  if (!cuts.length) return [S];
  cuts.sort((a, b) => a[0] - b[0]);
  const out = [], end = S[S.length - 1];
  let at = S[8];
  for (const c of cuts) {
    if (c[0] > at + 0.15) out.push(piece(S, at, Math.min(c[0], end), -Infinity));
    const a = Math.max(at, c[0]), b = Math.min(end, c[1]);
    if (c[2] < Infinity && b > a + 0.1) out.push(piece(S, a, b, c[2]));
    if (c[1] > at) at = c[1];
  }
  if (at < end - 0.15) out.push(piece(S, at, end, -Infinity));
  return out.filter((q) => q.length >= 18);
}
// the strip between two arcs, its foot not lower than `foot`
function piece(S, a, b, foot) {
  const v = [], n = S.length / 9, put = (k, t) => { const o = k * 9; for (let q = 0; q < 9; q++) v.push(S[o + q] + (t ? (S[o + 9 + q] - S[o + q]) * t : 0)); };
  for (let k = 0; k + 1 < n; k++) {
    const s = S[k * 9 + 8], e = S[k * 9 + 17];
    if (e <= a || s >= b || e - s < 1e-6) continue;
    if (!v.length) put(k, Math.max(0, (a - s) / (e - s)));
    put(k, Math.min(1, (b - s) / (e - s)));
  }
  for (let o = 0; o < v.length; o += 9) if (v[o + 1] < foot) v[o + 1] = Math.min(foot, v[o + 4]);
  return Float32Array.from(v);
}
