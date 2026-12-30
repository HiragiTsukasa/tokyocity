// Cell geometry builders: turns one cell of decoded map data into the arrays of a handful of merged meshes. Runs with
// js/cellbuilder.js: in the cell worker, or on the main thread where there is none. No three.js, no DOM: js/meshers.js has the
// materials and makes meshes of the arrays (cell.meshes, see buildCellMeshes).
//   ground (the cell's height surface + land-use surfaces, green areas)   1 draw call
//   roads / markings / sidewalks / rails / paving                         1 draw call
//   buildings (walls + roofs)                                             1 draw call
//   water surface                                                         0–1 draw call
//   bank walls and slopes, railings, bridges, elevated expressway decks   0–1 draw call
// Surfaces are textured from two procedural layer stacks (js/textures.js): every ground vertex carries a surface code
// (`mt`) and every building vertex a facade code; the vertex colour is a tint on top of the texture.
// Relief: cell.lat (js/lattice.js) is the ground. Every flat layer is built as on a level plain and then laid on that
// surface by js/drape.js; buildings and viaducts are rigid and stand on it.
// All vertex data is local to the cell centre in x / z (cell.group sits at the centre, at y = 0) and absolute in y.
//
// Openings. Water lies below the ground, so the ground is open above it; it is open along railway tracks, too, wherever it
// does not fit them. cell.opening (js/water.js: fill) and cell.beds.cut (js/beds.js) list the outlines; js/opening.js makes
// a mask of them (groundCut), and the ground and all flat layers on it are drawn with a material that leaves out what lies
// inside (js/meshers.js: patchCut). Bank walls, track beds and their slopes go into the 'elevated' mesh, in absolute heights. Any other
// opening of the ground (stairs, an underpass) works the same way: outlines into the mask, walls and floor into that mesh.
import { CONFIG } from './config.js?v=11';
import { drape, emitGround, makeCover, footLine, layerRank } from './drape.js?v=11';
import { maskSteps, openBlocks } from './opening.js?v=11';
import { buildWalls, append, byQuads, ballOf, BALL_BOX } from './wallfaces.js?v=11';
import { fillArea, takenSquares } from './fill.js?v=11';
import { due } from './step.js?v=11';
import { GB, emit, fillPoly, hash2, triangulate } from './meshwriter.js?v=11';
import { FACE, TAPER, STILL, SEA, POOL } from './water.js?v=11';
import { SLAB } from './tracks.js?v=11';
import { BED, GRASS, PORTAL, outsideBeds } from './beds.js?v=11';
import { buildStairs } from './stairs.js?v=11';
import { buildLow } from './lowways.js?v=11';
import { buildSkirts } from './skirts.js?v=11';
import { terraceAt, buildTerraces } from './terraces.js?v=11';
import { footDeck, girders, buildFootBents, floorAt, deadEnd, railRun } from './footways.js?v=11';
import { ROAD_Y, Y_PATH, Y_RAIL, Y_FLUSH, deckAt, isTrack } from './levels.js?v=11';
import { spanOwns, trackForm, buildSpans, nearPart } from './spans.js?v=11';
import { GROUND, GROUND_PERIOD, TRACK_ACROSS, BAND, ALIGNED, STYLE, STYLE_DIM, PLAIN_PERIOD, ROOF_FLAT_PERIOD, ROOF_TILE_PERIOD, C, LU_COL, GREEN_COL, RAIL_COL, ROOF_BOTTOM, ROOF_FLAT, ROOF_TILE, TINT_OFFICE, STYLE_TINTS, CUT_SIZE, linear, col } from './surfaces.js?v=11';

// The world is at true scale (CONFIG.WORLD_SCALE = 1), so these factors are 1. They are kept so that the heuristics
// below, which reason about real buildings and real lane widths, stay right if the layout is ever compressed.
const AREAL = 1 / (CONFIG.WORLD_SCALE * CONFIG.WORLD_SCALE), HREAL = 1 / CONFIG.HEIGHT_SCALE, WF = CONFIG.WIDTH_SCALE;

// ---------------------------------------------------------------------------------------------
// The opened ground
// ---------------------------------------------------------------------------------------------
// The ground under a bridge deck where it comes up to the surface of the deck: near its ends, for a deck is level across and
// the ground is not. put(i, j): called for such points of the mask (without it: is there one?)
const UNDER = 0.3;               // … this far inside the outline of the deck (m)
function* underDecks(cell, put) {
  const n = CUT_SIZE - 1, hx = (cell.x1 - cell.x0) / n, hz = (cell.z1 - cell.z0) / n, lat = cell.lat;
  for (const d of cell.decks) {
    if (d.ring || d.rail) continue;
    const p = d.pts, m = p.length >> 1, w = Math.max(d.l, d.r);
    let tot = 0, at = 0;
    for (let i = 0; i + 1 < m; i++) tot += Math.sqrt((p[i * 2 + 2] - p[i * 2]) ** 2 + (p[i * 2 + 3] - p[i * 2 + 1]) ** 2);
    for (let i = 0; i + 1 < m; i++) {
      const ax = p[i * 2], az = p[i * 2 + 1], ex = p[i * 2 + 2] - ax, ez = p[i * 2 + 3] - az, l = Math.sqrt(ex * ex + ez * ez), y0 = d.ey[i], y1 = d.ey[i + 1];
      if (l < 1e-3) continue;
      const ux = ex / l, uz = ez / l, sx = Math.abs(uz) * w, sz = Math.abs(ux) * w, from = at;
      const i0 = Math.max(0, Math.ceil((Math.min(ax, ax + ex) - sx - cell.x0) / hx)), i1 = Math.min(n, Math.floor((Math.max(ax, ax + ex) + sx - cell.x0) / hx));
      const j0 = Math.max(0, Math.ceil((Math.min(az, az + ez) - sz - cell.z0) / hz)), j1 = Math.min(n, Math.floor((Math.max(az, az + ez) + sz - cell.z0) / hz));
      // (a function of its own: a loop of this length runs much slower inside a generator)
      const rows = () => { for (let j = j0; j <= j1; j++) for (let k = i0; k <= i1; k++) {
        const x = cell.x0 + k * hx, z = cell.z0 + j * hz, t = (x - ax) * ux + (z - az) * uz, o = (x - ax) * uz - (z - az) * ux;
        if (t < 0 || t > l || from + t < UNDER || from + t > tot - UNDER || o > d.l - UNDER || o < UNDER - d.r) continue;
        const y = y0 + (y1 - y0) * t / l, g = lat.heightAt(x, z);
        // (at its ends, where the junction with the streets on the ground is drawn on the ground, only where that would stand above it)
        if (g < y - (from + t < 3 || from + t > tot - 3 ? -0.005 : 0.06) || g > y + 0.5) continue;
        if (!put) return true;
        put(k, j);
      } return false; };
      if (rows()) { yield true; return; }
      at += l;
      if (put && due()) yield;
    }
  }
}
const anyUnder = (cell) => underDecks(cell, null).next().value === true;
const NOCUT = { rings: [], quads: [], edges: [] };
// The mask of a cell (cell.mask: { data, map }, for js/meshers.js) and the blocks that are open altogether.
function* groundCut(cell) {
  const O = cell.opening, B = cell.beds && cell.beds.cut;       // (open water, and what lies along tracks)
  const o = Object.assign({}, !B ? O || NOCUT : !O ? B : { rings: O.rings.concat(B.rings), quads: O.quads.concat(B.quads), edges: outsideBeds(cell.beds, O.edges).concat(B.edges) });
  const W = cell.low && cell.low.cut;                            // (stairs and ways below the ground: js/stairs.js, js/lowways.js)
  if (W && W.quads.length) { o.quads = o.quads.concat(W.quads); o.edges = o.edges.concat(W.edges); }
  if (cell.decks.length) o.also = (put) => underDecks(cell, put);
  const m = yield* maskSteps(o, cell), sx = (CUT_SIZE - 1) / CUT_SIZE / (cell.x1 - cell.x0), sz = (CUT_SIZE - 1) / CUT_SIZE / (cell.z1 - cell.z0);
  cell.mask = { data: m.data, map: [sx, sz, (cell.ox - cell.x0) * sx + 0.5 / CUT_SIZE, (cell.oz - cell.z0) * sz + 0.5 / CUT_SIZE] };
  return openBlocks(cell.lat, m.open);
}

// ---------------------------------------------------------------------------------------------
// Polyline helpers (local coordinates)
// ---------------------------------------------------------------------------------------------
let LP = new Float64Array(512), MXS = new Float64Array(256), MZS = new Float64Array(256), CUM = new Float64Array(256);
let UBASE = 0; // along-way phase of the first vertex: its world position projected on the first segment, so pieces of one
               // straight way cut by cell borders continue each other's pattern
// copies absolute pts into local scratch LP and computes per-vertex mitre vectors (left normal, scaled)
function prep(pts, n, ox, oz) {
  if (LP.length < n * 2) { LP = new Float64Array(n * 2 + 64); MXS = new Float64Array(n + 32); MZS = new Float64Array(n + 32); CUM = new Float64Array(n + 32); }
  for (let i = 0; i < n; i++) { LP[i * 2] = pts[i * 2] - ox; LP[i * 2 + 1] = pts[i * 2 + 1] - oz; }
  CUM[0] = 0; UBASE = 0;
  for (let i = 1; i < n; i++) { const dx = LP[i * 2] - LP[i * 2 - 2], dz = LP[i * 2 + 1] - LP[i * 2 - 1]; CUM[i] = CUM[i - 1] + Math.sqrt(dx * dx + dz * dz); }
  for (let i = 1; i < n; i++) {
    const dx = pts[i * 2] - pts[0], dz = pts[i * 2 + 1] - pts[1], l = Math.sqrt(dx * dx + dz * dz);
    if (l > 0.05) { UBASE = (pts[0] * dx + pts[1] * dz) / l; break; }
  }
  let pnx = 0, pnz = 0;
  for (let i = 0; i < n; i++) {
    let nx = 0, nz = 0, has = false;
    if (i < n - 1) {
      const dx = LP[i * 2 + 2] - LP[i * 2], dz = LP[i * 2 + 3] - LP[i * 2 + 1], l = Math.sqrt(dx * dx + dz * dz);
      if (l > 1e-6) { nx = dz / l; nz = -dx / l; has = true; }
    }
    if (!has) { nx = pnx; nz = pnz; }
    if (i === 0 || (pnx === 0 && pnz === 0)) { MXS[i] = nx; MZS[i] = nz; }
    else {
      let mx = nx + pnx, mz = nz + pnz;
      const ml = Math.sqrt(mx * mx + mz * mz);
      if (ml < 1e-4) { MXS[i] = nx; MZS[i] = nz; }
      else { mx /= ml; mz /= ml; const d = Math.max(0.4, mx * nx + mz * nz); MXS[i] = mx / d; MZS[i] = mz / d; }
    }
    pnx = nx; pnz = nz;
  }
}
// Heights of the deck the way being built lies on, one per vertex (null: the level plain that drape() lays on the ground):
// every height below is then measured from it, and layers get their rank here.
let DECK = null;
// up-facing mitred ribbon between lateral offsets o0 < o1 (positive = left of travel direction)
// For surfaces laid along the way: per = metres per repeat, v0 / v1 = texture v at o0 / o1.
function ribbon(g, n, o0, o1, y, c, ys, yoff, per, v0, v1) {
  const base = g.nv, r = c[0], gg = c[1], b = c[2];
  g.use(c);
  if (DECK) { ys = DECK; yoff = y; }
  g.rk = ys ? layerRank(yoff) : 0;
  let u0 = 0;
  if (per) { u0 = (UBASE / per) % 1; if (u0 < 0) u0 += 1; }
  for (let i = 0; i < n; i++) {
    const x = LP[i * 2], z = LP[i * 2 + 1], yy = ys ? ys[i] + yoff : y;
    const a = g.v(x + MXS[i] * o0, yy, z + MZS[i] * o0, 0, 1, 0, r, gg, b);
    const a1 = g.v(x + MXS[i] * o1, yy, z + MZS[i] * o1, 0, 1, 0, r, gg, b);
    if (per) { const u = u0 + CUM[i] / per; g.uv(a, u, v0); g.uv(a1, u, v1); }
  }
  for (let i = 0; i < n - 1; i++) { const k = base + i * 2; g.tri(k + 1, k, k + 2); g.tri(k + 1, k + 2, k + 3); }
  g.rk = 0;
}
function ribbonDown(g, n, o0, o1, c, ys, yoff) {
  const base = g.nv, r = c[0], gg = c[1], b = c[2];
  g.use(c);
  for (let i = 0; i < n; i++) {
    const x = LP[i * 2], z = LP[i * 2 + 1], yy = ys[i] + yoff;
    g.v(x + MXS[i] * o0, yy, z + MZS[i] * o0, 0, -1, 0, r, gg, b);
    g.v(x + MXS[i] * o1, yy, z + MZS[i] * o1, 0, -1, 0, r, gg, b);
  }
  for (let i = 0; i < n - 1; i++) { const k = base + i * 2; g.tri(k, k + 1, k + 2); g.tri(k + 2, k + 1, k + 3); }
}
// vertical strip at lateral offset o from y0 to y1, facing s (+1 = towards the left of travel direction)
function wallStrip(g, n, o, y0, y1, s, c, ys, yo0, yo1) {
  const base = g.nv, r = c[0], gg = c[1], b = c[2];
  g.use(c);
  if (DECK && !ys) { ys = DECK; yo0 = y0; yo1 = y1; }
  for (let i = 0; i < n; i++) {
    const x = LP[i * 2] + MXS[i] * o, z = LP[i * 2 + 1] + MZS[i] * o;
    const ml = Math.sqrt(MXS[i] * MXS[i] + MZS[i] * MZS[i]) || 1, nx = s * MXS[i] / ml, nz = s * MZS[i] / ml;
    g.v(x, ys ? ys[i] + yo0 : y0, z, nx, 0, nz, r, gg, b);
    g.v(x, ys ? ys[i] + yo1 : y1, z, nx, 0, nz, r, gg, b);
  }
  for (let i = 0; i < n - 1; i++) {
    const b0 = base + i * 2, t0 = b0 + 1, b1 = b0 + 2, t1 = b0 + 3;
    if (s > 0) { g.tri(b1, b0, t0); g.tri(b1, t0, t1); } else { g.tri(b0, b1, t1); g.tri(b0, t1, t0); }
  }
}
// painted line pieces (dash/gap in metres; gap 0 = solid, emitted in ≤6 m pieces) skipping junction boxes
function paint(g, n, off, width, dash, gap, y, c, jx, ox, oz, ys, yoff) {
  const r = c[0], gg = c[1], b = c[2], period = dash + gap, hwid = width / 2;
  g.use(c);
  if (DECK) { ys = DECK; yoff = y; }
  g.rk = ys ? layerRank(yoff) : 0;
  let s = gap > 0 ? period * 0.25 : 0; // arc position of the next dash start, relative to current segment start
  for (let i = 0; i < n - 1; i++) {
    const ax = LP[i * 2], az = LP[i * 2 + 1], dx = LP[i * 2 + 2] - ax, dz = LP[i * 2 + 3] - az, L = Math.sqrt(dx * dx + dz * dz);
    if (L < 1e-4) continue;
    const ux = dx / L, uz = dz / L, nx = uz, nz = -ux;
    const y0 = ys ? ys[i] + yoff : y, y1 = ys ? ys[i + 1] + yoff : y;
    while (s < L) {
      const a = Math.max(0, s), e = Math.min(L, s + dash);
      if (e - a > 0.15) {
        const mx = ax + ux * (a + e) * 0.5 + nx * off, mz = az + uz * (a + e) * 0.5 + nz * off;
        let skip = false;
        if (jx) for (let q = 0; q < jx.length; q += 3) { const ex = mx + ox - jx[q], ez = mz + oz - jx[q + 1]; if (ex * ex + ez * ez < jx[q + 2] * jx[q + 2]) { skip = true; break; } }
        if (!skip) {
          const sx = ax + ux * a + nx * off, sz = az + uz * a + nz * off, tx = ax + ux * e + nx * off, tz = az + uz * e + nz * off;
          const ya = y0 + (y1 - y0) * (a / L), yb = y0 + (y1 - y0) * (e / L);
          const i0 = g.v(sx - nx * hwid, ya, sz - nz * hwid, 0, 1, 0, r, gg, b), i1 = g.v(sx + nx * hwid, ya, sz + nz * hwid, 0, 1, 0, r, gg, b);
          const i2 = g.v(tx - nx * hwid, yb, tz - nz * hwid, 0, 1, 0, r, gg, b), i3 = g.v(tx + nx * hwid, yb, tz + nz * hwid, 0, 1, 0, r, gg, b);
          g.tri(i1, i0, i2); g.tri(i1, i2, i3);
        }
      }
      if (s + dash > L) break;
      s += period;
    }
    s -= L;
  }
  g.rk = 0;
}
function pointInRingAbs(r, x, z) {
  let inside = false;
  const n = r.length >> 1;
  for (let i = 0, j = n - 1; i < n; j = i++) {
    const zi = r[i * 2 + 1], zj = r[j * 2 + 1];
    if ((zi > z) !== (zj > z) && x < (r[j * 2] - r[i * 2]) * (z - zi) / (zj - zi) + r[i * 2]) inside = !inside;
  }
  return inside;
}
function inAnyRing(rings, x, z) { for (let i = 0; i < rings.length; i++) if (pointInRingAbs(rings[i], x, z)) return true; return false; }

let TS = [];

// Outline of a sheet of water or of a pier: ear clipping, and where the result does not cover the outline's area
// (islands joined to it by seams can leave it touching itself) trapezoids between its corners' levels instead. Water must
// have no holes: there is nothing underneath. put(x, z, y) writes a vertex; ys = height at every corner (null: 0).
function fillOutline(g, ring, ys, ox, oz, put) {
  const n = ring.length >> 1;
  TS.length = 0;
  let area = 0;
  for (let i = 0; i < n; i++) TS.push(ring[i * 2] - ox, ring[i * 2 + 1] - oz);
  for (let i = 0, j = n - 1; i < n; j = i++) area += TS[j * 2] * TS[i * 2 + 1] - TS[i * 2] * TS[j * 2 + 1];
  const tris = triangulate(TS, null);
  let sum = 0;
  for (let i = 0; i < tris.length; i += 3) {
    const a = tris[i] * 2, b = tris[i + 1] * 2, c = tris[i + 2] * 2;
    sum += Math.abs((TS[b] - TS[a]) * (TS[c + 1] - TS[a + 1]) - (TS[c] - TS[a]) * (TS[b + 1] - TS[a + 1]));
  }
  area = Math.abs(area);
  if (Math.abs(sum - area) <= 0.01 + 1e-6 * area) {
    const base = g.nv;
    for (let i = 0; i < n; i++) put(TS[i * 2], TS[i * 2 + 1], ys ? ys[i] : 0);
    for (let i = 0; i < tris.length; i += 3) {
      const a = tris[i], b = tris[i + 1], c = tris[i + 2];
      const s = (TS[b * 2] - TS[a * 2]) * (TS[c * 2 + 1] - TS[a * 2 + 1]) - (TS[c * 2] - TS[a * 2]) * (TS[b * 2 + 1] - TS[a * 2 + 1]);
      if (s < 0) g.tri(base + a, base + b, base + c); else g.tri(base + a, base + c, base + b);
    }
    return;
  }
  const P = TS.slice(), zs = [];
  for (let i = 0; i < n; i++) zs.push(P[i * 2 + 1]);
  zs.sort((a, b) => a - b);
  for (let q = 0; q + 1 < n; q++) {
    const z0 = zs[q], z1 = zs[q + 1];
    if (z1 - z0 < 1e-4) continue;
    const zm = (z0 + z1) / 2, X = [], pad = 0.005;
    for (let i = 0, j = n - 1; i < n; j = i++) {
      const za = P[j * 2 + 1], zb = P[i * 2 + 1];
      if ((za > zm) === (zb > zm)) continue;
      const at = (z) => (z - za) / (zb - za), xa = P[j * 2], xb = P[i * 2], ya = ys ? ys[j] : 0, yb = ys ? ys[i] : 0;
      X.push([xa + (xb - xa) * at(zm), xa + (xb - xa) * at(z0), xa + (xb - xa) * at(z1), ya + (yb - ya) * at(z0), ya + (yb - ya) * at(z1)]);
    }
    X.sort((a, b) => a[0] - b[0]);
    for (let k = 0; k + 1 < X.length; k += 2) {
      const a = X[k], b = X[k + 1], v0 = put(a[1], z0 - pad, a[3]), v1 = put(a[2], z1 + pad, a[4]), v2 = put(b[2], z1 + pad, b[4]), v3 = put(b[1], z0 - pad, b[3]);
      g.quad(v0, v1, v2, v3);
    }
  }
}
// A narrow strip all around a sheet of water, under the banks. The outlines of two bodies, and those of one body in two map
// tiles, meet only to about half a metre, and at a corner the opening in the ground can be a little wider than the water.
const HEM = 0.45;
function waterHem(g, ring, ys, ox, oz, put) {
  const n = ring.length >> 1, E = [], V = [];
  let area = 0;
  for (let i = 0, j = n - 1; i < n; j = i++) {
    const ax = ring[j * 2], az = ring[j * 2 + 1], dx = ring[i * 2] - ax, dz = ring[i * 2 + 1] - az, l = Math.sqrt(dx * dx + dz * dz);
    area += ax * ring[i * 2 + 1] - ring[i * 2] * az;
    if (l > 1e-4) E.push([j, dz / l, -dx / l]);
  }
  if (E.length < 3) return;
  const s = area > 0 ? HEM : -HEM;
  for (let k = 0, m = E.length; k < m; k++) {
    const [i, bx, bz] = E[k], [, ax, az] = E[(k + m - 1) % m];
    let mx = ax + bx, mz = az + bz;
    const l = Math.sqrt(mx * mx + mz * mz);
    if (l > 0.02) { const f = 1 / l / Math.max(0.5, l / 2); mx *= f; mz *= f; } else { mx = bx; mz = bz; }
    const x = ring[i * 2] - ox, z = ring[i * 2 + 1] - oz, y = ys[i];
    V.push(put(x, z, y), put(x + mx * s, z + mz * s, y));
  }
  for (let k = 0, m = E.length; k < m; k++) {
    const q = (k + 1) % m, a = V[k * 2], a1 = V[k * 2 + 1], b = V[q * 2], b1 = V[q * 2 + 1];
    if (s > 0) { g.tri(a, b, b1); g.tri(a, b1, a1); } else { g.tri(b, a, a1); g.tri(b, a1, b1); }
  }
}
// convex outline [x, z, …] with a height at every corner, kept to a rectangle
function clipRect(ring, ys, x0, z0, x1, z1) {
  let P = [];
  for (let i = 0; i < ring.length >> 1; i++) P.push([ring[i * 2], ring[i * 2 + 1], ys[i]]);
  for (let e = 0; e < 4 && P.length; e++) {
    const ax = e & 1, lim = [x0, z0, x1, z1][e], sg = e < 2 ? 1 : -1, Q = [];
    for (let i = 0, j = P.length - 1; i < P.length; j = i++) {
      const a = (P[j][ax] - lim) * sg, b = (P[i][ax] - lim) * sg;
      if ((a >= 0) !== (b >= 0)) { const f = a / (a - b), v = [0, 1, 2].map((k) => P[j][k] + (P[i][k] - P[j][k]) * f); v[ax] = lim; Q.push(v); }
      if (b >= 0) Q.push(P[i]);
    }
    P = Q;
  }
  return P.length > 2 ? P : null;
}

