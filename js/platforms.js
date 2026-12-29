// The platforms of raised stations: floors at their true height and length with their edges, the walls at the back and at the
// ends, platform doors where the line has them, and a roof on posts where the scan saw one, from the platforms of data/struct
// (js/stationdata.js, t.stations) by the rules of .github/dev-notes/structures-data.md. Runs with the cell builder: no three.js.
//
//   platformRoofs(pen, cell, S)     the roofs with their posts, written first of all (js/spans.js moves them to the head of the mesh):
//                                   S.roofs = [x, z, from, to, y, m, …]: a place on the floor under each piece, its triangles, and whether the map has a roof there, too. js/structures.js leaves
//                                   a piece out where a real model holds the roof there (Structures.modelRoof: the one place that
//                                   decides it; never both)
//   planPlatforms(cell, S)          what carries a floor where no deck of the data lies below it (the viaduct of the data is often only
//                                   as wide as its tracks): crossbeams at the level of the deck, with a column under the free edge where
//                                   the ground is free; S.carry, and the columns as boxes in cell.columns (they stop walkers)
//   platformBridges(cell)           where a platform on the ground crosses a street that runs below it (錦糸町): its floor goes on over the street, as a deck to
//                                   walk on; the pieces come from hallsOf
//   buildPlatforms(pen, det, cell, S)   the bodies; det: what is seen from near by only (tactile strips, the panels of the doors)
// A platform on the ground keeps the flat area of the map (js/cellmesh.js): to be more it needs a way up (roadmap 12–13). The way up
// to a raised platform is not built either: its floor is closed (no open holes), walls stand at every edge without a track.
import { C, GROUND, surfaceTint } from './surfaces.js?v=10';
import { triangulate } from './meshwriter.js?v=10';
import { seatOf, SEAT } from './waysteps.js?v=10';

const WALL_H = 1.15, NOSE = 0.22, INSET = 0.3;     // wall at an edge without a track; the lip of the floor over the track and how far the face below stands back
const POST_STEP = 7.5, POST = 0.24, ROOF_T = 0.14, FASCIA = 0.32, SCREEN_H = 1.3;
const CARRY_STEP = 9, BEAM_D = 0.75, BEAM_W = 0.6, COL = 0.7, UNDER = 0.12;      // carriers of a floor that hangs: a crossbeam every so many metres, its depth and width, its column; the floor's box ends so far below the bed
const POST_PAINT = [0xe2dfd2, 0xcdd1d0, 0x86958c, 0xb7c1c9, 0xd8d4c6], ROOF_PAINT = [0xc6c9c6, 0xb9bdbb, 0xd2d0c8, 0xaeb6b4];
const TINTS = new Map();
const tint = (code, hex) => { const k = code * 16777216 + hex; let c = TINTS.get(k); if (!c) TINTS.set(k, c = surfaceTint(code, hex)); return c; };
const hashS = (t) => { let h = 2166136261; for (let i = 0; i < t.length; i++) h = Math.imul(h ^ t.charCodeAt(i), 16777619); h ^= h >>> 13; h = Math.imul(h, 1274126177); return (h ^ (h >>> 16)) >>> 0; };

