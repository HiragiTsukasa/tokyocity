// The bodies of the raised structures of a cell: railway viaducts by their type (brick arches, rigid frames, girders on piers,
// monorail beams, guideways), expressways, road bridges, with their side walls, piers and abutments, built from the measured
// supports and spans of data/struct (js/structshapes.js, t.shapes) by the rules of .github/dev-notes/structures-data.md. Runs with
// the cell builder (a worker, or the main thread): no three.js, no DOM, no clock, no Math.random().
//
//   planSpans(builder, cell)   a step of CellBuilder._buildGen, before the meshes: cell.spans (what the data holds for this cell),
//                              cell.columns (what stops a walker: columns, walls, abutments), cell.spans.under (the room below)
//   spanOwns(cell, p)          does the data (or a landmark, a survey model) carry the deck part p? Then js/cellmesh.js draws its
//                              surface only: no slab, no parapet, no column of the old rule
//   trackForm(cell, rd)        what a track on a deck is laid on: 'ballast' | 'slab' | 'beam' (monorail: nothing) | 'guideway'
//   buildSpans(ge, cell)       writes the bodies into the mesh 'elevated' of the cell (no draw call more), and behind them what is
//                              seen from near by only (railings, pipes, masts and wires, lamps, joints); it has to be the last
//                              that writes into the mesh
//   roomsBelow(cell)           the rooms under the viaducts of the cell, for whoever fills them (roadmap 7)
//   nearPart(cell)             after the mesh is handed over: marks where that last part begins (mesh.near; js/meshers.js keeps it,
//                              js/structures.js draws the mesh up to there when the camera is not near the cell), and where the
//                              roofs over platforms lie at its head (mesh.roofs, mesh.roofEnd: js/platforms.js)
// Decks of the class 'foot' (footbridges, pedestrian decks) with their stairs and lifts are drawn by js/stairs.js (struct-levels).
import { seatOf, SEAT, inside, BEYOND } from './waysteps.js?v=12';
import { GB } from './meshwriter.js?v=12';
import { C, GROUND, ALIGNED, surfaceTint } from './surfaces.js?v=12';
import { due } from './step.js?v=12';
import { pointInRing } from './grid.js?v=12';
import { platformRoofs, buildPlatforms, planPlatforms, hallsOf } from './platforms.js?v=12';
import { buildSignals } from './signals.js?v=12';

const SINK = 0.05;                      // the top of a slab lies this far below the line of the way (as in the data)
const AGT = /ゆりかもめ|舎人ライナー|ニューシャトル|山口線|レオライナー/, THIRD_RAIL = /銀座線|丸ノ内線/, SLAB_TRACK = /東北新幹線|上越新幹線|北陸新幹線|つくばエクスプレス|りんかい線|埼京線|京葉線|武蔵野線|舎人|ゆりかもめ/;
const OLD_LINE = /山手線|京浜東北線|東海道本線|東海道線|中央本線|中央線|総武線|総武本線|常磐線|東北本線|上野東京ライン|銀座線|井の頭線|東横線|京成|東武|京急|京浜急行|都心環状線|1号|2号|3号|4号/;
const NEW_LINE = /つくば|舎人|ゆりかもめ|りんかい|中央環状線|湾岸線|大江戸|副都心|南北線|東北新幹線|上越新幹線/;
const F = () => globalThis.TWShapes.FLAG;
const hashS = (t) => { let h = 2166136261; for (let i = 0; i < t.length; i++) h = Math.imul(h ^ t.charCodeAt(i), 16777619); h ^= h >>> 13; h = Math.imul(h, 1274126177); return (h ^ (h >>> 16)) >>> 0; };
const hashN = (a, b) => { let h = (Math.imul(Math.round(a * 4) | 0, 374761393) + Math.imul(Math.round(b * 4) | 0, 668265263)) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return (h ^ (h >>> 16)) >>> 0; };
const plan = (b, s, o) => [b.x + b.dx * s - b.dz * o, b.z + b.dz * s + b.dx * o];
const at = (g, o, h) => [g.x - g.dz * o, g.y + (g.tilt || 0) * o + h, g.z + g.dx * o];
const TINTS = new Map();
const tint = (code, hex) => { const k = code * 16777216 + hex; let c = TINTS.get(k); if (!c) TINTS.set(k, c = surfaceTint(code, hex)); return c; };
const hexOf = (s) => parseInt(String(s).slice(1), 16) || 0x9aa0a0;

// ---- writing: flat faces with corners of their own
class Pen {
  constructor(g, ox, oz) { this.g = g; this.ox = ox; this.oz = oz; this.r = this.gr = this.b = 255; }
  ink(c, k) { k = k || 1; this.g.use(c); this.r = Math.min(255, c[0] * k); this.gr = Math.min(255, c[1] * k); this.b = Math.min(255, c[2] * k); return this; }
  /** a flat polygon [[x, y, z], …] (absolute) that faces about (nx, ny, nz); uv: [u, v, …] in repeats, for surfaces laid by tuv */
  face(P, nx, ny, nz, uv) {
    const g = this.g, a = P[0], b = P[1], n = P.length; let c = P[2], gx = 0, gy = 0, gz = 0, l = 0;
    for (let i = 2; i < n && l < 1e-7; i++) { c = P[i]; gx = (b[1] - a[1]) * (c[2] - a[2]) - (b[2] - a[2]) * (c[1] - a[1]); gy = (b[2] - a[2]) * (c[0] - a[0]) - (b[0] - a[0]) * (c[2] - a[2]); gz = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]); l = Math.sqrt(gx * gx + gy * gy + gz * gz); }
    if (l < 1e-7) return;
    gx /= l; gy /= l; gz /= l;
    const flip = gx * nx + gy * ny + gz * nz < 0, i0 = g.nv;
    if (flip) { gx = -gx; gy = -gy; gz = -gz; }
    // what looks down is lit by the ground alone: a weak and brown light (js/sky.js: 0x8f8676), in which concrete turns to dark timber.
    // Its colour is taken out and the face lifted, so that the underside of a deck is concrete or painted steel in the shade
    const dn = gy < -0.5 ? 1 : gy < -0.15 ? 0.5 : 0;
    let r = this.r, gr = this.gr, bl = this.b;
    if (dn) { r *= 1 + 0.6 * dn; gr *= 1 + 0.85 * dn; bl *= 1 + 1.4 * dn; const m = Math.max(r, gr, bl); if (m > 255) { r *= 255 / m; gr *= 255 / m; bl *= 255 / m; } }      // (a light colour cannot be lifted: its hue is kept all the same)
    for (let i = 0; i < n; i++) { const p = P[i], v = g.v(p[0] - this.ox, p[1], p[2] - this.oz, gx, gy, gz, r, gr, bl); if (uv) g.uv(v, uv[i * 2], uv[i * 2 + 1]); }
    for (let i = 1; i + 1 < n; i++) { if (flip) g.tri(i0, i0 + i + 1, i0 + i); else g.tri(i0, i0 + i, i0 + i + 1); }
  }
  /** seen from both sides (wires, thin plates) */
  both(P, nx, ny, nz) { this.face(P, nx, ny, nz); this.face(P, -nx, -ny, -nz); }
  /** upright faces around a plan [[x, z], …] from y0 to y1, top: a face on it */
  prism(Q, y0, y1, top) {
    const n = Q.length; let cx = 0, cz = 0;
    for (const q of Q) { cx += q[0] / n; cz += q[1] / n; }
    for (let i = 0; i < n; i++) { const p = Q[i], q = Q[(i + 1) % n], ex = q[0] - p[0], ez = q[1] - p[1], mx = (p[0] + q[0]) / 2 - cx, mz = (p[1] + q[1]) / 2 - cz, s = ez * mx - ex * mz < 0 ? -1 : 1; this.face([[p[0], y0, p[1]], [q[0], y0, q[1]], [q[0], y1, q[1]], [p[0], y1, p[1]]], ez * s, 0, -ex * s); }
    if (top) this.face(Q.map((q) => [q[0], y1, q[1]]), 0, 1, 0);
  }
  /** a beam between two points of its middle line: w wide (level), h high; faces: 1 sides, 2 underside, 4 top, 8 ends. Two points above each other: a post, w × h in plan */
  bar(a, b, w, h, faces) {
    const dx = b[0] - a[0], dz = b[2] - a[2], l = Math.sqrt(dx * dx + dz * dz);
    faces = faces === undefined ? 15 : faces;
    if (l <= 1e-6) {
      const hw = w / 2, hh = h / 2, x = a[0], z = a[2];
      this.prism([[x - hw, z - hh], [x + hw, z - hh], [x + hw, z + hh], [x - hw, z + hh]], Math.min(a[1], b[1]), Math.max(a[1], b[1]), !!(faces & 4));
      return;
    }
    const ux = -dz / l * w / 2, uz = dx / l * w / 2, k = h / 2, P = (p, s, t) => [p[0] + ux * s, p[1] + k * t, p[2] + uz * s];
    if (faces & 1) { this.face([P(a, 1, -1), P(b, 1, -1), P(b, 1, 1), P(a, 1, 1)], ux, 0, uz); this.face([P(a, -1, -1), P(b, -1, -1), P(b, -1, 1), P(a, -1, 1)], -ux, 0, -uz); }
    if (faces & 2) this.face([P(a, -1, -1), P(b, -1, -1), P(b, 1, -1), P(a, 1, -1)], 0, -1, 0);
    if (faces & 4) this.face([P(a, -1, 1), P(b, -1, 1), P(b, 1, 1), P(a, 1, 1)], 0, 1, 0);
    if (faces & 8) { this.face([P(a, -1, -1), P(a, 1, -1), P(a, 1, 1), P(a, -1, 1)], -dx, 0, -dz); this.face([P(b, -1, -1), P(b, 1, -1), P(b, 1, 1), P(b, -1, 1)], dx, 0, dz); }
  }
}

// ---- what a deck is like: its line, its age, its paint
function lookOf(S, d) {
  let L = S.looks.get(d);
  if (L) return L;
  const dk = S.T.deck(d), name = dk.name || '', h = hashS(name + '|' + dk.cls + '|' + (name ? '' : d));
  const old = OLD_LINE.test(name), young = NEW_LINE.test(name), mono = dk.cls === 'monorail', agt = AGT.test(name);
  // (concrete darkens with the decades; every structure has its own tone)
  const k = (old && !young ? 0.84 : young ? 1.04 : 0.94) + ((h >>> 4) % 13) * 0.01;
  L = { d, dk, name, h, k, old: old && !young, mono, agt, rail: dk.cls === 'rail', motor: dk.cls === 'motorway', road: dk.cls === 'road',
    steel: tint(ALIGNED + GROUND.STEEL, hexOf(dk.color)), band: (dk.cls === 'rail' && !young) || (old && !young) ? 0 : 0.5,       // (riveted | welded half of the layer)
    wall: (h >>> 9) % 3, style: (h >>> 12) % 4, railC: tint(GROUND.PAINT, [0x9fa8a4, 0xd9dbd6, 0x7e9186, 0x6d5c4b, 0x8c9498, 0xb9bdb6, 0x5e6f69, 0x3f5d7a, 0x7a3b2e][(h >>> 16) % 9]),
    wires: dk.cls === 'rail' && !agt && !THIRD_RAIL.test(name), slabTrack: SLAB_TRACK.test(name) || agt };
  S.looks.set(d, L);
  return L;
}

