// Where a stair, a footbridge or a passage comes down to the ground right behind the wall of a real building model, or under its eaves: the way out from
// there to the open. The survey draws the roof over a stair, or the front of a station, as a closed block; the stair of the map leads through it. The last
// metres are opened like those of a street that runs through a model (js/plateau.js: _lowRails, js/deckcut.js: lowBands). A foot that has no
// open ground within REACH really lies in a building: its wall stays closed.
//
//   feet(cells, x0, z0, x1, z1, terrainY, out)      appends [ax, az, bx, bz, height at a, at b, half the width, LEAD_ROOM, how far beside the middle a model counts]
//
// Calculation only: no three.js, no DOM.
export const LEAD_ROOM = 2.75;           // m of head room; also the mark by which js/deckcut.js knows these ways
const REACH = 5, BACK = 1.2;             // m from the foot outwards, and back over the stair
const OVER = 1.7, UNDER = 2.1, ALONG = 12;   // m: a way this little over the ground, or in it, has the walls of the ground (js/world.js _aloft, isBelow); so much of it is opened from each end
const WAY_ROOM = 2.7;
const LEVEL = 0.6;                       // m between the end of the way and the ground

const listOf = (cell, terrainY) => {
  if (cell._feet && cell._feet.of === cell.decks) return cell._feet;
  const L = []; L.of = cell.decks;
  for (const d of cell.decks) {
    if (!d.pts || d.ring || d.rail || d.motor || d.lid || !(d.stair || d.path)) continue;
    const p = d.pts, n = p.length, half = Math.min(2.5, Math.max(d.l, d.r));
    for (const e of [0, n - 2]) {
      const x = p[e], z = p[e + 1], y = d.ey[e >> 1];
      if (x < cell.x0 || x >= cell.x1 || z < cell.z0 || z >= cell.z1) continue;
      const g = terrainY(x, z);
      if (!(y - g < OVER && g - y < UNDER)) continue;
      let k = e ? e - 2 : 2;
      while (k > 0 && k < n - 2 && Math.hypot(p[k] - x, p[k + 1] - z) < 0.3) k += e ? -2 : 2;
      const l = Math.hypot(x - p[k], z - p[k + 1]);
      if (l < 0.05) continue;
      if (!d.stair) along(L, d, e, half, terrainY);
      if (Math.abs(g - y) > LEVEL) continue;
      const ux = (x - p[k]) / l, uz = (z - p[k + 1]) / l, b = Math.min(BACK, l), gy = terrainY(x + ux * REACH, z + uz * REACH);
      if (!(Math.abs(gy - g) < 1.5)) continue;      // (a bank or a wall there: no way on)
      L.push([x - ux * b, z - uz * b, x + ux * REACH, z + uz * REACH, y, Math.round(gy * 20) / 20, half]);
    }
  }
  return (cell._feet = L);
};
// the first metres of a level way from its end e on, as far as it lies so little over the ground, or in it, that a wall stops who walks there
function along(L, d, e, half, terrainY) {
  const p = d.pts, n = p.length, s = e ? -2 : 2;
  for (let k = e, far = 0; k + s >= 0 && k + s < n && far < ALONG; k += s) {
    const ax = p[k], az = p[k + 1], l = Math.hypot(p[k + s] - ax, p[k + s + 1] - az);
    if (l < 0.05) continue;
    const f = Math.min(1, (ALONG - far) / l), bx = ax + (p[k + s] - ax) * f, bz = az + (p[k + s + 1] - az) * f, ya = d.ey[k >> 1], yb = ya + (d.ey[(k + s) >> 1] - ya) * f, g = terrainY(bx, bz);
    if (!(yb - g < OVER && g - yb < UNDER)) return;
    L.push([ax, az, bx, bz, ya, yb, half, WAY_ROOM]);
    far += l;
  }
}
export function feet(cells, x0, z0, x1, z1, terrainY, out) {
  for (const c of cells) {
    if (!c.decks || !c.decks.length || c.x0 > x1 + 8 || c.x1 < x0 - 8 || c.z0 > z1 + 8 || c.z1 < z0 - 8) continue;
    for (const f of listOf(c, terrainY)) if (Math.min(f[0], f[2]) < x1 && Math.max(f[0], f[2]) > x0 && Math.min(f[1], f[3]) < z1 && Math.max(f[1], f[3]) > z0) out.push(f[0], f[1], f[2], f[3], f[4], f[5], f[6], f[7] || LEAD_ROOM, 0.6);
  }
  return out;
}