// the platforms this cell builds (their middle lies in it), each once, and only those that stand on a structure
function raised(cell, S) {
  if (S.plats) return S.plats;
  const out = S.plats = [], st = S.P.tile(cell.tx, cell.ty), t = st && st.stations, ST = globalThis.TWStations;
  if (!t || !ST) return out;
  const seen = new Set();
  t.home(cell.x0, cell.z0, cell.x1, cell.z1, (p) => {
    if (seen.has(p.id) || !p.rings.length || !(p.length > 4)) return;
    seen.add(p.id);
    const H = ST.HEIGHT[p.kind] || 1.2, bed = p.at(p.length / 2).y - H;
    if (!S.P.deckAt(p.x, p.z, bed, 2.5) && !(cell.lat && bed - cell.lat.heightAt(p.x, p.z) > 3)) return;
    const h = hashS(p.name + '|' + p.kind);
    out.push({ p, H, h, k: 0.92 + (h % 15) * 0.01 });
  });
  return out;
}
// is there a thin roof of the map over the place (js/cellmesh.js draws it, or the real model that stands for it)?
function mapRoofAt(cell, x, z) {
  for (const b of cell.buildings) {
    if (!(b.estimated && b.minH > 2.4 && b.h - b.minH < 0.5)) continue;
    const r = b.ring; let on = false;
    for (let i = 0, n = r.length >> 1, j = n - 1; i < n; j = i++) if ((r[i * 2 + 1] > z) !== (r[j * 2 + 1] > z) && x < (r[j * 2] - r[i * 2]) * (z - r[i * 2 + 1]) / (r[j * 2 + 1] - r[i * 2 + 1]) + r[i * 2]) on = !on;
    if (on) return true;
  }
  return false;
}
// across the platform at a place of its base line: the distance of the points of a roof section from that line (as roofAt of the data)
const across = (r, q, i) => (r.u[i] <= r.w / 2 ? q.a + r.u[i] : q.b + r.u[i] - r.w);
function roofH(r, q, u) {
  const n = r.u.length; let last = -1e9, pu = 0, ph = r.h[0];
  for (let i = 0; i < n; i++) { let v = across(r, q, i); if (v < last) v = last; last = v; if (u <= v) return i ? ph + (r.h[i] - ph) * (v - pu > 1e-6 ? (u - pu) / (v - pu) : 0) : r.h[0]; pu = v; ph = r.h[i]; }
  return r.h[n - 1];
}

/** The roofs over the raised platforms of the cell, with their posts: written before all else of this module. */
export function platformRoofs(pen, cell, S) {
  S.roofs = [];
  for (const { p, h } of raised(cell, S)) {
    const paint = tint(GROUND.PAINT, POST_PAINT[(h >>> 5) % POST_PAINT.length]), top = tint(GROUND.PAINT, ROOF_PAINT[(h >>> 9) % ROOF_PAINT.length]), under = tint(GROUND.PAINT, 0x8d9294);
    for (const r of p.roofs) {
      const len = r.v1 - r.v0, nu = r.u.length;
      if (len < 1 || nu < 2) continue;
      const m = p.at((r.v0 + r.v1) / 2), cu = (m.a + m.b) / 2, cx = m.x + m.nx * cu, cz = m.z + m.nz * cu;
      const from = pen.g.ni, ns = Math.max(1, Math.ceil(len / 14));
      let prev = null;
      for (let s = 0; s <= ns; s++) {
        const sec = p.roofAt(r, r.v0 + len * s / ns);
        if (prev) {
          for (let i = 0; i + 1 < nu; i++) {
            const A = [prev[i * 3], prev[i * 3 + 1], prev[i * 3 + 2]], B = [sec[i * 3], sec[i * 3 + 1], sec[i * 3 + 2]], D = [sec[i * 3 + 3], sec[i * 3 + 4], sec[i * 3 + 5]], E = [prev[i * 3 + 3], prev[i * 3 + 4], prev[i * 3 + 5]];
            if (Math.hypot(E[0] - A[0], E[2] - A[2]) < 0.05) continue;
            pen.ink(top, 1); pen.face([A, B, D, E], 0, 1, 0);
            pen.ink(under, 1); pen.face([[A[0], A[1] - ROOF_T, A[2]], [B[0], B[1] - ROOF_T, B[2]], [D[0], D[1] - ROOF_T, D[2]], [E[0], E[1] - ROOF_T, E[2]]], 0, -1, 0);
          }
          pen.ink(paint, 0.96);                              // the band along both eaves
          for (const i of [0, nu - 1]) { const A = [prev[i * 3], prev[i * 3 + 1], prev[i * 3 + 2]], B = [sec[i * 3], sec[i * 3 + 1], sec[i * 3 + 2]], o = i ? 1 : -1; pen.face([[A[0], A[1] - FASCIA, A[2]], [B[0], B[1] - FASCIA, B[2]], B, A], m.nx * o, 0, m.nz * o); }
        }
        if (s === 0 || s === ns) { pen.ink(paint, 0.9); const P = [], o = s ? 1 : -1; for (let i = 0; i < nu; i++) P.push([sec[i * 3], sec[i * 3 + 1], sec[i * 3 + 2]]); for (let i = 0; i + 1 < nu; i++) pen.face([[P[i][0], P[i][1] - ROOF_T - 0.1, P[i][2]], [P[i + 1][0], P[i + 1][1] - ROOF_T - 0.1, P[i + 1][2]], P[i + 1], P[i]], m.nz * o, 0, -m.nx * o); }
        prev = sec;
      }
      // posts: one row down the middle, two on a wide platform, at the back of one with a track on one side only; none where the roof does not reach
      const W = m.b - m.a, single = p.tracks.length < 2, rows = single ? [m.a + W * 0.74] : W > 8.5 ? [m.a + W * 0.3, m.a + W * 0.7] : [cu], np = Math.max(1, Math.round((len - 3) / POST_STEP));
      pen.ink(paint, 1);
      for (const u of rows) {
        if (W < 2.6) break;
        for (let j = 0; j <= np; j++) {
          const v = len < 6 ? r.v0 + len / 2 : r.v0 + 1.5 + (len - 3) * j / np, q = p.at(v), lo = across(r, q, 0), hi = across(r, q, nu - 1);
          if (u < lo + 0.2 || u > hi - 0.2) continue;
          const x = q.x + q.nx * u, z = q.z + q.nz * u, y1 = q.y + roofH(r, q, u) - ROOF_T;
          if (y1 - q.y > 1.8) pen.bar([x, q.y, z], [x, y1, z], POST, POST, 1);
          if (len < 6) break;
        }
      }
      S.roofs.push(cx, cz, from, pen.g.ni, m.y, mapRoofAt(cell, cx, cz) ? 1 : 0);
    }
  }
}

