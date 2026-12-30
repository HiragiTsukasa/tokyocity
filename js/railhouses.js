// Houses that the map alone knows (an outline, a height or a guess at one) and through which a railway runs, in the cell builder: no three.js.
// The map draws a station with everything that belongs to it as one outline, and the game made a solid block of it, with the tracks going in
// at one wall and out at the other. The measured tracks say what stands there instead:
//  - tracks on the ground: over the zone of the tracks and of the platforms between them the house is a storey on columns, high enough for the
//    trains; one that is no more than the shed of a platform is a roof on posts. What stands beside the zone stays on the ground;
//  - tracks on a viaduct: below the deck the house ends under it (rooms under the tracks), above it nothing is drawn, unless the map knows
//    that the house is higher and it stands on both sides of the tracks;
//  - a platform roof that lies on a viaduct is lifted onto the platform there; where the scan has seen the roof of that platform
//    (js/platforms.js) it is not drawn a second time.
//
//   streetHouses(builder, cell) the same for a public street that runs through a house of the map on the ground and goes on behind it: the house bridges it
//                               where it is high enough and stands on both sides, else what stands in the street is left out
//   railHouses(builder, cell)   a step of CellBuilder._buildGen, after the decks and before the beds of the tracks
//
// A part gets heights of its own (b.at = [underside, top] as heights of the world, NaN: as the house has them; js/cellmesh.js), its columns
// (b.cols = [x, z, foot, half width]×n, also in cell.columns: they stop walkers), and b.post0, where the posts of a roof start.
import { pointInRing, sq } from './grid.js?v=12';

const CAR = 1.9;                       // m from the middle of a track that a train needs, with its room
const CLEAR = 5.8, SHED = 4.9, SHED_T = 0.4, STOREY = 3.2;      // m over the rail: the floor over the tracks, the roof of a shed and its thickness; the lowest storey
const THIN = 2.6;                      // m: what is left beside the zone and is narrower than this belongs to it
const SHED_W = 13, SHED_M2 = 420;      // a guess no wider or no larger than this over tracks is a shed
const DECK = 1.4, ROOM = 2.6;          // m from the rail down to the underside of a viaduct (where nothing better is known), the lowest room under it
const PLAT = 14;                       // m: platforms so near to the tracks belong to the zone
const ROOF_OVER = 4.6;                 // m over the rail: the lowest roof over a track
const BIT = 60;                        // m²
const OPEN = 3.6, LEVEL = 2;           // m over the rail: a measured top no higher than this is that of trains and masts, the tracks are open; at the height of the rails
const SLIVER = 30;      // m²
const COL = 0.35, COL_STEP = 9, COL_TRACK = 2.35;

