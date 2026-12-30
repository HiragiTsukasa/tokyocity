// The rooms on the ground floor of the dressed buildings (?dense=1): floor, walls, ceiling, furniture, panes and door leaves, and where one can stand.
// Pure calculation, the same in the worker (js/denseworker.js) and in node. Contract: .github/dev-notes/dense/INTERIORS.md
// A room is given in metres from `at` of its building (x east, z south) and above the lowest point of its model (y).
//
// Doors and glass are never decided here: they are read from the faces of the record, so the inside agrees with the wall outside by itself.
// What stands inside is a pattern by trade, laid out by rule: first what belongs to a wall, then what stands free. A piece is only put down where
// it leaves 1.2 m to everything it does not touch, no slope and no way in under it, and nothing high behind glass (Plan.fits); else it is left out.
import { chance } from './densemake.js?v=11';
export const VERSION = 1;

/** What a corner is painted with (first number of `pat`). */
export const PAT = { plain: 0, shelves: 1, books: 2, bottles: 3, pictures: 4, tiles: 5, boards: 6, lamp: 7, lattice: 8, cloth: 9, cakes: 10, steps: 11 };
/** Where something is known from. */
export const FROM = { s: 0, p: 1, l: 2, m: 3, r: 4 };      // sign, photograph, photograph with low confidence, map, rule
/** Numbers of one door: x z (middle, on the front) · nx nz (outwards) · width height (clear) · ground (y of the pavement there) · run (length of the slope) · thick (front to polygon) · leaf (0 none, 1 slides, 2 drawn open) · from · 0 */
export const DOOR_N = 12;
/** Numbers of one solid thing: x z (middle) · ux uz (direction of its length) · half length, half width · top (y) · 0 */
export const SOLID_N = 8;
/** Numbers of one leaf: door · x z (direction it slides to) · way (m) */
export const LEAF_N = 4;

const AISLE = 1.2, TIGHT = 0.6;           // m: a way; a gap nobody gets into
const INSIDE = 1.5, BESIDE = 0.3;         // m: kept free inside a door, and on each side of it
const GLASS_FREE = 0.65, LOW = 0.9;       // m: nothing higher than LOW nearer to glass
const STEP = 0.25;                        // m: furniture along a wall or in a row begins and ends on this grid
const LEAF_LEN = 1.1;                     // m: longest leaf that is drawn standing open
const MOST = 720;                         // triangles of the opaque mesh of one room; the low version has the same things with fewer triangles

// ---- plane geometry; polygons are clockwise seen from above with north up, so their inside is on the side (-ez, ex) of an edge
const area2 = (P) => { let s = 0; for (let i = 0; i < P.length; i++) { const a = P[i], b = P[(i + 1) % P.length]; s += a[0] * b[1] - a[1] * b[0]; } return s; };
/** The part of P where a·x + b·z ≥ c. */
function clip(P, a, b, c) {
  const out = [];
  for (let i = 0; i < P.length; i++) {
    const p = P[i], q = P[(i + 1) % P.length], s = a * p[0] + b * p[1] - c, t = a * q[0] + b * q[1] - c;
    if (s >= 0) out.push(p);
    if ((s < 0) !== (t < 0)) { const k = s / (s - t); out.push([p[0] + (q[0] - p[0]) * k, p[1] + (q[1] - p[1]) * k]); }
  }
  return out.length > 2 && area2(out) > 2e-4 ? out : null;
}
const sides = (Q) => Q.map((p, i) => { const q = Q[(i + 1) % Q.length], l = Math.hypot(q[0] - p[0], q[1] - p[1]), a = -(q[1] - p[1]) / l, b = (q[0] - p[0]) / l; return l > 1e-6 && [a, b, a * p[0] + b * p[1]]; }).filter(Boolean);      // (two corners at one place have no side)
const meet = (P, Q) => { for (const [a, b, c] of sides(Q)) if (P) P = clip(P, a, b, c); return P; };
/** P without Q, in convex pieces. */
function minus(P, Q) {
  if (!meet(P, Q)) return [P];
  const out = [];
  for (const [a, b, c] of sides(Q)) { if (!P) break; const o = clip(P, -a, -b, -c); if (o) out.push(o); P = clip(P, a, b, c); }
  return out;
}
/** Rectangles standing at an angle: { x, z, ux, uz, hl, hw }. Distance of a point from one, and between two (0: they overlap or touch). */
const off = (r, x, z) => { const a = Math.abs((x - r.x) * r.ux + (z - r.z) * r.uz) - r.hl, b = Math.abs((z - r.z) * r.ux - (x - r.x) * r.uz) - r.hw; return a > 0 && b > 0 ? Math.hypot(a, b) : Math.max(a, b); };
const corners = (r) => [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => [r.x + r.ux * r.hl * a - r.uz * r.hw * b, r.z + r.uz * r.hl * a + r.ux * r.hw * b]);
/** Distance of two (-1: they overlap); one that is surely at least `enough` need not be exact. */
function gap(r, s, enough = 1e9) {
  const dx = s.x - r.x, dz = s.z - r.z, c = Math.abs(r.ux * s.ux + r.uz * s.uz), k = Math.abs(r.ux * s.uz - r.uz * s.ux);
  const a = Math.abs(dx * r.ux + dz * r.uz) - r.hl - s.hl * c - s.hw * k, b = Math.abs(dz * r.ux - dx * r.uz) - r.hw - s.hl * k - s.hw * c;
  const apart = Math.max(a, b, Math.abs(dx * s.ux + dz * s.uz) - s.hl - r.hl * c - r.hw * k, Math.abs(dz * s.ux - dx * s.uz) - s.hw - r.hl * k - r.hw * c);
  if (apart <= 1e-4) return apart < -1e-3 ? -1 : 0;
  if (apart >= enough) return apart;
  if (c < 1e-5 || k < 1e-5) return a > 0 && b > 0 ? Math.hypot(a, b) : apart;
  let d = Infinity;
  for (const [x, z] of corners(r)) d = Math.min(d, off(s, x, z));
  for (const [x, z] of corners(s)) d = Math.min(d, off(r, x, z));
  return d;
}

// ---- meshes
const hue = new Map();
const byte = (hex) => { let c = hue.get(hex); if (!c) { const n = parseInt(hex.slice(1), 16); hue.set(hex, c = [n >> 16, (n >> 8) & 255, n & 255]); } return c; };
class Mesh {
  constructor(pane) { this.pane = pane; this.pos = []; this.nrm = []; this.col = []; this.pat = []; this.index = []; this.left = 0; }      // left: triangles that only the full version has
  get tris() { return this.index.length / 3; }
  /** A flat convex piece: P [[x, y, z], …] in order round it, n where it is seen from, c '#rrggbb', a brightness (opacity in the pane mesh), pat number, S [[s, t], …], a chance number (leaf in the pane mesh). */
  add(P, n, c, a = 128, pat = 0, S = null, by = 0) {
    const k = this.pos.length / 3, A = P[0];
    let a0 = 0, a1 = 0, a2 = 0;                              // the direction it really looks in, over all corners: the first three can lie on a line
    for (let i = 2; i < P.length; i++) { const B = P[i - 1], C = P[i], u0 = B[0] - A[0], u1 = B[1] - A[1], u2 = B[2] - A[2], v0 = C[0] - A[0], v1 = C[1] - A[1], v2 = C[2] - A[2]; a0 += u1 * v2 - u2 * v1; a1 += u2 * v0 - u0 * v2; a2 += u0 * v1 - u1 * v0; }
    const turn = a0 * n[0] + a1 * n[1] + a2 * n[2] < 0, m = 127 / (Math.hypot(a0, a1, a2) || 1) * (turn ? -1 : 1), N = [Math.round(a0 * m), Math.round(a1 * m), Math.round(a2 * m)], rgb = byte(c);
    P.forEach((p, i) => { this.pos.push(p[0], p[1], p[2]); this.nrm.push(N[0], N[1], N[2], 0); this.col.push(rgb[0], rgb[1], rgb[2], a); if (this.pane) this.pat.push(by); else this.pat.push(pat, S ? S[i][0] : 0, S ? S[i][1] : 0, by); });
    for (let i = 2; i < P.length; i++) if (turn) this.index.push(k, k + i, k + i - 1); else this.index.push(k, k + i - 1, k + i);
  }
  /** An upright rectangle over the line p → q (each [x, z]), from y0 to y1, seen from n [x, z]; s and t in metres from its lower left. */
  wall(p, q, y0, y1, n, c, a, pat, by) {
    if (!(y1 - y0 > 1e-3)) return;
    const l = Math.hypot(q[0] - p[0], q[1] - p[1]);
    if (!(l > 1e-3)) return;
    this.add([[p[0], y0, p[1]], [q[0], y0, q[1]], [q[0], y1, q[1]], [p[0], y1, p[1]]], [n[0], 0, n[1]], c, a, pat, [[0, 0], [l, 0], [l, y1 - y0], [0, y1 - y0]], by);
  }
  /** A flat piece at height y over the points P [[x, z], …]. */
  flat(P, y, up, c, a, pat = 0, S = null, by = 0) { this.add(P.map((p) => [p[0], y, p[1]]), [0, up, 0], c, a, pat, S, by); }
  join(o) { const k = this.pos.length / 3; for (const l of ['pos', 'nrm', 'col', 'pat']) for (const v of o[l]) this[l].push(v); for (const i of o.index) this.index.push(k + i); }
  done() {
    const o = { pos: Float32Array.from(this.pos), nrm: Int8Array.from(this.nrm), col: Uint8Array.from(this.col) };
    if (this.pane) o.leaf = Uint8Array.from(this.pat); else o.pat = Float32Array.from(this.pat);
    o.index = Uint16Array.from(this.index);
    return o;
  }
}