// ---------------------------------------------------------------------------------------------
// Buildings
// ---------------------------------------------------------------------------------------------
// True for cells in a built-up commercial core: there, small low footprints are kiosks, police boxes, subway entrances
// and shops rather than detached houses.
function isUrbanCore(cell) {
  const bs = cell.buildings;
  if (bs.length < 3) return false;
  let total = 0, tall = 0, mid = 0;
  for (let i = 0; i < bs.length; i++) {
    const b = bs[i];
    if (b.minH > 0.5) continue;
    total += b.area;
    if (b.h * HREAL > 20) tall += b.area;
    if (b.h * HREAL > 11) mid += b.area;
  }
  return total > 0 && (tall > total * 0.3 || mid > total * 0.6);
}
// The map does not say what a dam is made of, its face does: earth and rock do not stand steeper than about 30 degrees (and are
// grown over, like the ground around them), concrete does. ring: the part of the dam in this cell.
const DAM = 10;
function steepDam(lat, ring) {
  const G = [], S = 6;
  let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
  for (let i = 0; i < ring.length; i += 2) { x0 = Math.min(x0, ring[i]); x1 = Math.max(x1, ring[i]); z0 = Math.min(z0, ring[i + 1]); z1 = Math.max(z1, ring[i + 1]); }
  for (let z = z0 + S / 2; z < z1; z += S) for (let x = x0 + S / 2; x < x1; x += S) {
    if (!pointInRingAbs(ring, x, z)) continue;
    const a = Math.max(lat.x0, x - S), b = Math.min(lat.x1, x + S), c = Math.max(lat.z0, z - S), d = Math.min(lat.z1, z + S);
    G.push(((lat.heightAt(b, z) - lat.heightAt(a, z)) / (b - a)) ** 2 + ((lat.heightAt(x, d) - lat.heightAt(x, c)) / (d - c)) ** 2);
  }
  G.sort((p, q) => p - q);
  return G.length > 0 && G[Math.floor(G.length * 0.7)] > 0.65 * 0.65;
}
// land-use class (commercial / industrial / school / hospital …) of the map area a point lies in, 0 if none
function landuseAt(cell, x, z) {
  const lu = cell.landuse;
  for (let i = 0; i < lu.length; i++) { const k = lu[i].kind; if ((k === 2 || k === 6 || k === 7 || k === 8) && pointInRingAbs(lu[i].ring, x, z)) return k; }
  return 0;
}
// Real facade colour (0xRRGGBB from the map) → wall tint. Mapped colours are often pure CSS names: pull them slightly
// towards grey and keep them inside the range of real finishes. Also returns hue / saturation / value for the style choice.
const _rc = { tint: null, h: 0, s: 0, v: 0 };
function realColour(rgb) {
  let r = ((rgb >> 16) & 255) / 255, g = ((rgb >> 8) & 255) / 255, b = (rgb & 255) / 255;
  const mx = Math.max(r, g, b), mn = Math.min(r, g, b), d = mx - mn;
  let h = 0;
  if (d > 1e-4) { h = mx === r ? ((g - b) / d + 6) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4; h *= 60; }
  _rc.h = h; _rc.s = mx > 0 ? d / mx : 0; _rc.v = mx;
  const l = 0.3 * r + 0.59 * g + 0.11 * b, k = 0.22;
  r += (l - r) * k; g += (l - g) * k; b += (l - b) * k;
  const sc = mx > 0.93 ? 0.93 / mx : 1, lift = 0.13;
  r = Math.max(lift, r * sc); g = Math.max(lift, g * sc); b = Math.max(lift, b * sc);
  _rc.tint = [Math.round(linear(r) * 255), Math.round(linear(g) * 255), Math.round(linear(b) * 255)];
  return _rc;
}
// Facade type from real data: height, footprint, land use of the block, built-up context, and the mapped facade colour.
const _ps = { style: 0, tint: null };
function pickStyle(b, hv, urban, lu) {
  const h = (b.h - b.minH) * HREAL, area = b.area * AREAL, r = (hv & 1023) / 1024, r2 = ((hv >>> 10) & 1023) / 1024;
  const S = STYLE, com = lu === 6 || urban;
  let style;
  if (lu === 7) style = h <= 14 ? (r < 0.7 ? S.INDUSTRIAL : S.CONCRETE) : (r < 0.5 ? S.CONCRETE : S.STRIP);
  else if (lu === 2 || lu === 8) style = h <= 7 && area < 200 ? S.CONCRETE : r < 0.6 ? S.CONCRETE : r < 0.85 ? S.STRIP : S.PUNCHED;
  else if (h <= 9) {
    if (area < 320) style = !com ? (r < 0.55 ? S.STUCCO : S.SIDING) : (r < 0.5 ? S.ZAKKYO : r < 0.75 ? S.BRICK : r < 0.9 ? S.RETAIL : S.CONCRETE);
    else if (com) style = r < 0.45 ? S.RETAIL : r < 0.7 ? S.STRIP : r < 0.85 ? S.ZAKKYO : S.CONCRETE;
    else style = r < 0.4 ? S.APARTMENT : r < 0.6 ? S.CONCRETE : r < 0.75 ? S.INDUSTRIAL : r < 0.9 ? S.RETAIL : S.BRICK;
  } else if (h <= 22) {
    if (com) style = area < 220 ? (r < 0.55 ? S.ZAKKYO : r < 0.75 ? S.BRICK : r < 0.9 ? S.PUNCHED : S.MANSION) : (r < 0.28 ? S.PUNCHED : r < 0.5 ? S.STRIP : r < 0.68 ? S.RETAIL : r < 0.8 ? S.BRICK : r < 0.9 ? S.ZAKKYO : S.MANSION);
    else style = area < 220 ? (r < 0.3 ? S.ZAKKYO : r < 0.55 ? S.BRICK : r < 0.85 ? S.MANSION : S.APARTMENT) : (r < 0.52 ? S.MANSION : r < 0.67 ? S.BRICK : r < 0.8 ? (h <= 14 ? S.APARTMENT : S.MANSION) : r < 0.9 ? S.PUNCHED : S.CONCRETE);
  } else if (h <= 60) {
    if (com) style = r < 0.28 ? S.PUNCHED : r < 0.5 ? S.STRIP : r < 0.72 ? S.GLASS : r < 0.82 ? (h < 45 ? S.RETAIL : S.GLASS) : r < 0.9 ? S.BRICK : S.MANSION;
    else style = r < 0.58 ? S.MANSION : r < 0.72 ? S.BRICK : r < 0.86 ? S.PUNCHED : r < 0.94 ? S.STRIP : S.GLASS;
  } else style = r < 0.55 ? S.GLASS : r < 0.78 ? S.PUNCHED : r < 0.9 ? S.STRIP : S.MANSION;
  if (style === S.GLASS && b.estimated) style = r2 < 0.5 ? S.PUNCHED : S.STRIP; // curtain walls only where the height is really mapped
  let tint = null;
  if (b.colour >= 0) {
    const rc = realColour(b.colour);
    const house = style === S.STUCCO || style === S.SIDING;
    if (!house && lu !== 7) {
      // blue / green-grey glassy colours on taller buildings are curtain walls; red-brown mid tones are brick tile
      if (h > 22 && rc.s > 0.16 && rc.h > 150 && rc.h < 260 && rc.v > 0.3) style = S.GLASS;
      else if (h > 9 && h <= 50 && rc.s > 0.3 && (rc.h < 38 || rc.h > 345) && rc.v > 0.3 && rc.v < 0.82) style = S.BRICK;
      else if (style === S.GLASS && (rc.s < 0.1 || rc.h < 150 || rc.h > 260)) style = rc.v > 0.6 ? S.PUNCHED : S.STRIP;
      else if (style === S.BRICK && rc.s < 0.12 && rc.v > 0.75) style = h > 22 ? S.MANSION : S.ZAKKYO;
    }
    tint = rc.tint;
    if (style === S.GLASS) { // glass keeps its depth: the mapped colour only tints it
      const t = rc.tint, mx = Math.max(t[0], t[1], t[2], 1), k = 235 / mx;
      tint = [Math.min(255, (t[0] * k + 255) / 2), Math.min(255, (t[1] * k + 255) / 2), Math.min(255, (t[2] * k + 255) / 2)];
    }
  }
  if (!tint) { const tints = STYLE_TINTS[style]; tint = tints[(r2 * tints.length) | 0]; }
  _ps.style = style; _ps.tint = tint;
  return _ps;
}
const COLUMN = [176, 174, 168];      // (concrete, of the columns of a storey over tracks)
// The roof of a platform that the map has as a footprint only (js/tileworker.js, "shelters"): a thin plate on steel posts, one row
// down the middle, two on a wide one, about 5 m apart, none on a track (the posts are an estimate: the map has only the outline).
function buildShelter(g, b, ox, oz, tb, cell) {
  const ring = b.ring, n = ring.length >> 1, y0 = b.minH, y1 = b.h, P = PLAIN_PERIOD, c = [214, 216, 214], post = [205, 208, 206];
  let ux = 1, uz = 0, best = 0;
  for (let i = 0, j = n - 1; i < n; j = i++) {
    const ax = ring[j * 2], az = ring[j * 2 + 1], dx = ring[i * 2] - ax, dz = ring[i * 2 + 1] - az, l = Math.hypot(dx, dz);
    if (l < 0.05) continue;
    if (l > best) { best = l; ux = dx / l; uz = dz / l; }
    const nx = dz / l, nz = -dx / l, V = (e, y) => g.vf(ax + dx * e - ox, y, az + dz * e - oz, nx, 0, nz, c[0], c[1], c[2], e * l / P, y / P, -1);
    const b0 = V(0, y0), b1 = V(1, y0), t1 = V(1, y1), t0 = V(0, y1);
    g.tri(b1, b0, t0); g.tri(b1, t0, t1);
  }
  roofPoly(g, ring, b.holes, ox, oz, y1, ROOF_FLAT[0], false, -2);
  roofPoly(g, ring, b.holes, ox, oz, y0, ROOF_BOTTOM, true, -1);
  let u0 = Infinity, u1 = -Infinity, v0 = Infinity, v1 = -Infinity;
  for (let i = 0; i < n; i++) { const x = ring[i * 2] - b.cx, z = ring[i * 2 + 1] - b.cz, u = x * ux + z * uz, v = z * ux - x * uz; u0 = Math.min(u0, u); u1 = Math.max(u1, u); v0 = Math.min(v0, v); v1 = Math.max(v1, v); }
  const L = u1 - u0, W = v1 - v0, end = Math.min(0.8, L / 4), k = Math.max(1, Math.round((L - 2 * end) / 5)), row = W > 5 ? [v0 + W * 0.25, v1 - W * 0.25] : [(v0 + v1) / 2];
  // (its floor lies at the level of most of the ground around it: on the low side the posts are longer)
  const foot = (x, z) => { const own = x >= cell.x0 && x < cell.x1 && z >= cell.z0 && z < cell.z1, y = own ? cell.lat.heightAt(x, z) - 0.4 : cell.demY(x, z) - 1.15; return y - b.baseY < -0.6 ? y - b.baseY : -0.6; };
  let T = null;      // (the pieces of the tracks: [x, z, x, z, …])
  const toTrack = (x, z) => {   // m to the middle of the nearest track
    let d = 99;
    if (!T) { T = []; for (const rd of cell.roads) if ((rd.cls === 'rail' || rd.cls === 'transit') && !rd.tunnel) for (let i = 0, p = rd.pts; i + 3 < p.length; i += 2) T.push(p[i], p[i + 1], p[i + 2], p[i + 3]); }
    for (let i = 0, p = T; i < p.length; i += 4) {
      if ((p[i] < x - d && p[i + 2] < x - d) || (p[i] > x + d && p[i + 2] > x + d) || (p[i + 1] < z - d && p[i + 3] < z - d) || (p[i + 1] > z + d && p[i + 3] > z + d)) continue;      // (not nearer than what is found)
      const dx = p[i + 2] - p[i], dz = p[i + 3] - p[i + 1], t = Math.max(0, Math.min(1, ((x - p[i]) * dx + (z - p[i + 1]) * dz) / (dx * dx + dz * dz || 1)));
      d = Math.min(d, Math.hypot(x - p[i] - dx * t, z - p[i + 1] - dz * t));
    }
    return d;
  };
  for (let i = 0; i <= k; i++) {
    const u = u0 + end + (L - 2 * end) * i / k, X = (v) => b.cx + u * ux - v * uz, Z = (v) => b.cz + u * uz + v * ux;
    let any = false;
    const put = (v, inside) => {
      const x = X(v), z = Z(v);
      if (inside && !pointInRingAbs(ring, x, z)) return;
      any = true;
      if (x > tb.x0 && x < tb.x1 && z > tb.z0 && z < tb.z1) box(g, x - ox - 0.08, z - oz - 0.08, x - ox + 0.08, z - oz + 0.08, b.post0 === undefined ? foot(x, z) : b.post0 - b.baseY - 0.05, y0, post, post);
    };
    for (const v of row) if (toTrack(X(v), Z(v)) >= 2.2) put(v, true);
    if (any) continue;
    // too near to a track: where the roof is farthest from it, or, with tracks under all of it, beside it on both sides
    let bv = 0, bd = 1.7;
    for (let v = v0 + 0.15; v <= v1 - 0.1; v += 0.4) { const d = toTrack(X(v), Z(v)); if (d > bd && pointInRingAbs(ring, X(v), Z(v))) { bd = d; bv = v; } }
    if (bd > 1.7) { put(bv, true); continue; }
    for (const sg of [-1, 1]) for (let o = 0.1; o < 2.6; o += 0.4) { const v = sg < 0 ? v0 - o : v1 + o; if (toTrack(X(v), Z(v)) > 1.9) { put(v, false); break; } }
  }
}
// the ground OUT metres before a wall with the direction dx, dz, seen from the floor of the building (0 where another cell knows it)
function groundAt(cell, b, x, z, dx, dz) {
  const l = Math.sqrt(dx * dx + dz * dz) || 1, L = cell.lat, X = x + dz / l * OUT, Z = z - dx / l * OUT;
  return X > L.x0 && X < L.x1 && Z > L.z0 && Z < L.z1 ? L.heightAt(X, Z) - b.baseY : 0;
}
// sk: how far the walls of a building that stands on the ground reach below its floor level (its footing in the slope)
function buildBuilding(g, b, ox, oz, tb, urban, cell, sk) {
  if (b.rise) { buildRise(g, b, ox, oz, cell); return; }
  if (b.estimated && b.minH > 2.4 && b.h - b.minH < 0.5) { buildShelter(g, b, ox, oz, tb, cell); return; }
  const ring = b.ring, n = ring.length >> 1, hv = hash2(b.cx, b.cz);
  const ps = pickStyle(b, hv, urban, cell.landuse.length ? landuseAt(cell, b.cx, b.cz) : 0), style = ps.style, tint = ps.tint;
  const shade = b.colour >= 0 ? 0.95 + ((hv >>> 20) & 255) / 255 * 0.05 : 0.9 + ((hv >>> 20) & 255) / 255 * 0.14;
  const tr = Math.min(255, tint[0] * shade), tg = Math.min(255, tint[1] * shade), tbl = Math.min(255, tint[2] * shade);
  const y0 = b.minH, h = b.h, bayW = STYLE_DIM[style][0], floorH = STYLE_DIM[style][1];
  const house = style === STYLE.STUCCO || style === STYLE.SIDING;
  // gable roof for simple detached houses
  let gable = false, eave = h, e0x = 0, e0z = 0, e1x = 0, e1z = 0, l0 = 0, l1 = 0;
  if (house && n === 4 && !b.holes.length && y0 === 0 && h * HREAL <= 9.5 && b.area * AREAL < 260 && b.area * AREAL > 25) {
    e0x = ring[2] - ring[0]; e0z = ring[3] - ring[1]; e1x = ring[4] - ring[2]; e1z = ring[5] - ring[3];
    const e2x = ring[6] - ring[4], e2z = ring[7] - ring[5];
    l0 = Math.sqrt(e0x * e0x + e0z * e0z); l1 = Math.sqrt(e1x * e1x + e1z * e1z);
    const l2 = Math.sqrt(e2x * e2x + e2z * e2z);
    if (l0 > 1.5 && l1 > 1.5 && Math.abs(e0x * e1x + e0z * e1z) < 0.12 * l0 * l1 && Math.abs(l2 - l0) < 0.15 * l0 && Math.abs(e0x * e2x + e0z * e2z + l0 * l2) < 0.1 * l0 * l2) {
      gable = (hv >>> 28) < 13;
    }
  }
  if (gable) eave = Math.max(2.6, h - Math.min(2.4, Math.max(0.9, Math.min(l0, l1) * 0.24)));
  const wallTop = gable ? eave : h;
  const floors = Math.max(1, Math.round((wallTop - y0) / floorH)), v0 = y0 > 0.5 ? 1 : 0;
  const slab = y0 > 0.5 && wallTop - y0 < floorH * 0.6;   // a deck, beam or gantry thinner than a storey has no row of windows
  const rings = b.holes.length ? [ring].concat(b.holes) : null;
  const nr = rings ? rings.length : 1;
  // a detached house has one front door: only its longest wall (of those with level ground before them) gets the ground-floor (door) layer
  let doorEdge = -1;
  if (house) {
    let best = 0;
    for (let i = 0, j = n - 1; i < n; j = i++) { const dx = ring[i * 2] - ring[j * 2], dz = ring[i * 2 + 1] - ring[j * 2 + 1], s = groundAt(cell, b, (ring[i * 2] + ring[j * 2]) / 2, (ring[i * 2 + 1] + ring[j * 2 + 1]) / 2, dx, dz), l2 = (dx * dx + dz * dz) * (Math.abs(s) < 0.5 ? 1 : 0.1); if (l2 > best * 1.02) { best = l2; doorEdge = i; } }
  }
  for (let ri = 0; ri < nr; ri++) {
    const rg = rings ? rings[ri] : ring, m = rg.length >> 1;
    for (let i = 0, j = m - 1; i < m; j = i++) {
      const ax = rg[j * 2], az = rg[j * 2 + 1], bx = rg[i * 2], bz = rg[i * 2 + 1];
      // skip seam edges created by tile clipping (the neighbour tile carries the other half)
      if ((ax === bx && (Math.abs(ax - tb.x0) < 1e-6 || Math.abs(ax - tb.x1) < 1e-6)) || (az === bz && (Math.abs(az - tb.z0) < 1e-6 || Math.abs(az - tb.z1) < 1e-6))) continue;
      const dx = bx - ax, dz = bz - az, len = Math.sqrt(dx * dx + dz * dz);
      if (len < 0.05) continue;
      const nx = dz / len, nz = -dx / len; // outward for MVT ring orientation (outer cw / holes ccw in x-east z-south)
      const lax = ax - ox, laz = az - oz, lbx = bx - ox, lbz = bz - oz;
      let st = style, u1 = Math.max(1, Math.round(len / bayW)), va = v0, vb = v0 + floors;
      if (slab || len < bayW * 0.55) { st = -1; u1 = len / PLAIN_PERIOD; va = y0 / PLAIN_PERIOD; vb = wallTop / PLAIN_PERIOD; } // short return: plain wall
      else if (house && (ri > 0 || i !== doorEdge)) { va = 1; vb = 1 + floors; }
      // the footing continues the wall below the floor line (same facade, so nothing shows where the ground is cut)
      // … but where more than a step of it shows, a foundation of plain concrete stands there
      const bare = y0 > 0.5 || slab ? 0 : Math.min(groundAt(cell, b, (ax * 5 + bx) / 6, (az * 5 + bz) / 6, dx, dz), groundAt(cell, b, (ax + bx * 5) / 6, (az + bz * 5) / 6, dx, dz)) < -0.35;
      if (bare) {
        const k = 150 + ((hv >>> 9) & 31), P = PLAIN_PERIOD, q = g.vf(lax, y0 - sk, laz, nx, 0, nz, k, k - 3, k - 9, 0, -sk / P, -1), r = g.vf(lbx, y0 - sk, lbz, nx, 0, nz, k, k - 3, k - 9, len / P, -sk / P, -1);
        const s = g.vf(lbx, y0, lbz, nx, 0, nz, k, k - 3, k - 9, len / P, 0, -1), t = g.vf(lax, y0, laz, nx, 0, nz, k, k - 3, k - 9, 0, 0, -1);
        g.tri(r, q, t); g.tri(r, t, s);
      }
      const yb = y0 > 0.5 ? y0 : bare ? y0 : y0 - sk, vs = y0 > 0.5 ? va : bare ? va : va - sk / (st === -1 ? PLAIN_PERIOD : floorH);
      const b0 = g.vf(lax, yb, laz, nx, 0, nz, tr, tg, tbl, 0, vs, st), b1 = g.vf(lbx, yb, lbz, nx, 0, nz, tr, tg, tbl, u1, vs, st);
      const t1 = g.vf(lbx, wallTop, lbz, nx, 0, nz, tr, tg, tbl, u1, vb, st), t0 = g.vf(lax, wallTop, laz, nx, 0, nz, tr, tg, tbl, 0, vb, st);
      g.tri(b1, b0, t0); g.tri(b1, t0, t1);
    }
  }
  if (gable) {
    const rc = ROOF_TILE[(hv >>> 12) % ROOF_TILE.length];
    // ridge runs along the longer side, between the midpoints of the two shorter edges
    const k = l0 >= l1 ? 0 : 1; // index of first vertex of a long edge
    const P = (q) => [ring[((q + k) % 4) * 2] - ox, ring[((q + k) % 4) * 2 + 1] - oz];
    const p0 = P(0), p1 = P(1), p2 = P(2), p3 = P(3);
    const m0x = (p3[0] + p0[0]) / 2, m0z = (p3[1] + p0[1]) / 2, m1x = (p1[0] + p2[0]) / 2, m1z = (p1[1] + p2[1]) / 2;
    const slope = (pa, pb, mbx, mbz, max, maz) => {
      // quad pa → pb (eave) → ridge(mb) → ridge(ma); tile courses run along the eave
      const ux = pb[0] - pa[0], uz = pb[1] - pa[1], vx = max - pa[0], vy = h - eave, vz = maz - pa[1];
      let nx = -uz * vy, ny = uz * vx - ux * vz, nz = ux * vy; // u × v with u.y = 0
      let flip = false;
      if (ny < 0) { nx = -nx; ny = -ny; nz = -nz; flip = true; }
      const l = Math.sqrt(nx * nx + ny * ny + nz * nz) || 1; nx /= l; ny /= l; nz /= l;
      const ul = Math.sqrt(ux * ux + uz * uz) / ROOF_TILE_PERIOD, vl = Math.sqrt(vx * vx + vy * vy + vz * vz) / ROOF_TILE_PERIOD;
      const a = g.vf(pa[0], eave, pa[1], nx, ny, nz, rc[0], rc[1], rc[2], 0, 0, -3), b2 = g.vf(pb[0], eave, pb[1], nx, ny, nz, rc[0], rc[1], rc[2], ul, 0, -3);
      const c = g.vf(mbx, h, mbz, nx, ny, nz, rc[0], rc[1], rc[2], ul, vl, -3), d = g.vf(max, h, maz, nx, ny, nz, rc[0], rc[1], rc[2], 0, vl, -3);
      if (flip) g.quad(a, d, c, b2); else g.quad(a, b2, c, d);
    };
    slope(p0, p1, m1x, m1z, m0x, m0z);
    slope(p2, p3, m0x, m0z, m1x, m1z);
    const gab = (pa, pb, mx, mz) => { // vertical gable triangle above the short wall pa → pb
      const dx = pb[0] - pa[0], dz = pb[1] - pa[1], l = Math.sqrt(dx * dx + dz * dz) || 1, nx = dz / l, nz = -dx / l, e = eave / PLAIN_PERIOD;
      const a = g.vf(pa[0], eave, pa[1], nx, 0, nz, tr, tg, tbl, 0, e, -1), b2 = g.vf(pb[0], eave, pb[1], nx, 0, nz, tr, tg, tbl, l / PLAIN_PERIOD, e, -1), c = g.vf(mx, h, mz, nx, 0, nz, tr, tg, tbl, l / PLAIN_PERIOD / 2, h / PLAIN_PERIOD, -1);
      g.tri(b2, a, c);
    };
    gab(p1, p2, m1x, m1z); gab(p3, p0, m0x, m0z);
  } else {
    // flat roofs: waterproofing sheet; low sheds and houses that did not get a gable keep the darker sheet-metal tones
    const rc = house ? ROOF_TILE[(hv >>> 12) % ROOF_TILE.length] : ROOF_FLAT[(hv >>> 12) % ROOF_FLAT.length];
    roofPoly(g, ring, b.holes, ox, oz, h, rc, false, -2);
    // roof-top plant room on larger flat roofs
    if (h * HREAL > 14 && b.area * AREAL > 260 && !b.holes.length && ((hv >>> 5) & 3) !== 0) {
      const s = Math.min(7, Math.sqrt(b.area) * 0.22), ph = 2.2 + ((hv >>> 8) & 3) * 0.5;
      const px = b.cx - ox, pz = b.cz - oz;
      if (pointInRingAbs(ring, b.cx - s, b.cz - s) && pointInRingAbs(ring, b.cx + s, b.cz + s) && pointInRingAbs(ring, b.cx - s, b.cz + s) && pointInRingAbs(ring, b.cx + s, b.cz - s)) {
        const wc = style === STYLE.GLASS ? TINT_OFFICE[(hv >>> 8) % TINT_OFFICE.length] : [Math.min(255, tr * 0.9), Math.min(255, tg * 0.9), Math.min(255, tbl * 0.9)];
        box(g, px - s, pz - s, px + s, pz + s, h, h + ph, wc, rc);
      }
    }
  }
  if (y0 > 0.5) roofPoly(g, ring, b.holes, ox, oz, y0, ROOF_BOTTOM, true, -1);
  // (the columns of a storey over tracks: js/railhouses.js)
  if (b.cols) for (let i = 0, K = b.cols; i < K.length; i += 4) box(g, K[i] - ox - K[i + 3], K[i + 1] - oz - K[i + 3], K[i] - ox + K[i + 3], K[i + 1] - oz + K[i + 3], K[i + 2] - b.baseY - 0.6, y0, COLUMN, COLUMN);
}
// A body of bare concrete round a court whose planted roof climbs along it (b.rise: [angle in degrees, height]…, js/housetops.js); where an expressway
// passes through its walls they are open. The heights of the roof are data; the plants on it only stand for a garden, none of them is a real one.
function buildRise(g, b, ox, oz, cell) {
  const R = b.rise, cx = b.holes[0].reduce((s, v, i) => s + (i & 1 ? 0 : v), 0) / (b.holes[0].length / 2), cz = b.holes[0].reduce((s, v, i) => s + (i & 1 ? v : 0), 0) / (b.holes[0].length / 2), base = b.baseY, P = PLAIN_PERIOD, RAD = Math.PI / 180;
  const reach = (ring, a) => {      // how far the outline is from the middle in direction a
    const ux = Math.cos(a), uz = Math.sin(a); let far = 0;
    for (let i = 0, j = ring.length - 2; i < ring.length; j = i, i += 2) {
      const px = ring[j] - cx, pz = ring[j + 1] - cz, ex = ring[i] - ring[j], ez = ring[i + 1] - ring[j + 1], D = ux * ez - uz * ex;
      if (Math.abs(D) < 1e-9) continue;
      const t = (px * ez - pz * ex) / D, q = (px * uz - pz * ux) / D;
      if (q >= 0 && q <= 1 && t > far) far = t;
    }
    return far;
  };
  const roads = [];
  for (const d of cell.decks) if (d.motor && d.ey) for (let i = 0; i + 1 < d.ey.length; i++) roads.push([d.pts[i * 2], d.pts[i * 2 + 1], d.pts[i * 2 + 2], d.pts[i * 2 + 3], d.ey[i], d.ey[i + 1], d.width / 2 + 0.6]);
  const open = (x, z) => {          // what the expressways take out of a wall there: [from, to]… upwards
    const out = [];
    for (const [ax, az, ex, ez, y0, y1, hw] of roads) {
      const dx = ex - ax, dz = ez - az, l = dx * dx + dz * dz || 1, t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / l));
      if (Math.hypot(ax + dx * t - x, az + dz * t - z) < hw) { const y = y0 + (y1 - y0) * t; out.push([y - 1.8, y + 5.4]); }
    }
    out.sort((a, c) => a[0] - c[0]);
    for (let i = 1; i < out.length; i++) if (out[i][0] < out[i - 1][1] + 0.8) { out[i - 1][1] = Math.max(out[i - 1][1], out[i][1]); out.splice(i--, 1); }
    return out;
  };
  const wall = (ax, az, bx, bz, nx, nz, a0, b0, a1, b1, u, k) => {      // a → b, from a0/b0 up to a1/b1
    const l = Math.hypot(bx - ax, bz - az) / P, v = (x, y, z, q) => g.vf(x - ox, y - base, z - oz, nx, 0, nz, k, k - 3, k - 9, q, (y - base) / P, -1);
    const p = v(ax, a0, az, u), q = v(bx, b0, bz, u + l), r = v(bx, b1, bz, u + l), s = v(ax, a1, az, u);
    if ((bz - az) * nx - (bx - ax) * nz > 0) { g.tri(q, p, s); g.tri(q, s, r); } else { g.tri(p, q, s); g.tri(q, r, s); }
  };
  const both = (A, B, y0, y1, u) => {
    const dx = B[0] - A[0], dz = B[1] - A[1], l = Math.hypot(dx, dz) || 1; let nx = dz / l, nz = -dx / l;
    const cut = open((A[0] + B[0]) / 2, (A[1] + B[1]) / 2); let lo = base - SKIRT;
    const piece = (from, a1, b1) => { wall(A[0], A[1], B[0], B[1], nx, nz, from, from, a1, b1, u, 176); wall(A[0], A[1], B[0], B[1], -nx, -nz, from, from, a1, b1, u, 96); };
    for (const [c0, c1] of cut) { const t = Math.min(c0, y0, y1); if (t > lo + 0.1) piece(lo, t, t); lo = Math.max(lo, c1); }
    if (Math.min(y0, y1) + PARA > lo) piece(lo, y0 + PARA, y1 + PARA);
  };
  const PARA = 1.1, STEP = 2.5, at = (a, ring) => { const r = reach(ring, a * RAD); return [cx + Math.cos(a * RAD) * r, cz + Math.sin(a * RAD) * r]; };
  const flat = (A, B, D, E, ya, yb, c, code, per, dy) => {
    const v = (p, y) => g.vf(p[0] - ox, y - base + dy, p[1] - oz, 0, 1, 0, c[0], c[1], c[2], (((p[0] % 512) + 512) % 512) / per, (((p[1] % 512) + 512) % 512) / per, code), a = v(A, ya), q = v(B, yb), r = v(D, yb), s = v(E, ya);
    const up = (B[0] - A[0]) * (D[1] - A[1]) - (B[1] - A[1]) * (D[0] - A[0]) < 0;
    if (up) { g.tri(a, q, r); g.tri(a, r, s); } else { g.tri(a, r, q); g.tri(a, s, r); }
  };
  const mix = (p, q, t) => [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t];
  let u = 0;
  for (let k = 0; k + 3 < R.length; k += 2) {
    const n = Math.max(1, Math.round((R[k + 2] - R[k]) / STEP));
    for (let i = 0; i < n; i++) {
      const s0 = i / n, s1 = (i + 1) / n, a0 = R[k] + (R[k + 2] - R[k]) * s0, a1 = R[k] + (R[k + 2] - R[k]) * s1, y0 = R[k + 1] + (R[k + 3] - R[k + 1]) * s0, y1 = R[k + 1] + (R[k + 3] - R[k + 1]) * s1;
      const o0 = at(a0, b.ring), o1 = at(a1, b.ring), i0 = at(a0, b.holes[0]), i1 = at(a1, b.holes[0]);
      both(o0, o1, y0, y1, u); both(i1, i0, y1, y0, u); u += Math.hypot(o1[0] - o0[0], o1[1] - o0[1]) / P;
      flat(i0, i1, mix(i1, o1, 0.42), mix(i0, o0, 0.42), y0, y1, GARDEN, -1, P, 0); flat(mix(i0, o0, 0.42), mix(i1, o1, 0.42), mix(i1, o1, 0.58), mix(i0, o0, 0.58), y0, y1, PATHWAY, -2, ROOF_FLAT_PERIOD, 0); flat(mix(i0, o0, 0.58), mix(i1, o1, 0.58), o1, o0, y0, y1, GARDEN, -1, P, 0);
      for (const t of [0.2, 0.78]) { const h = hash2(o0[0] * t, i0[1]); if (h % 5 < 3) bush(g, mix(i0, o0, t + (h >>> 8) % 100 / 900), (y0 + y1) / 2 - base, 0.9 + (h >>> 16) % 100 / 70, ox, oz, h); }
    }
  }
  // the end walls: the low end of the roof against the high one
  const a = R[0], e = at(a, b.holes[0]), f = at(a, b.ring), d = Math.hypot(f[0] - e[0], f[1] - e[1]) || 1, top = R[R.length - 1] + PARA;
  for (let i = 0; i < 6; i++) {
    const p = mix(e, f, i / 6), q = mix(e, f, (i + 1) / 6), nx = (f[1] - e[1]) / d, nz = -(f[0] - e[0]) / d; let lo = R[1];
    for (const [c0, c1] of open((p[0] + q[0]) / 2, (p[1] + q[1]) / 2)) { if (c1 < lo) continue; if (c0 > lo) for (const s of [1, -1]) wall(p[0], p[1], q[0], q[1], nx * s, nz * s, lo, lo, c0, c0, 0, s > 0 ? 176 : 172); lo = c1; }
    if (top > lo) for (const s of [1, -1]) wall(p[0], p[1], q[0], q[1], nx * s, nz * s, lo, lo, top, top, 0, s > 0 ? 176 : 172);
  }
}
const GARDEN = [92, 118, 64], PATHWAY = [172, 164, 148];
function bush(g, p, y, r, ox, oz, h) {      // a crown of five sides on the ground
  const c = [[74, 104, 52], [88, 122, 60], [66, 96, 58]][h % 3], x = p[0] - ox, z = p[1] - oz, n = 5, H = r * (1.3 + (h >>> 4) % 10 / 12);
  for (let i = 0; i < n; i++) {
    const a = i / n * Math.PI * 2, e = (i + 1) / n * Math.PI * 2, m = (a + e) / 2, k = 0.86 + 0.14 * Math.cos(m), v = (X, Y, Z, ny) => g.vf(X, Y, Z, Math.cos(m) * 0.8, ny, Math.sin(m) * 0.8, c[0] * k, c[1] * k, c[2] * k, 0, 0, -1);
    const A = v(x + Math.cos(a) * r, y + H * 0.45, z + Math.sin(a) * r, 0.5), B = v(x + Math.cos(e) * r, y + H * 0.45, z + Math.sin(e) * r, 0.5), T = v(x, y + H, z, 0.7), F = v(x + Math.cos(a) * r * 0.6, y - 0.1, z + Math.sin(a) * r * 0.6, 0), G = v(x + Math.cos(e) * r * 0.6, y - 0.1, z + Math.sin(e) * r * 0.6, 0);
    g.tri(A, T, B); g.tri(F, A, B); g.tri(F, B, G);
  }
}
// horizontal cap; code −2 = flat-roof layer, −1 = plain (soffits). uv anchored to the world so it does not depend on the cell
function roofPoly(g, ring, holes, ox, oz, y, c, down, code) {
  const n = ring.length >> 1;
  TS.length = 0;
  for (let i = 0; i < n; i++) TS.push(ring[i * 2] - ox, ring[i * 2 + 1] - oz);
  let hi = null;
  if (holes.length) { hi = []; for (let h = 0; h < holes.length; h++) { hi.push(TS.length >> 1); const hr = holes[h]; for (let i = 0; i < hr.length; i++) TS.push(hr[i] - (i & 1 ? oz : ox)); } }
  const tris = triangulate(TS, hi), base = g.nv, ny = down ? -1 : 1, per = code === -2 ? ROOF_FLAT_PERIOD : PLAIN_PERIOD;
  const uo = ((ox % per) + per) % per, wo = ((oz % per) + per) % per;
  for (let i = 0; i < TS.length; i += 2) g.vf(TS[i], y, TS[i + 1], 0, ny, 0, c[0], c[1], c[2], (TS[i] + uo) / per, (TS[i + 1] + wo) / per, code);
  for (let i = 0; i < tris.length; i += 3) {
    const a = tris[i], bb = tris[i + 1], cc = tris[i + 2];
    const s = (TS[bb * 2] - TS[a * 2]) * (TS[cc * 2 + 1] - TS[a * 2 + 1]) - (TS[cc * 2] - TS[a * 2]) * (TS[bb * 2 + 1] - TS[a * 2 + 1]);
    if ((s < 0) !== down) g.tri(base + a, base + bb, base + cc); else g.tri(base + a, base + cc, base + bb);
  }
}
// axis-aligned plant-room box on a roof (plain walls + flat-roof top)
function box(g, x0, z0, x1, z1, y0, y1, cs, ct) {
  const P = PLAIN_PERIOD, vh = (y1 - y0) / P;
  const side = (ax, az, bx, bz, nx, nz) => { // outward normal (nx,nz); a→b such that outside is on the left
    const ul = (Math.abs(bx - ax) + Math.abs(bz - az)) / P;
    const b0 = g.vf(ax, y0, az, nx, 0, nz, cs[0], cs[1], cs[2], 0, 0, -1), b1 = g.vf(bx, y0, bz, nx, 0, nz, cs[0], cs[1], cs[2], ul, 0, -1);
    const t1 = g.vf(bx, y1, bz, nx, 0, nz, cs[0], cs[1], cs[2], ul, vh, -1), t0 = g.vf(ax, y1, az, nx, 0, nz, cs[0], cs[1], cs[2], 0, vh, -1);
    g.tri(b1, b0, t0); g.tri(b1, t0, t1);
  };
  side(x0, z0, x1, z0, 0, -1); side(x1, z0, x1, z1, 1, 0); side(x1, z1, x0, z1, 0, 1); side(x0, z1, x0, z0, -1, 0);
  const R = ROOF_FLAT_PERIOD, V = (x, z) => g.vf(x, y1, z, 0, 1, 0, ct[0], ct[1], ct[2], x / R, z / R, -2);
  const a = V(x0, z0), b = V(x0, z1), c = V(x1, z1), d = V(x1, z0);
  g.quad(a, b, c, d);
}