export function railHouses(builder, cell) {
  const list = cell.buildings;
  if (!list.length) return;
  let T = null;                        // the tracks around: [x, z, height of the rail, raised, dx, dz]×n, a point every metre and a half
  const tracks = () => {
    if (T) return T;
    T = [];
    for (const r of builder._railsBy(cell, 60)) {
      const rd = r.rd, p = rd.pts, w = builder.hydro.of(r.tile);
      if (rd.sub === 'platform' || rd.tunnel) continue;
      let s = rd.s0 || 0;
      for (let i = 0; i + 3 < p.length; i += 2) {
        const ex = p[i + 2] - p[i], ez = p[i + 3] - p[i + 1], l = Math.sqrt(ex * ex + ez * ez), n = Math.max(1, Math.ceil(l / 1.5));
        for (let k = 0; k < n && l > 0.01; k++) {
          const x = p[i] + ex * (k + 0.5) / n, z = p[i + 1] + ez * (k + 0.5) / n, up = rd.di >= 0 ? w.lifted(rd.di, s + l * (k + 0.5) / n) : NaN, y = up;      // (NaN: on the ground, worked out where a house asks for it)
          T.push(x, z, y, up === up ? 1 : 0, ex / l, ez / l);
        }
        s += l;
      }
    }
    return T;
  };
  const freed = [];      // (houses under a viaduct that made way for the tracks on the ground)
  for (let i = 0; i < list.length; i++) {
    const b = list[i];
    if ((b.at && !capped(b)) || !b.ring || b.ring.length < 6) continue;
    const roof = b.estimated && b.minH > 2.4 && b.h - b.minH < 0.5;
    const S = tracks();
    if (b.minH > 2.4 && !roof) { if (S.length) over(cell, b, S, builder.tracks); continue; }
    if (!S.length) continue;
    if (roof) { if (lifted(cell, b, S)) list.splice(i--, 1); else if (!b.at) over(cell, b, S, builder.tracks); continue; }
    const inside = within(b, S, builder.tracks);
    if (!inside) continue;
    const base = floorOf(cell, b);
    let out = [b], hit = false;
    for (const up of [0, 1]) {
      const Z = zoneOf(cell, b, inside, S, up, base);
      if (!Z) continue;
      const next = [];
      for (const q of out) { if (q.at && up && inside.some((k) => S[k + 3] && has(q, S[k], S[k + 1]))) lower(q, Z); const r = q.at && !(capped(q) && !up) ? null : divide(cell, q, Z, base, S); if (r) { hit = true; next.push(...r); } else next.push(q); }
      out = next;
    }
    if (hit) out = out.filter((q) => q.at || !q.estimated || q.area > SLIVER || !within(q, S, builder.tracks));      // (an offcut that a train would still touch)
    if (hit) { if (capped(b)) freed.push(b); list.splice(i, 1, ...out); i += out.length - 1; }
  }
  // the measured storeys above that viaduct stood on them: they get columns down to the ground, between the tracks
  for (const f of freed) for (const b of list) {
    if (b.cols || !b.at || !(b.at[0] === b.at[0]) || b.top === undefined || b.h - b.minH < STOREY - 0.6 || !has(f, b.cx, b.cz)) continue;
    const S = tracks(), in1 = within(b, S, builder.tracks);
    if (in1) b.cols = columns(cell, b, { ux: S[in1[0] + 4], uz: S[in1[0] + 5], low: in1.reduce((m, k) => Math.min(m, S[k + 2]), Infinity) }, S);
  }
}

// a house that stands on the ground and ends below a deck (js/housetops.js): tracks on the ground pass through it as through any other
const capped = (b) => !!b.at && b.at[0] !== b.at[0] && b.top !== undefined && !b.rise;

