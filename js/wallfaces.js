// Retaining walls as one sees them: the faces that close the steps of the ground (js/cellwalls.js), their copings, what stands on
// top of them and what hangs down. In the cell worker; no three.js.
//
// Where a wall stands, how high it is and how it leans is measured (js/walldata.js). What it is made of nobody has written down but for
// a few: look() of walldata.js gives what is usual for the place, the use, the height and the lean. Each wall has a tone, an age and a
// size of block of its own, from a number that belongs to its place, so the same wall looks the same whichever cell draws it.
// Walls of rivers and tracks are not drawn here (others do), nor banks (those are slopes of the ground).
import { openFor } from './wallways.js?v=10';
import { C, GROUND, GROUND_PERIOD } from './surfaces.js?v=10';
import { stands } from './cellwalls.js?v=10';
import { hash2 as mix } from './meshwriter.js?v=10';

const hash2 = (x, z) => mix(x, z) / 4294967296;      // 0 … 1

const LIFT = [0.06, 0.10, 0.08, 0.05, 0.06, 0.04, 0.12, 0.08, 0.05, 0.05, 0.03, 0.03, 0.03];     // how far a coping stands above the ground behind it, by material
// (never 0: the layers of the ground lie up to 12 mm apart, and the lower ones would show at the rim)
const COPE = [0.25, 0.28, 0.24, 0.30, 0.22, 0.15, 0.35, 0.25, 0.25, 0.30, 0.1, 0.1, 0.1];
const MOUTH = 8;

// surface, the layer it uses and the size of its pattern (1: as painted), by material of walldata.js
function skin(m, r) {
  switch (m) {
    case 1: return [C.kenchi, GROUND.KENCHI, 0.85 + 0.3 * r];
    case 2: return [C.kenchiStone, GROUND.KENCHI, 0.62 + 0.3 * r];
    case 3: return [C.oya, GROUND.OYA, 0.92 + 0.16 * r];
    case 4: return [C.rubble, GROUND.RUBBLE, 0.6 + 0.35 * r];
    case 5: return [C.hollow, GROUND.BLOCK, 1];
    case 6: return [C.masonry, GROUND.MASONRY, 0.8 + 0.3 * r];
    case 7: return [C.pattern, GROUND.BLOCK, 1.5 + 0.9 * r];
    case 8: return [C.rubble, GROUND.RUBBLE, 1.05 + 0.6 * r];
    case 9: return [C.frame, GROUND.FRAME, 0.8 + 0.3 * r];
    case 10: return [C.lawn, -1, 1];
    case 11: return [C.sprayed, -1, 1];
    case 12: return [C.rock, -1, 1];
    default: return [C.revet, GROUND.REVET, 0.7 + 0.4 * r];
  }
}
const clamp = (v) => (v < 0 ? 0 : v > 255 ? 255 : v);

