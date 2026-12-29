// Terraces: squares and promenades on a slab above the ground, over a street, a car park or the tracks (the Southern Terrace of 新宿, the
// decks around a station). The map has no height for them, and the elevation data holds the ground below. The laser survey shows them:
// a level surface where people walk, well above the ground, that goes on from a footbridge, a stair or a street at its height
// (js/terracedata.js, made by .github/dev-tools/structures/levels/terraces/).
//
//   terraces(cell)              the parts of them in a cell, as decks { ring, hf (their heights), th }: js/levels.js plateY, js/world.js
//   terraceY(x, z)              height of the terrace at a place, NaN: there is none (whichever cell it lies in)
//   buildTerraces(g, cell, …)   paving, edge and railing, and the wall below it down to the ground, unless something passes below there
//
// Runs in the cell worker: no three.js, no DOM.
import { TERRACES } from './terracedata.js?v=10';
import { clipRing, pointInRing, bounds } from './grid.js?v=10';
import { gridY, deckAt } from './levels.js?v=10';
import { floorAt } from './footways.js?v=10';
import { due } from './step.js?v=10';

const THICK = 0.7;            // the slab with its beams (m)
const RAIL_H = 1.15;
const DROP = 0.6;             // a railing stands where it goes down further than this (m)
const PIECE = 2;              // m of the edge that are looked at together
const BELOW = 1.3;            // a way that comes this near to the edge passes below it (m from its side)

const O = { d: 0, e: 0, over: 0, end: 0, i: 0, t: 0 };
let ALL = null;
// data: [gx, gz (the corner of the grid of heights), nx, nz, [heights in cm, each as the difference from the one before], [outline in dm from that corner, likewise]]
function all() {
  if (ALL) return ALL;
  ALL = TERRACES.map((T) => {
    const [gx, gz, nx, nz, H, R] = T, h = new Float32Array(H.length), ring = new Float64Array(R.length);
    for (let i = 0, s = 0; i < H.length; i++) h[i] = (s += H[i]) / 100;
    for (let i = 0, x = 0, z = 0; i < R.length; i += 2) { ring[i] = gx + (x += R[i]) / 10; ring[i + 1] = gz + (z += R[i + 1]) / 10; }
    return bounds({ ring, hf: { gx, gz, nx, nz, s: 6, h } }, ring);
  });
  return ALL;
}
export function terraces(cell) {
  for (const T of all()) {
    if (T.x1 < cell.x0 || T.x0 > cell.x1 || T.z1 < cell.z0 || T.z0 > cell.z1) continue;
    const ring = clipRing(T.ring, cell);
    if (ring.length < 6) continue;
    const r = Float64Array.from(ring);
    cell.decks.push(bounds({ ring: r, hf: T.hf, y: NaN, th: THICK, rail: false, terrace: true }, r));
  }
}
export function terraceY(x, z) {
  for (const T of all()) if (x > T.x0 && x < T.x1 && z > T.z0 && z < T.z1 && pointInRing(T.ring, x, z)) return gridY(T.hf, x, z);
  return NaN;
}
/** Does a terrace go on at the height y there? */
export const terraceAt = (x, z, y) => Math.abs(terraceY(x, z) - y) < 0.7;