// ---------------------------------------------------------------------------------------------
// Roads
// ---------------------------------------------------------------------------------------------
const Y_MARK = 0.062, Y_AREA = 0.016, Y_BALLAST = 0.07, Y_SW = 0.15, FENCE_H = 1.25;

// true when the middle of a path lies in a wooded / park area of the cell
function inGreen(cell, pts, n) {
  const k = (n >> 1) * 2, x = n > 2 ? pts[k] : (pts[0] + pts[2]) / 2, z = n > 2 ? pts[k + 1] : (pts[1] + pts[3]) / 2, gr = cell.green;
  for (let i = 0; i < gr.length; i++) if ((gr[i].kind === 'park' || gr[i].kind === 'wood') && pointInRingAbs(gr[i].ring, x, z)) return true;
  return false;
}
function inArea(cell, pts, n) {
  const k = (n >> 1) * 2, x = n > 2 ? pts[k] : (pts[0] + pts[2]) / 2, z = n > 2 ? pts[k + 1] : (pts[1] + pts[3]) / 2, ar = cell.areas;
  for (let i = 0; i < ar.length; i++) if (ar[i].kind === 'pedestrian' && pointInRingAbs(ar[i].ring, x, z)) return true;
  return false;
}
const roadColour = (rd) => (rd.surface === 'unpaved' || (rd.cls === 'service' && rd.sub === 'track' && rd.surface !== 'paved') ? C.track : rd.cls === 'service' ? C.service : rd.cls === 'minor' ? C.asphaltMinor : C.asphalt);
// ballast with sleepers and rails along the prepared line
function layTrack(g, n, hw) {
  layBallast(g, n, hw);
  layRails(g, n);
}
function layBallast(g, n, hw) { ribbon(g, n, -hw, hw, Y_BALLAST, C.ballast, null, 0, GROUND_PERIOD[GROUND.TRACK], 0.5 - hw / TRACK_ACROSS, 0.5 + hw / TRACK_ACROSS); }
function layRails(g, n) {
  for (let s = -1; s <= 1; s += 2) {
    const o = s * 0.72;
    ribbon(g, n, o - 0.05, o + 0.05, Y_RAIL, C.railTop);
    wallStrip(g, n, o + 0.05, Y_BALLAST, Y_RAIL, 1, C.rail);
    wallStrip(g, n, o - 0.05, Y_BALLAST, Y_RAIL, -1, C.rail);
  }
}
// a track fastened to a concrete slab (newer viaducts): the slab between the rails, the rails; and the runway of a guideway
// transit (rubber tyres on two concrete strips, no rails). On a monorail beam nothing is laid: the beam is the track
function laySlabTrack(g, n) { ribbon(g, n, -1.15, 1.15, Y_BALLAST - 0.03, C.spTop); layRails(g, n); }
function layGuideway(g, n) { for (let s = -1; s <= 1; s += 2) ribbon(g, n, s * 0.85 - 0.32, s * 0.85 + 0.32, Y_BALLAST - 0.02, C.spConc); }
// the line of a piece of track whose ends follow the edge of a carriageway (k0, k1: how much further along the track that
// comes per metre to the left; NaN: a plain end), prepared for the ribbons. Returns its heights
function prepTrack(L, cell, hw, dip) {
  let p = L.pts, y = L.y;
  const m = y.length, s = [0];
  for (let i = 1; i < m; i++) s.push(s[i - 1] + Math.hypot(p[i * 2] - p[i * 2 - 2], p[i * 2 + 1] - p[i * 2 - 1]));
  const len = s[m - 1], a = L.k0 === L.k0, b = L.k1 === L.k1, ra = a ? Math.abs(L.k0) * hw + 0.6 : 0, rb = b ? Math.abs(L.k1) * hw + 0.6 : 0;
  if (a || b) {                                            // (a point where the slanting end begins, none within it)
    const P = [], Y = [], put = (t) => { let k = 0; while (k < m - 2 && s[k + 1] < t) k++; const f = s[k + 1] > s[k] ? (t - s[k]) / (s[k + 1] - s[k]) : 0; P.push(p[k * 2] + (p[k * 2 + 2] - p[k * 2]) * f, p[k * 2 + 1] + (p[k * 2 + 3] - p[k * 2 + 1]) * f); Y.push(y[k] + (y[k + 1] - y[k]) * f); };
    put(0);
    if (ra + rb < len - 0.2) {
      if (a) put(ra);
      for (let i = 1; i < m - 1; i++) if (s[i] > ra + 0.1 && s[i] < len - rb - 0.1) { P.push(p[i * 2], p[i * 2 + 1]); Y.push(y[i]); }
      if (b) put(len - rb);
    } else if (dip) put(len / 2);
    put(len);
    p = P; y = Y;
  }
  const n = y.length;
  prep(p, n, cell.ox, cell.oz);
  for (const [i, j, k] of [[0, 1, L.k0], [n - 1, n - 2, L.k1]]) {
    if (!k) continue;                                      // (0 or none)
    const g = i ? 1 : -1, dx = (p[i * 2] - p[j * 2]) * g, dz = (p[i * 2 + 1] - p[j * 2 + 1]) * g, l = Math.sqrt(dx * dx + dz * dz) || 1;
    MXS[i] += dx / l * k; MZS[i] += dz / l * k;
  }
  if (dip) { y = Array.from(y); if (a) y[0] -= dip; if (b) y[n - 1] -= dip; }
  return y;
}
// Rails let into a carriageway (a level crossing, a tram in its street): panels, grooves and rail heads, level with the road
const Y_PANEL = 0.066;
function buildPaved(g, L, cell) {
  const n = prepTrack(L, cell, L.rd.width / 2, 0).length;
  if (n < 2) return;
  ribbon(g, n, -1.15, 1.15, Y_PANEL, C.crossing);
  for (let s = -1; s <= 1; s += 2) {
    const o = s * 0.72, i = s * 0.635;
    ribbon(g, n, o - 0.05, o + 0.05, Y_FLUSH, C.railTop);
    ribbon(g, n, i - 0.035, i + 0.035, Y_FLUSH, C.rail);
  }
}
// One track on the ground at its own level (cell.tracks: js/beds.js), a body of ballast whose shoulders reach down into the ground
const SHOULDER = 0.55, RAIL_LIP = 0.4;       // (RAIL_LIP: the edge of a railway bridge beside the ballast, where its fence stands)
function buildTrack(g, L, cell) {
  const hw = L.rd.width / 2;
  if (L.y.length < 2) return;
  let ys = L.y;
  if (L.kind === 'air') {                                  // a street passes below: a plain slab under the ballast, as wide as a bridge (buildSpan)
    if (spanOwns(cell, { pts: L.pts, ey: ys })) return;
    const n = ys.length, w = hw + RAIL_LIP;
    prep(L.pts, n, cell.ox, cell.oz);
    ribbonDown(g, n, -w, w, C.deckUnder, ys, -SLAB);
    for (let s = -1; s <= 1; s += 2) wallStrip(g, n, s * w, 0, 0, s, C.deckSide, ys, -SLAB, 0);
    ribbon(g, n, hw, w, 0, C.deck, ys, 0);
    ribbon(g, n, -w, -hw, 0, C.deck, ys, 0);
    return;
  }
  if (L.kind === 'flat') { prep(L.pts, ys.length, cell.ox, cell.oz); DECK = ys; layTrack(g, ys.length, hw); DECK = null; return; }      // … the ballast on it
  if (L.k0 === L.k0 || L.k1 === L.k1) { DECK = prepTrack(L, cell, hw, Y_RAIL - Y_FLUSH); layRails(g, DECK.length); }      // (the rails go down to the road)
  else { prep(L.pts, ys.length, cell.ox, cell.oz); DECK = ys; layRails(g, ys.length); }
  if (L.k0 === L.k0 || L.k1 === L.k1) ys = prepTrack(L, cell, hw, 0);
  const n = ys.length;
  DECK = ys;
  layBallast(g, n, hw);
  DECK = null;
  const c = C.luRail, b0 = g.nv, w = SHOULDER * 1.1, nl = 1 / Math.sqrt(1 + 1.21), nu = 1.1 * nl;
  g.use(c);
  for (let s = -1; s <= 1; s += 2) for (let i = 0; i < n; i++) {
    const x = LP[i * 2], z = LP[i * 2 + 1], mx = MXS[i] * s, mz = MZS[i] * s, ml = Math.sqrt(mx * mx + mz * mz) || 1;
    g.v(x + mx * hw, ys[i] + Y_BALLAST, z + mz * hw, mx / ml * nl, nu, mz / ml * nl, c[0], c[1], c[2]);
    g.v(x + mx * (hw + w), ys[i] + Y_BALLAST - SHOULDER, z + mz * (hw + w), mx / ml * nl, nu, mz / ml * nl, c[0], c[1], c[2]);
  }
  for (let q = 0; q < 2; q++) for (let i = 0; i < n - 1; i++) { const k = b0 + (q * n + i) * 2; if (q) { g.tri(k + 1, k, k + 2); g.tri(k + 1, k + 2, k + 3); } else { g.tri(k, k + 1, k + 2); g.tri(k + 2, k + 1, k + 3); } }
}
// What lies in the openings along the tracks (cell.beds: js/beds.js): gravel beds, slopes, retaining walls, tunnel mouths
const PORTAL_H = 5.3;
// The faces beside the tracks come in short pieces (cut wherever the ground or a bed has a corner): those that go on straight are drawn as one.
function* joined(W) {
  let r = null, mid = [];
  for (const w of W) {
    if (r && r.k === w.k && Math.abs(r.b[0] - w.a[0]) < 0.002 && Math.abs(r.b[1] - w.a[1]) < 0.002 && Math.abs(r.b[2] - w.a[2]) < 0.005 && Math.abs(r.b[3] - w.a[3]) < 0.005 && Math.abs(r.s1 - w.s0) < 0.005 && r.nx * w.nx + r.nz * w.nz > 0.99995) {
      const a = r.a, b = w.b, l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
      mid.push(w.a);
      if (mid.every((p) => { const t = Math.hypot(p[0] - a[0], p[1] - a[1]) / l; for (let i = 0; i < 4; i++) if (Math.abs(a[i] + (b[i] - a[i]) * t - p[i]) > 0.01) return false; return true; })) {
        r = { a, b, k: r.k, nx: r.nx, nz: r.nz, s0: r.s0, s1: w.s1 };
        continue;
      }
    }
    if (r) yield r;
    r = w; mid = [];
  }
  if (r) yield r;
}
function buildBeds(g, cell) {
  const B = cell.beds, ox = cell.ox, oz = cell.oz, grass = cell.tw.rural ? C.meadow : C.lawn;
  for (const q of B.quads) {
    if (!q.own) continue;
    const c = q.k === BED ? C.luRail : q.k === GRASS ? grass : C.coping, p = q.p, y = q.y, ax = p[4] - p[0], ay = y[2] - y[0], az = p[5] - p[1], bx = p[6] - p[2], by = y[3] - y[1], bz = p[7] - p[3];
    let nx = ay * bz - az * by, ny = az * bx - ax * bz, nz = ax * by - ay * bx;
    const l = Math.sqrt(nx * nx + ny * ny + nz * nz);
    if (l < 1e-4) continue;
    const up = ny > 0, f = (up ? 1 : -1) / l;
    nx *= f; ny *= f; nz *= f;
    g.use(c);
    const k = g.nv;
    for (let i = 0; i < 4; i++) g.v(p[i * 2] - ox, y[i], p[i * 2 + 1] - oz, nx, ny, nz, c[0], c[1], c[2]);
    if (up) g.quad(k, k + 1, k + 2, k + 3); else g.quad(k, k + 3, k + 2, k + 1);
  }
  const face = (w, a0, a1, b0, b1, c, laid) => {
    if (a1 - a0 < 1e-3 && b1 - b0 < 1e-3) return;
    const a = w.a, b = w.b, k = g.nv, u0 = Math.floor(w.s0 / WALLP), v0 = Math.ceil(a1 / WALLP);
    g.use(c);
    for (let e = 0; e < 2; e++) for (let q = 0; q < 2; q++) {
      const p = e ? b : a, y = e ? (q ? b1 : b0) : q ? a1 : a0, f = q ? 1 : 0.9, i = g.v(p[0] - ox, y, p[1] - oz, w.nx, 0, w.nz, c[0] * f, c[1] * f, c[2] * f);
      if (laid) g.uv(i, (e ? w.s1 : w.s0) / WALLP - u0, v0 - y / WALLP);
    }
    if ((b[0] - a[0]) * w.nz - (b[1] - a[1]) * w.nx > 0) { g.tri(k, k + 2, k + 3); g.tri(k, k + 3, k + 1); } else { g.tri(k, k + 3, k + 2); g.tri(k, k + 1, k + 3); }
  };
  for (const w of joined(B.walls)) {
    const a = w.a, b = w.b;
    if (w.k !== PORTAL) { face(w, a[2], a[3], b[2], b[3], C.revet, true); continue; }
    const ma = Math.min(a[3] - 0.5, a[2] + PORTAL_H), mb = Math.min(b[3] - 0.5, b[2] + PORTAL_H);
    face(w, a[2], ma, b[2], mb, C.portal, false);
    face(w, ma, a[3], mb, b[3], C.revet, true);
  }
}
// Where a bridge ends and the way goes on in a slightly other direction a wedge stays open between the two on the outer side
// of the bend: it is filled here, on the ground, or on the bridge where that goes on as another way. p: the deck part, e: which
// of its ends.
function buildBend(g, p, e, cell) {
  const n = p.pts.length >> 1, i = e ? n - 1 : 0, k = e ? n - 2 : 1, x = p.pts[i * 2], z = p.pts[i * 2 + 1], path = p.cls === 'path', up = !p.touch[e];
  let next = null, f = 1, vx = 0, vz = 0;
  for (const rd of cell.roads) for (const q of rd.parts || [rd]) {
    if (q === p || !q.ey === up || q.tunnel || q.skip || (q.cls === 'path') !== path || q.cls === 'rail' || q.cls === 'transit') continue;
    const m = q.pts.length >> 1;
    for (let s = 1; s >= -1; s -= 2) {
      const a = s > 0 ? 0 : m - 1, b = s > 0 ? 1 : m - 2;
      if (m < 2 || Math.abs(q.pts[a * 2] - x) > 0.12 || Math.abs(q.pts[a * 2 + 1] - z) > 0.12) continue;
      if (next) return;                                    // (a junction)
      next = q; f = s; vx = q.pts[b * 2] - x; vz = q.pts[b * 2 + 1] - z;
    }
  }
  if (!next || (up && (next.di < p.di || (next.di === p.di && next.s0 < p.s0)))) return;      // (on the bridge: once for the two of them)
  let ux = x - p.pts[k * 2], uz = z - p.pts[k * 2 + 1];
  const lu = Math.sqrt(ux * ux + uz * uz), lv = Math.sqrt(vx * vx + vz * vz);
  if (lu < 1e-3 || lv < 1e-3) return;
  ux /= lu; uz /= lu; vx /= lv; vz /= lv;
  const turn = vx * uz - vz * ux;                          // > 0: to the left
  if (Math.abs(turn) < (up ? 0.01 / (p.width / 2 + p.sidewalk) : 0.01) || ux * vx + uz * vz < 0.5) return;      // (a bridge: no slit of 1 cm)
  const s = turn > 0 ? -1 : 1, own = e ? s : -s, side = s * f, hu = p.width / 2, hv = next.width / 2;
  const su = p.sidewalk && (p.swSide !== 1 || own > 0) ? p.sidewalk : 0, sv = next.sidewalk && (next.swSide !== 1 || side > 0) ? next.sidewalk : 0;
  const at = (dx, dz, w) => [x + dz * s * w - cell.ox, z - dx * s * w - cell.oz], y0 = up ? p.ey[i] : 0;
  const fill = (c, y, P, down) => {
    const base = g.nv;
    g.use(c);
    for (const q of P) g.v(q[0], y + y0, q[1], 0, down ? -1 : 1, 0, c[0], c[1], c[2]);
    for (let q = 1; q + 1 < P.length; q++) {
      const a = (P[q][0] - P[0][0]) * (P[q + 1][1] - P[0][1]) - (P[q + 1][0] - P[0][0]) * (P[q][1] - P[0][1]);
      if (Math.abs(a) < 1e-4) continue;
      if (a < 0 !== !!down) g.tri(base, base + q, base + q + 1); else g.tri(base, base + q + 1, base + q);
    }
  };
  const a0 = at(ux, uz, hu), a1 = at(vx, vz, hv);
  fill(path ? pathColour(next, cell) : roadColour(next), path ? Y_PATH : ROAD_Y[next.cls] || 0.03, [[x - cell.ox, z - cell.oz], a0, a1]);
  if (su || sv) fill(C.sidewalk, Y_SW, [a0, at(ux, uz, hu + su), at(vx, vz, hv + sv), a1]);
  if (!up) return;
  const lip = path ? 0.1 : 0.24, b0 = at(ux, uz, hu + su), b1 = at(vx, vz, hv + sv), c0 = at(ux, uz, hu + su + lip), c1 = at(vx, vz, hv + sv + lip);      // the edge and the underside of the slab
  const top = su || sv ? Y_SW : path ? Y_PATH : ROAD_Y[next.cls] || 0.03, c = C.deckSide, mx = (c0[0] + c1[0]) / 2 + cell.ox - x, mz = (c0[1] + c1[1]) / 2 + cell.oz - z, m = Math.sqrt(mx * mx + mz * mz) || 1;
  fill(C.deck, top, [b0, c0, c1, b1]);
  fill(C.deckUnder, -p.th, [[x - cell.ox, z - cell.oz], c0, c1], true);
  g.use(c);
  const v = (q, h) => g.v(q[0], y0 + h, q[1], mx / m, 0, mz / m, c[0], c[1], c[2]), i0 = v(c0, -p.th), i1 = v(c1, -p.th), i2 = v(c1, top), i3 = v(c0, top);
  if ((c1[0] - c0[0]) * mz - (c1[1] - c0[1]) * mx > 0) { g.tri(i0, i2, i1); g.tri(i0, i3, i2); } else { g.tri(i0, i1, i2); g.tri(i0, i2, i3); }
}
// real surface tag first; untagged hiking paths are earth, untagged footways through woods and parks fine gravel
function pathColour(rd, cell) {
  const n = rd.pts.length >> 1, sub = rd.sub;
  if (cell.areas.length && inArea(cell, rd.pts, n)) return C.pedestrian;    // crossing a paved square: same stone as the square
  if (rd.surface === 'unpaved') return C.pathSoil;
  if (rd.surface !== 'paved') {
    if (sub === 'path' || sub === 'bridleway') return C.pathSoil;
    if (sub === 'cycleway') return C.cycle;
    return cell.green.length && inGreen(cell, rd.pts, n) ? C.pathGravel : C.path;
  }
  return sub === 'cycleway' ? C.cycle : C.path;
}
function buildRoad(g, ge, rd, cell) {
  if (rd.tunnel || rd.stepped) return;                      // (stepped: a stair with real steps, js/stairs.js)
  if (rd.parts) {                                          // partly a bridge: each part where it lies
    for (const p of rd.parts) {
      if (!p.ey) { p.len = rd.len; buildRoad(g, ge, p, cell); continue; }
      if (!ge || p.skip) continue;
      const whole = Object.assign({}, p, { parts: null, len: rd.len });
      DECK = p.ey;
      const v0 = ge.nv;
      buildRoad(ge, null, whole, cell);
      DECK = null;
      if (p.lowPart) { if (p.dark) for (let k = v0 * 3; k < ge.nv * 3; k++) ge.c[k] *= 0.55; continue; }      // (its walls: js/lowways.js)
      buildSpan(ge, p, cell);
      if (rd.cls !== 'rail' && rd.cls !== 'transit') for (let e = 0; e < 2; e++) buildBend(p.touch[e] ? g : ge, p, e, cell);
    }
    return;
  }
  const n = rd.pts.length >> 1, ox = cell.ox, oz = cell.oz, hw = rd.width / 2, jx = cell.junctionBoxes;
  if (n < 2) return;
  prep(rd.pts, n, ox, oz);
  const cls = rd.cls;
  if (cls === 'rail' || cls === 'transit') {
    const form = DECK ? trackForm(cell, rd) : 'ballast';   // (on a deck: what the line is laid on there, js/spans.js)
    if (form === 'ballast') layTrack(g, n, hw); else if (form === 'slab') laySlabTrack(g, n); else if (form === 'guideway') layGuideway(g, n);
    return;
  }
  if (cls === 'path') {
    const sub = rd.sub;
    const SP = GROUND_PERIOD[GROUND.STRIP];
    if (sub === 'steps') ribbon(g, n, -hw, hw, Y_PATH, C.steps, null, 0, SP, BAND.STEPS * 0.25 + 0.04, BAND.STEPS * 0.25 + 0.21);
    else if (sub === 'pier') ribbon(g, n, -hw, hw, Y_PATH, C.pier, null, 0, SP, BAND.PLANKS * 0.25 + 0.04, BAND.PLANKS * 0.25 + 0.21);
    else if (sub === 'pedestrian') ribbon(g, n, -hw, hw, Y_PATH + 0.004, rd.surface === 'unpaved' ? C.pathGravel : C.pedestrian);
    else ribbon(g, n, -hw, hw, Y_PATH, pathColour(rd, cell));
    return;
  }
  const y = ROAD_Y[cls] || 0.03;
  ribbon(g, n, -hw, hw, y, roadColour(rd));
  if (cls === 'service' || rd.len < 3) return;
  if (cls === 'minor') {
    if (rd.width >= 4.4 * WF && rd.sub !== 'alley') { paint(g, n, hw - 0.5, 0.13, 6, 0, Y_MARK, C.white, jx, ox, oz); paint(g, n, -(hw - 0.5), 0.13, 6, 0, Y_MARK, C.white, jx, ox, oz); }
    return;
  }
  // The markings follow the carriageway this block really has (the tile worker fits it between the frontages), not
  // the class: one lane per ≈ 3 m of width, as on real Japanese streets (lanes are 3.0–3.25 m, 2.75 m at the least).
  if (rd.width < 4.4 * WF) return;                       // a single-track lane carries no lines
  paint(g, n, hw - 0.35, 0.15, 6, 0, Y_MARK, C.white, jx, ox, oz);
  paint(g, n, -(hw - 0.35), 0.15, 6, 0, Y_MARK, C.white, jx, ox, oz);
  if (rd.oneway) {
    const lanes = Math.min(6, Math.max(1, Math.floor((rd.width - 0.45 * WF) / (3 * WF)))), lw = (rd.width - 0.7) / lanes;
    for (let l = 1; l < lanes; l++) paint(g, n, -hw + 0.35 + lw * l, 0.14, 5, 5, Y_MARK, C.white, jx, ox, oz);
  } else if (rd.width >= 5.5 * WF) {                     // two lanes of 2.75 m: room for a centre line
    const per = Math.min(4, Math.max(1, Math.floor((hw - 0.2 * WF) / (2.9 * WF))));   // lanes per direction
    if (per > 1) paint(g, n, 0, 0.18, 6, 0, Y_MARK, C.yellow, jx, ox, oz);
    else if (cls === 'tertiary') paint(g, n, 0, 0.14, 5, 5, Y_MARK, C.white, jx, ox, oz);
    else paint(g, n, 0, 0.16, 6, 0, Y_MARK, C.yellow, jx, ox, oz);
    for (let l = 1; l < per; l++) {
      const o = (hw - 0.35) * l / per;
      paint(g, n, o, 0.14, 5, 5, Y_MARK, C.white, jx, ox, oz);
      paint(g, n, -o, 0.14, 5, 5, Y_MARK, C.white, jx, ox, oz);
    }
  }
}
// The ways on the ground under a viaduct around an absolute point: straight pieces [x, z, ux, uz, length, way]. Only their
// flanks count (no end caps), so ways joined end to end do not see each other.
function waysUnder(ways, x, z, R) {
  const out = [];
  for (const rd of ways) {
    const p = rd.pts, m = R + rd.width / 2 + (rd.sidewalk || 0);
    if (x < rd.x0 - m || x > rd.x1 + m || z < rd.z0 - m || z > rd.z1 + m) continue;
    for (let i = 0; i + 3 < p.length; i += 2) {
      const ax = p[i], az = p[i + 1], ex = p[i + 2] - ax, ez = p[i + 3] - az, l = Math.sqrt(ex * ex + ez * ez);
      if (l < 1e-3) continue;
      const ux = ex / l, uz = ez / l, rx = x - ax, rz = z - az, t = rx * ux + rz * uz, d = rx * uz - rz * ux;
      if (t > -R && t < l + R && d < m && d > -m) out.push(ax, az, ux, uz, l, rd);
    }
  }
  return out;
}
// the buildings of the cell around an absolute point that reach down to the ground
function buildingsUnder(cell, x, z, R) {
  const out = [];
  for (const b of cell.buildings) {
    if (b.minH >= 2.4) continue;
    const r = b.ring;
    let x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity;
    for (let i = 0; i < r.length; i += 2) { if (r[i] < x0) x0 = r[i]; if (r[i] > x1) x1 = r[i]; if (r[i + 1] < z0) z0 = r[i + 1]; if (r[i + 1] > z1) z1 = r[i + 1]; }
    if (x > x0 - R && x < x1 + R && z > z0 - R && z < z1 + R) out.push(r);
  }
  return out;
}
// Room beside a column that stands at an absolute place, a along (ux, uz) and w across it: −1 when it would stand in a
// carriageway or on a track, 0 in a building, else the widest strip it leaves free of the narrowest pavement or path it
// stands on (99: on none). The 1 m median strip on the right-hand edge of each half of a divided road is free for it.
function columnRoom(S, B, x, z, ux, uz, a, w) {
  let room = 99;
  for (let i = 0; i < S.length; i += 6) {
    const rx = x - S[i], rz = z - S[i + 1], sx = S[i + 2], sz = S[i + 3], l = S[i + 4], rd = S[i + 5];
    const c = Math.abs(ux * sx + uz * sz), q = Math.abs(ux * sz - uz * sx), t = rx * sx + rz * sz, over = t < 0 ? -t : t > l ? t - l : 0;
    if (over > c * a + q * w + 0.4) continue;
    const d = rx * sz - rz * sx, e = q * a + c * w, half = rd.width / 2, cls = rd.cls;      // d > 0 on the left of the way
    if (cls === 'path' || cls === 'service') {
      if ((d > 0 ? d : -d) - e < half - 0.05) room = Math.min(room, Math.max(half - d - e, half + d - e));
      continue;
    }
    const m = d >= 0 ? d : -d, one = d < 0 && rd.swSide === 1;
    if (m - (one ? half - 1 : half) - e < 0.05) return -1;
    const sw = one ? 0 : rd.sidewalk || 0;
    if (sw > 0 && m - e < half + sw - 0.05) room = Math.min(room, Math.max(m - half - e, half + sw - m - e));
  }
  for (let i = 0; i < B.length && room > 0; i++) {
    for (let k = 0; k < 5; k++) { const p = k ? (k & 1 ? a : -a) : 0, q = k ? (k > 2 ? w : -w) : 0; if (pointInRingAbs(B[i], x + ux * p + uz * q, z + uz * p - ux * q)) { room = 0; break; } }
  }
  return room < 0 ? 0 : room;
}
// ---------------------------------------------------------------------------------------------
// Open water: the sheet itself, its banks, railings
// ---------------------------------------------------------------------------------------------
// water level at an absolute position of the cell (NaN: no water there)
function levelUnder(cell, x, z) {
  const W = cell.water;
  for (let i = 0; i < W.length; i++) if (pointInRingAbs(W[i], x, z)) return cell.tw.level(cell.waterBody[i], x, z);
  return NaN;
}
// colour of a body of water: the murky olive of a city river, the algae green of a moat, the grey-blue of the bay, the clear
// green of a reservoir and of a mountain stream
const WATER_COL = {};
function waterColour(k) {
  const c = k.cls === POOL ? 0x58b4cf : k.moat ? 0x47583f : k.cls === SEA ? 0x35505a : k.cls === STILL ? (k.rural && k.area > 60000 ? 0x246254 : 0x465a44)
    : k.rural ? 0x4f7a76 : k.width > 60 ? 0x445a5c : 0x434f3f;
  return WATER_COL[c] || (WATER_COL[c] = col(c));
}
function buildWater(g, cell) {
  const O = cell.opening, ox = cell.ox, oz = cell.oz, lat = cell.lat, looks = new Map();
  const look = (b) => { let k = looks.get(b); if (!k) { k = cell.tw.look(b); k.c = waterColour(k); looks.set(b, k); } return k; };
  // (kept in lr: 50 × the tangent of the angle at which the far bank is seen from the middle of the water)
  const put = (k) => (x, z, y) => { g.rk = Math.max(0, Math.min(255, Math.round(50 * (lat.heightAt(x + ox, z + oz) - y) / Math.max(4, k.width * 0.6)))); const i = g.v(x, y, z, 0, 1, 0, k.c[0], k.c[1], k.c[2]); g.rk = 0; return i; };
  g.use(C.ground); g.av = null;
  for (const s of O.surf) { const f = put(look(s.b)); fillOutline(g, s.ring, s.y, ox, oz, f); waterHem(g, s.ring, s.y, ox, oz, f); }
  for (const q of O.quads) {
    const P = clipRect(q.p, q.y, cell.x0, cell.z0, cell.x1, cell.z1), f = put(look(q.b));
    if (!P) continue;
    let a2 = 0;
    for (let i = 0, j = P.length - 1; i < P.length; j = i++) a2 += P[j][0] * P[i][1] - P[i][0] * P[j][1];
    const v = P.map((p) => f(p[0] - ox, p[1] - oz, p[2]));
    for (let i = 1; i + 1 < v.length; i++) if (a2 < 0) g.tri(v[0], v[i], v[i + 1]); else g.tri(v[0], v[i + 1], v[i]);
  }
}
// grass on the banks that the map leaves blank (js/water.js: lawns)
function fillLawns(g, cell) {
  const L = cell.lawns, c = C.lawn, ox = cell.ox, oz = cell.oz;
  g.use(c);
  for (let o = 0; o < L.length; o += 8) for (const T of [[0, 2, 4], [0, 4, 6]]) {
    const P = clipRect([L[o + T[0]], L[o + T[0] + 1], L[o + T[1]], L[o + T[1] + 1], L[o + T[2]], L[o + T[2] + 1]], LAWN_Y, cell.x0, cell.z0, cell.x1, cell.z1);
    if (!P) continue;
    let a2 = 0;
    for (let i = 0, j = P.length - 1; i < P.length; j = i++) a2 += P[j][0] * P[i][1] - P[i][0] * P[j][1];
    if (Math.abs(a2) < 0.02) continue;
    const v = P.map((p) => g.v(p[0] - ox, 0.002, p[1] - oz, 0, 1, 0, c[0], c[1], c[2]));
    for (let i = 1; i + 1 < v.length; i++) if (a2 < 0) g.tri(v[0], v[i], v[i + 1]); else g.tri(v[0], v[i + 1], v[i]);
  }
}
const LAWN_Y = [0, 0, 0];