// the ground at a place where a column may stand, or null: not in a carriageway, on a footway or a track of the map on the ground, not in
// water, not in a house of the map
function freeGround(cell, S, x, z) {
  let R = S.keepOut;
  if (!R) {
    R = S.keepOut = [];
    for (const rd of cell.roads) {
      if (rd.tunnel) continue;
      const rail = rd.cls === 'rail' || rd.cls === 'transit', r = rail ? 2.4 : rd.cls === 'path' ? Math.max(1.1, (rd.width || 2) / 2 + 0.3) : (rd.width || 4) / 2 + (rd.sidewalk || 0) + 0.4;
      const add = (q) => { for (let i = 0; i + 3 < q.length; i += 2) R.push(q[i], q[i + 1], q[i + 2], q[i + 3], r); };
      if (rd.parts) { for (const q of rd.parts) if (!q.ey || q.lowPart) add(q.pts); } else if (!rd.ey) add(rd.pts);      // (a street that dips is a street still)
    }
  }
  for (let i = 0; i < R.length; i += 5) {
    const dx = R[i + 2] - R[i], dz = R[i + 3] - R[i + 1], l2 = dx * dx + dz * dz || 1, t = Math.max(0, Math.min(1, ((x - R[i]) * dx + (z - R[i + 1]) * dz) / l2)), ex = x - R[i] - dx * t, ez = z - R[i + 1] - dz * t;
    if (ex * ex + ez * ez < R[i + 4] * R[i + 4]) return null;
  }
  const inRing = (r) => { let on = false; for (let i = 0, n = r.length >> 1, j = n - 1; i < n; j = i++) if ((r[i * 2 + 1] > z) !== (r[j * 2 + 1] > z) && x < (r[j * 2] - r[i * 2]) * (z - r[i * 2 + 1]) / (r[j * 2 + 1] - r[i * 2 + 1]) + r[i * 2]) on = !on; return on; };
  for (const w of cell.water || []) if (inRing(w)) return null;
  for (const b of cell.buildings || []) if (b.ring && !(b.minH > 2.4) && x > b.cx - b.rad && x < b.cx + b.rad && z > b.cz - b.rad && z < b.cz + b.rad && inRing(b.ring)) return null;
  const g = cell.lat ? cell.lat.heightAt(x, z) : NaN;
  return g === g ? g : null;
}
/**
 * The raised platforms over the cell as straight pieces, for whoever has to know on the main thread where one lies: js/deckcut.js takes
 * their room out of the real models, js/plateau.js stands posts on them. [{ ax, az, bx, bz (the middle of the floor), ya, yb (the bed of the
 * tracks there), hw (half the width), H (the floor over the bed), roof (the scan has seen one over that platform), back (0: trains stop on both
 * sides; else the side of its back, 1: on (dz, −dx) of the direction from a to b), x0, z0, x1, z1 }]. A platform gives each cell the pieces whose middle lies in it.
 * Of a platform on the ground only the pieces over a street below it are there (over: 1): their floor lies at the level of the bed, as that of the rest of
 * such a platform does (H = 0). ground(x, z): height of the ground, also outside the cell; without it every platform is taken for a raised one.
 */
