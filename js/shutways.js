// Where nobody walks: the lanes of an expressway and the bed of a railway that lie on the ground. Their fences and walls (js/beds.js,
// js/wallfaces.js) have gaps, where a street comes near, at a portal, at the foot of a ramp; whoever gets through one would stroll on over the
// tracks. So the strip itself is closed, whatever stands beside it: from its edge it goes no further, and who is in it is led out.
// It stays open where a street or a path crosses it at its level, a level crossing for example, and for trams that run in a street.

const RAIL = 1.7;        // half the width of a track that is closed (m): the ends of its sleepers and a hand's breadth
const SIDE = 0.9;        // a crossing is as wide as the way and this much more on either side (m)
const EDGE = 0.05;

// (a lane between two ramps is a service road or a small street in the map, but it has the name of the expressway: it opens no way across the lanes. It is not closed itself: some side streets carry that name, too)
const EXPRESS = /^首都高速|高速道路$|自動車道$/;
const express = (rd) => rd.cls === 'motorway' || (rd.cls !== 'path' && rd.cls !== 'rail' && rd.cls !== 'transit' && !!rd.name && EXPRESS.test(rd.name));
const walkable = (rd) => !rd.tunnel && !express(rd) && rd.cls !== 'rail' && rd.cls !== 'transit' && rd.sub !== 'platform';
const shut = (rd) => !rd.tunnel && (rd.cls === 'motorway' || ((rd.cls === 'rail' || rd.cls === 'transit') && rd.sub !== 'tram'));

function listOf(cell) {
  const out = { shut: [], open: [] };
  for (const rd of cell.roads) {
    const s = shut(rd), L = s ? out.shut : walkable(rd) ? out.open : null;
    if (!L) continue;
    const p = rd.pts, w = s ? (rd.cls === 'motorway' ? rd.width / 2 : RAIL) : rd.width / 2 + rd.sidewalk + SIDE;
    for (let i = 0; i + 3 < p.length; i += 2) {
      if (rd.on ? rd.on[i >> 1] : rd.bridge) continue;            // (on a bridge: its deck, js/world.js: _decksAt)
      L.push({ ax: p[i], az: p[i + 1], ex: p[i + 2] - p[i], ez: p[i + 3] - p[i + 1], w, rail: s && rd.cls !== 'motorway', x0: Math.min(p[i], p[i + 2]) - w, x1: Math.max(p[i], p[i + 2]) + w, z0: Math.min(p[i + 1], p[i + 3]) - w, z1: Math.max(p[i + 1], p[i + 3]) + w });
    }
  }
  return out;
}
const inside = (s, x, z) => {
  if (x < s.x0 || x > s.x1 || z < s.z0 || z > s.z1) return false;
  const l2 = s.ex * s.ex + s.ez * s.ez, t = l2 > 0 ? Math.max(0, Math.min(1, ((x - s.ax) * s.ex + (z - s.az) * s.ez) / l2)) : 0, dx = s.ax + s.ex * t - x, dz = s.az + s.ez * t - z;
  return dx * dx + dz * dz < s.w * s.w ? { d: Math.sqrt(dx * dx + dz * dz), qx: x + dx, qz: z + dz } : false;
};
/** The nearest place beside the closed strip that (x, z) on the ground of a cell lies in; null: it lies in none, or where a way crosses it. */
export function shutAt(cell, x, z, out) {
  const L = cell._shutWays || (cell._shutWays = listOf(cell));
  if (!L.shut.length) return null;
  let hit = null, by = null;
  for (const s of L.shut) { const h = inside(s, x, z); if (h && (!hit || s.w - h.d < by.w - hit.d)) { hit = h; by = s; } }
  if (!hit) return null;
  for (const o of L.open) {
    // (a path that only runs along a track, a piece of a station say, is no crossing)
    if (by.rail && Math.abs(o.ex * by.ez - o.ez * by.ex) < 0.3 * Math.hypot(o.ex, o.ez) * Math.hypot(by.ex, by.ez)) continue;
    if (inside(o, x, z)) return null;
  }
  let nx = x - hit.qx, nz = z - hit.qz, d = hit.d;
  if (d < 1e-4) { d = Math.hypot(by.ex, by.ez) || 1; nx = by.ez; nz = -by.ex; }
  out.x = hit.qx + nx / d * (by.w + EDGE); out.z = hit.qz + nz / d * (by.w + EDGE); out.stop = false;
  return out;
}
