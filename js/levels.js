// Heights that both sides need: the builders of the map cells (js/cellbuilder.js, in the cell worker) to lay things out, the main
// thread to walk, drive and place things on what they have built. Free of state; no three.js, no DOM.
import { CONFIG } from './config.js?v=12';
import { pointInRing } from './grid.js?v=12';

// ---- layers of a street above the ground (m)
export const ROAD_Y = { motorway: 0.05, trunk: 0.05, primary: 0.045, secondary: 0.04, tertiary: 0.035, minor: 0.03, service: 0.025 };
export const Y_PATH = 0.02;
export const Y_RAIL = 0.17;           // the bed of a track above the ground, with its rails
export const Y_FLUSH = 0.0725;        // rails let into a carriageway

/** Does this record stand for a visible track? */
export const isTrack = (r) => (r.cls === 'rail' || r.cls === 'transit') && !r.tunnel;

/**
 * Height of a deck at the place of its line nearest to (x, z). p: its line [x, z, …], y: the height at every point of it. out gets
 * d (distance to the left of the line, negative: right), e (distance), over (how far beyond the end), end (−1 / 1: beyond the first /
 * last point), i, t (segment, and where on it).
 */
export function deckAt(p, y, x, z, out) {
  const n = p.length >> 1;
  let best = Infinity, r = 0;
  for (let i = 0; i + 1 < n; i++) {
    const ax = p[i * 2], az = p[i * 2 + 1], ex = p[i * 2 + 2] - ax, ez = p[i * 2 + 3] - az, l2 = ex * ex + ez * ez;
    if (l2 < 1e-9) continue;
    let t = ((x - ax) * ex + (z - az) * ez) / l2;
    const o = t < 0 ? -t : t > 1 ? t - 1 : 0;
    t = t < 0 ? 0 : t > 1 ? 1 : t;
    const qx = x - ax - ex * t, qz = z - az - ez * t, d = qx * qx + qz * qz;
    if (d < best) { best = d; r = y[i] + (y[i + 1] - y[i]) * t; if (out) { const l = Math.sqrt(l2); out.d = (qx * ez - qz * ex) / l; out.e = Math.sqrt(d); out.over = o * l; out.end = i === 0 && t === 0 ? -1 : i === n - 2 && t === 1 ? 1 : 0; out.i = i; out.t = t; } }
  }
  return r;
}

/** Arc length of the place nearest to (x, z) on a line of n points from C[a] on; c: the arc lengths of its points. (Its ends go on straight.) */
export function arcAt(C, a, n, c, x, z) {
  let best = Infinity, s = 0;
  for (let k = 0; k + 1 < n; k++) {
    const ax = C[a + k * 2], az = C[a + k * 2 + 1], ex = C[a + k * 2 + 2] - ax, ez = C[a + k * 2 + 3] - az, l = c[k + 1] - c[k];
    if (l < 1e-6) continue;
    let t = ((x - ax) * ex + (z - az) * ez) / (l * l);
    if (k > 0 && t < 0) t = 0;
    if (k + 2 < n && t > 1) t = 1;
    const e = (x - ax - ex * t) ** 2 + (z - az - ez * t) ** 2;
    if (e < best) { best = e; s = c[k] + l * t; }
  }
  return s;
}
/** Height of a profile { s: arc lengths, y: heights } at arc length s. */
export function profileY(P, s) {
  const S = P.s, Y = P.y, n = S.length;
  if (n === 1 || s <= S[0]) return Y[0];
  let k = 0;
  while (k < n - 2 && S[k + 1] < s) k++;
  const f = S[k + 1] > S[k] ? (s - S[k]) / (S[k + 1] - S[k]) : 0;
  return Y[k] + (Y[k + 1] - Y[k]) * (f > 1 ? 1 : f);
}
/** Height at (x, z) in a grid of heights { gx, gz: its corner, s: side of a square, nx, nz, h }. */
export function gridY(F, x, z) {
  const u = Math.max(0, Math.min(F.nx - 1.001, (x - F.gx) / F.s)), v = Math.max(0, Math.min(F.nz - 1.001, (z - F.gz) / F.s)), i = Math.floor(u), j = Math.floor(v), a = u - i, b = v - j, k = j * F.nx + i, h = F.h;
  return (h[k] * (1 - a) + h[k + 1] * a) * (1 - b) + (h[k + F.nx] * (1 - a) + h[k + F.nx + 1] * a) * b;
}
/** Height at (x, z) of a deck d that is given as an outline (d.ring): level, along the line of the bridge that carries it (d.along: { p, c, s, y }), or by a grid of heights (d.hf). */
export const plateY = (d, x, z) => (d.hf ? gridY(d.hf, x, z) : d.along ? profileY(d.along, arcAt(d.along.p, 0, d.along.c.length, d.along.c, x, z)) : d.y);

