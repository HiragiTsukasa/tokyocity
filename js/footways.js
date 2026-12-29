// Footbridges and raised plazas: what carries their decks. The deck itself, its edge and its railing are drawn like those of any bridge
// (js/cellmesh.js: buildSpan); here is what makes it one of the painted steel bridges over the streets of Tokyo: two girders under it, its
// paint, the height of its railing, and the columns with their cross beams, each where the structure data has it (js/structshapes.js: bent).
// Runs in the cell worker; no three.js, no DOM.
import { paint } from './surfaces.js?v=10';
import { deckAt, plateY } from './levels.js?v=10';
import { pointInRing } from './grid.js?v=10';
import { inside, face, box, tint, seatOf } from './waysteps.js?v=10';

const paints = new Map();
const paintOf = (hex) => { let p = paints.get(hex); if (!p) paints.set(hex, p = paint(parseInt(hex.slice(1), 16))); return p; };

/** What the data has of the footbridge that a deck part p belongs to: { paint, slab, depth, rail, steel }, or null. */
export function footDeck(cell, p) {
  const T = cell.shapes, n = p.pts.length >> 1;
  if (!T) return null;
  const i = n >> 1, x = (p.pts[i * 2 - 2] + p.pts[i * 2]) / 2, z = (p.pts[i * 2 - 1] + p.pts[i * 2 + 1]) / 2, y = (p.ey[i - 1] + p.ey[i]) / 2, d = T.deckAt(x, z, y, 1), D = d && T.deck(d.deck);
  if (!D || D.cls !== 'foot') return null;
  return { paint: paintOf(D.color || '#aab4b0'), slab: Math.max(0.15, Math.min(0.4, d.slab || D.slab || 0.22)), depth: Math.max(0.25, d.depth || 0.36), rail: D.rail > 0.9 ? Math.min(1.8, D.rail) : 1.21, steel: D.steel };
}
const O = { d: 0, e: 0, over: 0, end: 0, i: 0, t: 0 };
/** Is a stair, or another floor for people, at about the height y at a place? (No railing between the two.) */
export function floorAt(cell, x, z, y, stairs) {
  for (const d of cell.decks) {
    if ((stairs && !d.stair) || d.rail || d.motor || x < d.x0 - 0.3 || x > d.x1 + 0.3 || z < d.z0 - 0.3 || z > d.z1 + 0.3) continue;
    if (d.ring) { if (Math.abs(plateY(d, x, z) - y) < 0.7 && pointInRing(d.ring, x, z)) return true; continue; }
    const h = deckAt(d.pts, d.ey, x, z, O);
    if (Math.abs(h - y) < 0.7 && !(O.end && O.over > 0.3) && O.e <= (O.d >= 0 ? d.l : d.r) + 0.05) return true;
  }
  return false;
}
/** Does the end (x, z) of a raised footway lead to nothing, looking on in the direction (ux, uz)? A railing closes it there. */
export function deadEnd(cell, x, z, y, ux, uz, half) {
  if (x < cell.x0 + 2 || x > cell.x1 - 2 || z < cell.z0 + 2 || z > cell.z1 - 2) return false;
  for (const l of cell.lifts) if (Math.hypot(l.x - x, l.z - z) < 3.4) return false;
  for (const o of [0.25, 0.7, 1.3]) for (const s of [0, 0.7, -0.7]) {
    const X = x + ux * o + uz * s * half, Z = z + uz * o - ux * s * half;
    if (y - cell.lat.heightAt(X, Z) < 0.7 || floorAt(cell, X, Z, y)) return false;
  }
  return true;
}
/**
 * A railing put together from short pieces: those that go on in one line are drawn as one (the points of a way lie a metre apart, and every
 * piece costs its bars again). draw(ax, ay, az, bx, by, bz, from, to along the way); call end() after the last piece.
 */
