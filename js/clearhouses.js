// Guessed houses that would stand in the way of a footbridge, a deck or stairs (in the cell worker). The map knows the outline of such a
// house but not its height, so the game has to guess one. Where a measured deck runs through the guess, the guess is wrong:
//  - a small one with the end of a deck or a flight of stairs inside is the roof over those stairs: a roof on posts;
//  - one that decks cross from side to side ends below them where there is room for a storey, or begins above them where the scan knows it is that high (js/housetops.js); a guess is
//    not lifted over a deck: it is left out.
// Houses of known height, and the real models that take the place of a house, stay as they are. But the box that stands in for a station until its real
// model is there does not stop who walks on a raised floor or a stair through it (thru, js/world.js collide): the floor is measured, the box is not the building.
//    So a low small one of known height is the roof over the stairs that end in it, too, and so is one over stairs that lead down into the ground.
import { pointInRing } from './grid.js?v=10';

const SMALL = 130, LARGE = 2500, ROOM = 2.7, STOREY = 2.8;     // m², m²; m of head room under a roof; m, the lowest house

// a thin roof on posts (js/cellmesh.js buildShelter draws what is thin and has no known body)
function shelter(b, y) { b.minH = y; b.h = y + 0.3; b.estimated = true; }

export function clearHouses(cell) {
  const D = cell.decks.filter((d) => !d.ring && !d.rail && !d.motor && !d.lid && d.low !== 2 && !d.under && (d.path || d.stair) && d.ey && d.pts.length >= 4);
  const G = cell.decks.filter((d) => d.pts && d.under && d.stair && d.ey);      // (stairs into the ground)
  if (!D.length && !G.length) return;
  const gone = [];
  for (const b of cell.buildings) {
    if (b.minH > 2.4 || b.h < 3 || (!b.estimated && b.area < SMALL && b.h > 6)) continue;
    const x0 = b.cx - b.rad, x1 = b.cx + b.rad, z0 = b.cz - b.rad, z1 = b.cz + b.rad, base = cell.lat.heightAt(b.cx, b.cz);
    let low = Infinity, high = -Infinity, len = 0, outs = 0, ends = false;
    for (const d of D) {
      if (d.x1 < x0 || d.x0 > x1 || d.z1 < z0 || d.z0 > z1) continue;
      const p = d.pts, n = p.length >> 1;
      let into = 0, first = false, last = false, l = 1e9, h = -1e9;
      for (let i = 0; i + 1 < n; i++) {
        const ex = p[i * 2 + 2] - p[i * 2], ez = p[i * 2 + 3] - p[i * 2 + 1], L = Math.sqrt(ex * ex + ez * ez), m = Math.max(1, Math.ceil(L));
        for (let k = i ? 1 : 0; k <= m; k++) {
          const t = k / m, y = d.ey[i] + (d.ey[i + 1] - d.ey[i]) * t;
          if (y > base + b.h + 0.5 || !pointInRing(b.ring, p[i * 2] + ex * t, p[i * 2 + 1] + ez * t)) continue;
          into += L / m; if (y < l) l = y; if (y > h) h = y;
          if (i === 0 && k === 0) first = true;
          if (i === n - 2 && k === m) last = true;
        }
      }
      if (into < 1) continue;
      len += into; low = Math.min(low, l - (d.th || 0.4)); high = Math.max(high, h);
      outs += (first ? 0 : 1) + (last ? 0 : 1); if (first || last) ends = true;
    }
    if (b.area < SMALL && b.h <= 6 && G.some((d) => [0, d.pts.length - 2].some((e) => Math.abs(d.ey[e >> 1] - base) < 1.2 && pointInRing(b.ring, d.pts[e], d.pts[e + 1])))) { shelter(b, ROOM); continue; }
    if (!len) continue;
    b.thru = true;
    if (!b.estimated && !(b.area < SMALL && ends)) continue;
    if (b.area < SMALL) shelter(b, Math.max(ROOM, high - base + ROOM));
    else if (outs > 1 && b.area < LARGE) {      // (a station is entered from many sides: that is its concourse)
      if (low - base >= STOREY + 0.3) b.h = Math.min(b.h, low - base - 0.2);
      else if (!ends) { const y = high - base + ROOM; if (b.top !== undefined && b.top - base > y + STOREY) b.minH = y; else gone.push(b); }
    }
  }
  if (gone.length) cell.buildings = cell.buildings.filter((b) => !gone.includes(b));
}
