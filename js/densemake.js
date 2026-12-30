// Dressed buildings (?dense=1): the calculation. From the walls of the city model and a record of data/dense/ it makes what is drawn instead of
// them: the walls again with metres on them, a table that says what is where on them, boards, large and small parts. Nothing is drawn or
// loaded here: plain numbers in, plain arrays out, the same in a worker (js/denseworker.js), on the page and in node.
//
// Frames: x and z in metres of the world, less the origin of the tile (t.ox, t.oz). y in metres above the lowest point of the building's own model:
// js/dense.js adds the height it stands at. A face of a building is walked from left to right as seen from outside: with the outward normal
// (nx, nz), right is (nz, -nx). On a face u runs to the right in metres from its left edge, v up from the lowest point of the model.
// All colours in the arrays are linear.

export const VERSION = 1;             // of the records (data/dense/*.json: v)
export const BST = 12;                // numbers per building in t.bld (js/plateauworker.js)
export const WALL_NY = 0.35;          // a triangle whose normal rises less than this is a wall
// the words of a record → the numbers in the table. js/densemat.js draws by these numbers: new ones go at the end
export const ZONE = { blank: 0, grid: 1, shop: 2, open: 3, soffit: 4, stair_down: 5, bars: 6 };
export const MAT = { plain: 0, glass_curtain: 1, metal_panel: 2, tile: 3, brick: 4, stone: 5, concrete: 6, stucco: 7, louver: 8, fins: 9, mesh: 10, shutter: 11 };
export const DOOR = { glass_auto: 0, glass_swing: 1, solid: 2, shutter: 3, open: 4, stair_down: 5 };
export const SMALL = { box: 0, ac_unit: 1, frame: 2, rail: 3, pipe: 4, lamp: 5, handle: 6, fin: 7, antenna: 8 };
export const BOARD = { board: 0, screen: 1, letters: 2 };
export const TEXELS = 12;             // of a row of the table (4 numbers each)
const FOUND = 0.5;                   // so much of the described wall must be there
export const SMALL_N = 16;            // numbers per small part

const bad = (v) => !Array.isArray(v) || v.some((x) => !Number.isFinite(x));
/** '#rrggbb' → [r, g, b], linear, 0 … 1; anything else gives a middle grey. */
export function rgb(hex) {
  const m = /^#([0-9a-f]{6})$/i.exec(hex || '');
  if (!m) return [0.4, 0.4, 0.4];
  const n = parseInt(m[1], 16);
  return [n >> 16, (n >> 8) & 255, n & 255].map((c) => { c /= 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; });
}

/** A face can be placed: two points or more, all of them numbers, and some length. */
const drawn = (f) => f && Array.isArray(f.path) && f.path.length > 1 && !f.path.some((p) => bad(p) || p.length < 2) && f.path.some((p, i) => i && Math.hypot(p[0] - f.path[i - 1][0], p[1] - f.path[i - 1][1]) > 0);
/**
 * The buildings of a pack that can be used, each by itself from then on: the numbers of its materials and windows (mat, win) are replaced by what
 * they stand for. A record that does not hold together, or with skip, is left out; a pack of another version gives none.
 */
export function open(pack) {
  const out = [];
  if (!pack || pack.v !== VERSION || !Array.isArray(pack.buildings)) return out;
  const M = pack.mats || [], W = pack.wins || [], mat = (i) => M[i] || null, win = (i) => W[i] || null;
  for (const b of pack.buildings) {
    if (!b || b.skip || bad(b.at) || bad(b.box) || b.box.length !== 4 || !(b.h > 0) || !Array.isArray(b.faces) || !b.faces.every(drawn)) continue;
    const rest = b.rest || {};
    out.push({ ...b, seed: b.seed | 0, rest: { ...rest, mat: mat(rest.mat), win: win(rest.win), high: rest.high && { ...rest.high, mat: mat(rest.high.mat), win: win(rest.high.win) } },
      faces: (b.faces || []).map((f) => ({ ...f, zones: (f.zones || []).map((z) => ({ ...z, mat: mat(z.mat), win: win(z.win) })) })) });
  }
  return out;
}

/**
 * Which building of a tile is meant by each record: bld = t.bld (world metres). → Int32Array: number of the building, or -1.
 * Every side of the box within 1.5 m, the height within 2 m, and the next best 1.5 m worse; otherwise none.
 */
export function match(bld, recs) {
  const out = new Int32Array(recs.length).fill(-1), used = new Set();
  for (let k = 0; k < recs.length; k++) {
    const b = recs[k].box, h = recs[k].h;
    let best = Infinity, next = Infinity, at = -1;
    for (let o = 0, i = 0; o < bld.length; o += BST, i++) {
      if (!(bld[o] < Infinity)) continue;
      const d = Math.abs(bld[o] - b[0]) + Math.abs(bld[o + 1] - b[1]) + Math.abs(bld[o + 2] - b[2]) + Math.abs(bld[o + 3] - b[3]) + Math.abs(bld[o + 4] - h);
      if (d < best) { next = best; best = d; at = i; } else if (d < next) next = d;
    }
    if (at < 0 || used.has(at) || next - best < 1.5) continue;
    const o = at * BST;
    if (Math.abs(bld[o + 4] - h) > 2 || [0, 1, 2, 3].some((j) => Math.abs(bld[o + j] - b[j]) > 1.5)) continue;
    used.add(at); out[k] = at;
  }
  return out;
}

/**
 * The walls of the buildings that are dressed. parts: the meshes of a tile, [{ pos, index (or null: three corners after each other), bid, skip }], skip: so many
 * corners at the start are no building; want: Int16Array per building of the tile, its place in the job or -1.
 * → { n, pos, own, keep, gone }: n triangles, pos 9 numbers each (as they come, the outside counter-clockwise), own the place in the job of each;
 *   per mesh: keep = its index without them (null: nothing to change), gone = the index of what was taken out (null: nothing).
 */
export function collect(parts, want) {
  const keep = [], gone = [], pos = [], own = [];
  for (const { pos: P, index: I, bid, skip } of parts) {
    const n = I ? I.length : bid.length, K = new (bid.length > 65535 ? Uint32Array : Uint16Array)(n), G = [];
    let q = 0;
    for (let f = 0; f < n; f += 3) {
      const a = I ? I[f] : f, b = I ? I[f + 1] : f + 1, c = I ? I[f + 2] : f + 2, k = a < skip || bid[a] >= want.length ? -1 : want[bid[a]];
      if (k >= 0) {
        const A = a * 3, B = b * 3, C = c * 3, ux = P[B] - P[A], uy = P[B + 1] - P[A + 1], uz = P[B + 2] - P[A + 2], vx = P[C] - P[A], vy = P[C + 1] - P[A + 1], vz = P[C + 2] - P[A + 2];
        const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx, l = Math.sqrt(nx * nx + ny * ny + nz * nz);
        if (l > 1e-6 && Math.abs(ny) < WALL_NY * l) {
          pos.push(P[A], P[A + 1], P[A + 2], P[B], P[B + 1], P[B + 2], P[C], P[C + 1], P[C + 2]); own.push(k); G.push(a, b, c);
          continue;
        }
      }
      K[q++] = a; K[q++] = b; K[q++] = c;
    }
    keep.push(G.length ? K.slice(0, q) : null); gone.push(G.length ? K.constructor.from(G) : null);
  }
  return { n: own.length, pos: Float32Array.from(pos), own: Uint16Array.from(own), keep, gone };
}

// ---- the steps of make(), each by itself for the tests

const COS12 = Math.cos(12 * Math.PI / 180), COS3 = Math.cos(3 * Math.PI / 180), EPS = 2e-3;   // m: borders closer than this to a corner do not cut
const mix = (a, b, t) => a + (b - a) * t;