// ---- how a kind looks: floor [colour, pattern], walls, ceiling, brightness of the lamps, tubes | spots | panels; wood, dark, goods: what its furniture is made of
const LOOK = {
  drugstore: { floor: ['#cfd0ca', PAT.tiles], wall: '#e4e6e2', ceil: '#eff0ec', lamp: 'tubes', wood: '#cdd1cf', dark: '#7f8a91', goods: '#eeeeea', band: '#6fa3b8' },
  books: { floor: ['#b0946f', PAT.boards], wall: '#e3dbcb', ceil: '#efece3', lamp: 'tubes', wood: '#9a7650', dark: '#5f4a36', goods: '#a98660', band: '#7a5b3e' },
  cafe: { floor: ['#8d6b4c', PAT.boards], wall: '#cdb89a', ceil: '#7a6655', lamp: 'spots', wood: '#8a6240', dark: '#3d332c', goods: '#d8b98a' },
  restaurant: { floor: ['#5e4433', PAT.boards], wall: '#b99a74', ceil: '#6b5746', lamp: 'spots', wood: '#6e4a30', dark: '#2c2a29', goods: '#a5583a' },
  cosmetics: { floor: ['#c6bdae', PAT.tiles], wall: '#e9e2d5', ceil: '#efebe3', lamp: 'spots', wood: '#c4a87c', dark: '#6b5f51', goods: '#efe6d6', band: '#b39a6e' },
  fruit: { floor: ['#cfc6b4', PAT.tiles], wall: '#efe8d8', ceil: '#f2efe6', lamp: 'panels', wood: '#a9825a', dark: '#4f6b4a', goods: '#dfe6cf', band: '#5f8a55' },
  fashion: { floor: ['#cbb79a', PAT.boards], wall: '#ece7de', ceil: '#dcd8d0', lamp: 'spots', wood: '#d5c3a6', dark: '#55514c', goods: '#7e7f8c' },
  cake: { floor: ['#e4dfd4', PAT.tiles], wall: '#f3ead9', ceil: '#f4f1ea', lamp: 'panels', wood: '#e9e2d6', dark: '#8a5a52', goods: '#e6c9a0', band: '#a8646a' },
  toys: { floor: ['#e2e0da', PAT.tiles], wall: '#f1efe9', ceil: '#f4f3ef', lamp: 'panels', wood: '#f2f0ea', dark: '#7d8790', goods: '#eec6cc', band: '#d9788a' },
  lobby: { floor: ['#bdb6aa', PAT.tiles], wall: '#d9d4ca', ceil: '#ebe8e1', lamp: 'panels', wood: '#8d7355', dark: '#4c4f52', goods: '#93a4b0' },
  event: { floor: ['#a5a29b', PAT.tiles], wall: '#b9b7b1', ceil: '#3c3d41', lamp: 'spots', wood: '#e6e4df', dark: '#3a3b3e', goods: '#5f86a5' },
  department: { floor: ['#d6cfc3', PAT.tiles], wall: '#eee9df', ceil: '#f2efe9', lamp: 'panels', wood: '#e4ddd0', dark: '#6d6459', goods: '#d3bd97' },
};
const LIT = { tubes: '#ffffff', panels: '#fffaf0', spots: '#fff0d2' };
const FRAME = '#5c6165', STEEL = '#b4b9bc';

// ---- the place: polygon, fronts, doors, glass
const length = (path) => path.reduce((s, p, i) => (i ? s + Math.hypot(p[0] - path[i - 1][0], p[1] - path[i - 1][1]) : 0), 0);
const footOf = (f, x, len) => { const g = f.foot || [0, 0]; return g[0] + (g[1] - g[0]) * Math.min(1, Math.max(0, len > 0 ? x / len : 0)); };

/** The openings of a zone in its wall: metres along the face and above the model's floor, the glass with its frame (as the wall program draws them). */
function holes(z) {
  const w = z.win, W = (z.x[1] - z.x[0]) / Math.max(1, z.cols || 1), H = (z.v[1] - z.v[0]) / Math.max(1, z.rows || 1), out = [];
  if (!w) return out;
  const s = w.sill || 0, low = Math.max(s, w.sp ? w.sp[0] / H : 0);
  for (let c = 0; c < Math.max(1, z.cols || 1); c++) { const a = z.x[0] + (c + (1 - w.w[0]) / 2) * W; out.push([a, a + w.w[0] * W, z.v[0] + low * H, z.v[0] + (s + w.w[1]) * H]); }
  return out;
}

/** Everything about where a unit stands. Throws with a reason. */
function place(rec, i) {
  const U = rec.units[i], poly = U.poly.map((p) => [p[0], p[1]]), v = U.v, ceil = v + U.h;
  if (![v, U.h, ...poly.flat()].every(Number.isFinite) || poly.length < 3 || !(area2(poly) > 0) || !(U.h > 2)) throw new Error('its polygon or height cannot be used');
  const L = LOOK[U.k]; if (!L) throw new Error(`kind "${U.k}" is not known`);
  const edges = poly.map((p, k) => { const q = poly[(k + 1) % poly.length], len = Math.hypot(q[0] - p[0], q[1] - p[1]), ex = (q[0] - p[0]) / len, ez = (q[1] - p[1]) / len; return { k, p, q, len, ex, ez, mx: -ez, mz: ex, c: -ez * p[0] + ex * p[1], front: null }; });
  const fronts = [], doors = [];
  rec.faces.forEach((f, fi) => {
    const zones = (f.zones || []).filter((z) => z.u === i);
    if (!zones.length) return;
    if (f.path.length !== 2) throw new Error(`face ${fi} has a bend`);
    const a = f.path[0], len = length(f.path), dx = (f.path[1][0] - a[0]) / len, dz = (f.path[1][1] - a[1]) / len, F = { f: fi, ax: a[0], az: a[1], dx, dz, nx: -dz, nz: dx, zones, doors: [], glass: [] };
    F.at = (u, o) => [F.ax + dx * u + F.nx * o, F.az + dz * u + F.nz * o];
    // the edge of the polygon that runs along it
    let best = null;
    for (const e of edges) { const out = -(e.mx * F.nx + e.mz * F.nz), th = (F.ax - e.p[0]) * F.nx + (F.az - e.p[1]) * F.nz; if (e.front || out < 0.998 || th < 0.02 || th > 0.8) continue; if (!best || e.len > best[0].len) best = [e, th]; }
    if (!best) throw new Error(`no edge of the polygon along face ${fi}`);
    const e = best[0], on = (p) => (p[0] - F.ax) * dx + (p[1] - F.az) * dz;
    F.edge = e; e.front = F; F.thick = best[1]; F.u0 = on(e.q); F.u1 = on(e.p);
    for (const z of zones) { const h = holes(z).filter((q) => q[2] < ceil - 0.3); if (h.length) F.glass.push({ x0: h[0][0], x1: h[h.length - 1][1], y0: h[0][2], y1: h[0][3], holes: h }); }
    const last = f.zones.findLastIndex((z) => z.u === i);
    F.over = [...f.zones.slice(last + 1).filter((z) => z.k === 'blank').map((z) => [z.x[0], z.x[1], z.v[0], z.v[1]]), ...[...(f.signs || []).filter((q) => q.bg && q.k !== 'letters' && q.k !== 'projecting'), ...(f.screens || [])].map(({ r }) => [r[0], r[0] + r[2], r[1], r[1] + r[3]])];
    for (const d of f.doors || []) {
      if (!zones.some((z) => d.x >= z.x[0] && d.x <= z.x[1]) || d.k === 'solid' || d.k === 'shutter' || d.k === 'stair_down') continue;
      const foot = footOf(f, d.x, len), ground = (d.g == null ? Math.max(footOf(f, d.x - d.w / 2, len), footOf(f, d.x + d.w / 2, len)) : d.g), x0 = d.x - d.w / 2, x1 = d.x + d.w / 2;
      if (x0 < F.u0 + 0.05 || x1 > F.u1 - 0.05) throw new Error(`face ${fi}: the door at ${d.x} is wider than the room behind it`);
      const o = { F, x: d.x, w: d.w, h: d.h, x0, x1, top: foot + d.h, foot, ground, start: ground + 0.01, k: d.k, n: d.n || (d.w > 1.2 ? 2 : 1), leaf: d.k === 'glass_auto' ? 1 : d.k === 'glass_swing' ? 2 : 0, from: FROM[d.s] == null ? 4 : FROM[d.s], s: d.s || 'r' };
      o.run = Math.max(1.2, Math.abs(v - o.start) / 0.12);
      F.doors.push(o); doors.push(o);
    }
    F.doors.sort((p, q) => p.x - q.x);
    fronts.push(F);
  });
  if (!fronts.length) throw new Error('no front of a face belongs to it');
  if (!doors.length) throw new Error('no door');
  return { U, L, poly, edges, fronts, doors, v, ceil, h: U.h, seed: U.seed | 0 };
}
/** Height of the slope of a door at depth n behind its front and s metres beside its opening; the floor beyond it. */
const slope = (start, floor, run, n, s) => start + (floor - start) * Math.min(1, Math.max(n, s, 0) / run);

