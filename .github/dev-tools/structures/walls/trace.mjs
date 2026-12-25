// wall lines of a tile, cleaned: WL1 lines + 0.5 m ground grid -> straight pieces, crisp corners, joined, with foot and head measured again
import * as G from './geo.mjs'; import { Segs } from './hashgrid.mjs';
const T0 = -5, DT = 0.25, NT = 41;               // profile across the wall: -5 (low side) ... +5 m (high side)
const P = new Float64Array(NT), D2 = new Float64Array(NT);
/** Step in the ground at (x, z) across the unit normal (nx, nz) that points to the high side: { m: middle, a: foot, b: head (offsets in m), f, h: their heights, sl, sh: slope of the ground beyond them } or null */
export function step(at, x, z, nx, nz, reach = 1.25, hmin = 0.35) {
  for (let i = 0; i < NT; i++) { const t = T0 + i * DT; P[i] = at(x + nx * t, z + nz * t); }
  let pk = -1, pi = -1; const c = 20, w = Math.round(reach / DT);
  for (let i = 1; i < NT - 1; i++) { D2[i] = (P[i + 1] - P[i - 1]) / (2 * DT); if (i >= c - w && i <= c + w && D2[i] > pk) { pk = D2[i]; pi = i; } }
  if (!(pk > 0.35)) return null;
  const thr = Math.max(0.3, 0.3 * pk); let a = pi, b = pi;
  while (a > 1 && D2[a - 1] >= thr && pi - a < 14) a--; while (b < NT - 2 && D2[b + 1] >= thr && b - pi < 14) b++;
  a--; b++; const f = P[a], h = P[b]; if (!(h - f >= hmin)) return null;
  const half = (f + h) / 2; let m = pi; for (let i = a; i < b; i++) if (P[i] <= half && P[i + 1] > half) { m = i + (half - P[i]) / (P[i + 1] - P[i]); break; }
  const a2 = Math.max(0, a - 6), b2 = Math.min(NT - 1, b + 6);
  return { m: T0 + m * DT, a: T0 + a * DT, b: T0 + b * DT, f, h, sl: (f - P[a2]) / Math.max(DT, (a - a2) * DT), sh: (P[b2] - h) / Math.max(DT, (b2 - b) * DT), pk };
}
/** points every ds metres along a polyline [x, z, ...]: { x, z, s, nx, nz (left = high side) } with the direction smoothed over +-win */
export function along(p, ds = 0.5, win = 1.5) {
  const n = p.length >> 1, S = [0]; for (let i = 1; i < n; i++) S.push(S[i - 1] + Math.hypot(p[i * 2] - p[i * 2 - 2], p[i * 2 + 1] - p[i * 2 - 1]));
  const L = S[n - 1], m = Math.max(1, Math.round(L / ds)), o = []; let k = 0;
  const pt = (s) => { s = s < 0 ? 0 : s > L ? L : s; let i = k; while (i > 0 && S[i] > s) i--; while (i < n - 2 && S[i + 1] < s) i++; const t = (s - S[i]) / (S[i + 1] - S[i] || 1); return [p[i * 2] + (p[i * 2 + 2] - p[i * 2]) * t, p[i * 2 + 1] + (p[i * 2 + 3] - p[i * 2 + 1]) * t]; };
  for (let j = 0; j <= m; j++) { const s = L * j / m; while (k < n - 2 && S[k + 1] < s) k++; const q = pt(s), u = pt(s - win), v = pt(s + win); let dx = v[0] - u[0], dz = v[1] - u[1]; const l = Math.hypot(dx, dz) || 1; dx /= l; dz /= l; o.push({ x: q[0], z: q[1], s, nx: dz, nz: -dx }); }
  return o;
}
// optimal division of a chain of points into straight pieces: sum of squared distances / SIG^2 + LAM per piece
const SIG = +(process.env.SIG || 0.25), LAM = +(process.env.LAM || 20);
export function pieces(X, Z, sig = SIG, lam = LAM, minPts = 3) {
  const n = X.length, a = new Float64Array(n + 1), b = new Float64Array(n + 1), c = new Float64Array(n + 1), d = new Float64Array(n + 1), e = new Float64Array(n + 1), ox = X[0], oz = Z[0];
  for (let i = 0; i < n; i++) { const x = X[i] - ox, z = Z[i] - oz; a[i + 1] = a[i] + x; b[i + 1] = b[i] + z; c[i + 1] = c[i] + x * x; d[i + 1] = d[i] + z * z; e[i + 1] = e[i] + x * z; }
  const fit = (i, j) => { const m = j - i, mx = (a[j] - a[i]) / m, mz = (b[j] - b[i]) / m, xx = (c[j] - c[i]) / m - mx * mx, zz = (d[j] - d[i]) / m - mz * mz, xz = (e[j] - e[i]) / m - mx * mz, q = Math.sqrt((xx - zz) ** 2 / 4 + xz * xz), l = Math.max(0, (xx + zz) / 2 - q); return { sse: l * m, mx: mx + ox, mz: mz + oz, xx, zz, xz, q }; };
  const best = new Float64Array(n + 1).fill(Infinity), from = new Int32Array(n + 1); best[0] = 0; const is = 1 / (sig * sig), MAXP = 500;
  for (let j = minPts; j <= n; j++) for (let i = Math.max(0, j - MAXP); i <= j - minPts; i++) { if (best[i] === Infinity) continue; const m = j - i, mx = (a[j] - a[i]) / m, mz = (b[j] - b[i]) / m, xx = (c[j] - c[i]) / m - mx * mx, zz = (d[j] - d[i]) / m - mz * mz, xz = (e[j] - e[i]) / m - mx * mz, l = Math.max(0, (xx + zz) / 2 - Math.sqrt((xx - zz) ** 2 / 4 + xz * xz)), v = best[i] + lam + l * m * is; if (v < best[j]) { best[j] = v; from[j] = i; } }
  const cuts = []; let j = n; if (best[n] === Infinity) return null; while (j > 0) { cuts.push([from[j], j]); j = from[j]; } cuts.reverse();
  return cuts.map(([i, k]) => { const f = fit(i, k); let ux = f.xz, uz = f.zz - f.xx; const th = 0.5 * Math.atan2(2 * f.xz, f.xx - f.zz); ux = Math.cos(th); uz = Math.sin(th); if (ux * (X[k - 1] - X[i]) + uz * (Z[k - 1] - Z[i]) < 0) { ux = -ux; uz = -uz; } return { i, j: k, x: f.mx, z: f.mz, ux, uz, rms: Math.sqrt(f.sse / (k - i)) }; });
}
export const cross = (A, B) => { const det = A.ux * B.uz - A.uz * B.ux; if (Math.abs(det) < 1e-6) return null; const t = ((B.x - A.x) * B.uz - (B.z - A.z) * B.ux) / det; return [A.x + A.ux * t, A.z + A.uz * t]; };
const proj = (A, x, z) => { const t = (x - A.x) * A.ux + (z - A.z) * A.uz; return [A.x + A.ux * t, A.z + A.uz * t]; };
const DEG = Math.PI / 180;
/** straight pieces -> corner points. X, Z: the measured points, Q: pieces */
export function corners(X, Z, Q, keep0, keep1) {
  // rounded corners: a very short piece between two longer ones goes if these meet close to it
  for (let k = 1; k + 1 < Q.length;) {
    const A = Q[k - 1], C = Q[k], B = Q[k + 1], lc = Math.hypot(X[C.j - 1] - X[C.i], Z[C.j - 1] - Z[C.i]), sn = Math.abs(A.ux * B.uz - A.uz * B.ux), la = Math.hypot(X[A.j - 1] - X[A.i], Z[A.j - 1] - Z[A.i]), lb = Math.hypot(X[B.j - 1] - X[B.i], Z[B.j - 1] - Z[B.i]);
    if (lc < 1.8 && sn > 0.5 && la > 1.4 && lb > 1.4) { const q = cross(A, B), m = (C.i + C.j) >> 1; if (q && Math.hypot(q[0] - X[m], q[1] - Z[m]) < 1.4) { Q.splice(k, 1); continue; } }
    k++;
  }
  // nearly right angles become right angles (the shorter piece turns about its middle), if no end moves more than 0.25 m
  for (let k = 0; k + 1 < Q.length; k++) {
    const A = Q[k], B = Q[k + 1], la = Math.hypot(X[A.j - 1] - X[A.i], Z[A.j - 1] - Z[A.i]), lb = Math.hypot(X[B.j - 1] - X[B.i], Z[B.j - 1] - Z[B.i]), S = la < lb ? A : B, L = la < lb ? B : A, ls = Math.min(la, lb), c = S.ux * L.ux + S.uz * L.uz;
    if (Math.abs(c) < 0.16 && Math.abs(c) * ls / 2 < 0.25) { let ux = -L.uz, uz = L.ux; if (ux * S.ux + uz * S.uz < 0) { ux = -ux; uz = -uz; } S.ux = ux; S.uz = uz; }
  }
  // hooks at the ends (a last piece shorter than 1.25 m that turns off) are an effect of the triangles between the scanned points
  const ln = (q) => Math.hypot(X[q.j - 1] - X[q.i], Z[q.j - 1] - Z[q.i]), bend = (a, b) => a.ux * b.ux + a.uz * b.uz < 0.9;
  if (Q.length > 1 && !keep0 && ln(Q[0]) < 1.25 && ln(Q[1]) > 2 && bend(Q[0], Q[1])) Q.shift(); if (Q.length > 1 && !keep1 && ln(Q[Q.length - 1]) < 1.25 && ln(Q[Q.length - 2]) > 2 && bend(Q[Q.length - 1], Q[Q.length - 2])) Q.pop();
  const o = [], n = Q.length; o.push(...proj(Q[0], X[Q[0].i], Z[Q[0].i]));
  for (let k = 0; k + 1 < n; k++) {
    const A = Q[k], B = Q[k + 1], bx = (X[A.j - 1] + X[B.i]) / 2, bz = (Z[A.j - 1] + Z[B.i]) / 2, sn = Math.abs(A.ux * B.uz - A.uz * B.ux), q = sn > 0.12 ? cross(A, B) : null, d = q ? Math.hypot(q[0] - bx, q[1] - bz) : 9;
    if (q && d < 1.0 + 0.5 * sn) { o.push(q[0], q[1]); continue; }
    const u = proj(A, bx, bz), v = proj(B, bx, bz), g = Math.hypot(u[0] - v[0], u[1] - v[1]);
    if (g < 0.7) o.push((u[0] + v[0]) / 2, (u[1] + v[1]) / 2); else o.push(...proj(A, X[A.j - 1], Z[A.j - 1]), ...proj(B, X[B.i], Z[B.i]));
  }
  const E = Q[n - 1]; o.push(...proj(E, X[E.j - 1], Z[E.j - 1]));
  return tidy(o);
}
/** drops points closer than 0.3 m to the one before and points on a straight line */
export function tidy(p, eps = 0.06) {
  const o = [p[0], p[1]]; for (let i = 2; i < p.length; i += 2) if (Math.hypot(p[i] - o[o.length - 2], p[i + 1] - o[o.length - 1]) > 0.3) o.push(p[i], p[i + 1]); else if (i === p.length - 2 && o.length > 2) { o[o.length - 2] = p[i]; o[o.length - 1] = p[i + 1]; }
  for (let i = 2; i + 3 < o.length;) { const ex = o[i + 2] - o[i - 2], ez = o[i + 3] - o[i - 1], l = Math.hypot(ex, ez) || 1, d = Math.abs((o[i] - o[i - 2]) * ez - (o[i + 1] - o[i - 1]) * ex) / l; if (d < eps) o.splice(i, 2); else i += 2; }
  return o;
}
/** Follows a step beyond the end of a line, as far as it goes on (at least 0.25 m high): X, Z, M are extended. dir 1 = at the end, -1 = at the start */
function follow(at, X, Z, M, dir, other, self, max = 14) {
  const n = X.length; if (n < 5) return 0; const e0 = dir > 0 ? n - 1 : 0, e1 = dir > 0 ? n - 5 : 4, k = Math.min(n - 1, 8), e2 = dir > 0 ? n - 1 - k : k; let dx = X[e0] - X[e2], dz = Z[e0] - Z[e2], l = Math.hypot(dx, dz) || 1; dx /= l; dz /= l; let x = X[e0], z = Z[e0], f = M[e0].f, h = M[e0].h, miss = 0, lx = x, lz = z; const ax = [], az = [], am = []; let hit = 0; void e1;
  if (other.nearest(x, z, 0.9, (v) => v !== self)) return 1;
  for (let i = 0; i < max * 2; i++) {
    x += dx * 0.5; z += dz * 0.5; const nx = dir > 0 ? dz : -dz, nz = dir > 0 ? -dx : dx, e = step(at, x, z, nx, nz, 0.75, 0.25);
    if (!e || Math.abs(e.m) > 0.55 || Math.abs(e.f - f) > 0.45 || Math.abs(e.h - h) > 0.45) { if (++miss > 1) break; continue; }
    miss = 0; x += nx * e.m * 0.7; z += nz * e.m * 0.7; f = e.f; h = e.h; ax.push(x); az.push(z); am.push(e);
    const ux = x - lx, uz = z - lz, ul = Math.hypot(ux, uz) || 1; dx = dx * 0.75 + ux / ul * 0.25; dz = dz * 0.75 + uz / ul * 0.25; l = Math.hypot(dx, dz) || 1; dx /= l; dz /= l; lx = x; lz = z;
    if (other.nearest(x, z, 0.7, (v) => v !== self)) { hit = 1; break; }
  }
  if (dir > 0) { X.push(...ax); Z.push(...az); M.push(...am); } else { X.unshift(...ax.reverse()); Z.unshift(...az.reverse()); M.unshift(...am.reverse()); }
  return hit;
}
/** measured, straightened lines of a tile */
export function trace(g, W, opt = {}) {
  const out = [], at = g.at; let lost = 0; const raw = new Segs(4); W.forEach((l, k) => { for (let i = 1; i < l.x.length; i++) raw.add(l.x[i - 1], l.z[i - 1], l.x[i], l.z[i], k); });
  const flush = (X, Z, M, k) => {
    if (X.length < 6) return; const k0 = follow(at, X, Z, M, -1, raw, k), k1 = follow(at, X, Z, M, 1, raw, k), wd = M.map((e) => e.b - e.a).sort((a, b) => a - b)[M.length >> 1], Q = pieces(X, Z, SIG * (1 + Math.min(3, Math.max(0, wd - 1.25)))); if (!Q) return;
    const rms = Math.sqrt(Q.reduce((s, q) => s + q.rms * q.rms * (q.j - q.i), 0) / X.length), med = (c) => { const v = M.map((e) => e[c]).sort((a, b) => a - b); return v[v.length >> 1]; }, p = corners(X, Z, Q, k0, k1); if (p.length < 4) return;
    out.push({ p, H: med('h') - med('f'), w: M.map((e) => e.b - e.a).sort((a, b) => a - b)[M.length >> 1], sl: med('sl'), sh: med('sh'), rms, n: X.length, k });
  };
  W.forEach((l, k) => {
    const n = l.x.length, p = new Array(n * 2); for (let i = 0; i < n; i++) { p[i * 2] = l.x[i]; p[i * 2 + 1] = l.z[i]; }
    let X = [], Z = [], M = [];
    for (const q of along(p)) { const e = step(at, q.x, q.z, q.nx, q.nz); if (!e || Math.abs(e.m) > 1.3) { lost++; continue; } const x = q.x + q.nx * e.m, z = q.z + q.nz * e.m; if (X.length && Math.hypot(x - X[X.length - 1], z - Z[Z.length - 1]) > 4) { flush(X, Z, M, k); X = []; Z = []; M = []; } X.push(x); Z.push(z); M.push(e); }
    flush(X, Z, M, k);
  });
  out.lost = lost; return out;
}
if (process.argv[1].endsWith('trace.mjs')) {
  const fs = await import('fs'); const [tx, ty, out] = process.argv.slice(2), g = G.readGrid(+tx, +ty), W = G.readWL1(+tx, +ty); const t = Date.now(), L = trace(g, W); console.log('lines', W.length, '->', L.length, 'lost stations', L.lost, 'vertices', W.reduce((s, l) => s + l.x.length, 0), '->', L.reduce((s, l) => s + l.p.length / 2, 0), Date.now() - t, 'ms', 'rms', (L.reduce((s, l) => s + l.rms * l.n, 0) / L.reduce((s, l) => s + l.n, 0)).toFixed(3));
  fs.writeFileSync(out, JSON.stringify(L.map((l) => ({ p: l.p.map((v) => +v.toFixed(2)), H: l.H }))));
}