const HALL_STEP = 5, HALL_HIGH = 1.2;      // m
const DIP_STEP = 2.5, DIP = 0.5, DIP_LEAST = 2;      // m: the ground under a platform falls away (from, to be a gap at all)
export function hallsOf(cell, struct, ground) {
  const out = [], st = struct && struct.tile(cell.tx, cell.ty), t = st && st.stations, ST = globalThis.TWStations, seen = new Set();
  if (!t || !ST) return out;
  t.each(cell.x0, cell.z0, cell.x1, cell.z1, (p) => {
    if (seen.has(p.id) || !p.rings.length || !(p.length > 4)) return;
    seen.add(p.id);
    const floor = ST.HEIGHT[p.kind] || 1.2, dips = ground ? gapsUnder(p, floor, struct, ground) : null, H = dips ? 0 : floor, n = dips ? dips.length : Math.max(1, Math.round(p.length / HALL_STEP)), Q = [];
    if (dips && !dips.includes(1)) return;
    for (let i = 0; i <= n; i++) { const q = p.at(p.length * i / n), u = (q.a + q.b) / 2; Q.push({ x: q.x + q.nx * u, z: q.z + q.nz * u, y: q.y - floor, w: Math.abs(q.b - q.a) / 2, nx: q.nx, nz: q.nz }); }
    for (let i = 0; i < n;) {
      let e = i + 1;
      for (let k = e + 1; k <= n; k++) {      // (as long as they lie on one line and are equally wide)
        const A = Q[i], B = Q[k], dx = B.x - A.x, dz = B.z - A.z, l = Math.hypot(dx, dz) || 1;
        let ok = Math.abs(B.w - A.w) < 0.3 && !(dips && dips[k - 1] !== dips[i]);
        for (let j = i + 1; j < k && ok; j++) { const C = Q[j], f = (j - i) / (k - i); ok = Math.abs((C.x - A.x) * dz - (C.z - A.z) * dx) / l < 0.12 && Math.abs(C.y - A.y - (B.y - A.y) * f) < 0.12 && Math.abs(C.w - A.w) < 0.3; }
        if (!ok) break;
        e = k;
      }
      const A = Q[i], B = Q[e], mx = (A.x + B.x) / 2, mz = (A.z + B.z) / 2, bed = (A.y + B.y) / 2, hw = Math.max(A.w, B.w), gap = dips ? dips[i] : 0;
      i = e;
      if (dips && !gap) continue;
      if (mx < cell.x0 || mx >= cell.x1 || mz < cell.z0 || mz >= cell.z1 || !(hw > 0.5)) continue;
      const high = dips ? 9 : cell.lat ? bed - cell.lat.heightAt(mx, mz) : 9;
      if (high < HALL_HIGH || (high < 3 && !struct.deckAt(mx, mz, bed, 2.5))) continue;      // (on the ground, or where a viaduct comes down to it: js/openings.js opens the model there)
      out.push({ ax: A.x, az: A.z, bx: B.x, bz: B.z, ya: A.y, yb: B.y, hw, H, over: gap, roof: p.roofs.length > 0, back: p.tracks.length > 1 ? 0 : (B.z - A.z) * A.nx - (B.x - A.x) * A.nz > 0 ? 1 : -1, x0: Math.min(A.x, B.x) - hw, z0: Math.min(A.z, B.z) - hw, x1: Math.max(A.x, B.x) + hw, z1: Math.max(A.z, B.z) + hw });
    }
  });
  return out;
}
// A platform on the ground (null: it is a raised one): in pieces of about DIP_STEP, 1 where the ground falls away under it for a street
function gapsUnder(p, floor, struct, ground) {
  const m = p.at(p.length / 2), u = (m.a + m.b) / 2, mx = m.x + m.nx * u, mz = m.z + m.nz * u, bed = m.y - floor;
  if (struct.deckAt(mx, mz, bed, 2.5) || bed - ground(mx, mz) > 3) return null;
  const n = Math.max(1, Math.round(p.length / DIP_STEP)), D = [], out = new Array(n).fill(0);
  for (let i = 0; i <= n * 2; i++) { const q = p.at(p.length * i / n / 2), c = (q.a + q.b) / 2, d = q.y - floor - ground(q.x + q.nx * c, q.z + q.nz * c); D.push(d === d ? d : 0); }
  const dip = (i) => Math.max(D[i * 2], D[i * 2 + 1], D[i * 2 + 2]);
  for (let i = 0; i < n; i++) {
    if (!(dip(i) > DIP)) continue;
    let e = i, most = 0;
    while (e < n && dip(e) > DIP) most = Math.max(most, dip(e++));
    if (most > DIP_LEAST && e - i < n * 0.6) out.fill(1, i, e);      // (most of it: the level of the platform is not that of the ground there, and no street)
    i = e;
  }
  return out;
}
// a piece over a street with BRIDGE_ON more at both ends: the ground dips before the wall of the street does (錦糸町: 0.8 m, one step before the slab, and nobody got out again)
function reached(h) {
  const l = Math.hypot(h.bx - h.ax, h.bz - h.az) || 1, f = BRIDGE_ON / l, dx = (h.bx - h.ax) * f, dz = (h.bz - h.az) * f, dy = Math.max(-0.05, Math.min(0.05, (h.yb - h.ya) * f));
  return { ax: h.ax - dx, az: h.az - dz, bx: h.bx + dx, bz: h.bz + dz, ya: h.ya - dy, yb: h.yb + dy, hw: h.hw };
}
const BRIDGE_ON = 1.2, BRIDGE_T = 0.9, PLATE = 0.146;      // m: the slab over a street; how far the floor of a platform on the ground lies over its bed (js/cellmesh.js)
/** The pieces of platforms on the ground that cross a street below them, as decks: one walks on over the street. */
export function platformBridges(cell) {
  for (const o of cell.halls) if (o.over) {
    const h = reached(o), l = Math.hypot(h.bx - h.ax, h.bz - h.az) || 1, n = Math.max(1, Math.ceil(Math.abs(h.yb - h.ya) / 0.08)), ox = -(h.bz - h.az) / l * h.hw, oz = (h.bx - h.ax) / l * h.hw, P = (f, s) => [h.ax + (h.bx - h.ax) * f + ox * s, h.az + (h.bz - h.az) * f + oz * s];
    for (let i = 0; i < n; i++) {
      const r = Float64Array.from([...P(i / n, 1), ...P((i + 1) / n, 1), ...P((i + 1) / n, -1), ...P(i / n, -1)]);
      cell.decks.push({ ring: r, y: h.ya + (h.yb - h.ya) * (i + 0.5) / n + PLATE, th: BRIDGE_T, rail: false, x0: Math.min(r[0], r[2], r[4], r[6]), z0: Math.min(r[1], r[3], r[5], r[7]), x1: Math.max(r[0], r[2], r[4], r[6]), z1: Math.max(r[1], r[3], r[5], r[7]) });
    }
  }
}
function bridges(pen, cell) {
  for (const o of cell.halls || []) if (o.over) {
    const h = reached(o), l = Math.hypot(h.bx - h.ax, h.bz - h.az) || 1, nx = -(h.bz - h.az) / l, nz = (h.bx - h.ax) / l, P = (f, s, y) => [h.ax + (h.bx - h.ax) * f + nx * h.hw * s, h.ya + (h.yb - h.ya) * f + PLATE + y, h.az + (h.bz - h.az) * f + nz * h.hw * s];
    pen.ink(C.platform, 1); pen.face([P(0, -1, 0), P(1, -1, 0), P(1, 1, 0), P(0, 1, 0)], 0, 1, 0);
    pen.ink(C.spSoffit, 1); pen.face([P(0, -1, -BRIDGE_T), P(1, -1, -BRIDGE_T), P(1, 1, -BRIDGE_T), P(0, 1, -BRIDGE_T)], 0, -1, 0);
    pen.ink(C.spConc, 1); for (const s of [-1, 1]) pen.face([P(0, s, -BRIDGE_T), P(1, s, -BRIDGE_T), P(1, s, 0), P(0, s, 0)], nx * s, 0, nz * s);
  }
}
/**
 * What carries the floors of the raised platforms of the cell where they hang beside the viaduct of the data: a step of planSpans.
 * S.carry = [{ x, z, nx, nz (the line across the floor), y (top of the beam), u0, u1 (from, to along that line), cols: [{ x, z, g }] }]
 */
