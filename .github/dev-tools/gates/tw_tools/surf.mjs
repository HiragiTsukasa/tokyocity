// the ground surface of a cell with the banks put in, as world._surface makes it (without road beds)
import { quadtree, buildLattice } from '/home/user/tokyocity/js/lattice.js';
const K = 8;
export function surface(H, t, gx, gy, cooked = true) {
  const P = t.pixelsPerCell(K), MG = P + (P >> 2), w = P + 2 * MG, i0 = gx * P - MG, j0 = gy * P - MG, win = t.windowPx(i0, j0, w, w);
  const raw = { data: win.data.slice(), voids: win.voids.slice() }, CM = 4;
  for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
    const ck = cooked ? H.cook(gx + dx, gy + dy) : null; if (!ck) continue;
    const N = P + 2 * CM, a0 = MG + dx * P, b0 = MG + dy * P;
    for (let j = 0; j < P; j++) for (let i = 0; i < P; i++) { const o = (b0 + j) * w + a0 + i, q = (j + CM) * N + i + CM; win.data[o] = ck.d[q]; win.voids[o] = ck.v[q]; }
  }
  const maps = new Map();
  const at = (ax, ay) => { const k = ax + ',' + ay; let m = maps.get(k); if (!m) { const ck = cooked ? H.cook(ax, ay) : null; m = ck ? quadtree({ i0: ax * P - CM, j0: ay * P - CM, w: P + 2 * CM, h: P + 2 * CM, data: ck.d, voids: ck.v }, ax * P, ay * P, P) : quadtree(win, ax * P, ay * P, P); maps.set(k, m); } return m; };
  const r = t.pixelRectToWorld(gx * P, gy * P, P, P);
  return { lat: buildLattice(win, gx, gy, P, at, r), raw, win, MG };
}