/** The faces of a record ready to be compared with walls: per face its pieces with normal, distance and the u they start at, tile frame. */
export function facesOf(rec, ox, oz) {
  return rec.faces.map((f, i) => {
    const seg = [];
    let u = 0;
    for (let j = 0; j + 1 < f.path.length; j++) {
      const ax = f.path[j][0] + rec.at[0] - ox, az = f.path[j][1] + rec.at[1] - oz, dx = f.path[j + 1][0] - f.path[j][0], dz = f.path[j + 1][1] - f.path[j][1], l = Math.hypot(dx, dz);
      if (!(l > 0)) continue;
      seg.push({ ax, az, dx: dx / l, dz: dz / l, nx: -dz / l, nz: dx / l, u0: u, len: l }); u += l;
    }
    return { i, seg, len: u, v: f.v || null };
  });
}
/** Metres along a piece of a face for a point of the tile. */
export const along = (s, x, z) => s.u0 + (x - s.ax) * s.dx + (z - s.az) * s.dz;
/** How much of the wall that the faces of a record describe is there (tris: its triangles): 1 all, 0 nothing. */
export function found(tris, faces) {
  let want = 0, got = 0;
  for (const f of faces) if (f.v) want += f.len * (f.v[1] - f.v[0]);
  for (const P of tris) if (faceOf(P, faces)) got += Math.hypot((P[4] - P[1]) * (P[8] - P[2]) - (P[5] - P[2]) * (P[7] - P[1]), (P[5] - P[2]) * (P[6] - P[0]) - (P[3] - P[0]) * (P[8] - P[2]), (P[3] - P[0]) * (P[7] - P[1]) - (P[4] - P[1]) * (P[6] - P[0])) / 2;
  return want > 0 ? got / want : 0;
}
/** The normal of a triangle (9 numbers), length 1; null: it has no area. */
export function normal(P) {
  const ux = P[3] - P[0], uy = P[4] - P[1], uz = P[5] - P[2], vx = P[6] - P[0], vy = P[7] - P[1], vz = P[8] - P[2];
  const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx, l = Math.sqrt(nx * nx + ny * ny + nz * nz);
  return l > 1e-9 ? [nx / l, ny / l, nz / l] : null;
}
/**
 * The face a wall triangle lies on: P its 9 numbers → { face, seg } (numbers), or null. Normal within 12 degrees, all corners within 0.6 m of the plane, the
 * middle within the piece (and, if the record says from where to where the face goes up, within that) with 0.5 m to spare; the nearest plane wins.
 */
export function faceOf(P, faces) {
  const n = normal(P);
  if (!n) return null;
  const mx = (P[0] + P[3] + P[6]) / 3, my = (P[1] + P[4] + P[7]) / 3, mz = (P[2] + P[5] + P[8]) / 3;
  let best = 1e9, out = null;
  for (let i = 0; i < faces.length; i++) {
    const f = faces[i];
    if (f.v && (my < f.v[0] - 0.5 || my > f.v[1] + 0.5)) continue;
    for (let j = 0; j < f.seg.length; j++) {
      const s = f.seg[j];
      if (n[0] * s.nx + n[2] * s.nz < COS12) continue;
      const u = along(s, mx, mz) - s.u0;
      if (u < -0.5 || u > s.len + 0.5) continue;
      let far = 0, sum = 0;
      for (let c = 0; c < 9; c += 3) { const d = Math.abs((P[c] - s.ax) * s.nx + (P[c + 2] - s.az) * s.nz); far = Math.max(far, d); sum += d; }
      if (far <= 0.6 && sum < best) { best = sum; out = { face: i, seg: j }; }
    }
  }
  return out;
}

/**
 * A triangle cut at the borders of the zones of its face. tri = [u, v]×3, up[e]: is the end of side e (corner e → e + 1) the higher one of the two in the order
 * everybody uses (js: `less`), zones [{ x: [u0, u1], v: [v0, v1] }], later ones lie over earlier ones.
 * → [{ zone (-1: none), p: [{ u, v, on, t }] }], convex pieces in the order of the triangle; on = bits of the sides of the triangle the point lies on, t = [t0, t1, t2]
 * how far along each of these sides, always counted from its lower end, so that the triangle on the other side gets the same numbers.
 */
export function cut(tri, zones, up = [true, true, true]) {
  const C = [0, 1, 2].map((c) => ({ u: tri[c * 2], v: tri[c * 2 + 1] }));
  const end = (e, hi) => C[up[e] === hi ? (e + 1) % 3 : e];
  const corner = (c) => { const t = [0, 0, 0], a = c, b = (c + 2) % 3; t[a] = up[a] ? 0 : 1; t[b] = up[b] ? 1 : 0; return { u: C[c].u, v: C[c].v, on: (1 << a) | (1 << b), t }; };
  // where the side p → q meets u = x (k 'u') or v = x: on a side of the triangle calculated from that side's own ends
  const meet = (p, q, k, x) => {
    const on = p.on & q.on, o = k === 'u' ? 'v' : 'u', r = { u: 0, v: 0, on, t: [0, 0, 0] };
    r[k] = x;
    if (on) { const e = on & 1 ? 0 : on & 2 ? 1 : 2, a = end(e, false), b = end(e, true), t = (x - a[k]) / (b[k] - a[k]); r.t[e] = t; r[o] = mix(a[o], b[o], t); }
    else r[o] = p[o] === q[o] ? p[o] : p[o] < q[o] ? mix(p[o], q[o], (x - p[k]) / (q[k] - p[k])) : mix(q[o], p[o], (x - q[k]) / (p[k] - q[k]));
    return r;
  };
  // → [what lies below x, what lies above]
  const halve = (poly, k, x) => {
    let lo = Infinity, hi = -Infinity;
    for (const p of poly) { lo = Math.min(lo, p[k]); hi = Math.max(hi, p[k]); }
    if (lo >= x - EPS) return [null, poly];
    if (hi <= x + EPS) return [poly, null];
    const A = [], B = [], side = (p) => (p[k] < x - EPS ? -1 : p[k] > x + EPS ? 1 : 0);
    for (let i = 0; i < poly.length; i++) {
      const p = poly[i], q = poly[(i + 1) % poly.length], a = side(p), b = side(q);
      if (a <= 0) A.push(p);
      if (a >= 0) B.push(p);
      if (a * b < 0) { const m = meet(p, q, k, x); A.push(m); B.push(m); }
    }
    return [A.length > 2 ? A : null, B.length > 2 ? B : null];
  };
  const out = [];
  let left = [[corner(0), corner(1), corner(2)]];
  for (let z = zones.length - 1; z >= 0 && left.length; z--) {
    const { x, v } = zones[z], next = [];
    for (const poly of left) {
      let u0 = Infinity, u1 = -Infinity, v0 = Infinity, v1 = -Infinity;
      for (const p of poly) { u0 = Math.min(u0, p.u); u1 = Math.max(u1, p.u); v0 = Math.min(v0, p.v); v1 = Math.max(v1, p.v); }
      if (u1 <= x[0] + EPS || u0 >= x[1] - EPS || v1 <= v[0] + EPS || v0 >= v[1] - EPS) { next.push(poly); continue; }
      let in_ = poly;
      for (const [k, at, keep] of [['v', v[0], 1], ['v', v[1], 0], ['u', x[0], 1], ['u', x[1], 0]]) {
        const h = halve(in_, k, at);
        if (h[1 - keep]) next.push(h[1 - keep]);
        in_ = h[keep];
        if (!in_) break;
      }
      if (in_) out.push({ zone: z, p: in_ });
    }
    left = next;
  }
  for (const poly of left) out.push({ zone: -1, p: poly });
  return out;
}

/** The order of two corners (x, y, z) in which sides are run through: lower first, then x, then z. */
const less = (P, a, Q, b) => (P[a + 1] - Q[b + 1] || P[a] - Q[b] || P[a + 2] - Q[b + 2]) < 0;

/** A convex piece with points on straight sides → triangles that use every point: [i, j, k, …]. */
function fan(p) {
  const q = p.map((_, i) => i), out = [], area = (a, b, c) => (p[b].u - p[a].u) * (p[c].v - p[a].v) - (p[c].u - p[a].u) * (p[b].v - p[a].v);
  let all = 0;
  for (let i = 1; i + 1 < p.length; i++) all += area(0, i, i + 1);
  const s = Math.sign(all) || 1, tiny = 1e-7;
  all = Math.abs(all);
  while (q.length > 3) {
    let best = Infinity, at = -1, A = 0;
    for (let i = 0; i < q.length; i++) {
      const a = q[(i + q.length - 1) % q.length], b = q[i], c = q[(i + 1) % q.length], S = area(a, b, c) * s;
      if (S < tiny || all - S < tiny) continue;                   // (flat, or what is left would be)
      const d = (p[a].u - p[c].u) ** 2 + (p[a].v - p[c].v) ** 2;
      if (d < best) { best = d; at = i; A = S; }
    }
    if (at < 0) break;
    out.push(q[(at + q.length - 1) % q.length], q[at], q[(at + 1) % q.length]);
    q.splice(at, 1); all -= A;
  }
  for (let i = 1; i + 1 < q.length; i++) if (area(q[0], q[i], q[i + 1]) * s > tiny) out.push(q[0], q[i], q[i + 1]);
  return out;
}