export function planPlatforms(cell, S) {
  S.carry = [];
  for (const { p, H } of raised(cell, S)) {
    if (!(p.length > 6)) continue;
    const n = Math.max(1, Math.round((p.length - 3) / CARRY_STEP));
    for (let j = 0; j <= n; j++) {
      const v = 1.5 + (p.length - 3) * j / n, q = p.at(v), W = q.b - q.a;
      if (!(W > 1.2)) continue;
      const bed = q.y - H, m = Math.max(2, Math.ceil(W / 0.8)), on = [];
      for (let k = 0; k <= m; k++) { const u = q.a + W * k / m, d = S.P.deckAt(q.x + q.nx * u, q.z + q.nz * u, bed, 2.2); on.push(!!d && !(d.beside > 0.25)); }
      for (let k = 0; k <= m;) {
        if (on[k]) { k++; continue; }
        let e = k;
        while (e < m && !on[e + 1]) e++;
        const u0 = q.a + W * k / m, u1 = q.a + W * e / m, left = k === 0, right = e === m;      // (the run reaches the near, the far edge of the floor)
        if (u1 - u0 >= 1.2 || (left && right)) {
          const c = { x: q.x, z: q.z, nx: q.nx, nz: q.nz, y: bed - UNDER, u0: left ? u0 + 0.05 : u0 - 0.7, u1: right ? u1 - 0.05 : u1 + 0.7, cols: [] };
          for (const [free, u] of [[left, u0 + 0.5], [right, u1 - 0.5]]) {
            if (!free || (left && right && c.cols.length && u1 - u0 < 2.4)) continue;      // (a narrow floor that nothing carries: one column)
            const x = q.x + q.nx * u, z = q.z + q.nz * u, g = freeGround(cell, S, x, z);
            if (g === null || c.y - BEAM_D - g < 2.2) continue;
            c.cols.push({ x, z, g });
            cell.columns.push({ x, z, ux: q.nx, uz: q.nz, a: COL / 2, w: COL / 2, y1: c.y - BEAM_D });
          }
          S.carry.push(c);
        }
        k = e + 1;
      }
    }
  }
  S.keepOut = null;
}