// What is drawn of a support whose columns were set by rule (not measured): a rigid frame stands inside its own deck (where the slab
// was laid under the ways afterwards its rows of columns can reach into the viaduct beside it: 新橋 – 有楽町, into the brick arches),
// and no such column stands in a carriageway or on a track of the map (17 + 0 of 73,057 in the data; measured piers stay where they are,
// offLine() apart)
function settle(b, S) { return offLine(byRule(b, S), S); }
// No column, measured or not, on the line along which a street of the map is walked and driven (the survey and the map differ by a metre
// or two, and the map draws no median): it moves along its bent, under the same cap, as far as 2.5 m, else it is left out. In the middle
// of a street with traffic both ways and a lane's room on either side it stays: that is the median it really stands in
// An abutment is left out where a street of the map runs through it on ground that lies below its head: there the map keeps the
// street lower than the measured deck, and the abutment would stand as a wall across it
// A wall pier ends 0.6 m before such a line that crosses its last 6 m (a measured wall that reaches beyond its deck into the street beside it)
function offLine(b, S) {
  if (!b.cols.length || b.kind === 'arch') return b;
  const R = S.lines || (S.lines = centreLines(S.cell));
  if (!R.length) return b;
  if (b.kind === 'wall') {
    let cut = false;
    for (const c of b.cols) {
      const p = plan(b, 0, c.o), h = c.b / 2, X = [];
      onLine(R, p[0], p[1], b.dx, b.dz, c.a / 2 + 0.6, h + 0.6, Infinity, X);
      let lo = -h, hi = h;
      for (let i = 0; i < X.length; i += 2) { if (X[i] > h - 6 && X[i] > 0) hi = Math.min(hi, X[i] - 0.6); else if (X[i + 1] < 6 - h && X[i + 1] < 0) lo = Math.max(lo, X[i + 1] + 0.6); }
      let still = false;
      for (let i = 0; i < X.length; i += 2) if (X[i] < hi - 0.5 && X[i + 1] > lo + 0.5) still = true;
      if (still && alongStreet(R, b, c)) continue;
      if (hi - lo < c.b - 0.01) { cut = true; c.o += (lo + hi) / 2; c.b = Math.max(0, hi - lo); }
    }
    if (cut) { b.cols = b.cols.filter((c) => c.b >= 1); if (!b.cols.length) b.capRoot = 0; }
    return b;
  }
  if (b.kind === 'abutment') {
    const lat = S.cell.lat;
    if (lat && onLine(R, b.x, b.z, b.dx, b.dz, b.cols[0].a / 2 + 0.6, b.width / 2 + 0.4, Infinity) && lat.heightAt(b.x, b.z) < b.y - b.depth - 0.3) { b.cols = []; b.capRoot = 0; }
    return b;
  }
  const hw = b.width / 2, on = (c, o) => { const p = plan(b, 0, o); return onLine(R, p[0], p[1], b.dx, b.dz, c.a / 2 + 0.6, c.b / 2 + 0.6, Math.max(c.a, c.b) / 2 + 3); };
  let keep = null;
  for (const c of b.cols) {
    if (!on(c, c.o)) { if (keep) keep.push(c); continue; }
    if (!keep) keep = b.cols.slice(0, b.cols.indexOf(c));
    const lo = Math.min(-hw, b.capLeft || 0) + c.b / 2, hi = Math.max(hw, b.capRight || 0) - c.b / 2;
    search: for (let d = 0.5; d <= 2.5; d += 0.5) for (let sg = -1; sg <= 1; sg += 2) {
      const o = c.o + sg * d;
      if (o < lo || o > hi || on(c, o) || b.cols.some((q) => q !== c && Math.abs(q.o - o) < (q.b + c.b) / 2 + 0.2)) continue;
      c.o = o; keep.push(c); break search;
    }
  }
  if (keep && keep.length !== b.cols.length) { b.cols = keep; if (!keep.length) b.capRoot = 0; }
  return b;
}
// A wall pier between two carriageways stands along them, however askew they pass below the deck; the data has every support square to
// its deck. Where a street would run through the wall at a narrow angle (less than about 35 degrees) the wall is turned about its middle
// into the direction of that street, if it is clear of all lines then: c.f = its own frame (place and direction), used with offset 0.
function alongStreet(R, b, c) {
  const p = plan(b, 0, c.o), ax = -b.dz, az = b.dx, h = c.b / 2;
  let best = null, bd = Infinity;
  for (let i = 0; i < R.length; i += 5) {
    const ex = R[i + 2] - R[i], ez = R[i + 3] - R[i + 1], l = Math.hypot(ex, ez);
    if (l < 3) continue;
    const e = (ex * ax + ez * az) / l;
    if (Math.abs(e) < 0.82) continue;
    const t = Math.max(0, Math.min(1, ((p[0] - R[i]) * ex + (p[1] - R[i + 1]) * ez) / (l * l))), d = Math.hypot(p[0] - R[i] - ex * t, p[1] - R[i + 1] - ez * t);
    if (d >= bd || d > h) continue;
    const s = e < 0 ? -1 / l : 1 / l, f = { x: p[0], z: p[1], dx: ez * s, dz: -ex * s };
    if (onLine(R, f.x, f.z, f.dx, f.dz, c.a / 2 + 0.6, h + 0.6, Infinity)) continue;
    best = f; bd = d;
  }
  if (best) c.f = best;
  return !!best;
}
// does one of the lines R ([x0, z0, x1, z1, room] …) pass through the box at (cx, cz), half sizes ha along (ux, uz) and hb across?
// (a line with at least `need` of room on either side is that of a wide street with traffic both ways: not asked;
// with `out`: every crossing is written there as the stretch [from, to] across the box that it covers, and all lines are looked at)
function onLine(R, cx, cz, ux, uz, ha, hb, need, out) {
  for (let i = 0; i < R.length; i += 5) {
    if (R[i + 4] >= need) continue;
    const ax = R[i] - cx, az = R[i + 1] - cz, bx = R[i + 2] - cx, bz = R[i + 3] - cz;
    const s0 = ax * ux + az * uz, o0 = az * ux - ax * uz, s1 = bx * ux + bz * uz, o1 = bz * ux - bx * uz;
    if (s0 < -ha && s1 < -ha || s0 > ha && s1 > ha || o0 < -hb && o1 < -hb || o0 > hb && o1 > hb) continue;
    let t0 = 0, t1 = 1;
    const clip = (p, q) => { if (Math.abs(p) < 1e-9) return q >= 0; const r = q / p; if (p < 0) { if (r > t1) return false; if (r > t0) t0 = r; } else { if (r < t0) return false; if (r < t1) t1 = r; } return true; };
    if (clip(s0 - s1, s0 + ha) && clip(s1 - s0, ha - s0) && clip(o0 - o1, o0 + hb) && clip(o1 - o0, hb - o0)) {
      if (!out) return true;
      const a = o0 + (o1 - o0) * t0, b = o0 + (o1 - o0) * t1; out.push(Math.min(a, b), Math.max(a, b));
    }
  }
  return !!out && out.length > 0;
}
function byRule(b, S) {
  if (b.src !== 'assumed' || !b.cols.length) return b;
  const FL = F(), hw = b.width / 2;
  // (a column the data has put into the median of a street stays there: the map draws the street as one band, the median is not in it.
  //  It gets an island with a kerb: support())
  const med = (c) => !!((b.flags | c.flags) & FL.median);
  if (b.kind !== 'abutment') { const keep = b.cols.filter((c) => med(c) || !(c.flags & (FL.road | FL.track))); if (keep.length !== b.cols.length) { b.cols = keep; if (!keep.length) b.capRoot = 0; } }
  // … nor in a carriageway of the map as the game draws it: moved under its deck, away from the street beside it, as far as 2.5 m, else left out
  if (b.kind !== 'abutment' && b.cols.length) {
    const R = S.lanes || (S.lanes = carriageways(S.cell)), inRoad = (o) => { const p = plan(b, 0, o); for (let i = 0; i < R.length; i += 5) { const dx = R[i + 2] - R[i], dz = R[i + 3] - R[i + 1], l2 = dx * dx + dz * dz || 1, t = Math.max(0, Math.min(1, ((p[0] - R[i]) * dx + (p[1] - R[i + 1]) * dz) / l2)); if (Math.hypot(p[0] - R[i] - dx * t, p[1] - R[i + 1] - dz * t) < R[i + 4] - 0.05) return true; } return false; };
    if (R.length) {
      const keep = [];
      for (const c of b.cols) {
        if (med(c) || !inRoad(c.o)) { keep.push(c); continue; }
        const sg = c.o < 0 ? -1 : 1;
        for (let d = 0.5; d <= 2.5 && Math.abs(c.o) - d >= 0; d += 0.5) { const o = c.o - sg * d; if (!inRoad(o) && !b.cols.some((q) => q !== c && Math.abs(q.o - o) < 1)) { c.o = o; keep.push(c); break; } }
      }
      if (keep.length !== b.cols.length) { b.cols = keep; if (!keep.length) b.capRoot = 0; }
    }
  }
  if (b.kind !== 'frame') return b;
  for (const c of b.cols) { const m = hw - c.b / 2 - 0.08; if (c.o > m) c.o = m; else if (c.o < -m) c.o = -m; }
  if (b.capRight > hw) b.capRight = hw; if (b.capLeft < -hw) b.capLeft = -hw;
  // … nor in the room under an arch of the viaduct it was built against
  const A = S.arches;
  if (A.length) {
    const keep = b.cols.filter((c) => { const p = plan(b, 0, c.o); for (let i = 0; i < A.length; i += 8) { if (A[i + 7] === b.deck) continue; const dx = p[0] - A[i], dz = p[1] - A[i + 1], s = dx * A[i + 2] + dz * A[i + 3], o = dz * A[i + 2] - dx * A[i + 3]; if (s > -0.3 && s < A[i + 4] + 0.3 && o > A[i + 5] - 0.2 && o < A[i + 6] + 0.2) return false; } return true; });
    if (keep.length !== b.cols.length) { b.cols = keep; if (!keep.length) b.capRoot = 0; }
  }
  return b;
}
/** The step of the cell builder: what the data holds for this cell, and what of it stops a walker. */
export function* planSpans(builder, cell) {
  cell.spans = null;
  const P = builder.struct, st = P && P.tile(cell.tx, cell.ty), T = st && st.shapes;
  if (!T || !globalThis.TWShapes) return;
  const it = T.inBox(cell.x0, cell.z0, cell.x1, cell.z1), FL = F();
  let deckOf = T._deckOf;
  if (!deckOf) { deckOf = T._deckOf = new Int32Array(T.count.bents).fill(-1); for (let d = 0; d < T.count.decks; d++) { const k = T.deck(d); for (let i = k.first; i < k.first + k.count; i++) deckOf[i] = d; } }
  const S = cell.spans = { cell, T, P, bents: it.bents, meshes: it.meshes, deckOf, looks: new Map(), B: new Map(), under: [], n: { bents: 0, spans: 0, columns: 0, tris: 0, detail: 0 },
    arches: [], shut: new Map(), bent(i) { const B = this.B || (this.B = new Map()); let b = B.get(i); if (!b) B.set(i, b = settle(T.bent(i), this)); return b; } };
  yield;
  // the spans of brick arches in and around the cell: [x, z, along x, along z, length, from, to (across), deck, …]
  for (const i of T.inBox(cell.x0 - 30, cell.z0 - 30, cell.x1 + 30, cell.z1 + 30).bents) {
    const a = T.bent(i), j = a.kind === 'arch' && a.cols.length ? T.next(i) : -1;
    if (j < 0) continue;
    const b = T.bent(j), l = Math.hypot(b.x - a.x, b.z - a.z);
    if (b.kind !== 'arch' || !b.cols.length || l < 1 || l > 17) continue;
    const c = a.cols[0];
    S.arches.push(a.x, a.z, (b.x - a.x) / l, (b.z - a.z) / l, l, c.o - c.b / 2, c.o + c.b / 2, a.deck);
  }
  for (const i of it.bents) {
    const b = S.bent(i), d = deckOf[i];
    if (d < 0 || b.flags & FL.end || b.flags & FL.beam || !b.cols.length || T.deck(d).cls === 'foot') continue;
    const head = b.y - b.depth, put = (o, a, w, y1, f) => { const p = f ? [f.x, f.z] : plan(b, 0, o); cell.columns.push({ x: p[0], z: p[1], ux: (f || b).dx, uz: (f || b).dz, a: a / 2, w: w / 2, y1, pier: 1 }); S.n.columns++; };
    if (b.kind === 'abutment') { if (!buried(cell, b, head)) put(0, b.cols[0].a, b.width, head); }
    else if (b.kind === 'wall' || b.kind === 'arch') for (const c of b.cols) put(c.o, c.a, c.b, head, c.f);
    else for (const c of b.cols) if (c.foot < head - b.capRoot - 0.1) put(c.o, c.a, c.b, head - b.capRoot);
  }
  yield;
  // the rooms under the viaducts that are closed (fronts in the brick arches, walls and fences between the columns of a rigid frame):
  // nobody walks through what is drawn there
  for (const i of it.bents) {
    const d = deckOf[i], j = d >= 0 ? T.next(i) : -1;
    if (j < 0 || T.deck(d).cls === 'foot') continue;
    const r = shutOf(S, cell, i, S.bent(i), S.bent(j), lookOf(S, d));
    if (r && r.lines.length) {      // (bay: whose line it is; shut: the room it closes, js/world.js lets out who is inside and keeps the camera out)
      const shut = Float64Array.from([].concat(...r.ring));
      for (const l of r.lines) cell.barriers.push({ pts: Float64Array.from(l), bay: r.kind === 'arch' ? 1 : 2, shut });
    }
  }
  planPlatforms(cell, S);
}