/** Behind what g holds: all of `fine` */
export function append(g, fine) {
  const base = g.nv;
  for (let v = 0, k = 0; v < fine.nv; v++, k += 3) {
    g.mt = fine.m[v]; g.rk = fine.r[v]; g.av = null;
    const i = g.v(fine.p[k], fine.p[k + 1], fine.p[k + 2], 0, 0, 0, fine.c[k], fine.c[k + 1], fine.c[k + 2]), j = i * 3;
    g.n[j] = fine.n[k]; g.n[j + 1] = fine.n[k + 1]; g.n[j + 2] = fine.n[k + 2]; g.t[i * 2] = fine.t[v * 2]; g.t[i * 2 + 1] = fine.t[v * 2 + 1];
  }
  for (let k = 0; k < fine.ni; k += 3) g.tri(base + fine.i[k], base + fine.i[k + 1], base + fine.i[k + 2]);
  g.rk = 0;
}
// What is seen from near by only is drawn for the squares of a cell (QUADS along its side) that the camera is near to: m, the mesh that
// holds it at its end (the last n indices), has it sorted by square; m.quads: how many indices each has, m.quadB: the sphere around each.
export const QUADS = 4;
export function byQuads(m, n, cell) {
  const I = m.a.index, P = m.a.position || m.a.p, from = I.length - n, sx = (cell.x1 - cell.x0) / QUADS, sz = (cell.z1 - cell.z0) / QUADS, num = new Uint32Array(QUADS * QUADS), at = new Uint32Array(QUADS * QUADS), of = new Uint8Array(n / 3), lim = (v) => Math.max(0, Math.min(QUADS - 1, Math.floor(v)));
  for (let t = 0, k = from; k < I.length; k += 3, t++) { const v = I[k] * 3, q = of[t] = lim((P[v + 2] + cell.oz - cell.z0) / sz) * QUADS + lim((P[v] + cell.ox - cell.x0) / sx); num[q] += 3; }
  for (let q = 1; q < num.length; q++) at[q] = at[q - 1] + num[q - 1];
  const old = I.slice(from);
  for (let t = 0; t < of.length; t++) { const o = from + at[of[t]]; at[of[t]] += 3; I[o] = old[t * 3]; I[o + 1] = old[t * 3 + 1]; I[o + 2] = old[t * 3 + 2]; }
  m.quads = num; m.quadB = new Float32Array(num.length * 4);
  for (let q = 0, k = from; q < num.length; k += num[q++]) if (num[q]) m.quadB.set(ballOf(I, P, k, k + num[q]), q * 4);
}
/** A sphere around the triangles of the indices from … to: [x, y, z, radius]; BALL_BOX: the box around them, [x0, z0, x1, z1, the highest y] */
export const BALL_BOX = [0, 0, 0, 0, 0];
export function ballOf(I, P, from, to) {
  let x0 = Infinity, y0 = Infinity, z0 = Infinity, x1 = -Infinity, y1 = -Infinity, z1 = -Infinity, r = 0;
  for (let k = from; k < to; k++) { const o = I[k] * 3, x = P[o], y = P[o + 1], z = P[o + 2]; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; if (z < z0) z0 = z; if (z > z1) z1 = z; }
  const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2, cz = (z0 + z1) / 2;
  for (let k = from; k < to; k++) { const o = I[k] * 3, x = P[o] - cx, y = P[o + 1] - cy, z = P[o + 2] - cz, d = x * x + y * y + z * z; if (d > r) r = d; }
  BALL_BOX[0] = x0; BALL_BOX[1] = z0; BALL_BOX[2] = x1; BALL_BOX[3] = z1; BALL_BOX[4] = y1;
  return [cx, cy, cz, Math.sqrt(r) + 0.01];
}
/** Draws the walls of a cell into g, and into `fine` what is seen from near by only (rails, posts, plants). walls: those of its map tile. A generator (one step per some walls); → number of triangles */
export function* buildWalls(g, fine, cell, walls) {
  const n0 = g.ni, list = [], x0 = cell.x0, z0 = cell.z0, x1 = cell.x1, z1 = cell.z1;
  walls.each(x0 - 2, z0 - 2, x1 + 2, z1 + 2, (p) => { if (stands(walls, p) && !walls.bank(p)) list.push(p); });
  // the mouths of tunnels in these walls
  const mouths = [];
  for (let j = 0, o = walls.open; j < walls.openings; j++) { const q = j * 8; if (o[q + 2] === MOUTH && o[q] > x0 - 20 && o[q] < x1 + 20 && o[q + 1] > z0 - 20 && o[q + 1] < z1 + 20) mouths.push(q); }
  let t = 0;
  for (const p of list) {
    if ((++t & 15) === 0) yield;
    const L = walls.look(p), k = walls.first[p], e = walls.end1[p] > 2 && walls.end1[p] < 7 ? k + walls.count[p] - 1 : k, sx = walls.P[e * 2], sz = walls.P[e * 2 + 1];
    // (a chain of parts is one wall: it keeps the look of its place)
    const r = hash2(sx * 7.31, sz * 3.17), r2 = hash2(sz * 5.77, sx * 2.39), S = skin(walls.mark[p] === 5 || walls.mark[p] === 3 ? 0 : L.material, r);
    walls.strip(p, x0, z0, x1, z1, (s) => { for (const q of openFor(cell, plain(s))) { face(g, fine, cell, walls, p, rooted(cell, q, walls.run[p] < 0.5 ? 0.5 : 1), L, S, r, r2, mouths); if (walls.mark[p] !== 5 && !abutted(cell, walls, p)) stop(cell, walls, p, q); } });
  }
  return (g.ni - n0) / 3;
}
// Nobody climbs a wall or falls down it (js/world.js: _fencePush): lines with the height of the foot and of the head
const STEP = 0.45;
function stop(cell, W, p, S) {
  const n = S.length / 9, run = W.run[p] / 2, deep = W.run[p] < 0.5 ? 0.5 : 1;
  let pts = [], y = [], top = [];
  const end = () => { if (y.length > 1) cell.barriers.push({ pts: Float64Array.from(pts), y: Float32Array.from(y), top: Float32Array.from(top), run }); pts = []; y = []; top = []; };
  for (let i = 0; i < n; i++) {
    const o = i * 9, f = S[o + 1] + deep;
    if (S[o + 4] - f < STEP) { end(); continue; }
    pts.push((S[o] + S[o + 3]) / 2, (S[o + 2] + S[o + 5]) / 2); y.push(f); top.push(S[o + 4]);
  }
  end();
}
// The strip without the points that change nothing (less than THIN to the side, up or down): fewer triangles, the same wall
const THIN = 0.09, AHEAD = 0.08, SLACK = [0.5, 0.25, 0.5, 1, 1, 1];
function plain(S) {
  // (the foot is in the ground, 0.5 m or more: its height may be out by a good part of that)
  const n = S.length / 9, keep = [0], off = (a, b, i) => {
    const t = (S[i * 9 + 8] - S[a * 9 + 8]) / (S[b * 9 + 8] - S[a * 9 + 8] || 1);
    let m = 0;
    for (let q = 0; q < 6; q++) m = Math.max(m, Math.abs(S[a * 9 + q] + (S[b * 9 + q] - S[a * 9 + q]) * t - S[i * 9 + q]) * SLACK[q]);
    return m;
  };
  const cut = (a, b) => { let m = THIN, k = -1; for (let i = a + 1; i < b; i++) { const d = off(a, b, i); if (d > m) { m = d; k = i; } } if (k > 0) { cut(a, k); cut(k, b); } else keep.push(b); };
  cut(0, n - 1);
  const o = new Float32Array(keep.length * 9), m = keep.length;
  keep.forEach((k, i) => o.set(S.subarray(k * 9, k * 9 + 9), i * 9));
  // the face stands a little before the edge of the ground, or that would look out over it here and there
  const px = [], pz = [];
  for (let i = 0; i < m; i++) {
    let nx = 0, nz = 0;
    for (const j of [i - 1, i]) {
      if (j < 0 || j + 1 >= m) continue;
      let ex = 0, ez = 0;
      for (const q of [3, 0]) { ex = o[j * 9 + 9 + q] - o[j * 9 + q]; ez = o[j * 9 + 11 + q] - o[j * 9 + 2 + q]; if (ex * ex + ez * ez > 1e-4) break; }
      const l = Math.sqrt(ex * ex + ez * ez) || 1; nx -= ez / l; nz += ex / l;
    }
    const l = Math.sqrt(nx * nx + nz * nz) || 1; px.push(nx / l * AHEAD); pz.push(nz / l * AHEAD);
  }
  for (let i = 0; i < m; i++) { o[i * 9] += px[i]; o[i * 9 + 2] += pz[i]; o[i * 9 + 3] += px[i]; o[i * 9 + 5] += pz[i]; }
  return o;
}
// Is it an abutment under the end of a bridge? Its face is drawn (or one would look into the ground below the street), but the street goes over it: it
// stops nobody, what the bridge has there does (js/spans.js)
function abutted(cell, W, p) {
  if (W.mark[p] !== 4) return false;
  const k = W.first[p] + (W.count[p] >> 1), x = W.P[k * 2], z = W.P[k * 2 + 1], x2 = W.P[k * 2 - 2], z2 = W.P[k * 2 - 1], mx = (x + x2) / 2, mz = (z + z2) / 2;
  for (const d of cell.decks) if (d.pts && mx > d.x0 - 1.5 && mx < d.x1 + 1.5 && mz > d.z0 - 1.5 && mz < d.z1 + 1.5 && !d.rail) {
    const e = d.pts.length - 2;
    if (Math.hypot(d.pts[0] - mx, d.pts[1] - mz) < 3 || Math.hypot(d.pts[e] - mx, d.pts[e + 1] - mz) < 3) return true;
  }
  return false;
}

