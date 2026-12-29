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
export const SMALL_N = 16;            // numbers per small part

const bad = (v) => !Array.isArray(v) || v.some((x) => !Number.isFinite(x));
/** '#rrggbb' → [r, g, b], linear, 0 … 1; anything else gives a middle grey. */
export function rgb(hex) {
  const m = /^#([0-9a-f]{6})$/i.exec(hex || '');
  if (!m) return [0.4, 0.4, 0.4];
  const n = parseInt(m[1], 16);
  return [n >> 16, (n >> 8) & 255, n & 255].map((c) => { c /= 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; });
}

/**
 * The buildings of a pack that can be used, each by itself from then on: the numbers of its materials and windows (mat, win) are replaced by what
 * they stand for. A record that does not hold together, or with skip, is left out; a pack of another version gives none.
 */
export function open(pack) {
  const out = [];
  if (!pack || pack.v !== VERSION || !Array.isArray(pack.buildings)) return out;
  const M = pack.mats || [], W = pack.wins || [], mat = (i) => M[i] || null, win = (i) => W[i] || null;
  for (const b of pack.buildings) {
    if (!b || b.skip || bad(b.at) || bad(b.box) || b.box.length !== 4 || !(b.h > 0)) continue;
    const rest = b.rest || {};
    out.push({ ...b, seed: b.seed | 0, rest: { ...rest, mat: mat(rest.mat), win: win(rest.win) },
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

// ---- the steps of make(), each by itself for the tests. (So far the simplest result that holds: everything lies in the plain grey zone 0.)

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
    return { i, seg, len: u };
  });
}
/** The face a wall triangle lies on: P its 9 numbers → { face, seg } (numbers), or null. */
export function faceOf(P, faces) { return null; }
/** A triangle cut at the borders of the zones of its face: tri = [u, v]×3 → [{ zone, uv: [u, v]×3 }], zone -1: no zone there. */
export function cut(tri, zones) { return [{ zone: -1, uv: tri }]; }
/** The rows of the table for the records of a job → { h, data, first: per record the row of its face zones, … }. Row 0: plain grey. */
export function table(recs) {
  const data = new Float32Array(TEXELS * 4);
  data.set([0, 0, 0, 0, 1e4, 1e4, 0, 0], 0);
  data.set([0.4, 0.4, 0.4, -1], 16); data.set([0.3, 0.3, 0.3, 0], 20);
  return { w: TEXELS, h: 1, data };
}
/** Large parts as triangles for the body: [{ pos, nrm, uv, zone, own }] as in body. */
export function boxes(recs, ox, oz, low) { return []; }
/** Small parts → { n, data: SMALL_N numbers each, own }. */
export function small(recs, ox, oz) { return { n: 0, data: new Float32Array(0), own: new Uint16Array(0) }; }
/** Boards and screens → { boards, plan } (see make). px: the picture may be so large, [width, height]. */
export function boards(recs, ox, oz, px) { return { boards: null, plan: null }; }

/**
 * All that is drawn for the dressed buildings of a tile.
 * job: { ox, oz, n, pos, own (from collect), recs (from open, in the order of own), low, px: [width, height] of the letter picture at most }
 * → { body: { n corners, pos ×3, nrm Int8 ×3, uv ×2, zone Uint16, own Uint16 }, table: { w, h, data Float32 ×4 }, small, boards, plan }
 */
export function make(job) {
  const n = job.n * 3, P = job.pos, nrm = new Int8Array(n * 3), uv = new Float32Array(n * 2), zone = new Uint16Array(n), own = new Uint16Array(n);
  for (let f = 0; f < job.n; f++) {
    const o = f * 9, ux = P[o + 3] - P[o], uy = P[o + 4] - P[o + 1], uz = P[o + 5] - P[o + 2], vx = P[o + 6] - P[o], vy = P[o + 7] - P[o + 1], vz = P[o + 8] - P[o + 2];
    const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx, l = Math.sqrt(nx * nx + ny * ny + nz * nz) || 1, h = Math.sqrt(nx * nx + nz * nz) || 1;
    for (let c = 0; c < 3; c++) {
      const v = f * 3 + c;
      nrm[v * 3] = Math.round(nx / l * 127); nrm[v * 3 + 1] = Math.round(ny / l * 127); nrm[v * 3 + 2] = Math.round(nz / l * 127);
      uv[v * 2] = (P[v * 3] * nz - P[v * 3 + 2] * nx) / h; uv[v * 2 + 1] = P[v * 3 + 1];
      own[v] = job.own[f];
    }
  }
  const B = boards(job.recs, job.ox, job.oz, job.px);
  return { body: { n, pos: P, nrm, uv, zone, own }, table: table(job.recs), small: small(job.recs, job.ox, job.oz), boards: B.boards, plan: B.plan };
}
/** The buffers in a job or a result, for handing it over without a copy. */
export function buffers(o, out = new Set()) {
  if (ArrayBuffer.isView(o)) out.add(o.buffer);
  else if (o && typeof o === 'object') for (const k in o) if (k !== 'recs') buffers(o[k], out);
  return out;
}