const STREET_CLEAR = 4.8, STREET_RUN = 3;      // m: under a house that bridges a street; a street that is in a house for less only touches it
export function streetHouses(builder, cell) {
  const list = cell.buildings, R = [], ends = new Map(), key = (x, z) => Math.round(x * 2) + ',' + Math.round(z * 2);
  if (!list.length) return;
  for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) for (const r of builder._groundBy(cell.gx + dx, cell.gy + dy)) {
    if (r.tunnel || r.cls === 'path' || r.cls === 'rail' || r.cls === 'transit' || r.cls === 'service' || r.cls === 'motorway' || r.x1 < cell.x0 - 60 || r.x0 > cell.x1 + 60 || r.z1 < cell.z0 - 60 || r.z0 > cell.z1 + 60) continue;
    R.push(r);
    for (const k of [0, r.pts.length - 2]) { const q = key(r.pts[k], r.pts[k + 1]); ends.set(q, (ends.get(q) || 0) + 1); }
  }
  for (let i = 0; i < list.length; i++) {
    const b = list[i];
    if ((b.at && b.at[0] === b.at[0]) || !b.ring || b.ring.length < 6 || b.minH > 2.4) continue;
    for (const r of R) {
      if (r.x1 < b.cx - b.rad || r.x0 > b.cx + b.rad || r.z1 < b.cz - b.rad || r.z0 > b.cz + b.rad) continue;
      const Z = streetZone(b, r, ends, key);
      if (!Z) continue;
      const out = bridge(cell, b, Z);
      if (!out) continue;
      // (what a real model there is goes by the house of the map as it was: js/plateau.js _ways)
      if (!b.lane) (cell.laned || (cell.laned = [])).push(b);
      for (const q of out) q.lane = true;
      list.splice(i, 1, ...out); i--;      // (its parts are looked at again: more than one street can run through a house)
      break;
    }
  }
}
// the straight strip of a house that a street needs, or null: it does not run through
function streetZone(b, r, ends, key) {
  const p = r.pts, n = p.length;
  let best = null, run = null;
  const close = (open) => { if (run && !open && run.l >= STREET_RUN && (!best || run.l > best.l)) best = run; run = null; };
  for (let k = 0; k + 3 < n; k += 2) {
    const ex = p[k + 2] - p[k], ez = p[k + 3] - p[k + 1], l = Math.sqrt(ex * ex + ez * ez), m = Math.max(1, Math.ceil(l));
    for (let q = k ? 1 : 0; q <= m; q++) {
      const x = p[k] + ex * q / m, z = p[k + 1] + ez * q / m;
      if (!has(b, x, z)) { close(false); continue; }
      const edge = (k === 0 && q === 0) || (k + 5 > n && q === m);
      if (!run) run = { P: [], l: 0, open: false };
      if (edge && !(ends.get(key(x, z)) > 1)) run.open = true;      // (it ends in the house)
      if (run.P.length) run.l += l / m;
      run.P.push(x, z);
    }
  }
  if (run) close(run.open);
  if (!best || best.open) return null;
  const P = best.P, e = P.length - 2, dx = P[e] - P[0], dz = P[e + 1] - P[1], d = Math.sqrt(dx * dx + dz * dz);
  if (d < 1) return null;
  const ux = dx / d, uz = dz / d, half = Math.max(1.5, r.width / 2 + 0.2);
  let v0 = Infinity, v1 = -Infinity, u0 = Infinity, u1 = -Infinity;
  for (let k = 0; k < P.length; k += 2) { const u = P[k] * ux + P[k + 1] * uz, v = P[k] * uz - P[k + 1] * ux; v0 = Math.min(v0, v - half); v1 = Math.max(v1, v + half); u0 = Math.min(u0, u); u1 = Math.max(u1, u); }
  return v1 - v0 > half * 2 + 8 ? null : { ux, uz, v0, v1, u0: u0 - half - 1.2, u1: u1 + half + 1.2 };
}
function bridge(cell, b, Z) {
  const { mid, sides, a0, a1 } = parted(b, Z), y = floorOf(cell, b, true) + STREET_CLEAR, floor = y - floorOf(cell, b);
  if (!mid.length || (!sides.length && b.area > 400)) return null;
  const out = sides.slice(), both = sides.some((p) => p.flank === 1) && sides.some((p) => p.flank === 2);
  if (both && !b.estimated && b.h > floor + 2.6 && a1 > a0) for (const q of mid) { const p = part(b, q); if (p) { p.minH = floor; p.at = [y, NaN]; out.push(p); } }
  return out;
}

// A roof or a part of a house that begins above the ground, with tracks under it: no lower than a train (its height counts from the lowest ground
// at its foot, the tracks may lie on a bank or a viaduct)
function over(cell, b, S, ground) {
  const in1 = within(b, S, ground);
  if (!in1) return;
  const base = floorOf(cell, b), high = Math.max(base, floorOf(cell, b, true));      // (on a slope it may be measured from any height between the two)
  let y = -Infinity, up = 0, low = Infinity, at = 0;
  for (const k of in1) if (S[k + 2] < high + b.h + (b.estimated ? 4 : -0.5)) { if (S[k + 2] > y) { y = S[k + 2]; up = S[k + 3]; at = k; } low = Math.min(low, S[k + 2]); }
  const d = y + ROOF_OVER - base - b.minH;
  if (!(d > 0) || d > 12) return;
  b.at = [base + b.minH + d, base + b.h + d]; b.minH += d; b.h += d;
  if (up) b.post0 = y;
  if (!(b.estimated && b.h - b.minH < 0.5)) b.cols = columns(cell, b, { ux: S[at + 4], uz: S[at + 5], low }, S);      // (a thin roof has its posts from js/cellmesh.js)
}
// a storey over the tracks on the ground that raised tracks run through: it ends below their viaduct
function lower(q, Z) {
  if (!(Z.low - DECK < q.at[1]) || !(Z.low + 3 > q.at[0])) return;
  const top = Math.max(q.at[0] + 0.4, Z.low - DECK); q.h -= q.at[1] - top; q.at[1] = top;
}
export const floorOf = (cell, b, top) => {      // (as js/cellmesh.js: buildingBase puts it, near enough to decide)
  let y = top ? -Infinity : Infinity;
  for (let k = 0, r = b.ring, L = cell.lat; k < r.length; k += 2) if (r[k] >= L.x0 && r[k] <= L.x1 && r[k + 1] >= L.z0 && r[k + 1] <= L.z1) y = (top ? Math.max : Math.min)(y, L.heightAt(r[k], r[k + 1]));
  return y < Infinity && y > -Infinity ? y : cell.lat.heightAt(b.cx, b.cz);
};
const has = (b, x, z) => x > b.cx - b.rad && x < b.cx + b.rad && z > b.cz - b.rad && z < b.cz + b.rad && pointInRing(b.ring, x, z) && !inHole(b.holes, x, z);
const inHole = (H, x, z) => { for (let i = 0; i < H.length; i++) if (pointInRing(H[i], x, z)) return true; return false; };