// ---- the shell
function shell(P, M, G, low) {
  const { L, poly, edges, doors, v, ceil } = P, main = doors[0].F, chanceAt = (k) => Math.floor(chance(P.seed, 9, k) * 97), least = Math.min(v, ...doors.map((d) => d.start)) - 0.03;
  const st = (p) => [(p[0] - main.ax) * main.dx + (p[1] - main.az) * main.dz, -((p[0] - main.ax) * main.nx + (p[1] - main.az) * main.nz)];
  // the floor: flat pieces of the slopes (the lowest one counts), then what is left of the polygon
  const cut = doors.map((d) => {
    const { F } = d, b = d.w / 2, r = d.run, q = (list) => list.map(([s, n]) => F.at(d.x + s, -n)), k = (v - d.start) / r;
    const slant = (list, a, c) => ({ P: q(list), a: a.map((x) => x * k), c: d.start + c * k });      // height = a · (x, z) + c
    const n0 = F.ax * F.nx + F.az * F.nz, x0 = F.ax * F.dx + F.az * F.dz + d.x;
    return [slant([[b, 0], [-b, 0], [-b - r, r], [b + r, r]], [-F.nx, -F.nz], n0), slant([[b + r, 0], [b, 0], [b + r, r]], [F.dx, F.dz], -x0 - b), slant([[-b, 0], [-b - r, 0], [-b - r, r]], [-F.dx, -F.dz], x0 - b)]
      .map((o) => { if (area2(o.P) < 0) o.P.reverse(); return o; });
  });
  const strips = doors.map((d) => { const S = [d.F.at(d.x1, 0), d.F.at(d.x0, 0), d.F.at(d.x0, -d.F.thick), d.F.at(d.x1, -d.F.thick)]; return area2(S) < 0 ? S.reverse() : S; });
  let rest = [poly];
  doors.forEach((d, j) => {
    for (const s of cut[j]) {
      let parts = [meet(s.P, poly), s === cut[j][0] ? meet(s.P, strips[j]) : null].filter(Boolean);
      cut.forEach((other, o) => { if (o !== j) for (const t of other) parts = parts.flatMap((q) => {
        const m = meet(q, t.P), under = m && clip(m, s.a[0] - t.a[0], s.a[1] - t.a[1], t.c - s.c + (o < j ? 0 : 1e-6));      // there the other one is lower
        return under ? minus(q, under) : [q];
      }); });
      for (const q of parts) M.add(q.map((p) => [p[0], s.a[0] * p[0] + s.a[1] * p[1] + s.c, p[1]]), [0, 1, 0], L.floor[0], 128, L.floor[1], q.map(st), chanceAt(0));
      rest = rest.flatMap((q) => minus(q, s.P));
    }
  });
  for (const q of rest) M.flat(q, v, 1, L.floor[0], 128, L.floor[1], q.map(st), chanceAt(0));
  const floorEnd = M.pos.length / 3;
  M.flat(poly, least, 1, L.floor[0], 100, 0);                                  // behind the joints of the pieces
  M.flat(poly, ceil, -1, L.ceil, 150, L.lamp === 'spots' ? 0 : PAT.tiles, poly.map(st));
  for (const e of edges) if (!e.front) M.wall(e.q, e.p, least, ceil, [e.mx, e.mz], L.wall, 132, 0, chanceAt(1 + e.k));
  // a band of colour over the shelves
  if (L.band && v + 2.75 < ceil) for (const e of edges) if (!e.front && e.len > 0.5) { const on = (p) => [p[0] + e.mx * 0.012, p[1] + e.mz * 0.012]; M.wall(on(e.q), on(e.p), v + 2.3, v + 2.62, [e.mx, e.mz], L.band, 132); }
  for (const F of P.fronts) front(P, F, M, G, least, low);
  return floorEnd;
}

/** The inner side of a front: wall with the openings of the outside, their sides, posts, glass, leaves. */
function front(P, F, M, G, least, low) {
  const { L, v, ceil } = P, { thick } = F, inn = [-F.nx, -F.nz], hold = (u) => Math.min(F.u1, Math.max(F.u0, u));      // openings that reach behind the side walls get slanting sides
  const bands = F.glass.map((g) => ({ ...g, a: Math.max(g.y0, v), b: Math.min(g.y1, ceil - 0.05) })), D = F.doors;
  const xs = [...new Set([F.u0, F.u1, ...bands.flatMap((b) => [b.x0, b.x1]), ...D.flatMap((d) => [d.x0, d.x1])])].sort((a, b) => a - b).filter((x, i, A) => !i || x - A[i - 1] > 1e-4);
  const open = (x) => {                                      // [from, to] in height, one piece or none
    const b = bands.find((q) => x > q.x0 && x < q.x1), d = D.find((q) => x > q.x0 && x < q.x1), o = [];
    if (b) o.push([b.a, b.b]); if (d) o.push([least, Math.min(d.top, ceil - 0.05)]);
    if (o.length === 2 && o[0][0] <= o[1][1]) return [[least, Math.max(o[0][1], o[1][1])]];
    return o.sort((p, q) => p[0] - q[0]);
  };
  const run = [];
  for (let i = 0; i + 1 < xs.length; i++) { const o = open((xs[i] + xs[i + 1]) / 2), l = run[run.length - 1]; if (l && JSON.stringify(l.o) === JSON.stringify(o)) l.b = xs[i + 1]; else run.push({ a: xs[i], b: xs[i + 1], o }); }
  const wallIn = (a, b, y0, y1) => M.wall(F.at(hold(a), -thick), F.at(hold(b), -thick), y0, y1, inn, L.wall, 132, 0);
  run.forEach((r, i) => {
    let y = least;
    for (const [lo, hi] of r.o) {
      wallIn(r.a, r.b, y, lo); y = hi;
      const quad = [F.at(r.a, -0.02), F.at(r.b, -0.02), F.at(hold(r.b), -thick), F.at(hold(r.a), -thick)].filter((p, k, A) => Math.hypot(p[0] - A[(k + 1) % A.length][0], p[1] - A[(k + 1) % A.length][1]) > 1e-3);
      if (quad.length > 2) { if (lo > least) M.flat(quad, lo, 1, L.wall, 132); M.flat(quad, hi, -1, L.wall, 110); }
    }
    wallIn(r.a, r.b, y, ceil);
    // the side of an opening, where the next piece is closed
    const side = (x, mine, next, dir) => { for (const [lo, hi] of mine) { let parts = [[lo, hi]]; for (const [p, q] of next) parts = parts.flatMap(([s, t]) => [[s, Math.min(t, p)], [Math.max(s, q), t]].filter((k) => k[1] - k[0] > 1e-3)); for (const [s, t] of parts) M.wall(F.at(x, -0.02), F.at(hold(x), -thick), s, t, [F.dx * dir, F.dz * dir], L.wall, 120); } };
    side(r.a, r.o, i ? run[i - 1].o : [], 1); side(r.b, r.o, i + 1 < run.length ? run[i + 1].o : [], -1);
  });
  // an upright bar in the plane of the glass, seen from inside
  const bar = (a, b, y0, y1, o0, o1, faces = 'lr') => { M.wall(F.at(a, -o1), F.at(b, -o1), y0, y1, inn, FRAME, 118); if (faces.includes('l')) M.wall(F.at(a, -o0), F.at(a, -o1), y0, y1, [-F.dx, -F.dz], FRAME, 100); if (faces.includes('r')) M.wall(F.at(b, -o0), F.at(b, -o1), y0, y1, [F.dx, F.dz], FRAME, 100); };
  for (const g of bands) {
    const inBand = D.filter((d) => d.x1 > g.x0 && d.x0 < g.x1);
    if (low) M.left += (g.holes.length - 1) * 6; else for (let c = 1; c < g.holes.length; c++) {
      const a = g.holes[c - 1][1], b = g.holes[c][0], d = inBand.find((q) => b > q.x0 - 0.06 && a < q.x1 + 0.06);
      bar(a, b, d ? d.top : g.a, g.b, 0.02, 0.1);
    }
    // under and over the room: closed strips behind the glass
    const outside = (a, b, y0, y1) => M.wall(F.at(a, -0.07), F.at(b, -0.07), y0, y1, [F.nx, F.nz], '#54585b', 96);
    const cuts = [g.x0, ...inBand.flatMap((d) => [d.x0, d.x1]), g.x1];
    if (g.y0 < g.a) for (let i = 0; i < cuts.length; i += 2) outside(cuts[i], cuts[i + 1], g.y0 - 0.02, g.a);
    if (g.y1 > g.b) outside(g.x0, g.x1, g.b, g.y1 + 0.02);
    // the glass: whole pieces beside and over the doors
    const glass = (a, b, y0, y1) => { if (b - a > 0.02 && y1 - y0 > 0.02) G.wall(F.at(a, -0.05), F.at(b, -0.05), y0, y1, [F.nx, F.nz], '#cfdcde', 48, 0, 0); };
    for (let i = 0; i < cuts.length; i += 2) glass(cuts[i], cuts[i + 1], g.y0, g.y1);
    for (const d of inBand) glass(Math.max(d.x0, g.x0), Math.min(d.x1, g.x1), Math.max(d.top, g.y0), g.y1);
  }
  // what hangs before the glass outside (boards, screens, closed fields) hides the street from inside as well: its back
  for (const [x0, x1, y0, y1] of F.over) for (const g of bands) {
    const a = Math.max(x0, g.x0), b = Math.min(x1, g.x1), lo = Math.max(y0, g.a), hi = Math.min(y1, g.b);
    if (b - a > 0.1 && hi - lo > 0.1 && !D.some((d) => a < d.x1 && b > d.x0 && lo < d.top - 0.01)) M.wall(F.at(a, -0.035), F.at(b, -0.035), lo, hi, inn, '#5b5f62', 100);
  }
  for (const d of D) {
    const g = bands.find((q) => d.x > q.x0 && d.x < q.x1), top = Math.min(g ? Math.max(g.b, d.top) : d.top, ceil - 0.05);
    if (g) {
      bar(d.x0 - 0.06, d.x0, least, top, 0.02, 0.12); bar(d.x1, d.x1 + 0.06, least, top, 0.02, 0.12);
      const lintel = Math.min(top, d.top + (d.leaf ? 0.08 : 0.26)); if (lintel - d.top > 0.02) M.wall(F.at(d.x0, -0.02), F.at(d.x1, -0.02), d.top, lintel, [F.nx, F.nz], d.leaf ? FRAME : '#7f8588', 100);      // (from the street: the posts over the opening end on it)
      if (top - d.top > 0.09) { bar(d.x0, d.x1, d.top, d.top + 0.08, 0.02, 0.12, ''); M.flat([F.at(d.x0, -0.02), F.at(d.x1, -0.02), F.at(d.x1, -0.12), F.at(d.x0, -0.12)], d.top, -1, FRAME, 90); }
    }
    if (d.leaf === 0) {                                      // the box of the shutter, over the way in
      const y1 = Math.min(ceil - 0.02, d.top + 0.28), a = d.x0 - 0.05, b = d.x1 + 0.05, o0 = thick, o1 = thick + 0.2;
      M.wall(F.at(a, -o1), F.at(b, -o1), d.top, y1, inn, STEEL, 112); M.flat([F.at(a, -o0), F.at(b, -o0), F.at(b, -o1), F.at(a, -o1)], d.top, -1, STEEL, 84);
      M.wall(F.at(a, -o0), F.at(a, -o1), d.top, y1, [-F.dx, -F.dz], STEEL, 100); M.wall(F.at(b, -o0), F.at(b, -o1), d.top, y1, [F.dx, F.dz], STEEL, 100);
    }
    // a leaf: glass in a frame of four bars, over the line p → q
    const leaf = (p, q, y0, y1, n, no) => {
      const w = Math.hypot(q[0] - p[0], q[1] - p[1]), on = (s) => [p[0] + (q[0] - p[0]) * s / w, p[1] + (q[1] - p[1]) * s / w], fr = (a, b, lo, hi) => G.wall(on(a), on(b), lo, hi, n, FRAME, 255, 0, no);
      fr(0, 0.05, y0, y1); fr(w - 0.05, w, y0, y1); fr(0.05, w - 0.05, y0, y0 + 0.09); fr(0.05, w - 0.05, y1 - 0.06, y1);
      G.wall(on(0.05), on(w - 0.05), y0 + 0.09, y1 - 0.06, n, '#cfdcde', 52, 0, no);
    };
    const j = P.doors.indexOf(d), out = [F.nx, F.nz];
    if (d.leaf === 1) for (const s of [-1, 1]) {
      const m = d.x, e = d.x + s * d.w / 2;
      P.leaves.push([j, F.dx * s, F.dz * s, d.w * 0.46]);
      leaf(F.at(Math.min(m, e), -0.12), F.at(Math.max(m, e), -0.12), d.start + 0.01, d.top - 0.02, out, P.leaves.length);
    }
    if (d.leaf === 2) for (const s of d.n > 1 ? [-1, 1] : [-1]) {      // standing open at right angles, just beside the way in
      const l = Math.min(LEAF_LEN, d.w / Math.max(1, d.n)), u = d.x + s * (d.w / 2 + 0.035), p = F.at(u, -thick), q = F.at(u, -thick - l), lift = slope(d.start, v, d.run, thick + l, 0.035);
      leaf(p, q, lift + 0.02, d.top - 0.02, [F.dx * -s, F.dz * -s], 0);
      P.solids.push({ x: (p[0] + q[0]) / 2, z: (p[1] + q[1]) / 2, ux: F.nx, uz: F.nz, hl: l / 2, hw: 0.03, top: d.top, edge: F.edge.k, leaf: true, what: 'leaf' });
    }
  }
}