// The foot of a wall follows the measured line of the wall; where the ground in front of it, as the game draws it, lies lower than that
// (a bank between two walls, a bend of the coarse surface), the face goes on down into it. (Drawn only: who runs against it meets the same line as before.)
const REACH = 5;
function rooted(cell, S, D) {
  const n = S.length / 9, lat = cell.lat; let o = null;
  for (let i = 0; i + 1 < n; i++) {
    const a = i * 9, b = a + 9, ex = S[b] - S[a], ez = S[b + 2] - S[a + 2], l = Math.sqrt(ex * ex + ez * ez);
    if (l < 0.02 || (S[a + 4] - S[a + 1] < 0.52 && S[b + 4] - S[b + 1] < 0.52)) continue;
    const m = Math.max(1, Math.ceil(l / 1.5)), nx = -ez / l * 0.2, nz = ex / l * 0.2; let d = 0;
    for (let k = 0; k <= m; k++) { const t = k / m, h = lat.heightAt(S[a] + ex * t + nx, S[a + 2] + ez * t + nz) - 0.4 - D * 0.6 - S[a + 1] - (S[b + 1] - S[a + 1]) * t; if (h < d) d = h; }
    if (!(d < -0.02 - 0.4) || d < -REACH) continue;
    if (!o) o = S.slice();
    for (const q of [a, b]) o[q + 1] = Math.min(o[q + 1], S[q + 1] + d);
  }
  return o || S;
}
function face(g, fine, cell, W, p, S, L, skn, r, r2, mouths) {
  const n = S.length / 9, ox = cell.ox, oz = cell.oz, [c, layer, size] = skn, inside = W.mark[p] === 5, H = L.height, m = L.material;
  const lift = W.mark[p] === 4 ? -0.05 : inside ? 0.03 : LIFT[m], deep = COPE[m], P = layer >= 0 ? GROUND_PERIOD[layer] * size : 1;
  // tone: lighter or darker, older ones greyer and greener
  const old = Math.min(1, L.age / 70), f = (0.86 + 0.24 * r) * (1.06 - 0.20 * old), F = [f * (1 - 0.03 * old), f * (1 + 0.02 * old), f * (1 - 0.07 * old * r2)];
  const vert = (x, y, z, nx, ny, nz, q, u, w) => { const v = g.v(x - ox, y, z - oz, nx, ny, nz, clamp(c[0] * F[0] * q), clamp(c[1] * F[1] * q), clamp(c[2] * F[2] * q)); if (layer >= 0) g.uv(v, u, w); return v; };
  // (courses are level, whatever the ground does: the pattern hangs on the height above the sea)
  const v0 = Math.ceil(S[4] / P) + 1;
  for (let i = 0; i + 1 < n; i++) {
    const a = i * 9, b = a + 9, ex = S[b + 3] - S[a + 3], ez = S[b + 5] - S[a + 5], fx = S[b] - S[a], fz = S[b + 2] - S[a + 2];
    let l = Math.sqrt(ex * ex + ez * ez), dx = ex, dz = ez;
    if (l < 0.02) { l = Math.sqrt(fx * fx + fz * fz); dx = fx; dz = fz; }
    const ha = S[a + 4] - S[a + 1], hb = S[b + 4] - S[b + 1];
    if (l < 1e-3 || (ha < 0.52 && hb < 0.52)) continue;
    dx /= l; dz /= l;
    // the high side lies to the left of the wall: the face looks to the right
    const lean = Math.hypot(S[a + 3] - S[a], S[a + 5] - S[a + 2]) / Math.max(0.3, ha), q = 1 / Math.sqrt(1 + lean * lean), nx = -dz * q, nz = dx * q, ny = lean * q;
    const u0 = Math.floor(S[a + 8] / P), ua = S[a + 8] / P - u0, ub = S[b + 8] / P - u0;
    let low = 0;       // (a tunnel comes out here: the wall begins above it)
    for (const o of mouths) { const O = W.open, mx = (S[a] + S[b]) / 2 - O[o], mz = (S[a + 2] + S[b + 2]) / 2 - O[o + 1]; if (Math.abs(mx * dx + mz * dz) < O[o + 3] / 2 && Math.abs(mx * dz - mz * dx) < 2 && O[o + 7] < Math.min(S[a + 4], S[b + 4])) low = O[o + 7]; }
    const rows = [], put = (h, q0, d) => {              // a row of the face, h: height above the foot (0 … 1), in the light of q0
      const v = [];
      for (const [o, u, H0] of [[a, ua, ha], [b, ub, hb]]) { const top = S[o + 4] + lift, y = d === undefined ? top : S[o + 1] + (H0 - d) * h + d, w = d === undefined ? 1 : (y - S[o + 1]) / (H0 || 1); v.push(vert(S[o] + (S[o + 3] - S[o]) * w, y, S[o + 2] + (S[o + 5] - S[o + 2]) * w, nx, ny, nz, q0, u, v0 - y / P)); }
      rows.push(v);
    };
    // (the strip goes on 0.5 m or 1 m into the ground; just above that rain and earth have made it darker)
    const D = W.run[p] < 0.5 ? 0.5 : 1;
    put(1, inside ? 0.9 : 1.04);
    const mid = H > 4.5 && !inside;            // (a low wall without a row in between: its foot is less dark then)
    if (mid) put(0.32, 0.96, D);
    put(0, inside ? 0.8 : mid || H < 2.2 ? 0.62 : 0.72, D * 0.6);
    if (low) { const v = []; for (const [o, u] of [[a, ua], [b, ub]]) v.push(vert(S[o] + (S[o + 3] - S[o]) * 0.5, Math.max(low, S[o + 1]), S[o + 2] + (S[o + 5] - S[o + 2]) * 0.5, nx, ny, nz, 0.8, u, v0 - Math.max(low, S[o + 1]) / P)); rows.length = 1; rows.push(v); }
    for (let k = 0; k + 1 < rows.length; k++) { const [ta, tb] = rows[k], [ba, bb] = rows[k + 1]; g.tri(ba, bb, tb); g.tri(ba, tb, ta); }
    if (inside || W.mark[p] === 4) continue;
    if (lift > 0 && ex * ex + ez * ez > 4e-4) {
      // the coping: its top, and its back down to the ground behind (25 cm: from afar only that of a high wall is seen)
      const cg = H > 5 ? g : fine;
      const k = m === 3 ? C.oya : C.coping, z = f * 1.05, cx0 = S[a + 3] + (S[a + 6] - S[a + 3]) * deep / 0.25, cz0 = S[a + 5] + (S[a + 7] - S[a + 5]) * deep / 0.25, cx1 = S[b + 3] + (S[b + 6] - S[b + 3]) * deep / 0.25, cz1 = S[b + 5] + (S[b + 7] - S[b + 5]) * deep / 0.25;
      cg.use(C.coping);
      const V = (x, y, zz, mx, my, mz, q0) => cg.v(x - ox, y, zz - oz, mx, my, mz, clamp(k === C.oya ? C.coping[0] * z * 0.96 * q0 : C.coping[0] * z * q0), clamp(C.coping[1] * z * q0), clamp((k === C.oya ? 0.84 : 1) * C.coping[2] * z * q0));
      const ya = S[a + 4] + lift, yb = S[b + 4] + lift, t0 = V(S[a + 3], ya, S[a + 5], 0, 1, 0, 1), t1 = V(S[b + 3], yb, S[b + 5], 0, 1, 0, 1), t2 = V(cx1, yb, cz1, 0, 1, 0, 1), t3 = V(cx0, ya, cz0, 0, 1, 0, 1);
      cg.tri(t0, t1, t2); cg.tri(t0, t2, t3);
      if (lift > 0.09) { const V2 = (x, y, zz, mx, my, mz, q0) => fine.v(x - ox, y, zz - oz, mx, my, mz, clamp(C.coping[0] * z * q0), clamp(C.coping[1] * z * q0), clamp(C.coping[2] * z * q0)); fine.use(C.coping); const w0 = V2(cx0, ya, cz0, dz, 0, -dx, 0.85), w1 = V2(cx1, yb, cz1, dz, 0, -dx, 0.85), w2 = V2(cx1, yb - lift - 0.12, cz1, dz, 0, -dx, 0.8), w3 = V2(cx0, ya - lift - 0.12, cz0, dz, 0, -dx, 0.8);
      fine.tri(w0, w1, w2); fine.tri(w0, w2, w3); }
      g.use(c);
    }
    if (ex * ex + ez * ez > 0.04) { above(g, fine, cell, S, a, b, L, lift, f, r, dx, dz); plants(fine, cell, W, p, S, a, b, L, lift, dx, dz, l, H); g.use(c); }
  }
}
// a board standing between two places: front, top and back. w: how thick, in: how far behind the edge
// (root: it stands on the ground behind the wall, which may lie lower than the head of the wall: it goes down into it, 2.5 m at most)
const LOWEST = 2.5;
function behind(cell, x, z, y, y0) { const h = cell.lat.heightAt(x, z) - 0.12; return h < y + y0 && h > y + y0 - LOWEST ? h - y : y0; }
function board(g, cell, S, a, b, y0, y1, w, back, c, f, dx, dz, uv, fine, root) {      // (fine: where its top goes)
  const ox = cell.ox, oz = cell.oz, hx = dz, hz = -dx, K = (q) => [clamp(c[0] * f * q), clamp(c[1] * f * q), clamp(c[2] * f * q)];       // (hx, hz): towards the high side
  const X = (o, d) => S[o + 3] - ox + hx * d, Z = (o, d) => S[o + 5] - oz + hz * d;
  g.use(c);
  let ya = y0, yb = y0;
  if (root) { const m = back + w / 2, at = (o) => behind(cell, S[o + 3] + hx * m, S[o + 5] + hz * m, S[o + 4], y0); ya = at(a); yb = at(b); const h = behind(cell, (S[a + 3] + S[b + 3]) / 2 + hx * m, (S[a + 5] + S[b + 5]) / 2 + hz * m, (S[a + 4] + S[b + 4]) / 2, y0); if (h < (ya + yb) / 2) { const d = (ya + yb) / 2 - h; ya -= d; yb -= d; } }
  const wall = (d, nx, nz, q, turned) => {
    const k = K(q), v = [[a, ya], [b, yb], [b, y1], [a, y1]].map(([o, h]) => { const i = g.v(X(o, d), S[o + 4] + h, Z(o, d), nx, 0, nz, k[0], k[1], k[2]); if (uv) g.uv(i, S[o + 8] / uv % 64 + (o === b && S[b + 8] / uv % 64 < S[a + 8] / uv % 64 ? 64 : 0), (y1 - h) / uv); return i; });
    if (turned) { g.tri(v[0], v[2], v[1]); g.tri(v[0], v[3], v[2]); } else { g.tri(v[0], v[1], v[2]); g.tri(v[0], v[2], v[3]); }
  };
  wall(back, -hx, -hz, 1, false); wall(back + w, hx, hz, 0.94, true);
  if (w < 0.03) return;
  if (fine) g = fine;
  g.use(uv ? C.coping : c);
  const k = uv ? [C.coping[0] * f, C.coping[1] * f, C.coping[2] * f].map(clamp) : K(1.05), v = [[a, back], [b, back], [b, back + w], [a, back + w]].map(([o, d]) => g.v(X(o, d), S[o + 4] + y1, Z(o, d), 0, 1, 0, k[0], k[1], k[2]));
  g.tri(v[0], v[1], v[2]); g.tri(v[0], v[2], v[3]);
}
// posts along a piece, every `gap` metres of the wall
function posts(g, cell, S, a, b, gap, h, w, back, c, f, dx, dz) {
  const s0 = S[a + 8], s1 = S[b + 8];
  if (!(s1 > s0)) return;
  g.use(c);
  const k0 = clamp(c[0] * f), k1 = clamp(c[1] * f), k2 = clamp(c[2] * f);
  for (let q = Math.ceil(s0 / gap); q * gap < s1; q++) {
    const t = (q * gap - s0) / (s1 - s0), x = S[a + 3] + (S[b + 3] - S[a + 3]) * t + dz * back - cell.ox, z = S[a + 5] + (S[b + 5] - S[a + 5]) * t - dx * back - cell.oz, y = S[a + 4] + (S[b + 4] - S[a + 4]) * t;
    // (a blade at an angle to the wall: from the street, along it and from behind it is a post)
    const mx = (dx + dz) * 0.7, mz = (dz - dx) * 0.7, v = [];
    const y0 = y + behind(cell, x + cell.ox, z + cell.oz, y, 0);
    for (const [d, yy] of [[-w, y0], [w, y0], [w, y + h], [-w, y + h]]) v.push(g.v(x + mx * d, yy, z + mz * d, -mz, 0, mx, k0, k1, k2));
    g.tri(v[0], v[1], v[2]); g.tri(v[0], v[2], v[3]); g.tri(v[0], v[2], v[1]); g.tri(v[0], v[3], v[2]);
  }
}
// what stands on a wall: walldata.js look().onTop
function above(g, fine, cell, S, a, b, L, lift, f, r, dx, dz) {
  const h = L.topH * (0.9 + 0.2 * r), y = lift;
  // (that there is a fence or a rail is an assumption, unless the map has it: below 1.5 m most lots have none)
  if (L.onTop !== 2 && L.onTop !== 6 && !(L.given & 2) && L.height < 1.5 && r > 0.35) return;
  switch (L.onTop) {
    case 2: board(g, cell, S, a, b, y - 0.02, y + Math.round(h / 0.2) * 0.2, 0.12, 0.06, C.hollow, 0.9 + 0.2 * r, dx, dz, GROUND_PERIOD[GROUND.BLOCK], fine, true); break;
    case 3: { const c = r < 0.5 ? C.mesh : C.railingDark; for (const q of [0.12, 0.97]) board(fine, cell, S, a, b, y + h * q - 0.02, y + h * q + 0.02, 0.02, 0.1, c, 1, dx, dz, 0); posts(fine, cell, S, a, b, 3, y + h, 0.025, 0.11, c, 0.95, dx, dz); break; }
    case 4: board(fine, cell, S, a, b, y + h - 0.35, y + h, 0.04, 0.12, C.railing, 1, dx, dz, 0); posts(fine, cell, S, a, b, 2, y + h - 0.05, 0.05, 0.18, C.railing, 0.9, dx, dz); break;
    case 5: for (const q of [0.55, 0.97]) board(fine, cell, S, a, b, y + h * q - 0.025, y + h * q + 0.025, 0.02, 0.12, C.railing, 1, dx, dz, 0); posts(fine, cell, S, a, b, 2, y + h, 0.03, 0.13, C.railing, 0.92, dx, dz); break;
    case 6: board(g, cell, S, a, b, 0, h, 0.45 + 0.2 * r, 0.18, C.hedge, 0.85 + 0.3 * r, dx, dz, 0, undefined, true); break;
    case 7: for (const q of [0.02, 0.5, 0.99]) board(fine, cell, S, a, b, y + h * q - 0.02, y + h * q + 0.02, 0.02, 0.3, C.mesh, 0.9, dx, dz, 0); posts(fine, cell, S, a, b, 3, y + h, 0.05, 0.31, C.mesh, 0.85, dx, dz); break;
    case 8: board(fine, cell, S, a, b, y + h - 0.18, y + h, 0.14, 0.05, C.coping, 0.95, dx, dz, 0); posts(fine, cell, S, a, b, 0.9, y + h - 0.1, 0.08, 0.12, C.coping, 0.9, dx, dz); break;
    default: break;
  }
}
// ivy, ferns and branches that hang over the edge of older walls: ragged curtains in clumps of one to three metres
function plants(g, cell, W, p, S, a, b, L, lift, dx, dz, l, H) {
  const kind = W.kind[p], green = kind === 3 || kind === 4 || kind === 6 || kind === 13, share = (green ? 0.42 : 0.12) * Math.min(1, L.age / 25);
  if (H < 1 || L.onTop === 2 || L.onTop === 4) return;
  const s0 = S[a + 8], s1 = S[b + 8], G = 3, c = C.ivy;
  if (!(s1 > s0)) return;
  for (let q = Math.floor(s0 / G); q * G < s1; q++) {
    const x0 = W.P[W.first[p] * 2], h = hash2(q * 1.37 + x0, W.chain[p] * 0.77 + q);
    if (h > share) continue;
    const e = hash2(q + 0.5, x0 * 1.3), long = 0.25 + 0.75 * hash2(q * 2.3, x0 + 9), m0 = Math.max(s0, q * G + 0.2), m1 = Math.min(s1, q * G + 0.2 + G * (0.45 + 0.5 * e)), parts = 6;
    if (m1 - m0 < 0.5) continue;
    g.use(c);
    const at = (s, d, down) => { const t = (s - s0) / (s1 - s0), hh = Math.max(0.3, H), w = Math.min(0.95, down / hh), top = [S[a + 3] + (S[b + 3] - S[a + 3]) * t, S[a + 4] + (S[b + 4] - S[a + 4]) * t + lift, S[a + 5] + (S[b + 5] - S[a + 5]) * t], fx = S[a] + (S[b] - S[a]) * t, fz = S[a + 2] + (S[b + 2] - S[a + 2]) * t; return [top[0] + (fx - top[0]) * w - dz * d - cell.ox, top[1] - down, top[2] + (fz - top[2]) * w + dx * d - cell.oz]; };
    let pt = null, pb = null;
    for (let k = 0; k <= parts; k++) {
      const s = m0 + (m1 - m0) * k / parts, z = hash2(q * 3.1 + k, x0 + k * 7.7), mid = 1 - Math.abs(k / parts * 2 - 1), edge = 0.06 + (k & 1 ? 0.25 + 0.75 * z : 0.12 + 0.3 * z) * (0.3 + 0.7 * mid) * long * Math.min(1.9, H * 0.6), T = at(s, 0.05, -0.12 * z - 0.03), B = at(s, 0.07 + 0.06 * z, Math.min(edge, H * 0.9)), i = 0.72 + 0.4 * z;
      const v = g.v(T[0], T[1], T[2], -dz * 0.6, 0.8, dx * 0.6, clamp(c[0] * i * 1.15), clamp(c[1] * i * 1.15), clamp(c[2] * i)), w = g.v(B[0], B[1], B[2], -dz, 0.1, dx, clamp(c[0] * i * 0.7), clamp(c[1] * i * 0.7), clamp(c[2] * i * 0.7));
      if (pt !== null) { g.tri(pb, w, v); g.tri(pb, v, pt); }
      pt = v; pb = w;
    }
  }
}