// ---- open water
/** The outline of open water (one of cell.water) a place of a cell lies in, or null. */
export function waterRing(cell, x, z) {
  if (cell) for (let i = 0; i < cell.water.length; i++) if (pointInRing(cell.water[i], x, z)) return cell.water[i];
  return null;
}
const WS = CONFIG.WORLD_SCALE;
/**
 * Level of flowing water: a plane fitted to the level points around the place (weights fall off to 0 at R). It may slope along
 * the river, i.e. the way the points are spread; what they say about a slope across it is noise. W: [x, z, …] × 3 of the level
 * points, l: [point, body, …] those of this river, key(point, body): the level there or NaN. NaN: nothing is known.
 */
export function flowAt(W, l, key, x, z) {
  for (let R = 110 * WS; R < 2000 * WS; R *= 2.5) {
    let sw = 0, sx = 0, sz = 0, sy = 0, xx = 0, xz = 0, zz = 0, xy = 0, zy = 0, lo = Infinity, hi = -Infinity, n = 0;
    for (let q = 0; q < l.length; q += 2) {
      const dx = W[l[q] * 3] - x, dz = W[l[q] * 3 + 1] - z, d2 = (dx * dx + dz * dz) / (R * R);
      if (d2 >= 1) continue;
      const y = key(l[q], l[q + 1]);
      if (y !== y) continue;
      const w = (1 - d2) * (1 - d2);
      n++; sw += w; sx += w * dx; sz += w * dz; sy += w * y; xx += w * dx * dx; xz += w * dx * dz; zz += w * dz * dz; xy += w * dx * y; zy += w * dz * y;
      if (y < lo) lo = y; if (y > hi) hi = y;
    }
    if (n < 2) continue;
    const mx = sx / sw, mz = sz / sw, my = sy / sw, a = xx / sw - mx * mx, c = zz / sw - mz * mz, e = xz / sw - mx * mz, f = xy / sw - mx * my, h = zy / sw - mz * my;
    const th = 0.5 * Math.atan2(2 * e, a - c), ux = Math.cos(th), uz = Math.sin(th);
    const vu = a * ux * ux + 2 * e * ux * uz + c * uz * uz, vv = a * uz * uz - 2 * e * ux * uz + c * ux * ux;
    const y = my - (f * ux + h * uz) / (vu + 100 * WS * WS) * (mx * ux + mz * uz) - (h * ux - f * uz) / (vv + 6000 * WS * WS) * (mz * ux - mx * uz);
    return y < lo ? lo : y > hi ? hi : y;
  }
  return NaN;
}
/**
 * Level of the i-th open water of a cell at (x, z), from what js/water.js (TileWater.keep) has written down about it (cell.levels):
 * { of: per water its level, or the line { x, z, nx, nz, lo, hi } at which one basin steps down to another, or { at: index of a
 * river in flow }, flow: [{ W: [x, z, level] × n, l }] }.
 */
export function waterY(L, i, x, z) {
  const o = L.of[i];
  if (typeof o === 'number') return o;
  if (o.at === undefined) return (x - o.x) * o.nx + (z - o.z) * o.nz > 0 ? o.hi : o.lo;
  const F = L.flow[o.at], y = flowAt(F.W, F.l, (k) => F.W[k * 3 + 2], x, z);
  return y === y ? y : o.y;
}

// ---- track beds (js/beds.js): what is walked on where the ground is open along tracks
const G = 16;                         // squares of the look-up table (m)
/**
 * The look-up table of bedAt for the beds B of a cell: B.at = { q: 12 numbers per surface piece (x, z of its four corners, their
 * heights), the squares of G metres with the pieces in each, plates: the platforms }. Made with the beds, sent with the cell.
 */