// An abutment that nobody can run into: the ground behind it reaches its top (the street goes on over it) and in front of it is water or
// ground as high (the bank of a river under a street bridge). Without this test its box would stand under the roadway, where a walker
// on the bridge is above it, but whoever asks without a height (the bots, the people of the street) is stopped.
function buried(cell, b, top) {
  const lat = cell.lat, W = cell.water || [], d = b.cols[0].a / 2 + 2.5;
  const side = (s) => { const x = b.x + b.dx * s, z = b.z + b.dz * s; for (let i = 0; i < W.length; i++) if (pointInRing(W[i], x, z)) return Infinity; return lat.heightAt(x, z); };
  const g0 = side(-d), g1 = side(d), hi = (g) => g > top - 0.6;
  return (hi(g0) && hi(g1)) && !(g0 === Infinity && g1 === Infinity);
}

/** Is the body under the deck part p (a piece of a way with its heights p.ey) in the data, or in a landmark or survey model? */
export function spanOwns(cell, p) {
  const S = cell.spans;
  if (!S) return false;
  const q = p.pts, ys = p.ey, n = ys.length;
  let hit = 0, all = 0;
  for (let i = 0; i + 1 < n; i++) {
    const dx = q[i * 2 + 2] - q[i * 2], dz = q[i * 2 + 3] - q[i * 2 + 1], m = Math.max(1, Math.ceil(Math.sqrt(dx * dx + dz * dz) / 12));
    for (let k = 0; k < m; k++) { const t = (k + 0.5) / m, x = q[i * 2] + dx * t, z = q[i * 2 + 1] + dz * t, y = ys[i] + (ys[i + 1] - ys[i]) * t; all++; if (S.P.deckAt(x, z, y, 1.4) || S.T.owner(x, z, y)) hit++; }
  }
  return all > 0 && hit * 2 >= all;
}
/** What the track rd (a deck part, or a whole way) lies on at its middle. */
export function trackForm(cell, rd) {
  const S = cell.spans;
  if (!S || !rd.ey) return 'ballast';
  const m = rd.ey.length >> 1, d = S.P.deckAt(rd.pts[m * 2], rd.pts[m * 2 + 1], rd.ey[m], 1.4);
  if (!d) return 'ballast';
  const T = d.tile && d.tile.shapes || S.T, dk = T.deck(d.deck), name = dk.name || '';
  return dk.cls === 'monorail' ? 'beam' : AGT.test(name) ? 'guideway' : SLAB_TRACK.test(name) ? 'slab' : 'ballast';
}

// ---- places along a span
function samples(a, b) {
  const between = globalThis.TWShapes.mesh.between, L = Math.hypot(b.x - a.x, b.z - a.z), m = between(a, b, 0.5);
  const dev = Math.hypot(m.x - (a.x + b.x) / 2, m.z - (a.z + b.z) / 2), ang = Math.acos(Math.max(-1, Math.min(1, a.dx * b.dx + a.dz * b.dz)));
  let n = Math.max(1, Math.ceil(Math.max(ang / 0.09, Math.sqrt(dev / 0.06), a.sag ? Math.sqrt(Math.abs(a.sag) / 0.05) : 0, L / 60)));
  if (n > 10) n = 10;
  const S = [];
  for (let i = 0; i <= n; i++) S.push(i === 0 ? { x: a.x, z: a.z, dx: a.dx, dz: a.dz, y: a.y, width: a.width, tilt: a.tilt || 0, u: 0 } : i === n ? { x: b.x, z: b.z, dx: b.dx, dz: b.dz, y: b.y, width: b.width, tilt: b.tilt || 0, u: 1 } : Object.assign(between(a, b, i / n), { u: i / n }));
  let s = 0;
  for (let i = 0; i <= n; i++) { if (i) s += Math.hypot(S[i].x - S[i - 1].x, S[i].z - S[i - 1].z); S[i].s = s; }
  return S;
}
// a body along S: sec(g) = [[offset, height, v?], …] around (closed); skip: bits of the edges that are not drawn; steel: laid by tuv
function sweep(pen, S, sec, skip, steel) {
  const E = S.map(sec), n = E[0].length;
  let co = 0, cy = 0;
  for (const c of E[0]) { co += c[0] / n; cy += c[1] / n; }
  for (let i = 0; i + 1 < S.length; i++) {
    const p = S[i], q = S[i + 1], e = E[i], f = E[i + 1];
    for (let k = 0; k < n; k++) {
      if (skip >> k & 1) continue;
      const l = (k + 1) % n, u = e[k], v = e[l], s = f[k], t = f[l], eo = -(v[1] - u[1]), ey = v[0] - u[0], out = eo * ((u[0] + v[0]) / 2 - co) + ey * ((u[1] + v[1]) / 2 - cy) < 0 ? -1 : 1;
      pen.face([at(p, u[0], u[1]), at(q, s[0], s[1]), at(q, t[0], t[1]), at(p, v[0], v[1])], -p.dz * eo * out, ey * out, p.dx * eo * out,
        steel ? (Math.abs(u[2] - v[2]) > 1e-6 ? [p.s / 4, u[2], q.s / 4, s[2], q.s / 4, t[2], p.s / 4, v[2]] : [p.s / 4, u[2] - 0.33, q.s / 4, s[2] - 0.33, q.s / 4, t[2] - 0.07, p.s / 4, v[2] - 0.07]) : null);      // (a level plate: the clean middle of the picture)
    }
  }
}

// ---- supports
function colPlan(b, c, grow) {
  const h = c.a / 2 + (grow || 0), w = c.b / 2 + (grow || 0), P = [];
  if (c.shape === 'pill' && w > h) { for (const g of [1, -1]) for (let i = 0; i < 4; i++) { const t = Math.PI * i / 3; P.push(plan(b, g * Math.cos(t) * h, c.o + g * (w - h + Math.sin(t) * h))); } return P; }
  if (c.shape !== 'round') return [plan(b, -h, c.o - w), plan(b, h, c.o - w), plan(b, h, c.o + w), plan(b, -h, c.o + w)];
  for (let i = 0; i < 8; i++) { const t = Math.PI * (i + 0.5) / 4; P.push(plan(b, Math.cos(t) * h * 1.04, c.o + Math.sin(t) * w * 1.04)); }
  return P;
}
// The data has the foot of a column at the measured ground; the ground of the game lies lower in places (a street levelled into it, a coarser
// surface): a column goes down to the lowest ground under its corners, with its plinth there. (Not one that stands in water, and none that stands
// far above the ground: there it stands on a bridge or a wall that the data knows.)
const DOWN = 5;
function seat(S, c, Q) {
  const y = c.flags & F().water ? NaN : seatOf(S.cell, Q);
  c.lo = y < c.foot && y > c.foot - DOWN ? y : c.foot;
  c.hi = y === y && SEAT[1] < c.lo + 2 ? Math.max(c.lo, SEAT[1]) : c.lo;
  return Q;
}
const low = (c) => (c.lo === undefined ? c.foot : c.lo) - (c.flags & F().water ? 4 : 0.6);
const stuff = (b) => (b.material === 'brick' ? C.spBrick : b.material === 'stone' ? C.spStone : C.spConc);
function support(pen, det, S, b, L) {
  const FL = F(), Cs = b.cols;
  if (b.flags & FL.end || !Cs.length) return;
  const head = b.y - b.depth + 0.02, sh = 0.96 + (hashN(b.x, b.z) % 9) * 0.01, k = L.k * sh, steel = b.material === 'steel';
  const body = (c, y1, top) => {
    const Q = seat(S, c, c.f ? colPlan(c.f, { ...c, o: 0 }) : colPlan(b, c));
    if (steel) { pen.ink(L.steel, sh); const n = Q.length; let u = 0; for (let i = 0; i < n; i++) { const p = Q[i], q = Q[(i + 1) % n], l = Math.hypot(q[0] - p[0], q[1] - p[1]), y0 = low(c); pen.face([[p[0], y0, p[1]], [q[0], y0, q[1]], [q[0], y1, q[1]], [p[0], y1, p[1]]], (p[0] + q[0]) / 2 - b.x + b.dz * c.o, 0, (p[1] + q[1]) / 2 - b.z - b.dx * c.o, [u / 4, 0.98, (u + l) / 4, 0.98, (u + l) / 4, 0.52, u / 4, 0.52]); u += l; } return; }
    pen.ink(stuff(b), k).prism(Q, low(c), y1, top);
  };
  S.n.bents++;
  if (b.kind === 'abutment') { let f = 1e9; for (const c of Cs) f = Math.min(f, c.foot - (c.flags & FL.water ? 4 : 0.6)); body({ o: 0, a: Cs[0].a, b: b.width, shape: 'rect', foot: f + 0.6, flags: 0 }, head, false); return; }
  if (b.kind === 'wall' || b.kind === 'arch') { for (const c of Cs) body(c, b.kind === 'arch' ? Math.max(head, b.y - (L.dk.slab || 0.4) + 0.02) : head, false); return; }      // (between two arches the pier goes up to the slab, as their faces do)
  const bot = b.capRoot ? head - b.capRoot : head;
  if (!(b.flags & FL.beam)) for (const c of Cs) if (c.foot < bot - 0.1) {
    body(c, bot + 0.02, false);
    if (det && !steel && b.kind !== 'frame' && b.kind !== 'post' && !(c.flags & FL.water)) {                      // a plinth at the foot, and the drain pipe of the deck down one face
      const g = det(b.x, b.z);
      g.ink(C.spConc, k * 0.9).prism(colPlan(b, c, 0.12), c.lo - 0.45, c.hi + 0.25, true);
      if (L.motor || L.road) { const p = plan(b, c.a / 2 + 0.09, c.o + c.b * 0.3 * (hashN(b.x, c.o) & 1 ? 1 : -1)); g.ink(C.spPipe, 0.95).bar([p[0], c.lo - 0.2, p[1]], [p[0], bot, p[1]], 0.16, 0.16, 1); }
    }
    if (det && !(c.flags & FL.water) && (((b.flags | c.flags) & FL.median) || (b.src !== 'assumed' && inLane(S, plan(b, 0, c.o))))) island(det(b.x, b.z), S, b, c, k);
  }
  if (!b.capRoot) return;
  // crossbeam or hammerhead: an upright slab across the deck
  let lo = 1e9, hi = -1e9;
  for (const c of Cs) { lo = Math.min(lo, c.o - c.b / 2); hi = Math.max(hi, c.o + c.b / 2); }
  const a0 = Math.min(lo, b.capLeft), a1 = Math.max(hi, b.capRight), tip = Math.min(b.capTip, b.capRoot), t = Math.max(0.4, Cs[0].a + (b.kind === 'post' ? 0.06 : b.kind === 'frame' ? -0.08 : 0.15));
  const pr = [[a0, head], [a1, head]];
  if (a1 - hi > 0.4 && b.capRoot - tip > 0.05) pr.push([a1, head - tip], [hi, bot]); else pr.push([a1, bot]);
  if (lo - a0 > 0.4 && b.capRoot - tip > 0.05) pr.push([lo, bot], [a0, head - tip]); else pr.push([a0, bot]);
  const n = pr.length, ti = b.tilt || 0, A = pr.map((q) => { const p = plan(b, -t / 2, q[0]); return [p[0], q[1] + ti * q[0], p[1]]; }), B = pr.map((q) => { const p = plan(b, t / 2, q[0]); return [p[0], q[1] + ti * q[0], p[1]]; });
  if (steel) pen.ink(tint(GROUND.PAINT, hexOf(L.dk.color)), sh); else pen.ink(C.spConc, k);
  pen.face(A, -b.dx, 0, -b.dz); pen.face(B, b.dx, 0, b.dz);
  let co = 0, cy = 0;
  for (const q of pr) { co += q[0] / n; cy += q[1] / n; }
  for (let i = 1; i < n; i++) { const j = (i + 1) % n, eo = (pr[i][0] + pr[j][0]) / 2 - co, ey = (pr[i][1] + pr[j][1]) / 2 - cy; pen.face([A[i], A[j], B[j], B[i]], -b.dz * eo, ey, b.dx * eo); }
}