// does a street, a path or a track pass below the edge at a place?
const BOX = new WeakMap();      // the bounds of the lines of ways
function boxOf(p) {
  let B = BOX.get(p);
  if (!B) { B = [Infinity, Infinity, -Infinity, -Infinity]; for (let i = 0; i + 1 < p.length; i += 2) { B[0] = Math.min(B[0], p[i]); B[1] = Math.min(B[1], p[i + 1]); B[2] = Math.max(B[2], p[i]); B[3] = Math.max(B[3], p[i + 1]); } BOX.set(p, B); }
  return B;
}
function passes(cell, x, z, y) {
  for (const rd of cell.roads) {
    if (rd.tunnel) continue;
    const p = rd.pts, m = rd.width / 2 + rd.sidewalk + BELOW, far = m + 0.01, Q = boxOf(p);
    if (x < Q[0] - far || x > Q[2] + far || z < Q[1] - far || z > Q[3] + far) continue;
    for (let i = 0; i + 3 < p.length; i += 2) {
      if ((p[i] < x - far && p[i + 2] < x - far) || (p[i] > x + far && p[i + 2] > x + far) || (p[i + 1] < z - far && p[i + 3] < z - far) || (p[i + 1] > z + far && p[i + 3] > z + far)) continue;
      if (rd.on && rd.on[i >> 1] && rd.ey && Math.min(rd.ey[i >> 1], rd.ey[(i >> 1) + 1]) > y - 2) continue;      // (it leads on to the terrace, or over it)
      const ex = p[i + 2] - p[i], ez = p[i + 3] - p[i + 1], l = ex * ex + ez * ez, t = l > 0 ? Math.max(0, Math.min(1, ((x - p[i]) * ex + (z - p[i + 1]) * ez) / l)) : 0;
      if (Math.hypot(p[i] + ex * t - x, p[i + 1] + ez * t - z) < m) return true;
    }
  }
  for (const d of cell.decks) {      // (stairs, footways and passages)
    if (!d.pts || d.lid || x < d.x0 - 1 || x > d.x1 + 1 || z < d.z0 - 1 || z > d.z1 + 1) continue;
    const h = deckAt(d.pts, d.ey, x, z, O);
    if (O.e < (O.d >= 0 ? d.l : d.r) + 0.4 && h < y - 2 && O.over < 1) return true;
  }
  return false;
}

// what covers it: the lawns and woods of the map, else paving
const FINE = 6;
function colourAt(cell, x, z, o) {
  x = Math.max(cell.x0 + 0.05, Math.min(cell.x1 - 0.05, x)); z = Math.max(cell.z0 + 0.05, Math.min(cell.z1 - 0.05, z));      // (the areas of a cell end with it)
  for (const gr of cell.green) { if (gr._tb === undefined) gr._tb = bounds({}, gr.ring); const b = gr._tb; if (x > b.x0 && x < b.x1 && z > b.z0 && z < b.z1 && pointInRing(gr.ring, x, z)) return o.green(gr); }
  return o.top;
}