// How far below its floor the side i–j of a platform ends: where nothing of a viaduct lies under it and the ground is less than PASS m below its box, in the ground
const PASS = 2.3;
function footOf(cell, S, r, i, j, H) {
  const low = -H - UNDER, y = Math.min(r.y[i], r.y[j]) + low, g = seatOf(cell, [[r.x[i], r.z[i]], [r.x[j], r.z[j]]]);
  if (!(y - g > 0.05 && y - SEAT[0] < PASS) || S.P.deckAt((r.x[i] + r.x[j]) / 2, (r.z[i] + r.z[j]) / 2, y, 2.2)) return low;
  return low - (y - g) - 0.4;
}

/** The bodies of the raised platforms of the cell. */
export function buildPlatforms(pen, det, cell, S) {
  carriers(pen, S);
  bridges(pen, cell);
  for (const { p, H, h, k } of raised(cell, S)) {
    const g = det(), wallC = tint(GROUND.PAINT, [0xd9d8d0, 0xcfd2d1, 0xc9c4b4][(h >>> 13) % 3]);
    for (const r of p.rings) {
      if (r.hole) continue;                                 // (an opening for stairs: the floor stays closed until the way up is built)
      const n = r.x.length, flat = [];
      for (let i = 0; i < n; i++) flat.push(r.x[i], r.z[i]);
      const tr = triangulate(flat, null), V = (i, d) => [r.x[i], r.y[i] + (d || 0), r.z[i]];
      pen.ink(C.platform, k);
      for (let i = 0; i + 2 < tr.length; i += 3) pen.face([V(tr[i]), V(tr[i + 1]), V(tr[i + 2])], 0, 1, 0);
      pen.ink(C.spSoffit, k);                                // the underside of its box (seen where the floor hangs beside the viaduct)
      for (let i = 0; i + 2 < tr.length; i += 3) pen.face([V(tr[i], -H - UNDER), V(tr[i + 1], -H - UNDER), V(tr[i + 2], -H - UNDER)], 0, -1, 0);
      for (let i = 0; i < n; i++) {
        const j = (i + 1) % n, dx = r.x[j] - r.x[i], dz = r.z[j] - r.z[i], l = Math.hypot(dx, dz);
        if (l < 0.05) continue;
        const ox = -dz / l, oz = dx / l, A = V(i), B = V(j), low = footOf(cell, S, r, i, j, H), at = (P, d, y) => [P[0] - ox * d, P[1] + y, P[2] - oz * d];        // (ox, oz): outwards, the floor is on the left
        if (r.edge[i] >= 0) {                               // where a train stops: the lip of the floor, the dark face under it set back
          pen.ink(C.spConc, k * 1.08); pen.face([at(A, 0, -NOSE), at(B, 0, -NOSE), B, A], ox, 0, oz);
          pen.face([at(A, 0, -NOSE), at(B, 0, -NOSE), at(B, INSET, -NOSE), at(A, INSET, -NOSE)], 0, -1, 0);
          pen.ink(C.spSoffit, k * 0.7); pen.face([at(A, INSET, low), at(B, INSET, low), at(B, INSET, -NOSE), at(A, INSET, -NOSE)], ox, 0, oz);
          continue;
        }
        const tall = p.back > 1.3 && l > 6 ? Math.min(p.back, 3.4) : 0;
        pen.ink(C.spConc, k); pen.face([at(A, 0, low), at(B, 0, low), at(B, 0, WALL_H), at(A, 0, WALL_H)], ox, 0, oz);
        pen.face([at(A, 0.16, 0), at(B, 0.16, 0), at(B, 0.16, WALL_H), at(A, 0.16, WALL_H)], -ox, 0, -oz);
        if (!tall) { pen.ink(C.spConc, k * 1.08); pen.face([at(A, 0, WALL_H), at(B, 0, WALL_H), at(B, 0.16, WALL_H), at(A, 0.16, WALL_H)], 0, 1, 0); continue; }
        pen.ink(wallC, 1);                                   // the wall behind a platform at the side of the line: panels up to where the scan saw it
        pen.face([at(A, 0.03, WALL_H), at(B, 0.03, WALL_H), at(B, 0.03, tall), at(A, 0.03, tall)], ox, 0, oz);
        pen.face([at(A, 0.13, WALL_H), at(B, 0.13, WALL_H), at(B, 0.13, tall), at(A, 0.13, tall)], -ox, 0, -oz);
        pen.face([at(A, 0.03, tall), at(B, 0.03, tall), at(B, 0.13, tall), at(A, 0.13, tall)], 0, 1, 0);
      }
    }
    // along the edges where trains stop: the tactile strip, and the doors of the lines that have them
    for (const L of p.edges(0.8)) strip(g, L, 0.15, 0.014, C.spTactile);
    for (const L of p.edges(0.42)) {
      const t = p.tracks[L.track], door = t && (t.door === 1 || t.door === 3), n = L.x.length;
      if (!door) continue;
      const hgt = t.doorH > 0.8 ? Math.min(t.doorH, 1.5) : SCREEN_H;
      let s = 0;
      for (let i = 0; i + 1 < n; i++) {
        const dx = L.x[i + 1] - L.x[i], dz = L.z[i + 1] - L.z[i], l = Math.hypot(dx, dz);
        if (l < 0.3) continue;
        const ox = -dz / l, oz = dx / l, P = (f, d, y) => [L.x[i] + dx * f - ox * d, L.y[i] + (L.y[i + 1] - L.y[i]) * f + y, L.z[i] + dz * f - oz * d];
        pen.ink(tint(GROUND.PAINT, 0xdcdedd), 1);
        pen.face([P(0, -0.09, 0), P(1, -0.09, 0), P(1, -0.09, hgt), P(0, -0.09, hgt)], ox, 0, oz); pen.face([P(0, 0.09, 0), P(1, 0.09, 0), P(1, 0.09, hgt), P(0, 0.09, hgt)], -ox, 0, -oz);
        pen.face([P(0, -0.09, hgt), P(1, -0.09, hgt), P(1, 0.09, hgt), P(0, 0.09, hgt)], 0, 1, 0);
        g.ink(C.spGlass, 0.8);                               // the sliding panels: one pair for every door of a train, about 5 m apart
        for (let d = 5 - (s % 5); d < l - 1; d += 5) { const f0 = (d - 1) / l, f1 = (d + 1) / l; if (f0 < 0) continue; g.face([P(f0, -0.1, 0.12), P(f1, -0.1, 0.12), P(f1, -0.1, hgt - 0.1), P(f0, -0.1, hgt - 0.1)], ox, 0, oz); g.face([P(f0, 0.1, 0.12), P(f1, 0.1, 0.12), P(f1, 0.1, hgt - 0.1), P(f0, 0.1, hgt - 0.1)], -ox, 0, -oz); }
        s += l;
      }
    }
  }
}
// the crossbeams and columns under the floors that hang (planPlatforms)
function carriers(pen, S) {
  for (const c of S.carry || []) {
    const P = (u, y) => [c.x + c.nx * u, y, c.z + c.nz * u], k = 0.95 + (hashS(Math.round(c.x) + '|' + Math.round(c.z)) % 9) * 0.01;
    pen.ink(C.spConc, k); pen.bar(P(c.u0, c.y - BEAM_D / 2), P(c.u1, c.y - BEAM_D / 2), BEAM_W, BEAM_D, 11);
    for (const o of c.cols) {
      const h = COL / 2, Q = [[-h, -h], [h, -h], [h, h], [-h, h]].map(([s, t]) => [o.x + c.nx * s - c.nz * t, o.z + c.nz * s + c.nx * t]);
      pen.prism(Q, o.g - 0.5, c.y - BEAM_D + 0.02, false);
    }
  }
}
// a band on the floor along a line, w to both sides
function strip(g, L, w, up, c) {
  g.ink(c, 1);
  for (let i = 0; i + 1 < L.x.length; i++) {
    const dx = L.x[i + 1] - L.x[i], dz = L.z[i + 1] - L.z[i], l = Math.hypot(dx, dz);
    if (l < 0.05) continue;
    const ox = -dz / l * w, oz = dx / l * w;
    g.face([[L.x[i] - ox, L.y[i] + up, L.z[i] - oz], [L.x[i + 1] - ox, L.y[i + 1] + up, L.z[i + 1] - oz], [L.x[i + 1] + ox, L.y[i + 1] + up, L.z[i + 1] + oz], [L.x[i] + ox, L.y[i] + up, L.z[i] + oz]], 0, 1, 0);
  }
}
/**
 * Where trains stop: for every track beside an open platform of the cell the place on its rails that lies at the middle of the platform,
 * { x, z, y (the bed of the track), len (of the platform's edge there) }. A side closed by a fence has none (trains pass it).
 */
