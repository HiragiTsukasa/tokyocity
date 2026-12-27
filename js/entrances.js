// The ways down to underground stations that only the map knows: a point with a name on the pavement, no survey of the stair.
// Real: the place and the name. Assumed: that the stair runs along the street it stands at, its width (2.2 m, or 1.6 m where the
// pavement is narrow) and its depth; it ends at a closed gate like the others (js/stairs.js builds it as it builds the measured ones).
// None is made up where there is no room beside the lanes, the houses and the footways, nor for an entrance inside a building.
//
//   mappedEntrances(cell, found, { lanes, ground, clearOf, inHouse, lifts }) → [{ s, T }], in the form of js/structshapes.js `stair(i)`

const RISE = 0.166, TREAD = 0.3, STEPS = 23;
const NEAR = 9;               // a measured stair this near is the entrance itself
const NOTHING = { deckAt: () => null, deck: () => null };

export function mappedEntrances(cell, found, { lanes, ground, clearOf, inHouse, lifts }) {
  const out = [], taken = [];
  const pts = (cell.pois || []).filter((p) => p.cls === 'entrance' && p.sub === 'subway_entrance');
  if (!pts.length) return out;
  pts.sort((a, b) => a.x - b.x || a.z - b.z);
  for (const f of found) if (f.s.build === 'under') for (const p of f.s.path) if (f.s.mouth || ground(p.x, p.z) - p.y < 1.6) taken.push(p);
  const line = [];
  for (const r of lanes) line.push(r);
  const walks = cell.roads.filter((r) => r.cls === 'path' && r.sub !== 'steps' && !r.tunnel && !r.ey);
  for (const p of pts) {
    if (taken.some((q) => Math.hypot(q.x - p.x, q.z - p.z) < NEAR) || lifts.some((l) => Math.hypot(l.x - p.x, l.z - p.z) < 3) || inHouse(cell, p.x, p.z)) continue;
    let best = null;
    for (const half of [1.1, 0.8]) {
      for (const d of alongStreet(line, p)) {
        const n = STEPS * TREAD, y = ground(p.x, p.z), path = [{ x: p.x, z: p.z, y, steps: 0 }, { x: p.x + d[0] * n, z: p.z + d[1] * n, y: y - STEPS * RISE, steps: STEPS }];
        if (!clearOf(lanes, path, half, ground)) continue;
        const [a, b] = path, off = Math.hypot(a.x - p.x, a.z - p.z);
        if (off > 2.5) continue;
        a.y = ground(a.x, a.z); b.y = a.y - STEPS * RISE;
        // the whole of it in this cell, so that no other one has to know of it; and nothing of a house in the opening or before it
        const w = half + 0.5, ux = d[0], uz = d[1];
        let ok = true;
        for (let t = -1.2; ok && t <= n + 0.61; t += 0.6) for (const o of [-w, 0, w]) {
          const x = a.x + ux * t - uz * o, z = a.z + uz * t + ux * o;
          if (x < cell.x0 + 1 || x > cell.x1 - 1 || z < cell.z0 + 1 || z > cell.z1 - 1 || inHouse(cell, x, z)) { ok = false; break; }
          if (Math.abs(ground(x, z) - a.y) > 0.6) { ok = false; break; }
        }
        if (!ok) continue;
        const bad = off + crossed(walks, a, ux, uz, n, half);
        if (bad < 6 && (!best || bad < best.bad)) best = { bad, half, path };
      }
      if (best) break;
    }
    if (!best) continue;
    if (taken.some((q) => best.path.some((v) => Math.hypot(q.x - v.x, q.z - v.z) < 3))) continue;
    taken.push(...best.path);
    out.push({ s: { kind: 'stairs', build: 'under', width: best.half * 2, path: best.path, left: 1, right: 1, center: 0, ramp: 0, covered: true, name: /[぀-ヿ一-鿿]/.test(p.name) ? p.name : '', problem: 0, mapped: 1 }, T: NOTHING });
  }
  return out;
}

// both directions of the street nearest to p, as unit vectors
function alongStreet(lanes, p) {
  let bd = 25, dx = 0, dz = 0;
  for (const r of lanes) {
    if (p.x < r.x0 - 25 || p.x > r.x1 + 25 || p.z < r.z0 - 25 || p.z > r.z1 + 25) continue;
    const q = r.pts;
    for (let k = 0; k + 3 < q.length; k += 2) {
      const ex = q[k + 2] - q[k], ez = q[k + 3] - q[k + 1], l = Math.hypot(ex, ez);
      if (l < 0.5) continue;
      const u = Math.max(0, Math.min(1, ((p.x - q[k]) * ex + (p.z - q[k + 1]) * ez) / (l * l))), d = Math.hypot(p.x - q[k] - ex * u, p.z - q[k + 1] - ez * u) - r.width / 2;
      if (d < bd) { bd = d; dx = ex / l; dz = ez / l; }
    }
  }
  return dx || dz ? [[dx, dz], [-dx, -dz]] : [];
}
// metres of mapped footways that the opening would cut off
function crossed(walks, a, ux, uz, n, half) {
  let sum = 0;
  for (const r of walks) {
    const q = r.pts;
    for (let k = 0; k + 3 < q.length; k += 2) {
      const ex = q[k + 2] - q[k], ez = q[k + 3] - q[k + 1], l = Math.hypot(ex, ez), m = Math.max(1, Math.ceil(l / 0.5));
      if (Math.min(Math.abs(q[k] - a.x), Math.abs(q[k + 2] - a.x)) > l + n + 3 || Math.min(Math.abs(q[k + 1] - a.z), Math.abs(q[k + 3] - a.z)) > l + n + 3) continue;
      for (let i = 0; i < m; i++) {
        const x = q[k] + ex * (i + 0.5) / m - a.x, z = q[k + 1] + ez * (i + 0.5) / m - a.z, s = x * ux + z * uz;
        if (s > 0.6 && s < n + 0.3 && Math.abs(z * ux - x * uz) < half + 0.5) sum += l / m;
      }
    }
  }
  return sum;
}