// the points of the tracks in the squares that a rectangle touches, in their order (every house of a cell asks)
const SQ = 16;
function candidates(S, x0, z0, x1, z1) {
  let M = S.by;
  if (!M) { M = S.by = new Map(); for (let k = 0; k < S.length; k += 6) { const q = sq(Math.floor(S[k] / SQ), Math.floor(S[k + 1] / SQ)), l = M.get(q); if (l) l.push(k); else M.set(q, [k]); } }
  const out = [];
  let n = 0;
  for (let i = Math.floor(x0 / SQ), i1 = Math.floor(x1 / SQ); i <= i1; i++) for (let j = Math.floor(z0 / SQ), j1 = Math.floor(z1 / SQ); j <= j1; j++) { const l = M.get(sq(i, j)); if (l) { n++; for (let q = 0; q < l.length; q++) out.push(l[q]); } }
  return n > 1 ? out.sort((a, b) => a - b) : out;
}
// the points of the tracks whose trains would touch the house
function within(b, S, ground) {
  const out = [], m = b.rad + CAR, C = candidates(S, b.cx - m, b.cz - m, b.cx + m, b.cz + m);
  for (let i = 0; i < C.length; i++) {
    const k = C[i], x = S[k], z = S[k + 1];
    if (x < b.cx - m || x > b.cx + m || z < b.cz - m || z > b.cz + m) continue;
    const ox = -S[k + 5] * 1.5, oz = S[k + 4] * 1.5;
    if (has(b, x, z) || has(b, x + ox, z + oz) || has(b, x - ox, z - oz)) { if (S[k + 2] !== S[k + 2]) S[k + 2] = ground.at(x, z, 14); if (S[k + 2] === S[k + 2]) out.push(k); }
  }
  return out.length > 1 ? out : null;
}

// The zone of the tracks in a house: { ux, uz (along them), v0, v1 (across), u0, u1 (along), y (the highest rail), low (the lowest), up }
function zoneOf(cell, b, inside, S, up, base) {
  let c2 = 0, s2 = 0, n = 0, y = -Infinity, low = Infinity;
  const mine = [];
  for (const k of inside) {
    const h = S[k + 2];
    if (S[k + 3] !== up || h + CLEAR - 1 < base || h - (up ? DECK : 0) > base + b.h) continue;      // (far below its floor, or over its roof)
    const dx = S[k + 4], dz = S[k + 5];
    c2 += dx * dx - dz * dz; s2 += 2 * dx * dz; n++; mine.push(k);
    if (h > y) y = h; if (h < low) low = h;
  }
  if (n < 2) return null;
  const a = Math.atan2(s2, c2) / 2, ux = Math.cos(a), uz = Math.sin(a);
  let v0 = Infinity, v1 = -Infinity, u0 = Infinity, u1 = -Infinity;
  const put = (x, z, e) => { const u = x * ux + z * uz, v = x * uz - z * ux; if (v - e < v0) v0 = v - e; if (v + e > v1) v1 = v + e; if (u < u0) u0 = u; if (u > u1) u1 = u; };
  for (const k of mine) put(S[k], S[k + 1], CAR);
  u0 -= 1.2; u1 += 1.2;
  // the platforms beside them
  const c0 = v0, c1 = v1;
  const plat = (r) => {
    let p0 = Infinity, p1 = -Infinity, q0 = Infinity, q1 = -Infinity;
    for (let k = 0; k < r.length; k += 2) { const u = r[k] * ux + r[k + 1] * uz, v = r[k] * uz - r[k + 1] * ux; p0 = Math.min(p0, v); p1 = Math.max(p1, v); q0 = Math.min(q0, u); q1 = Math.max(q1, u); }
    if (q1 < u0 || q0 > u1 || p1 < c0 - 2.5 || p0 > c1 + 2.5 || p1 - p0 > PLAT) return;
    v0 = Math.min(v0, p0 - 0.2); v1 = Math.max(v1, p1 + 0.2);
  };
  if (!up) { for (const r of cell.areas) if (r.kind === 'platform') plat(r.ring); }
  else for (const h of cell.halls || []) if (Math.abs(h.ya - y) < 2) { const l = Math.hypot(h.bx - h.ax, h.bz - h.az) || 1, ox = -(h.bz - h.az) / l * h.hw, oz = (h.bx - h.ax) / l * h.hw; plat([h.ax + ox, h.az + oz, h.bx + ox, h.bz + oz, h.bx - ox, h.bz - oz, h.ax - ox, h.az - oz]); }
  return { ux, uz, v0, v1, u0, u1, y, low, up };
}

