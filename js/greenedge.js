// Woods that end at the border of a map tile. The map data is simplified tile by tile, and now and then a wood of one tile is missing
// in the next (新宿御苑, 代々木公園): it would end along a dead straight line. Where the other tile knows of no wood beyond the
// border, that side of the wood gets an uneven edge, drawn back by up to ten metres. (Where the real edge is, the data does not say.)
// The outlines themselves are simplified as well, to straight lines of up to a hundred metres: no wood ends like that. Long sides are
// made uneven, by at most WAVE metres, less than the simplification has moved them.
// In the cell worker; no three.js.
import { pointInRing } from './grid.js?v=10';

const STEP = 3, LEAST = 8, EPS = 0.02;
// how far back at the place s (metres along the border, the same for the cells on both sides of a corner)
const back = (s) => Math.max(0.6, 4.4 + 2.6 * Math.sin(s / 8.7) + 1.9 * Math.sin(s / 3.9 + 1.3) + 1.2 * Math.sin(s / 1.9 + 0.4));

const LONG = 9, PIECE = 5, WAVE = 2.2;
// a place moves by an amount that depends on the place alone, so two cells that share an outline agree about it
const wave = (a, b) => (Math.sin(a / 5.3 + Math.sin(b / 9.1) * 1.7) + 0.7 * Math.sin(a / 2.7 + b / 6.1 + 1.1) + 0.5 * Math.sin(b / 3.3 - a / 11 + 2.3)) / 2.2 * WAVE;
/** Uneven sides for the woods of a cell. cell: { x0, z0, x1, z1 }: what lies on its border stays there */
export function roughGreen(green, cell) {
  for (const g of green) {
    if (g.kind !== 'wood') continue;
    const r = g.ring, n = r.length >> 1, out = [];
    let hit = false;
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n, ax = r[i * 2], az = r[i * 2 + 1], ex = r[j * 2] - ax, ez = r[j * 2 + 1] - az, l = Math.hypot(ex, ez);
      out.push(ax, az);
      if (l < LONG || side(ax, az, ax + ex, az + ez, cell)) continue;
      // (points at places of their own along the line, not of the piece of it that this cell has)
      const u = Math.abs(ex) > Math.abs(ez), a0 = u ? ax : az, e = u ? ex : ez, step = PIECE * Math.abs(e) / l, s = e > 0 ? 1 : -1;
      for (let k = s > 0 ? Math.floor(a0 / step) + 1 : Math.ceil(a0 / step) - 1; (k * step - a0) * s < Math.abs(e) - 0.3 * step; k += s) {
        const t = (k * step - a0) / e; if (t * Math.abs(e) < 0.3 * step) continue;
        const x = ax + ex * t, z = az + ez * t, d = wave(x, z), px = x - ez / l * d * s, pz = z + ex / l * d * s;
        if (px <= cell.x0 || px >= cell.x1 || pz <= cell.z0 || pz >= cell.z1) continue;
        out.push(px, pz); hit = true;
      }
    }
    if (hit) g.ring = Float64Array.from(out);
  }
}

/** green: the areas of a cell (changed), rect: its map tile, beyond(x, z): the areas of the cell of another tile there, null: not known */
export function softenGreen(green, rect, beyond) {
  let done = 0;
  for (const g of green) {
    if (g.kind !== 'wood') continue;
    const r = g.ring, n = r.length >> 1, out = [];
    let hit = false;
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n, ax = r[i * 2], az = r[i * 2 + 1], bx = r[j * 2], bz = r[j * 2 + 1];
      const e = side(ax, az, bx, bz, rect);
      if (!e || Math.hypot(bx - ax, bz - az) < LEAST || !open(ax, az, bx, bz, e, beyond)) { out.push(ax, az); continue; }
      const m = Math.max(2, Math.ceil(Math.hypot(bx - ax, bz - az) / STEP));
      for (let k = 0; k <= m; k++) { const x = ax + (bx - ax) * k / m, z = az + (bz - az) * k / m, d = back(e[0] ? z : x); out.push(x - e[0] * d, z - e[1] * d); }
      hit = true;
    }
    if (hit) { g.ring = Float64Array.from(out); done++; }
  }
  return done;
}
// the border on which this edge runs, as the direction out of the tile; null: none
function side(ax, az, bx, bz, R) {
  if (Math.abs(ax - bx) < EPS) return Math.abs(ax - R.x0) < EPS ? [-1, 0] : Math.abs(ax - R.x1) < EPS ? [1, 0] : null;
  if (Math.abs(az - bz) < EPS) return Math.abs(az - R.z0) < EPS ? [0, -1] : Math.abs(az - R.z1) < EPS ? [0, 1] : null;
  return null;
}
// is there no wood on the other side, along most of it?
function open(ax, az, bx, bz, e, beyond) {
  let no = 0;
  for (let k = 0; k < 5; k++) {
    const t = (k + 0.5) / 5, x = ax + (bx - ax) * t + e[0] * 1.5, z = az + (bz - az) * t + e[1] * 1.5, G = beyond(x, z);
    if (!G) return false;
    if (!G.some((q) => q.kind === 'wood' && pointInRing(q.ring, x, z))) no++;
  }
  return no >= 4;
}