// does a place lie in a carriageway of the map as the game draws it?
function inLane(S, p) {
  const R = S.lanes || (S.lanes = carriageways(S.cell));
  for (let i = 0; i < R.length; i += 5) { const dx = R[i + 2] - R[i], dz = R[i + 3] - R[i + 1], l2 = dx * dx + dz * dz || 1, t = Math.max(0, Math.min(1, ((p[0] - R[i]) * dx + (p[1] - R[i + 1]) * dz) / l2)); if (Math.hypot(p[0] - R[i] - dx * t, p[1] - R[i + 1] - dz * t) < R[i + 4] - 0.05) return true; }
  return false;
}
// the island with a kerb around a pier that stands in the median of a street (the map draws the street as one band), or that was
// measured where the map draws a carriageway (the real street leaves it room): a low plinth along the street, 1.8 m beyond the pier
// at either end
function island(g, S, b, c, k) {
  const R = S.lines || (S.lines = centreLines(S.cell)), p = plan(b, 0, c.o), lat = S.cell.lat;
  let ux = b.dx, uz = b.dz, bd = 144;
  for (let i = 0; i < R.length; i += 5) {
    const ex = R[i + 2] - R[i], ez = R[i + 3] - R[i + 1], l2 = ex * ex + ez * ez;
    if (l2 < 1) continue;
    const t = Math.max(0, Math.min(1, ((p[0] - R[i]) * ex + (p[1] - R[i + 1]) * ez) / l2)), dx = p[0] - R[i] - ex * t, dz = p[1] - R[i + 1] - ez * t, d = dx * dx + dz * dz;
    if (d < bd) { bd = d; const l = Math.sqrt(l2); ux = ex / l; uz = ez / l; }
  }
  const e = Math.abs(ux * b.dx + uz * b.dz), f = Math.sqrt(Math.max(0, 1 - e * e)), hl = (c.a * e + c.b * f) / 2 + 1.8, hw = (c.a * f + c.b * e) / 2 + 0.45, ch = Math.min(0.5, hw * 0.6);
  const g0 = lat ? lat.heightAt(p[0], p[1]) : c.foot, y0 = Math.max(c.lo === undefined ? c.foot : c.lo, g0 === g0 ? g0 : c.foot);
  g.ink(C.spConc, k * 1.06).prism([[-hl + ch, -hw], [hl - ch, -hw], [hl, -hw + ch], [hl, hw - ch], [hl - ch, hw], [-hl + ch, hw], [-hl, hw - ch], [-hl, -hw + ch]].map(([t, o]) => [p[0] + ux * t - uz * o, p[1] + uz * t + ux * o]), y0 - 0.3, y0 + 0.2, true);
}

// ---- what closes the room under a span. Asked by planSpans (what stops a walker), by the writers of the spans (what is drawn) and
// by roomsBelow (what whoever fills the rooms is told): all three agree. null: the room is open.
//   a brick arch without a way of the map below it: a blind front set back from each free face
//   a rigid frame of a railway without a way, a track or water below it: the bay between its two bents is closed all round, with walls
//   up to the beams on the old lines of the centre (stores, workshops and shops stand there: roadmap 7 puts their fronts in), with a
//   panel fence of 1.9 m on the others. What stands under a girder on single piers is not known: open
const FRONT_INSET = 0.45, BAY_INSET = 0.25, FENCE_UP = 1.9;
function archEnds(a, b, s) {
  const between = globalThis.TWShapes.mesh.between, len = Math.hypot(b.x - a.x, b.z - a.z), ca = a.cols[0], cb = b.cols[0], u0 = ca.a / 2 / len, u1 = 1 - cb.a / 2 / len;
  const o = (u) => (s < 0 ? (ca.o - ca.b / 2) * (1 - u) + (cb.o - cb.b / 2) * u + FRONT_INSET : (ca.o + ca.b / 2) * (1 - u) + (cb.o + cb.b / 2) * u - FRONT_INSET);
  const p = at(between(a, b, u0), o(u0), 0), q = at(between(a, b, u1), o(u1), 0);
  return [p[0], p[2], q[0], q[2]];
}
function shutOf(S, cell, i, a, b, L) {
  let r = S.shut.get(i);
  if (r !== undefined) return r;
  r = null;
  const FL = F(), len = Math.hypot(b.x - a.x, b.z - a.z);
  if (a.cols.length && b.cols.length && len > 2.5 && len < 17 && !(a.flags & FL.sup) && !L.mono) {
    let foot = -1e9, wet = false, lo0 = 1e9, hi0 = -1e9, lo1 = 1e9, hi1 = -1e9;
    for (const c of a.cols) { foot = Math.max(foot, c.foot); wet = wet || !!(c.flags & FL.water); lo0 = Math.min(lo0, c.o); hi0 = Math.max(hi0, c.o); }
    for (const c of b.cols) { foot = Math.max(foot, c.foot); wet = wet || !!(c.flags & FL.water); lo1 = Math.min(lo1, c.o); hi1 = Math.max(hi1, c.o); }
    if (a.kind === 'arch' && b.kind === 'arch') {
      if (!wayBelow(cell, a, b, foot)) {
        const e0 = archEnds(a, b, -1), e1 = archEnds(a, b, 1);
        r = { kind: 'arch', front: 'blind', lines: [], ring: [[e0[0], e0[1]], [e0[2], e0[3]], [e1[2], e1[3]], [e1[0], e1[1]]] };
        if (a.openLeft !== 255) r.lines.push(e0);
        if (a.openRight !== 255) r.lines.push(e1);
      }
    } else if (a.kind === 'frame' && b.kind === 'frame' && L.rail && !L.agt && !wet && hi0 - lo0 > 2.2 && hi1 - lo1 > 2.2) {
      const top = Math.min(a.y, b.y) - a.depth - Math.max(a.capRoot, b.capRoot) * 0.92;
      if (top - foot > 2.4 && !wayBelow(cell, a, b, foot) && !railBelow(cell, a, b, foot + 3)) {
        const A0 = plan(a, BAY_INSET, lo0), A1 = plan(a, BAY_INSET, hi0), B0 = plan(b, -BAY_INSET, lo1), B1 = plan(b, -BAY_INSET, hi1);
        r = { kind: 'frame', front: L.old ? 'blind' : 'fence', foot, top: L.old ? top : Math.min(top, foot + FENCE_UP), ring: [A0, B0, B1, A1], lines: [[A0[0], A0[1], B0[0], B0[1], B1[0], B1[1], A1[0], A1[1], A0[0], A0[1]]] };
      }
    }
  }
  // … a car park or a bicycle park that the map has in the room: no wall, the bay is the park (bicycles stand behind a fence)
  if (r) {
    const pk = parkIn(cell, r.ring);
    if (pk) { (S.parked || (S.parked = new Map())).set(i, pk); if (pk.what === 'bicycle' && r.kind === 'frame') { r.front = 'fence'; r.top = Math.min(r.top, r.foot + FENCE_UP); } else r = null; }
  }
  // … and none where the middle of a way of the map runs through it without crossing the line of the viaduct: a street along the
  // viaduct that the map has under its edge (中央線 at 高円寺), or between its rows of columns (江戸通り under 東北新幹線 north of 東京駅)
  if (r && wayThrough(cell, r.ring)) { r = null; (S.through || (S.through = new Set())).add(i); }
  // a room is closed only where all of it lies in this cell: its lines stop walkers by the list of the cell they are in, and what passes
  // below it is known from the ways of this cell alone (a bay across the edge of a cell stays open: one in some 250 m of viaduct)
  if (r) for (const p of r.ring) if (!(p[0] > cell.x0 + 0.6 && p[0] < cell.x1 - 0.6 && p[1] > cell.z0 + 0.6 && p[1] < cell.z1 - 0.6)) { r = null; break; }
  S.shut.set(i, r);
  return r;
}
// the car park, bicycle park or motorcycle park that the map has at a point inside the ring (or within a metre of it): { what, name }
const PARKS = { parking: 'car', bicycle_parking: 'bicycle', motorcycle_parking: 'motorcycle' };
// (the point of the map lies in the room or within 1 m of it; within 3.5 m when its name says that the park lies under the viaduct)
const PARK_UNDER = /高架下|ガード下/;
function parkIn(cell, ring) {
  const P = cell.pois;
  if (!P || !P.length) return null;
  const flat = [];
  let x0 = 1e9, z0 = 1e9, x1 = -1e9, z1 = -1e9;
  for (const p of ring) { flat.push(p[0], p[1]); if (p[0] < x0) x0 = p[0]; if (p[0] > x1) x1 = p[0]; if (p[1] < z0) z0 = p[1]; if (p[1] > z1) z1 = p[1]; }
  for (const q of P) {
    const what = PARKS[q.sub] || PARKS[q.cls];
    const reach = q.name && PARK_UNDER.test(q.name) ? 3.5 : 1;
    if (!what || q.x < x0 - reach || q.x > x1 + reach || q.z < z0 - reach || q.z > z1 + reach) continue;
    let near = pointInRing(flat, q.x, q.z);
    for (let k = 0, n = ring.length; k < n && !near; k++) { const a = ring[k], b = ring[(k + 1) % n], ex = b[0] - a[0], ez = b[1] - a[1], t = Math.max(0, Math.min(1, ((q.x - a[0]) * ex + (q.z - a[1]) * ez) / (ex * ex + ez * ez || 1))); near = Math.hypot(q.x - a[0] - ex * t, q.z - a[1] - ez * t) < reach; }
    if (near) return { what, name: q.name || '' };
  }
  return null;
}
// does the middle line of a way of the cell lie in the ring, or pass it closer than a walker on that line needs (his body 0.35 m and
// the reach of a line 0.12 m)?
const WAY_FREE = 0.6;
function wayThrough(cell, ring) {
  const W = cell.spans.ways || (cell.spans.ways = groundWays(cell)), n = ring.length, flat = [];
  let x0 = 1e9, z0 = 1e9, x1 = -1e9, z1 = -1e9;
  for (const p of ring) { flat.push(p[0], p[1]); if (p[0] < x0) x0 = p[0]; if (p[0] > x1) x1 = p[0]; if (p[1] < z0) z0 = p[1]; if (p[1] > z1) z1 = p[1]; }
  x0 -= WAY_FREE; z0 -= WAY_FREE; x1 += WAY_FREE; z1 += WAY_FREE;
  const far = (px, pz, ax, az, bx, bz) => { const ex = bx - ax, ez = bz - az, t = Math.max(0, Math.min(1, ((px - ax) * ex + (pz - az) * ez) / (ex * ex + ez * ez || 1))); return Math.hypot(px - ax - ex * t, pz - az - ez * t); };
  for (let i = 0; i < W.length; i += 5) {
    const ax = W[i], az = W[i + 1], bx = W[i + 2], bz = W[i + 3];
    if (ax > x1 && bx > x1 || ax < x0 && bx < x0 || az > z1 && bz > z1 || az < z0 && bz < z0) continue;
    if (pointInRing(flat, ax, az) || pointInRing(flat, bx, bz)) return true;
    for (let k = 0; k < n; k++) {
      const p = ring[k], q = ring[(k + 1) % n], cx = p[0], cz = p[1], dx = q[0], dz = q[1];
      const s1 = (bx - ax) * (cz - az) - (bz - az) * (cx - ax), s2 = (bx - ax) * (dz - az) - (bz - az) * (dx - ax), s3 = (dx - cx) * (az - cz) - (dz - cz) * (ax - cx), s4 = (dx - cx) * (bz - cz) - (dz - cz) * (bx - cx);
      if (s1 * s2 < 0 && s3 * s4 < 0) return true;        // (they cross)
      if (Math.min(far(cx, cz, ax, az, bx, bz), far(dx, dz, ax, az, bx, bz), far(ax, az, cx, cz, dx, dz), far(bx, bz, cx, cz, dx, dz)) < WAY_FREE) return true;
    }
  }
  return false;
}
// does a track on the ground (or one that lies lower than y) pass below the span a → b?
function railBelow(cell, a, b, y) {
  const hw = Math.max(a.width, b.width) / 2 + 2, ux = b.x - a.x, uz = b.z - a.z, l = Math.hypot(ux, uz) || 1, tx = ux / l, tz = uz / l;
  for (const rd of cell.roads) {
    if (rd.cls !== 'rail' && rd.cls !== 'transit') continue;
    if (rd.tunnel) continue;
    const p = rd.pts, ey = rd.ey;
    for (let i = 0; i + 3 < p.length; i += 2) {
      if (ey && Math.min(ey[i >> 1], ey[(i >> 1) + 1]) > y) continue;
      const s0 = (p[i] - a.x) * tx + (p[i + 1] - a.z) * tz, o0 = -(p[i] - a.x) * tz + (p[i + 1] - a.z) * tx, s1 = (p[i + 2] - a.x) * tx + (p[i + 3] - a.z) * tz, o1 = -(p[i + 2] - a.x) * tz + (p[i + 3] - a.z) * tx;
      if (Math.max(s0, s1) < -2 || Math.min(s0, s1) > l + 2 || Math.max(o0, o1) < -hw || Math.min(o0, o1) > hw) continue;
      return true;
    }
  }
  return false;
}
// the walls of a closed bay under a rigid frame: each bay of its own tone (the fronts of what is in them: roadmap 7)
const BAY_PAINT = [0xc9c2ae, 0x9da1a0, 0xa9b5a6, 0xbdb8a6, 0xd4d3cc, 0x7f8a94, 0xc4c0b2, 0x8f9488];
function shutFrame(pen, det, r, L, cell) {
  const Q = r.ring, n = Q.length, h = hashN(Q[0][0], Q[0][1]), blind = r.front === 'blind';
  let cx = 0, cz = 0;
  for (const q of Q) { cx += q[0] / n; cz += q[1] / n; }
  const paint = blind ? tint(GROUND.PAINT, BAY_PAINT[(h >>> 5) % BAY_PAINT.length]) : tint(GROUND.PAINT, [0xc8cbc9, 0xd9d9d2, 0xb4bab8][(h >>> 5) % 3]), base = blind ? Math.min(r.top - 0.3, r.foot + 0.6) : r.foot + 0.12;
  for (let i = 0; i < n; i++) {
    const p = Q[i], q = Q[(i + 1) % n], ex = q[0] - p[0], ez = q[1] - p[1], l = Math.hypot(ex, ez) || 1, mx = (p[0] + q[0]) / 2 - cx, mz = (p[1] + q[1]) / 2 - cz, s = ez * mx - ex * mz < 0 ? -1 : 1, nx = ez / l * s, nz = -ex / l * s;
    pen.ink(C.spConc, L.k * 0.98); const fy = Math.min(r.foot, Math.max(r.foot - DOWN, seatOf(cell, [p, q]))) - 0.4; pen.face([[p[0], fy, p[1]], [q[0], fy, q[1]], [q[0], base, q[1]], [p[0], base, p[1]]], nx, 0, nz);      // the footing
    pen.ink(paint, 1); pen.face([[p[0], base, p[1]], [q[0], base, q[1]], [q[0], r.top, q[1]], [p[0], r.top, p[1]]], nx, 0, nz);
    if (!blind) {                                          // a fence is seen from inside too; its panels meet at a cover strip every 2.4 m
      pen.face([[p[0], base, p[1]], [q[0], base, q[1]], [q[0], r.top, q[1]], [p[0], r.top, p[1]]], -nx, 0, -nz);
      if (det) {
        const g = det(p[0], p[1]), m = Math.max(1, Math.round(l / 2.4)), tx = ex / l * 0.035, tz = ez / l * 0.035;
        g.ink(C.spZinc, 0.85);
        for (let j = 0; j <= m; j++) {
          const u = Math.max(0.035, Math.min(l - 0.035, l * j / m)) / l, x = p[0] + ex * u + nx * 0.015, z = p[1] + ez * u + nz * 0.015;
          g.face([[x - tx, r.foot, z - tz], [x + tx, r.foot, z + tz], [x + tx, r.top + 0.04, z + tz], [x - tx, r.top + 0.04, z - tz]], nx, 0, nz);
        }
      }
    }
  }
}

