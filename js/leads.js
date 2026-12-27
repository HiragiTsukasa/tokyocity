// The way down from a raised footway to the ground. Where a footbridge or a deck ends, the ground of the elevation data is often half a metre to two metres
// lower than its measured floor: the data are smoothed across the abutment. In truth one walks on there. Here the floor goes on as a slope, along the way that
// the map leads on, or straight on, until the ground has come up to it.
//
//   leadOn(cell)     after the decks and stairs of a cell are known (js/cellbuilder.js): adds the slopes as ways of their own (cell.roads, cell.decks)
//
// Real: the height of the floor and of the ground. Assumed: the slope between the two (1 in 12, steeper up to 1 in 5 only where there is no room). Not made: onto a
// carriageway, into a house, and where the floor hangs higher than that over the ground (it leads into a building there).
// Runs in the cell worker: no three.js, no DOM.
import { floorAt } from './footways.js?v=8';
import { pointInRing, bounds } from './grid.js?v=8';

const LOW = 0.45, HIGH = 2.4;     // m between the floor and the ground that a slope makes up for
const SLOPES = [1 / 12, 1 / 8, 1 / 5], STEEP = 0.55, FAR = 16, STEP = 0.5, GAP = 8;

const inHouse = (cell, x, z) => cell.buildings.some((b) => !(b.minH >= 2) && Math.abs(x - b.cx) < b.rad && Math.abs(z - b.cz) < b.rad && pointInRing(b.ring, x, z));
// a lane of a street on the ground
function onLane(cell, x, z, half) {
  for (const r of cell.roads) {
    if (r.tunnel || r.cls === 'path' || r.cls === 'service') continue;
    const p = r.pts, m = r.width / 2 + half * 0.6;
    if (x < r.x0 - m || x > r.x1 + m || z < r.z0 - m || z > r.z1 + m) continue;
    for (let i = 0; i + 3 < p.length; i += 2) {
      if (r.on && r.on[i >> 1]) continue;
      const ex = p[i + 2] - p[i], ez = p[i + 3] - p[i + 1], t = Math.max(0, Math.min(1, ((x - p[i]) * ex + (z - p[i + 1]) * ez) / (ex * ex + ez * ez || 1)));
      if (Math.hypot(x - p[i] - ex * t, z - p[i + 1] - ez * t) < m) return true;
    }
  }
  return false;
}
// the way of the map that goes on from the end (x, z) of a floor, not back along (ux, uz): its points from there on, or null; tunnel: it is one inside a building
export function onward(cell, x, z, ux, uz, self) {
  let best = null, bc = -0.3;
  for (const r of cell.roads) {
    if (r === self || r.cls !== 'path' || r.parts || r.ey || r.sub === 'platform' || r.sub === 'corridor' || x < r.x0 - 1 || x > r.x1 + 1 || z < r.z0 - 1 || z > r.z1 + 1) continue;
    const p = r.pts, n = p.length;
    for (let a = 0; a < n; a += 2) {
      const off = Math.abs(p[a] - x) + Math.abs(p[a + 1] - z);
      if (off > (a && a < n - 2 ? 0.4 : 1)) continue;
      for (const s of [-2, 2]) {
        const b = a + s;
        if (b < 0 || b >= n) continue;
        const ex = p[b] - x, ez = p[b + 1] - z, l = Math.hypot(ex, ez), c = l > 0.05 ? (ex * ux + ez * uz) / l : -1;
        if (c <= bc) continue;
        bc = c; best = { r, q: [] };
        for (let k = b; k >= 0 && k < n; k += s) best.q.push(p[k], p[k + 1]);
      }
    }
  }
  return best;
}