// a house cut along the edges of a zone → { mid (what lies in it), sides (.flank: 1 and 2 beside it, 0 before and behind), a0, a1 (how far it reaches across) }
function parted(b, Z) {
  let a0 = Infinity, a1 = -Infinity, e0 = Infinity, e1 = -Infinity;      // (how far it reaches across the zone and along it)
  for (let k = 0, r = b.ring; k < r.length; k += 2) { const u = r[k] * Z.ux + r[k + 1] * Z.uz, v = r[k] * Z.uz - r[k + 1] * Z.ux; a0 = Math.min(a0, v); a1 = Math.max(a1, v); e0 = Math.min(e0, u); e1 = Math.max(e1, u); }
  const v0 = Z.v0 - a0 < THIN ? -Infinity : Z.v0, v1 = a1 - Z.v1 < THIN ? Infinity : Z.v1, u0 = Z.u0 - e0 < THIN ? -Infinity : Z.u0, u1 = e1 - Z.u1 < THIN ? Infinity : Z.u1;
  let mid = [{ ring: b.ring, holes: b.holes }];
  const sides = [];
  const cut = (nx, nz, c, flank) => {
    if (!(Math.abs(c) < Infinity)) return;
    const next = [];
    for (const q of mid) { next.push(...half(q, nx, nz, c)); for (const o of half(q, -nx, -nz, -c)) { const p = part(b, o); if (p) { p.flank = flank; sides.push(p); } } }
    mid = next;
  };
  cut(-Z.uz, Z.ux, -v0, 1); cut(Z.uz, -Z.ux, v1, 2); cut(-Z.ux, -Z.uz, -u0, 0); cut(Z.ux, Z.uz, u1, 0);
  return { mid, sides, a0, a1 };
}
// Rooms under a viaduct or an expressway close up to it (after js/housetops.js: keepOff): the walls end at the underside of the slab that is really above them (between its girders), not at the
// depth of a common deck below the rails, where a slit was left. (Not a house whose top was measured and that ends lower than that.)
const SLIT = 2.8;      // m: more room than this over a house is open in truth
export function closeUp(cell) { if (cell.shapes) for (const b of cell.buildings) if (b.at && b.at[0] !== b.at[0] && b.at[1] === b.at[1] && !b.rise) upTo(cell, b); }
function upTo(cell, b) {
  const T = cell.shapes, r = b.ring, n = r.length;
  const top = b.at[1], guess = b.estimated && b.top === undefined;
  let y = Infinity, all = 0, on = 0;
  for (let k = -2; k < n; k += 2) {
    const x = k < 0 ? b.cx : r[k] * 0.9 + b.cx * 0.1, z = k < 0 ? b.cz : r[k + 1] * 0.9 + b.cz * 0.1, D = T.deckAt(x, z, top + DECK, 3);
    all++;
    if (!D || D.beside > 0.6) continue;
    on++; y = Math.min(y, D.y - (D.slab || 0.4) + 0.03);
  }
  const d = y - top;
  if (on * 2 < all || !(d > 0.02) || d > SLIT || (d > 1.7 && !guess)) return;
  b.at[1] = y; b.h += d;
}
// a house without the zone, and the part in the zone → the parts, or null: it stays
function divide(cell, b, Z, base, S) {
  const { mid, sides, a0, a1 } = parted(b, Z);
  // (its measured top is the height of the rails: it is the outline of the viaduct or the bank itself, with its platforms)
  if (b.top !== undefined && Math.abs(b.top - Z.y) < LEVEL && mid.reduce((n, q) => { const p = part(b, q); return n + (p ? p.area : 0); }, 0) > b.area * 0.3) return [];
  const out = sides.slice(), both = sides.some((p) => p.flank === 1) && sides.some((p) => p.flank === 2);
  for (const q of mid) {
    const p = part(b, q);
    if (!p) continue;
    if (Z.up) {
      const top = Z.low - DECK - base, over = Z.y - base + CLEAR;
      if (both && (!b.estimated || b.top !== undefined) && b.h > over + STOREY) out.push(Object.assign({}, p, { minH: over, at: [Z.y + CLEAR, NaN] }));
      if (top >= ROOM) out.push(Object.assign(p, { h: Math.min(b.h, top), at: [NaN, Math.min(base + b.h, Z.low - DECK)] }));
      continue;
    }
    const wide = Math.min(a1, Z.v1) - Math.max(a0, Z.v0), over = Z.y - base;
    if ((b.estimated && !sides.length && (wide <= SHED_W || p.area <= SHED_M2)) || (!b.estimated && b.h < over + CLEAR + 1)) {
      const y0 = Math.max(over + SHED, b.estimated ? 0 : b.h - SHED_T);
      out.push(Object.assign(p, { estimated: true, minH: y0, h: y0 + SHED_T, at: [base + y0, base + y0 + SHED_T] }));
      continue;
    }
    if (b.estimated) {      // (the height is a guess, unless the scan has it: js/housetops.js. A guess builds nothing over open tracks)
      const up = b.top - Z.y;
      if (!(up > OPEN) || capped(b)) continue;      // (nor a storey between them and the slab of a viaduct)
      if (up < CLEAR + STOREY - 0.6) { const y0 = Math.max(over + SHED, over + up - SHED_T); out.push(Object.assign(p, { minH: y0, h: y0 + SHED_T, at: [base + y0, base + y0 + SHED_T] })); continue; }
    }
    p.minH = over + CLEAR; p.h = Math.max(b.h, p.minH + STOREY); p.at = [Z.y + CLEAR, Math.max(base + b.h, Z.y + CLEAR + STOREY)];
    p.cols = columns(cell, p, Z, S);
    if (p.cols.length || p.area > BIT) out.push(p);      // (a bit of a storey that finds no place for a column: left out)
  }
  return out.length ? out : [];
}