// Profile of a shore piece: its points and every place where the ground beside it bends — position (absolute), height of the
// ground, water level, length along the shore, and the offset vector towards the land (mitred at corners); BK 1 = a new
// stretch starts there.
let BN = 0, BX = new Float64Array(256), BZ = new Float64Array(256), BY = new Float64Array(256), BW = new Float64Array(256), BS = new Float64Array(256), BMX = new Float64Array(256), BMZ = new Float64Array(256), BK = new Uint8Array(256);
function shoreLine(S, cell) {
  const lat = cell.lat, P = S.P, N = P.length >> 1, i0 = S.i0;
  BN = 0;
  const push = (x, z, w, s, mx, mz, k) => {
    if (BN === BX.length) {
      const up = (a) => { const b = new a.constructor(a.length * 2); b.set(a); return b; };
      BX = up(BX); BZ = up(BZ); BY = up(BY); BW = up(BW); BS = up(BS); BMX = up(BMX); BMZ = up(BMZ); BK = up(BK);
    }
    BX[BN] = x; BZ[BN] = z; BY[BN] = lat.heightAt(x, z); BW[BN] = w; BS[BN] = s; BMX[BN] = mx; BMZ[BN] = mz; BK[BN++] = k;
  };
  // land normal of the piece k → k + 1
  const nx = [0, 0, 0], nz = [0, 0, 0];
  const norm = (k, q) => {
    nx[q] = nz[q] = 0;
    if (k < 0 || k + 1 >= N) return 0;
    const ex = P[k * 2 + 2] - P[k * 2], ez = P[k * 2 + 3] - P[k * 2 + 1], l = Math.sqrt(ex * ex + ez * ez);
    if (l > 1e-6) { nx[q] = ez / l; nz[q] = -ex / l; }
    return l;
  };
  const mitre = (a, b) => {
    let mx = nx[a] + nx[b], mz = nz[a] + nz[b];
    const l = Math.sqrt(mx * mx + mz * mz);
    if (l < 1e-3) return [nx[b], nz[b]];
    mx /= l; mz /= l;
    const f = 1 / Math.max(0.5, mx * nx[b] + mz * nz[b]);
    return [mx * f, mz * f];
  };
  let s = S.s0, joined = false;
  for (let k = 0; k < i0; k++) s += norm(k, 0);
  for (let k = i0; k + 1 < i0 + S.n; k++) {
    norm(k - 1, 0); norm(k + 1, 2);
    const l = norm(k, 1);
    if (l < 1e-6) continue;
    const ax = P[k * 2], az = P[k * 2 + 1], ex = P[k * 2 + 2] - ax, ez = P[k * 2 + 3] - az, T = footLine(lat, ax, az, ax + ex, az + ez);
    if (!T) { joined = false; s += l; continue; }
    const wa = S.lv[k - i0], wb = S.lv[k - i0 + 1], ma = mitre(0, 1), mb = mitre(2, 1);
    for (let q = 0; q < T.length; q++) {
      const t = T[q];
      if (q === 0 && joined && t === 0) continue;
      const m = t <= 0 ? ma : t >= 1 ? mb : null;
      push(ax + ex * t, az + ez * t, wa + (wb - wa) * t, s + l * t, m ? m[0] : nx[1], m ? m[1] : nz[1], q === 0 ? 1 : 0);
    }
    joined = T[T.length - 1] >= 1;
    s += l;
  }
}
// The flat top of a bank, a little below the ground that lies on it: it shows where the edge of the ground is rounded at a corner
// (js/opening.js), and where two waters come so close together that no ground is left between them. On a slope it falls off
// towards the land, or it would come through the ground between two of its points.
// (rim: the wall stands up to BT there, with a flat coping)
const TOPW = 0.5;
function bankTop(g, cell, c, laid, rim, tone) {
  const ox = cell.ox, oz = cell.oz, lat = cell.lat;
  g.use(c);
  for (let i = 1; i < BN; i++) {
    if (BK[i]) continue;
    if (tone) g.use(c = tone[i]);
    const base = g.nv, u0 = Math.floor(BS[i - 1] / WALLP);
    for (let k = i - 1; k <= i; k++) for (let e = 0; e < 2; e++) {
      const o = e ? TOPW : rim ? -FRONT : 0, x = BX[k] + BMX[k] * o, z = BZ[k] + BMZ[k] * o, h = e ? lat.heightAt(x, z) : 0, y = rim && BT[k] - BY[k] > 0.02 ? BT[k] : e ? Math.min(h, BY[k]) - 0.04 - Math.min(0.4, 0.7 * Math.abs(h - BY[k])) : BY[k] - 0.01;
      const v = g.v(x - ox, y, z - oz, 0, 1, 0, c[0], c[1], c[2]);
      if (laid) g.uv(v, BS[k] / WALLP - u0, TOPW * e / WALLP);
    }
    g.tri(base, base + 2, base + 3); g.tri(base, base + 3, base + 1);
    if (!rim || (BT[i - 1] - BY[i - 1] <= 0.02 && BT[i] - BY[i] <= 0.02)) continue;
    const b = g.nv;                                        // (its face towards the land)
    for (let k = i - 1; k <= i; k++) for (let e = 0; e < 2; e++) {
      const x = BX[k] + BMX[k] * TOPW, z = BZ[k] + BMZ[k] * TOPW, l = Math.sqrt(BMX[k] * BMX[k] + BMZ[k] * BMZ[k]) || 1, h = lat.heightAt(x, z), t = BT[k] - BY[k] > 0.02 ? BT[k] : h - 0.05, y = e ? Math.min(h, t) - 0.12 : t;
      const v = g.v(x - ox, y, z - oz, BMX[k] / l, 0, BMZ[k] / l, c[0], c[1], c[2]);
      if (laid) g.uv(v, BS[k] / WALLP - u0, 1 - (y - BY[k]) / WALLP);
    }
    g.tri(b, b + 2, b + 3); g.tri(b, b + 3, b + 1);
  }
}
// The upper edge of a stone wall. Where a slope comes down to it, the ground beside it rises and falls a little from one square
// of the surface to the next; the wall stands up to an even line above that, at most RIM higher than the ground.
const RIM = 0.6, FRONT = 0.08, RIMS = new WeakMap();      // (FRONT: how far it stands out in front of the edge of the ground, or that would show on it as a line)
let BT = new Float64Array(256);
function rimLine(S, cell) {
  if (BT.length < BX.length) BT = new Float64Array(BX.length);
  let T = RIMS.get(S.P);
  if (!T) RIMS.set(S.P, T = evenLine(S.P, cell.lat));
  const m = T.length;
  for (let i = 0; i < BN; i++) {
    const t = Math.max(0, Math.min(m - 1.001, BS[i] - S.s0)), q = Math.floor(t), y = m > 1 ? T[q] + (T[q + 1] - T[q]) * (t - q) : BY[i];
    BT[i] = BY[i] + Math.max(0, Math.min(RIM, y - BY[i])) * Math.min(1, t / 4, (m - 1.001 - t) / 4);        // (nothing at the ends: the next cell knows only its own part)
  }
}
// an even line over the heights along P, one value per metre
function evenLine(P, lat) {
  const N = P.length >> 1, c = new Float64Array(N);
  for (let i = 1; i < N; i++) c[i] = c[i - 1] + Math.sqrt((P[i * 2] - P[i * 2 - 2]) ** 2 + (P[i * 2 + 1] - P[i * 2 - 1]) ** 2);
  const L = c[N - 1], m = Math.floor(L) + 1, h = new Float64Array(m), B = new Float64Array(m), r = new Float64Array(m), d = new Float64Array(m);
  for (let q = 0, k = 0; q < m; q++) {
    while (k < N - 2 && c[k + 1] < q) k++;
    const f = c[k + 1] > c[k] ? Math.min(1, (q - c[k]) / (c[k + 1] - c[k])) : 0;
    h[q] = lat.heightAt(Math.max(lat.x0, Math.min(lat.x1, P[k * 2] + (P[k * 2 + 2] - P[k * 2]) * f)), Math.max(lat.z0, Math.min(lat.z1, P[k * 2 + 1] + (P[k * 2 + 3] - P[k * 2 + 1]) * f)));
  }
  // what stands out of the mean over 10 m to either side: its hollows up to 16 m long are filled
  const mean = (a, q, w) => { const n = Math.min(w, q, m - 1 - q); let s = 0, t = 0; for (let i = -n; i <= n; i++) { const v = n + 1 - Math.abs(i); s += v * a[q + i]; t += v; } return s / t; };
  const over = (a, q, w, f) => { let v = a[q]; for (let i = Math.max(0, q - w); i <= Math.min(m - 1, q + w); i++) v = f(v, a[i]); return v; };
  for (let q = 0; q < m; q++) { B[q] = mean(h, q, 10); r[q] = h[q] - B[q]; }
  for (let q = 0; q < m; q++) d[q] = over(r, q, 8, Math.max);
  for (let q = 0; q < m; q++) r[q] = over(d, q, 8, Math.min);
  for (let q = 0; q < m; q++) h[q] = B[q] + mean(r, q, 3);
  return h;
}
const ROWY = new Float64Array(4), ROWF = [[1, 1, 1], [0.93, 0.93, 0.92], [0.56, 0.61, 0.47], [0.5, 0.56, 0.42]];
const WALLP = 6;   // metres per repeat of the wall textures
// the step between two waters (S.top, S.lv: the level of the higher and of the lower one)
function buildStep(g, S, cell) {
  const p = S.p, c = cell.tw.rural ? C.bankGravel : C.revet;
  g.use(c);
  let s = 0;
  for (let k = 0; k + 1 < S.n; k++) {
    const ax = p[k * 2], az = p[k * 2 + 1], ex = p[k * 2 + 2] - ax, ez = p[k * 2 + 3] - az, l = Math.sqrt(ex * ex + ez * ez), T = l > 1e-5 ? footLine(cell.lat, ax, az, ax + ex, az + ez) : null;
    if (T) {
      const base = g.nv, u0 = Math.floor(s / WALLP), v0 = Math.ceil(S.top[k] / WALLP);
      for (const t of [T[0], T[T.length - 1]]) {
        const w = S.lv[k] + (S.lv[k + 1] - S.lv[k]) * t, top = Math.max(S.top[k] + (S.top[k + 1] - S.top[k]) * t, w - 0.5);
        for (let q = 0; q < 2; q++) {
          const y = q ? Math.min(w, top) - 0.6 : top, f = ROWF[q ? 2 : 1], v = g.v(ax + ex * t - cell.ox, y, az + ez * t - cell.oz, -ez / l, 0, ex / l, c[0] * f[0], c[1] * f[1], c[2] * f[2]);
          g.uv(v, (s + l * t) / WALLP - u0, v0 - y / WALLP);
        }
      }
      g.tri(base + 1, base + 3, base + 2); g.tri(base + 1, base + 2, base);
    }
    s += l;
  }
}
// The rim of a pool or a fountain basin (profile from shoreLine): a low kerb all around, higher where the ground lies below the water
const KERB_W = 0.3;
function poolRim(g, cell) {
  const ox = cell.ox, oz = cell.oz, c = C.poolWall, k = C.coping, top = (i) => Math.max(BY[i] + 0.1, BW[i] + 0.12);
  for (let i = 1; i < BN; i++) {
    if (BK[i]) continue;
    const a = i - 1, ex = BX[i] - BX[a], ez = BZ[i] - BZ[a], l = Math.sqrt(ex * ex + ez * ez);
    if (l < 1e-5) continue;
    const nx = -ez / l, nz = ex / l, ya = top(a), yb = top(i);
    const quad = (col, f, o0, h0, h1, o1, h2, h3, mx, my, mz) => {
      const b = g.nv;
      g.use(col);
      for (const [q, o, y] of [[a, o0, h0], [i, o0, h1], [i, o1, h2], [a, o1, h3]]) g.v(BX[q] + BMX[q] * o - ox, y, BZ[q] + BMZ[q] * o - oz, mx, my, mz, col[0] * f, col[1] * f, col[2] * f);
      g.tri(b, b + 1, b + 2); g.tri(b, b + 2, b + 3);
    };
    quad(c, 1, 0, BW[a] - 0.6, BW[i] - 0.6, 0, yb, ya, nx, 0, nz);                        // towards the water
    quad(k, 1, 0, ya, yb, KERB_W, yb, ya, 0, 1, 0);                                        // its top
    quad(k, 0.85, KERB_W, ya, yb, KERB_W, BY[i] - 0.5, BY[a] - 0.5, -nx, 0, -nz);          // towards the land
  }
}
const TURN = 0.4;
function buildShore(g, S, cell) {
  if (S.face === FACE.WEIR) { buildStep(g, S, cell); return; }
  shoreLine(S, cell);
  const ox = cell.ox, oz = cell.oz, F = S.face;
  if (S.rail) { bankRailing(g, cell); return; }
  if (F === FACE.CONCRETE || F === FACE.STONE || F === FACE.POOL) {
    const c = F === FACE.STONE ? C.masonry : F === FACE.POOL ? C.poolWall : C.revet, laid = c.mt >= ALIGNED || F !== FACE.POOL;
    const rim = F === FACE.STONE, out = rim ? FRONT : 0;
    if (rim) rimLine(S, cell);
    if (F === FACE.POOL) { poolRim(g, cell); return; }
    bankTop(g, cell, c, laid, rim);
    g.use(c);
    for (let i = 1; i < BN; i++) {
      if (BK[i]) continue;
      const a = i - 1, ex = BX[i] - BX[a], ez = BZ[i] - BZ[a], l = Math.sqrt(ex * ex + ez * ez);
      if (l < 1e-5) continue;
      const nx = -ez / l, nz = ex / l, base = g.nv, u0 = Math.floor(BS[a] / WALLP), v0 = Math.ceil(BY[a] / WALLP);
      for (let e = 0; e < 2; e++) {
        const k = e ? i : a, w = BW[k], top = Math.max(rim ? BT[k] : BY[k], w + 0.05), h = top - w;
        ROWY[0] = top; ROWY[1] = w + Math.min(1, h * 0.5); ROWY[2] = w + Math.min(0.3, h * 0.25); ROWY[3] = w - 0.6;
        for (let q = 0; q < 4; q++) {
          const f = ROWF[q], v = g.v(BX[k] - BMX[k] * out - ox, ROWY[q], BZ[k] - BMZ[k] * out - oz, nx, 0, nz, c[0] * f[0], c[1] * f[1], c[2] * f[2]);
          if (laid) g.uv(v, BS[k] / WALLP - u0, v0 - ROWY[q] / WALLP);
        }
      }
      for (let q = 0; q < 3; q++) { const t0 = base + q, b0 = t0 + 1, t1 = t0 + 4, b1 = t0 + 5; g.tri(b0, b1, t1); g.tri(b0, t1, t0); }
    }
    // At its ends it turns into the land: the same shore in the next map tile, or the wall of another body of water, begins
    // up to a hand's breadth to the side of it.
    if (BN > 1 && Math.abs(BX[0] - BX[BN - 1]) + Math.abs(BZ[0] - BZ[BN - 1]) > 0.02) for (let k = 0; k < BN; k++) {
      const first = !k || BK[k] === 1, last = k + 1 === BN || BK[k + 1] === 1;
      if (first === last) continue;
      const w = BW[k], top = Math.max(rim ? BT[k] : BY[k], w + 0.05) - 0.02, ax = BX[k] - BMX[k] * out - ox, az = BZ[k] - BMZ[k] * out - oz, bx = BX[k] + BMX[k] * TURN - ox, bz = BZ[k] + BMZ[k] * TURN - oz;
      for (let e = 0; e < 2; e++) {
        const s = e ? 1 : -1, nx = BMZ[k] * s, nz = -BMX[k] * s, base = g.nv, u = Math.floor(BS[k] / WALLP), v0 = Math.ceil(top / WALLP);
        for (const [x, z, y, f, a] of [[ax, az, top, 0, 0], [bx, bz, top, 0, TURN], [bx, bz, w - 0.6, 3, TURN], [ax, az, w - 0.6, 3, 0]]) {
          const v = g.v(x, y, z, nx, 0, nz, c[0] * ROWF[f][0], c[1] * ROWF[f][1], c[2] * ROWF[f][2]);
          if (laid) g.uv(v, (BS[k] + a) / WALLP - u, v0 - y / WALLP);
        }
        if (e) { g.tri(base, base + 2, base + 1); g.tri(base, base + 3, base + 2); } else { g.tri(base, base + 1, base + 2); g.tri(base, base + 2, base + 3); }
      }
    }
    return;
  }
  // a natural shore: the ground goes on down into the water
  const wide = cell.tw.width(S.b), c = F === FACE.SAND ? C.bankSand : F === FACE.GRAVEL || F === FACE.ROCK ? C.bankGravel : C.bankEarth, room = Math.max(0.5, wide * 0.22);
  // (where a wall takes over it draws in to a vertical face, so that nothing gapes between the two)
  const end = (s) => Math.max(0, Math.min(1, (s - S.t0) / TAPER, (S.t1 - s) / TAPER));
  const reach = (h) => Math.min(room, F === FACE.SAND ? Math.min(9, 7 * h + 1) : F === FACE.GRAVEL ? Math.min(4, 2.2 * h + 0.8) : Math.min(2.5, 1.4 * h + 0.6));
  if (cell.tw.rural && F !== FACE.SAND) {
    // (where another water cuts it off, the foot of the slope runs back to the corner)
    hillBank(g, S, cell, c, (k, h) => {
      const d = S.room ? Math.min(S.room(BX[k], BZ[k]), h + 0.3) : F === FACE.ROCK ? Math.min(room, 0.6 * h + 0.3) : Math.max(reach(h), Math.min(room, h + 0.3)), s = BS[k], l = Math.max(TAPER, d);
      return d * Math.max(0, Math.min(1, (s - S.t0) / l, (S.t1 - s) / l));
    });
    return;
  }
  bankTop(g, cell, c, false);
  g.use(c);
  for (let i = 1; i < BN; i++) {
    if (BK[i]) continue;
    const a = i - 1, ex = BX[i] - BX[a], ez = BZ[i] - BZ[a], l = Math.sqrt(ex * ex + ez * ez);
    if (l < 1e-5) continue;
    const base = g.nv, wx = -ez / l, wz = ex / l;
    for (let e = 0; e < 2; e++) {
      const k = e ? i : a, w = BW[k], h = Math.max(0.1, BY[k] - w), d = reach(h) * end(BS[k]), q = Math.sqrt(d * d + h * h), ny = d / q, nh = h / q, x = BX[k] - ox, z = BZ[k] - oz;
      g.v(x, w + h, z, wx * nh, ny, wz * nh, c[0], c[1], c[2]);
      g.v(x - BMX[k] * d * 0.85, w + h * 0.15, z - BMZ[k] * d * 0.85, wx * nh, ny, wz * nh, c[0] * 0.72, c[1] * 0.72, c[2] * 0.7);
      g.v(x - BMX[k] * d * 1.25, w - 0.35, z - BMZ[k] * d * 1.25, wx * nh, ny, wz * nh, c[0] * 0.5, c[1] * 0.52, c[2] * 0.46);
    }
    for (let q = 0; q < 2; q++) { const t0 = base + q, b0 = t0 + 1, t1 = t0 + 3, b1 = t0 + 4; g.tri(b0, b1, t1); g.tri(b0, t1, t0); }
  }
}
// what grows on the ground at a place in the hills: the colour of the topmost green there
function groundTone(cell, x, z) {
  let c = C.meadow;
  for (const gr of cell.green) { if (gr.kind !== 'wood' && c !== C.meadow) continue; if (pointInRingAbs(gr.ring, x, z)) { c = GREEN_COL[gr.tone] || C.grass; if (gr.kind === 'wood') break; } }
  return c;
}
// A bank in the hills: a slope, overgrown above, stones at the water. reach(k, h): how far it comes forward at point k, h its height.
function hillBank(g, S, cell, c, reach) {
  const ox = cell.ox, oz = cell.oz, tone = [];
  for (let k = 0, s = -Infinity; k < BN; k++) {        // (looked up every few metres)
    if (BK[k] || BS[k] - s > 6) { s = BS[k]; tone[k] = groundTone(cell, BX[k] + BMX[k], BZ[k] + BMZ[k]); } else tone[k] = tone[k - 1];
  }
  bankTop(g, cell, C.meadow, false, false, tone);
  for (let i = 1; i < BN; i++) {
    if (BK[i]) continue;
    const a = i - 1, ex = BX[i] - BX[a], ez = BZ[i] - BZ[a], l = Math.sqrt(ex * ex + ez * ez);
    if (l < 1e-5) continue;
    const wx = -ez / l, wz = ex / l;
    for (let part = 0; part < 2; part++) {
      const m = part ? c : tone[i], base = g.nv;
      g.use(m);
      for (let e = 0; e < 2; e++) {
        const k = e ? i : a, w = BW[k], h = Math.max(0.1, BY[k] - w), d = reach(k, h), q = Math.sqrt(d * d + h * h), ny = d / q, nh = h / q, x = BX[k] - ox, z = BZ[k] - oz;
        const row = (f, y, s) => g.v(x - BMX[k] * d * f, y, z - BMZ[k] * d * f, wx * nh, ny, wz * nh, m[0] * s, m[1] * s, m[2] * s);
        if (part) { row(0.5, w + h * 0.52, 0.9); row(0.85, w + h * 0.15, 0.78); row(1.25, w - 0.35, 0.55); } else { row(0, w + h, 1); row(0.5, w + h * 0.52, 0.86); }
      }
      const n = part ? 3 : 2;
      for (let q = 0; q + 1 < n; q++) { const t0 = base + q, b0 = t0 + 1, t1 = t0 + n, b1 = t1 + 1; g.tri(b0, b1, t1); g.tri(b0, t1, t0); }
    }
  }
}
// A straight piece of steel railing between two foot points (local x / z, absolute y); sa, sb: its place along the whole
// railing, which puts the posts (every 2 m) of successive pieces in one rhythm.
const POST = 2;
export function railPiece(g, ax, ay, az, bx, by, bz, sa, sb, H, c, plain) {
  const dx = bx - ax, dz = bz - az, l = Math.sqrt(dx * dx + dz * dz);
  if (l < 0.02) return;
  const ux = dx / l, uz = dz / l, nx = uz, nz = -ux, r = c[0], gg = c[1], b = c[2], dy = (by - ay) / l;
  const d = g.fine || g;                          // (rungs and posts are seen from near by only: js/structures.js)
  d.use(c); g.use(c);
  const strip = (o, h0, h1, s, to = g) => {               // vertical strip at side offset o, seen from side s
    const x0 = ax + nx * o, z0 = az + nz * o, x1 = bx + nx * o, z1 = bz + nz * o;
    const p = to.v(x0, ay + h0, z0, nx * s, 0, nz * s, r, gg, b), q = to.v(x1, by + h0, z1, nx * s, 0, nz * s, r, gg, b), u = to.v(x1, by + h1, z1, nx * s, 0, nz * s, r, gg, b), v = to.v(x0, ay + h1, z0, nx * s, 0, nz * s, r, gg, b);
    if (s > 0) { to.tri(q, p, v); to.tri(q, v, u); } else { to.tri(p, q, u); to.tri(p, u, v); }
  };
  if (!plain) for (let q = 1; q <= 3; q++) { const h = H * (0.06 + q * 0.22); strip(0, h, h + 0.03, 1, d); strip(0, h, h + 0.03, -1, d); }
  strip(0.035, H - 0.06, H, 1); strip(-0.035, H - 0.06, H, -1);
  const t0 = g.v(ax - nx * 0.035, ay + H, az - nz * 0.035, 0, 1, 0, r, gg, b), t1 = g.v(ax + nx * 0.035, ay + H, az + nz * 0.035, 0, 1, 0, r, gg, b);
  const t2 = g.v(bx - nx * 0.035, by + H, bz - nz * 0.035, 0, 1, 0, r, gg, b), t3 = g.v(bx + nx * 0.035, by + H, bz + nz * 0.035, 0, 1, 0, r, gg, b);
  g.tri(t1, t0, t2); g.tri(t1, t2, t3);
  const w = 0.028;
  for (let k = Math.ceil(sa / POST - 1e-6); k * POST < sb - 1e-6; k++) {
    const t = (k * POST - sa) / (sb - sa) * l, x = ax + ux * t, z = az + uz * t, y = ay + dy * t;
    for (let q = 0; q < 4; q++) {
      const fx = q === 0 ? nx : q === 1 ? ux : q === 2 ? -nx : -ux, fz = q === 0 ? nz : q === 1 ? uz : q === 2 ? -nz : -uz, sx = fz, sz = -fx;   // face normal, and its left
      const p0 = d.v(x + (fx + sx) * w, y - 0.05, z + (fz + sz) * w, fx, 0, fz, r, gg, b), p1 = d.v(x + (fx - sx) * w, y - 0.05, z + (fz - sz) * w, fx, 0, fz, r, gg, b);
      const p2 = d.v(x + (fx - sx) * w, y + H - 0.03, z + (fz - sz) * w, fx, 0, fz, r, gg, b), p3 = d.v(x + (fx + sx) * w, y + H - 0.03, z + (fz + sz) * w, fx, 0, fz, r, gg, b);
      d.tri(p0, p1, p2); d.tri(p0, p2, p3);
    }
  }
}
// the railing's paint changes from district to district
function railColour(x, z) { return RAIL_COL[hash2(Math.floor(x / 900) * 7.3, Math.floor(z / 900) * 3.1) % RAIL_COL.length]; }
const RAIL_DROP = 1.2, RAIL_H = 1.05, COPE_H = 0.1, COPE_W = 0.3;
// does the land behind the edge of a wall rise steeply at point i of the profile?
function steep(cell, i) {
  const x = BX[i] + BMX[i] * 3, z = BZ[i] + BMZ[i] * 3;
  return x >= cell.x0 && x <= cell.x1 && z >= cell.z0 && z <= cell.z1 && cell.lat.heightAt(x, z) - BY[i] > 1.2;
}
// along the edge of a river wall (profile from shoreLine): a concrete coping with a railing on it, where the drop is deep
function bankRailing(g, cell) {
  const ox = cell.ox, oz = cell.oz;
  for (let i = 1; i < BN; i++) {
    const a = i - 1;
    if (BK[i] || BY[a] - BW[a] < RAIL_DROP || BY[i] - BW[i] < RAIL_DROP) continue;
    if (steep(cell, a) && steep(cell, i)) continue;        // (nobody walks along the foot of a slope)
    const ex = BX[i] - BX[a], ez = BZ[i] - BZ[a], l = Math.sqrt(ex * ex + ez * ez);
    if (l < 1e-4) continue;
    const c = C.coping, nx = ez / l, nz = -ex / l, at = (k, o, y) => [BX[k] - ox + BMX[k] * o, y, BZ[k] - oz + BMZ[k] * o];
    g.use(c);
    const quad = (p, q, u, v, x, y, z) => { const i0 = g.v(p[0], p[1], p[2], x, y, z, c[0], c[1], c[2]), i1 = g.v(q[0], q[1], q[2], x, y, z, c[0], c[1], c[2]), i2 = g.v(u[0], u[1], u[2], x, y, z, c[0], c[1], c[2]), i3 = g.v(v[0], v[1], v[2], x, y, z, c[0], c[1], c[2]); g.quad(i0, i1, i2, i3); };
    const ya = BY[a], yb = BY[i], o0 = -0.03, o1 = COPE_W;
    quad(at(a, o0, ya - 0.08), at(i, o0, yb - 0.08), at(i, o0, yb + COPE_H), at(a, o0, ya + COPE_H), -nx, 0, -nz);       // towards the water
    quad(at(i, o1, yb - 0.1), at(a, o1, ya - 0.1), at(a, o1, ya + COPE_H), at(i, o1, yb + COPE_H), nx, 0, nz);           // towards the land
    quad(at(a, o1, ya + COPE_H), at(a, o0, ya + COPE_H), at(i, o0, yb + COPE_H), at(i, o1, yb + COPE_H), 0, 1, 0);       // top
    const p = at(a, 0.13, ya + COPE_H), q = at(i, 0.13, yb + COPE_H);
    railPiece(g, p[0], p[1], p[2], q[0], q[1], q[2], BS[a], BS[i], RAIL_H, railColour(BX[a], BZ[a]));
  }
}

