// Ways below the ground: the ramps of underpasses, road tunnels, passages for pedestrians. Runs in the cell worker with js/cellbuilder.js;
// no three.js, no DOM.
//
//   lowWays(B, cell, tile)   after the decks of a cell (CellBuilder._decks), before its stairs: gives the streets and paths that run below the
//                            ground a floor of their own (cell.decks: low 1 = open to the sky, 2 = the ground goes on above it) and says
//                            where the ground opens for them (cell.low.cut)
//   buildLow(ge, cell)       walls, parapets, ceilings with their lamps, portals, written into the mesh 'elevated' (js/cellmesh.js)
//
// The structure data knows where a way is dug in (kind 6) and the floor of a tunnel whose mouths are both known (kind 7, js/waysplit.js: deep).
// The elevation data, with a value every 4 m, shows a ramp between walls as a soft hollow: the ground is cut away as far as that hollow
// reaches, the wall stands at the edge of the way, and between the two the ground is level again (the shoulder).
// A tunnel that leads to where nothing is known ends at a portal, dark behind it. Nobody goes in there, and cars vanish in it.
import { sq } from './grid.js?v=10';
import { profileY } from './levels.js?v=10';
import { due } from './step.js?v=10';
import { paint } from './surfaces.js?v=10';
import { inside, face, box, tint, KEYM, K } from './waysteps.js?v=10';

const STEP = 2.5;                     // a place every so many metres along the way
const DEEP = 0.45;                    // the sides of a ramp have walls from this depth on (m)
const FOOT = 0.75, WALL = 0.3, PARA = 0.95;   // narrow footway beside the lanes, thickness of the walls, parapet above the street (m)
const HIGH = 4.7, LOWH = 2.5;         // clear height for cars, for people
const ROOM = 2.6;                     // a tunnel with less ground above its floor than this all along is a way on the ground, below a house or a railway
const THIN = 0.5;                     // … and one whose floor lies at the level of the street where two pieces of it meet has not been measured: shut (m)
const OFF = [0.5, 1, 1.6, 2.4, 3.4, 4.6, 6];

let WALLC, CEIL, LAMP, CAP, BLACK, KERB, BED, ROADC;
function paints() { if (WALLC) return; WALLC = paint(0xb3b1a9); CEIL = paint(0x8d8c86); LAMP = paint(0xfffbe8); CAP = paint(0xa9a69e); BLACK = paint(0x050506); KERB = paint(0xa3a19b); BED = paint(0x55565a); ROADC = paint(0x4b4c50); }

const isLow = (r) => r.pr && !r.pr.rel && r.cls !== 'rail' && r.cls !== 'transit' && (r.pr.kind === 7 ? r.tunnel : r.pr.kind === 6 && !r.tunnel);
export const lowKind = isLow;
const joins = (a, b) => { const p = a.pts, q = b.pts, e = p.length - 2, f = q.length - 2; return [[0, 0], [0, f], [e, 0], [e, f]].some(([i, j]) => Math.abs(p[i] - q[j]) + Math.abs(p[i + 1] - q[j + 1]) < 0.5); };
// The ways by the places of their two ends: (x, z) → those that may end within a metre of there, in the order of the list
function byEnds(list) {
  const M = new Map(), put = (x, z, i) => { const k = sq(Math.floor(x / 2), Math.floor(z / 2)), l = M.get(k); if (!l) M.set(k, [i]); else if (l[l.length - 1] !== i) l.push(i); };
  list.forEach((r, i) => { const p = r.pts || r, e = r.pts ? p.length - 2 : 0; put(p[0], p[1], i); if (e) put(p[e], p[e + 1], i); });
  return (x, z) => {
    const u0 = Math.floor((x - 1) / 2), u1 = Math.floor((x + 1) / 2), v0 = Math.floor((z - 1) / 2), v1 = Math.floor((z + 1) / 2);
    let out = null, one = true;
    for (let u = u0; u <= u1; u++) for (let v = v0; v <= v1; v++) { const l = M.get(sq(u, v)); if (l) { one = !out; out = out ? out.concat(l) : l; } }
    if (!out) return NONE;
    if (one) return out.map((i) => list[i]);      // (in order already, each once)
    return [...new Set(out)].sort((a, b) => a - b).map((i) => list[i]);
  };
}
const NONE = [];
const run = (p) => { let l = 0; for (let i = 0; i + 3 < p.length; i += 2) l += Math.hypot(p[i + 2] - p[i], p[i + 3] - p[i + 1]); return l; };

// the paths of all stairs of a map tile (asked for again and again)
const PATHS = new WeakMap();
function pathsOf(T) {
  let L = PATHS.get(T);
  if (!L) { L = { p: [], x: null, z: null }; for (const i of T.inBox(-Infinity, -Infinity, Infinity, Infinity).stairs) { const s = T.stair(i), p = s && s.path; if (p && p.length > 1) L.p.push(p); } L.x = Float64Array.from(L.p, (p) => p[0].x); L.z = Float64Array.from(L.p, (p) => p[0].z); PATHS.set(T, L); }
  return L;
}
// a stair whose foot is at the place a, and that comes up to the ground
function stairUp(B, a, h) {
  for (const t of B._tiles.values()) {
    const d = t.state === 'ready' && B.struct && B.struct.tile(t.tx, t.ty), T = d && d.shapes;
    if (!T) continue;
    const L = pathsOf(T);
    for (let i = 0; i < L.x.length; i++) {
      const x = L.x[i], z = L.z[i], p = L.p[i]; if (!(x >= a[0] - 2 && x < a[0] + 2 && z >= a[1] - 2 && z < a[1] + 2)) continue;
      for (const [u, v] of [[p[0], p[p.length - 1]], [p[p.length - 1], p[0]]]) if (Math.hypot(u.x - a[0], u.z - a[1]) < 2 && Math.abs(u.y - a[2]) < 1 && Math.abs(h.groundAt(v.x, v.z) - v.y) < 1.2) return true;
    }
  }
  return false;
}