// where the columns of a storey over tracks stand: in rows across them, on platforms and beside the tracks, never on a track or in a street
function columns(cell, p, Z, S) {
  const out = [];
  let u0 = Infinity, u1 = -Infinity, v0 = Infinity, v1 = -Infinity;
  for (let k = 0, r = p.ring; k < r.length; k += 2) { const u = r[k] * Z.ux + r[k + 1] * Z.uz, v = r[k] * Z.uz - r[k + 1] * Z.ux; u0 = Math.min(u0, u); u1 = Math.max(u1, u); v0 = Math.min(v0, v); v1 = Math.max(v1, v); }
  const near = [];
  for (let k = 0; k < S.length; k += 6) if (Math.abs(S[k] - p.cx) < p.rad + 4 && Math.abs(S[k + 1] - p.cz) < p.rad + 4) near.push(S[k], S[k + 1]);
  // (the pieces of streets and paths that come near the house: [x, z, x, z, least distance])
  const ways = [];
  for (const rd of cell.roads) {
    if (rd.tunnel || rd.cls === 'rail' || rd.cls === 'transit' || (rd.on && rd.high)) continue;
    const q = rd.pts, m = (rd.width || 3) / 2 + 0.5, far = p.rad + m + 0.01;
    for (let k = 0; k + 3 < q.length; k += 2) if (!((q[k] < p.cx - far && q[k + 2] < p.cx - far) || (q[k] > p.cx + far && q[k + 2] > p.cx + far) || (q[k + 1] < p.cz - far && q[k + 3] < p.cz - far) || (q[k + 1] > p.cz + far && q[k + 3] > p.cz + far))) ways.push(q[k], q[k + 1], q[k + 2], q[k + 3], m);
  }
  const free = (x, z) => {
    if (!has(p, x, z)) return false;
    for (let k = 0; k < near.length; k += 2) { const dx = near[k] - x, dz = near[k + 1] - z; if (dx * dx + dz * dz < COL_TRACK * COL_TRACK + 0.6) return false; }
    for (let k = 0, q = ways; k < q.length; k += 5) { const m = q[k + 4], ex = q[k + 2] - q[k], ez = q[k + 3] - q[k + 1], t = Math.max(0, Math.min(1, ((x - q[k]) * ex + (z - q[k + 1]) * ez) / (ex * ex + ez * ez || 1))), dx = x - q[k] - ex * t, dz = z - q[k + 1] - ez * t; if (dx * dx + dz * dz < m * m) return false; }
    return true;
  };
  const rows = Math.max(1, Math.round((u1 - u0 - 2) / COL_STEP));
  for (let i = 0; i <= rows; i++) {
    const u = u0 + 1 + (u1 - u0 - 2) * i / rows;
    let last = -Infinity;
    for (let v = v0 + 0.6; v <= v1 - 0.6; v += 0.4) {
      if (v - last < 5.5) continue;
      const x = u * Z.ux + v * Z.uz, z = u * Z.uz - v * Z.ux;
      if (!free(x, z)) continue;
      last = v;
      const y = x > cell.x0 && x < cell.x1 && z > cell.z0 && z < cell.z1 ? cell.lat.heightAt(x, z) : Z.low - 0.7;      // (over the edge of the cell, whose ground is not asked: from below the rails)
      out.push(x, z, y, COL);
      cell.columns.push({ x, z, ux: Z.ux, uz: Z.uz, a: COL, w: COL, y1: p.at[0] });
    }
  }
  return out;
}