// ---- furniture
class Plan {
  constructor(P, M, low) {
    this.P = P; this.M = M; this.low = low; this.L = P.L; this.v = P.v; this.main = P.doors[0].F; this.no = 0;
    this.walls = P.edges.filter((e) => !e.front && e.len > 1);
    const F = this.main, dep = (e) => -(((e.p[0] + e.q[0]) / 2 - F.ax) * F.nx + ((e.p[1] + e.q[1]) / 2 - F.az) * F.nz);
    this.back = this.walls.reduce((a, b) => (!a || Math.abs(b.mx * F.nx + b.mz * F.nz) * dep(b) > Math.abs(a.mx * F.nx + a.mz * F.nz) * dep(a) ? b : a), null);
    this.side = this.walls.filter((e) => e !== this.back).sort((a, b) => b.len - a.len);
    // the ways in: nothing stands on a slope, nor just inside a door
    this.keep = P.doors.flatMap((d) => [[d.w / 2 + d.run, d.run], [d.w / 2 + BESIDE, d.F.thick + INSIDE]].map(([b, n]) => { const c = d.F.at(d.x, -n / 2); return { x: c[0], z: c[1], ux: d.F.dx, uz: d.F.dz, hl: b, hw: n / 2 }; }));
    this.glass = P.fronts.flatMap((f) => f.glass.map((g) => { const c = f.at((g.x0 + g.x1) / 2, -0.05); return { x: c[0], z: c[1], ux: f.dx, uz: f.dz, hl: (g.x1 - g.x0) / 2, hw: 0.001 }; }));
  }
  chance(k) { return chance(this.P.seed, 21, k); }
  num() { return Math.floor(chance(this.P.seed, 5, this.no++) * 97); }
  room(tris) { return this.M.tris + this.M.left + tris <= MOST; }      // (counted as in the full version, so that the low one has the same things)
  /** May a rectangle stand here? edge: the wall it stands against, -1: free. */
  fits(r, high, edge = -1) {
    const { edges } = this.P, n = edges.length, near = (k) => k === edge || (k + 1) % n === edge || (edge + 1) % n === k, R = r.hl + r.hw;
    for (const e of edges) {
      const d = e.mx * r.x + e.mz * r.z - e.c - r.hl * Math.abs(e.mx * r.ux + e.mz * r.uz) - r.hw * Math.abs(e.mz * r.ux - e.mx * r.uz);
      if (d < -0.005 || (d < AISLE - 1e-6 && (edge < 0 || !near(e.k)))) return false;
    }
    const far = (s, by) => { const dx = s.x - r.x, dz = s.z - r.z, m = R + s.hl + s.hw + by; return dx * dx + dz * dz > m * m; };
    for (const k of this.keep) if (!far(k, 0) && gap(r, k, 0) < 0) return false;
    for (const s of this.P.solids) { if (far(s, AISLE)) continue; const d = gap(r, s, AISLE); if (d < 0 || (d < AISLE - 1e-6 && !(edge >= 0 && s.edge >= 0 && !s.leaf && near(s.edge)))) return false; }
    if (high > LOW + 1e-6) for (const g of this.glass) if (!far(g, GLASS_FREE) && gap(r, g, GLASS_FREE) < GLASS_FREE) return false;
    return true;
  }
  solid(r, high, what, edge = -1) { this.P.solids.push({ ...r, top: this.v + high, edge, what }); }
  against(e, a, b, depth) { const m = (a + b) / 2, h = depth / 2; return { x: e.p[0] + e.ex * m + e.mx * h, z: e.p[1] + e.ez * m + e.mz * h, ux: e.ex, uz: e.ez, hl: (b - a) / 2, hw: h }; }
  /** Parts of a wall where something of this depth and height can stand → [[a, b], …], metres along the edge. */
  along(e, depth, high, least = 1) {
    const out = [], n = Math.floor(e.len / STEP + 1e-6), rest = e.len - n * STEP;
    let a = null;
    for (let i = 0; i <= n; i++) {
      const ok = i < n && this.fits(this.against(e, i * STEP + rest / 2, (i + 1) * STEP + rest / 2, depth), high, e.k);
      if (ok && a === null) a = i; if (!ok && a !== null) { out.push([a * STEP + rest / 2, i * STEP + rest / 2]); a = null; }
    }
    return out.map(([p, q]) => {
      for (let k = 0; k < 9 && q - p >= least; k++) { const s = this.nook(this.against(e, p, q, depth), e); if (!s) break; if (s > 0) q -= STEP; else p += STEP; }
      return [p, q];
    }).filter(([p, q]) => q - p >= least && !this.nook(this.against(e, p, q, depth), e));
  }
  /** Beside a thing at a wall: a gap somebody could get into but not walk through? → 0 none, else at which end (1, -1). */
  nook(r, e) {
    const out = (d) => d > TIGHT && d < AISLE, n = this.P.edges.length;
    for (const s of this.P.solids) if (out(gap(r, s))) return (s.x - r.x) * e.ex + (s.z - r.z) * e.ez > 0 ? 1 : -1;
    for (const [k, by] of [[(e.k + 1) % n, 1], [(e.k + n - 1) % n, -1]]) { const w = this.P.edges[k]; if (!this.P.solids.some((q) => q.edge === k && gap(r, q) <= TIGHT) && out(w.mx * r.x + w.mz * r.z - w.c - r.hl * Math.abs(w.mx * r.ux + w.mz * r.uz) - r.hw * Math.abs(w.mz * r.ux - w.mx * r.uz))) return by; }
    return 0;
  }
  /** Fills a wall with one kind of thing: draw(rectangle, length); most: metres of one piece. */
  line(what, e, depth, high, draw, { least = 1, most = 1e3, count = 1e3 } = {}) {
    let done = 0;
    if (e) for (let [a, b] of this.along(e, depth, high, least)) while (b - a >= least && done < count && this.room(12)) {
      const l = b - a > most ? (b - a < most + least ? (b - a) / 2 : most) : b - a, r = this.against(e, a, a + l, depth);
      draw(r, l); this.solid(r, high, what, e.k); a += l; done++;
    }
    return done;
  }
  /** One thing of a given length at the first place of a wall that is free, from the end that is nearer to a door (away = -1: farther). */
  one(what, list, len, depth, high, draw, away = 1) {
    const d = this.P.doors[0], [dx, dz] = d.F.at(d.x, 0); let best = null;
    for (const e of list) for (const [a, b] of this.along(e, depth, high, len)) for (let p = a; p <= b - len + 1e-6; p += STEP) {
      const r = this.against(e, p, p + len, depth), s = Math.hypot(r.x - dx, r.z - dz) * away + (p === a || p + STEP > b - len + 1e-6 ? 0 : 4);      // (rather at an end of the free part)
      if ((!best || s < best.s - 1e-6) && !this.nook(r, e)) best = { r, s, e };
    }
    if (!best) return false;
    draw(best.r, len, best.e); this.solid(best.r, high, what, best.e.k); return true;
  }
  /** Extent of the polygon along the main front (u) and behind it (n). */
  extent() { const F = this.main; let a = Infinity, b = -Infinity, c = Infinity, d = -Infinity; for (const p of this.P.poly) { const u = (p[0] - F.ax) * F.dx + (p[1] - F.az) * F.dz, n = -((p[0] - F.ax) * F.nx + (p[1] - F.az) * F.nz); a = Math.min(a, u); b = Math.max(b, u); c = Math.min(c, n); d = Math.max(d, n); } return [a, b, c, d]; }
  free(u, n, l, w, turn) { const F = this.main, c = F.at(u, -n); return turn ? { x: c[0], z: c[1], ux: -F.nx, uz: -F.nz, hl: l / 2, hw: w / 2 } : { x: c[0], z: c[1], ux: F.dx, uz: F.dz, hl: l / 2, hw: w / 2 }; }
  /** Rows into the depth of the room: as many side by side as give the most length. */
  rows(what, w, high, most, draw, least = 1.25) {
    const [u0, u1, n0, n1] = this.extent(), N = Math.floor((n1 - n0) / STEP), seen = new Map();
    const row = (u) => { const key = Math.round(u * 20); if (!seen.has(key)) { const out = []; let a = null; for (let i = 0; i <= N; i++) { const n = n0 + i * STEP, ok = i < N && this.fits(this.free(u, n + STEP / 2, STEP, w, true), high); if (ok && a === null) a = n; if (!ok && a !== null) { if (n - a >= least) out.push([a, n]); a = null; } } seen.set(key, out); } return seen.get(key); };
    let best = null;
    for (let k = Math.max(1, Math.floor((u1 - u0 + 0.5) / (w + AISLE))); k > 0; k--) for (const by of [0, -0.5, 0.5]) {
      for (const pitch of [w + AISLE, (u1 - u0) / k]) {
        if (pitch < w + AISLE) continue;
        const us = Array.from({ length: k }, (_, i) => (u0 + u1) / 2 + by + (i - (k - 1) / 2) * pitch), sum = us.reduce((s, u) => s + row(u).reduce((q, [a, b]) => q + b - a, 0), 0) - Math.abs(by) * 0.1 + pitch * 0.01;
        if (!best || sum > best.sum + 1e-6) best = { sum, us };
      }
    }
    let done = 0;
    if (best) for (const u of best.us) for (let [a, b] of row(u)) while (b - a >= least && this.room(12)) {
      const l = b - a > most ? (b - a < most + AISLE + least ? Math.max(least, (b - a - AISLE) / 2) : most) : b - a, r = this.free(u, a + l / 2, l, w, true);
      if (this.fits(r, high)) { draw(r, l); this.solid(r, high, what); done++; } a += l + AISLE;
    }
    return done;
  }
  /** Things of one size on a regular grid, as many as go in (at most `most`), nearest to the middle of the room first. */
  grid(what, l, w, high, most, draw, { turn = false, air = 0, near = null, cost = 20 } = {}) {
    const [u0, u1, n0, n1] = this.extent(), pu = (turn ? w : l) + AISLE + air, pn = (turn ? l : w) + AISLE + air; let best = [];
    for (let a = 0; a < 4; a++) for (let b = 0; b < 4; b++) {
      const out = [];
      for (let u = u0 + a / 4 * pu; u < u1; u += pu) for (let n = n0 + b / 4 * pn; n < n1; n += pn) { const r = this.free(u, n, l, w, turn); if (this.fits(r, high)) out.push([r, u, n]); }
      if (out.length > best.length) best = out;
    }
    const cu = near ? near[0] : (u0 + u1) / 2, cn = near ? near[1] : (n0 + n1) / 2;
    if (best.length > most) best = best.sort((p, q) => Math.hypot(p[1] - cu, p[2] - cn) - Math.hypot(q[1] - cu, q[2] - cn)).slice(0, most);
    let done = 0;
    for (const [r] of best) { if (!this.room(cost)) break; draw(r, done); this.solid(r, high, what); done++; }
    return done;
  }
  // ---- drawing. A box over a rectangle, from y0 to y1 over the floor; its front is the side (-uz, ux), towards the room for things at a wall
  box(r, y0, y1, c, { p = 0, top = c, tp = 0, a = 128, sides: S = 'fblr', cap = true, under = false, t = 0, fine = false } = {}) {
    if (fine && this.low) { this.no++; this.M.left += (S.length + (cap ? 1 : 0) + (under ? 1 : 0)) * 2; return; }
    const [A, B, C, D] = corners(r), M = this.M, n = this.num(), lo = this.v + y0, hi = this.v + y1, w = [-r.uz, r.ux];
    if (S.includes('b')) M.wall(B, A, lo, hi, [-w[0], -w[1]], c, a, p, n);
    if (S.includes('f')) M.wall(D, C, lo, hi, w, c, a, p, n);
    if (S.includes('l')) M.wall(A, D, lo, hi, [-r.ux, -r.uz], c, a, t || p, n);
    if (S.includes('r')) M.wall(C, B, lo, hi, [r.ux, r.uz], c, a, t || p, n);
    if (cap) M.flat([A, B, C, D], hi, 1, top, a, tp, [[0, 0], [2 * r.hl, 0], [2 * r.hl, 2 * r.hw], [0, 2 * r.hw]], n);
    if (under) M.flat([A, B, C, D], lo, -1, c, a * 0.6 | 0);
  }
  /** A smaller rectangle in one: from its middle, metres along and across (to the front). */
  part(r, s, t, l, w) { return { x: r.x + r.ux * s - r.uz * t, z: r.z + r.uz * s + r.ux * t, ux: r.ux, uz: r.uz, hl: l / 2, hw: w / 2 }; }
  /** Goods on boards against a wall. */
  shelf(high, pat, c, base = this.L.wood) { return (r) => { this.box(r, 0, high, c, { p: pat, top: base, t: PAT.plain, sides: 'f' }); this.box(r, 0, high, base, { sides: 'lr', cap: false }); }; }
  table(r, high, top, leg) { this.box(r, high - 0.05, high, top, {}); this.box(this.part(r, 0, 0, Math.min(0.5, r.hl), Math.min(0.12, r.hw)), 0, high - 0.05, leg, { cap: false, fine: true }); }
  seat(r, back, c) { this.box(r, 0, 0.45, c); if (back) { const b = this.part(r, 0, back * (r.hw - 0.03), 2 * r.hl, 0.06); this.box(b, 0.45, 0.82, c, { sides: 'fb', fine: true }); } }
  /** Till: counter with a staff side and shelves behind it where there is room, else a counter at the wall. */
  till(list = [...this.side, this.back].filter(Boolean), len = 1.75) {
    const { L } = this, desk = (r, c, d) => { const k = this.part(r, 0, r.hw - d / 2, 2 * r.hl, d); this.box(k, 0, 0.92, c, { top: L.wood }); this.box(this.part(k, 0.2, -0.05, 0.4, 0.3), 0.92, 1.2, '#4a4e52', { fine: true }); };
    const [u0, u1] = this.extent(), slim = Math.min(u1 - u0, area2(this.P.poly) / 2 / Math.max(this.back ? this.back.len : 1, u1 - u0)) < 6;      // a narrow room keeps its way instead of a staff side
    if (!slim && this.one('till', list, len, 1.45, 1.2, (r) => {
      this.box(this.part(r, 0, -r.hw + 0.17, 2 * r.hl, 0.34), 0, 2, L.goods, { p: PAT.shelves, sides: 'flr' }); desk(r, L.dark, 0.5);
      for (const s of [-1, 1]) this.box(this.part(r, s * (r.hl - 0.02), -0.08, 0.04, 0.62), 0, 0.9, L.wood, { sides: 'lr', fine: true });      // little gates: the staff side is closed
    })) return true;
    return this.one('till', list, Math.min(len, 1.5), 0.55, 1.2, (r) => desk(r, L.dark, 0.55));
  }
  pictures(e, n, y = 1.0, h = 1.1, w = 1.0, rim = this.L.goods) { for (let i = 0; e && i < n && this.room(2); i++) { const s = e.len * (i + 0.5) / n, a = s - w / 2, b = s + w / 2; if (a < 0.1 || b > e.len - 0.1) continue; const at = (t) => [e.p[0] + e.ex * t + e.mx * 0.02, e.p[1] + e.ez * t + e.mz * 0.02]; const [p, q] = [at(b), at(a)], [y0, y1] = [this.v + y, this.v + y + h]; this.M.add([[p[0], y0, p[1]], [q[0], y0, q[1]], [q[0], y1, q[1]], [p[0], y1, p[1]]], [e.mx, 0, e.mz], rim, 140, PAT.pictures, [[0, 0], [1.6, 0], [1.6, 1], [0, 1]], this.num()); } }
  /** Lamps in the ceiling on a regular grid. */
  lamps() {
    const kind = this.L.lamp, [u0, u1, n0, n1] = this.extent(), F = this.main, y = this.P.ceil - 0.012, size = kind === 'tubes' ? [0.16, 1.3] : kind === 'panels' ? [0.6, 0.6] : [0.18, 0.18];
    const area = area2(this.P.poly) / 2, want = Math.min(this.low ? 6 : 14, Math.max(3, Math.round(area / (kind === 'spots' ? 6 : 8)))), p = Math.sqrt(area / want), nu = Math.max(1, Math.round((u1 - u0) / p)), nn = Math.max(1, Math.round((n1 - n0) / p)), out = [];
    for (let i = 0; i < nu; i++) for (let j = 0; j < nn; j++) {
      const u = u0 + (u1 - u0) * (i + 0.5) / nu, n = n0 + (n1 - n0) * (j + 0.5) / nn, c = F.at(u, -n), q = corners({ x: c[0], z: c[1], ux: F.dx, uz: F.dz, hl: size[0] / 2, hw: size[1] / 2 });
      if (q.some(([x, z]) => this.P.edges.some((e) => e.mx * x + e.mz * z - e.c < 0.2))) continue;
      this.M.flat(q, y, -1, LIT[kind], 255, PAT.lamp);
      out.push([c[0], y - 0.3, c[1]]);
    }
    const step = Math.max(1, out.length / 6), few = []; for (let i = 0; i < out.length && few.length < 6; i += step) few.push(out[Math.floor(i)]);
    for (const q of few) this.P.lamps.push(...q, kind === 'spots' ? 0.8 : 1);
  }
}