/** A number 0 … 1 that belongs to a few whole numbers. */
export function chance(a, b = 0, c = 0) {
  let h = (Math.imul(a | 0, 374761393) ^ Math.imul((b | 0) + 1, 668265263) ^ Math.imul((c | 0) + 7, 1274126177)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177); h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}

// ---- the table

const plainMat = { m: 'plain' };
/** The numbers of a zone as in INTERFACES (T0 … T11); d = { door: first row, n, g0, g1 } */
function zoneRow(z, seed, d) {
  const m = z.mat || plainMat, w = z.win, W = z.x[1] - z.x[0], H = z.v[1] - z.v[0], mod = m.mod || [0, 0], c = rgb(m.c), j = m.j ? rgb(m.j) : c.map((x) => x * 0.6);
  const cw = W / Math.max(1, z.cols || 1), ch = H / Math.max(1, z.rows || 1), fr = w ? rgb(w.frame) : j, gl = w ? rgb(w.tint) : [0.03, 0.04, 0.05], sp = w && w.sp;
  return [ZONE[z.k] || 0, MAT[m.m] || 0, z.x[0], z.v[0],
    cw, ch, w ? w.w[0] : 0, w ? w.w[1] : 0,
    w ? w.sill || 0 : 0, w ? w.deep || 0 : 0, w ? w.fw || 0 : 0, w ? ((w.panes && w.panes[0]) || 1) + ((w.panes && w.panes[1]) || 1) / 16 : 1 + 1 / 16,
    mod[0] || 0, mod[1] || 0, m.jw || 0, seed,
    ...c, w && z.room != null ? z.room : -1,
    ...j, w ? w.blinds || 0 : 0,
    ...fr, w ? w.lit || 0 : 0,
    ...gl, z.deep || (z.k === 'open' ? 1 : 5),
    d.door || 0, d.n || 0, d.g0 || 0, d.g1 || 0,
    z.x[1], z.v[1], sp ? sp[0] : 0, z.src == null ? 3 : z.src,
    ...(sp ? rgb(sp[1]) : c), z.st || 0,
    m.sh || 0, m.dir === 'v' ? 1 : 0, m.off || 0, m.tone || 0];
}
const colourRow = (c, seed = 0, kind = 'blank', cell = 0) => zoneRow({ x: [0, 1e4], v: [0, 1e4], k: kind, mat: { m: 'plain', c }, cols: cell ? 1e4 / cell : 1, rows: cell ? 1e4 / cell : 1 }, seed, {});
/** Height of the ground above the floor of the model at u. */
export const footAt = (f, u, len) => { const g = f.foot || [0, 0]; return mix(g[0], g[1], len > 0 ? Math.min(1, Math.max(0, u / len)) : 0); };

/**
 * The rows of the table for the records of a job. Row 0: plain grey. → { w, h, data, base: [row per record], zone: [per record, per face: [row per zone]],
 * colour(hex, kind, cell) → the row of a part of one colour, add(row) → its number, done() → { w, h, data } as the program takes it, with the doors at its end }
 */
export function table(recs) {
  const rows = [], doors = [], seen = new Map();
  const T = {
    w: TEXELS, base: [], zone: [],
    add(r, D) { rows.push(r); if (D) doors.push([r, D]); return rows.length - 1; },
    colour(c, kind = 'blank', cell = 0) { const k = c + kind + cell; if (!seen.has(k)) seen.set(k, T.add(colourRow(c, 0, kind, cell))); return seen.get(k); },
    done() {
      const all = rows.slice();
      for (const [r, D] of doors) {
        r[32] = all.length; r[33] = D.length;
        for (const d of D) all.push([d.x, d.v, d.w, d.h, DOOR[d.k] || 0, d.n || 1, 0.06, 0, ...rgb(d.c || '#5a5e62'), 0, ...rgb(d.g || '#3a4448'), 0]);
      }
      const data = new Float32Array(all.length * TEXELS * 4);
      all.forEach((r, i) => data.set(r, i * TEXELS * 4));
      return { w: TEXELS, h: all.length, data };
    },
  };
  const grey = colourRow('#a9a9a9'); grey[16] = grey[17] = grey[18] = 0.4; T.add(grey);
  let room = 1;                      // (number of the first unit of a building in the tile, + 1: js/denseplan.js counts the same way)
  recs.forEach((rec, k) => {
    const first = room;
    room += (rec.units || []).length;
    T.base[k] = T.add(colourRow(rec.base, chance(rec.seed)));
    T.zone[k] = rec.faces.map((f, i) => {
      const len = f.path.reduce((s, p, j) => (j ? s + Math.hypot(p[0] - f.path[j - 1][0], p[1] - f.path[j - 1][1]) : 0), 0), D = f.zones.map(() => []);
      for (const d of f.doors || []) {
        const g = footAt(f, d.x, len);
        for (let z = f.zones.length - 1; z >= 0; z--) {
          const Z = f.zones[z];
          if (d.x < Z.x[0] || d.x > Z.x[1] || g + d.h / 2 < Z.v[0] || g + d.h / 2 > Z.v[1]) continue;
          if (D[z].length < 4) D[z].push({ ...d, v: g });
          break;
        }
      }
      return f.zones.map((z, q) => {
        const r = zoneRow(z, chance(rec.seed, i, q), { g0: footAt(f, z.x[0], len), g1: footAt(f, z.x[1], len) });
        if (z.u >= 0 && first + z.u <= 30) r[19] = Math.max(0, z.room != null ? z.room : 9) + 32 * (first + z.u);      // (the front of a unit one can walk into: js/densemat.js twOpen)
        return T.add(r, D[q].length ? D[q] : null);
      });
    });
  });
  return T;
}

// ---- walls

/**
 * The walls of record k: tris = its triangles, [9 numbers, …]; T from table(). Calls out(pos ×3, n, u, v, row) for every corner.
 * All cut points of a side are written down with the side first and then used by every piece that touches it.
 */
