// What a real building model over a street or over railway tracks is, and where it is opened below: calculations only, on numbers,
// without three.js, DOM or window. js/plateau.js has them done away from the main thread (surveyJob → js/helperworker.js: surveyAll)
// or, where there is no such worker, does them itself (survey), and opens the models accordingly.
import { CONFIG } from './config.js?v=5';
import { stamp, fill, rasterize, planOpening, planMargin, wallCuts, closings } from './cutout.js?v=5';

const HS = CONFIG.HEIGHT_SCALE || 1;    // building heights are scaled by this (1 at true scale): height thresholds follow
const BST = 12;                         // numbers per building in a tile's list (see js/plateauworker.js: bld)
// Roofs over streets and tracks. PLATEAU models shopping-street arcades, platform sheds, pedestrian decks and station
// buildings over the tracks as solid blocks from the ground up. Where such a model stands on a street or a railway
// line of the map instead of on a building footprint, it is opened below. A low roof over tracks, or a long, low roof
// along a street, is opened as a whole: its lower corners are raised to the clearance height, and nothing blocks there.
// Of any other model up to CANOPY_MAX_H the part over the carriageway (with the pavements beside it) or the tracks is cut
// away up to the clearance height, along a clean line, and closed again by a ceiling and walls (js/cutout.js): what
// remains stands, and blocks, where it is drawn.
// (real heights: an arcade roof up to 8.4 m, a platform shed up to 11.6 m, anything else up to 32 m)
// A model that cuts a street off completely (its cells bar the carriageway from one edge to the other, at whatever
// angle: a bridge between two buildings, a deck, a gate, a building the street passes through) is opened along that
// street in the same way: LOD2 models are solid down to the ground and carry no underside. This is done where the map has
// a street and no building, if the model is lower than CANOPY_CUT_H over the street (a tower there has more likely
// replaced a street that the map still shows), and where the map itself draws a public street through a building,
// whatever the height (see passages). The height of the real underside is not in the data: the way through is
// CANOPY_CLEAR high, or lower under a lower roof.
export const CANOPY_SHED_H = 11.6 * HS, CANOPY_SLAB = 0.45, CANOPY_CLEAR = 4.6, CANOPY_LEAST = 2.4;
const CANOPY_ROAD_H = 8.4 * HS, CANOPY_MAX_H = 32 * HS, CANOPY_PART_M2 = 60;
const CANOPY_LONG = 6, CANOPY_LONG_W = 2.2;   // m: a street of at least twice this width that runs this far lengthwise under a model
const CANOPY_CUT_H = 48 * HS, CANOPY_CUT_RUN = 2.25;   // (CANOPY_CUT_RUN: the end of a street reaching less than this into a model is no way through)
const CANOPY_SIDE = 5;                 // m: a way takes in what belongs to the street this far beside its carriageway or the tracks
const CUT_RES = 0.95, CUT_CELLS = 120000;   // cells of a way: at most this large (m), and at most so many over one model
const STREET = 1, TRACKS = 2, CARRIAGE = 4, FOOTWAY = 8, TRACKBED = 16, HOUSE = 32, MAPPED = 64;   // what the map has in a cell (see survey)
let SCRATCH = new Uint8Array(4096);
export const MODEL = 'model';          // answer of survey(): it cannot be told without the triangles the building stands on

/**
 * The question about some buildings of a tile for surveyAll(). t: the tile { ox, oz, hm, bld, dip, segs }, ways: the map around it
 * (js/plateau.js: _ways), ask: [building, 1 = the map under it is complete]×n, tris: per building asked for the triangles it stands
 * on, or null. Everything in it is a copy.
 */