const KIND = {
  drugstore(p) {
    const { L } = p; p.till();
    for (const e of [...p.side, p.back]) p.line('shelf', e, 0.45, 2.1, p.shelf(2.1, PAT.shelves, L.goods), { most: 6 });
    p.rows('gondola', 0.9, 1.5, 4, (r) => p.box(r, 0, 1.5, L.goods, { p: PAT.shelves, top: L.wood }));
    for (const F of p.P.fronts) p.line('bins', F.edge, 0.6, 0.8, (r) => p.box(r, 0, 0.8, L.goods, { p: PAT.shelves, top: L.goods, tp: PAT.bottles, sides: 'flrb' }), { least: 0.75, most: 1.5, count: 4 });
  },
  books(p) {
    const { L } = p; p.till();
    for (const e of [...p.side, p.back]) p.line('books', e, 0.35, 2.2, p.shelf(2.2, PAT.books, L.goods), { most: 5 });
    for (const F of p.P.fronts) p.line('rack', F.edge, 0.4, 0.88, (r) => p.box(r, 0, 0.88, L.goods, { p: PAT.books, top: L.wood, sides: 'flrb' }), { least: 0.75, most: 3, count: 3 });
    const stack = (r) => { p.box(r, 0, 0.74, L.wood, { top: L.wood }); for (let i = 0; i < 6; i++) p.box(p.part(r, (i % 3 - 1) * r.hl * 0.62, (i < 3 ? -0.5 : 0.5) * r.hw, 0.32, 0.24), 0.74, 0.8 + 0.1 * p.chance(i + p.no), L.goods, { p: PAT.plain, top: ['#b9483f', '#e6dcc4', '#3f6f8f', '#d9b04a', '#5d7d56', '#c9c4bb'][(i + p.no) % 6], fine: true }); };
    if (!p.rows('table', 1.0, 0.9, 2, stack)) p.grid('table', 0.9, 0.9, 0.9, 2, stack);
  },
  cafe(p) {
    const { L } = p, big = area2(p.P.poly) / 2 > 60;
    // the bar: work top with a machine at the wall, 1.2 m for the staff, counter with a glass case; open at one end
    const bar = (list) => p.one('bar', list, big ? 4.5 : 3, 2.4, 1.3, (r) => {
      const b = p.part(r, 0, -r.hw + 0.3, 2 * r.hl, 0.6), c = p.part(r, 0, r.hw - 0.35, 2 * r.hl, 0.7);
      p.box(b, 0, 0.92, L.dark, { top: STEEL, sides: 'flr' }); p.box(p.part(b, -r.hl * 0.5, 0, 0.8, 0.45), 0.92, 1.4, STEEL, { fine: true });
      p.box(p.part(b, 0, -0.2, 2 * r.hl, 0.2), 1.6, 2.0, L.goods, { p: PAT.bottles, top: L.wood, under: true });
      p.box(c, 0, 0.95, L.wood, { top: '#cfc6b8' });
      p.box(p.part(c, r.hl * 0.45, 0, r.hl * 0.8, 0.6), 0.95, 1.35, L.goods, { p: PAT.cakes, top: '#cfd8da' });
      p.box(p.part(c, -r.hl * 0.55, 0, 0.35, 0.3), 0.95, 1.2, L.dark, { fine: true });
      for (const s of [-1, 1]) p.box(p.part(r, s * (r.hl - 0.03), 0, 0.06, 1.1), 0, 0.95, L.wood, { sides: 'lr', fine: true });
      { const e = p.part(r, 0, -r.hw + 0.02, 2.4, 0.02); p.box(e, 2.15, Math.min(2.75, p.P.h - 0.1), '#2e2b29', { p: PAT.pictures, sides: 'f', cap: false }); }      // the board over the bar: fields of colour, no letters
    });
    if (!bar(p.back ? [p.back] : [])) bar(p.side);
    // a bench along a wall with tables and a chair to each, one closed row
    const bench = (r, l) => {
      p.box(p.part(r, 0, -r.hw + 0.25, l, 0.5), 0, 0.45, L.dark, { sides: 'flr' }); p.box(p.part(r, 0, -r.hw + 0.05, l, 0.1), 0.45, 0.95, L.dark, { sides: 'flr' });
      const n = Math.max(1, Math.floor(l / 1.15)); for (let i = 0; i < n && p.room(40); i++) { const s = (i + 0.5) / n * l - l / 2; p.table(p.part(r, s, -r.hw + 0.86, 0.65, 0.6), 0.72, L.wood, '#3b3b3b'); p.seat(p.part(r, s, r.hw - 0.23, 0.42, 0.42), 1, L.goods); }
    };
    const e = p.side.find((q) => p.along(q, 1.65, 0.95, 2.3).length); if (e) p.line('bench', e, 1.65, 0.95, bench, { least: 2.3, most: 4.6, count: 1 });
    // a high table at the glass
    const bay = (r, l) => { p.box(p.part(r, 0, -r.hw + 0.2, l, 0.4), 0.84, 0.9, L.wood, { under: false }); p.box(p.part(r, 0, -r.hw + 0.06, l, 0.06), 0, 0.84, L.dark, { sides: 'fb', cap: false }); for (let s = -l / 2 + 0.4; s < l / 2 - 0.2 && p.room(30); s += 0.75) p.box(p.part(r, s, r.hw - 0.18, 0.34, 0.34), 0, 0.65, L.dark, { top: L.goods, fine: true }); };
    for (const F of p.P.fronts) p.line('high table', F.edge, 0.85, 0.9, bay, { least: 1.25, most: 3, count: 2 });
    const set = (r) => { p.table(p.part(r, 0, 0, 0.7, 0.7), 0.72, L.wood, '#3b3b3b'); for (const s of [-1, 1]) { const q = p.part(r, s * (r.hl - 0.21), 0, 0.42, 0.42); p.seat({ ...q, ux: -q.uz * s, uz: q.ux * s }, -1, L.dark); } };
    p.grid('set', 1.7, 0.7, 0.85, 9, set, { cost: 54 });
  },
  restaurant(p) {
    const { L } = p;
    p.one('desk', [p.back, ...p.side].filter(Boolean), 1.5, 0.6, 1.2, (r) => { p.box(r, 0, 0.95, L.wood, { top: L.dark, sides: 'flr' }); p.box(p.part(r, 0.3, 0, 0.4, 0.3), 0.95, 1.2, '#4a4e52'); });
    // tables end on to the wall, plate let in, two stools on each side: one closed row
    const booth = (r, l) => { const n = Math.max(1, Math.floor((l + 0.05) / 1.6)), w = l / n; for (let i = 0; i < n && p.room(70); i++) {
      const s = (i + 0.5) * w - l / 2; p.table(p.part(r, s, 0, 0.7, 2 * r.hw - 0.04), 0.7, L.wood, L.dark); p.box(p.part(r, s, 0, 0.42, 0.72), 0.7, 0.715, L.dark, { fine: true });
      if (p.low) for (const a of [-1, 1]) { p.box(p.part(r, s + a * 0.55, 0, 0.3, 0.95), 0, 0.42, L.goods, { top: L.dark }); p.M.left += 10; }
      else for (const a of [-1, 1]) for (const b of [-1, 1]) p.box(p.part(r, s + a * 0.55, b * 0.3, 0.32, 0.32), 0, 0.42, L.goods, { top: L.dark, sides: 'fblr' });
    } };
    const [a, b] = p.side; p.line('booth', a, 1.2, 0.72, booth, { least: 1.6, most: 6.6 });
    if (b) { p.line('booth', b, 1.2, 0.72, booth, { least: 1.6, most: 6.6 }); p.pictures(b, 5, 1.2, 0.7, 0.9); }
    p.grid('booth', 1.6, 1.2, 0.72, 4, (r) => booth(r, 1.6));
  },
  cosmetics(p) {
    // (two sets of colours, so that two such shops are not the same one)
    const { L } = p, [ware, C] = [['#f0d48c', ['#e2b03c', '#7f6aa8', '#f1ead2', '#c8643c', '#8fa65c']], ['#cfe3dc', ['#e07fa6', '#6fb7c9', '#f0d24e', '#8cc46f', '#b58ad0', '#f4efe6']]][p.P.seed & 1]; p.till();
    for (const e of [...p.side, p.back]) p.line('shelf', e, 0.4, 1.8, (r) => { p.shelf(1.8, PAT.bottles, ware)(r); const m = p.part(r, 0, -r.hw + 0.02, Math.min(1.2, 1.4 * r.hl), 0.02); p.box(m, 1.85, Math.min(2.5, p.P.h - 0.2), '#c3d0d4', { sides: 'f', cap: false, fine: true }); }, { most: 3.5 });
    for (const F of p.P.fronts) p.line('bins', F.edge, 0.4, 0.85, (r) => p.box(r, 0, 0.85, ware, { p: PAT.bottles, top: L.wood }), { least: 1, most: 2, count: 3 });
    // the islands: soap and jars in small heaps of one colour each
    const island = (r) => {
      p.box(r, 0, 0.88, L.wood, { p: PAT.bottles, top: '#efe8da' });
      for (let i = 0; i < 6; i++) if (p.room(10)) p.box(p.part(r, ((i % 3) - 1) * r.hl * 0.6, (i < 3 ? -0.5 : 0.5) * r.hw, r.hl * 0.44, r.hw * 0.62), 0.88, 0.96 + 0.16 * p.chance(i + p.no), C[(i * 2 + p.no) % C.length], { fine: i > 0 });
    };
    p.rows('island', 1.0, 1.2, 2.2, island);
  },
  // fruit and presents on low tables, a cool case along a wall
  fruit(p) {
    const { L } = p, C = ['#d8452e', '#efa12c', '#f0d24a', '#8fb648', '#e8708a', '#7c3f63']; p.till();
    p.line('case', p.side[0] || p.back, 0.7, 1.3, (r) => { p.box(r, 0, 1.3, L.goods, { p: PAT.shelves, top: '#dfe5e4', sides: 'flr' }); }, { least: 1.5, most: 3, count: 1 });
    for (const e of [...p.side.slice(1), p.back]) p.line('shelf', e, 0.4, 1.7, p.shelf(1.7, PAT.shelves, L.goods), { least: 1, most: 3 });
    const heaps = (r) => {
      p.box(r, 0, 0.7, L.wood, { top: L.dark });
      for (let i = 0; i < 6; i++) if (p.room(10)) p.box(p.part(r, ((i % 3) - 1) * r.hl * 0.64, (i < 3 ? -0.5 : 0.5) * r.hw, r.hl * 0.56, r.hw * 0.8), 0.7, 0.8 + 0.1 * p.chance(i + p.no), C[(i + p.no) % C.length], { fine: i > 0 });
    };
    p.grid('table', 1.6, 1.1, 0.85, 8, heaps, { cost: 70 });
  },
  fashion(p) {
    const { L } = p; p.till(p.side.length ? [...p.side, p.back] : [p.back]);
    // cubicles with a curtain
    p.one('cubicles', [p.back], 3.6, 1.2, 2.2, (r) => { p.box(r, 0, 2.2, L.wall, { top: L.wood }); for (let i = -1; i <= 1; i++) p.box(p.part(r, i * 1.2, r.hw + 0.02, 0.9, 0.02), 0.1, 2.0, L.dark, { p: PAT.cloth, sides: 'f', cap: false }); });
    const rail = (high) => (r) => { p.box(p.part(r, 0, 0, 2 * r.hl - 0.1, 2 * r.hw - 0.1), high - 1.05, high - 0.08, L.goods, { p: PAT.cloth, under: false }); p.box(p.part(r, 0, 0, 2 * r.hl, 0.04), high - 0.05, high, STEEL, { sides: 'fb' }); for (const s of [-1, 1]) p.box(p.part(r, s * (r.hl - 0.02), 0, 0.04, 0.04), 0, high, STEEL, { cap: false, fine: true }); };
    for (const e of [p.back, ...p.side]) p.line('rail', e, 0.5, 1.9, (r) => { p.box(r, 0, 0.12, L.wood, { sides: 'flr', fine: true }); p.box(r, 0.55, 1.75, L.goods, { p: PAT.cloth, sides: 'flr' }); p.box(r, 1.86, 1.9, L.wood, { sides: 'flr' }); }, { most: 3 });
    // two figures behind the glass, plain boxes
    let k = 0; for (const F of p.P.fronts) for (const t of [0.3, 0.45, 0.6, 0.75, 0.9]) { if (k > 1) break; const u = F.u0 + (F.u1 - F.u0) * t, c = F.at(u, -(F.thick + AISLE + 0.36)), r = { x: c[0], z: c[1], ux: F.dx, uz: F.dz, hl: 0.35, hw: 0.35 }; if (!p.fits(r, 1.9) || !p.room(30)) continue; p.box(r, 0, 0.15, L.wood, {}); p.box(p.part(r, 0, 0, 0.3, 0.2), 0.15, 0.95, L.dark, { cap: false }); p.box(p.part(r, 0, 0, 0.42, 0.24), 0.95, 1.6, ['#7a8896', '#b08d7a'][k], {}); p.box(p.part(r, 0, 0, 0.16, 0.18), 1.62, 1.88, '#d8d4cc', {}); p.solid(r, 1.9, 'figure'); k++; }
    p.grid('rail', 1.6, 0.6, 1.4, 5, (r, i) => (i % 2 ? (p.box(r, 0, 0.75, L.wood, {}), [-0.45, 0, 0.45].forEach((s, j) => p.box(p.part(r, s, 0, 0.34, 0.4), 0.75, 0.87, ['#8c97a6', '#c9b9a2', '#6f6a76'][j], { fine: true }))) : rail(1.4)(r)), { air: 0.3 });
  },
  cake(p) {
    const { L, main: F } = p, [u0, u1] = p.extent();
    p.line('worktop', p.back, 0.6, 0.92, (r) => { p.box(r, 0, 0.92, L.wood, { top: STEEL, sides: 'flr' }); const b = p.part(r, 0, -r.hw + 0.02, 2 * r.hl, 0.02); p.box(b, 1.3, 2.1, L.goods, { p: PAT.shelves, sides: 'f', cap: false }); });
    // the glass case: from one side wall across the room, a way round it at the other
    const e = p.side.find((q) => q.mx * F.dx + q.mz * F.dz > 0.9) || p.side[0];
    for (let l = Math.min(4.6, u1 - u0 - AISLE); e && l >= 1.4; l -= 0.2) if (p.one('case', [e], 0.85, l, 1.25, (r) => {        // (its length is what the wall calls depth)
      p.box(r, 0, 0.35, L.dark, { cap: false }); p.box(r, 0.35, 1.25, L.goods, { p: PAT.cakes, top: '#d5dee0' });
      p.box(p.part(r, 0, r.hw - 0.35, 0.36, 0.4), 1.25, 1.5, '#4a4e52', {});
    })) break;
    p.pictures(p.side.find((q) => q !== e), 2, 1.1, 1.0, 1.2);
  },
  toys(p) {
    const { L } = p; p.till([...p.side, p.back].filter(Boolean), 1.25);
    for (const e of [...p.side, p.back]) p.line('shelf', e, 0.4, 2.0, p.shelf(2.0, PAT.shelves, L.goods), { least: 0.75, most: 3 });
    for (const F of p.P.fronts) p.line('bins', F.edge, 0.4, 0.8, (r) => { p.box(r, 0, 0.8, L.goods, { p: PAT.shelves, top: L.wood }); }, { least: 0.75, most: 1.5 });
    const island = (r) => { p.box(r, 0, 0.6, L.wood, {}); for (const [i, c] of ['#e0705f', '#5aa0c8', '#e8bf4a', '#7fb27a'].entries()) p.box(p.part(r, (i % 2 ? 0.25 : -0.25) * 2 * r.hl, (i < 2 ? 0.25 : -0.25) * 2 * r.hw, 0.22, 0.22), 0.6, 0.78 + 0.12 * p.chance(i), c, { fine: true }); };
    if (!p.grid('island', 0.8, 0.8, 0.9, 2, island)) p.grid('island', 0.6, 0.6, 0.9, 1, island);
  },
  lobby(p) {
    const { L, main: F } = p, [u0, u1, , n1] = p.extent();
    // escalator up along a side wall, its foot closed by a belt
    const up = Math.min(9, Math.floor((n1 - 3.4) * 4) / 4), w = 1.5, e = p.side[0];
    if (e) p.one('escalator', [e], up, w, 3, (r) => {
      const inner = r.ux * -F.nx + r.uz * -F.nz > 0 ? 1 : -1, y = (s) => (s * inner + r.hl - 1) / (2 * r.hl - 1) * Math.min(p.P.h - 1.0, (2 * r.hl - 1) * 0.55), M = p.M, v = p.v, W = [-r.uz, r.ux];
      const at = (s, t) => { const q = p.part(r, s, t, 0, 0); return [q.x, q.z]; }, s0 = inner * -(r.hl - 1), s1 = inner * r.hl, pt = (s, t, h) => { const q = at(s, t); return [q[0], v + h, q[1]]; }, n = p.num();
      M.add([pt(s0, -w / 2 + 0.2, 0.02), pt(s0, w / 2 - 0.2, 0.02), pt(s1, w / 2 - 0.2, y(s1)), pt(s1, -w / 2 + 0.2, y(s1))], [0, 1, 0], STEEL, 128, PAT.steps, [[0, 0], [w - 0.4, 0], [w - 0.4, 2 * r.hl], [0, 2 * r.hl]], n);
      for (const t of [w / 2, w / 2 - 0.2, -w / 2 + 0.2]) for (const d of t === w / 2 ? [1] : t > 0 ? [-1] : [1]) M.add([pt(s0, t, 0), pt(s1, t, 0), pt(s1, t, y(s1) + 0.95), pt(s0, t, 0.95)], [W[0] * d, 0, W[1] * d], t === w / 2 ? L.wall : '#8f979b', 122, 0, null, n);
      M.add([pt(s0, w / 2, 0.95), pt(s0, w / 2 - 0.2, 0.95), pt(s1, w / 2 - 0.2, y(s1) + 0.95), pt(s1, w / 2, y(s1) + 0.95)], [0, 1, 0], L.dark, 110, 0, null, n);
      M.wall(at(s0, w / 2), at(s0, w / 2 - 0.2), v, v + 0.95, [-r.ux * inner, -r.uz * inner], L.dark, 110);
      for (const t of [-0.62, 0.62]) p.box(p.part(r, inner * -(r.hl - 0.15), t, 0.07, 0.07), 0, 1, L.dark, {});
      p.box(p.part(r, inner * -(r.hl - 0.15), 0, 0.02, 1.2), 0.82, 0.9, '#a03b3b', { sides: 'lr', cap: false });
      M.wall(at(inner * (r.hl - 0.02), -w / 2 + 0.2), at(inner * (r.hl - 0.02), w / 2 - 0.2), v + y(s1), Math.min(v + y(s1) + 2.2, p.P.ceil - 0.02), [-r.ux * inner, -r.uz * inner], '#2f3234', 110);      // the dark way through at its head
    }, -1);
    // lifts, shut
    p.one('lifts', [p.back], 4.4, 0.35, 2.6, (r) => { p.box(r, 0, 2.7, L.wall, { top: L.wall, sides: 'flr' }); for (const s of [-1.35, 1.35]) { p.box(p.part(r, s, r.hw + 0.015, 1.3, 0.02), 0, 2.15, STEEL, { sides: 'f', cap: false }); p.box(p.part(r, s, r.hw + 0.03, 0.02, 0.02), 0, 2.15, L.dark, { sides: 'f', cap: false }); } p.box(p.part(r, 0, r.hw + 0.015, 0.16, 0.02), 1.0, 1.25, L.dark, { sides: 'f', cap: false }); });
    if (n1 > 10) for (const t of [0.3, 0.7]) { const r = p.free(u0 + (u1 - u0) * t, n1 * 0.52, 0.7, 0.7); if (p.fits(r, p.P.h)) { p.box(r, 0, p.P.h, L.wall, { cap: false }); p.solid(r, p.P.h, 'column'); } }
    p.grid('desk', 2.2, 0.8, 1.1, 1, (r) => { p.box(r, 0, 1.05, L.wood, { top: '#e8e4da' }); p.box(p.part(r, 0.5, 0, 0.5, 0.06), 1.05, 1.4, '#3f4347', { sides: 'fb' }); }, { near: [(u0 + u1) / 2, n1 * 0.4] });
    p.grid('seat', 1.9, 0.55, 0.6, 2, (r) => p.box(r, 0, 0.45, L.wood, { top: L.dark }), { near: [u0 + (u1 - u0) * 0.75, n1 * 0.7] });
    p.pictures(p.side[1], 3, 1.0, 1.8, 1.3); p.pictures(p.back, 5, 2.95, 1.2, 1.6);
  },
  event(p) {
    const { L } = p, [u0, u1, n0, n1] = p.extent(), wide = (e) => { p.line('books', e, 0.35, 2.2, p.shelf(2.2, PAT.books, L.goods, L.dark), { most: 5, count: 4 }); };
    p.till(p.walls, 1.75); if (p.back) wide(p.back); for (const e of p.side) wide(e);
    for (const e of p.walls) p.pictures(e, Math.max(1, Math.floor(e.len / 4.4)), 2.6, 1.9, 3, L.dark);
    // partition walls with fields of colour, plinths between them, the middle free
    p.grid('partition', 3.2, 0.14, 2.4, 3, (r) => p.box(r, 0, 2.4, L.goods, { p: PAT.pictures, top: L.dark, t: PAT.plain }), { near: [u0 + (u1 - u0) * 0.35, n0 + (n1 - n0) * 0.6], air: 1.2 });
    p.grid('plinth', 0.7, 0.7, 1.35, 8, (r, i) => { p.box(r, 0, 0.9, L.wood, {}); p.box(p.part(r, 0, 0, 0.3, 0.3), 0.9, 1.15 + 0.2 * p.chance(40 + i), ['#c8664d', '#4f86a8', '#d8b04c', '#6f9a6a'][i % 4], { fine: true }); }, { air: 0.6 });
    // a belt in front of the first wall
    p.grid('belt', 2, 0.1, 1, 1, (r) => { for (const s of [-1, 1]) p.box(p.part(r, s * 0.95, 0, 0.07, 0.07), 0, 1, '#2a2b2d', {}); p.box(p.part(r, 0, 0, 1.85, 0.02), 0.85, 0.92, '#a03b3b', { sides: 'fb', cap: false }); });
  },
  department(p) {
    const { L } = p, [u0, u1, , n1] = p.extent(); p.till();
    for (const e of [p.back, ...p.side]) p.line('shelf', e, 0.45, 1.9, p.shelf(1.9, PAT.bottles, L.goods), { most: 5 });
    for (const t of [0.25, 0.75]) for (const s of [0.4, 0.8]) { const r = p.free(u0 + (u1 - u0) * t, n1 * s, 0.8, 0.8); if (p.fits(r, p.P.h)) { p.box(r, 0, p.P.h, L.wall, { cap: false }); p.solid(r, p.P.h, 'column'); } }
    p.grid('island', 2.6, 1.6, 1.1, 10, (r) => { p.box(r, 0, 1.05, L.goods, { p: PAT.bottles, top: '#efe8da' }); p.box(p.part(r, 0, 0, 1.6, 0.6), 1.05, 1.45, L.goods, { p: PAT.bottles, top: L.wood, fine: true }); });
  },
};