// A platform roof of the map (js/tileworker.js: shelters) that lies on a viaduct: lifted onto the platform or the deck there, or, true, left out
// because the platform has its roof from the scan
function lifted(cell, b, S) {
  const base = floorOf(cell, b);
  for (const h of cell.halls || []) {
    if (b.cx < h.x0 || b.cx > h.x1 || b.cz < h.z0 || b.cz > h.z1) continue;
    const dx = h.bx - h.ax, dz = h.bz - h.az, l = Math.hypot(dx, dz) || 1, t = ((b.cx - h.ax) * dx + (b.cz - h.az) * dz) / l / l;
    if (Math.abs((b.cx - h.ax) * dz - (b.cz - h.az) * dx) / l > h.hw || t < 0 || t > 1) continue;
    if (h.roof) return true;
    const y = h.ya + (h.yb - h.ya) * t + h.H;
    if (y - base < 2) return false;
    b.post0 = y; b.at = [y + b.minH, y + b.h]; b.h += y - base; b.minH += y - base;
    return false;
  }
  // (no platform is known there: over the deck of the tracks, if they pass right under it)
  let y = -Infinity;
  for (let k = 0; k < S.length; k += 6) if (S[k + 3] && Math.abs(S[k] - b.cx) < 7 && Math.abs(S[k + 1] - b.cz) < 7 && S[k + 2] > y) y = S[k + 2];
  if (y - base > 3) { b.post0 = y; b.at = [y + Math.max(b.minH, 4.2), y + Math.max(b.minH, 4.2) + b.h - b.minH]; const d = y - base; b.h += d; b.minH += d; }
  return false;
}

