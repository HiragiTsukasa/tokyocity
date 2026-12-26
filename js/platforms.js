// The platforms of raised stations: floors at their true height and length with their edges, the walls at the back and at the
// ends, platform doors where the line has them, and a roof on posts where the scan saw one, from the platforms of data/struct
// (js/stationdata.js, t.stations) by the rules of .github/dev-notes/structures-data.md. Runs with the cell builder: no three.js.
//
//   platformRoofs(pen, cell, S)     the roofs with their posts, written first of all (js/spans.js moves them to the head of the mesh):
//                                   S.roofs = [x, z, from, to, …]: a place under each piece and its triangles. js/structures.js leaves
//                                   a piece out where a real model holds the roof there (Structures.modelRoof: the one place that
//                                   decides it; never both)
//   buildPlatforms(pen, det, cell, S)   the bodies; det: what is seen from near by only (tactile strips, the panels of the doors)
// A platform on the ground keeps the flat area of the map (js/cellmesh.js): to be more it needs a way up (roadmap 12–13). The way up
// to a raised platform is not built either: its floor is closed (no open holes), walls stand at every edge without a track.
import { C, GROUND, surfaceTint } from './surfaces.js?v=7';
import { triangulate } from './meshwriter.js?v=7';

const WALL_H = 1.15, NOSE = 0.22, INSET = 0.3;     // wall at an edge without a track; the lip of the floor over the track and how far the face below stands back
const POST_STEP = 7.5, POST = 0.24, ROOF_T = 0.14, FASCIA = 0.32, SCREEN_H = 1.3;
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
      if (mapRoofAt(cell, cx, cz)) continue;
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
      S.roofs.push(cx, cz, from, pen.g.ni);
    }
  }
}

/** The bodies of the raised platforms of the cell. */
export function buildPlatforms(pen, det, cell, S) {
  for (const { p, H, h, k } of raised(cell, S)) {
    const g = det(), wallC = tint(GROUND.PAINT, [0xd9d8d0, 0xcfd2d1, 0xc9c4b4][(h >>> 13) % 3]);
    for (const r of p.rings) {
      if (r.hole) continue;                                 // (an opening for stairs: the floor stays closed until the way up is built)
      const n = r.x.length, flat = [];
      for (let i = 0; i < n; i++) flat.push(r.x[i], r.z[i]);
      const tr = triangulate(flat, null), V = (i, d) => [r.x[i], r.y[i] + (d || 0), r.z[i]];
      pen.ink(C.platform, k);
      for (let i = 0; i + 2 < tr.length; i += 3) pen.face([V(tr[i]), V(tr[i + 1]), V(tr[i + 2])], 0, 1, 0);
      for (let i = 0; i < n; i++) {
        const j = (i + 1) % n, dx = r.x[j] - r.x[i], dz = r.z[j] - r.z[i], l = Math.hypot(dx, dz);
        if (l < 0.05) continue;
        const ox = -dz / l, oz = dx / l, A = V(i), B = V(j), low = -H - 0.12, at = (P, d, y) => [P[0] - ox * d, P[1] + y, P[2] - oz * d];        // (ox, oz): outwards, the floor is on the left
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