// ---------------------------------------------------------------------------------------------
// Bridges: what carries a way over water or over a dip (js/water.js: decks; js/cellbuilder.js: _decks)
// ---------------------------------------------------------------------------------------------
const PARA_H = 1.05;
function strHash(t) { let h = 2166136261; for (let i = 0; i < t.length; i++) h = Math.imul(h ^ t.charCodeAt(i), 16777619); h ^= h >>> 13; return h >>> 0; }
// open air or water below a point beside a deck of height y
function dropBeside(cell, x, z, y) {
  if (inAnyRing(cell.water, x, z)) return true;
  if ((x < cell.x0 || x > cell.x1 || z < cell.z0 || z > cell.z1) && cell.tw.inWater(x, z)) return true;
  return y - cell.lat.heightAt(x, z) > 0.6 && !terraceAt(x, z, y);
}
// does deck part p lie on a bridge that is mapped as an area, over its full width? (That one has the slab and the railings.)
function onPlate(cell, p, hw) {
  const q = p.pts, y = p.ey;
  for (let i = 0; i + 1 < y.length; i++) {
    const dx = q[i * 2 + 2] - q[i * 2], dz = q[i * 2 + 3] - q[i * 2 + 1], l = Math.sqrt(dx * dx + dz * dz), x = (q[i * 2] + q[i * 2 + 2]) / 2, z = (q[i * 2 + 1] + q[i * 2 + 3]) / 2;
    if (l > 0.02) for (let s = -1; s <= 1; s += 2) if (!(Math.abs(cell.tw.plateAt(x + dz / l * hw * s, z - dx / l * hw * s) - (y[i] + y[i + 1]) / 2) < 0.4)) return false;
  }
  return true;
}
/**
 * The structure of one deck part p (its surface is drawn by buildRoad / buildWalk): slab with sides, underside and ends, and
 * along its open edges a parapet or a railing — none where another deck goes on beside it (a median, a footway). Here is
 * where the real structure of a bridge belongs: girders, arches, piers under p.pts at the heights p.ey (buildColumns: simple ones).
 */