export function leadOn(cell) {
  const made = [], ground = (x, z) => cell.lat.heightAt(x, z), M = 0.3, inCell = (x, z) => x > cell.x0 + M && x < cell.x1 - M && z > cell.z0 + M && z < cell.z1 - M;
  for (const rd of cell.roads) {
    if (rd.cls !== 'path' || !rd.parts || rd.tunnel) continue;
    for (const p of rd.parts) {
      if (!p.ey || p.lowPart || p.skip) continue;
      const P = p.pts, n = P.length;
      for (const e of [0, n - 2]) {
        const x = P[e], z = P[e + 1], y = p.ey[e >> 1];
        if (!inCell(x, z)) continue;
        let k = e ? e - 2 : 2;
        while (k > 0 && k < n - 2 && Math.hypot(P[k] - x, P[k + 1] - z) < 0.3) k += e ? -2 : 2;
        const l = Math.hypot(x - P[k], z - P[k + 1]);
        if (l < 0.05) continue;
        const ux = (x - P[k]) / l, uz = (z - P[k + 1]) / l, on = onward(cell, x, z, ux, uz, rd);
        if (on && on.r.tunnel) continue;
        const half = Math.min(on ? on.r.width / 2 : p.width / 2, p.width / 2), q = on ? [x, z, ...on.q] : [x, z];
        // (straight on beyond the last point of the way)
        { const m = q.length, vx = m > 2 ? q[m - 2] - q[m - 4] : ux, vz = m > 2 ? q[m - 1] - q[m - 3] : uz, v = Math.hypot(vx, vz) || 1; q.push(q[m - 2] + vx / v * FAR, q[m - 1] + vz / v * FAR); }
        const at = (s) => { let i = 0, a = 0; for (; i + 5 < q.length; i += 2) { const d = Math.hypot(q[i + 2] - q[i], q[i + 3] - q[i + 1]); if (a + d >= s) break; a += d; } const d = Math.hypot(q[i + 2] - q[i], q[i + 3] - q[i + 1]) || 1, t = (s - a) / d; return [q[i] + (q[i + 2] - q[i]) * t, q[i + 1] + (q[i + 3] - q[i + 1]) * t]; };
        const first = at(0.9), gap = y - ground(...first);
        if (!(gap > LOW && (gap < HIGH || on)) || floorAt(cell, first[0], first[1], y) || cell.stairs.some((s) => { const L = s.L; return [0, L.n - 1].some((i) => Math.hypot(L.x[i] - x, L.z[i] - z) < s.half + 1 && Math.abs(L.y[i] - y) < 0.7); })) continue;
        for (const slope of on && on.r.sub === 'steps' ? [STEEP] : SLOPES) {
          const pts = [x, z], ey = [y];
          let done = false;
          for (let s = STEP; s <= FAR; s += STEP) {
            const [a, b] = at(s), g = inCell(a, b) ? ground(a, b) : NaN;
            if (!(g === g) || g > y + 0.5 || inHouse(cell, a, b) || onLane(cell, a, b, half) || cell.water.some((r) => pointInRing(r, a, b))) break;
            const h = y - slope * s;
            pts.push(a, b);
            // (a gap in the ground right behind the end, the bank of a river say: only over a short one)
            if (gap > HIGH && s > GAP) break;
            if (h <= g + 0.03) { ey.push(g + 0.01); done = true; break; }
            ey.push(h);
          }
          if (!done) continue;
          made.push({ p, rd, pts, ey, half, steps: slope === STEEP });
          break;
        }
      }
    }
  }
  for (const m of made) {
    const n = m.ey.length, pts = Float64Array.from(m.pts), ey = Float32Array.from(m.ey);
    let len = 0;
    for (let i = 2; i < pts.length; i += 2) len += Math.hypot(pts[i] - pts[i - 2], pts[i + 1] - pts[i - 1]);
    const rec = bounds(Object.assign({}, m.rd, { pts, ey, on: new Uint8Array(n).fill(1, 0, n - 1), s0: 0, len, width: m.half * 2, sidewalk: 0, di: -1, pr: null, sub: m.steps ? 'steps' : m.rd.sub === 'steps' ? 'footway' : m.rd.sub, name: '', high: false, lead: true, tunnel: false }), pts);
    const q = Object.assign({}, rec, { parts: null, touch: [1, 1], th: 0.3, known: false, wet: new Uint8Array(n), over: new Uint8Array(n) });
    rec.parts = [q];
    cell.roads.push(rec);
    const d = bounds({ pts, ey, l: m.half, r: m.half, th: 0.3, rail: false, path: true, motor: false, rd: q, lead: true }, pts), w = m.half + 0.1;
    d.x0 -= w; d.z0 -= w; d.x1 += w; d.z1 += w;
    cell.decks.push(d);
  }
}