function walls(rec, k, tris, faces, T, out) {
  const ids = new Map(), sides = new Map(), pieces = [], loose = [];
  const id = (P, c) => { const s = P[c] + ' ' + P[c + 1] + ' ' + P[c + 2]; let i = ids.get(s); if (i === undefined) ids.set(s, i = ids.size); return i; };
  for (const P of tris) {
    const n = normal(P), at = n && faceOf(P, faces);
    if (!n) continue;
    if (at) {
      const f = rec.faces[at.face], s = faces[at.face].seg[at.seg], R = T.zone[k][at.face];
      pieces.push({ P, n, uv: [0, 3, 6].flatMap((c) => [along(s, P[c], P[c + 2]), P[c + 1]]), zones: f.zones, row: (z) => (z < 0 ? T.base[k] : R[z]) });
    } else loose.push({ P, n });
  }
  // a zone that ends within 2 cm of the end of its face covers the wall to the end: no slivers from rounded numbers
  const ends = new Map();
  for (const e of pieces) { const E = ends.get(e.zones) || [Infinity, -Infinity, Infinity, -Infinity]; ends.set(e.zones, E); for (let c = 0; c < 6; c += 2) { E[0] = Math.min(E[0], e.uv[c]); E[1] = Math.max(E[1], e.uv[c]); E[2] = Math.min(E[2], e.uv[c + 1]); E[3] = Math.max(E[3], e.uv[c + 1]); } }
  const upTo = (r, lo, hi) => [Math.abs(r[0] - lo) < 0.02 ? lo - 0.02 : r[0], Math.abs(r[1] - hi) < 0.02 ? hi + 0.02 : r[1]];
  for (const [zones, E] of ends) ends.set(zones, zones.map((z) => ({ x: upTo(z.x, E[0], E[1]), v: upTo(z.v, E[2], E[3]) })));
  for (const e of pieces) e.zones = ends.get(e.zones);
  // walls on no face: put together by plane
  const planes = [];
  for (const { P, n } of loose) {
    const h = Math.hypot(n[0], n[2]) || 1, nx = n[0] / h, nz = n[2] / h, d = (P[0] + P[3] + P[6]) / 3 * nx + (P[2] + P[5] + P[8]) / 3 * nz;
    let pl = planes.find((q) => q.nx * nx + q.nz * nz > COS3 && Math.abs(q.d - (P[0] + P[3] + P[6]) / 3 * q.nx - (P[2] + P[5] + P[8]) / 3 * q.nz) < 0.3);
    if (!pl) planes.push(pl = { nx, nz, d, u0: Infinity, u1: -Infinity, v0: Infinity, v1: -Infinity, t: [] });
    pl.t.push({ P, n });
    for (let c = 0; c < 9; c += 3) { const u = P[c] * pl.nz - P[c + 2] * pl.nx; pl.u0 = Math.min(pl.u0, u); pl.u1 = Math.max(pl.u1, u); pl.v0 = Math.min(pl.v0, P[c + 1]); pl.v1 = Math.max(pl.v1, P[c + 1]); }
  }
  planes.forEach((pl, q) => {
    const w = pl.u1 - pl.u0, h = pl.v1 - pl.v0, up = rec.rest.high && (pl.v0 + pl.v1) / 2 > rec.rest.high.from, { mat, win, cell = [3.2, 3.9] } = up ? rec.rest.high : rec.rest;
    let row = T.base[k];
    if (w >= 1 && h >= 0.5) {
      const cols = Math.max(1, Math.round(w / cell[0])), rows = Math.max(1, Math.round(h / cell[1])), some = win && w >= 2 && h >= 0.7 * cell[1];
      row = T.add(zoneRow({ x: [0, w], v: [pl.v0, pl.v1], k: some ? 'grid' : 'blank', mat: mat || { m: 'plain', c: rec.base }, win: some ? win : null, cols, rows, src: 3 }, chance(rec.seed, 1000 + q), {}));
    }
    for (const { P, n } of pl.t) pieces.push({ P, n, uv: [0, 3, 6].flatMap((c) => [P[c] * pl.nz - P[c + 2] * pl.nx - pl.u0, P[c + 1]]), zones: [], row: () => row });
  });
  for (const e of pieces) {
    const P = e.P;
    e.side = [0, 1, 2].map((s) => {
      const a = s * 3, b = (s + 1) % 3 * 3, up = less(P, a, P, b), i = id(P, up ? a : b), j = id(P, up ? b : a), key = i + ' ' + j;
      let S = sides.get(key);
      if (!S) sides.set(key, S = { a: Array.from(P.slice(up ? a : b, (up ? a : b) + 3)), b: Array.from(P.slice(up ? b : a, (up ? b : a) + 3)), t: [] });
      return { S, up };
    });
    e.cut = cut(e.uv, e.zones, e.side.map((s) => s.up));
    for (const { p } of e.cut) for (const q of p) for (let s = 0; s < 3; s++) if (q.on & (1 << s) && q.t[s] > 0 && q.t[s] < 1) { const t = e.side[s].S.t; if (!t.includes(q.t[s])) t.push(q.t[s]); }
  }
  for (const S of sides.values()) {
    S.t.sort((a, b) => a - b);
    const l = Math.hypot(S.b[0] - S.a[0], S.b[1] - S.a[1], S.b[2] - S.a[2]);
    S.t = S.t.filter((t, i) => !i || (t - S.t[i - 1]) * l > EPS);
  }
  for (const e of pieces) {
    const { P, uv: U, side } = e, all = e.cut.length > 1 ? e.cut.flatMap((c) => c.p) : [];
    const D = (U[2] - U[0]) * (U[5] - U[1]) - (U[4] - U[0]) * (U[3] - U[1]);
    const where = (q) => {                                        // the place of a point: corners as they are, on a side from that side, else from u and v
      for (let s = 0; s < 3; s++) if (q.on & (1 << s)) {
        const { a, b, t: L } = side[s].S; let t = q.t[s];
        if (t > 0 && t < 1) { let d = 2; for (const x of L) if (Math.abs(x - q.t[s]) < d) { d = Math.abs(x - q.t[s]); t = x; } }
        return t <= 0 ? a : t >= 1 ? b : [mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t)];
      }
      const p = ((U[2] - q.u) * (U[5] - q.v) - (U[4] - q.u) * (U[3] - q.v)) / D, r = ((U[4] - q.u) * (U[1] - q.v) - (U[0] - q.u) * (U[5] - q.v)) / D, o = 1 - p - r;
      return [P[0] * p + P[3] * r + P[6] * o, P[1] * p + P[4] * r + P[7] * o, P[2] * p + P[5] * r + P[8] * o];
    };
    for (const { zone, p } of e.cut) {
      const q = [];
      for (let i = 0; i < p.length; i++) {
        const a = p[i], b = p[(i + 1) % p.length], on = a.on & b.on;
        q.push(a);
        if (on) {
          const s = on & 1 ? 0 : on & 2 ? 1 : 2, ta = a.t[s], tb = b.t[s], L = side[s].S.t.filter((t) => t > Math.min(ta, tb) && t < Math.max(ta, tb)), up = side[s].up, A = up ? s : (s + 1) % 3, B = up ? (s + 1) % 3 : s;
          if (tb < ta) L.reverse();
          const l = Math.hypot(...side[s].S.b.map((x, c) => x - side[s].S.a[c]));
          for (const t of L) if (Math.abs(t - ta) * l > EPS && Math.abs(t - tb) * l > EPS) { const T3 = [0, 0, 0]; T3[s] = t; q.push({ u: mix(U[A * 2], U[B * 2], t), v: mix(U[A * 2 + 1], U[B * 2 + 1], t), on: 1 << s, t: T3 }); }
        } else if (all.length && (a.u === b.u || a.v === b.v)) {
          const c = a.u === b.u ? 'u' : 'v', o = c === 'u' ? 'v' : 'u', lo = Math.min(a[o], b[o]) + EPS, hi = Math.max(a[o], b[o]) - EPS, L = [];
          for (const x of all) if (x[c] === a[c] && x[o] > lo && x[o] < hi && !L.some((y) => Math.abs(y[o] - x[o]) < EPS)) L.push(x);
          L.sort((x, y) => (x[o] - y[o]) * (b[o] > a[o] ? 1 : -1));
          q.push(...L);
        }
      }
      const row = e.row(zone), F = fan(q), X = q.map(where);
      for (const i of F) out(X[i], e.n, q[i].u, q[i].v, row);
    }
  }
}

// ---- parts

export const LARGE = ['canopy', 'sign_box', 'slab', 'balcony', 'column', 'arcade', 'parapet', 'beam'];
const ROOF = ['billboard_frame', 'billboard', 'plant_room', 'water_tank'];
/** A place on a face: u along it, z metres in front of it → [x, z] of the tile; s: the piece of the face. */
const spot = (s, u, z) => [s.ax + s.dx * (u - s.u0) + s.nx * z, s.az + s.dz * (u - s.u0) + s.nz * z];
/** From u0 to u1 in front of a face, cut at its folds: [{ s, u0, u1, a, b }], a and b lengthened or shortened so that two pieces z in front of the wall meet. */
function strips(F, u0, u1, z) {
  const out = [];
  F.seg.forEach((s, j) => {
    const a = j ? Math.max(u0, s.u0) : u0, b = j + 1 < F.seg.length ? Math.min(u1, s.u0 + s.len) : u1;
    if (b - a < 1e-3) return;
    const bend = (p, q) => -z * Math.tan(Math.atan2(p.dx * q.dz - p.dz * q.dx, p.dx * q.dx + p.dz * q.dz) / 2);
    out.push({ s, u0: a, u1: b, a: j && a === s.u0 ? a - bend(F.seg[j - 1], s) : a, b: j + 1 < F.seg.length && b === s.u0 + s.len ? b + bend(s, F.seg[j + 1]) : b });
  });
  return out;
}
/** A standing frame for something that is on no face: middle x, z and the heading of its front. */
const alone = (x, z, turn, w) => { const a = turn * Math.PI / 180, nx = Math.sin(a), nz = -Math.cos(a); return { seg: [{ ax: x - nz * w / 2, az: z + nx * w / 2, dx: nz, dz: -nx, nx, nz, u0: 0, len: w }], len: w }; };