// ---- the answers
/** The rooms of these records (js/densemake.js: open) → [room, …], see the contract; a room that cannot be made is left out and named in `out.errors`. names: with what each solid is, for the pictures. */
export function rooms(recs, low = false, names = false) {
  const out = []; out.errors = [];
  let bit = 0;
  recs.forEach((rec, k) => (rec.units || []).forEach((U, i) => {
    const b = bit++;
    try { const R = make(rec, k, i, low, names); R.bit = b; out.push(R); } catch (err) { out.errors.push(`${(U && U.id) || rec.id + ' ' + i}: ${err.message}`); }
  }));
  return out;
}
/** One room: the unit number i of the record number k. */
export function room(rec, k, i, low = false) { try { return make(rec, k, i, low); } catch { return null; } }

// Soft shadows where something stands on the floor, and along the walls: dark pieces in the pane mesh that fade out (js/denseroom.js knows them by looking up or down).
const SOFT = 0.32, STANDS = new Set(['set', 'high table', 'bench', 'booth', 'seat', 'rail', 'belt', 'figure']);      // (these are open underneath)
function shadows(P, G) {
  const lay = (Q, y, up, dark, far) => { const q = area2(Q) < 0 ? Q.slice().reverse() : Q, m = meet(q, P.poly); if (!m || m.length < 3 || Math.abs(area2(m)) < 4e-3) return; const k = G.col.length; G.flat(m, y, up, '#000000', 0); m.forEach((p, i) => { G.col[k + i * 4 + 3] = Math.round(255 * dark * Math.max(0, 1 - far(p))); }); };
  for (const s of P.solids) {
    if (s.what === 'leaf') continue;
    const at = (a, b) => [s.x + s.ux * a - s.uz * b, s.z + s.uz * a + s.ux * b], h = s.hl, w = s.hw, H = h + SOFT, W = w + SOFT;
    const far = (p) => { const dx = p[0] - s.x, dz = p[1] - s.z; return Math.max(Math.abs(dx * s.ux + dz * s.uz) - h, Math.abs(dz * s.ux - dx * s.uz) - w, 0) / SOFT; };
    if (STANDS.has(s.what)) lay([at(-h, -w), at(h, -w), at(h, w), at(-h, w)], P.v + 0.012, 1, 0.34, far);
    for (const q of [[[-h, -w], [h, -w], [H, -W], [-H, -W]], [[h, -w], [h, w], [H, W], [H, -W]], [[h, w], [-h, w], [-H, W], [H, W]], [[-h, w], [-h, -w], [-H, -W], [-H, W]]]) lay(q.map(([a, b]) => at(a, b)), P.v + 0.012, 1, STANDS.has(s.what) ? 0.34 : 0.5, far);
  }
  for (const e of P.edges) {
    if (e.front || e.len < 0.5) continue;
    for (const [y, up, dark, wide] of [[P.v + 0.008, 1, 0.3, 0.55], [P.ceil - 0.006, -1, 0.26, 0.9]]) { const o = (p) => [p[0] + e.mx * wide, p[1] + e.mz * wide]; lay([e.p, e.q, o(e.q), o(e.p)], y, up, dark, (p) => Math.abs(e.mx * p[0] + e.mz * p[1] - e.c) / wide); }
  }
}