// Where on one side of a span (s: -1 left, 1 right) people step from a platform into the train across the edge of the deck: no wall there. → the
// eighths of the span, as openLeft of the data has them. Either the platform goes on beyond the edge, or it ends at it and the next deck begins there.
function platformGap(S, a, b, s) {
  const c = S.cell;
  if (!S.halls) S.halls = hallsOf({ x0: c.x0 - 45, z0: c.z0 - 45, x1: c.x1 + 45, z1: c.z1 + 45, tx: c.tx, ty: c.ty, lat: null }, S.P);
  if (!S.halls.length) return 0;
  const m = Math.max(a.width, b.width) + 6, x0 = Math.min(a.x, b.x) - m, x1 = Math.max(a.x, b.x) + m, z0 = Math.min(a.z, b.z) - m, z1 = Math.max(a.z, b.z) + m, H = S.halls.filter((h) => h.x0 < x1 && h.x1 > x0 && h.z0 < z1 && h.z1 > z0);
  if (!H.length) return 0;
  const on = (x, z, y) => H.some((h) => { const dx = h.bx - h.ax, dz = h.bz - h.az, l = Math.hypot(dx, dz) || 1, t = ((x - h.ax) * dx + (z - h.az) * dz) / l; return t > -0.3 && t < l + 0.3 && Math.abs(((x - h.ax) * dz - (z - h.az) * dx) / l) < h.hw + 0.1 && Math.abs(h.ya + (h.yb - h.ya) * t / l - y) < 1.2; });
  let bits = 0;
  for (let i = 0; i < 8; i++) {
    const g = globalThis.TWShapes.mesh.between(a, b, (i + 0.5) / 8), o = g.width / 2, p = at(g, s * (o + 1.2), 0), q = at(g, s * (o - 1.0), 0);
    if (on(p[0], p[2], g.y)) bits |= 1 << i;
    else if (on(q[0], q[2], g.y)) { const r = at(g, s * (o + 1.6), 0), d = S.P.deckAt(r[0], r[2], g.y, 0.8); if (d && !(d.beside > 0.1)) bits |= 1 << i; }
  }
  return bits;
}
// ---- the slab with its edges: side walls, noise barriers, kerbs with railings
// Where a deck comes down to the ground, or lies on a low bank that the elevation data smoothed away, its side goes down into the ground: nobody passes
// below less than DUCK m, one would only look under it. → how far below the line of the deck the side ends at the stations p and q (side s)
const DUCK = 1.7, SOLE = [0, 0];
function sole(cell, p, q, s, slab) {
  SOLE[0] = SOLE[1] = -slab;
  let lo = Infinity, open = false;
  for (let i = 0; i < 4; i++) {
    const f = i / 3, w = p.width / 2 + (q.width - p.width) / 2 * f + 0.1, x = p.x + (q.x - p.x) * f - (p.dz + (q.dz - p.dz) * f) * s * w, z = p.z + (q.z - p.z) * f + (p.dx + (q.dx - p.dx) * f) * s * w;
    const own = inside(cell, x, z), g = own ? cell.lat.heightAt(x, z) : cell.demY(x, z), d = p.y + (q.y - p.y) * f - slab - g;
    if (!(d < DUCK) || (d > 0 && cell.water.some((r) => pointInRing(r, x, z)))) return SOLE;
    if (d > 0.05) open = true;
    lo = Math.min(lo, own ? g : g - BEYOND);
  }
  if (open) { SOLE[0] = Math.min(-slab, lo - 0.3 - p.y); SOLE[1] = Math.min(-slab, lo - 0.3 - q.y); }
  return SOLE;
}
function edges(pen, det, S, a, b, L, Sm) {
  const dk = L.dk, slab = dk.slab || 0.4, k = L.k, between = globalThis.TWShapes.mesh.between, len = Math.hypot(b.x - a.x, b.z - a.z), brick = a.kind === 'arch' && b.kind === 'arch' && a.material === 'brick';
  // top: what shows beside the carriageway or between the tracks
  pen.ink(L.rail && !L.slabTrack ? C.spBallast : C.spTop, L.rail && !L.slabTrack ? 1 : k);
  for (let i = 0; i + 1 < Sm.length; i++) { const p = Sm[i], q = Sm[i + 1]; pen.face([at(p, -p.width / 2, -SINK), at(p, p.width / 2, -SINK), at(q, q.width / 2, -SINK), at(q, -q.width / 2, -SINK)], 0, 1, 0); }
  for (let s = -1; s <= 1; s += 2) {
    const seen = s < 0 ? a.parLeft : a.parRight, gap = (s < 0 ? a.openLeft : a.openRight) | (L.rail ? platformGap(S, a, b, s) : 0), upA = (s < 0 ? a.upLeft : a.upRight) || 0, upB = (s < 0 ? b.upLeft : b.upRight) || 0;
    const railing = L.road && !(seen > 1.25) && L.style !== 0, hgt = railing ? 0.22 : seen || (L.motor ? 0.9 : L.rail ? 1.0 : 1.0), low = Math.min(hgt, L.rail ? 1.15 : 1.0), th = brick ? 0.34 : railing ? 0.4 : 0.22;
    const face = (Q, joinA, joinB) => {
      for (let i = 0; i + 1 < Q.length; i++) {
        const p = Q[i], q = Q[i + 1], hp = p.width / 2, hq = q.width / 2, o = (g, h, d, y) => at(g, s * (h - d), y), up = (g) => upA + (upB - upA) * g.u;
        const nx = -p.dz * s, nz = p.dx * s, yp = up(p) + low, yq = up(q) + low;
        pen.ink(brick ? C.spBrick : C.spConc, k * (brick ? 1 : 1.03));
        const D = sole(S.cell, p, q, s, slab); pen.face([o(p, hp, 0, D[0]), o(q, hq, 0, D[1]), o(q, hq, 0, yq), o(p, hp, 0, yp)], nx, 0, nz);                       // outside: the edge of the slab and the wall on it
        pen.face([o(p, hp, th, -SINK), o(q, hq, th, -SINK), o(q, hq, th, yq), o(p, hp, th, yp)], -nx, 0, -nz);                   // towards the way
        if (hgt <= low + 0.01 || railing) { pen.ink(brick ? C.spStone : C.spConc, k * 1.08); pen.face([o(p, hp, 0, yp), o(q, hq, 0, yq), o(q, hq, th, yq), o(p, hp, th, yp)], 0, 1, 0); }
        if (hgt > low + 0.01 && !railing) {                    // a noise barrier on the wall: panels, the upper part clear on some lines
          const h1 = hgt, clear = L.wall === 1 && h1 > 2.4 ? Math.min(1.0, h1 - low - 0.6) : 0, y1p = up(p) + h1 - clear, y1q = up(q) + h1 - clear;
          pen.ink(tint(GROUND.PAINT, L.wall === 2 ? 0xb9b5a6 : 0xa9b0ad), 1);
          pen.face([o(p, hp, 0.04, yp), o(q, hq, 0.04, yq), o(q, hq, 0.04, y1q), o(p, hp, 0.04, y1p)], nx, 0, nz);
          pen.face([o(p, hp, 0.16, yp), o(q, hq, 0.16, yq), o(q, hq, 0.16, y1q), o(p, hp, 0.16, y1p)], -nx, 0, -nz);
          if (clear) { pen.ink(C.spGlass, 1); pen.both([o(p, hp, 0.1, y1p), o(q, hq, 0.1, y1q), o(q, hq, 0.1, y1q + clear), o(p, hp, 0.1, y1p + clear)], nx, 0, nz); }
          pen.ink(C.spConc, k * 1.08); pen.face([o(p, hp, 0, yp), o(q, hq, 0, yq), o(q, hq, th, yq), o(p, hp, th, yp)], 0, 1, 0);
          if (det) { const g = det(p.x, p.z), m = Math.max(1, Math.round((q.s - p.s) / 4)); g.ink(C.spZinc, 0.9); for (let j = 0; j < m; j++) { const f = j / m, x = p.x + (q.x - p.x) * f, z = p.z + (q.z - p.z) * f, hw = hp + (hq - hp) * f, c = [x - p.dz * s * (hw - 0.1), 0, z + p.dx * s * (hw - 0.1)], y = p.y + (q.y - p.y) * f + (p.tilt || 0) * s * hw; g.bar([c[0], y + low, c[2]], [c[0], y + h1, c[2]], 0.14, 0.16, 1); } }
        }
        if (railing) {                                         // kerb with a railing: its top rail is seen from afar, posts and bars from near by
          const H = dk.rail || 1.1, c0 = o(p, hp, th / 2, yp + H - 0.22), c1 = o(q, hq, th / 2, yq + H - 0.22);
          pen.ink(L.railC, 1); pen.bar([c0[0], c0[1] + 0.03, c0[2]], [c1[0], c1[1] + 0.03, c1[2]], 0.07, 0.07, 7);
          if (det) railingBars(det(p.x, p.z), L, o(p, hp, th / 2, yp), o(q, hq, th / 2, yq), H - 0.22);
        }
      }
      for (const [g, d, on] of [[Q[0], -1, joinA], [Q[Q.length - 1], 1, joinB]]) if (on) { const h = g.width / 2, y = upA + (upB - upA) * g.u + low; pen.ink(brick ? C.spBrick : C.spConc, k); pen.face([at(g, s * h, -SINK), at(g, s * (h - th), -SINK), at(g, s * (h - th), y), at(g, s * h, y)], g.dx * d, 0, g.dz * d); }
    };
    if (!gap) { face(Sm, false, false); continue; }
    // the edge of the slab stays where the wall is open (another deck, a stair or a lift joins there)
    for (let i = 0; i < 8;) {
      let j = i;
      const open = gap >> i & 1;
      while (j < 8 && (gap >> j & 1) === open) j++;
      const u0 = i / 8, u1 = j / 8, n = Math.max(1, Math.ceil(len * (u1 - u0) / 14)), Q = [];
      for (let q = 0; q <= n; q++) { const u = u0 + (u1 - u0) * q / n, g = between(a, b, u); g.u = u; g.s = len * u; Q.push(g); }
      if (open) { pen.ink(C.spConc, k); for (let q = 0; q < n; q++) { const p = Q[q], r = Q[q + 1], D = sole(S.cell, p, r, s, slab); pen.face([at(p, s * p.width / 2, D[0]), at(r, s * r.width / 2, D[1]), at(r, s * r.width / 2, -SINK), at(p, s * p.width / 2, -SINK)], -p.dz * s, 0, p.dx * s); } }
      else face(Q, u0 > 0, u1 < 1);
      i = j;
    }
  }
}
// posts and bars of a railing between two points of the kerb top (four kinds: they differ from bridge to bridge)
function railingBars(g, L, p, q, H) {
  const l = Math.hypot(q[0] - p[0], q[2] - p[2]), n = Math.max(1, Math.round(l / 2)), dx = (q[0] - p[0]) / (l || 1), dz = (q[2] - p[2]) / (l || 1);
  const P = (f, y) => [p[0] + (q[0] - p[0]) * f, p[1] + (q[1] - p[1]) * f + y, p[2] + (q[2] - p[2]) * f];
  g.ink(L.railC, 0.92);
  for (let i = 0; i <= n; i++) { const a = P(i / n, 0), b = P(i / n, H); g.prism([[a[0] - 0.04, a[2] - 0.04], [a[0] + 0.04, a[2] - 0.04], [a[0] + 0.04, a[2] + 0.04], [a[0] - 0.04, a[2] + 0.04]], a[1], b[1], false); }
  if (L.style === 1) { const m = Math.max(2, Math.round(l / 0.5)); for (let i = 1; i < m; i++) { if (i * n % m === 0) continue; const a = P(i / m, 0.1), b = P(i / m, H - 0.05); g.both([[a[0] - dx * 0.02, a[1], a[2] - dz * 0.02], [a[0] + dx * 0.02, a[1], a[2] + dz * 0.02], [b[0] + dx * 0.02, b[1], b[2] + dz * 0.02], [b[0] - dx * 0.02, b[1], b[2] - dz * 0.02]], -dz, 0, dx); } g.bar(P(0, 0.1), P(1, 0.1), 0.04, 0.04, 5); }
  else if (L.style === 2) for (const y of [0.3, 0.6]) g.bar(P(0, y * H / 0.9), P(1, y * H / 0.9), 0.05, 0.05, 7);
  else { g.bar(P(0, H * 0.45), P(1, H * 0.45), 0.03, 0.3, 1); }                                       // a guard beam on the posts
}

