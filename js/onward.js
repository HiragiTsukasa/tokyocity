// Used by the cell worker (js/leads.js) and by the page (js/stairfeet.js). Imports nothing: what stands here must not bring the builders of the cells to the page.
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