function make(rec, k, i, low, names) {
  const P = place(rec, i), { U, doors } = P, M = new Mesh(false), G = new Mesh(true), D = new Mesh(true);
  P.solids = []; P.leaves = []; P.lamps = [];
  const floorEnd = shell(P, M, G, low), shellEnd = M.pos.length / 3, p = new Plan(P, M, low);
  KIND[U.k](p);
  const high = M.pos.length / 3;
  p.lamps();
  shadows(P, D); D.join(G);                                // (first the shadows: glass lies over them)
  const all = [...P.poly, ...doors.flatMap((d) => [d.F.at(d.x0, 0), d.F.at(d.x1, 0)])], xs = all.map((q) => q[0]), zs = all.map((q) => q[1]);
  return {
    rec: k, unit: i, bit: i, id: U.id, name: U.n || null, kind: U.k, seed: P.seed, poly: Float32Array.from(P.poly.flat()), v: P.v, h: P.h,
    box: Float32Array.from([Math.min(...xs), Math.min(...zs), Math.max(...xs), Math.max(...zs)]), ...M.done(), pane: D.done(),
    part: Uint16Array.from([floorEnd, shellEnd, high]),      // corners: up to the first number the floor (lay), up to the second the shell, up to the third furniture, then lamps
    leaves: Float32Array.from(P.leaves.flat()),
    doors: Float32Array.from(doors.flatMap((d) => [...d.F.at(d.x, 0), d.F.nx, d.F.nz, d.w, d.top - d.ground, d.ground, d.run, d.F.thick, d.leaf, d.from, 0])),
    solids: Float32Array.from(P.solids.flatMap((s) => [s.x, s.z, s.ux, s.uz, s.hl, s.hw, s.top, 0])),
    lamps: Float32Array.from(P.lamps),
    ...(names ? { names: P.solids.map((s) => s.what) } : {}),
    marks: { kind: U.kf || 'r', name: U.nf || 'r', doors: doors.map((d) => d.s), depth: 'r' },
  };
}