// ---- spans by type
function frameSpan(pen, S, a, b, L, Sm) {
  const slab = L.dk.slab || 0.4, top = -a.depth + 0.02, bot = top - a.capRoot * 0.92, k = L.k;
  pen.ink(C.spSoffit, k);
  sweep(pen, Sm, (g) => { const v = Math.max(0.3, g.width / 2 - 0.6); return [[-v, -slab], [-v, top], [v, top], [v, -slab]]; }, 8, false);
  for (const s of [-1, 1]) for (let i = 0; i + 1 < Sm.length; i++) { const p = Sm[i], q = Sm[i + 1], f = (g) => s * Math.max(0.3, g.width / 2 - 0.6); pen.face([at(p, f(p), -slab), at(q, f(q), -slab), at(q, s * q.width / 2, -slab), at(p, s * p.width / 2, -slab)], 0, -1, 0); }
  pen.ink(C.spConc, k * 0.97);
  for (const c of a.cols) {                              // beams along the rows of columns
    let o = null, bd = 3;
    for (const e of b.cols) if (Math.abs(e.o - c.o) < bd) { bd = Math.abs(e.o - c.o); o = e.o; }
    if (o === null) continue;
    const A = plan(a, 0, c.o), B = plan(b, 0, o), y0 = a.y + (a.tilt || 0) * c.o + (top + bot) / 2, y1 = b.y + (b.tilt || 0) * o + (top + bot) / 2;
    pen.bar([A[0], y0, A[1]], [B[0], y1, B[1]], Math.min(0.7, c.b * 0.8), top - bot, 3);
  }
}
function archSpan(pen, det, S, a, b, L, cell, i) {
  const between = globalThis.TWShapes.mesh.between, len = Math.hypot(b.x - a.x, b.z - a.z), ca = a.cols[0], cb = b.cols[0], u0 = ca.a / 2 / len, u1 = 1 - cb.a / 2 / len, slab = L.dk.slab || 0.4;
  const foot = Math.max(ca.foot, cb.foot), top = Math.min(a.y, b.y) - a.depth, rise = Math.min((u1 - u0) * len / 2, Math.max(0.8, top - foot - 2.0)), ys = top - 0.45 - rise, n = 6, K = [], k = L.k, mid = between(a, b, 0.5);
  const side = (g, u) => [(ca.o - ca.b / 2) * (1 - u) + (cb.o - cb.b / 2) * u, (ca.o + ca.b / 2) * (1 - u) + (cb.o + cb.b / 2) * u];
  for (let i = 0; i <= n; i++) { const f = Math.PI * i / n, u = u0 + (u1 - u0) * (0.5 - 0.5 * Math.cos(f)), g = between(a, b, u); g.u = u; K.push([g, ys + rise * Math.sin(f), side(g, u), i ? K[i - 1][3] + Math.hypot((u - K[i - 1][0].u) * len, ys + rise * Math.sin(f) - K[i - 1][1]) : 0]); }
  const vaultC = tint(ALIGNED + GROUND.BRICK, 0x8a4c3b), BP = 3.2;
  const openL = a.openLeft === 255, openR = a.openRight === 255, way = !shutOf(S, cell, i, a, b, L);
  for (let i = 0; i < n; i++) {
    const [p, y0, [pl, pr]] = K[i], [q, y1, [ql, qr]] = K[i + 1], A = at(p, pl, 0), B = at(q, ql, 0), D = at(q, qr, 0), E = at(p, pr, 0);
    pen.ink(vaultC, k * 0.82);                              // the vault: its courses run through the viaduct and follow the curve
    pen.face([[A[0], y0, A[2]], [B[0], y1, B[2]], [D[0], y1, D[2]], [E[0], y0, E[2]]], mid.x - (p.x + q.x) / 2, ys - (y0 + y1) / 2 - 0.01, mid.z - (p.z + q.z) / 2, [pl / BP, K[i][3] / BP, ql / BP, K[i + 1][3] / BP, qr / BP, K[i + 1][3] / BP, pr / BP, K[i][3] / BP]);
    pen.ink(C.spBrick, k);                                  // the faces above it, up to the edge of the deck (none where the next viaduct stands against it)
    const ta = p.y - slab, tb = q.y - slab;
    if (!openL) pen.face([[A[0], y0, A[2]], [B[0], y1, B[2]], [B[0], tb, B[2]], [A[0], ta, A[2]]], p.dz, 0, -p.dx);
    if (!openR) pen.face([[E[0], y0, E[2]], [D[0], y1, D[2]], [D[0], tb, D[2]], [E[0], ta, E[2]]], -p.dz, 0, p.dx);
    if (det) {                                              // the ring of the arch, proud of the face
      const g = det(p.x, p.z); g.ink(C.spBrick, k * 1.22);
      for (const [on, s, P0, P1] of [[!openL, -1, A, B], [!openR, 1, E, D]]) if (on) { const ox = -p.dz * s * 0.05, oz = p.dx * s * 0.05; g.face([[P0[0] + ox, y0, P0[2] + oz], [P1[0] + ox, y1, P1[2] + oz], [P1[0] + ox, y1 + 0.5, P1[2] + oz], [P0[0] + ox, y0 + 0.5, P0[2] + oz]], -p.dz * s, 0, p.dx * s); }
    }
  }
  // what is under the arch: open where a way passes, else a front set back from the face (the shops of the viaducts belong there)
  const room = { kind: 'arch', x: mid.x, z: mid.z, dx: mid.dx, dz: mid.dz, clear: (u1 - u0) * len, depth: (ca.b + cb.b) / 2, y0: foot, y1: ys + rise, spring: ys, state: way ? 'open' : 'closed', line: L.name, cls: L.dk.cls, sides: (openL ? 0 : 1) | (openR ? 0 : 2) };
  const pk = S.parked && S.parked.get(i);
  if (pk) { room.state = 'parked'; room.what = pk.what; room.name = pk.name; }
  S.under.push(room);
  if (way) return;
  for (const [on, s] of [[!openL, -1], [!openR, 1]]) if (on) {
    const P = [], inset = FRONT_INSET;
    for (let i = 0; i <= n; i++) { const [g, y, sd] = K[i], o = (s < 0 ? sd[0] + inset : sd[1] - inset), p = at(g, o, 0); P.push([p[0], y, p[2]]); }
    const g0 = K[0][0], g1 = K[n][0], o0 = s < 0 ? K[0][2][0] + inset : K[0][2][1] - inset, o1 = s < 0 ? K[n][2][0] + inset : K[n][2][1] - inset, f0 = at(g0, o0, 0), f1 = at(g1, o1, 0);
    pen.ink(tint(GROUND.FORM, [0x8f8a80, 0x7d7f7c, 0x9a958a, 0x6f6b64][(hashN(mid.x, mid.z) >>> 3) % 4]), 1);
    const fy = Math.min(foot, Math.max(foot - DOWN, seatOf(cell, [[f0[0], f0[2]], [f1[0], f1[2]]]))) - 0.4;
    pen.face([[f1[0], fy, f1[2]], [f0[0], fy, f0[2]]].concat(P), -mid.dz * s, 0, mid.dx * s);
  }
}
// does a way of the cell pass on the ground below the span a → b (so that the room under it has to stay open)?
function wayBelow(cell, a, b, foot) {
  const W = cell.spans.ways || (cell.spans.ways = groundWays(cell)), ax = a.x, az = a.z, bx = b.x, bz = b.z, hw = Math.max(a.width, b.width) / 2;
  const x0 = Math.min(ax, bx) - hw, x1 = Math.max(ax, bx) + hw, z0 = Math.min(az, bz) - hw, z1 = Math.max(az, bz) + hw, ux = bx - ax, uz = bz - az, l = Math.hypot(ux, uz) || 1, tx = ux / l, tz = uz / l;
  for (let i = 0; i < W.length; i += 5) {
    if (W[i] > x1 && W[i + 2] > x1 || W[i] < x0 && W[i + 2] < x0 || W[i + 1] > z1 && W[i + 3] > z1 || W[i + 1] < z0 && W[i + 3] < z0) continue;
    // both ends in the frame of the span: along, across
    const s0 = (W[i] - ax) * tx + (W[i + 1] - az) * tz, o0 = -(W[i] - ax) * tz + (W[i + 1] - az) * tx, s1 = (W[i + 2] - ax) * tx + (W[i + 3] - az) * tz, o1 = -(W[i + 2] - ax) * tz + (W[i + 3] - az) * tx, r = W[i + 4];
    if (Math.max(s0, s1) < 1 - r || Math.min(s0, s1) > l - 1 + r) continue;
    if (o0 * o1 <= 0 || Math.min(Math.abs(o0), Math.abs(o1)) < hw * 0.6) { const t = Math.abs(o0 - o1) > 1e-6 ? o0 / (o0 - o1) : 0.5, s = s0 + (s1 - s0) * Math.max(0, Math.min(1, t)); if (s > 0.6 - r && s < l - 0.6 + r) return true; }
  }
  return false;
}
/**
 * The rooms under the viaducts of a cell, for whoever fills them (roadmap 7: shops, stores, parking, fences). To be asked in the cell
 * builder after buildSpans() (cell.spans stays there: js/cellpack.js does not send it). One record for every span of a railway, a road
 * or an expressway that starts in the cell and has 2.2 m of room below it:
 *   { kind: 'arch' | 'frame' | 'girder', x, z (its middle), dx, dz (along the line), clear (m between its supports), depth (m through
 *     the viaduct), y0 (the ground), y1 (the underside; the crown of an arch), state, line (name), cls, sides (bit 1 left, 2 right: free faces) }
 * state: 'open'   a way of the map passes below, across or along: it has to stay free
 *        'closed' a brick arch with the blind front that archSpan() drew 0.45 m behind its face: the front is replaced there;
 *                 or the bay of a rigid frame of an old line, walled up to its beams (ring: the four corners of the walls)
 *        'fenced' the bay of a rigid frame with a panel fence of 1.9 m round it (ring)
 *        'parked' the map has a car park, a bicycle park or a motorcycle park at a point in it (what: 'car' | 'bicycle' | 'motorcycle',
 *                 name): open, but a bicycle park in a rigid frame stands behind the panel fence (ring)
 *        'water'  it stands in a river
 *        'free'   nothing stands there
 */