export function surveyJob(t, ways, ask, tris) {
  const h = t.hm, P = [], houses = [];
  let np = 0;
  const put = (p) => { P.push(p); np += p.length; return np - p.length; };
  const lines = ways.lines.map((L) => [put(L[0]), L[0].length, L[1], L[2], L[4], L[5]]);
  for (const b of ways.houses) {
    const R = b.holes && b.holes.length ? [b.ring, ...b.holes] : [b.ring];
    houses.push(b.cx, b.cz, b.rad, R.length);
    for (const r of R) houses.push(put(r), r.length);
  }
  const pts = new Float64Array(np), cells = [];
  np = 0;
  for (const p of P) { pts.set(p, np); np += p.length; }
  for (const c of ways.cells) cells.push(c.x0, c.z0, c.x1, c.z1);
  return { ox: t.ox, oz: t.oz, hm: { x0: h.x0, z0: h.z0, res: h.res, nx: h.nx, nz: h.nz, data: h.data.slice() }, bld: t.bld.slice(), dip: t.dip ? t.dip.slice() : null, segs: t.segs.slice(),
    ways: new Float64Array(ways), up: ways.up, pts, lines, houses: new Float64Array(houses), cells, ask, tris };
}
/** → per building asked for what survey() says. */
export function surveyAll(job) {
  const P = job.pts, H = job.houses, Z = job.cells, ways = job.ways, out = [];
  ways.lines = job.lines.map(([at, n, tight, hw, street, covered]) => [P.subarray(at, at + n), tight, hw, null, street, covered]);
  ways.houses = []; ways.cells = []; ways.up = job.up;
  for (let k = 0; k < H.length;) {
    const b = { cx: H[k], cz: H[k + 1], rad: H[k + 2], ring: null, holes: [] }, n = H[k + 3];
    k += 4;
    for (let q = 0; q < n; q++, k += 2) { const r = P.subarray(H[k], H[k] + H[k + 1]); if (q) b.holes.push(r); else b.ring = r; }
    ways.houses.push(b);
  }
  for (let k = 0; k < Z.length; k += 4) ways.cells.push({ x0: Z[k], z0: Z[k + 1], x1: Z[k + 2], z1: Z[k + 3] });
  for (let k = 0; k < job.ask.length; k += 2) out.push(survey(job, job.ask[k], ways, job.ask[k + 1] > 0, () => job.tris && job.tris[k / 2]));
  return out;
}

/**
 * What building i of a tile is, by what the map has under it (mapped: all of that map is there; stands(i): the triangles it stands
 * on, seen from above): null = a building, MODEL = stands(i) gave nothing, or what has to be opened: { kind (js/plateau.js:
 * _refreshWalls), cells (of the height map, opened below), lim (its height, in the units of the height map), lines + nStand
 * (its wall lines that still stand, then the walls along the ways: [ax, az, bx, bz]×n), and for a model that is cut (kind 3
 * and 4) plan + w (see js/cutout.js), from ([wall line, metres along it] per line that stands), shut (the walls along the ways) }.
 */
