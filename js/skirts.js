// The cut faces of the ground around its openings for stairs, underpasses and cuttings (js/lowways.js, js/stairs.js: cell.low.cut). The ground is
// a sheet without thickness, and the opening in it (cell.mask) never fits the walls below it to the centimetre: at a bend, at the foot of
// a flight or beside a deck one would look past the wall into nothing. So the earth goes down along the whole rim of the opening, to below
// the floor there; where the way goes on under the ground, to above the heads of those who walk in it.
//
//   buildSkirts(g, cell, colour)     a generator (js/step.js); after the mask of the cell has been made
//
// Runs in the cell worker: no three.js, no DOM.
import { deckAt } from './levels.js?v=11';
import { pointInRing } from './grid.js?v=11';
import { due } from './step.js?v=11';

const S = 513, N = 512, ISO = 128;       // (js/opening.js)
const NEAR = 2;                          // points of the mask around an opened piece that are looked at
const DEEP = 3, UNDER = 0.4;             // how far down where no floor is near (m); and below a floor
const HEAD = 2.3;                        // room left over a floor that goes on below the ground (m)

export function* buildSkirts(g, cell, c) {
  const cut = cell.low && cell.low.cut, D = cell.mask && cell.mask.data;
  if (!cut || !cut.quads.length || !D) return;
  const hx = (cell.x1 - cell.x0) / N, hz = (cell.z1 - cell.z0) / N, todo = new Uint8Array(N * N), from = new Int16Array(N).fill(N), to = new Int16Array(N).fill(-1), O = { d: 0, e: 0, over: 0, end: 0, i: 0, t: 0 };
  for (const q of cut.quads) {
    let ax = Infinity, az = Infinity, bx = -Infinity, bz = -Infinity;
    for (let i = 0; i < 8; i += 2) { ax = Math.min(ax, q.p[i]); bx = Math.max(bx, q.p[i]); az = Math.min(az, q.p[i + 1]); bz = Math.max(bz, q.p[i + 1]); }
    const i0 = Math.max(0, Math.floor((ax - cell.x0) / hx) - NEAR), i1 = Math.min(N - 1, Math.ceil((bx - cell.x0) / hx) + NEAR);
    if (i1 < i0) continue;
    for (let j = Math.max(0, Math.floor((az - cell.z0) / hz) - NEAR), e = Math.min(N - 1, Math.ceil((bz - cell.z0) / hz) + NEAR); j <= e; j++) { todo.fill(1, j * N + i0, j * N + i1 + 1); if (i0 < from[j]) from[j] = i0; if (i1 > to[j]) to[j] = i1; }
  }
  const low = cell.decks.filter((d) => d.pts && !d.ring && (d.low || d.under));
  // the lowest floor of these ways at a place, up to m beyond their sides
  const floor = (x, z, m) => {
    let y = Infinity;
    for (const d of low) {
      if (x < d.x0 - m || x > d.x1 + m || z < d.z0 - m || z > d.z1 + m) continue;
      const h = deckAt(d.pts, d.ey, x, z, O);
      if (O.e <= (O.d >= 0 ? d.l : d.r) + m && h < y) y = h;
    }
    return y;
  };
  const wet = (x, z) => cell.water.some((r) => pointInRing(r, x, z)), P = new Float64Array(8);
  g.use(c);
  // (a function of its own: a loop of this length runs much slower inside a generator)
  const row = (j) => {
    for (let i = from[j], e = to[j]; i <= e; i++) {
      if (!todo[j * N + i]) continue;
      const k = j * S + i, a = D[k], b = D[k + 1], u = D[k + S + 1], v = D[k + S], w = (a < ISO) + (b < ISO) + (u < ISO) + (v < ISO);
      if (!w || w === 4) continue;
      // where the rim crosses the sides of this square
      let n = 0;
      for (let s = 0; s < 4; s++) {      // (north, east, south, west)
        const p = s === 0 ? a : s === 1 ? b : s === 2 ? u : v, q = s === 0 ? b : s === 1 ? u : s === 2 ? v : a;
        if ((p < ISO) === (q < ISO)) continue;
        const t = (ISO - p) / (q - p), x0 = s === 1 || s === 2 ? 1 : 0, z0 = s > 1 ? 1 : 0, x1 = s < 2 ? 1 : 0, z1 = s === 1 || s === 2 ? 1 : 0;
        P[n++] = cell.x0 + (i + x0 + (x1 - x0) * t) * hx; P[n++] = cell.z0 + (j + z0 + (z1 - z0) * t) * hz;
      }
      for (let s = 0; s + 3 < n; s += 4) {
        let x0 = P[s], z0 = P[s + 1], x1 = P[s + 2], z1 = P[s + 3];
        const mx = (x0 + x1) / 2, mz = (z0 + z1) / 2, l = Math.hypot(x1 - x0, z1 - z0);
        if (l < 1e-3) continue;
        // (towards the opening)
        let nx = (z1 - z0) / l, nz = -(x1 - x0) / l;
        const fx = (mx - cell.x0) / hx - i, fz = (mz - cell.z0) / hz - j, at = (p, q) => { p = Math.max(0, Math.min(1, p)); q = Math.max(0, Math.min(1, q)); return (a * (1 - p) + b * p) * (1 - q) + (v * (1 - p) + u * p) * q; };
        if (at(fx + nx * 0.2, fz + nz * 0.2) > at(fx - nx * 0.2, fz - nz * 0.2)) { nx = -nx; nz = -nz; [x0, z0, x1, z1] = [x1, z1, x0, z0]; }
        if (wet(mx + nx * 0.5, mz + nz * 0.5) || wet(mx - nx * 0.5, mz - nz * 0.5)) continue;
        const y0 = cell.lat.heightAt(x0, z0), y1 = cell.lat.heightAt(x1, z1), y = Math.min(y0, y1), on = floor(mx - nx * 0.45, mz - nz * 0.45, 0), by = floor(mx, mz, 1.2);
        const foot = on < y - 1.9 ? on + HEAD : by < y ? by - UNDER : y - (by < Infinity ? UNDER : DEEP);
        if (!(foot < y - 0.02)) continue;
        const q = [[x0, foot, z0], [x1, foot, z1], [x1, y1, z1], [x0, y0, z0]].map((p) => g.v(p[0] - cell.ox, p[1], p[2] - cell.oz, nx, 0, nz, c[0], c[1], c[2]));
        // (x0, z0) → (x1, z1) with the normal (nx, nz) to its left or right: the winding follows from it
        if ((x1 - x0) * nz - (z1 - z0) * nx > 0) { g.tri(q[0], q[1], q[2]); g.tri(q[0], q[2], q[3]); } else { g.tri(q[1], q[0], q[3]); g.tri(q[1], q[3], q[2]); }
      }
    }
  };
  for (let j = 0; j < N; j++) { if ((j & 15) === 0 && due()) yield; if (to[j] >= 0) row(j); }
}