export function bedTable(B) {
  const Q = B.quads.filter((q) => !q.hem), n = Q.length, q = new Float64Array(n * 12), box = new Int32Array(n * 4);
  let a0 = Infinity, b0 = Infinity, a1 = -Infinity, b1 = -Infinity;
  for (let i = 0; i < n; i++) {
    const p = Q[i].p, y = Q[i].y;
    let x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity;
    for (let k = 0; k < 4; k++) { const x = q[i * 12 + k * 2] = p[k * 2], z = q[i * 12 + k * 2 + 1] = p[k * 2 + 1]; q[i * 12 + 8 + k] = y[k]; x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z); }
    const a = box[i * 4] = Math.floor(x0 / G), b = box[i * 4 + 1] = Math.floor(z0 / G), c = box[i * 4 + 2] = Math.floor(x1 / G), d = box[i * 4 + 3] = Math.floor(z1 / G);
    if (a < a0) a0 = a; if (b < b0) b0 = b; if (c > a1) a1 = c; if (d > b1) b1 = d;
  }
  const nx = n ? a1 - a0 + 1 : 0, nz = n ? b1 - b0 + 1 : 0, start = new Int32Array(nx * nz + 1);
  const each = (f) => { for (let i = 0; i < n; i++) for (let b = box[i * 4 + 1]; b <= box[i * 4 + 3]; b++) for (let a = box[i * 4]; a <= box[i * 4 + 2]; a++) f((b - b0) * nx + a - a0, i); };
  each((k) => { start[k + 1]++; });
  for (let k = 0; k < nx * nz; k++) start[k + 1] += start[k];
  const items = new Int32Array(start[nx * nz]), fill = start.slice();
  each((k, i) => { items[fill[k]++] = i; });
  const plates = [];
  for (const D of B.plates.values()) {
    const r = D.ring;
    let x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity;
    for (let i = 0; i < r.length; i += 2) { x0 = Math.min(x0, r[i]); x1 = Math.max(x1, r[i]); z0 = Math.min(z0, r[i + 1]); z1 = Math.max(z1, r[i + 1]); }
    plates.push({ ring: r, lat: D.lat, x0, z0, x1, z1 });
  }
  B.pieces = Q;
  return (B.at = { q, a0: n ? a0 : 0, b0: n ? b0 : 0, nx, nz, start, items, plates });
}
let HIT = -1;
/** Height of the bed, slope or platform at (x, z) of a cell with beds; NaN where the ground surface goes on. */
export function bedAt(B, x, z) {
  const T = B.at || bedTable(B);
  HIT = -1;
  for (const D of T.plates) if (x >= D.x0 && x <= D.x1 && z >= D.z0 && z <= D.z1 && pointInRing(D.ring, x, z)) return D.lat.heightAt(x, z);
  const a = Math.floor(x / G) - T.a0, b = Math.floor(z / G) - T.b0;
  if (!(a >= 0 && b >= 0 && a < T.nx && b < T.nz)) return NaN;
  let y = NaN;
  const p = T.q;
  for (let k = b * T.nx + a, i = T.start[k], e = T.start[k + 1]; i < e; i++) {
    const o = T.items[i] * 12;
    for (let t = 0; t < 2; t++) {
      const b = t ? 4 : 2, c = t ? 6 : 4, ax = p[o], az = p[o + 1], ux = p[o + b] - ax, uz = p[o + b + 1] - az, wx = p[o + c] - ax, wz = p[o + c + 1] - az, det = ux * wz - uz * wx;
      if (Math.abs(det) < 1e-9) continue;
      const qx = x - ax, qz = z - az, u = (qx * wz - qz * wx) / det, v = (ux * qz - uz * qx) / det;
      if (u < -1e-6 || v < -1e-6 || u + v > 1 + 1e-6) continue;
      const y0 = p[o + 8], h = y0 + u * (p[o + 8 + (b >> 1)] - y0) + v * (p[o + 8 + (c >> 1)] - y0);
      if (!(y >= h)) { y = h; HIT = o / 12; }        // (two beds that overlap: the higher one is what one sees)
      break;
    }
  }
  return y;
}
/** The surface piece the last bedAt found (only where the beds were made: js/beds.js), or null. */
export const bedHit = (B) => (HIT >= 0 ? B.pieces[HIT] : null);