function buildSpan(g, p, cell) {
  const n = p.pts.length >> 1, ox = cell.ox, oz = cell.oz, hw = p.width / 2, ys = p.ey;
  let th = p.th;
  const rail = p.cls === 'rail' || p.cls === 'transit', path = p.cls === 'path', l = hw + p.sidewalk, r = p.swSide === 1 ? hw : l;
  const lip = path ? 0.1 : rail ? RAIL_LIP : 0.24, road = path ? Y_PATH : rail ? 0 : ROAD_Y[p.cls] || 0.03, tl = p.sidewalk > 0 ? Y_SW : road, tr = p.swSide === 1 ? road : tl;
  if (n < 2 || (path && onPlate(cell, p, hw))) return;
  if (!path && spanOwns(cell, p)) return;                  // (its body is in the measured data: js/spans.js)
  prep(p.pts, n, ox, oz);
  const foot = path && p.known ? footDeck(cell, p) : null;       // (its paint, girders and railing: js/footways.js)
  if (foot) { th = foot.slab; girders(g, cell, p, foot, l, r); prep(p.pts, n, ox, oz); }
  ribbonDown(g, n, -r - lip, l + lip, C.deckUnder, ys, -th);
  const sc = foot ? foot.paint : C.deckSide;
  wallStrip(g, n, l + lip, 0, 0, 1, sc, ys, -th, tl);
  wallStrip(g, n, -r - lip, 0, 0, -1, sc, ys, -th, tr);
  ribbon(g, n, l, l + lip, 0, C.deck, ys, tl);
  ribbon(g, n, -r - lip, -r, 0, C.deck, ys, tr);
  if (!path && !rail && p.sidewalk > 0) ribbon(g, n, -r, l, 0, roadColour(p), ys, -0.12);      // (the slab itself: where two streets meet on a bridge, the pavements stop short of each other, and the water would show between them)
  const c = C.deckSide, ct = C.deck;
  for (let e = 0; e < 2; e++) {                    // the ends of the slab
    const i = e ? n - 1 : 0, k = e ? n - 2 : 0, dx = LP[k * 2 + 2] - LP[k * 2], dz = LP[k * 2 + 3] - LP[k * 2 + 1], L = Math.sqrt(dx * dx + dz * dz);
    if (L < 1e-3) continue;
    const f = e ? 1 : -1, ux = dx / L * f, uz = dz / L * f, lx = dz / L, lz = -dx / L, x = LP[i * 2], z = LP[i * 2 + 1], y = ys[i], a = -r - lip, b = l + lip;
    const face = (a, b, y0, ya, yb, nx, ny, nz, c) => {
      if (b - a < 0.01) return;
      g.use(c);
      const p0 = g.v(x + lx * a, y - y0, z + lz * a, nx, ny, nz, c[0], c[1], c[2]), p1 = g.v(x + lx * b, y - y0, z + lz * b, nx, ny, nz, c[0], c[1], c[2]);
      const p2 = g.v(x + lx * b, y + yb, z + lz * b, nx, ny, nz, c[0], c[1], c[2]), p3 = g.v(x + lx * a, y + ya, z + lz * a, nx, ny, nz, c[0], c[1], c[2]);
      if (e) { g.tri(p0, p1, p2); g.tri(p0, p2, p3); } else { g.tri(p1, p0, p3); g.tri(p1, p3, p2); }
    };
    if (!p.touch[e]) { face(a, b, th, tr, tl, ux, 0, uz, c); continue; }
    if (rail) continue;
    // where it runs into the ground: the ground may be a little lower at some place across the road. Its edge there looks like the road.
    const T = 0.3, w = path ? C.path : C.sidewalk;
    face(-hw, hw, T, road, road, 0, 1, 0, path ? w : roadColour(p));
    face(hw, b, T, tl, tl, 0, 1, 0, w);
    face(a, -hw, T, tr, tr, 0, 1, 0, w);
  }
  if (!path) { buildColumns(g, p, cell); prep(p.pts, n, ox, oz); }
  if (rail || p.sub === 'pier' || p.sub === 'platform') return;
  const h = strHash((p.name || '') + '|' + p.cls + '|' + (p.name ? '' : p.sub)), big = p.cls === 'motorway' || p.cls === 'trunk' || p.cls === 'primary' || p.cls === 'secondary';
  const solid = !path && (p.cls === 'motorway' || h % 100 < (big ? 55 : 30)), rc = RAIL_COL[(h >>> 8) % RAIL_COL.length];
  const steps = path && cell.decks.some((d) => { if (!d.stair || d.under) return false; for (let i = 0; i + 1 < n; i++) if (d.x1 > Math.min(p.pts[i * 2], p.pts[i * 2 + 2]) - l - 1 && d.x0 < Math.max(p.pts[i * 2], p.pts[i * 2 + 2]) + l + 1 && d.z1 > Math.min(p.pts[i * 2 + 1], p.pts[i * 2 + 3]) - l - 1 && d.z0 < Math.max(p.pts[i * 2 + 1], p.pts[i * 2 + 3]) + l + 1) return true; return false; });
  if (path) for (let e = 0; e < 2; e++) if (!p.touch[e]) {      // an end that leads nowhere (a door on the upper floor of a house, a bridge of another builder)
    const i = e ? n - 1 : 0, k = e ? n - 2 : 0, dx = LP[k * 2 + 2] - LP[k * 2], dz = LP[k * 2 + 3] - LP[k * 2 + 1], L = Math.hypot(dx, dz), f = e ? 1 : -1;
    if (L < 1e-3 || !deadEnd(cell, LP[i * 2] + ox, LP[i * 2 + 1] + oz, ys[i], dx / L * f, dz / L * f, hw)) continue;
    const lx = dz / L, lz = -dx / L, X = (o) => LP[i * 2] + lx * o - dx / L * f * 0.05, Z = (o) => LP[i * 2 + 1] + lz * o - dz / L * f * 0.05;
    railPiece(g, X(-r), ys[i] + road, Z(-r), X(l), ys[i] + road, Z(l), 0, l + r, foot ? foot.rail : 1.1, foot ? foot.paint : rc);
  }
  const run = path ? [0, 1].map(() => railRun((ax, ay, az, bx, by, bz, sa, sb) => railPiece(g, ax, ay, az, bx, by, bz, sa, sb, foot ? foot.rail : 1.1, foot ? foot.paint : rc))) : null;
  let arc = p.s0;
  for (let i = 0; i < n - 1; i++) {
    const L = CUM[i + 1] - CUM[i];
    if (L < 0.02) { arc += L; continue; }
    const dx = (LP[i * 2 + 2] - LP[i * 2]) / L, dz = (LP[i * 2 + 3] - LP[i * 2 + 1]) / L, m = Math.max(1, Math.ceil(L / (steps ? 0.8 : 5)));
    for (let s = 1; s >= -1; s -= 2) {
      const e = s > 0 ? l : r, nx = dz * s, nz = -dx * s, top = s > 0 ? tl : tr;
      let from = -1;
      for (let q = 0; q <= m; q++) {
        let open = false;
        if (q < m) {
          const t = (q + 0.5) / m, x = LP[i * 2] + dx * L * t + ox, z = LP[i * 2 + 1] + dz * L * t + oz, y = ys[i] + (ys[i + 1] - ys[i]) * t;
          open = dropBeside(cell, x + nx * (e + 0.5), z + nz * (e + 0.5), y);
          for (const o of p.swSide === 1 && s < 0 ? [0.4, 2.5, 5, 8] : [0.4, 2.5]) open = open && !cell.tw.beside(p.di, x + nx * (e + o), z + nz * (e + o), y, 0.1);
          if (open && steps) open = !floorAt(cell, x + nx * (e + 0.45), z + nz * (e + 0.45), y, true);
        }
        if (open) { if (from < 0) from = q; continue; }
        if (from < 0) continue;
        const t0 = from / m, t1 = q / m;
        from = -1;
        // the edge from t0 to t1 (offset vectors run from mitre to mitre)
        const at = (t, o, y) => { const mx = MXS[i] + (MXS[i + 1] - MXS[i]) * t, mz = MZS[i] + (MZS[i + 1] - MZS[i]) * t; return [LP[i * 2] + dx * L * t + mx * s * o, ys[i] + (ys[i + 1] - ys[i]) * t + y, LP[i * 2 + 1] + dz * L * t + mz * s * o]; };
        if (path) {
          const a = at(t0, e + 0.04, top), b = at(t1, e + 0.04, top);
          run[s > 0 ? 0 : 1].add(a[0], a[1], a[2], b[0], b[1], b[2], arc + L * t0, arc + L * t1);
          continue;
        }
        const H = top + (solid ? PARA_H : 0.2);
        const quad = (a, b, d, f, x, y, z, k) => { const i0 = g.v(a[0], a[1], a[2], x, y, z, k[0], k[1], k[2]), i1 = g.v(b[0], b[1], b[2], x, y, z, k[0], k[1], k[2]), i2 = g.v(d[0], d[1], d[2], x, y, z, k[0], k[1], k[2]), i3 = g.v(f[0], f[1], f[2], x, y, z, k[0], k[1], k[2]); if (s > 0) g.quad(i0, i1, i2, i3); else g.quad(i3, i2, i1, i0); };
        g.use(c);
        quad(at(t0, e, top), at(t1, e, top), at(t1, e, H), at(t0, e, H), -nx, 0, -nz, c);                                   // towards the way
        quad(at(t1, e + lip, top - 0.02), at(t0, e + lip, top - 0.02), at(t0, e + lip, H), at(t1, e + lip, H), nx, 0, nz, c);     // outside
        g.use(ct);
        quad(at(t0, e, H), at(t1, e, H), at(t1, e + lip, H), at(t0, e + lip, H), 0, 1, 0, ct);
        g.use(c);
        if (t0 > 0 || i === 0) quad(at(t0, e + lip, top), at(t0, e, top), at(t0, e, H), at(t0, e + lip, H), -dx, 0, -dz, c);
        if (t1 < 1 || i === n - 2) quad(at(t1, e, top), at(t1, e + lip, top), at(t1, e + lip, H), at(t1, e, H), dx, 0, dz, c);
        if (!solid) {
          const a = at(t0, e + lip / 2, H), b = at(t1, e + lip / 2, H);
          railPiece(g, a[0], a[1], a[2], b[0], b[1], b[2], arc + L * t0, arc + L * t1, PARA_H - 0.2, rc);
        }
      }
    }
    arc += L;
  }
}
// a pier or terrace over water: a level plate with its sides, and a railing along the water unless boats moor there. Or a bridge
// that is mapped as an area (ar.carried): pieces that are plane, at the height of the way along it, with an underside
function buildPlate(g, ar, cell) {
  const Q = ar.carried;
  if (!Q) { platePiece(g, ar, cell, ar.ring, () => ar.y, null, 0); return; }
  for (const p of Q.parts) platePiece(g, ar, cell, p.ring, Q.at, (x, z) => { const s = Q.arc(x, z); return Math.abs(s - p.a) < 0.02 ? 1 : Math.abs(s - p.b) < 0.02 ? 2 : 0; }, Q.th);
}
// at(x, z): its height; cutAt(x, z): 1, 2 on the line where the piece was cut from the one before or after it, else 0; th: thickness (0: what there is room for)
function platePiece(g, ar, cell, ring, at, cutAt, th) {
  const n = ring.length >> 1, ox = cell.ox, oz = cell.oz, c = ar.kind === 'pier' ? C.pierArea : C.pedestrian, cs = C.deckSide, cu = C.deckUnder, E = 1e-3;
  const own = th ? 0 : levelUnder(cell, ring[0], ring[1]), t = th || Math.max(DECK_MIN, own === own ? Math.min(0.5, ar.y - own - 0.3) : 0.5);
  g.use(c); g.rk = layerRank(Y_AREA);
  fillOutline(g, ring, null, ox, oz, (x, z) => g.v(x, at(x + ox, z + oz) + Y_AREA, z, 0, 1, 0, c[0], c[1], c[2]));
  g.rk = 0;
  if (th) {
    const i0 = g.ni;
    g.use(cu);
    fillOutline(g, ring, null, ox, oz, (x, z) => g.v(x, at(x + ox, z + oz) - t, z, 0, -1, 0, cu[0], cu[1], cu[2]));
    for (let i = i0; i + 2 < g.ni; i += 3) { const v = g.i[i + 1]; g.i[i + 1] = g.i[i + 2]; g.i[i + 2] = v; }        // (seen from below)
  }
  let area = 0, arc = 0;
  for (let i = 0, j = n - 1; i < n; j = i++) area += ring[j * 2] * ring[i * 2 + 1] - ring[i * 2] * ring[j * 2 + 1];
  const s = area > 0 ? 1 : -1;
  for (let i = 0, j = n - 1; i < n; j = i++) {
    const ax = ring[j * 2], az = ring[j * 2 + 1], bx = ring[i * 2], bz = ring[i * 2 + 1], ex = bx - ax, ez = bz - az, l = Math.sqrt(ex * ex + ez * ez);
    if (l < 1e-4) continue;
    const border = (Math.abs(ax - bx) < E && (Math.abs(ax - cell.x0) < E || Math.abs(ax - cell.x1) < E)) || (Math.abs(az - bz) < E && (Math.abs(az - cell.z0) < E || Math.abs(az - cell.z1) < E));
    arc += l;
    if (border) continue;                          // (cut there: the plate goes on in the next cell)
    if (cutAt) { const k = cutAt(ax, az); if (k && k === cutAt(bx, bz)) continue; }        // (… or in the next piece)
    const nx = ez / l * s, nz = -ex / l * s, ya = at(ax, az), yb = at(bx, bz);
    g.use(cs);
    const b0 = g.v(ax - ox, ya - t, az - oz, nx, 0, nz, cs[0], cs[1], cs[2]), b1 = g.v(bx - ox, yb - t, bz - oz, nx, 0, nz, cs[0], cs[1], cs[2]);
    const t1 = g.v(bx - ox, yb + Y_AREA, bz - oz, nx, 0, nz, cs[0], cs[1], cs[2]), t0 = g.v(ax - ox, ya + Y_AREA, az - oz, nx, 0, nz, cs[0], cs[1], cs[2]);
    if (s > 0) { g.tri(b1, b0, t0); g.tri(b1, t0, t1); } else { g.tri(b0, b1, t1); g.tri(b0, t1, t0); }
    if (ar.kind === 'pier') continue;
    const mx = (ax + bx) / 2 + nx * 0.5, mz = (az + bz) / 2 + nz * 0.5, y = (ya + yb) / 2;
    if (dropBeside(cell, mx, mz, y) && !cell.tw.beside(-1, mx, mz, y, 0.5)) railPiece(g, ax - ox - nx * 0.08, ya + Y_AREA, az - oz - nz * 0.08, bx - ox - nx * 0.08, yb + Y_AREA, bz - oz - nz * 0.08, arc - l, arc, 1.1, railColour(ax, az));
  }
}
const DECK_MIN = 0.25;
const DO = { d: 0, e: 0, over: 0, end: 0, i: 0, t: 0 };
// builds a small flat thing (corner patch, stop line, crossing plate) on the deck it belongs to: the nearest one (rail: of a railway)
function place(g, cell, x, z, rail, build) {
  let best = 6, D = null;
  for (const d of cell.decks) {
    if (d.ring || !!d.rail !== rail || x < d.x0 - 6 || x > d.x1 + 6 || z < d.z0 - 6 || z > d.z1 + 6) continue;
    deckAt(d.pts, d.ey, x, z, DO);
    const e = DO.e - (DO.d >= 0 ? d.l : d.r);
    if (e < best) { best = e; D = d; }
  }
  if (!D) return;
  const v0 = g.nv;
  build(g);
  for (let k = v0; k < g.nv; k++) { const y = g.p[k * 3 + 1]; g.r[k] = layerRank(y); g.p[k * 3 + 1] = y + deckAt(D.pts, D.ey, g.p[k * 3] + cell.ox, g.p[k * 3 + 2] + cell.oz, null); }
}
// The columns under one deck part p that lies high above the ground (simple ones; prep(p.pts) has been called).
function buildColumns(g, p, cell) {
  const ox = cell.ox, oz = cell.oz, lat = cell.lat, n = p.pts.length >> 1, hw = p.width / 2, ys = p.ey, TH = p.th;
  let high = false;
  for (let i = 0; i < n && !high; i++) high = ys[i] - TH - lat.heightAt(p.pts[i * 2], p.pts[i * 2 + 1]) > 2.2;
  if (!high) return;
  const gy = (lx, lz) => lat.heightAt(lx + ox, lz + oz);
  // piers every 28 m. A pier never stands in a carriageway or on a track: it is moved along the deck, and where the
  // viaduct follows a street it becomes a portal frame (or a cantilever) with its columns beside the lanes. Of a pavement
  // or path it leaves a strip to walk on where that can be had by moving it (WALK: the first width that some place
  // offers); if not, it stands at the kerb. Every column goes 0.6 m into the ground it stands on.
  // (the lowest ground within a metre: on a bank, the downhill corner of a column must not hang in the air. Beyond the
  // cell's edge the ground is the neighbour's: taken from the elevation data and 2.5 m deeper, because that surface
  // lies below the data where a road bed was levelled)
  const fy = (lx, lz) => {
    const x = lx + ox, z = lz + oz, wy = levelUnder(cell, x, z), s = wy === wy ? wy - 1 : lat.heightAt(x, z);   // (in a river: below its water)
    if (wy === wy) return s;
    if ((x >= cell.x0 && x <= cell.x1 && z >= cell.z0 && z <= cell.z1) || !cell.demY) return s;
    const d = cell.demY(x, z);
    return (d < s ? d : s) - 2.5;
  };
  const foot = (lx, lz) => Math.min(fy(lx, lz), fy(lx + 1, lz), fy(lx - 1, lz), fy(lx, lz + 1), fy(lx, lz - 1),
    fy(lx + 0.8, lz + 0.8), fy(lx - 0.8, lz + 0.8), fy(lx + 0.8, lz - 0.8), fy(lx - 0.8, lz - 0.8)) - 0.6;
  const ALONG = [0, 5, -5, 9, -9], WALK = [1.5, 0.9, 0], ways = cell.waysBy ? cell.waysBy() : cell.roads.filter((r) => !r.tunnel && !r.bridge), low = lowerDecks(cell, p);
  let acc = 28 - ((p.s0 + 14) % 28);                         // (at the same places of the way in every cell)
  for (let i = 0; i < n - 1; i++) {
    const ax = LP[i * 2], az = LP[i * 2 + 1], dx = LP[i * 2 + 2] - ax, dz = LP[i * 2 + 3] - az, L = Math.sqrt(dx * dx + dz * dz);
    if (L < 1e-3) continue;
    const ux = dx / L, uz = dz / L, nx = uz, nz = -ux;
    // (cell.columns: what nobody walks through, see World._columnAt)
    const column = (px, pz, a, w, y0, y1) => { pier(g, px, pz, ux, uz, nx, nz, a, w, y0, y1, false); cell.columns.push({ x: px + ox, z: pz + oz, ux, uz, a, w, y1, pier: 1 }); };
    while (acc < L) {
      const y = ys[i] + (ys[i + 1] - ys[i]) * (acc / L) - TH;
      if (y - gy(ax + ux * acc, az + uz * acc) > 2.2) {
        const a = 0.8, w = Math.min(2.4, hw * 0.55), cap = Math.min(hw * 0.95, w + 2.2), reach = Math.min(hw * 0.9, 3);
        const cx = ax + ux * acc + ox, cz = az + uz * acc + oz, S = waysUnder(ways, cx, cz, 34).concat(waysUnder(low, cx, cz, 34)), B = buildingsUnder(cell, cx, cz, 34);
        for (let k = 0, done = false; k < WALK.length && !done; k++) {
          for (let q = 0; q < ALONG.length && !done; q++) {
            const px = ax + ux * (acc + ALONG[q]), pz = az + uz * (acc + ALONG[q]);
            if (columnRoom(S, B, px + ox, pz + oz, ux, uz, a, w) < WALK[k]) continue;
            column(px, pz, a, w, Math.min(foot(px + nx * w, pz + nz * w), foot(px - nx * w, pz - nz * w)), y - 0.9);
            pier(g, px, pz, ux, uz, nx, nz, a + 0.15, cap, y - 0.9, y, true); // cap beam
            done = true;
          }
          for (let q = 0; q < ALONG.length && !done; q++) {
            const px = ax + ux * (acc + ALONG[q]), pz = az + uz * (acc + ALONG[q]);
            const beside = (s) => { for (let o = 1.5; o <= 20; o += 0.75) if (columnRoom(S, B, px + nx * o * s + ox, pz + nz * o * s + oz, ux, uz, 0.75, 0.7) >= WALK[k]) return o; return 0; };
            let l = beside(1), r = beside(-1);
            const near = l && r ? Math.min(l, r) : l || r;
            if (near && near <= 6.5) { if (near === l) { l = near; r = 0; } else { r = near; l = 0; } }   // column in a median / beside the lane
            else if (l && r && l + r <= 30) { /* portal frame over the street */ }
            else if (near && near <= 13) { if (near === l) r = 0; else l = 0; }                           // cantilever
            else l = r = 0;
            if (!l && !r) continue;
            const o0 = r ? -r - 0.7 : -reach, o1 = l ? l + 0.7 : reach;
            if (l) column(px + nx * l, pz + nz * l, 0.75, 0.7, foot(px + nx * l, pz + nz * l), y - 1.3);
            if (r) column(px - nx * r, pz - nz * r, 0.75, 0.7, foot(px - nx * r, pz - nz * r), y - 1.3);
            pier(g, px + nx * (o0 + o1) / 2, pz + nz * (o0 + o1) / 2, ux, uz, nx, nz, 0.9, (o1 - o0) / 2, y - 1.3, y, true); // cross beam
            done = true;
          }
        }
      }
      acc += 28;
    }
    acc -= L;
  }
}
// the decks of a cell that pass below the deck part p, as ways (waysUnder): roads, and stairs and passages below the ground
function lowerDecks(cell, p) {
  const out = [];
  for (const d of cell.decks) {
    if (d.ring || !d.pts || d.rail || d.lid || d.rd === p || (d.path && !d.under && !d.low) || d.x1 < p.x0 - 20 || d.x0 > p.x1 + 20 || d.z1 < p.z0 - 20 || d.z0 > p.z1 + 20) continue;
    const m = d.ey.length >> 1, x = d.pts[m * 2], z = d.pts[m * 2 + 1];
    const y = deckAt(p.pts, p.ey, x, z, null);
    if (d.ey[m] < y - 3) out.push(d.path || d.stair || !d.rd ? { pts: d.pts, width: d.l + d.r, sidewalk: 0, swSide: 0, cls: 'path', x0: d.x0, x1: d.x1, z0: d.z0, z1: d.z1 } : { pts: d.pts, width: d.rd.width, sidewalk: d.rd.sidewalk, swSide: d.rd.swSide, cls: d.rd.cls, x0: d.x0, x1: d.x1, z0: d.z0, z1: d.z1 });
  }
  return out;
}
// column (beam = false: stands in the ground) or beam (closed underneath and on top) of a viaduct
function pier(g, px, pz, ux, uz, nx, nz, a, w, y0, y1, beam) {
  const c = C.pillar, cx = [px - ux * a - nx * w, px + ux * a - nx * w, px + ux * a + nx * w, px - ux * a + nx * w], cz = [pz - uz * a - nz * w, pz + uz * a - nz * w, pz + uz * a + nz * w, pz - uz * a + nz * w];
  for (let i = 0; i < 4; i++) {
    const j = (i + 1) % 4, ex = cx[j] - cx[i], ez = cz[j] - cz[i], l = Math.sqrt(ex * ex + ez * ez) || 1;
    let fx = ez / l, fz = -ex / l;
    const mx = (cx[i] + cx[j]) / 2 - px, mz = (cz[i] + cz[j]) / 2 - pz, out = fx * mx + fz * mz > 0;
    if (!out) { fx = -fx; fz = -fz; }
    g.use(c);
    const b0 = g.v(cx[i], y0, cz[i], fx, 0, fz, c[0], c[1], c[2]), b1 = g.v(cx[j], y0, cz[j], fx, 0, fz, c[0], c[1], c[2]);
    const t1 = g.v(cx[j], y1, cz[j], fx, 0, fz, c[0], c[1], c[2]), t0 = g.v(cx[i], y1, cz[i], fx, 0, fz, c[0], c[1], c[2]);
    if (out) { g.tri(b1, b0, t0); g.tri(b1, t0, t1); } else { g.tri(b0, b1, t1); g.tri(b0, t1, t0); }
  }
  if (beam) { // soffit and top
    const u = C.deckUnder;
    g.use(u);
    const i0 = g.v(cx[0], y0, cz[0], 0, -1, 0, u[0], u[1], u[2]), i1 = g.v(cx[1], y0, cz[1], 0, -1, 0, u[0], u[1], u[2]);
    const i2 = g.v(cx[2], y0, cz[2], 0, -1, 0, u[0], u[1], u[2]), i3 = g.v(cx[3], y0, cz[3], 0, -1, 0, u[0], u[1], u[2]);
    g.quad(i0, i1, i2, i3); g.quad(i0, i3, i2, i1);
    g.use(c);
    g.flatQuad(cx[0], cz[0], cx[1], cz[1], cx[2], cz[2], cx[3], cz[3], y1, c[0], c[1], c[2]);
  }
}