export function* lowWays(B, cell, tile) {
  const lat = cell.lat, h = B.hydro, R = B._records(tile, cell.gx, cell.gy).roads;
  const ground = (x, z) => (inside(cell, x, z) ? lat.heightAt(x, z) : h.groundAt(x, z));
  // the ends of the ways around: where does a tunnel go on, and is it open?
  const ends = [], near9 = [];
  for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
    const gx = cell.gx + dx, gy = cell.gy + dy, t = B._tiles.get(Math.floor(gx / K) * KEYM + Math.floor(gy / K));
    if (!t || t.state !== 'ready') continue;
    for (const r of B._records(t, gx, gy).roads) { if (!r.tunnel) near9.push(r); if ((r.tunnel || isLow(r)) && r.cls !== 'rail' && r.cls !== 'transit') { const p = r.pts, e = p.length - 2; ends.push([p[0], p[1], r], [p[e], p[e + 1], r]); } }
  }
  const atStreets = byEnds(near9);
  const streetsAt = (x, z) => atStreets(x, z).filter((r) => { const p = r.pts, e = p.length - 2; return Math.abs(p[0] - x) + Math.abs(p[1] - z) < 0.8 || Math.abs(p[e] - x) + Math.abs(p[e + 1] - z) < 0.8; });
  // Which tunnels are open. Those that hang together have the same say. What the data gives is the floor of a passage when there is room enough
  // below the ground somewhere, and when every end of it leads out: to a street or a path on the ground, a ramp, a stair that comes up. The
  // corridors of the stations have ends that lead to a gate or to rooms of which nothing is known; they stay shut.
  const shut = cell.low.shut = new Set(), mouthsNear = [];
  // (as functions of their own: loops run much slower inside a generator)
  const tunnels = () => {
    const L = [...new Set(ends.map((q) => q[2]))].filter((r) => r.tunnel && isLow(r));
    const up = L.map((r, i) => i), root = (i) => { while (up[i] !== i) i = up[i]; return i; }, E = L.map((r) => { const p = r.pts, e = p.length - 2; return [[p[0], p[1], profileY(r.pr, r.s0)], [p[e], p[e + 1], profileY(r.pr, r.s0 + run(p))]]; });
    const one = (a, b) => Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]) < 0.8;
    for (let i = 0; i < L.length; i++) for (let j = 0; j < i; j++) if (E[i].some((a) => E[j].some((b) => one(a, b)))) up[root(i)] = root(j);
    const M = L.map(() => -Infinity), bad = new Set(), wx = (cell.x1 - cell.x0) * 0.99, wz = (cell.z1 - cell.z0) * 0.99;
    for (let i = 0; i < L.length; i++) {
      const r = L[i], p = r.pts, k = root(i);
      for (let j = 0, c = r.s0; j < p.length; j += 2) {
        if (j) { const l = Math.hypot(p[j] - p[j - 2], p[j + 1] - p[j - 1]); M[k] = Math.max(M[k], h.groundAt((p[j] + p[j - 2]) / 2, (p[j + 1] + p[j - 1]) / 2) - profileY(r.pr, c + l / 2)); c += l; }
        M[k] = Math.max(M[k], h.groundAt(p[j], p[j + 1]) - profileY(r.pr, c));
      }
      for (const a of E[i]) {
        if (E.some((q, j) => j !== i && q.some((b) => one(a, b)))) {
          // (one tunnel goes on as another at the level of the street above: that is no floor, but the ground that was measured in its place)
          if (h.groundAt(a[0], a[1]) - a[2] < THIN) bad.add(k);
          continue;
        }
        mouthsNear.push([...a, r.cls === 'path', r]);
        if (r.cls !== 'path' && r.cls !== 'service') continue;
        if (a[0] < cell.x0 - wx || a[0] > cell.x1 + wx || a[1] < cell.z0 - wz || a[1] > cell.z1 + wz) continue;      // (nothing is known of what comes there)
        const deep = h.groundAt(a[0], a[1]) - a[2];
        if (!streetsAt(a[0], a[1]).some((o) => o.cls !== 'rail' && o.cls !== 'transit' && (isLow(o) || deep < 3)) && !stairUp(B, a, h)) bad.add(k);
      }
    }
    for (let i = 0; i < L.length; i++) if (bad.has(root(i)) || !(M[root(i)] > ROOM)) shut.add(L[i]);
    for (let i = mouthsNear.length - 1; i >= 0; i--) if (shut.has(mouthsNear[i][4])) mouthsNear.splice(i, 1);
  };
  tunnels();
  // … and a ramp for people is one when it leads to such a passage; what leads to a shut one stays as the ground is
  {
    const F = [...new Set(ends.map((q) => q[2]))].filter((r) => !r.tunnel && r.cls === 'path'), tips = mouthsNear.map((m) => [m[0], m[1]]), on = new Set();
    for (let more = true; more;) { more = false; for (const r of F) if (!on.has(r)) { const p = r.pts, e = p.length - 2; if (tips.some((t) => Math.abs(t[0] - p[0]) + Math.abs(t[1] - p[1]) < 0.8 || Math.abs(t[0] - p[e]) + Math.abs(t[1] - p[e + 1]) < 0.8)) { on.add(r); tips.push([p[0], p[1]], [p[e], p[e + 1]]); more = true; } } }
    for (const r of F) if (!on.has(r)) shut.add(r);
  }
  // The short pieces of a street between two low ways (a tunnel and its ramp, or two tunnels), with the ground above them: part of the
  // underpass, whatever the map says of them. Their floor runs from the one end to the other, open to the sky unless both are tunnels.
  const mids = new Map(), deepEnds = [];
  for (const q of ends) { const r = q[2]; if (!r.pr || shut.has(r)) continue; const p = r.pts, e = p.length - 2, last = q[0] === p[e] && q[1] === p[e + 1], y = profileY(r.pr, r.s0 + (last ? run(p) : 0)), o = last ? e - 2 : 2; deepEnds.push([q[0], q[1], y, r, p[o] - q[0], p[o + 1] - q[1], h.groundAt(q[0], q[1]) - y]); }
  if (deepEnds.length > 1) {
    const free = near9.filter((r) => !r.pr && r.cls !== 'rail' && r.cls !== 'transit' && r.cls !== 'path' && r.sub !== 'steps');
    const atFree = byEnds(free), atDeep = byEnds(deepEnds);
    const cos = (ax, az, bx, bz) => (ax * bx + az * bz) / (Math.hypot(ax, az) * Math.hypot(bx, bz) || 1);
    // (nothing leads further than 60 m from here to there)
    const far = (x, z) => { for (let i = 0; i < deepEnds.length; i++) if (Math.abs(deepEnds[i][0] - x) < 62 && Math.abs(deepEnds[i][1] - z) < 62) return false; return true; };
    const between = () => { for (const r0 of free) {
      { const p = r0.pts, e = p.length - 2; if (far(p[0], p[1]) || far(p[e], p[e + 1])) continue; }
      const lead = (side) => {
        let r = r0, last = side === 1, c = 0;
        for (let hop = 0; hop < 4 && c < 60; hop++) {
          const p = r.pts, e = p.length - 2, k = last ? e : 0, a = last ? e - 2 : 2, x = p[k], z = p[k + 1], ux = x - p[a], uz = z - p[a + 1];      // (leaves r at x, z)
          const g = atDeep(x, z).find((d) => d[3].cls === r0.cls && Math.abs(d[0] - x) + Math.abs(d[1] - z) < 0.8 && cos(ux, uz, d[4], d[5]) > 0.8);
          if (g) return { c, y: g[2], r: g[3], deep: g[6] };
          const n = atFree(x, z).find((o) => { if (o === r || o.cls !== r0.cls || o.name !== r0.name) return false; const q = o.pts, f = q.length - 2; return [0, f].some((v) => Math.abs(q[v] - x) + Math.abs(q[v + 1] - z) < 0.2 && cos(ux, uz, q[v ? f - 2 : 2] - x, q[(v ? f - 2 : 2) + 1] - z) > 0.8); });
          if (!n) return null;
          const q = n.pts; last = Math.abs(q[0] - x) + Math.abs(q[1] - z) < 0.2; r = n; c += run(q);
        }
        return null;
      };
      const a = lead(0), b = a && lead(1);
      if (!a || !b || a.r === b.r || Math.max(a.deep, b.deep) < 2.2) continue;
      const l = run(r0.pts), all = a.c + l + b.c;
      if (Math.abs(a.y - b.y) > 0.16 * all + 1) continue;
      const y = (t) => a.y + (b.y - a.y) * t / all;
      mids.set(r0, { s: [r0.s0, r0.s0 + l], y: [y(a.c), y(a.c + l)], kind: a.r.tunnel && b.r.tunnel ? 7 : 6, from: r0.s0, to: r0.s0 + l });
    } };
    between();
    for (const r of mids.keys()) { const p = r.pts, e = p.length - 2; ends.push([p[0], p[1], r], [p[e], p[e + 1], r]); }
  }
  const isOpen = (r) => mids.has(r) || (isLow(r) && !shut.has(r)), isTun = (r) => (mids.has(r) ? mids.get(r).kind === 7 : r.tunnel);
  if (!R.some(isOpen) && !mouthsNear.length) return;
  paints();
  const atEnds = byEnds(ends), at = (x, z, not) => atEnds(x, z).filter((q) => q[2] !== not && Math.abs(q[0] - x) + Math.abs(q[1] - z) < 0.8).map((q) => q[2]);
  // A street on the ground that leads to the mouth of a tunnel: the elevation data rises to the hill some metres before it. There it has a
  // floor of its own, from that of the tunnel to where the ground is down on it.
  const toMouth = (r, i) => {
    if (r.tunnel || !mouthsNear.length || r.cls === 'rail' || r.cls === 'transit' || r.sub === 'steps' || (r.di >= 0 && r.bridge)) return null;
    const p = r.pts, e = p.length - 2, L = run(p);
    for (const k of [0, 1]) {
      const x = p[k ? e : 0], z = p[k ? e + 1 : 1];
      let m = mouthsNear.find((v) => Math.abs(v[0] - x) + Math.abs(v[1] - z) < 0.8), before = 0;
      if (!m) {                                  // (or begins in the next cell)
        const o = atStreets(x, z).find((q) => q !== r && !q.tunnel && q.cls === r.cls && q.width === r.width && run(q.pts) < 30 && [0, q.pts.length - 2].some((a) => Math.abs(q.pts[a] - x) + Math.abs(q.pts[a + 1] - z) < 0.1 && ((m = mouthsNear.find((v) => { const b = a ? 0 : q.pts.length - 2; return Math.abs(v[0] - q.pts[b]) + Math.abs(v[1] - q.pts[b + 1]) < 0.8; })) || false)));
        if (!o || !m) continue;
        before = run(o.pts);
      }
      const at = (d) => { let c = 0; for (let j = 0; j < e; j += 2) { const a = k ? e - j : j, b = k ? a - 2 : a + 2, l = Math.hypot(p[b] - p[a], p[b + 1] - p[a + 1]) || 1e-6; if (c + l >= d || j + 2 >= e) { const t = Math.min(1, (d - c) / l), u = p[a] + (p[b] - p[a]) * t, v = p[a + 1] + (p[b + 1] - p[a + 1]) * t, nx = (p[b + 1] - p[a + 1]) / l * r.width * 0.45, nz = -(p[b] - p[a]) / l * r.width * 0.45; return Math.max(ground(u, v), ground(u + nx, v + nz), ground(u - nx, v - nz)); } c += l; } return ground(x, z); };
      let d = before, y = NaN;
      for (let q = before; q < before + 14 && q - before <= L; q += 1) if (at(q - before) - m[2] >= 0.15 + q * 0.07) d = q + 1;
      y = at(Math.min(L, d - before));
      if (d <= before + 0.5) return null;
      // (it goes on the way the tunnel does: a street that crosses at the mouth stays where it is, and so does one that would end in a wall)
      const o = m[4].pts, oe = o.length - 2, tip = Math.abs(o[0] - m[0]) + Math.abs(o[1] - m[1]) < 0.8, ox = tip ? o[0] - o[2] : o[oe] - o[oe - 2], oz = tip ? o[1] - o[3] : o[oe + 1] - o[oe - 1], a2 = k ? e - 2 : 2, dx = p[a2] - x, dz = p[a2 + 1] - z;
      if (ox * dx + oz * dz < 0.75 * Math.hypot(ox, oz) * Math.hypot(dx, dz)) continue;
      if (d >= L + before && y - m[2] - d * 0.07 > 2.2) continue;
      const D = Math.min(d - before, L), y1 = y - m[2] < 0.15 + d * 0.07 ? y : m[2] + d * 0.07, y0 = m[2] + (y1 - m[2]) * before / d;
      return k ? { s: [r.s0 + L - D, r.s0 + L], y: [y1, y0], kind: 6, from: r.s0 + L - D, to: r.s0 + L } : { s: [r.s0, r.s0 + D], y: [y0, y1], kind: 6, from: r.s0, to: r.s0 + D };
    }
    return null;
  };
  let n = 0;
  for (let i = 0; i < R.length; i++) {
    const r = R[i], rd = cell.roads[i];
    if (rd.parts) continue;
    const pr = mids.get(r) || (isOpen(r) ? r.pr : toMouth(r, i));
    if (!pr) continue;
    if ((++n & 3) === 0 && due()) yield;
    const tun = pr.kind === 7, foot = r.cls === 'path', hw = r.width / 2, half = hw + (foot ? 0.05 : FOOT);
    let H = foot ? LOWH : HIGH;
    // ---- places along it
    const p = r.pts, m = p.length >> 1, X = [], Z = [], S = [], Y = [];
    let c = r.s0;
    for (let k = 0; k + 1 < m; k++) {
      const dx = p[k * 2 + 2] - p[k * 2], dz = p[k * 2 + 3] - p[k * 2 + 1], l = Math.hypot(dx, dz), q = Math.max(1, Math.ceil(l / STEP));
      for (let j = k ? 1 : 0; j <= q; j++) { const t = j / q; X.push(p[k * 2] + dx * t); Z.push(p[k * 2 + 1] + dz * t); S.push(c + l * t); Y.push(profileY(pr, c + l * t)); }
      c += l;
    }
    const N = X.length;
    if (N < 2) continue;
    // (a passage for people whose floor ends below the street it comes out at, with no stair there: its last metres rise to that street, else nobody gets in or out)
    if (foot) for (const e of [0, 1]) {
      const j = e ? N - 1 : 0, x = X[j], z = Z[j], deep = ground(x, z) - Y[j];
      if (deep < 0.35 || deep > 3) continue;
      // (as far as the first track or street above it: below that it needs its height)
      let D = Math.min(S[N - 1] - S[0], deep / 0.16);
      const over = near9.filter((o) => o !== r && o.cls !== 'path' && !isLow(o) && !(o.di >= 0 && o.bridge) && o.x1 > Math.min(...X) - 9 && o.x0 < Math.max(...X) + 9 && o.z1 > Math.min(...Z) - 9 && o.z0 < Math.max(...Z) + 9 && !streetsAt(x, z).includes(o));
      for (let k = 0; k < N; k++) {
        const d = Math.abs(S[k] - S[j]);
        if (d < D && over.some((o) => { const p = o.pts, w = o.cls === 'rail' || o.cls === 'transit' ? 2 : o.width / 2; for (let i = 0; i + 3 < p.length; i += 2) { const ex = p[i + 2] - p[i], ez = p[i + 3] - p[i + 1], t = Math.max(0, Math.min(1, ((X[k] - p[i]) * ex + (Z[k] - p[i + 1]) * ez) / (ex * ex + ez * ez || 1))); if (Math.hypot(p[i] + ex * t - X[k], p[i + 1] + ez * t - Z[k]) < w) return true; } return false; })) D = d;
      }
      if (deep > D * 0.42 || at(x, z, r).some(isOpen) || !streetsAt(x, z).some((o) => o !== r && o.cls !== 'rail' && o.cls !== 'transit' && !isLow(o)) || stairUp(B, [x, z, Y[j]], h)) continue;
      for (let k = 0; k < N; k++) Y[k] += deep * Math.max(0, 1 - Math.abs(S[k] - S[j]) / D);
    }
    const NX = new Float64Array(N), NZ = new Float64Array(N), G = [new Float64Array(N), new Float64Array(N)], E = [new Float64Array(N), new Float64Array(N)], M = new Float64Array(N), A = new Float64Array(N);
    let bx0 = Math.min(...X) - half - 8, bx1 = Math.max(...X) + half + 8, bz0 = Math.min(...Z) - half - 8, bz1 = Math.max(...Z) + half + 8;
    // (the shoulder ends at the next street, or at the next way that is dug in)
    const beside = near9.filter((o) => o !== r && o.x1 > bx0 - 8 && o.x0 < bx1 + 8 && o.z1 > bz0 - 8 && o.z0 < bz1 + 8 && !(o.di >= 0 && o.bridge) && (o.cls !== 'path' || isLow(o)) && o.cls !== 'rail' && o.cls !== 'transit' && !(o.width === r.width && o.name === r.name && joins(o, r)));
    const taken = (x, z) => beside.some((o) => { const p = o.pts, w = o.width / 2 + (isLow(o) ? 0.6 : 0.1); for (let i = 0; i + 3 < p.length; i += 2) { const ex = p[i + 2] - p[i], ez = p[i + 3] - p[i + 1], t = Math.max(0, Math.min(1, ((x - p[i]) * ex + (z - p[i + 1]) * ez) / (ex * ex + ez * ez || 1))); if (Math.hypot(p[i] + ex * t - x, p[i + 1] + ez * t - z) < w) return true; } return false; });
    for (let k = 0; k < N; k++) {
      const a = Math.max(0, k - 1), b = Math.min(N - 1, k + 1), dx = X[b] - X[a], dz = Z[b] - Z[a], l = Math.hypot(dx, dz) || 1;
      NX[k] = dz / l; NZ[k] = -dx / l; M[k] = ground(X[k], Z[k]); A[k] = Infinity;
      for (const s of [0, 1]) {
        const f = s ? -1 : 1, v = [];
        for (const o of OFF) { const x = X[k] + NX[k] * f * (half + o), z = Z[k] + NZ[k] * f * (half + o); if (v.length && taken(x, z)) break; v.push(ground(x, z)); }
        // the shoulder: where the ground beside it has come up to its own level
        let top = -Infinity, e = 0;
        for (let o = 0; o < v.length; o++) if (v[o] > top + 0.12) { top = v[o]; e = o; }
        if (OFF[e] > 1 && v[e] - v[0] < 0.3) e = 0;
        G[s][k] = v[e]; E[s][k] = half + OFF[e]; A[k] = Math.min(A[k], v[0]);
      }
      A[k] = Math.min(A[k], M[k]);
    }
    // (a passage with less ground above it than cars need: as high as there is room, not a box in the street above)
    if (tun) { let deep = 0; for (let k = 0; k < N; k++) deep = Math.max(deep, (G[0][k] + G[1][k]) / 2 - Y[k]); H = Math.max(2.3, Math.min(H, deep - 0.4)); }
    // evened out: a wall has no teeth
    for (const s of [0, 1]) for (const T of [G[s], E[s]]) { const o = T.slice(); for (let k = 0; k < N; k++) T[k] = (o[Math.max(0, k - 1)] + 2 * o[k] + o[Math.min(N - 1, k + 1)]) / 4; }
    // ---- which of it is low, and what is covered by the ground
    const on = new Uint8Array(N - 1), lid = new Uint8Array(N - 1);
    for (let k = 0; k + 1 < N; k++) {
      const d = (j) => Math.max(G[0][j], G[1][j], M[j]) - Y[j];
      on[k] = tun ? 2 : (Math.max(d(k), d(k + 1)) > DEEP && !(S[k] < pr.from - 0.1 || S[k + 1] > pr.to + 0.1)) ? 1 : 0;
      if (tun) lid[k] = Math.min(A[k] - Y[k], A[k + 1] - Y[k + 1]) > H + 0.45 ? 2 : 1;
    }
    // (near its mouths a small tunnel whose roof would stand in the street above like a box: a cutting there, its real mouth lies further in)
    if (tun && (foot || r.cls === 'service' || r.cls === 'minor')) {
      const out = (k) => Math.max(G[0][k], G[1][k]) - Y[k] < 2.05;
      for (let k = 0; k + 1 < N; k++) if (lid[k] === 1 && out(k) && out(k + 1)) { on[k] = 1; lid[k] = 0; }
      for (let a = 0; a < N - 1;) { let b = a; while (b < N - 1 && on[b] === on[a]) b++; if (S[b] - S[a] < 5 && a > 0 && b < N - 1) for (let k = a; k < b; k++) { on[k] = 3 - on[k]; lid[k] = on[k] === 2 ? 1 : 0; } a = b; }
    }
    // (a street that crosses above an open cutting has a bridge there, whatever the map says of it: the cutting is covered as wide as the street)
    const over = new Uint8Array(N - 1);
    for (const o of near9) {
      if (o === r || o.tunnel || o.cls === 'rail' || o.cls === 'transit' || (o.di >= 0 && o.bridge) || (o.pr && o.pr.kind > 0 && o.pr.kind !== 4 && o.pr.kind !== 5) || o.x1 < bx0 || o.x0 > bx1 || o.z1 < bz0 || o.z0 > bz1 || joins(o, r)) continue;
      const q = o.pts, w = o.width / 2 + (o.sidewalk || 0) + 0.4;
      for (let i = 0; i + 3 < q.length; i += 2) for (let k = 0; k + 1 < N; k++) {
        if (on[k] !== 1) continue;
        const ax = X[k], az = Z[k], rx = X[k + 1] - ax, rz = Z[k + 1] - az, ex = q[i + 2] - q[i], ez = q[i + 3] - q[i + 1], det = rx * ez - rz * ex;
        if (Math.abs(det) < 1e-6) continue;
        const t = ((q[i] - ax) * ez - (q[i + 1] - az) * ex) / det, u = ((q[i] - ax) * rz - (q[i + 1] - az) * rx) / det, sin = Math.abs(det) / (Math.hypot(rx, rz) * Math.hypot(ex, ez) || 1);
        if (t < 0 || t > 1 || u < 0 || u > 1 || sin < 0.35) continue;
        const s = S[k] + (S[k + 1] - S[k]) * t, m = w / sin + half * Math.sqrt(1 - sin * sin) / sin;
        for (let v = 0; v + 1 < N; v++) if (on[v] === 1 && S[v + 1] > s - m && S[v] < s + m && Math.min(Math.max(G[0][v], G[1][v]) - Y[v], Math.max(G[0][v + 1], G[1][v + 1]) - Y[v + 1]) > 2.5) over[v] = 1;
      }
    }
    for (let k = 0; k + 1 < N; k++) if (over[k]) { on[k] = 2; lid[k] = 1; }
    for (let k = 0, off = -1; k <= N - 1; k++) if (k < N - 1 && !on[k]) { if (off < 0) off = k; } else { if (off > 0 && k < N - 1 && S[k] - S[off] < 12) on.fill(1, off, k); off = -1; }
    if (!on.some((v) => v)) continue;
    // ---- the record of the way in pieces: on the ground, low
    rd.parts = []; rd.low = on.some((v) => v === 2) ? 2 : 1;
    if (tun) { Object.defineProperty(rd, 'tunnel', { value: false, enumerable: true, configurable: true, writable: true }); rd.tun = false; }
    const pts = new Float64Array(N * 2), ey = new Float32Array(N).fill(NaN), up = new Uint8Array(N);
    for (let k = 0; k < N; k++) { pts[k * 2] = X[k]; pts[k * 2 + 1] = Z[k]; if (on[k] || (k && on[k - 1])) ey[k] = Y[k]; if (k < N - 1) up[k] = on[k] ? 1 : 0; }
    for (let a = 0; a < N - 1;) {
      let b = a; while (b < N - 1 && on[b] === on[a]) b++;
      const q = Object.assign({}, rd, { parts: null, pts: pts.slice(a * 2, b * 2 + 2), s0: S[a], len: S[b] - S[a], sidewalk: 0, di: -1, tunnel: false });
      if (on[a]) { q.ey = ey.slice(a, b + 1); q.touch = [0, 0]; q.lowPart = true; q.dark = on[a] === 2; }
      rd.parts.push(q);
      if (on[a]) {
        const W = { rd: q, tun: on[a] === 2, foot, half, H, road: !tun, X: X.slice(a, b + 1), Z: Z.slice(a, b + 1), Y: Y.slice(a, b + 1), S: S.slice(a, b + 1), NX: NX.slice(a, b + 1), NZ: NZ.slice(a, b + 1), M: M.slice(a, b + 1), G: [G[0].slice(a, b + 1), G[1].slice(a, b + 1)], E: [E[0].slice(a, b + 1), E[1].slice(a, b + 1)], lid: lid.slice(a, b), n: b - a + 1, mouth: [0, 0], dark: [0, 0], len: pr.s[pr.s.length - 1], wide: [0, 0] };
        // (how high it is inside: below a street no higher than leaves the street where it is; a road tunnel into a hill has its full height up to its mouth)
        W.small = tun && (foot || r.cls === 'service' || r.cls === 'minor');
        W.C = new Float64Array(W.n).fill(H);
        if (W.road || W.small) { let low = H; for (let k = 0; k < W.n; k++) { W.C[k] = Math.max(2.05, Math.min(H, Math.min(W.G[0][k], W.G[1][k]) - W.Y[k] - 0.32)); low = Math.min(low, W.C[k]); } if (W.road) W.C.fill(low); }
        for (const e of [0, 1]) {
          const j = e ? b : a, x = X[j], z = Z[j];
          if (j !== (e ? N - 1 : 0) && on[a] === 2 && on[e ? j : j - 1] === 1) { W.mouth[e] = 1; continue; }
          if (j !== (e ? N - 1 : 0) || (S[j] > 0.3 && S[j] < W.len - 0.3)) continue;       // (cut there only for the cell)
          const O = at(x, z, r);
          for (const o of streetsAt(x, z)) W.wide[e] = Math.max(W.wide[e], o.width / 2 + (o.cls === 'path' ? 0.05 : FOOT));
          for (const o of O) if (isOpen(o)) W.wide[e] = Math.max(W.wide[e], o.width / 2 + (o.cls === 'path' ? 0.05 : FOOT));
          // (a tunnel that goes on into one that nothing is known of is dark there: it has no mouth, nothing lies behind)
          const on2 = W.tun && O.some((o) => isTun(o) && isOpen(o)), end2 = W.tun && !on2 && O.some((o) => o.tunnel && !isOpen(o));
          if (end2) W.dark[e] = 1;
          else if (W.tun) W.mouth[e] = on2 ? 0 : 1;
          else if (!tun && O.some((o) => o.tunnel && !isOpen(o))) { W.dark[e] = 1; rd.dark = (rd.dark || 0) | (e ? 1 : 2); }
        }
        cell.low.ways.push(W);
      }
      a = b;
    }
    rd.pts = pts; rd.ey = ey; rd.on = up; rd.high = false;
  }
  if (!cell.low.ways.length) return;
  yield;
  // ---- two of them side by side have one opening: no wall where the other one is
  const L = cell.low.ways, near = (W, x, z, y) => L.some((V) => { if (V === W) return false; for (let k = 0; k + 1 < V.n; k++) { const ex = V.X[k + 1] - V.X[k], ez = V.Z[k + 1] - V.Z[k], l2 = ex * ex + ez * ez || 1, t = ((x - V.X[k]) * ex + (z - V.Z[k]) * ez) / l2; if (t < -0.01 || t > 1.01) continue; if (Math.abs((x - V.X[k]) * ez - (z - V.Z[k]) * ex) / Math.sqrt(l2) < V.half && Math.abs(V.Y[k] + (V.Y[k + 1] - V.Y[k]) * t - y) < 1.5) return true; } return false; });
  const cut = cell.low.cut;
  for (const W of L) {
    W.open = [new Uint8Array(W.n - 1), new Uint8Array(W.n - 1)];
    for (let k = 0; k + 1 < W.n; k++) for (const s of [0, 1]) {
      const f = s ? -1 : 1, x = (W.X[k] + W.X[k + 1]) / 2, z = (W.Z[k] + W.Z[k + 1]) / 2, y = (W.Y[k] + W.Y[k + 1]) / 2;
      if (near(W, x + W.NX[k] * f * (W.half + 0.35), z + W.NZ[k] * f * (W.half + 0.35), y)) W.open[s][k] = 1;
    }
    const side = (k, s, o) => { const f = s ? -1 : 1, v = o === undefined ? Math.max(W.half + WALL * 0.6, W.E[s][k] - 0.1) : o; return [W.X[k] + W.NX[k] * f * v, W.Z[k] + W.NZ[k] * f * v]; };
    for (let k = 0; k + 1 < W.n; k++) {
      if (W.lid[k] === 2) continue;
      // (where the ground beside it is hardly higher, its own edge is the edge)
      const o = (j, s) => (W.G[s][j] - W.Y[j] > DEEP ? undefined : W.half - 0.02);
      const a = side(k, 0, o(k, 0)), b = side(k + 1, 0, o(k + 1, 0)), c = side(k + 1, 1, o(k + 1, 1)), d = side(k, 1, o(k, 1));
      cut.quads.push({ p: [a[0], a[1], b[0], b[1], c[0], c[1], d[0], d[1]] });
      if (!W.open[0][k]) cut.edges.push({ p: [a[0], a[1], b[0], b[1]], n: 2 });
      if (!W.open[1][k]) cut.edges.push({ p: [d[0], d[1], c[0], c[1]], n: 2 });
      if (k === 0 && Math.abs(W.M[0] - W.Y[0]) < 0.8 && !W.mouth[0]) cut.edges.push({ p: [a[0], a[1], d[0], d[1]], n: 2 });
      if (k === W.n - 2 && Math.abs(W.M[k + 1] - W.Y[k + 1]) < 0.8 && !W.mouth[1]) cut.edges.push({ p: [b[0], b[1], c[0], c[1]], n: 2 });
    }
    // ---- its floor, the plate above it where the ground is cut, and what nobody steps over
    const floor = (a, b, low) => {
      const n = b - a + 1, d = { pts: new Float64Array(n * 2), ey: new Float32Array(n), l: W.half, r: W.half, th: 0.3, path: W.foot, rail: false, motor: W.rd.cls === 'motorway', low, rd: W.rd, clear: W.tun ? Math.min(...W.C) : 0, x0: Infinity, z0: Infinity, x1: -Infinity, z1: -Infinity };
      for (let k = 0; k < n; k++) { const x = d.pts[k * 2] = W.X[a + k], z = d.pts[k * 2 + 1] = W.Z[a + k]; d.ey[k] = W.Y[a + k]; d.x0 = Math.min(d.x0, x); d.x1 = Math.max(d.x1, x); d.z0 = Math.min(d.z0, z); d.z1 = Math.max(d.z1, z); }
      const m = W.half + 0.1; d.x0 -= m; d.z0 -= m; d.x1 += m; d.z1 += m;
      cell.decks.push(d); return d;
    };
    for (let a = 0; a < W.n - 1;) {
      let b = a; while (b < W.n - 1 && W.lid[b] === W.lid[a]) b++;
      floor(a, b, W.lid[a] === 2 ? 2 : 1);
      if (W.lid[a] === 1) { const d = floor(a, b, 0); for (let k = a; k <= b; k++) d.ey[k - a] = lidY(W, k); d.l = d.r = W.half + WALL; d.th = 0.45; d.clear = 0; d.path = true; d.lid = 1; delete d.low; d.rd = undefined; }
      a = b;
    }
    for (const s of [0, 1]) {
      let run = null;
      const end = () => { if (run && run.pts.length > 2) cell.barriers.push({ pts: Float64Array.from(run.pts), y: Float32Array.from(run.y), low: 1 }); run = null; };
      for (let k = 0; k < W.n; k++) {
        if (W.tun || (W.open[s][Math.min(k, W.n - 2)] && W.open[s][Math.max(0, k - 1)]) || W.G[s][k] - W.Y[k] < DEEP) { end(); continue; }
        const e = side(k, s, W.half + WALL);
        (run = run || { pts: [], y: [] }).pts.push(e[0], e[1]); run.y.push(W.G[s][k]);
      }
      end();
    }
    for (const e of [0, 1]) if (W.mouth[e]) { const k = e ? W.n - 1 : 0, a = side(k, 0, W.half + WALL + 0.25), b = side(k, 1, W.half + WALL + 0.25), y = lidY(W, k); cell.barriers.push({ pts: Float64Array.from([a[0], a[1], b[0], b[1]]), y: Float32Array.from([y, y]) }); }
    for (const e of [0, 1]) if (W.dark[e]) { const k = e ? W.n - 1 : 0, a = side(k, 0, W.half + WALL), b = side(k, 1, W.half + WALL); cell.barriers.push({ pts: Float64Array.from([a[0], a[1], b[0], b[1]]), y: Float32Array.from([W.Y[k] + 0.5, W.Y[k] + 0.5]) }); }
  }
}
// the plate above a tunnel near its mouth: level with the ground around it, but above its room
const lidY = (W, k) => { const g = Math.max(W.M[k], (W.G[0][k] + W.G[1][k]) / 2); return W.road || W.small ? Math.max(W.Y[k] + W.C[k] + 0.3, g) : Math.max(W.Y[k] + W.H + 0.45, Math.min(W.Y[k] + W.H + 4, (W.top || (W.top = tops(W)))[k])); };
// The street above a tunnel, where the elevation data dips into the ramp beside it: it is as high as the higher side, and has no hollow of its own
function tops(W) {
  const n = W.n, T = new Float64Array(n);
  for (let k = 0; k < n; k++) { const a = W.G[0][k], b = W.G[1][k]; T[k] = Math.max(W.M[k], Math.abs(a - b) > 1.5 ? Math.max(a, b) : (a + b) / 2); }
  const L = T.slice(), R = T.slice();
  for (let k = 1; k < n; k++) { L[k] = Math.max(T[k], L[k - 1]); R[n - 1 - k] = Math.max(T[n - 1 - k], R[n - k]); }
  for (let k = 0; k < n; k++) T[k] = Math.min(L[k], R[k]);
  return T;
}