/** The four corners of a side, counter-clockwise from outside, its normal and its size → two triangles. */
function quad(out, c, n, w, h, row) { for (const i of [0, 1, 2, 0, 2, 3]) out(c[i], n, i === 1 || i === 2 ? w : 0, i > 1 ? h : 0, row); }
/** A box in front of a face: [u, v, w, h], from z0 to z1. no: letters of the sides to leave out (f front, l left, r right, t top, b bottom, k back); under: the row of its underside. */
function block(out, F, [u, v, w, h], z0, z1, row, no = 'k', under = row) {
  for (const S of strips(F, u, u + w, z1)) {
    const { s } = S, first = S.u0 <= u + 1e-6, last = S.u1 >= u + w - 1e-6, N = [s.nx, 0, s.nz], R = [s.dx, 0, s.dz], a0 = spot(s, S.u0, z0), b0 = spot(s, S.u1, z0), a1 = spot(s, S.a, z1), b1 = spot(s, S.b, z1), W = S.u1 - S.u0, D = z1 - z0, y0 = v, y1 = v + h;
    const p = ([x, z], y) => [x, y, z];
    if (!no.includes('f')) quad(out, [p(a1, y0), p(b1, y0), p(b1, y1), p(a1, y1)], N, W, h, row);
    if (!no.includes('k')) quad(out, [p(b0, y0), p(a0, y0), p(a0, y1), p(b0, y1)], N.map((x) => -x), W, h, row);
    if (first && !no.includes('l')) quad(out, [p(a0, y0), p(a1, y0), p(a1, y1), p(a0, y1)], R.map((x) => -x), D, h, row);
    if (last && !no.includes('r')) quad(out, [p(b1, y0), p(b0, y0), p(b0, y1), p(b1, y1)], R, D, h, row);
    if (!no.includes('t')) quad(out, [p(a1, y1), p(b1, y1), p(b0, y1), p(a0, y1)], [0, 1, 0], W, D, row);
    if (!no.includes('b')) quad(out, [p(a0, y0), p(b0, y0), p(b1, y0), p(a1, y0)], [0, -1, 0], W, D, under);
  }
}
/** A square bar between two places of a face, r = [u, v, along u, up], w thick, its middle z in front of the wall: a brace, a piece of a lattice. Four sides, no ends. */
function beam(out, F, [u, v, du, dv], w, z, row) {
  const at = (q) => F.seg.find((x) => q <= x.u0 + x.len) || F.seg[F.seg.length - 1], a = at(u), b = at(u + du), l = Math.hypot(du, dv) || 1, e = [-dv / l * w / 2, du / l * w / 2], N = [a.nx, 0, a.nz], M = [a.dx * -dv / l, du / l, a.dz * -dv / l];
  const c = (end, side, deep) => { const [x, y] = spot(end ? b : a, u + end * du + side * e[0], z + deep * w / 2); return [x, v + end * dv + side * e[1], y]; }, neg = (n) => n.map((x) => -x);
  const h = (n) => Math.hypot(n[0], n[2]) || 1;
  for (const [n, s0, d0, s1, d1] of [[N, -1, 1, 1, 1], [neg(N), 1, -1, -1, -1], [M, 1, 1, 1, -1], [neg(M), -1, -1, -1, 1]]) { const C = [c(0, s0, d0), c(1, s0, d0), c(1, s1, d1), c(0, s1, d1)]; for (const i of [0, 1, 2, 0, 2, 3]) out(C[i], n, ((C[i][0] - C[0][0]) * n[2] - (C[i][2] - C[0][2]) * n[0]) / h(n), C[i][1] - C[0][1], row); }
}
/** A part once or as often as `every` says → [[u, v, w, h, depth], …] */
export function places(part, face) {
  if (!part.every) return [[...part.r, part.z || 0.1]];
  const z = face.zones[part.zone], out = [];
  if (!z) return out;
  const cw = (z.x[1] - z.x[0]) / (z.cols || 1), ch = (z.v[1] - z.v[0]) / (z.rows || 1), [w, h, d] = part.s || [0.5, 0.5, 0.3], at = part.at || [0.5, 0];
  for (let r = 0; r < (z.rows || 1); r += part.every[1]) for (let c = 0; c < (z.cols || 1); c += part.every[0]) out.push([z.x[0] + (c + at[0]) * cw - w / 2, z.v[0] + (r + at[1]) * ch, w, h, d]);
  return out;
}
/** Large parts of record k and the boxes behind its boards; out as for walls. low: nothing under 2 m. */
export function boxes(rec, k, faces, T, out, low) {
  const big = (w, h, d) => !low || Math.max(w, h, d) >= 2;
  rec.faces.forEach((f, i) => {
    const F = faces[i];
    for (const p of f.parts || []) {
      if (!LARGE.includes(p.k)) continue;
      if (p.k === 'beam') { if (!low || p.s >= 0.2) beam(out, F, p.r, p.s, p.z, T.colour(p.c)); continue; }
      for (const [u, v, w, h, d] of places(p, f)) {
        if (!big(w, h, d) || (low && Math.min(w, h) < 0.1 && Math.max(w, h) > 2)) continue;      // (low: bars thinner than a pixel would flicker; the frames of the windows, drawn in the wall, stand for them)
        const row = T.colour(p.c || rec.base), r = [u, v, w, h];
        if (p.k === 'canopy') block(out, F, r, 0, d, row, 'k', p.lamps ? T.colour(p.under || p.c || rec.base, 'soffit', p.lamps) : p.under ? T.colour(p.under) : row);
        else if (p.k === 'balcony') {
          const rail = p.rail || 1.1;
          block(out, F, r, 0, d, row);
          block(out, F, [u, v + h, w, rail], d - 0.06, d, p.front === 'solid' || !p.front ? row : T.colour(p.c || rec.base, 'bars', p.front === 'glass' ? 1.2 : 0.12), 'b');
        } else if (p.k === 'arcade') {
          const gap = p.gap || 4, n = Math.max(1, Math.round((w - p.s[0]) / gap));
          for (let j = 0; j <= n; j++) block(out, F, [u + (w - p.s[0]) * j / n, v, p.s[0], h], 0, d, row, 'kb');
        } else block(out, F, r, 0, d, row, p.k === 'column' ? 'kb' : 'k');
      }
    }
    for (const s of [...(f.signs || []), ...(f.screens || []).map((x) => ({ ...x, side: '#17181a' }))]) {
      const [u, v, w, h] = s.r, z = s.z || 0;
      if (s.k === 'letters' || s.k === 'window' || !big(w, h, z)) continue;
      const row = T.colour(s.side || s.bg || '#55585c');
      if (s.k === 'projecting') block(out, F, [u - z / 2, v, z, h], 0.05, 0.05 + w, row, low ? 'klrtb' : 'klr');
      else if (z >= 0.08) block(out, F, [u, v, w, h], s.back || 0, z, row, 'fk' + (s.of ? (s.of[0] > 0 ? 'l' : '') + (s.of[1] < 1 ? 'r' : '') : ''));
    }
  });
  for (const p of rec.roof || []) {
    if (!ROOF.includes(p.k)) continue;
    const [w, h, d] = p.s, F = alone(faces.ox + p.at[0], faces.oz + p.at[1], p.turn || 0, w), row = T.colour(p.c || rec.base);
    block(out, F, [0, p.v || 0, w, h], -d / 2, d / 2, row, p.k === 'billboard' ? 'fb' : 'b');
  }
  for (const p of rec.sheds || []) shed(out, p, faces, T);
  for (const p of rec.ring || []) ring(out, p, faces, T);
}

