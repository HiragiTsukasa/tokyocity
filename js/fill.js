// The areas of the map (woods, lawns, land use), divided along the squares of the ground, and each square only in the top-most of them.
// They lie 4 mm above each other, and from a hundred metres on the renderer cannot tell reliably which of two such layers is the upper one:
// the lawn that the map has below a wood came through it in light streaks and dots. Only squares on the rim of an area hold two layers.
// In the cell worker; no three.js.
import { clipRing } from './grid.js?v=10';
import { fillPoly } from './meshwriter.js?v=10';

const LEVELS = 5;            // down to 1/32 of a cell: 7.75 m, a square of the ground
const area = (r) => { let a = 0; for (let n = r.length, i = 0, j = n - 2; i < n; j = i, i += 2) a += r[j] * r[i + 1] - r[i] * r[j + 1]; return a / 2; };

/** Which of the smallest squares of a cell are taken by an area drawn before (so: above) */
export const takenSquares = () => new Uint8Array(1 << (2 * LEVELS));
/** taken: takenSquares() of the cell, for all its areas from the top down; ring: absolute x, z …; rect: the cell { x0, z0, x1, z1 }; the rest as fillPoly() of js/meshwriter.js */
export function fillArea(g, ring, rect, ox, oz, y, c, taken) {
  const all = Math.abs(area(ring));
  if (!(all > 0)) return;
  const from = g.nv, to = g.ni;
  let sum = 0;
  const N = 1 << LEVELS, mine = [];
  // of the squares from (i, j) on, w wide: how many are taken
  const count = (i, j, w) => { let k = 0; for (let b = j; b < j + w; b++) for (let a = i; a < i + w; a++) k += taken[b * N + a]; return k; };
  const cut = (r, x0, z0, x1, z1, level, i, j) => {
    const q = clipRing(r, { x0, z0, x1, z1 });
    if (q.length < 6) return;
    const a = Math.abs(area(q)), full = (x1 - x0) * (z1 - z0);
    if (a < 1e-6) return;
    const w = N >> level, k = count(i, j, w);
    if (k === w * w) { sum += a; return; }
    if (a > full * 0.999999 && !k) { mine.push(i, j, w); g.use(c); g.flatQuad(x0 - ox, z0 - oz, x1 - ox, z0 - oz, x1 - ox, z1 - oz, x0 - ox, z1 - oz, y, c[0], c[1], c[2]); sum += full; return; }
    if (level < LEVELS && (k || q.length > 8 || a > 64)) {
      const mx = (x0 + x1) / 2, mz = (z0 + z1) / 2, h = w >> 1;
      cut(q, x0, z0, mx, mz, level + 1, i, j); cut(q, mx, z0, x1, mz, level + 1, i + h, j); cut(q, x0, mz, mx, z1, level + 1, i, j + h); cut(q, mx, mz, x1, z1, level + 1, i + h, j + h);
      return;
    }
    sum += a;
    fillPoly(g, q, null, ox, oz, y, c, false);
  };
  cut(ring, rect.x0, rect.z0, rect.x1, rect.z1, 0, 0, 0);
  // (an outline that crosses itself has no area to speak of: then as it was)
  if (Math.abs(sum - all) > 0.002 * all + 0.05) { g.nv = from; g.ni = to; fillPoly(g, ring, null, ox, oz, y, c, false); return; }
  for (let q = 0; q < mine.length; q += 3) for (let b = 0; b < mine[q + 2]; b++) taken.fill(1, (mine[q + 1] + b) * N + mine[q], (mine[q + 1] + b) * N + mine[q] + mine[q + 2]);
}