// a part of a house as a house of its own, or null: a splinter
export function part(b, q) {
  const r = q.ring, n = r.length >> 1;
  let a = 0, cx = 0, cz = 0, rad = 0;
  for (let i = 0, j = n - 1; i < n; j = i++) { const x0 = r[j * 2] - r[0], z0 = r[j * 2 + 1] - r[1], x1 = r[i * 2] - r[0], z1 = r[i * 2 + 1] - r[1], c = x0 * z1 - x1 * z0; a += c; cx += (x0 + x1) * c; cz += (z0 + z1) * c; }
  if (Math.abs(a) < 6) return null;
  cx = r[0] + cx / (3 * a); cz = r[1] + cz / (3 * a);
  for (let i = 0; i < n; i++) rad = Math.max(rad, Math.hypot(r[i * 2] - cx, r[i * 2 + 1] - cz));
  let area = Math.abs(a) / 2;
  for (const h of q.holes) { let s = 0; for (let i = 0, m = h.length >> 1, j = m - 1; i < m; j = i++) s += h[j * 2] * h[i * 2 + 1] - h[i * 2] * h[j * 2 + 1]; area -= Math.abs(s) / 2; }
  return Object.assign({}, b, { ring: r, holes: q.holes, cx, cz, rad, area, src: b.src || b });      // (.src: the house as it came: js/plateau.js hides all of it or nothing)
}

// What of a polygon with holes lies on the side nx · x + nz · z ≤ c of a line → [{ ring, holes }]: every piece with an outline of its own
function half(q, nx, nz, c) {
  const chains = [], cross = [], whole = [];
  for (const [w, r] of [q.ring, ...q.holes].entries()) {
    const n = r.length >> 1, D = [];
    let first = -1;
    for (let i = 0; i < n; i++) { let d = r[i * 2] * nx + r[i * 2 + 1] * nz - c; if (Math.abs(d) < 1e-7) d = 1e-7; D.push(d); }
    for (let i = 0; i < n; i++) if (D[i] > 0 && D[(i + 1) % n] <= 0) { first = i; break; }
    if (first < 0) { if (D[0] <= 0) whole.push([w, r]); continue; }
    let ch = null;
    for (let k = 0; k < n; k++) {
      const i = (first + k) % n, j = (i + 1) % n, f = D[i] / (D[i] - D[j]), x = r[i * 2] + (r[j * 2] - r[i * 2]) * f, z = r[i * 2 + 1] + (r[j * 2 + 1] - r[i * 2 + 1]) * f;
      if (D[i] > 0 && D[j] <= 0) { ch = { p: [x, z], a: cross.length, b: -1, used: false }; chains.push(ch); cross.push({ t: x * nz - z * nx, ch, start: true }); ch.p.push(r[j * 2], r[j * 2 + 1]); }
      else if (D[i] <= 0 && D[j] > 0) { ch.p.push(x, z); ch.b = cross.length; cross.push({ t: x * nz - z * nx, ch, start: false }); ch = null; }
      else if (D[i] <= 0) ch.p.push(r[j * 2], r[j * 2 + 1]);
    }
  }
  const order = cross.map((o, k) => k).sort((a, b) => cross[a].t - cross[b].t), at = [];
  order.forEach((k, i) => { at[k] = i; });
  const rings = [];
  for (const s of chains) {
    if (s.used) continue;
    const p = [];
    for (let h = s, g = 0; h && !h.used && g < 1000; g++) { h.used = true; p.push(...h.p); const o = cross[order[at[h.b] ^ 1]]; h = o && o.start ? o.ch : null; }
    const e = [];
    for (let i = 0; i < p.length; i += 2) if (!e.length || Math.abs(p[i] - e[e.length - 2]) + Math.abs(p[i + 1] - e[e.length - 1]) > 1e-4) e.push(p[i], p[i + 1]);
    if (e.length > 4 && Math.abs(e[0] - e[e.length - 2]) + Math.abs(e[1] - e[e.length - 1]) < 1e-4) e.length -= 2;
    if (e.length >= 6) rings.push({ ring: Float64Array.from(e), holes: [] });
  }
  for (const [w, r] of whole) if (w === 0) rings.push({ ring: r, holes: [] });
  for (const [w, r] of whole) if (w > 0) for (const o of rings) if (pointInRing(o.ring, r[0], r[1])) { o.holes.push(r); break; }
  return rings;
}
export { half as _half };      // (for .github/dev-tools)