// A glazed ring in front of the walls: path = [[x, z], …] its lower outer edge from `at`, left to right; h high, leaning out by `lean`, floor and roof as deep as `deep`.
function ring(out, p, faces, T) {
  const n = p.path.length, c = T.colour(p.c), [low, high] = p.bands || [0.35, 0.3], P = p.path.map(([x, z]) => [x + faces.ox, z + faces.oz]);
  const side = (c, m, w, h, row) => { for (const i of [0, 1, 2, 0, 2, 3]) out(c[i], m, m[1] ? (i === 1 || i === 2 ? w : 0) : (c[i][0] - c[0][0]) * m[2] - (c[i][2] - c[0][2]) * m[0], i > 1 ? h : 0, row); };      // (leaning: u by the place itself)
  const nor = (a, b) => { const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return [-(b[1] - a[1]) / l, (b[0] - a[0]) / l]; }, N = P.slice(1).map((b, i) => nor(P[i], b));
  const at = P.map((q, i) => { const a = N[Math.max(0, i - 1)], b = N[Math.min(n - 2, i)], k = 1 + a[0] * b[0] + a[1] * b[1]; return (d) => [q[0] + (a[0] + b[0]) / k * d, q[1] + (a[1] + b[1]) / k * d]; });
  const pt = (i, v) => { const [x, z] = at[i](p.lean * v / p.h); return [x, p.v + v, z]; }, back = (i, v) => { const [x, z] = at[i](-p.deep); return [x, p.v + v, z]; };
  for (let i = 0; i + 1 < n; i++) {
    const w = Math.hypot(P[i + 1][0] - P[i][0], P[i + 1][1] - P[i][1]), m = [N[i][0], 0, N[i][1]], hg = p.h - low - high;
    const glass = T.add(zoneRow({ x: [0, w], v: [0, hg], k: 'grid', mat: { m: 'plain', c: p.c }, win: p.win, cols: Math.max(1, Math.round(w / p.pane)), rows: 1, src: 0 }, 0.4, {}));
    for (const [y0, y1, row] of [[0, low, c], [low, p.h - high, glass], [p.h - high, p.h, c]]) side([pt(i, y0), pt(i + 1, y0), pt(i + 1, y1), pt(i, y1)], m, w, y1 - y0, row);
    side([back(i, 0), back(i + 1, 0), pt(i + 1, 0), pt(i, 0)], [0, -1, 0], w, p.deep, c);
    side([pt(i, p.h), pt(i + 1, p.h), back(i + 1, p.h), back(i, p.h)], [0, 1, 0], w, p.deep, c);
  }
  for (const [i, j, s] of [[0, 1, -1], [n - 1, n - 2, 1]]) {      // its two ends
    const l = Math.hypot(P[j][0] - P[i][0], P[j][1] - P[i][1]), m = [(P[i][0] - P[j][0]) / l, 0, (P[i][1] - P[j][1]) / l], A = [back(i, 0), pt(i, 0), pt(i, p.h), back(i, p.h)];
    side(s < 0 ? A : [A[1], A[0], A[3], A[2]], m, p.deep, p.h, c);
  }
}
// A glass house over the stairs of the underground, on the square in front of a building: at = its middle, s = [across, height, along], turn = where its open end
// looks. A flat roof that stands out, glass on a tiled foot, the stair down at the open end, a tower for the air on the roof over the closed one.
const SHED = { edge: 0.65, over: 0.32, foot: 0.45 };
const HALL = { w: [0.95, 0.97], sill: 0.015, deep: 0.05, fw: 0.05, frame: '#8d9396', tint: '#7f9094', panes: [1, 1], blinds: 0, lit: 1 };
const shedFront = (p, faces) => { const w = p.s[0] + 2 * SHED.over; return { F: alone(faces.ox + p.at[0], faces.oz + p.at[1], p.turn, w), w, z: p.s[2] / 2 + SHED.over }; };
function shed(out, p, faces, T) {
  const [w, h, l] = p.s, v = p.v || 0, a = p.turn * Math.PI / 180, nx = Math.sin(a), nz = -Math.cos(a), x = faces.ox + p.at[0], z = faces.oz + p.at[1], c = p.c || '#cfd1cf', steel = p.side || '#a9aeb0', under = h - SHED.edge;
  const { F, w: W, z: Z } = shedFront(p, faces), row = T.colour(c), add = (q) => T.add(zoneRow({ src: 0, ...q }, 0.3, {}));
  block(out, F, [0, v + under, W, SHED.edge], -Z, Z, row, '', T.colour(steel, 'soffit', 1.8));
  // a side: turned by `by` degrees, `off` metres from the middle; stripes [from, to, zone]
  const side = (by, off, wide, stripes) => {
    const b = a + by * Math.PI / 180, mx = Math.sin(b), mz = -Math.cos(b), S = alone(x + mx * off, z + mz * off, p.turn + by, wide).seg[0];
    for (const [y0, y1, q] of stripes) { const A = spot(S, 0, 0), B = spot(S, wide, 0); quad(out, [[A[0], v + y0, A[1]], [B[0], v + y0, B[1]], [B[0], v + y1, B[1]], [A[0], v + y1, A[1]]], [mx, 0, mz], wide, y1 - y0, add({ x: [0, wide], v: [0, y1 - y0], ...q })); }
  };
  const tiles = { k: 'blank', mat: { m: 'tile', c: '#d4d5d1', j: '#a9aaa6', mod: [0.2, 0.2], jw: 0.012 } }, metal = { m: 'metal_panel', c: steel, j: '#7f8587', mod: [1.2, 0], jw: 0.02 };
  const glass = { k: 'shop', mat: metal, win: HALL, cols: Math.max(1, Math.round(l / 1.3)), rows: 1, room: 10, deep: Math.max(2, w - 0.6) };
  for (const by of [90, -90]) side(by, w / 2, l, [[0, SHED.foot, tiles], [SHED.foot, under, glass]]);
  side(180, l / 2, w, [[0, SHED.foot, tiles], [SHED.foot, under, p.end === 'glass' ? { ...glass, cols: 2, deep: l - 0.6 } : { k: 'blank', mat: metal }]]);
  side(0, l / 2, w, [[0, under, { k: 'stair_down', mat: metal, win: { ...HALL, w: [0.9, 0.98], sill: 0 }, cols: 1, rows: 1 }]]);
  if (p.tower) {
    const [tw, th, tl] = p.tower, at = -l / 2 + tl / 2 + 0.3, box = (y0, y1, r) => { const G = alone(x + nx * at, z + nz * at, p.turn, tw); block(out, G, [0, v + y0, tw, y1 - y0], -tl / 2, tl / 2, r, 'b'); };
    // a glazed ridge in the roof: two slopes and two gables
    const ridge = l - tl - 1.2, G = alone(x + nx * (at + tl / 2 + 0.4 + ridge / 2), z + nz * (at + tl / 2 + 0.4 + ridge / 2), p.turn + 90, ridge), s = G.seg[0], hw = w * 0.27, hh = 0.5, n = Math.hypot(hw, hh);
    const pane = add({ x: [0, ridge], v: [0, n], k: 'grid', mat: { m: 'plain', c: '#a9b2b5' }, win: { ...HALL, tint: '#a3b4b8', lit: 0 }, cols: Math.max(2, Math.round(ridge / 0.8)), rows: 1 }), at3 = (u, d, y) => { const q = spot(s, u, d); return [q[0], v + h + y, q[1]]; };
    quad(out, [at3(0, hw, 0), at3(ridge, hw, 0), at3(ridge, 0, hh), at3(0, 0, hh)], [s.nx * hh / n, hw / n, s.nz * hh / n], ridge, n, pane);
    quad(out, [at3(ridge, -hw, 0), at3(0, -hw, 0), at3(0, 0, hh), at3(ridge, 0, hh)], [-s.nx * hh / n, hw / n, -s.nz * hh / n], ridge, n, pane);
    for (const [u, d, k] of [[0, -hw, -1], [ridge, hw, 1]]) [at3(u, d, 0), at3(u, -d, 0), at3(u, 0, hh)].forEach((q, i) => out(q, [s.dx * k, 0, s.dz * k], [0, 2 * hw, hw][i], i > 1 ? hh : 0, T.colour(steel)));
    box(h, h + th * 0.62, T.colour('#b4b9bb')); box(h + th * 0.62, h + th - 0.12, add({ x: [0, 99], v: [0, 99], k: 'blank', mat: { m: 'louver', c: '#a4a9ab', j: '#3c4042', mod: [0, 0.16], sh: 0.6, dir: 'h' } })); box(h + th - 0.12, h + th, T.colour('#c3c7c8'));
  }
}