// track-side fence: a thin 1.25 m panel wall along an absolute polyline (y: heights of its foot)
function buildFence(g, pts, cell, y) {
  const n = pts.length >> 1; let foot = y ? -0.15 : 0;
  if (n < 2) return;
  prep(pts, n, cell.ox, cell.oz);
  // (beside tracks that lie higher than the ground there: its panels go down to the ground, up to 3 m, or one looks under it)
  let low = 0;
  if (y) for (let i = 0; i + 1 < n; i++) for (let k = 0, m = Math.max(1, Math.ceil((CUM[i + 1] - CUM[i]) / 2)); k <= m; k++) {
    const t = k / m, x = pts[i * 2] + (pts[i * 2 + 2] - pts[i * 2]) * t, z = pts[i * 2 + 1] + (pts[i * 2 + 3] - pts[i * 2 + 1]) * t;
    if (x > cell.x0 && x < cell.x1 && z > cell.z0 && z < cell.z1) { const d = cell.lat.heightAt(x, z) - 0.2 - y[i] - (y[i + 1] - y[i]) * t; if (d < low && d > -3) low = d; }
  }
  if (low < foot) foot = low;
  DECK = y || null;
  wallStrip(g, n, 0.04, foot, FENCE_H, 1, C.fence);
  wallStrip(g, n, -0.04, foot, FENCE_H, -1, C.fence);
  ribbon(g, n, -0.04, 0.04, FENCE_H, C.fenceTop);
  DECK = null;
}
// paved plate where a street or path crosses a track at grade (the rail heads stay visible above it)
function buildCrossing(g, xr, o, cell) {
  const x = xr[o] - cell.ox, z = xr[o + 1] - cell.oz, ux = xr[o + 2], uz = xr[o + 3], hw = xr[o + 4], hl = xr[o + 5], path = xr[o + 6] === 1;
  const nx = uz, nz = -ux, c = path ? C.crossingPath : C.crossing, y = Y_RAIL - 0.012;
  g.use(c);
  g.flatQuad(x - ux * hl - nx * hw, z - uz * hl - nz * hw, x + ux * hl - nx * hw, z + uz * hl - nz * hw, x + ux * hl + nx * hw, z + uz * hl + nz * hw, x - ux * hl + nx * hw, z - uz * hl + nz * hw, y, c[0], c[1], c[2]);
  if (path) return;
  const w = C.white;
  g.use(w);
  for (let s = -1; s <= 1; s += 2) { // edge lines of the crossing
    const ex = x + nx * (hw - 0.25) * s, ez = z + nz * (hw - 0.25) * s, wx = nx * 0.09, wz = nz * 0.09;
    g.flatQuad(ex - ux * hl - wx, ez - uz * hl - wz, ex + ux * hl - wx, ez + uz * hl - wz, ex + ux * hl + wx, ez + uz * hl + wz, ex - ux * hl + wx, ez - uz * hl + wz, y + 0.004, w[0], w[1], w[2]);
  }
}

function buildWalk(g, ge, wk, cell) {
  if (wk.parts) {
    for (const p of wk.parts) { if (p.ey) { if (!ge) continue; DECK = p.ey; buildWalk(ge, null, Object.assign({}, p, { parts: null }), cell); DECK = null; } else buildWalk(g, ge, p, cell); }
    return;
  }
  const n = wk.pts.length >> 1;
  if (n < 2) return;
  prep(wk.pts, n, cell.ox, cell.oz);
  const s = wk.side, hw = wk.hw, sw = wk.sw, K = 0.2;
  // granite kerbstones, then block paving laid parallel to the kerb; wide pavements (main streets) carry the yellow
  // tactile guide strip. Paver v is measured from the strip line (0.95 m in from the carriageway).
  const SP = GROUND_PERIOD[GROUND.STRIP], PP = GROUND_PERIOD[GROUND.PAVER], kv0 = BAND.KERB * 0.25 + 0.035, kv1 = BAND.KERB * 0.25 + 0.215;
  const tact = sw >= 2.2, tc = tact ? 0.95 : 0, pc = tact ? C.sidewalkT : C.sidewalk;
  if (s > 0) { ribbon(g, n, hw, hw + K, Y_SW, C.kerb, null, 0, SP, kv0, kv1); ribbon(g, n, hw + K, hw + sw, Y_SW, pc, null, 0, PP, (K - tc) / PP, (sw - tc) / PP); }
  else { ribbon(g, n, -hw - K, -hw, Y_SW, C.kerb, null, 0, SP, kv1, kv0); ribbon(g, n, -hw - sw, -hw - K, Y_SW, pc, null, 0, PP, (sw - tc) / PP, (K - tc) / PP); }
  wallStrip(g, n, s * hw, 0, Y_SW, -s, C.kerbFace);
  wallStrip(g, n, s * (hw + sw), 0, Y_SW, s, C.kerbFace);
}
function buildPatch(g, pt, o, cell) {
  const ox = cell.ox, oz = cell.oz, c = C.patch, base = g.nv;
  g.use(c);
  for (let i = 0; i < 6; i++) g.v(pt[o + i * 2] - ox, Y_SW, pt[o + i * 2 + 1] - oz, 0, 1, 0, c[0], c[1], c[2]);
  for (let i = 1; i < 5; i++) {
    const ax = pt[o], az = pt[o + 1], bx = pt[o + i * 2], bz = pt[o + i * 2 + 1], cx = pt[o + i * 2 + 2], cz = pt[o + i * 2 + 3];
    const s = (bx - ax) * (cz - az) - (cx - ax) * (bz - az);
    if (Math.abs(s) < 1e-4) continue;
    if (s < 0) g.tri(base, base + i, base + i + 1); else g.tri(base, base + i + 1, base + i);
  }
  // kerb faces along the two carriageway edges (K_B → corner, corner → K_A), double-wound so either side shows
  const kf = C.kerbFace;
  g.use(kf);
  for (let e = 0; e < 2; e++) {
    const a = e === 0 ? 5 : 0, b = e === 0 ? 0 : 1;
    const ax = pt[o + a * 2] - ox, az = pt[o + a * 2 + 1] - oz, bx = pt[o + b * 2] - ox, bz = pt[o + b * 2 + 1] - oz;
    const dx = bx - ax, dz = bz - az, l = Math.sqrt(dx * dx + dz * dz);
    if (l < 0.05) continue;
    // face towards the carriageway = away from the patch interior (outer corner point 3)
    let nx = dz / l, nz = -dx / l;
    const tx = pt[o + 6] - ox - ax, tz = pt[o + 7] - oz - az;
    const flip = nx * tx + nz * tz > 0;
    if (flip) { nx = -nx; nz = -nz; }
    const b0 = g.v(ax, 0, az, nx, 0, nz, kf[0], kf[1], kf[2]), b1 = g.v(bx, 0, bz, nx, 0, nz, kf[0], kf[1], kf[2]);
    const t1 = g.v(bx, Y_SW, bz, nx, 0, nz, kf[0], kf[1], kf[2]), t0 = g.v(ax, Y_SW, az, nx, 0, nz, kf[0], kf[1], kf[2]);
    if (!flip) { g.tri(b1, b0, t0); g.tri(b1, t0, t1); } else { g.tri(b0, b1, t1); g.tri(b0, t1, t0); }
  }
}

// ---------------------------------------------------------------------------------------------
// Cell build (generator: yields between work chunks so the caller can spread it over frames)
// ---------------------------------------------------------------------------------------------
const RNG = { min: 0, max: 0 }, RNB = { min: 0 };
const FOOTING = 1.5;
// Floor level of a generated building: the lowest ground under its footprint, so that no wall ever hangs in the air;
// on a slope the uphill side stands in the ground, as real buildings do. The two halves of a building cut by a map-tile
// border take the level from the ends of the cut (the same for both halves). Returns the level; SKIRT = how far the
// walls must reach below it to stay in the ground everywhere.
let SKIRT = FOOTING;
// The floor of a building on uneven ground lies at the level of most of the ground around it, and no more than SUNK below the highest
// of it, so no window looks into the hill; on the low side its foundation shows. The ground is measured OUT metres before the walls:
// a wall that stands a hand's breadth inside the outline does not count.
const SUNK = 0.8, OUT = 0.9;
let SITE = new Float64Array(512);
function siteLevel(cell, ring, n, lo) {
  const lat = cell.lat;
  let area = 0;
  for (let i = 0, j = n - 1; i < n; j = i++) area += ring[j * 2] * ring[i * 2 + 1] - ring[i * 2] * ring[j * 2 + 1];
  const s = area > 0 ? 1 : -1;
  let c = 0;
  for (let i = 0, j = n - 1; i < n; j = i++) {
    const ax = ring[j * 2], az = ring[j * 2 + 1], ex = ring[i * 2] - ax, ez = ring[i * 2 + 1] - az, l = Math.sqrt(ex * ex + ez * ez);
    if (l < 0.5) continue;
    const m = Math.max(1, Math.min(40, Math.round(l / 2.5))), nx = ez / l * s * OUT, nz = -ex / l * s * OUT;
    if (c + m > SITE.length) { const S = new Float64Array((c + m) * 2); S.set(SITE); SITE = S; }
    for (let k = 0; k < m; k++) {
      const t = (k + 0.5) / m, x = ax + ex * t + nx, z = az + ez * t + nz, y = x > lat.x0 && x < lat.x1 && z > lat.z0 && z < lat.z1 ? lat.heightAt(x, z) : cell.demY(x, z);
      if (y === y) SITE[c++] = y;
    }
  }
  if (c < 3) return lo;
  if (c > 40) SITE.subarray(0, c).sort();
  else for (let i = 1; i < c; i++) { const y = SITE[i]; let j = i - 1; while (j >= 0 && SITE[j] > y) { SITE[j + 1] = SITE[j]; j--; } SITE[j + 1] = y; }
  return Math.max(SITE[c >> 1] - 0.2, SITE[Math.min(c - 1, c * 0.9 | 0)] - SUNK);
}
function buildingBase(cell, b, tb) {
  const ring = b.ring, n = ring.length >> 1;
  cell.lat.rangeUnder(ring, RNG);
  let lo = RNG.min, extra = 0;
  if (RNG.outside) {
    // the part that stands on a neighbouring cell: measured on the elevation data (that cell's surface follows it
    // within its tolerance), and the walls reach that much deeper
    const lat = cell.lat;
    for (let i = 0, j = n - 1; i < n; j = i++) {
      const ax = ring[j * 2], az = ring[j * 2 + 1], bx = ring[i * 2], bz = ring[i * 2 + 1];
      const steps = Math.max(1, Math.ceil(Math.hypot(bx - ax, bz - az) / 3));
      for (let k = 1; k <= steps; k++) {
        const x = ax + (bx - ax) * k / steps, z = az + (bz - az) * k / steps;
        if (x >= lat.x0 && x <= lat.x1 && z >= lat.z0 && z <= lat.z1) continue;
        const y = cell.demY(x, z);
        if (y < lo) lo = y;
      }
    }
    extra = 0.75;
    // where the neighbour is built already, its own surface is measured (road beds and large blocks leave the data);
    // where it is not, the world checks this footing when that cell arrives (js/cellbuilder.js: _checkFootings)
    if (cell.beyond) { cell.beyond(ring, RNB); if (RNB.min < lo) lo = RNB.min; }
  }
  if (!(lo < Infinity)) lo = cell.lat.heightAt(b.cx, b.cz);
  let base = Math.max(lo, siteLevel(cell, ring, n, lo)), seam = Infinity;
  for (let i = 0, j = n - 1; i < n; j = i++) {
    const ax = ring[j * 2], az = ring[j * 2 + 1], bx = ring[i * 2], bz = ring[i * 2 + 1];
    if ((ax === bx && (Math.abs(ax - tb.x0) < 1e-6 || Math.abs(ax - tb.x1) < 1e-6)) || (az === bz && (Math.abs(az - tb.z0) < 1e-6 || Math.abs(az - tb.z1) < 1e-6))) {
      seam = (cell.demY(ax, az) + cell.demY(bx, bz)) / 2;      // (the same for both halves)
    }
  }
  if (seam < Infinity) base = Math.round(seam * 16) / 16;
  SKIRT = FOOTING + extra + Math.max(0, base - lo);
  b.footY = RNG.outside ? base - SKIRT : NaN;   // how deep the walls of a building that reaches beyond the cell go
  return base;
}
function stopLine(g, st, i, ox, oz) {
  const c = C.white;
  g.use(c);
  const ax = st[i] - ox, az = st[i + 1] - oz, bx = st[i + 2] - ox, bz = st[i + 3] - oz, dx = bx - ax, dz = bz - az, l = Math.sqrt(dx * dx + dz * dz) || 1;
  const px = -dz / l * 0.22, pz = dx / l * 0.22;
  g.flatQuad(ax - px, az - pz, bx - px, bz - pz, bx + px, bz + pz, ax + px, az + pz, Y_MARK, c[0], c[1], c[2]);
}

// A large mesh (a station, an expressway, a dense net of streets) is drawn in pieces, those in view only: the triangles between the roofs at its
// head and what is for near by at its end are sorted by the quarters of the cell, those of a heavy quarter by its quarters again.
// m.split = [first index, how many, sphere (x, y, z, radius), box (x0, z0, x1, z1), top] × pieces; m.roofB: the sphere of those roofs
const LARGE = 2500, HEAVY = 5000;
function byQuarters(m, cell) {
  const I = m.a.index, P = m.a.position, from = m.roofEnd || 0, to = m.near === undefined ? I.length : m.near, n = (to - from) / 3;
  if (n < LARGE) return;
  const of = new Uint8Array(n), num = new Uint32Array(16), at = new Uint32Array(17), old = I.slice(from, to), hx = (cell.x1 - cell.x0) * 0.75, hz = (cell.z1 - cell.z0) * 0.75;      // (three corners, half a quarter)
  for (let t = 0, k = 0; t < n; t++, k += 3) {
    const a = old[k] * 3, b = old[k + 1] * 3, c = old[k + 2] * 3, x = P[a] + P[b] + P[c], z = P[a + 2] + P[b + 2] + P[c + 2], u = x > 0 ? 1 : 0, v = z > 0 ? 1 : 0;
    num[of[t] = v * 8 + u * 4 + (x > (u ? hx : -hx) ? 1 : 0) + (z > (v ? hz : -hz) ? 2 : 0)] += 3;
  }
  // (a quarter that stays in one piece keeps the order it was written in)
  const out = m.split = [];
  for (let q = 0; q < 16; q += 4) if (num[q] + num[q + 1] + num[q + 2] + num[q + 3] < HEAVY * 3) { num[q] += num[q + 1] + num[q + 2] + num[q + 3]; num[q + 1] = num[q + 2] = num[q + 3] = 0; at[q + 1] = 1; }
  const one = [at[1], at[5], at[9], at[13]]; at[0] = from;
  for (let q = 0; q < 16; q++) at[q + 1] = at[q] + num[q];
  const pos = at.slice();
  for (let t = 0, k = 0; t < n; t++, k += 3) { const q = one[of[t] >> 2] ? of[t] & 12 : of[t], o = pos[q]; pos[q] += 3; I[o] = old[k]; I[o + 1] = old[k + 1]; I[o + 2] = old[k + 2]; }
  for (let q = 0; q < 16; q++) if (num[q]) out.push(at[q], num[q], ...ballOf(I, P, at[q], at[q + 1]), ...BALL_BOX);
  if (from) m.roofB = ballOf(I, P, 0, from);
}