export function* buildLow(g, cell) {
  const L = cell.low && cell.low.ways, ox = cell.ox, oz = cell.oz;
  if (!L || !L.length) return;
  for (const W of L) {
    if (due()) yield;
    const P = (k, s, o, y) => { const f = s ? -1 : 1; return [W.X[k] + W.NX[k] * f * o - ox, y, W.Z[k] + W.NZ[k] * f * o - oz]; }, hf = W.half, hw = W.rd.width / 2;
    // how light it is: daylight at the mouths, lamps inside
    const lit = (k) => { if (!W.tun) return 1; const a = W.mouth[0] || W.S[0] <= 0.3 ? W.S[k] : W.S[k], b = W.len - W.S[k], d = Math.min(a, b); return 0.42 + 0.58 * Math.max(0, 1 - d / 14); };
    for (let k = 0; k + 1 < W.n; k++) {
      const f = (lit(k) + lit(k + 1)) / 2, y0 = W.Y[k], y1 = W.Y[k + 1];
      // (a bed under all that is open: no gap beside the way looks into nothing)
      { const o = (j, s) => (W.lid[k] !== 2 && W.G[s][j] - W.Y[j] > DEEP ? Math.max(hf + WALL, W.E[s][j]) : hf + 0.05); face(g, tint(BED, f), P(k, 0, o(k, 0), y0 - 0.07), P(k + 1, 0, o(k + 1, 0), y1 - 0.07), P(k + 1, 1, o(k + 1, 1), y1 - 0.07), P(k, 1, o(k, 1), y0 - 0.07), 0, 1, 0); }
      for (const s of [0, 1]) {
        const v = s ? -1 : 1, nx = W.NX[k] * v, nz = W.NZ[k] * v;
        if (!W.foot) face(g, tint(KERB, f), P(k, s, hw - 0.02, y0 + 0.02), P(k + 1, s, hw - 0.02, y1 + 0.02), P(k + 1, s, hf, y1 + 0.03), P(k, s, hf, y0 + 0.03), 0, 1, 0);
        if (W.tun) {
          if (!W.open[s][k]) face(g, tint(WALLC, f), P(k, s, hf, y0 - 0.1), P(k + 1, s, hf, y1 - 0.1), P(k + 1, s, hf, y1 + W.C[k + 1]), P(k, s, hf, y0 + W.C[k]), -nx, 0, -nz);
          else if (k % 2 === 0) box(g, tint(WALLC, f), ...P(k, s, hf + 0.15, 0).filter((q, i) => i !== 1), 0.3, 0.25, W.NZ[k], -W.NX[k], y0 - 0.1, y0 + W.C[k]);
          if (k % 3 === 1) { const c = P(k, s, hf - 0.45, 0); box(g, LAMP, c[0], c[2], 0.6, 0.09, -W.NZ[k], W.NX[k], (y0 + W.C[k] + y1 + W.C[k + 1]) / 2 - 0.12, (y0 + W.C[k] + y1 + W.C[k + 1]) / 2, true); }
          if (W.lid[k] === 1 && !W.open[s][k]) { const g0 = lidY(W, k), g1 = lidY(W, k + 1); face(g, CAP, P(k, s, hf + WALL, y0 - 0.4), P(k + 1, s, hf + WALL, y1 - 0.4), P(k + 1, s, hf + WALL, g1), P(k, s, hf + WALL, g0), nx, 0, nz); shoulder(g, W, k, s, P); }
          continue;
        }
        const g0 = W.G[s][k], g1 = W.G[s][k + 1];
        if (W.open[s][k]) continue;
        if (Math.max(g0 - y0, g1 - y1) < DEEP) { if (Math.max(g0 - y0, g1 - y1) > 0) face(g, KERB, P(k, s, hf, y0 - 0.1), P(k + 1, s, hf, y1 - 0.1), P(k + 1, s, hf, Math.max(g1, y1) + 0.03), P(k, s, hf, Math.max(g0, y0) + 0.03), -nx, 0, -nz); continue; }
        const t0 = Math.max(g0, y0) + PARA, t1 = Math.max(g1, y1) + PARA;
        face(g, WALLC, P(k, s, hf, y0 - 0.1), P(k + 1, s, hf, y1 - 0.1), P(k + 1, s, hf, t1), P(k, s, hf, t0), -nx, 0, -nz);
        face(g, WALLC, P(k, s, hf + WALL, g0 - 0.5), P(k + 1, s, hf + WALL, g1 - 0.5), P(k + 1, s, hf + WALL, t1), P(k, s, hf + WALL, t0), nx, 0, nz);
        face(g, CAP, P(k, s, hf, t0), P(k + 1, s, hf, t1), P(k + 1, s, hf + WALL, t1), P(k, s, hf + WALL, t0), 0, 1, 0);
        shoulder(g, W, k, s, P);
      }
      if (W.tun) {
        face(g, tint(CEIL, f * 0.9), P(k, 0, hf + WALL, y0 + W.C[k]), P(k + 1, 0, hf + WALL, y1 + W.C[k + 1]), P(k + 1, 1, hf + WALL, y1 + W.C[k + 1]), P(k, 1, hf + WALL, y0 + W.C[k]), 0, -1, 0);
        if (W.lid[k] === 1) face(g, W.road ? ROADC : CAP, P(k, 0, hf + WALL, lidY(W, k)), P(k + 1, 0, hf + WALL, lidY(W, k + 1)), P(k + 1, 1, hf + WALL, lidY(W, k + 1)), P(k, 1, hf + WALL, lidY(W, k)), 0, 1, 0);
      }
    }
    // the ends of the shoulders
    for (const e of [0, 1]) for (const s of [0, 1]) {
      const k = e ? W.n - 1 : 0, q = e ? W.n - 2 : 0, b = W.E[s][k], y = W.Y[k];
      if (W.lid[q] === 2 || W.open[s][q] || W.G[s][k] - y < DEEP) continue;
      const t = W.G[s][k] + (W.tun ? 0.02 : 0), d = e ? 1 : -1;
      if (b > hf + 0.1) face(g, WALLC, P(k, s, hf, y - 0.1), P(k, s, b, y - 0.1), P(k, s, b, t), P(k, s, hf, t), -W.NZ[k] * d, 0, W.NX[k] * d);
      if (!W.tun) face(g, WALLC, P(k, s, hf, t), P(k, s, hf + WALL, t), P(k, s, hf + WALL, t + PARA), P(k, s, hf, t + PARA), -W.NZ[k] * d, 0, W.NX[k] * d);
    }
    // ---- portals
    for (const e of [0, 1]) {
      const k = e ? W.n - 1 : 0, dx = -W.NZ[k] * (e ? 1 : -1), dz = W.NX[k] * (e ? 1 : -1), y = W.Y[k], w = hf + WALL + 0.25;
      if (W.mouth[e]) {
        const t = lidY(W, k) + PARA, q = (s, o, h, d) => { const p = P(k, s, o, h); p[0] += dx * d; p[2] += dz * d; return p; };
        face(g, WALLC, q(0, w, y + W.C[k], 0.25), q(1, w, y + W.C[k], 0.25), q(1, w, t, 0.25), q(0, w, t, 0.25), dx, 0, dz);
        face(g, WALLC, q(0, w, y + W.C[k] + 0.4, -0.1), q(1, w, y + W.C[k] + 0.4, -0.1), q(1, w, t, -0.1), q(0, w, t, -0.1), -dx, 0, -dz);
        face(g, CAP, q(0, w, t, 0.25), q(1, w, t, 0.25), q(1, w, t, -0.1), q(0, w, t, -0.1), 0, 1, 0);
        face(g, CEIL, q(0, w, y + W.C[k], 0.25), q(1, w, y + W.C[k], 0.25), q(1, w, y + W.C[k], -0.1), q(0, w, y + W.C[k], -0.1), 0, -1, 0);
        for (const s of [0, 1]) if (!W.open[s][e ? W.n - 2 : 0]) { const v = Math.max(w, W.wide[e] + WALL); face(g, WALLC, q(s, hf - 0.06, y - 0.3, 0.25), q(s, v, y - 0.3, 0.25), q(s, v, v > w ? t : y + W.C[k], 0.25), q(s, hf - 0.06, v > w ? t : y + W.C[k], 0.25), dx, 0, dz); }
      } else if (!W.dark[e] && W.wide[e] > hf + 0.25) {            // (the next piece is wider: its corner)
        for (const s of [0, 1]) if (!W.open[s][e ? W.n - 2 : 0]) { const v = W.wide[e] + WALL, t = Math.max(W.G[s][k], y) + (W.tun ? 0.1 : PARA); if (t - y > DEEP) face(g, WALLC, P(k, s, hf - 0.06, y - 0.3), P(k, s, v, y - 0.3), P(k, s, v, t), P(k, s, hf - 0.06, t), dx, 0, dz); }
      } else if (W.dark[e]) {
        const t = Math.max(y + W.C[k] + 0.4, (W.G[0][k] + W.G[1][k]) / 2 + PARA);
        face(g, BLACK, P(k, 0, hf, y - 0.1), P(k, 1, hf, y - 0.1), P(k, 1, hf, y + W.C[k]), P(k, 0, hf, y + W.C[k]), -dx, 0, -dz);
        face(g, WALLC, P(k, 0, w, y + W.C[k]), P(k, 1, w, y + W.C[k]), P(k, 1, w, t), P(k, 0, w, t), -dx, 0, -dz);
      }
    }
  }
}
// the level strip between the wall and where the ground is whole
function shoulder(g, W, k, s, P) {
  const o = W.half + WALL - 0.02, a = Math.max(W.E[s][k], o), b = Math.max(W.E[s][k + 1], o);
  if (Math.max(a, b) < o + 0.1) return;
  face(g, CAP, P(k, s, o, W.G[s][k] + 0.02), P(k + 1, s, o, W.G[s][k + 1] + 0.02), P(k + 1, s, b, W.G[s][k + 1] + 0.02), P(k, s, a, W.G[s][k] + 0.02), 0, 1, 0);
}