/** Small parts of record k: calls put(16 numbers). */
export function small(rec, k, faces, put) {
  const one = (F, u, v, w, h, d, kind, c, seed, tilt = 0, off = 0) => {
    const s = F.seg.find((x) => u + w / 2 <= x.u0 + x.len) || F.seg[F.seg.length - 1], [x, z] = spot(s, u + w / 2, off + d / 2);
    put([x, v + h / 2, z, s.nx, s.nz, tilt, w, h, d, ...rgb(c), SMALL[kind] || 0, seed, Math.min(80, 18 + 22 * Math.max(w, h, d)), 0]);
  };
  rec.faces.forEach((f, i) => (f.parts || []).forEach((p, j) => {
    if (LARGE.includes(p.k)) return;
    const c = p.c || rec.base;
    places(p, f).forEach(([u, v, w, h, d], q) => {
      const seed = chance(rec.seed, i * 64 + j, q), F = faces[i], off = p.o || 0;
      if (p.k === 'fire_stair') {                                 // per storey a landing at each end, a flight between them and a rail
        const rows = p.rows || Math.max(1, Math.round(h / 3.2)), H = h / rows, L = Math.min(1.1, w * 0.25), run = w - 2 * L, slope = Math.atan2(H, run);
        for (let r = 0; r < rows; r++) {
          const y = v + r * H, right = r % 2 === 0;
          one(F, u, y, L, 0.1, d, 'box', c, seed); one(F, u + w - L, y, L, 0.1, d, 'box', c, seed);
          one(F, u + w / 2 - Math.hypot(run, H) / 2, y + H / 2 - 0.06, Math.hypot(run, H), 0.12, d * 0.8, 'box', c, seed, right ? slope : -slope);
          one(F, u, y + 0.1, L, 1, d, 'rail', c, seed); one(F, u + w - L, y + 0.1, L, 1, d, 'rail', c, seed);
        }
        one(F, u, v, 0.1, h, 0.1, 'pipe', c, seed, 0, d - 0.1); one(F, u + w - 0.1, v, 0.1, h, 0.1, 'pipe', c, seed, 0, d - 0.1);
      } else if (p.k === 'rail') { const n = Math.max(1, Math.round(w / 2)); for (let r = 0; r < n; r++) one(F, u + w * r / n, v, w / n, h, d, 'rail', c, seed, 0, off); }
      else if (p.k === 'lamp') {                                  // a floodlight at the end of its arm
        const n = p.n || 1, up = h > w, l = up ? h : w, a = Math.min(0.42, l / n * 0.6), t = Math.min(0.3, h, d), H = up ? a * 0.7 : Math.min(h, 0.34);
        for (let r = 0; r < n; r++) {
          const m = l * (r + 0.5) / n, x = up ? u + (w - a) / 2 : u + m - a / 2, y = up ? v + m - H / 2 : v + (h - H) / 2, q = chance(rec.seed, j, r);
          one(F, x, y, a, H, t, 'lamp', c, q, 0, off + d - t);
          if (d - t > 0.1) one(F, x + a / 2 - 0.025, y + H / 2 - 0.025, 0.05, 0.05, d - t, 'box', '#55595c', q, 0, off);
        }
      } else if (p.n > 1) for (let r = 0; r < p.n; r++) { const up = h > w, l = up ? h : w, a = p.s ? (up ? p.s[1] : p.s[0]) : Math.min(0.35, l / p.n * 0.6), t = (l - a) * r / (p.n - 1); one(F, up ? u : u + t, up ? v + t : v, up ? w : a, up ? a : h, d, p.k, c, chance(rec.seed, j, r), 0, off); }
      else one(F, u, v, w, h, d, p.k, c, seed, 0, off);
    });
  }));
  (rec.roof || []).forEach((p, j) => {
    if (ROOF.includes(p.k)) return;
    const [w, h, d] = p.s; one(alone(faces.ox + p.at[0], faces.oz + p.at[1], p.turn || 0, w), 0, p.v || 0, w, h, d, p.k, p.c || rec.base, chance(rec.seed, 900, j), 0, -d / 2);
  });
}

// ---- boards and letters

const wide = (s) => { let w = 0; for (const c of s) w += c.codePointAt(0) > 0x2e7f ? 1 : c === ' ' ? 0.35 : /[A-Z@&%WM]/.test(c) ? 0.72 : 0.56; return w; };
/** How high a letter of this text stands on a board of w × h metres, in metres. */
export function letterSize(lines, dir, w, h) {
  const n = lines.length, long = Math.max(...lines.map(wide), 0.5);
  return dir === 'v' ? Math.min(w / n * 0.92, h * 0.94 / Math.max(...lines.map((l) => [...l].length), 1)) : Math.min(h / n * 0.9, w * 0.94 / (long * 0.8));
}
/** Places for the items (w, h in pixels) in a picture of at most px: shelves, highest first. → { w, h } or null if they do not fit; writes x and y. */
function pack(items, [W, H]) {
  let x = 8, y = 0, row = 8;                                      // (the first square stays empty: boards without letters look there)
  for (const it of [...items].sort((a, b) => b.h - a.h || b.w - a.w)) {
    if (it.w > W) return null;
    if (x + it.w > W) { x = 0; y += row + 4; row = 0; }
    if (y + it.h > H) return null;
    it.x = x; it.y = y; x += it.w + 4; row = Math.max(row, it.h);
  }
  let h = 64; while (h < y + row) h *= 2;
  return { w: W, h: Math.min(h, H) };
}
/**
 * Boards and screens of the records (faces: facesOf of each). px: the picture may be so large, [width, height]. → { boards, plan } (see make)
 */