/** Height of the floor at x, z, slopes at the doors included; NaN outside the polygon and the openings of the doors. */
export function floorAt(R, x, z) {
  let ok = inside(R, x, z);
  for (let o = 0; !ok && o < R.doors.length; o += DOOR_N) { const [n, s] = before(R.doors, o, x, z); ok = n >= -1e-4 && n <= R.doors[o + 8] + 1e-3 && s <= 1e-4; }
  return ok ? height(R, x, z) : NaN;
}
/** How far a point is behind the front of a door, and beside its clear opening (below 0: in it). */
const before = (D, o, x, z) => { const dx = x - D[o], dz = z - D[o + 1]; return [-(dx * D[o + 2] + dz * D[o + 3]), Math.abs(dz * D[o + 2] - dx * D[o + 3]) - D[o + 4] / 2]; };
function height(R, x, z) {
  const D = R.doors; let y = R.v;
  for (let o = 0; o < D.length; o += DOOR_N) { const [n, s] = before(D, o, x, z); if (n < D[o + 7] && s < D[o + 7]) y = Math.min(y, slope(D[o + 6] + 0.01, R.v, D[o + 7], n, s)); }
  return y;
}
/** Can somebody of radius r stand at x, z? (`way` metres in front of each door belong to it) */
export function free(R, x, z, r = 0.35, way = 0.9) {
  let ok = inside(R, x, z, r);
  const D = R.doors, S = R.solids;
  for (let o = 0; !ok && o < D.length; o += DOOR_N) { const [n, s] = before(D, o, x, z); ok = n >= -way && n <= D[o + 8] + r + 0.01 && s <= -r + 1e-6; }
  for (let o = 0; ok && o < S.length; o += SOLID_N) {
    const dx = x - S[o], dz = z - S[o + 1], a = Math.abs(dx * S[o + 2] + dz * S[o + 3]) - S[o + 4], b = Math.abs(dz * S[o + 2] - dx * S[o + 3]) - S[o + 5];
    if ((a > 0 && b > 0 ? Math.hypot(a, b) : Math.max(a, b)) < r - 1e-6) ok = false;
  }
  return ok;
}
/** Is x, z inside the polygon, at least `by` metres from its edges? */
export function inside(R, x, z, by = 0) {
  const P = R.poly, n = P.length;
  for (let i = 0; i < n; i += 2) { const j = (i + 2) % n, ex = P[j] - P[i], ez = P[j + 1] - P[i + 1]; if ((z - P[i + 1]) * ex - (x - P[i]) * ez < by * Math.hypot(ex, ez) - 1e-5) return false; }
  return true;
}
/**
 * The ground is not as the pack says (terrain of another edition): grounds = height of the pavement at each door, lift = metres the floor goes up (the
 * ceiling stays). Changes floor, slopes, furniture and solids of the room in place; the length of the slopes stays.
 */
export function lay(R, grounds, lift = 0) {
  R.v += lift; R.h -= lift;
  for (let j = 0; j * DOOR_N < R.doors.length; j++) if (grounds && Number.isFinite(grounds[j])) { R.doors[j * DOOR_N + 5] += R.doors[j * DOOR_N + 6] - grounds[j]; R.doors[j * DOOR_N + 6] = grounds[j]; }
  for (let o = 0; o < R.solids.length; o += SOLID_N) R.solids[o + 6] += lift;
  for (let c = 0; c < R.part[2]; c++) {
    if (c < R.part[0]) R.pos[c * 3 + 1] = height(R, R.pos[c * 3], R.pos[c * 3 + 2]);
    else if (c >= R.part[1]) R.pos[c * 3 + 1] += lift;
  }
}