export function stopsOf(cell, struct) {
  const out = [], st = struct && struct.tile(cell.tx, cell.ty), t = st && st.stations, ST = globalThis.TWStations, seen = new Set();
  if (!t || !ST) return out;
  t.home(cell.x0, cell.z0, cell.x1, cell.z1, (p) => {
    if (seen.has(p.id) || p.closed || !p.rings.length || !(p.length > 4)) return;
    seen.add(p.id);
    const H = ST.HEIGHT[p.kind] || 1.2, edges = p.edges(-(ST.EDGE[p.kind] || 1.56));      // (moved away from the floor: the middle of the track)
    for (let k = 0; k < p.tracks.length; k++) {
      if (p.tracks[k].door === 5) continue;
      let len = 0; for (const L of edges) if (L.track === k) for (let i = 1; i < L.x.length; i++) len += Math.hypot(L.x[i] - L.x[i - 1], L.z[i] - L.z[i - 1]);
      if (len < 4) continue;
      const q = p.at(p.length / 2); let d2 = Infinity, x = 0, z = 0, y = 0;
      for (const L of edges) if (L.track === k) for (let i = 1; i < L.x.length; i++) {
        const ex = L.x[i] - L.x[i - 1], ez = L.z[i] - L.z[i - 1], l = ex * ex + ez * ez; if (l < 1e-6) continue;
        let f = ((q.x - L.x[i - 1]) * ex + (q.z - L.z[i - 1]) * ez) / l; f = f < 0 ? 0 : f > 1 ? 1 : f;
        const px = L.x[i - 1] + ex * f, pz = L.z[i - 1] + ez * f, d = (px - q.x) ** 2 + (pz - q.z) ** 2;
        if (d < d2) { d2 = d; x = px; z = pz; y = L.y[i - 1] + (L.y[i] - L.y[i - 1]) * f - H; }
      }
      if (d2 < Infinity) out.push({ x, z, y, len });
    }
  });
  return out;
}