export function roomsBelow(cell) {
  const S = cell.spans, out = [];
  if (!S) return out;
  for (const r of S.under) out.push(r);
  const T = S.T, FL = F();
  for (const i of S.bents) {
    const d = S.deckOf[i];
    if (d < 0) continue;
    const L = lookOf(S, d);
    if (L.dk.cls === 'foot' || L.mono) continue;
    const a = S.bent(i), j = T.next(i), b = j >= 0 ? S.bent(j) : null;
    if (!b || !a.cols.length || !b.cols.length || (a.flags & FL.sup)) continue;
    const len = Math.hypot(b.x - a.x, b.z - a.z);
    if (len <= 0.3 || len >= 330 || (a.kind === 'arch' && b.kind === 'arch' && len < 17)) continue;      // (arches: in S.under already)
    let foot = -1e9, ta = 0, tb = 0, wet = false;
    for (const c of a.cols) { foot = Math.max(foot, c.foot); ta = Math.max(ta, c.a); wet = wet || !!(c.flags & FL.water); }
    for (const c of b.cols) { foot = Math.max(foot, c.foot); tb = Math.max(tb, c.a); wet = wet || !!(c.flags & FL.water); }
    const y1 = Math.min(a.y, b.y) - a.depth, clear = len - (ta + tb) / 2;
    if (y1 - foot < 2.2 || clear < 1) continue;
    const sh = shutOf(S, cell, i, a, b, L), hw = Math.min(a.width, b.width) / 2;
    const pk = wet ? null : (S.parked && S.parked.get(i)) || (sh ? null : parkIn(cell, [plan(a, 0, -hw), plan(b, 0, -hw), plan(b, 0, hw), plan(a, 0, hw)]));
    const room = { kind: a.kind === 'frame' && b.kind === 'frame' && len < 17 ? 'frame' : 'girder', x: (a.x + b.x) / 2, z: (a.z + b.z) / 2, dx: (b.x - a.x) / len, dz: (b.z - a.z) / len, clear,
      depth: Math.min(a.width, b.width), y0: foot, y1, state: wet ? 'water' : pk ? 'parked' : sh ? (sh.front === 'blind' ? 'closed' : 'fenced') : wayBelow(cell, a, b, foot) || (S.through && S.through.has(i)) ? 'open' : 'free', ring: sh ? sh.ring : null, line: L.name, cls: L.dk.cls, sides: 3 };
    if (pk) { room.what = pk.what; room.name = pk.name; }
    out.push(room);
  }
  S.B = null; S.ways = null; S.lanes = null; S.lines = null;
  return out;
}
// the carriageways on the ground, [ax, az, bx, bz, half width]×n: where no column may stand that the data only assumes
function carriageways(cell) {
  const out = [];
  for (const rd of cell.roads) {
    if (rd.tunnel || rd.cls === 'rail' || rd.cls === 'transit' || rd.cls === 'path' || !(rd.width > 0)) continue;
    const add = (p) => { for (let i = 0; i + 3 < p.length; i += 2) out.push(p[i], p[i + 1], p[i + 2], p[i + 3], rd.width / 2); };
    if (rd.parts) { for (const q of rd.parts) if (!q.ey) add(q.pts); } else if (!rd.ey) add(rd.pts);
  }
  return out;
}
// the lines along which the streets on the ground are walked and driven, with the room beside them: 0 where the traffic goes one way
// (the line lies in a lane), else half the width of the street
function centreLines(cell) {
  const out = [];
  for (const rd of cell.roads) {
    if (rd.tunnel || rd.cls === 'rail' || rd.cls === 'transit' || rd.cls === 'path' || !(rd.width > 0)) continue;
    const add = (p) => { for (let i = 0; i + 3 < p.length; i += 2) out.push(p[i], p[i + 1], p[i + 2], p[i + 3], rd.oneway ? 0 : rd.width / 2); };
    if (rd.parts) { for (const q of rd.parts) if (!q.ey) add(q.pts); } else if (!rd.ey) add(rd.pts);
  }
  // (and stairs and passages into the ground: a column in the middle of one closes it)
  for (const d of cell.decks) if (d.pts && !d.ring && !d.rail && !d.motor && !d.lid && (d.under || d.low)) for (let i = 0, p = d.pts; i + 3 < p.length; i += 2) out.push(p[i], p[i + 1], p[i + 2], p[i + 3], 0);
  return out;
}
function groundWays(cell) {
  const out = [];
  for (const rd of cell.roads) {
    // (a piece that dips below the viaduct, or passes through its body, counts as one on the ground does; one raised on a deck passes above)
    if (rd.tunnel || rd.cls === 'rail' || rd.cls === 'transit') continue;
    const add = (p, w) => { for (let i = 0; i + 3 < p.length; i += 2) out.push(p[i], p[i + 1], p[i + 2], p[i + 3], w); };
    if (rd.parts) { for (const q of rd.parts) if (!q.ey || q.lowPart) add(q.pts, (rd.width || 3) / 2 + (rd.sidewalk || 0)); } else if (!rd.ey) add(rd.pts, (rd.width || 3) / 2 + (rd.sidewalk || 0));
  }
  return out;
}
function girderSpan(pen, det, S, a, b, L, Sm) {
  const FL = F(), dk = L.dk, slab = dk.slab || 0.4, depth = a.depth, W = Math.min(a.width, b.width), k = L.k, steel = !!(a.flags & FL.steel || dk.steel), dp = Math.max(0.12, depth - slab), top = -slab + 0.02;
  const v0 = L.band + 0.012, v1 = L.band + 0.488, vf = L.band + 0.47;
  if (a.flags & FL.through) {                             // side girders that stand above the deck, the floor between them
    pen.ink(L.steel, 1);
    for (const s of [-1, 1]) sweep(pen, Sm, (g) => { const o = s * (g.width / 2 - 0.25); return [[o - 0.2, 1.3, v0], [o + 0.2, 1.3, v0], [o + 0.2, -depth, v1], [o - 0.2, -depth, v1]]; }, 0, true);
    pen.ink(C.spSoffit, k * 0.9); sweep(pen, Sm, (g) => [[-g.width / 2 + 0.3, -depth + 0.15], [g.width / 2 - 0.3, -depth + 0.15], [g.width / 2 - 0.3, -depth + 0.4], [-g.width / 2 + 0.3, -depth + 0.4]], 14, false);
    return;
  }
  // the underside of the slab between and beside the girders
  pen.ink(C.spSoffit, k); sweep(pen, Sm, (g) => [[-g.width / 2, -slab], [g.width / 2, -slab], [g.width / 2, 0], [-g.width / 2, 0]], 14, false);
  if (steel && W > 7) {                                   // steel boxes
    const n = Math.max(1, Math.min(4, Math.round(W / 7))), bw = Math.min(3.2, W / n * 0.5);
    pen.ink(L.steel, 1);
    for (let i = 0; i < n; i++) sweep(pen, Sm, (g) => { const o = n === 1 ? 0 : (g.width - bw - 2.4) * (i / (n - 1) - 0.5); return [[o - bw / 2, top, v0], [o - bw / 2 + 0.15, top - dp, v1], [o + bw / 2 - 0.15, top - dp, v1], [o + bw / 2, top, v0]]; }, 8, true);
    if (det && n > 1 && Sm.length === 2) crossFrames(det, Sm, L, (g, i) => (g.width - bw - 2.4) * (i / (n - 1) - 0.5), n, bw / 2, top, dp);
    return;
  }
  if (steel) {                                            // plate girders: two under a track or a narrow road, more under a wide one
    const n = Math.max(2, Math.min(5, Math.round(W / 2.6)));
    pen.ink(L.steel, 1);
    for (let i = 0; i < n; i++) sweep(pen, Sm, (g) => { const e = Math.max(0.3, g.width / 2 - 0.7), o = -e + 2 * e * i / (n - 1); return [[o - 0.02, top, v0], [o - 0.02, top - dp, v1], [o - 0.2, top - dp, vf], [o - 0.2, top - dp - 0.04, v1], [o + 0.2, top - dp - 0.04, v1], [o + 0.2, top - dp, vf], [o + 0.02, top - dp, v1], [o + 0.02, top, v0]]; }, 128 | 2 | 32 | 4 | 16, true);
    if (det && Sm.length === 2) crossFrames(det, Sm, L, (g, i) => { const e = Math.max(0.3, g.width / 2 - 0.7); return -e + 2 * e * i / (n - 1); }, n, 0.02, top, dp);
    return;
  }
  // concrete girders with slanting webs
  const n = W < 3.6 ? 1 : Math.max(1, Math.min(4, Math.round(W / 6.5))), bw = Math.min(3.4, W / n * 0.55), t = bw * 0.12;
  pen.ink(C.spConc, k * 0.95);
  for (let i = 0; i < n; i++) sweep(pen, Sm, (g) => { const e = Math.max(0, g.width / 2 - bw / 2 - 1.1), o = n === 1 ? 0 : -e + 2 * e * i / (n - 1); return [[o - bw / 2, top], [o - bw / 2 + t, top - dp], [o + bw / 2 - t, top - dp], [o + bw / 2, top]]; }, 8, false);
}
// cross frames between steel girders, every 5 m or so (from near by)
function crossFrames(det, Sm, L, off, n, half, top, dp) {
  const p = Sm[0], q = Sm[1], len = q.s - p.s, m = Math.max(1, Math.round(len / 5.5));
  for (let j = 1; j < m; j++) {
    const f = j / m, g = { x: p.x + (q.x - p.x) * f, z: p.z + (q.z - p.z) * f, dx: p.dx, dz: p.dz, y: p.y + (q.y - p.y) * f, tilt: p.tilt, width: p.width + (q.width - p.width) * f }, pen = det(g.x, g.z);
    pen.ink(tint(GROUND.PAINT, hexOf(L.dk.color)), 0.86);
    for (let i = 0; i + 1 < n; i++) { const o0 = off(g, i) + half, o1 = off(g, i + 1) - half; if (o1 - o0 < 0.3) continue; pen.bar(at(g, o0, top - dp * 0.55), at(g, o1, top - dp * 0.55), 0.12, dp * 0.5, 1); }
  }
}
function monoSpan(pen, det, S, a, b, L, Sm) {
  const depth = a.depth || 1.5, W = Math.min(a.width, b.width), k = L.k;
  for (const o of W > 6 ? [-1.85, 1.85] : [0]) {
    pen.ink(C.spConc, k * 1.04); sweep(pen, Sm, () => [[o - 0.4, 0], [o + 0.4, 0], [o + 0.4, -depth], [o - 0.4, -depth]], 0, false);
    if (det) { const g = det(a.x, a.z); g.ink(C.spDark, 1); for (const s of [-1, 1]) for (let i = 0; i + 1 < Sm.length; i++) g.bar(at(Sm[i], o + s * 0.43, -depth * 0.45), at(Sm[i + 1], o + s * 0.43, -depth * 0.45), 0.05, 0.12, 1); }   // power rails on the sides of the beam
  }
}