export function survey(t, i, ways, mapped, stands) {
  const B = t.bld, o = i * BST, bx0 = B[o], bz0 = B[o + 1], bx1 = B[o + 2], bz1 = B[o + 3];
  const dip = t.dip ? t.dip[i] : 0, top = B[o + 4] - dip, low = top < CANOPY_MAX_H;   // top: the height of the model above the ground (the limits are real heights above a street)
  const near = [];   // the ways that pass this model at all
  let high = false, flat = false;
  for (let k = 0; k < ways.length; k += 7) {
    const hw = ways[k + 4];
    if (Math.max(ways[k], ways[k + 2]) < bx0 - hw || Math.min(ways[k], ways[k + 2]) > bx1 + hw || Math.max(ways[k + 1], ways[k + 3]) < bz0 - hw || Math.min(ways[k + 1], ways[k + 3]) > bz1 + hw) continue;
    if (ways.up && ways.up[k / 7]) { if (ways[k + 5] !== 1 || top < ways.up[k / 7] + 3) continue; high = true; }      // (raised: the model lies beside it or under it; or is a roof over it)
    near.push(k);
  }
  if (!near.length) return null;
  // what the map has over the cells of a window (dx, dz: from world coordinates to those of the window)
  const map = (F, w, dx, dz) => {
    for (const k of near) {
      if (flat && ways.up && ways.up[k / 7]) continue;
      const ax = ways[k] + dx, az = ways[k + 1] + dz, ex = ways[k + 2] + dx, ez = ways[k + 3] + dz, kind = ways[k + 5];
      stamp(F, w, ax, az, ex, ez, ways[k + 4], kind === 1 ? TRACKS : kind === 2 ? FOOTWAY : STREET);
      if (kind === 0) stamp(F, w, ax, az, ex, ez, ways[k + 6], CARRIAGE);
      else if (kind === 1) stamp(F, w, ax, az, ex, ez, ways[k + 4] - 0.8, TRACKBED);
    }
    if (!mapped) for (const c of ways.cells) if (c.x1 > bx0 && c.x0 < bx1 && c.z1 > bz0 && c.z0 < bz1) fill(F, w, [[c.x0, c.z0, c.x1, c.z0, c.x1, c.z1, c.x0, c.z1]], dx, dz, MAPPED);
  };
  const houses = (F, w, dx, dz) => { for (const b of ways.houses) if (b.cx + b.rad > bx0 && b.cx - b.rad < bx1 && b.cz + b.rad > bz0 && b.cz - b.rad < bz1) fill(F, w, b.holes && b.holes.length ? [b.ring, ...b.holes] : [b.ring], dx, dz, HOUSE); };
  // over the cells of the height map where the model is
  const h = t.hm, d = h.data, res = h.res, c0 = Math.max(0, Math.floor((bx0 - h.x0) / res)), r0 = Math.max(0, Math.floor((bz0 - h.z0) / res));
  const w = { x0: h.x0 + c0 * res, z0: h.z0 + r0 * res, res, nx: Math.min(h.nx - 1, Math.floor((bx1 - h.x0) / res)) - c0 + 1, nz: Math.min(h.nz - 1, Math.floor((bz1 - h.z0) / res)) - r0 + 1 }, N = w.nx * w.nz;
  if (!(w.nx > 0 && w.nz > 0)) return null;
  const lim = Math.round((B[o + 4] + 0.3) * 10) + 1, F = SCRATCH.length >= N ? SCRATCH.fill(0, 0, N) : (SCRATCH = new Uint8Array(N));
  map(F, w, 0, 0);
  let all = 0, ns = 0, nRoad = 0, nRail = 0, nWay = 0;
  for (let r = 0, q = 0; r < w.nz; r++) for (let c = 0, p = (r + r0) * h.nx + c0; c < w.nx; c++, p++, q++) {
    const v = d[p] & 32767, f = F[q];
    if (!v || v > lim) { F[q] = 0; continue; }
    all++;
    if (!mapped && !(f & MAPPED)) { F[q] = 0; continue; }
    F[q] |= 128; ns++;   // (128: a cell of the model on the map)
    if (f & TRACKS) nRail++; if (f & (STREET | FOOTWAY)) nRoad++; if (f & CARRIAGE) nWay++;
  }
  if (!nWay && !(low && ns >= 6 && (nRail || nRoad >= ns * 0.55))) return null;   // none of the rules below can apply
  houses(F, w, 0, 0);
  let nMap = 0, nPart = 0, sx = 0, sz = 0, sxx = 0, szz = 0, sxz = 0;
  for (let r = 0, q = 0; r < w.nz; r++) for (let c = 0; c < w.nx; c++, q++) {
    const f = F[q];
    if (!(f & 128)) continue;
    sx += c; sz += r; sxx += c * c; szz += r * r; sxz += c * r;
    if (f & HOUSE) nMap++;
    if ((f & TRACKS) || ((f & CARRIAGE) && !(f & HOUSE))) nPart++;
  }
  let whole = false;
  if (low && ns >= 6 && ns >= all * 0.5) {
    if (nRail >= ns * 0.25 && ((top < CANOPY_SHED_H && !high) || nMap <= ns * 0.3)) whole = true;     // platform shed, roof or deck over the tracks
    else if (top < CANOPY_ROAD_H && ns >= 10 && nRoad >= ns * 0.55 && nMap <= ns * 0.3) {     // long and narrow along a street: an arcade
      const mx = sx / ns, mz = sz / ns, a = sxx / ns - mx * mx, c = szz / ns - mz * mz, b = sxz / ns - mx * mz;   // principal axes of the cells
      const m = (a + c) / 2, e = Math.sqrt(Math.max(0, (a - c) * (a - c) / 4 + b * b)), len = Math.sqrt(12 * Math.max(0, m + e)) * res, wid = Math.sqrt(12 * Math.max(0.01, m - e)) * res;
      whole = len >= 10 && len >= wid * 2.5;
    }
  }
  if (!whole && !nWay && !(low && nPart * res * res >= CANOPY_PART_M2)) return null;
  // the model itself (the height map does not say whose roof it holds)
  const tris = stands(i), dx = -t.ox, dz = -t.oz, cells = [];
  if (!tris) return MODEL;
  if (whole) {
    const own = new Uint8Array(N);
    rasterize(own, { ...w, x0: w.x0 + dx, z0: w.z0 + dz }, tris, 1);
    for (let r = 0, q = 0; r < w.nz; r++) for (let c = 0, p = (r + r0) * h.nx + c0; c < w.nx; c++, p++, q++) if (own[q] && (d[p] & 32767) <= lim) cells.push(p);
    return { kind: 2, cells: Int32Array.from(cells), lim, lines: new Float32Array(0), nStand: 0 };
  }
  let m = Math.ceil(res / CUT_RES);
  while (m > 1 && N * m * m > CUT_CELLS) m--;
  const s = res / m, pad = planMargin(s), W = { x0: w.x0 + dx - pad * s, z0: w.z0 + dz - pad * s, res: s, nx: w.nx * m + 2 * pad, nz: w.nz * m + 2 * pad }, n = W.nx * W.nz;
  const own = new Uint8Array(n), G = new Uint8Array(n), hit = new Uint8Array(n);
  flat = true;      // (it is opened below for ways on the ground only: js/deckcut.js takes care of the raised ones)
  rasterize(own, W, tris, 1); map(G, W, dx, dz); houses(G, W, dx, dz);
  let area = 0;
  for (let q = 0; q < n; q++) {
    const f = G[q];
    if (!own[q] || (!mapped && !(f & MAPPED))) continue;
    if (f & TRACKS) { hit[q] = f & TRACKBED ? 2 : 1; area++; }
    else if ((f & STREET) && !(f & HOUSE)) { hit[q] = f & CARRIAGE ? 2 : 1; if (f & CARRIAGE) area++; }
  }
  const part = low && area * s * s >= CANOPY_PART_M2;
  if (!part) hit.fill(0);
  const at = (q) => { const c = q % W.nx, x = Math.floor((W.x0 - dx + (c + 0.5) * s - h.x0) / res), z = Math.floor((W.z0 - dz + ((q - c) / W.nx + 0.5) * s - h.z0) / res); return d[Math.min(h.nz - 1, z) * h.nx + Math.min(h.nx - 1, x)] & 32767; };
  const pass = passages(t, i, ways, W, own, G, at);   // the streets it cuts off
  if (pass) for (const q of pass) if (hit[q] < 2) hit[q] = G[q] & CARRIAGE ? 2 : 1;
  const plan = part || pass ? planOpening(W, own, hit, CANOPY_SIDE) : null;
  if (!plan) return null;
  for (let r = 0; r < w.nz; r++) for (let c = 0, p = (r + r0) * h.nx + c0; c < w.nx; c++, p++) {
    const v = d[p] & 32767;
    if (v && v <= lim && plan.lab[(pad + r * m + (m >> 1)) * W.nx + pad + c * m + (m >> 1)] > 0) cells.push(p);
  }
  const C = { kind: part ? 3 : 4, cells: Int32Array.from(cells), lim, lines: null, nStand: 0, plan, w: W, from: null, shut: closings(W, plan, tris), cuts: new Map(), res: null, ceil: null, close: null };
  stand(t, i, C);
  return C;
}
// what still stands of the wall lines of building i after the ways have been cut through it, and the walls along the ways (C.lines)
function stand(t, i, C) {
  const B = t.bld, sg = t.segs, out = [], from = [], walls = C.walls = new Map();
  for (let k = B[i * BST + 8], e = k + B[i * BST + 9]; k < e; k++) {
    const ax = sg[k * 4], az = sg[k * 4 + 1], dx = sg[k * 4 + 2] - ax, dz = sg[k * 4 + 3] - az, l = Math.sqrt(dx * dx + dz * dz);
    if (l < 0.01) continue;
    const nx = dz / l, nz = -dx / l, sa = az * nx - ax * nz;   // (the outside of a wall line lies on the side (bz − az, ax − bx))
    let s = 0;
    const put = (a, b) => { if (b - a < 0.1) return; out.push(ax + dx / l * a, az + dz / l * a, ax + dx / l * b, az + dz / l * b); from.push(k, a); };
    const w = { nx, nz, p: ax * nx + az * nz, s0: sa, s1: sa + l, cuts: cutsOf(C, nx, nz, ax * nx + az * nz) }, dir = Math.round(Math.atan2(nz, nx) * 20);
    if (walls.has(dir)) walls.get(dir).push(w); else walls.set(dir, [w]);
    for (const c of w.cuts) { if (c[1] - sa <= s) continue; if (c[0] - sa >= l) break; put(s, Math.min(l, c[0] - sa)); s = c[1] - sa; }
    put(s, l);
  }
  C.nStand = out.length / 4; C.from = from;
  for (let j = 0; j < C.shut.length; j += 5) out.push(C.shut[j], C.shut[j + 1], C.shut[j + 2], C.shut[j + 3]);
  C.lines = new Float32Array(out);
}
// the stretches cut out of a wall of a model (see wallCuts in js/cutout.js)
export function cutsOf(C, nx, nz, p) {
  const key = (Math.round(Math.atan2(nz, nx) * 60) + 200) * 100000 + Math.round(p * 8);
  let c = C.cuts.get(key);
  if (!c) C.cuts.set(key, c = wallCuts(C.w, C.plan, nx, nz, p));
  return c;
}
// The streets that building i of a tile cuts off: → the cells to open along them, or null. w: a window over the model
// (tile coordinates, see js/cutout.js), own: its cells there, G: what the map has in them, at(cell): height of the model.
// The carriageway of every street near the model is sampled as a grid (every 0.5 m along it, at most 0.75 m apart
// across). The street is cut off where cells of the model link its two edges without a gap. Of the stretch where
// it is crossed most directly (not a strip of the model that merely runs along one edge), the part is a way through
//  - where the model is lower than CANOPY_CUT_H over the street and the map has no building there (for a public street:
//    whatever the map has there, a footprint that is a little off must not close it), and
//  - where the map itself has a building over the street and the street is a public one: the map draws it through
//    the building.
// A service road or driveway counts only in the first case and only under a model that is lower than CANOPY_CUT_H
// as a whole: inside a larger building it is the garage, the yard or a bus deck on an upper floor, which the map
// does not tell apart from a road on the ground. The mere end of a street reaching less than CANOPY_CUT_RUN into
// the model is no way through.
// Opened are the cells of the model along that part of the street, sidewalks included, that hang together with it.
// A model that leaves an edge of the street free does not cut it off, but where the middle of a street of two lanes
// or more runs lengthwise under it (CANOPY_LONG), and the map has a building there too, the street runs under the
// building: an elevated station over an avenue. It is opened along the street in the same way; and so is every street that
// the map itself calls a tunnel there.
function passages(t, i, ways, w, own, G, at) {
  const B = t.bld, o = i * BST, bx0 = B[o], bz0 = B[o + 1], bx1 = B[o + 2], bz1 = B[o + 3];
  const x0 = w.x0 + t.ox, z0 = w.z0 + t.oz, nx = w.nx, nz = w.nz, res = w.res, STEP = 0.5, dip = t.dip ? t.dip[i] : 0, lowModel = B[o + 4] - dip < CANOPY_CUT_H;
  const cell = (x, z) => {   // the cell of the model under (x,z), or -1
    const c = Math.floor((x - x0) / res), r = Math.floor((z - z0) / res);
    return c >= 0 && r >= 0 && c < nx && r < nz && own[r * nx + c] ? r * nx + c : -1;
  };
  let out = null;
  for (const L of ways.lines) {
    const p = L[0], tg = L[1], hw = L[2], street = L[4], covered = L[5];
    let hit = false;
    for (let k = 0; k + 3 < p.length && !hit; k += 2) hit = Math.max(p[k], p[k + 2]) >= bx0 - tg && Math.min(p[k], p[k + 2]) <= bx1 + tg && Math.max(p[k + 1], p[k + 3]) >= bz0 - tg && Math.min(p[k + 1], p[k + 3]) <= bz1 + tg;
    if (!hit) continue;
    // stations along the line, every STEP metres: [x, z, direction x, direction z] (kept with the line)
    let ST = L[3];
    if (!ST) {
      const A = [];
      for (let k = 0, carry = 0; k + 3 < p.length; k += 2) {
        const ex = p[k + 2] - p[k], ez = p[k + 3] - p[k + 1], len = Math.sqrt(ex * ex + ez * ez);
        if (len < 1e-6) continue;
        let q = carry;
        for (; q <= len; q += STEP) A.push(p[k] + ex / len * q, p[k + 1] + ez / len * q, ex / len, ez / len);
        carry = q - len;
      }
      ST = L[3] = new Float32Array(A);
    }
    const nAll = ST.length / 4;
    // the stations beside the model (one more on either side), as a grid of ns stations × nl samples across
    let aLo = -1, aHi = -1;
    for (let a = 0; a < nAll; a++) { const x = ST[a * 4], z = ST[a * 4 + 1]; if (x < bx0 - tg || x > bx1 + tg || z < bz0 - tg || z > bz1 + tg) continue; if (aLo < 0) aLo = a; aHi = a; }
    if (aLo < 0) continue;
    aLo = Math.max(0, aLo - 1); aHi = Math.min(nAll - 1, aHi + 1);
    const ns = aHi - aLo + 1, S = ST.subarray(aLo * 4, (aHi + 1) * 4);
    const nl = Math.max(5, 2 * Math.ceil(tg / 0.75) + 1), dl = 2 * tg / (nl - 1);
    const M = new Int32Array(ns * nl).fill(-1);   // the cell of the model under every sample
    let any = false;
    for (let a = 0; a < ns; a++) {
      const x = S[a * 4], z = S[a * 4 + 1];
      if (x < bx0 - tg || x > bx1 + tg || z < bz0 - tg || z > bz1 + tg) continue;
      for (let l = 0; l < nl; l++) { const f = -tg + l * dl, q = cell(x - S[a * 4 + 3] * f, z + S[a * 4 + 2] * f); if (q >= 0) { M[a * nl + l] = q; any = true; } }
    }
    if (!any) continue;
    // steps from either edge of the carriageway through covered samples (8 neighbours)
    const flood = (l0) => {
      const D = new Int32Array(ns * nl).fill(-1), Q = [];
      for (let a = 0; a < ns; a++) if (M[a * nl + l0] >= 0) { D[a * nl + l0] = 0; Q.push(a * nl + l0); }
      for (let u = 0; u < Q.length; u++) {
        const k = Q[u], a = (k / nl) | 0, l = k - a * nl;
        for (let da = -1; da <= 1; da++) for (let db = -1; db <= 1; db++) {
          const a2 = a + da, l2 = l + db;
          if (a2 < 0 || l2 < 0 || a2 >= ns || l2 >= nl) continue;
          const k2 = a2 * nl + l2;
          if (D[k2] >= 0 || M[k2] < 0) continue;
          D[k2] = D[k] + 1; Q.push(k2);
        }
      }
      return D;
    };
    const along = (x, z, s1, s2) => {   // is (x,z) within hw of the line, on the stretch s1..s2 of it?
      let bd = hw * hw, bs = NaN, s = 0;
      for (let k = 0; k + 3 < p.length; k += 2) {
        const ex = p[k + 2] - p[k], ez = p[k + 3] - p[k + 1], l2 = ex * ex + ez * ez;
        if (l2 < 1e-12) continue;
        const len = Math.sqrt(l2);
        let u = ((x - p[k]) * ex + (z - p[k + 1]) * ez) / l2; u = u < 0 ? 0 : u > 1 ? 1 : u;
        const dx = x - p[k] - ex * u, dz = z - p[k + 1] - ez * u, d2 = dx * dx + dz * dz;
        if (d2 < bd) { bd = d2; bs = s + u * len; }
        s += len;
      }
      return bs >= s1 && bs <= s2;
    };
    // opens the cells of the model along the stations b1..b2 of the street that hang together with some samples there
    const open = (from, b1, b2) => {
      const s1 = (aLo + b1 - 1.5) * STEP, s2 = (aLo + b2 + 1.5) * STEP, Q = [], seen = new Set();
      for (let u = 0; u < from.length; u++) { const k = from[u], a = (k / nl) | 0; if (a >= b1 && a <= b2 && !seen.has(M[k])) { seen.add(M[k]); Q.push(M[k]); } }
      for (let u = 0; u < Q.length; u++) {
        const q = Q[u], r = (q / nx) | 0, c = q - r * nx;
        for (let e = 0; e < 4; e++) {
          const c2 = c + (e === 0 ? 1 : e === 1 ? -1 : 0), r2b = r + (e === 2 ? 1 : e === 3 ? -1 : 0);
          if (c2 < 0 || r2b < 0 || c2 >= nx || r2b >= nz) continue;
          const q2 = r2b * nx + c2;
          if (seen.has(q2) || !own[q2] || !along(x0 + (c2 + 0.5) * res, z0 + (r2b + 0.5) * res, s1, s2)) continue;
          seen.add(q2); Q.push(q2);
        }
      }
      if (!out) out = [];
      for (let u = 0; u < Q.length; u++) out.push(Q[u]);
    };
    // a street with two lanes or more whose middle runs lengthwise under the model, and under a building of the map
    if (street && tg >= CANOPY_LONG_W) {
      const mid = nl >> 1;
      for (let a = 0, b1 = -1; a <= ns; a++) {
        const q = a < ns ? M[a * nl + mid] : -1, in1 = q >= 0 && (covered || (G[q] & HOUSE) > 0);
        if (in1 && b1 < 0) b1 = a;
        if (in1 || b1 < 0) continue;
        if (covered || (a - b1) * STEP >= CANOPY_LONG) { const from = []; for (let u = b1; u < a; u++) from.push(u * nl + mid); open(from, b1, a - 1); }
        b1 = -1;
      }
    }
    const DL = flood(0), DR = flood(nl - 1), done = new Uint8Array(ns);
    for (let a0 = 0; a0 < ns; a0++) {
      if (done[a0] || DL[a0 * nl + nl - 1] < 0) continue;
      // one barrier: the covered samples that hang together with this one
      const comp = [a0 * nl + nl - 1], inC = new Uint8Array(ns * nl);
      inC[comp[0]] = 1;
      let best = Infinity;
      for (let u = 0; u < comp.length; u++) {
        const k = comp[u], a = (k / nl) | 0, l = k - a * nl;
        if (l === nl - 1) { done[a] = 1; if (DL[k] < best) best = DL[k]; }
        for (let da = -1; da <= 1; da++) for (let db = -1; db <= 1; db++) {
          const a2 = a + da, l2 = l + db;
          if (a2 < 0 || l2 < 0 || a2 >= ns || l2 >= nl) continue;
          const k2 = a2 * nl + l2;
          if (inC[k2] || M[k2] < 0) continue;
          inC[k2] = 1; comp.push(k2);
        }
      }
      // where it is crossed most directly: the samples on the shortest ways across, or nearly. Per station of that
      // stretch: the height of the model there (median) and how much of it the map has as a building
      let a1 = ns, a2 = -1;
      const per = new Map();
      for (let u = 0; u < comp.length; u++) {
        const k = comp[u];
        if (DL[k] < 0 || DR[k] < 0 || DL[k] + DR[k] > best + 2) continue;
        const a = (k / nl) | 0;
        if (a < a1) a1 = a; if (a > a2) a2 = a;
        let e = per.get(a); if (!e) per.set(a, e = []);
        e.push(k);
      }
      if (a2 < 0) continue;
      // 1: no building on the map and the model is low there, 2: the map draws this public street through a building
      const kind = new Uint8Array(a2 - a1 + 1);
      for (const [a, e] of per) {
        const hs = e.map((k) => at(M[k])).sort((x, y) => x - y), nc = e.length;
        let nm = 0;
        for (const k of e) if (G[M[k]] & HOUSE) nm++;
        const lowHere = (hs[hs.length >> 1] - 1) / 10 - dip < CANOPY_CUT_H;
        kind[a - a1] = street ? (nm >= nc * 0.66 ? 2 : lowHere ? 1 : 0) : nm <= nc * 0.34 && lowModel && lowHere ? 1 : 0;
      }
      // (up to 3 m that are neither, between two stretches that are, do not close the way)
      for (let a = 1, last = kind[0] ? 0 : -1; a < kind.length; a++) {
        if (!kind[a]) continue;
        if (last >= 0 && a - last > 1 && a - last <= 7) for (let q = last + 1; q < a; q++) kind[q] = 1;
        last = a;
      }
      for (let r1 = 0; r1 < kind.length; r1++) {
        if (!kind[r1]) continue;
        let r2 = r1;
        while (r2 + 1 < kind.length && kind[r2 + 1]) r2++;
        const b1 = a1 + r1, b2 = a1 + r2;   // one way through: the stations b1..b2
        r1 = r2;
        if ((aLo + b1 === 0 || aLo + b2 === nAll - 1) && (b2 - b1 + 1) * STEP < CANOPY_CUT_RUN) continue;
        open(comp, b1, b2);
      }
    }
  }
  return out;
}