export function railRun(draw) {
  let P = null, m = null;
  const end = () => { if (P) draw(...P); P = null; };
  return {
    end,
    add(ax, ay, az, bx, by, bz, sa, sb) {
      if (P && Math.abs(P[7] - sa) < 1e-6 && Math.abs(P[3] - ax) + Math.abs(P[4] - ay) + Math.abs(P[5] - az) < 0.03) {
        // every point between the two ends within 2 cm of the line?
        const dx = bx - P[0], dy = by - P[1], dz = bz - P[2], l2 = dx * dx + dz * dz || 1e-9;
        m.push([ax, ay, az]);
        if (m.every((q) => { const t = ((q[0] - P[0]) * dx + (q[2] - P[2]) * dz) / l2; return t > 0 && t < 1 && Math.hypot(P[0] + dx * t - q[0], P[2] + dz * t - q[2]) < 0.02 && Math.abs(P[1] + dy * t - q[1]) < 0.02; })) { P[3] = bx; P[4] = by; P[5] = bz; P[7] = sb; return; }
      }
      end();
      P = [ax, ay, az, bx, by, bz, sa, sb]; m = [];
    },
  };
}
/** Two girders under a deck part, a little inside its edges. */
export function girders(g, cell, p, f, l, r) {
  const n = p.pts.length >> 1, h = Math.max(f.depth, f.steel ? 0.45 : 0.3), c = f.paint, k = tint(c, 0.8);
  if (h <= f.slab + 0.04) return;
  for (const o of l + r > 6 ? [l - 0.35, (l - r) / 2, 0.35 - r] : [l - 0.3, 0.3 - r]) for (let i = 0; i + 1 < n; i++) {
    const ax = p.pts[i * 2] - cell.ox, az = p.pts[i * 2 + 1] - cell.oz, bx = p.pts[i * 2 + 2] - cell.ox, bz = p.pts[i * 2 + 3] - cell.oz, L = Math.hypot(bx - ax, bz - az);
    if (L < 0.05) continue;
    const nx = (bz - az) / L, nz = -(bx - ax) / L, at = (x, z, y, w) => [x + nx * (o + w), y, z + nz * (o + w)], y0 = p.ey[i], y1 = p.ey[i + 1], w = 0.12;
    if (y0 - cell.lat.heightAt(p.pts[i * 2], p.pts[i * 2 + 1]) < h && y1 - cell.lat.heightAt(p.pts[i * 2 + 2], p.pts[i * 2 + 3]) < h) continue;
    for (const s of [1, -1]) face(g, c, at(ax, az, y0 - h, w * s), at(bx, bz, y1 - h, w * s), at(bx, bz, y1 - f.slab, w * s), at(ax, az, y0 - f.slab, w * s), nx * s, 0, nz * s);
    face(g, k, at(ax, az, y0 - h, w), at(bx, bz, y1 - h, w), at(bx, bz, y1 - h, -w), at(ax, az, y0 - h, -w), 0, -1, 0);
  }
}
/** Would a post at a place, up to the height top, stand in the way on a lower floor (a stair, a path, a way below the ground)? inner: only near its middle, where nobody gets round it. */
export function inWay(cell, x, z, r, top, inner) {
  for (const d of cell.decks) {
    if (!d.pts || d.rail || d.lid || x < d.x0 || x > d.x1 || z < d.z0 || z > d.z1) continue;
    const h = deckAt(d.pts, d.ey, x, z, O), w = O.d >= 0 ? d.l : d.r;
    if (h > top - 1 || (O.end && O.over > 0.05)) continue;
    if (O.e < (inner ? Math.min(w, r + 0.35) : w + r)) return true;
  }
  return false;
}
/** The columns and cross beams of the footbridges of a cell. */
export function buildFootBents(g, cell) {
  const T = cell.shapes;
  if (!T) return;
  for (const i of T.inBox(cell.x0, cell.z0, cell.x1, cell.z1).bents) {
    const b = T.bent(i), D = T.deck(b.deck);
    if (D.cls !== 'foot' || b.kind === 'abutment' || !b.cols.length) continue;
    const c = paintOf(D.color || '#aab4b0'), x = b.x - cell.ox, z = b.z - cell.oz, rx = -b.dz, rz = b.dx, top = b.y - Math.max(0.3, b.depth);
    let hi = top;
    if (b.capRight > b.capLeft && b.capRoot > 0) {
      const m = (b.capLeft + b.capRight) / 2;
      hi = top - b.capRoot;
      box(g, c, x + rx * m, z + rz * m, 0.18, (b.capRight - b.capLeft) / 2, b.dx, b.dz, hi, top + 0.02, true);
    }
    for (const q of b.cols) {
      const px = b.x + rx * q.o, pz = b.z + rz * q.o, y = Math.min(q.foot, inside(cell, px, pz) ? seatOf(cell, [[1, 1], [-1, 1], [-1, -1], [1, -1]].map(([s, t]) => [px + b.dx * q.a / 2 * s - b.dz * q.b / 2 * t, pz + b.dz * q.a / 2 * s + b.dx * q.b / 2 * t])) : q.foot) - 0.4;
      if (hi - y < 0.6 || inWay(cell, px, pz, q.a / 2, hi, true)) continue;
      const a = q.a / 2, w = q.b / 2;
      if (q.shape === 'rect') box(g, c, px - cell.ox, pz - cell.oz, a, w, b.dx, b.dz, y, hi);
      else { box(g, c, px - cell.ox, pz - cell.oz, a * 0.93, w * 0.93, b.dx, b.dz, y, hi); if (Math.abs(a - w) < 0.1) box(g, c, px - cell.ox, pz - cell.oz, a * 0.93, w * 0.93, (b.dx - b.dz) * 0.7071, (b.dz + b.dx) * 0.7071, y, hi); }
      cell.columns.push({ x: px, z: pz, ux: b.dx, uz: b.dz, a, w, y1: hi });
    }
  }
}