export function boards(recs, faces, px) {
  const Q = [], items = new Map();
  const letters = (t, dir, w, h, f, low, turn) => {                     // → the item for this text on a board of this size
    const key = JSON.stringify([t, dir, f || 'b', Math.round(w * 20), Math.round(h * 20), turn]);
    if (!items.has(key)) { const m = letterSize(t, dir, w, h); items.set(key, { lines: t, dir, turn, f: f || 'b', bw: w, bh: h, per: Math.min(Math.max(m * (low ? 90 : 56), 32), 128) / m }); }
    return items.get(key);
  };
  const push = (k, F, [u, v, w, h], z, kind, fg, bg, more = {}) => {
    const of = more.of || [0, 1], full = w / (of[1] - of[0]);     // (a board that goes round a corner is several pieces, each with its share of the letters)
    for (const S of strips(F, u, u + w, z)) {
      const a = spot(S.s, S.a, z), b = spot(S.s, S.b, z), t0 = of[0] + (S.u0 - u) / full, t1 = of[0] + (S.u1 - u) / full;
      Q.push({ k, c: [[a[0], v, a[1]], [b[0], v, b[1]], [b[0], v + h, b[1]], [a[0], v + h, a[1]]], n: [S.s.nx, 0, S.s.nz], at: [t0 * full, t1 * full, full, h], t: [t0, t1], strip: more.strip || [0, 1], item: more.item || null, fg: rgb(fg), bg: rgb(bg), kind: [kind, more.lit || 0, more.p || 0, more.seed || 0] });
    }
  };
  // one board with its lines; a line with a colour of its own is a strip of its own
  const board = (k, F, r, z, s, seed, up) => {
    const lines = (s.t || []).map((l) => (Array.isArray(l) ? l : [l, s.fg])), t = lines.map((l) => l[0]), full = s.of ? r[2] / (s.of[1] - s.of[0]) : r[2];
    const item = t.length ? letters(t, s.d || 'h', full, r[3], s.f, up < 8, s.turn ? true : undefined) : null, more = { of: s.of, lit: +s.lit || 0, seed, item, p: s.p || 0 }, kind = s.k === 'letters' || !s.bg ? BOARD.letters : BOARD.board;
    if (kind === BOARD.letters && !item) return;
    const n = lines.length;
    if (n < 2 || lines.every((l) => l[1] === lines[0][1])) return push(k, F, r, z, kind, lines[0] ? lines[0][1] : s.fg, s.bg, more);
    lines.forEach((l, i) => {
      if (s.d === 'v') { const of = s.of || [0, 1], a = Math.max(of[0], (n - 1 - i) / n), b = Math.min(of[1], (n - i) / n); if (b > a) push(k, F, [r[0] + (a - of[0]) * full, r[1], (b - a) * full, r[3]], z, kind, l[1], s.bg, { ...more, of: [a, b] }); }
      else push(k, F, [r[0], r[1] + r[3] * (n - 1 - i) / n, r[2], r[3] / n], z, kind, l[1], s.bg, { ...more, strip: [(n - 1 - i) / n, (n - i) / n] });
    });
  };
  recs.forEach((rec, k) => {
    const FF = faces[k];
    rec.faces.forEach((f, i) => {
      const F = FF[i];
      (f.signs || []).forEach((s, j) => {
        const [u, v, w, h] = s.r, seed = s.seed ?? chance(rec.seed, 300 + i, j), up = v - Math.min(...(f.foot || [0, 0]));
        if (s.k !== 'projecting') return board(k, F, s.r, Math.max(0.05, s.z || 0.05), s, seed, up);
        // two boards back to back, at right angles to the wall
        const S = F.seg.find((x) => u <= x.u0 + x.len) || F.seg[F.seg.length - 1], half = (s.z || 0.2) / 2, a = 0.05, b = 0.05 + w;
        for (const e of [-1, 1]) {                                // -1: seen from the left (its left-hand end is at the wall), 1: from the right
          const from = spot(S, u + e * half, e < 0 ? a : b), to = spot(S, u + e * half, e < 0 ? b : a), dx = (to[0] - from[0]) / w, dz = (to[1] - from[1]) / w;
          board(k, { seg: [{ ax: from[0], az: from[1], dx, dz, nx: -dz, nz: dx, u0: 0, len: w }], len: w }, [0, v, w, h], 0, s, seed, up);
        }
      });
      (f.screens || []).forEach((s, j) => {
        const [u, v, w, h] = s.r, rim = s.rim || 0, z = Math.max(0.05, s.z || 0.05), of = s.of || [0, 1], l = of[0] > 0 ? 0 : rim, r = of[1] < 1 ? 0 : rim;
        if (rim) push(k, F, s.r, z, BOARD.board, '#17181a', '#17181a');
        push(k, F, [u + l, v + rim, w - l - r, h - 2 * rim], z + (rim ? 0.04 : 0), BOARD.screen, '#ffffff', '#101216', { of: s.of, lit: s.lit == null ? 1 : s.lit, p: s.p || 0, seed: s.seed == null ? chance(rec.seed, 500 + i, j) : s.seed });
      });
    });
    for (const p of rec.roof || []) if (p.k === 'billboard') board(k, alone(FF.ox + p.at[0], FF.oz + p.at[1], p.turn || 0, p.s[0]), [0, p.v || 0, p.s[0], p.s[1]], p.s[2] / 2, { bg: '#c9ccd0', ...p, k: 'rooftop' }, chance(rec.seed, 700), 99);
    for (const p of rec.sheds || []) for (const q of p.signs || []) {     // on the edge of its roof, metres from the left end and from the lower edge
      const { F, z } = shedFront(p, FF);
      board(k, F, [q.r[0], (p.v || 0) + p.s[1] - SHED.edge + q.r[1], q.r[2], q.r[3]], z + 0.05, { ...q, k: 'fascia' }, 0.5, 3);
    }
  });
  if (!Q.length) return { boards: null, plan: null };
  const list = [...items.values()];
  let size = null;
  for (let f = 1; list.length && !size && f > 0.05; f *= 0.9) {   // all smaller by the same share until they fit
    for (const it of list) { const l = Math.min(1, 1024 / (it.per * f * Math.max(it.bw, it.bh))); it.w = Math.max(8, Math.ceil(it.per * f * l * it.bw / 4) * 4); it.h = Math.max(8, Math.ceil(it.per * f * l * it.bh / 4) * 4); }
    size = pack(list, px);
  }
  const n = Q.length * 4, B = { n, pos: new Float32Array(n * 3), nrm: new Int8Array(n * 3), uv: new Float32Array(n * 2), at: new Float32Array(n * 4), fg: new Float32Array(n * 3), bg: new Float32Array(n * 3), kind: new Float32Array(n * 4), own: new Uint16Array(n), index: new Uint16Array(Q.length * 6) };
  Q.forEach((q, i) => {
    const it = size && q.item;
    for (let c = 0; c < 4; c++) {
      const o = i * 4 + c, r = c === 1 || c === 2, up = c > 1;
      B.pos.set(q.c[c], o * 3); B.nrm.set(q.n.map((x) => Math.round(x * 127)), o * 3); B.fg.set(q.fg, o * 3); B.bg.set(q.bg, o * 3); B.kind.set(q.kind, o * 4); B.own[o] = q.k;
      const H = q.at[3] / (q.strip[1] - q.strip[0]);
      B.at.set([q.at[r ? 1 : 0], q.strip[up ? 1 : 0] * H, q.at[2], H], o * 4);
      B.uv.set(it ? [(it.x + it.w * q.t[r ? 1 : 0]) / size.w, (it.y + it.h * (1 - q.strip[up ? 1 : 0])) / size.h] : size ? [2 / size.w, 2 / size.h] : [0, 0], o * 2);
    }
    B.index.set([0, 1, 2, 0, 2, 3].map((c) => i * 4 + c), i * 6);
  });
  return { boards: B, plan: size ? { w: size.w, h: size.h, items: list.map(({ x, y, w, h, lines, dir, turn, f }) => ({ x, y, w, h, lines, dir, turn, f })) } : null };
}

/**
 * All that is drawn for the dressed buildings of a tile.
 * job: { ox, oz, n, pos, own (from collect), recs (from open, in the order of own), low, px: [width, height] of the letter picture at most }
 * → { bad: [places in recs] } when the walls of these buildings are not where the record says: the caller asks again without them and they stay published; else
 *   { body: { n corners, pos ×3, nrm Int8 ×3, uv ×2, zone Uint16, own Uint16 }, table: { w, h, data Float32 ×4 }, small, boards, plan }
 */
export function make(job) {
  const { ox, oz, recs, low } = job, T = table(recs), pos = [], nrm = [], uv = [], zone = [], own = [], sd = [], so = [], tris = recs.map(() => []);
  const faces = recs.map((rec) => Object.assign(facesOf(rec, ox, oz), { ox: rec.at[0] - ox, oz: rec.at[1] - oz }));
  for (let f = 0; f < job.n; f++) tris[job.own[f]].push(job.pos.subarray(f * 9, f * 9 + 9));
  const off = recs.map((_, k) => k).filter((k) => !(found(tris[k], faces[k]) >= FOUND));
  if (off.length) return { bad: off };
  recs.forEach((rec, k) => {
    const out = (p, n, u, v, row) => { pos.push(p[0], p[1], p[2]); nrm.push(Math.round(n[0] * 127), Math.round(n[1] * 127), Math.round(n[2] * 127)); uv.push(u, v); zone.push(row); own.push(k); };
    walls(rec, k, tris[k], faces[k], T, out);
    boxes(rec, k, faces[k], T, out, low);
    small(rec, k, faces[k], (a) => { if (low && Math.max(a[6], a[7], a[8]) <= 0.1) return; sd.push(...a); so.push(k); });
  });
  const B = boards(recs, faces, job.px || (low ? [1024, 1024] : [2048, 1024]));
  return {
    body: { n: own.length, pos: Float32Array.from(pos), nrm: Int8Array.from(nrm), uv: Float32Array.from(uv), zone: Uint16Array.from(zone), own: Uint16Array.from(own) },
    table: T.done(), small: { n: so.length, data: Float32Array.from(sd), own: Uint16Array.from(so) }, boards: B.boards, plan: B.plan,
  };
}
/** The buffers in a job or a result, for handing it over without a copy. */
export function buffers(o, out = new Set()) {
  if (ArrayBuffer.isView(o)) out.add(o.buffer);
  else if (o && typeof o === 'object') for (const k in o) if (k !== 'recs') buffers(o[k], out);
  return out;
}