/**
 * For the camera (js/camera.js): the faces of the mesh 'elevated' that it can come near to, small: its corners go to the graphics card and are let go.
 *   cell.faces = { y, Q, runs }   Q: Int16Array, faces of four corners [x, y, z] × 4 (the last two the same: a triangle) in 1/64 m from the middle of the
 *                                  cell and the height y
 *     runs: Int32Array [from, to (in Q), x0, z0, x1, z1 (1/64 m), roof] × n: up to 2 PART_MAX faces and the box around them. roof: the number of the roof
 *            over a platform they belong to (mesh.roofs), −1: none. A roof that a real model holds is not drawn (js/structures.js), nor does it stop the camera
 * Left out: what lies on the ground, what begins more than FACES_TOP above it and above every raised way, slivers, and what is drawn from near by only (railings, wires).
 */
const FACES_TOP = 7, FACES_LOW = 0.4, PART_MAX = 128, UP_S = 4, GQ = 12;
export function* lowFaces(m, cell) {
  const I = m.a.index, n = m.near === undefined ? I.length : m.near, head = m.roofEnd || 0, R = m.roofs, lat = cell.lat;
  const w = { P: m.a.position, I, lat, ox: cell.ox, oz: cell.oz, hx: (cell.x1 - cell.x0) / 2 - 0.01, hz: (cell.z1 - cell.z0) / 2 - 0.01, lo: null, hi: null, y: Math.round(lat.heightAt(cell.ox, cell.oz)), up: raisedBy(cell), Q: new Int16Array(3072), k: 0, last: -1, runs: [], roof: -1 };
  // (how high the ground lies in each of GQ × GQ squares of the cell: only between those limits a place is looked up)
  const h = lat.h, ln = lat.n, lo = w.lo = new Float32Array(GQ * GQ).fill(Infinity), hi = w.hi = new Float32Array(GQ * GQ).fill(-Infinity);
  let wl = Infinity, wh = -Infinity;
  if (lat.wt) for (let i = 1; i < lat.wt.length; i += 3) { const y = lat.wt[i]; if (y < wl) wl = y; if (y > wh) wh = y; }
  for (let j = 0; j < ln; j++) for (let i = 0; i < ln; i++) {
    const k = j * (ln + 1) + i, a = h[k], b = h[k + 1], c = h[k + ln + 1], d = h[k + ln + 2], y0 = Math.min(a, b, c, d, wl), y1 = Math.max(a, b, c, d, wh);
    for (let v = Math.floor(j * GQ / ln), v1 = Math.min(GQ - 1, Math.floor((j + 1) * GQ / ln)); v <= v1; v++) for (let u = Math.floor(i * GQ / ln), u1 = Math.min(GQ - 1, Math.floor((i + 1) * GQ / ln)); u <= u1; u++) { const q = v * GQ + u; if (y0 < lo[q]) lo[q] = y0; if (y1 > hi[q]) hi[q] = y1; }
  }
  for (let k = 0; head && k * 6 < R.length; k++) { w.roof = k; keepLow(w, R[k * 6 + 2], R[k * 6 + 3]); if (due()) yield; }
  w.roof = -1;
  for (let f = head; f < n; f += PART_MAX * 6) { keepLow(w, f, Math.min(n, f + PART_MAX * 6)); if (due()) yield; }
  return w.k ? { y: w.y, Q: w.Q.slice(0, w.k), runs: Int32Array.from(w.runs) } : null;
}
// the triangles from … to of the index: one part
function keepLow(w, from, to) {
  const { P, I, lat, ox, oz, hx, hz, y, up } = w, k0 = w.k;
  if (w.k + (to - from) * 4 > w.Q.length) { const Q = new Int16Array(Math.max(w.Q.length * 2, w.k + (to - from) * 4)); Q.set(w.Q); w.Q = Q; }
  const Q = w.Q, at = (v) => (v > 32767 ? 32767 : v < -32767 ? -32767 : Math.round(v)), put = (k, v) => { v *= 3; Q[k] = at(P[v] * 64); Q[k + 1] = at((P[v + 1] - y) * 64); Q[k + 2] = at(P[v + 2] * 64); };
  // is y more than d above the ground under the corner v?
  const sx = GQ / (2 * hx + 0.02), sz = GQ / (2 * hz + 0.02);
  const above = (v, y, d) => {
    let x = P[v], z = P[v + 2]; x = x < -hx ? -hx : x > hx ? hx : x; z = z < -hz ? -hz : z > hz ? hz : z;
    const q = Math.min(GQ - 1, Math.floor((z + hz) * sz)) * GQ + Math.min(GQ - 1, Math.floor((x + hx) * sx)), g = y - d;
    return g > w.hi[q] + 0.01 || (g > w.lo[q] - 0.01 && g > lat.heightAt(ox + x, oz + z));
  };
  let k = w.k, last = -1;      // (last: the triangle before this one, if it was kept and has no partner yet)
  for (let f = from; f < to; f += 3) {
    const ia = I[f], ib = I[f + 1], ic = I[f + 2], a = ia * 3, b = ib * 3, c = ic * 3;
    if (last >= 0 && last === f - 3 && I[last] === ia) {      // two triangles of one face
      if (I[last + 2] === ib) { put(k - 3, ic); last = -1; continue; }
      if (I[last + 1] === ic) { put(k - 9, ib); put(k - 6, ic); put(k - 3, I[last + 2]); last = -1; continue; }
    }
    const lo = Math.min(P[a + 1], P[b + 1], P[c + 1]), hi = Math.max(P[a + 1], P[b + 1], P[c + 1]);
    if (!above(a, hi, FACES_LOW)) continue;
    if (above(a, lo, FACES_TOP) && above(b, lo, FACES_TOP) && above(c, lo, FACES_TOP) && !(up && nearRaised(up, Math.min(P[a], P[b], P[c]), Math.min(P[a + 2], P[b + 2], P[c + 2]), Math.max(P[a], P[b], P[c]), Math.max(P[a + 2], P[b + 2], P[c + 2]), lo - FACES_TOP))) continue;
    const ux = P[b] - P[a], uy = P[b + 1] - P[a + 1], uz = P[b + 2] - P[a + 2], vx = P[c] - P[a], vy = P[c + 1] - P[a + 1], vz = P[c + 2] - P[a + 2], nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    if (nx * nx + ny * ny + nz * nz < 0.0025) continue;      // (less than 0.025 m²)
    put(k, ia); put(k + 3, ib); put(k + 6, ic); put(k + 9, ic); k += 12; last = f;
  }
  if (k === k0) return;
  let x0 = 32767, z0 = 32767, x1 = -32767, z1 = -32767;
  for (let i = k0; i < k; i += 3) { const x = Q[i], z = Q[i + 2]; if (x < x0) x0 = x; if (x > x1) x1 = x; if (z < z0) z0 = z; if (z > z1) z1 = z; }
  w.runs.push(k0, k, x0, z0, x1, z1, w.roof); w.k = k;
}
// How high the ways above the ground lie on which somebody may walk, in squares of UP_S m, FACES_TOP around them (those of the cell, and of its neighbours: cell.raised)
function raisedBy(cell) {
  const L = [];
  for (const d of cell.decks) if (!d.rail && !d.motor && !d.low) L.push(d);
  for (const d of cell.raised || []) L.push(d);
  if (!L.length) return null;
  const M = 250, x0 = cell.x0 - M, z0 = cell.z0 - M, nx = Math.ceil((cell.x1 - cell.x0 + 2 * M) / UP_S), nz = Math.ceil((cell.z1 - cell.z0 + 2 * M) / UP_S), H = new Float32Array(nx * nz).fill(-Infinity);
  const mark = (ax, az, bx, bz, y) => {
    for (let j = Math.max(0, Math.floor((az - z0) / UP_S)), j1 = Math.min(nz - 1, Math.floor((bz - z0) / UP_S)); j <= j1; j++) for (let i = Math.max(0, Math.floor((ax - x0) / UP_S)), i1 = Math.min(nx - 1, Math.floor((bx - x0) / UP_S)); i <= i1; i++) if (H[j * nx + i] < y) H[j * nx + i] = y;
  };
  for (const d of L) {
    if (!d.pts || !d.ey) { mark(d.x0 - FACES_TOP, d.z0 - FACES_TOP, d.x1 + FACES_TOP, d.z1 + FACES_TOP, Infinity); continue; }
    const p = d.pts, m = Math.max(d.l || 0, d.r || 0) + FACES_TOP;
    for (let k = 0; k + 1 < d.ey.length; k++) {
      const ax = p[k * 2], az = p[k * 2 + 1], ex = p[k * 2 + 2] - ax, ez = p[k * 2 + 3] - az, n = Math.max(1, Math.ceil(Math.max(Math.abs(ex), Math.abs(ez)) / UP_S)), y = Math.max(d.ey[k], d.ey[k + 1]);
      for (let q = 0; q < n; q++) { const sx = ax + ex * q / n, sz = az + ez * q / n, tx = ax + ex * (q + 1) / n, tz = az + ez * (q + 1) / n; mark(Math.min(sx, tx) - m, Math.min(sz, tz) - m, Math.max(sx, tx) + m, Math.max(sz, tz) + m, y); }
    }
  }
  return { H, nx, nz, x0: x0 - cell.ox, z0: z0 - cell.oz };
}
function nearRaised(up, x0, z0, x1, z1, y) {
  const H = up.H, i0 = Math.max(0, Math.floor((x0 - up.x0) / UP_S)), i1 = Math.min(up.nx - 1, Math.floor((x1 - up.x0) / UP_S)), j1 = Math.min(up.nz - 1, Math.floor((z1 - up.z0) / UP_S));
  for (let j = Math.max(0, Math.floor((z0 - up.z0) / UP_S)); j <= j1; j++) for (let i = i0; i <= i1; i++) if (H[j * up.nx + i] > y) return true;
  return false;
}

/**
 * Generator that works out everything that is drawn of a cell: cell.meshes = [{ name, mat, receive, cast, order, a }], a = the
 * arrays of a writer (GB.arrays), mat = the name of its material in js/meshers.js (MATS). Each is one draw call: write into an
 * existing one where its material does. cell.mask: what the ground opens for. Needs, besides the map records of the cell:
 *   cell.tileRect  world rect of the parent map tile
 *   cell.lat       the cell's height surface (js/lattice.js)
 *   cell.demY      (x, z) => elevation data at a world position (identical for every cell that asks)
 *   cell.over      flat-layer records of the neighbouring cells that reach into this one:
 *                  [{ ctx, src, roads, walks, patches, crossings, stops }] (see CellBuilder._overhang)
 *   cell.opening, cell.shores, cell.decks, cell.tw   open water, its banks, bridges (js/water.js, CellBuilder._openWater, _decks)
 *   cell.tracks, cell.beds   tracks at their own level, and what the ground opens for along them (js/beds.js, CellBuilder._tracks)
 */
const ORDER_ROADS = 20, ORDER_GROUND = 21;   // after everything that may hide them (0), the ground after the roads on it; decals on roads: 22
// (not inside the generator: there the engine never makes a loop fast)
function raise(g, v0, y) { for (let k = v0 * 3 + 1, e = g.nv * 3, P = g.p; k < e; k += 3) P[k] += y; }
export function* buildCellMeshes(cell) {
  const ox = cell.ox, oz = cell.oz, lat = cell.lat;
  cell.meshes = [];
  const beds = cell.beds && cell.beds.cut ? cell.beds : null, cut = !!(cell.opening || beds || (cell.low && cell.low.cut.quads.length) || (cell.decks.length && anyUnder(cell))), skip = cut ? yield* groundCut(cell) : null;
  if (cut) yield;

  // ---- ground: the fills from the top-most down (woods, other green, land use), then the surface itself.
  // Where a fill covers a whole lattice triangle that triangle is drawn once, in the fill's surface.
  {
    const sf = new GB(false, 512), gg = new GB(false, 1024), taken = takenSquares();
    for (let i = 0; i < cell.green.length; i++) { const gr = cell.green[i]; if (gr.kind === 'wood') fillArea(sf, gr.ring, cell, ox, oz, 0.012, GREEN_COL[gr.tone] || C.grass, taken); }
    for (let i = 0; i < cell.green.length; i++) { const gr = cell.green[i]; if (gr.tone === 'sand') fillArea(sf, gr.ring, cell, ox, oz, 0.01, C.sand, taken); }        // (a beach is a part of the park around it)
    for (let i = 0; i < cell.green.length; i++) { const gr = cell.green[i]; if (gr.kind !== 'wood' && gr.tone !== 'sand') fillArea(sf, gr.ring, cell, ox, oz, 0.008, GREEN_COL[gr.tone] || C.grass, taken); }
    for (let i = 0; i < cell.landuse.length; i++) { const lu = cell.landuse[i]; if (lu.kind !== DAM || steepDam(lat, lu.ring)) fillArea(sf, lu.ring, cell, ox, oz, 0.004, LU_COL[lu.kind] || C.ground, taken); }
    if (cell.lawns && cell.lawns.length) fillLawns(sf, cell);
    yield;
    const cover = makeCover(lat);
    if (sf.ni) yield* drape(sf, gg, lat, ox, oz, { cover, skip });
    sf.free();
    emitGround(gg, lat, ox, oz, cover, cell.tw && cell.tw.rural ? C.meadow : C.base, skip);
    emit(cell, 'ground', gg, { mat: cut ? 'cut' : 'ground', receive: true, order: ORDER_GROUND });
  }
  yield;

  // ---- open water: its surface, its banks
  const sf = new GB(false, 4096), ge = new GB(false, 1024), nearby = new GB(false, 1024);
  ge.fine = nearby;                                            // (of railings, stairs and lifts what is seen from near by only: last in the mesh)
  if (cell.opening) {
    const gw = new GB(false, 512);
    buildWater(gw, cell);
    emit(cell, 'water', gw, { mat: 'water', receive: true, plain: true });
    yield;
    for (let i = 0; i < cell.shores.length; i++) { buildShore(ge, cell.shores[i], cell); if ((i & 7) === 7) yield; }
    yield;
  }
  if (beds) { buildBeds(ge, cell); yield; }
  yield* buildStairs(ge, cell, nearby);
  buildFootBents(ge, cell);
  yield* buildLow(ge, cell);
  yield* buildSkirts(ge, cell, C.deckSide);

  yield* buildTerraces(ge, cell, {
    green: (gr) => GREEN_COL[gr.tone] || C.grass, top: C.pedestrian, side: C.deckSide, under: C.deckUnder, lift: Y_AREA,
    fill: (g, ring, at, up, c) => { g.use(c); g.rk = up > 0 ? layerRank(Y_AREA) : 0; const i0 = g.ni; fillOutline(g, ring, null, ox, oz, (x, z) => g.v(x, at(x + ox, z + oz), z, 0, up, 0, c[0], c[1], c[2])); g.rk = 0; if (up < 0) for (let i = i0; i + 2 < g.ni; i += 3) { const v = g.i[i + 1]; g.i[i + 1] = g.i[i + 2]; g.i[i + 2] = v; } },
    rail: (g, ax, ay, az, bx, by, bz, a, b, H, x, z) => railPiece(g, ax, ay, az, bx, by, bz, a, b, H, railColour(x, z)),
  });

  // ---- paved areas, roads, rails: built as on a level plain …
  for (let i = 0; i < cell.areas.length; i++) {
    const ar = cell.areas[i];
    if (ar.skip) continue;
    if (ar.y === ar.y || ar.carried) { buildPlate(ge, ar, cell); if (ar.kind === 'pier') continue; }       // (… and its part on land is paving on the ground)
    const y = Y_AREA + (ar.kind === 'platform' ? 0.14 : 0), c = ar.kind === 'platform' ? C.platform : ar.kind === 'bridge' ? C.bridgeArea : ar.kind === 'pier' ? C.pierArea : C.pedestrian;
    if (ar.over || ar.lat) {                       // reaches over the water: carried there at the height of the ground beside it. Or a platform at the level of its tracks
      const so = new GB(false, 128);
      fillPoly(so, ar.ring, null, ox, oz, y, c, false);
      yield* drape(so, ge, ar.lat || lat, ox, oz);
      so.free();
      continue;
    }
    fillPoly(sf, ar.ring, null, ox, oz, y, c, false);
  }
  let t = 0;
  for (let i = 0; i < cell.roads.length; i++) {
    let rd = cell.roads[i];
    if (cell.tracks && isTrack(rd)) { if (!rd.parts) continue; rd = Object.assign({}, rd, { parts: rd.parts.filter((p) => p.ey) }); }       // (what lies on the ground: below)
    buildRoad(sf, ge, rd, cell);
    if ((++t & 31) === 0) yield;
  }
  yield;
  for (let i = 0; i < cell.walks.length; i++) { buildWalk(sf, ge, cell.walks[i], cell); if ((++t & 63) === 0) yield; }
  // corner patches, crossing plates, stop lines: on the ground, and those of the bridges on their decks
  const pt = cell.patches, xr = cell.railCrossings, sl = cell.stopLines, pu = cell.patchesUp, xu = cell.railCrossingsUp, su = cell.stopLinesUp;
  for (let i = 0; i < pt.length; i += 12) buildPatch(sf, pt, i, cell);
  for (let i = 0; i < pu.length; i += 12) place(ge, cell, pu[i], pu[i + 1], false, (g) => buildPatch(g, pu, i, cell));
  // (with tracks at a level of their own the carriageway goes through at a crossing, and the rails are let into it)
  const plates = (g, F, i, ctx) => { if (!cell.tw || F[i + 6] === 1) buildCrossing(g, F, i, ctx); };
  for (let i = 0; i < xr.length; i += 8) plates(sf, xr, i, cell);
  if (cell.tracks) for (const L of cell.tracks) if (L.kind === 'paved') buildPaved(sf, L, cell);
  for (let i = 0; i < xu.length; i += 8) place(ge, cell, xu[i], xu[i + 1], true, (g) => buildCrossing(g, xu, i, cell));
  for (const f of cell.fences) if (!f.y) buildFence(sf, f.pts, cell);
  for (let i = 0; i + 3 < sl.length; i += 4) stopLine(sf, sl, i, ox, oz);
  for (let i = 0; i + 3 < su.length; i += 4) place(ge, cell, (su[i] + su[i + 2]) / 2, (su[i + 1] + su[i + 3]) / 2, false, (g) => stopLine(g, su, i, ox, oz));
  // … together with what the neighbouring cells' ways, pavements and corners put on this cell's ground
  const over = cell.over;
  if (over) {
    for (let k = 0; k < over.length; k++) {
      const o = over[k], ctx = o.ctx, F = o.src.flat;
      for (let i = 0; i < o.roads.length; i++) { buildRoad(sf, null, o.roads[i], ctx); if ((++t & 31) === 0) yield; }
      for (let i = 0; i < o.walks.length; i++) buildWalk(sf, null, o.walks[i], ctx);
      for (let i = 0; i < o.patches.length; i++) buildPatch(sf, F.patches, o.patches[i], ctx);
      for (let i = 0; i < o.crossings.length; i++) plates(sf, F.plates, o.crossings[i], ctx);
      for (let i = 0; i < o.stops.length; i++) stopLine(sf, F.stops, o.stops[i], ox, oz);
    }
  }
  yield;
  // … and laid on the surface
  let wallFine = null;
  {
    const gf = new GB(false, 8192);
    let roadsNear = 0;
    yield* drape(sf, gf, lat, ox, oz, { skip });
    sf.free();
    // tracks and their fences have heights of their own: with the roads, or outside of the mask where the ground is open for them
    const g = beds ? ge : gf;
    if (cell.tracks) for (const L of cell.tracks) if (L.kind !== 'paved') { buildTrack(L.kind === 'air' || L.kind === 'flat' ? ge : g, L, cell); if ((++t & 15) === 0) yield; }
    for (const f of cell.fences) if (f.y) { buildFence(g, f.pts, cell, f.y); if ((++t & 31) === 0) yield; }
    // retaining walls: with the rigid things where the cell has some, else no mesh of their own for them
    // (what is seen of them from near by only comes last in the mesh: js/structures.js draws it near by only)
    if (cell.walls) {
      const w = ge.ni ? ge : gf, fine = new GB(false, 1024);
      cell.wallTris = yield* buildWalls(w, fine, cell, cell.walls); cell.wallFine = fine.ni / 3;
      if (fine.ni && w === ge) wallFine = fine; else if (fine.ni) { roadsNear = gf.ni; append(gf, fine); }
    }
    emit(cell, 'roads', gf, { mat: cut ? 'cut' : 'flat', receive: true, order: ORDER_ROADS });
    if (roadsNear) { const m = cell.meshes[cell.meshes.length - 1]; m.near = roadsNear; byQuads(m, gf.ni - roadsNear, cell); }
    { const m = cell.meshes[cell.meshes.length - 1]; if (m && m.name === 'roads') byQuarters(m, cell); }
  }
  if (cell.spans) yield* buildSpans(ge, cell);                  // (bodies from the measured data; what it writes last is for near by only, so nothing may follow it)
  const wallsNear = wallFine || nearby.ni ? ge.ni : 0;
  if (nearby.ni) append(ge, nearby);
  if (wallFine) append(ge, wallFine);
  yield;
  emit(cell, 'elevated', ge, { mat: 'elevated', receive: true, cast: true });
  nearPart(cell);
  if (wallsNear) { const m = cell.meshes[cell.meshes.length - 1]; if (m.near === undefined) m.near = wallsNear; }
  { const m = cell.meshes[cell.meshes.length - 1]; if (m && m.name === 'elevated' && m.near) byQuads(m, m.a.index.length - m.near, cell); if (m && m.name === 'elevated') byQuarters(m, cell); }
  yield;
  { const m = cell.meshes[cell.meshes.length - 1]; cell.faces = m && m.name === 'elevated' ? yield* lowFaces(m, cell) : null; }
  yield;

  // ---- buildings: rigid, each on its own floor level
  const gb = new GB(true, 8192), tb = cell.tileRect, urban = isUrbanCore(cell);
  for (let i = 0; i < cell.buildings.length; i++) {
    const b = cell.buildings[i], v0 = gb.nv;
    b._i0 = gb.ni;
    const base = b.baseY = buildingBase(cell, b, tb);
    if (b.at) { if (b.at[0] === b.at[0]) b.minH = b.at[0] - base; if (b.at[1] === b.at[1]) b.h = Math.max(b.at[1] - base, b.minH + 0.3); }      // (js/railhouses.js)
    buildBuilding(gb, b, ox, oz, tb, urban, cell, SKIRT);
    raise(gb, v0, base);
    b._i1 = gb.ni;   // index range of this building in the cell's building mesh (js/meshers.js: applyHiddenBuildings)
    if ((i & 15) === 15) yield;
  }
  emit(cell, 'buildings', gb, { mat: 'building', receive: true, cast: true });
}