/** o: { green(area) (its colour), fill(ring, at, side) (a plane piece seen from above, or from below), rail(ax, ay, az, bx, by, bz, from, to, H), top, side, under: colours, lift: of the paving over the slab } */
export function* buildTerraces(g, cell, o) {
  const ox = cell.ox, oz = cell.oz, E = 1e-3;
  for (const d of cell.decks) {
    if (!d.terrace) continue;
    const F = d.hf, at = (x, z) => gridY(F, x, z);
    // in the squares of its grid of heights, each nearly plane
    for (let j = Math.max(0, Math.floor((d.z0 - F.gz) / F.s)); F.gz + j * F.s < d.z1; j++) for (let i = Math.max(0, Math.floor((d.x0 - F.gx) / F.s)); F.gx + i * F.s < d.x1; i++) {
      const q = clipRing(d.ring, { x0: F.gx + i * F.s, x1: F.gx + (i + 1) * F.s, z0: F.gz + j * F.s, z1: F.gz + (j + 1) * F.s });
      if (q.length < 6) continue;
      const x0 = F.gx + i * F.s, z0 = F.gz + j * F.s, c = colourAt(cell, x0 + F.s / 2, z0 + F.s / 2, o);
      let same = true;
      for (let k = 0; k < 16 && same; k++) same = colourAt(cell, x0 + (k % 4 + 0.5) * F.s / 4, z0 + ((k >> 2) + 0.5) * F.s / 4, o) === c;
      if (same) o.fill(g, q, (x, z) => at(x, z) + o.lift, 1, c);
      else for (let v = 0; v < FINE; v++) for (let u = 0; u < FINE; u++) {      // (the edge of a lawn)
        const s = F.s / FINE, w = clipRing(q, { x0: x0 + u * s, x1: x0 + (u + 1) * s, z0: z0 + v * s, z1: z0 + (v + 1) * s });
        if (w.length >= 6) o.fill(g, w, (x, z) => at(x, z) + o.lift, 1, colourAt(cell, x0 + (u + 0.5) * s, z0 + (v + 0.5) * s, o));
      }
      o.fill(g, q, (x, z) => at(x, z) - d.th, -1, o.under);
      if (due()) yield;
    }
    const r = d.ring, n = r.length >> 1;
    let area = 0, arc = 0;
    for (let i = 0, j = n - 1; i < n; j = i++) area += r[j * 2] * r[i * 2 + 1] - r[i * 2] * r[j * 2 + 1];
    const s = area > 0 ? 1 : -1, wall = [];
    for (let i = 0, j = n - 1; i < n; j = i++) {
      const ax = r[j * 2], az = r[j * 2 + 1], ex = r[i * 2] - ax, ez = r[i * 2 + 1] - az, L = Math.sqrt(ex * ex + ez * ez);
      if (L < 1e-3) continue;
      if ((Math.abs(ex) < E && (Math.abs(ax - cell.x0) < E || Math.abs(ax - cell.x1) < E)) || (Math.abs(ez) < E && (Math.abs(az - cell.z0) < E || Math.abs(az - cell.z1) < E))) continue;      // (it goes on in the next cell)
      const nx = ez / L * s, nz = -ex / L * s, m = Math.max(1, Math.ceil(L / PIECE));
      for (let q = 0; q < m; q++) {
        const x0 = ax + ex * q / m, z0 = az + ez * q / m, x1 = ax + ex * (q + 1) / m, z1 = az + ez * (q + 1) / m, mx = (x0 + x1) / 2, mz = (z0 + z1) / 2, y0 = at(x0, z0), y1 = at(x1, z1), y = (y0 + y1) / 2;
        const g0 = cell.lat.heightAt(x0, z0), g1 = cell.lat.heightAt(x1, z1);
        // the edge of the slab, or a wall down to the ground
        const shut = !passes(cell, mx, mz, y), b0 = shut ? Math.min(y0 - d.th, g0 - 0.3) : y0 - d.th, b1 = shut ? Math.min(y1 - d.th, g1 - 0.3) : y1 - d.th, c = o.side;
        g.use(c);
        const v = [[x0, b0, z0], [x1, b1, z1], [x1, y1 + o.lift, z1], [x0, y0 + o.lift, z0]].map((p) => g.v(p[0] - ox, p[1], p[2] - oz, nx, 0, nz, c[0], c[1], c[2]));
        if (s > 0) { g.tri(v[1], v[0], v[3]); g.tri(v[1], v[3], v[2]); } else { g.tri(v[0], v[1], v[2]); g.tri(v[0], v[2], v[3]); }
        if (shut && y - (g0 + g1) / 2 > 1.9) wall.push([x0, z0, x1, z1, Math.min(g0, g1), Math.min(y0, y1) - 1.5]);
        // a railing where it goes down
        const X = mx + nx * 0.5, Z = mz + nz * 0.5;
        const open = [0.4, 1.2, 2.2].some((k) => { const u = mx + nx * k, w = mz + nz * k; return terraceAt(u, w, y) || cell.tw.beside(-1, u, w, y, 0.3) || floorAt(cell, u, w, y); });
        if (!open && y - cell.lat.heightAt(X, Z) > DROP) o.rail(g, x0 - ox - nx * 0.1, y0 + o.lift, z0 - oz - nz * 0.1, x1 - ox - nx * 0.1, y1 + o.lift, z1 - oz - nz * 0.1, arc + L * q / m, arc + L * (q + 1) / m, RAIL_H, mx, mz);
      }
      arc += L;
      if (due()) yield;
    }
    for (const w of wall) if (w[5] > w[4]) cell.barriers.push({ pts: Float64Array.of(w[0], w[1], w[2], w[3]), y: Float32Array.of(w[4], w[4]), top: Float32Array.of(w[5], w[5]), run: 0 });
  }
}