// ---- from near by: masts and wires of railways, lamps of expressways, joints
function overhead(det, S, a, b, L, Sm, i) {
  const len = Sm[Sm.length - 1].s, W = Math.min(a.width, b.width), FL = F();
  if (L.wires && W > 3.2) {
    const nt = Math.max(1, Math.round((W - 1.6) / 4.1)), sp = Math.min(4.1, (W - 2) / Math.max(1, nt)), g = det(a.x, a.z);
    g.ink(C.spWire, 1);
    for (let t = 0; t < nt; t++) { const o = (t - (nt - 1) / 2) * sp; for (let q = 0; q + 1 < Sm.length; q++) { g.both([at(Sm[q], o, 5.1), at(Sm[q + 1], o, 5.1), at(Sm[q + 1], o, 5.118), at(Sm[q], o, 5.118)], -Sm[q].dz, 0, Sm[q].dx); g.both([at(Sm[q], o, 5.95), at(Sm[q + 1], o, 5.95), at(Sm[q + 1], o, 5.968), at(Sm[q], o, 5.968)], -Sm[q].dz, 0, Sm[q].dx); } }
    // a mast pair with its beam where the supports are about 45 m apart
    if (!(a.flags & FL.end) && a.cols.length && Math.floor((a.x * a.dx + a.z * a.dz) / 45) !== Math.floor((b.x * a.dx + b.z * a.dz) / 45)) {
      const hw = a.width / 2 - 0.45, A = at(a, -hw, 0), B = at(a, hw, 0);
      g.ink(C.spZinc, 0.8); g.bar(A, [A[0], A[1] + 6.6, A[2]], 0.26, 0.26, 1); g.bar(B, [B[0], B[1] + 6.6, B[2]], 0.26, 0.26, 1);
      if (nt > 1 || W > 7) g.bar([A[0], A[1] + 6.3, A[2]], [B[0], B[1] + 6.3, B[2]], 0.2, 0.5, 3);
      else { const E = at(a, -hw + 2.6, 6.0); g.bar([A[0], A[1] + 6.0, A[2]], E, 0.1, 0.1, 3); }
    }
  }
  if (L.motor && !(a.flags & FL.end) && a.cols.length && len > 18) {                      // a lamp on the wall at every support, sides in turn
    const s = i & 1 ? 1 : -1, hw = a.width / 2 - 0.12, A = at(a, s * hw, 0.9), g = det(a.x, a.z), top = [A[0], A[1] + 8, A[2]], E = at(a, s * (hw - 1.8), 9.1);
    g.ink(C.spZinc, 1); g.bar(A, top, 0.16, 0.16, 1); g.bar(top, E, 0.1, 0.1, 3); g.ink(tint(GROUND.PAINT, 0xe9e7da), 1); g.bar(E, at(a, s * (hw - 2.5), 9.05), 0.28, 0.1, 15);
  }
  if ((L.motor || L.road) && !(a.flags & FL.end) && a.cols.length && !L.agt) {                // the joint of the deck over a support
    const g = det(a.x, a.z), hw = a.width / 2 - 0.5, e = (d) => ({ x: a.x + a.dx * d, z: a.z + a.dz * d, dx: a.dx, dz: a.dz, y: a.y, tilt: a.tilt });
    g.ink(C.spDark, 1); g.face([at(e(-0.15), -hw, 0.068), at(e(-0.15), hw, 0.068), at(e(0.15), hw, 0.068), at(e(0.15), -hw, 0.068)], 0, 1, 0);
  }
  if (L.rail && !L.agt && W > 3.2) {                      // the cable troughs with their lids along the walls, where the track walkers go
    const g = det(a.x, a.z);
    g.ink(tint(GROUND.FORM, 0xb6b4ac), 1);
    for (const s of [-1, 1]) if (!(s < 0 ? a.openLeft : a.openRight)) for (let q = 0; q + 1 < Sm.length; q++) {
      const p = Sm[q], r = Sm[q + 1], o = (e, d) => s * (e.width / 2 - d);
      g.face([at(p, o(p, 0.38), 0.15), at(r, o(r, 0.38), 0.15), at(r, o(r, 0.84), 0.15), at(p, o(p, 0.84), 0.15)], 0, 1, 0);
      g.face([at(p, o(p, 0.84), -SINK), at(r, o(r, 0.84), -SINK), at(r, o(r, 0.84), 0.15), at(p, o(p, 0.84), 0.15)], p.dz * s, 0, -p.dx * s);
    }
  }
  if (L.agt) {                                            // guideway: side walls that guide the wheels, power rails on them
    const g = det(a.x, a.z);
    for (const s of [-1, 1]) for (let q = 0; q + 1 < Sm.length; q++) { const p = Sm[q], r = Sm[q + 1]; g.ink(C.spDark, 1); g.bar(at(p, s * (p.width / 2 - 0.5), 0.55), at(r, s * (r.width / 2 - 0.5), 0.55), 0.06, 0.14, 1); g.bar(at(p, s * 0.2, 0.3), at(r, s * 0.2, 0.3), 0.08, 0.08, 5); }
  }
}

// ---- survey models of bridges that the map has no way for: whole bodies, in their true colours
function surveyModel(pen, det, M) {
  for (const p of M.parts) {
    const V = p.position, I = p.index, hex = hexOf(p.color), conc = p.material === 'concrete' || p.material === 'stone' || p.material === 'brick';
    const g = p.role === 'railing' || p.role === 'cable' ? (det ? det(M.x, M.z) : null) : pen;
    if (!g) continue;
    g.ink(tint(p.material === 'brick' ? GROUND.BRICK : conc ? GROUND.FORM : GROUND.PAINT, hex), 1);
    for (let i = 0; i + 2 < I.length; i += 3) {
      const a = I[i] * 3, b = I[i + 1] * 3, c = I[i + 2] * 3, A = [V[a] + M.x, V[a + 1], V[a + 2] + M.z], B = [V[b] + M.x, V[b + 1], V[b + 2] + M.z], D = [V[c] + M.x, V[c + 1], V[c + 2] + M.z];
      const nx = (B[1] - A[1]) * (D[2] - A[2]) - (B[2] - A[2]) * (D[1] - A[1]), ny = (B[2] - A[2]) * (D[0] - A[0]) - (B[0] - A[0]) * (D[2] - A[2]), nz = (B[0] - A[0]) * (D[1] - A[1]) - (B[1] - A[1]) * (D[0] - A[0]);
      g.face([A, B, D], nx, ny, nz);
    }
  }
}

/** Writes the bodies of the cell into ge, and what is only seen from near by into meshes of their own. */
export function* buildSpans(ge, cell) {
  const S = cell.spans;
  if (!S) return;
  const T = S.T, FL = F(), pen = new Pen(ge, cell.ox, cell.oz), gd = new GB(false, 1024), dpen = new Pen(gd, cell.ox, cell.oz), det = () => dpen;
  const v0 = ge.ni;
  let run = 0;
  // the roofs over raised platforms: at the head of the mesh, so that those which a real model holds can be left out (js/structures.js)
  platformRoofs(pen, cell, S);
  const nr = ge.ni - v0;
  if (nr && v0) { const blk = ge.i.slice(v0, ge.ni); ge.i.copyWithin(nr, 0, v0); ge.i.set(blk, 0); }
  for (let i = 2; i < S.roofs.length; i += 6) { S.roofs[i] -= v0; S.roofs[i + 1] -= v0; }
  S.roofEnd = nr;
  yield;
  for (const i of S.bents) {
    const d = S.deckOf[i];
    if (d < 0) continue;
    const L = lookOf(S, d);
    if (L.dk.cls === 'foot') continue;
    const a = S.bent(i), j = T.next(i), b = j >= 0 ? S.bent(j) : null;
    if (!(a.flags & FL.sup)) support(pen, det, S, a, L);
    if (b) {
      const len = Math.hypot(b.x - a.x, b.z - a.z);
      if (len > 0.3 && len < 330) {
        const Sm = samples(a, b);
        S.n.spans++;
        if (L.mono) monoSpan(pen, det, S, a, b, L, Sm);
        else {
          edges(pen, det, S, a, b, L, Sm);
          if (a.flags & FL.sup) { pen.ink(C.spSoffit, L.k); sweep(pen, Sm, (g) => [[-g.width / 2, -(L.dk.slab || 0.4)], [g.width / 2, -(L.dk.slab || 0.4)], [g.width / 2, 0], [-g.width / 2, 0]], 14, false); }
          else if (a.kind === 'arch' && b.kind === 'arch' && len < 17 && a.cols.length && b.cols.length) archSpan(pen, det, S, a, b, L, cell, i);
          else if (a.kind === 'frame' && b.kind === 'frame' && len < 17) { frameSpan(pen, S, a, b, L, Sm); const r = shutOf(S, cell, i, a, b, L); if (r && r.kind === 'frame') shutFrame(pen, det, r, L, cell); }
          else girderSpan(pen, det, S, a, b, L, Sm);
        }
        overhead(det, S, a, b, L, Sm, i);
      }
    }
    if ((++run & 3) === 0 && due()) yield;
  }
  for (const m of S.meshes) { surveyModel(pen, det, T.meshes[m]); if (due()) yield; }
  buildPlatforms(pen, det, cell, S);
  // the railway signals that the map has in the cell (js/signals.js): seen from near by
  S.n.signals = buildSignals(dpen, cell, { pole: C.spZinc, board: tint(GROUND.PAINT, 0x16181a), dark: tint(GROUND.PAINT, 0x2b302d), green: tint(GROUND.PAINT, 0x35f58c), white: tint(GROUND.PAINT, 0xf4f4ea), plate: tint(GROUND.PAINT, 0xe8e6dc) });
  S.n.tris = (ge.ni - v0) / 3; S.n.detail = gd.ni / 3;
  S.near = gd.ni ? ge.ni : 0;
  // what is seen from near by only: behind all the rest
  for (let v = 0, k = 0; v < gd.nv; v++, k += 3) {
    ge.mt = gd.m[v]; ge.rk = gd.r[v]; ge.av = null;
    const i = ge.v(gd.p[k], gd.p[k + 1], gd.p[k + 2], 0, 0, 0, gd.c[k], gd.c[k + 1], gd.c[k + 2]), j = i * 3;
    ge.n[j] = gd.n[k]; ge.n[j + 1] = gd.n[k + 1]; ge.n[j + 2] = gd.n[k + 2]; ge.t[i * 2] = gd.t[v * 2]; ge.t[i * 2 + 1] = gd.t[v * 2 + 1];
    if ((v & 4095) === 4095 && due()) yield;
  }
  const base = ge.nv - gd.nv;
  for (let k = 0; k < gd.ni; k += 3) ge.tri(base + gd.i[k], base + gd.i[k + 1], base + gd.i[k + 2]);
  ge.rk = 0;
  S.B = null; S.ways = null; S.lanes = null; S.lines = null;
}
/** After emit(cell, 'elevated', …): where the part for near by begins in that mesh. */
export function nearPart(cell) {
  const S = cell.spans, M = cell.meshes;
  if (!S) return;
  for (let i = M.length - 1; i >= 0; i--) if (M[i].name === 'elevated') {
    if (S.near > 0 && S.near < M[i].a.index.length) M[i].near = S.near;
    if (S.roofEnd > 0) { M[i].roofs = S.roofs; M[i].roofEnd = S.roofEnd; }
    return;
  }
}
