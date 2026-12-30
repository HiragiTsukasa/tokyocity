// Tokyo Walk - what carries a roof. No three.js, no DOM, no window: this file only calculates (it may run in a worker).
//
// PLATEAU delivers a platform shed, an arcade, a station building over the tracks or a footbridge as a solid block from
// the ground to the roof. js/plateau.js opens such a model below (see CANOPY_* there); this file says WHAT it is and what
// stands under it, so that nothing is left hanging in the air:
//   1 roof on posts over a railway (platform shed, roof over depot tracks): the roof of the model stays as it is (its real
//     form where the model has one), thin, and stands on steel posts at a regular pitch: one row down the middle of the
//     strip between two tracks (two rows on a wide one), one row at the back of a strip with a track on one side only.
//   2 roof on posts along a street (arcade): posts at both edges of the roof, a beam across at every pair; a narrow roof
//     along one side of a street (pavement arcade) has one row, at the kerb.
//   3 storey over a railway (station building over the tracks, footbridge, any building over tracks): the model is cut
//     open over the railway zone only (tracks, the strips between them, mapped platforms): what stands beside the railway
//     stays closed down to the ground, the part over it keeps its walls and roof and gets a floor above the overhead
//     line and columns on the strips between the tracks.
// Posts and columns never stand within the clearance of a track, where vehicles drive, or in the middle of a footway.
// WHERE the real posts stand is not in any data the game has: pitch and form are the usual ones of such structures in
// Japan (see .github/dev-notes/roofs.md for the sources and the measured rule); only the outline, the heights and the
// roof form are real. The height of every foot comes from one function of the caller (js/plateau.js: _foot), so that
// posts follow whatever they stand on.
import { stamp, fill, rasterize } from './cutout.js?v=12';

export const RAIL_CLEAR = 5.8;     // m above the rail: the floor of a storey over tracks (contact wire 5.0–5.4 m + its suspension)
export const STOREY_MIN = 2.6;     // m: what a closed storey needs between its floor and the top of its roof
export const TRAIN_CLEAR = 4.6;            // m over the rails: nothing lower over a track (the trains of the game are 3.98 m high; CANOPY_CLEAR in js/plateau.js)
export const STOREY_H = 8.3;       // m: a model over tracks at least this high holds a storey (RAIL_CLEAR + STOREY_MIN − rounding); lower: a roof on posts
export const SHED_MAX = 11.6;      // m: no platform shed is higher than this over its rails
const HUT_H = 4.0, HUT_LEN = 11;   // m: lower than a train (3.98 m with what it carries on its roof) and shorter than this: not a roof over tracks but a hut beside them
                                   // (where the map draws a track through such a hut, it is a roof on posts all the same, raised over the train: see _raise in js/plateau.js)
export const ARCADE_MAX_H = 15;    // m: an arcade (a roof along a street that the map shows no house under) is lower than this
export const BRIDGE_H = 5.5;       // m: a long model lying ACROSS the tracks at least this high is a bridge (footbridge), whatever else
const ZONE_REACH = 6.5;            // m: the strip between two tracks belongs to the railway when they are no more than twice this apart (edge to edge)
const KEEP = 1, RAIL = 2, STANDS = 4, HARD = 8, ROAD = 32;   // (HARD: inside the structure gauge of a track, or on a carriageway: nothing ever stands there; ROAD: a carriageway or the middle of a footway)
const TRACK_NEAR = 4;              // m: a free strip is beside a track when the band of the track begins this near to it
const SPAN = 12;                   // m: how far a storey over a way reaches out from the part of its model that stands, without a column
const WIDE = 9.5;                  // m: a strip between two tracks wider than this has two rows of posts
const PITCH = [0, 7.5, 6, 9];      // m between posts along the roof: shed, arcade, columns of a storey
const HALF = [0, 0.11, 0.1, 0.3];  // m: half the side of a post / column
const BEAM_W = 0.16, BEAM_D = 0.3; // m: the beam across under a roof on posts
const GIRDER_W = 0.8, GIRDER_D = 1.0;   // m: the girder of a portal under a storey
export const GIRDER_CLEAR = 4.3;    // m: its underside stays this far over the rails (a train of the game is 3.98 m high): where there is less room the girder lies inside the storey
const EDGE = 0.25;                 // m: a post at the edge of a roof stands this far inside it
export const ARCADE_WIDE = 14;            // m: an arcade wider than this (by its principal axes) is not one straight strip: its posts follow the streets under it
const CELLS = 30000;               // the raster a roof is planned on has no more cells than this (0.5 m cells for a roof of 60 m × 100 m with its surroundings; coarser for a larger one)
export const ROOF_REACH = 3.2;     // m: a post stands no farther outside the outline of its roof than this (see the edges in roofPlan) …
export const FAR_REACH = 9;        // … but for a roof that lies over a way all the way: a portal across the way, posts beside it (the caller hands in the ways that far around the model)
export const PORTAL_REACH = 14;    // … and for a storey over a whole street or a viaduct in it (stations of the monorail and of the new transit lines): columns beside the street, this far from it at most, and a girder across
const BODY = 1.7;                  // m: the last resort between two tracks: this far from both centres at least (half a car 1.45 m + half a post + 0.14 m)
const SIDE_CLEAR = 1.75, SIDE_MOVE = 3.2;   // m: the eaves of a low shelter stay this far from the middle of a track (half a car 1.45 m + 0.3 m), and how far it is moved for that at most
const GAUGE_IN = 0.85;             // m: the structure gauge of a track (1.9 m from its centre) + half a post, measured from the edge of the track's band (width / 2 + 1)
const TRACK_KEEP = 0.2, TRACK_SIDE = 1.2;   // m: posts keep (half track width + 1 − TRACK_KEEP) from a track centre (2.7 m on standard gauge: 1.0 m and more
                                            // behind the platform edge); a strip ends "at a track" when one is within half width + 1 + TRACK_SIDE

/**
 * What a model that is opened as a whole is. f: { rail (it lies over tracks), through (a track bed of the map lies under some of it), top (m above
 * the rails under it, or the ground), len, wid (principal axes of its cells, m), ang (direction of the long axis), ways, near (the ways around it:
 * _survey in js/plateau.js) }
 * → 1, 2 or 3 (see above), or 0: a hut, not opened at all.
 */
export function roofKind(f) {
  if (!f.rail) return 2;
  if (f.top < HUT_H && f.len < HUT_LEN && !f.through) return 0;   // lower than a train, shorter than a car, and no track of the map runs through it: a hut, a kiosk, a waiting room beside the track: no roof at all
  const across = Math.abs(Math.sin(f.ang - tracksDir(f.ways, f.near)));   // the long axis against the tracks
  if (f.top >= BRIDGE_H && f.len >= f.wid * 2.2 && across > 0.7) return 3;
  if (f.top < STOREY_H) return 1;
  return f.top < SHED_MAX && f.len >= f.wid * 4 && across < 0.35 ? 1 : 3;   // (a high shed is long and narrow and lies along the tracks)
}
// the mean direction of the tracks in `near`
function tracksDir(ways, near) {
  let tx = 0, tz = 0;
  for (const k of near) if (ways[k + 5] === 1) { const ex = ways[k + 2] - ways[k], ez = ways[k + 3] - ways[k + 1], l = Math.hypot(ex, ez) || 1; tx += (ex * ex - ez * ez) / l; tz += 2 * ex * ez / l; }
  return 0.5 * Math.atan2(tz, tx);
}
/**
 * The model alone (own: its cells, 1, in the window w, world coordinates; F: what the map has in them) against the tracks: is it the roof of a
 * platform? Lower than SHED_MAX over the rails (the caller looks), on the bands of tracks by a fifth at least, no house of the map and no
 * carriageway there, long and narrow along the tracks, and no more than 6 m² of roof to a metre of track beside or under it.
 */
export function platformRoof(own, F, w, ways, near, TRACKS, HOUSE, CARRIAGE) {
  let n = 0, r = 0, h = 0, c = 0, sx = 0, sz = 0, xx = 0, zz = 0, xz = 0;
  for (let j = 0, q = 0; j < w.nz; j++) for (let i = 0; i < w.nx; i++, q++) if (own[q]) { const f = F[q]; n++; if (f & TRACKS) r++; if (f & HOUSE) h++; if (f & CARRIAGE) c++; sx += i; sz += j; xx += i * i; zz += j * j; xz += i * j; }
  if (n < 6 || r < n * 0.2 || h > n * 0.3 || c > n * 0.05) return false;
  const a = xx / n - sx / n * sx / n, b = zz / n - sz / n * sz / n, d = xz / n - sx / n * sz / n, e = Math.sqrt((a - b) * (a - b) / 4 + d * d), m = (a + b) / 2;
  if (m + e < 6.25 * Math.max(0.05, m - e) || Math.abs(Math.sin(0.5 * Math.atan2(2 * d, a - b) - tracksDir(ways, near))) > 0.35) return false;   // (2.5 times as long as wide)
  const l = waysAlong(own, w, ways, near, 1, 4.5);
  return l >= 30 && n * w.res * w.res <= 6 * l;
}
/**
 * The floor of a storey over tracks: was = the height the model would be opened to anyway, roof = the underside of its roof there, gHi = the
 * rails. RAIL_CLEAR over them where a storey is left above it; where the model is too low for that, less, but never less than a train needs
 * (TRAIN_CLEAR): what is left there is a roof, not a storey, and what of it is lower still is raised to that height (lidSlab).
 */
export function overTracks(roof, gHi, was) { return Math.max(was, Math.min(gHi + RAIL_CLEAR, roof - (STOREY_MIN - 0.45)), gHi + TRAIN_CLEAR); }

/**
 * A low shelter whose roof reaches into the way of a train, or lies over the track altogether: model and map do not fit there by a metre or
 * two (a tram shelter 3 m high never stands over the rails). → [sx, sz], how far it has to be moved, square to the track, until no part of
 * its roof is nearer than SIDE_CLEAR to the middle of any track ([0, 0]: it is clear as it stands), or null: no place within SIDE_MOVE.
 * tris: the roof from above ([x, z]×3 per triangle), near: the ways around it, dx, dz: from world to its coordinates.
 */
export function besideTrack(tris, ways, near, dx, dz) {
  const P = [], T = [];
  for (let k = 0; k < tris.length; k += 6) for (let e = 0; e < 3; e++) {   // (points on the edges of its triangles, a metre apart at most: no track passes between them unseen)
    const f = (e + 1) % 3, ax = tris[k + e * 2], az = tris[k + e * 2 + 1], ex = tris[k + f * 2] - ax, ez = tris[k + f * 2 + 1] - az, n = Math.max(1, Math.ceil(Math.hypot(ex, ez)));
    for (let j = 0; j < n; j++) P.push(ax + ex * j / n, az + ez * j / n);
  }
  let tx = 0, tz = 0;
  for (const k of near) if (ways[k + 5] === 1) {
    const ax = ways[k] + dx, az = ways[k + 1] + dz, ex = ways[k + 2] + dx - ax, ez = ways[k + 3] + dz - az, l = Math.hypot(ex, ez);
    if (l < 0.01) continue;
    T.push(ax, az, ex, ez, l * l); tx += (ex * ex - ez * ez) / l; tz += 2 * ex * ez / l;
  }
  if (!T.length || !P.length) return [0, 0];
  const ang = 0.5 * Math.atan2(tz, tx), vx = -Math.sin(ang), vz = Math.cos(ang);
  const clear = (s) => {
    for (let k = 0; k < T.length; k += 5) for (let j = 0; j < P.length; j += 2) {
      const x = P[j] + vx * s - T[k], z = P[j + 1] + vz * s - T[k + 1], f = Math.max(0, Math.min(1, (x * T[k + 2] + z * T[k + 3]) / T[k + 4])), a = x - T[k + 2] * f, b = z - T[k + 3] * f;
      if (a * a + b * b < SIDE_CLEAR * SIDE_CLEAR) return false;
    }
    return true;
  };
  for (let d = 0; d <= SIDE_MOVE; d += 0.1) { if (clear(d)) return [vx * d, vz * d]; if (d && clear(-d)) return [-vx * d, -vz * d]; }
  return null;
}
/**
 * The metres of way (kind: 1 tracks, 0 streets, 2 footways) that run along a roof, under it or no farther than `side` m beside it (own: its cells,
 * 1, in the window w, world coordinates). A roof over a footway with a track all along it is that of a platform, not an arcade, however it bends
 * and even where no track's band reaches under it.
 */
export function waysAlong(own, w, ways, near, kind, side) {
  const is = (x, z) => { const c = Math.floor((x - w.x0) / w.res), r = Math.floor((z - w.z0) / w.res); return c >= 0 && r >= 0 && c < w.nx && r < w.nz && own[r * w.nx + c]; };
  let m = 0;
  for (const k of near) if (ways[k + 5] === kind) {
    const ex = ways[k + 2] - ways[k], ez = ways[k + 3] - ways[k + 1], l = Math.hypot(ex, ez), n = Math.max(1, Math.round(l / 3));
    if (l < 0.01) continue;
    for (let j = 0; j < n; j++) {
      const x = ways[k] + ex * (j + 0.5) / n, z = ways[k + 1] + ez * (j + 0.5) / n;
      for (let d = -side; d <= side; d += 1.5) if (is(x - ez / l * d, z + ex / l * d)) { m += l / n; break; }
    }
  }
  return m;
}

/** The platforms of the map (plats: [ring or line [x, z, …], half width (0: a ring)]×n) into a window. */
export function platforms(G, w, plats, dx, dz, bit) {
  for (let i = 0; i < plats.length; i += 2) {
    const p = plats[i], hw = plats[i + 1];
    if (!hw) fill(G, w, [p], dx, dz, bit);
    else for (let j = 0; j + 3 < p.length; j += 2) stamp(G, w, p[j] + dx, p[j + 1] + dz, p[j + 2] + dx, p[j + 3] + dz, hw, bit);
  }
}
/**
 * The railway zone of a window: the cells with one of the bits `tracks` in G, and what lies between such cells no more than
 * 2 × reach metres apart (the strip between two tracks: an island platform), and the cells with one of the bits `also`
 * (mapped platforms). → Uint8Array, 1 in the zone.
 */
export function railZone(w, G, tracks, also, reach = ZONE_REACH) {
  if (w.nx * w.nz > 24000) {   // (a large station: looked at in cells of twice the size, a quarter of the work; the tracks themselves stay exact)
    const { nx, nz } = w, mx = (nx + 1) >> 1, mz = (nz + 1) >> 1, H = new Uint8Array(mx * mz), Z = new Uint8Array(nx * nz);
    for (let r = 0, q = 0; r < nz; r++) for (let c = 0, h = (r >> 1) * mx; c < nx; c++, q++) if (G[q] & tracks) H[h + (c >> 1)] = 1;
    const S = railZone({ nx: mx, nz: mz, res: w.res * 2 }, H, 1, 0, reach), strip = (c, r) => c >= 0 && r >= 0 && c < mx && r < mz && S[r * mx + c] && !H[r * mx + c];
    for (let r = 0, q = 0; r < nz; r++) for (let c = 0; c < nx; c++, q++) {
      if (G[q] & (tracks | also)) { Z[q] = 1; continue; }
      const a = c >> 1, b = r >> 1, h = b * mx + a;
      if (S[h] && (!H[h] || strip(a - 1, b) || strip(a + 1, b) || strip(a, b - 1) || strip(a, b + 1))) Z[q] = 1;
    }
    return Z;
  }
  const { nx, nz } = w, n = nx * nz, far = Math.max(1, Math.round(reach / w.res)), D = new Uint8Array(n), Z = new Uint8Array(n);
  const spread = () => {   // D: 0 at the start cells, 255 elsewhere → steps along the grid to the nearest of them (exact in two sweeps; no more than 255)
    for (let r = 0, q = 0; r < nz; r++) for (let c = 0; c < nx; c++, q++) { let d = D[q]; if (!d) continue; if (c && D[q - 1] < d) d = D[q - 1] + 1; if (r && D[q - nx] < d) d = D[q - nx] + 1; D[q] = d; }
    for (let r = nz - 1, q = n - 1; r >= 0; r--) for (let c = nx - 1; c >= 0; c--, q--) { let d = D[q]; if (!d) continue; if (c < nx - 1 && D[q + 1] < d) d = D[q + 1] + 1; if (r < nz - 1 && D[q + nx] < d) d = D[q + nx] + 1; D[q] = d; }
  };
  for (let q = 0; q < n; q++) D[q] = G[q] & tracks ? 0 : 255;
  spread();
  for (let q = 0; q < n; q++) { Z[q] = D[q] <= far ? 1 : 0; D[q] = Z[q] ? 255 : 0; }   // widened by `far`
  spread();
  for (let q = 0; q < n; q++) Z[q] = (Z[q] && D[q] > far) || (G[q] & (tracks | also)) ? 1 : 0;   // and narrowed again: only what was closed in stays
  return Z;
}

/** how far a point (in the frame of the ways) is from the line of way k, m */
function away(ways, k, x, z) {
  const ax = ways[k], az = ways[k + 1], ex = ways[k + 2] - ax, ez = ways[k + 3] - az, f = Math.max(0, Math.min(1, ((x - ax) * ex + (z - az) * ez) / (ex * ex + ez * ez || 1)));
  return Math.hypot(x - ax - ex * f, z - az - ez * f);
}

/**
 * Where the posts of a roof (mode 1, 2) or the columns of a storey (mode 3) stand.
 *   o: { mode, ways, near (see _survey in js/plateau.js: the ways around the model, and which of them pass it), dx, dz (from
 *        world to tile coordinates),
 *        tris (mode 1, 2: the model from above, [ax, az, bx, bz, cx, cz]×n in tile coordinates), box ([x0, z0, x1, z1], the same),
 *        w, lab (mode 3: the window of the cut and its plan, see js/cutout.js: lab > 0 = opened, −1 = the model stands),
 *        far (mode 3, set by itself: the second pass, with the columns as far as PORTAL_REACH beside the model),
 *        shelter (mode 1: a low shelter beside the track; its posts stand under its own roof, as far from the tracks as it reaches,
 *        also where a street of the map reaches under it: that is the platform of a tram stop, which the map does not know),
 *        across (mode 2, set by itself: a portal across the way also under a roof that does not reach over it),
 *        low (mode 3, optional, (x, z) → true where a girder would be in the way of a train on the track there),
 *        block (optional, (x, z, own) → true where another building stands: no post goes there) }
 * → null (nothing to stand) or { mode, half, ux, uz (the direction of the rows), reach (m: how far a post stands beside its roof at most), posts: Float32Array [x, z]×n, under: Float32Array [x, z]×n
 *   (the place under the roof that post carries: where its height is read), beams: Float32Array
 *   [ax, az, bx, bz, first post, posts]×m (one per group of posts that carries a beam across; in mode 3 the girders of portals only), lines:
 *   Float32Array [ax, az, bx, bz]×k (what blocks a walker: js/world.js setWalls) }, all in tile coordinates.
 */
export function roofPlan(o) {
  const mode = o.mode, ways = o.ways, dx = o.dx, dz = o.dz;
  let w = o.w, own, K;
  if (mode === 3) {
    const n = w.nx * w.nz;
    own = new Uint8Array(n); K = new Uint8Array(n);
    for (let q = 0; q < n; q++) { if (o.lab[q] > 0) own[q] = 1; else if (o.lab[q] < 0) K[q] = STANDS; }
  } else {
    const b = o.box, pad = FAR_REACH + 1, res = Math.max(0.5, Math.sqrt((b[2] - b[0] + 2 * pad) * (b[3] - b[1] + 2 * pad) / CELLS));
    w = { x0: b[0] - pad, z0: b[1] - pad, res, nx: Math.ceil((b[2] - b[0] + 2 * pad) / res), nz: Math.ceil((b[3] - b[1] + 2 * pad) / res) };
    own = new Uint8Array(w.nx * w.nz); K = new Uint8Array(w.nx * w.nz);
    rasterize(own, w, o.tris, 1);
  }
  // where no post may stand, and where a track is near; the direction of the tracks
  // (a post stands anywhere in a cell that is free: the bands are widened by what a cell reaches, m)
  let tx = 0, tz = 0;
  const m = w.res * 0.71;
  for (const k of o.near) {
    const ax = ways[k] + dx, az = ways[k + 1] + dz, bx = ways[k + 2] + dx, bz = ways[k + 3] + dz, kind = ways[k + 5];
    if (kind === 1) {
      stamp(K, w, ax, az, bx, bz, ways[k + 4] + Math.max(TRACK_SIDE, w.res * 1.5 + m - TRACK_KEEP), RAIL); stamp(K, w, ax, az, bx, bz, ways[k + 4] - TRACK_KEEP + m, KEEP); stamp(K, w, ax, az, bx, bz, ways[k + 4] - GAUGE_IN + m, HARD);
      const l = Math.hypot(bx - ax, bz - az) || 1; tx += ((bx - ax) * (bx - ax) - (bz - az) * (bz - az)) / l; tz += 2 * (bx - ax) * (bz - az) / l;
    } else if (kind === 2) { stamp(K, w, ax, az, bx, bz, Math.max(0.75, ways[k + 4] * 0.5) + m * 0.5, KEEP); stamp(K, w, ax, az, bx, bz, Math.max(0.5, ways[k + 4] * 0.35), HARD | ROAD); }
    else stamp(K, w, ax, az, bx, bz, ways[k + 6] + 0.45 + m, KEEP | HARD | ROAD);   // a street: beside its carriageway (ways[k + 6] is 0.3 m less than half of it)
  }
  const { nx, nz, res } = w;
  // (another building stands in a cell: asked only where a post might go, and remembered: 1 yes, 2 no)
  const Bk = o.block ? new Uint8Array(nx * nz) : null;
  const blk = (q) => { if (!Bk) return false; let v = Bk[q]; if (!v) { const c = q % nx; v = Bk[q] = o.block(w.x0 + (c + 0.5) * res, w.z0 + ((q - c) / nx + 0.5) * res, own[q]) ? 1 : 2; } return v === 1; };
  let ang, wide = 0;
  if (mode !== 2 && (tx || tz)) ang = 0.5 * Math.atan2(tz, tx);
  else {   // the long axis of the roof
    let n = 0, sx = 0, sz = 0, sxx = 0, szz = 0, sxz = 0;
    for (let r = 0, q = 0; r < nz; r++) for (let c = 0; c < nx; c++, q++) if (own[q]) { n++; sx += c; sz += r; sxx += c * c; szz += r * r; sxz += c * r; }
    if (!n) return null;
    const pa = sxx / n - sx / n * sx / n, pc = szz / n - sz / n * sz / n, pb = sxz / n - sx / n * sz / n;
    ang = 0.5 * Math.atan2(2 * pb, pa - pc);
    wide = Math.sqrt(12 * Math.max(0.01, (pa + pc) / 2 - Math.sqrt(Math.max(0, (pa - pc) * (pa - pc) / 4 + pb * pb)))) * res;
  }
  const ux = Math.cos(ang), uz = Math.sin(ang), vx = -uz, vz = ux;
  if (mode === 2 && wide > ARCADE_WIDE) { const A = alongStreets(o, w, own, K, blk, ux, uz); if (A) return A; }
  // the roof along (u) and across (v) that direction, in metres from the corner of the window
  let u0 = Infinity, u1 = -Infinity, v0 = Infinity, v1 = -Infinity, any = 0;
  for (let r = 0, q = 0; r < nz; r++) for (let c = 0; c < nx; c++, q++) if (own[q]) {
    const x = (c + 0.5) * res, z = (r + 0.5) * res, u = x * ux + z * uz, v = x * vx + z * vz;
    if (u < u0) u0 = u; if (u > u1) u1 = u; if (v < v0) v0 = v; if (v > v1) v1 = v; any++;
  }
  if (!any) return null;
  const out = o.far ? PORTAL_REACH : FAR_REACH;
  let left = false, house = false;   // (mode 2: a slice was left without the posts of a portal; a house stands beside such a slice)
  let bare = 0, run = 0;   // slices of a storey that nothing carries: in a row up to here, the most of them in a row
  const L = u1 - u0, end = L > 2.4 ? 1.2 : L / 2, bays = Math.max(1, Math.round((L - 2 * end) / (o.shelter ? 4 : PITCH[mode]))), half = HALF[mode];
  const posts = [], under = [], beams = [], step = res * 0.5, ext = out + step, ns = Math.ceil((v1 - v0 + 2 * ext) / step) + 1, S = new Uint8Array(ns + 2);
  const cell = (u, v) => { const c = Math.floor((u * ux + v * vx) / res), r = Math.floor((u * uz + v * vz) / res); return c < 0 || r < 0 || c >= nx || r >= nz ? -1 : r * nx + c; };
  const at = (j) => v0 - ext + j * step;
  // no girder of a storey over a track so close under the ceiling that a train would touch it (o.low: asked at the track)
  const low = (u, v2, v3) => {
    const gx = u * ux + w.x0 - dx, gz = u * uz + w.z0 - dz;
    if (o.low) for (const k of o.near) if (ways[k + 5] === 1) for (let v = v2; v <= v3 + 1; v += 1) if (away(ways, k, gx + v * vx, gz + v * vz) < 2.2 && o.low(gx + v * vx, gz + v * vz)) return true;
    return false;
  };
  // is a slice of a storey carried by a pier of the line that stands under it (o.piers: [x, z, half its size]×n)?
  const borne = (u, lo, hi) => {
    const P = o.piers;
    if (mode === 3 && P) for (let k = 0; k < P.length; k += 3) { const x = P[k] + dx - w.x0, z = P[k + 1] + dz - w.z0, v = x * vx + z * vz; if (v > lo - P[k + 2] - 1.5 && v < hi + P[k + 2] + 1.5 && Math.abs(x * ux + z * uz - u) < SPAN + P[k + 2]) return true; }
    return false;
  };
  for (let b = 0; b <= bays; b++) {
    const u = L > 2.4 ? u0 + end + (L - 2 * end) * b / bays : u0 + L / 2;
    if (b && L <= 2.4) break;
    if (o.shelter) {
      let lo = Infinity, hi = -Infinity;
      for (let v = v0; v <= v1 + step; v += step) { const q = cell(u, v); if (q >= 0 && own[q]) { if (v < lo) lo = v; if (v > hi) hi = v; } }
      if (hi < lo) continue;
      let best = -999, bv = 0;
      for (let v = Math.min(lo + 0.1, (lo + hi) / 2); v <= Math.max(hi - 0.1, (lo + hi) / 2) + 1e-6; v += 0.1) {
        const x = u * ux + v * vx + w.x0 - dx, z = u * uz + v * vz + w.z0 - dz;
        let d = 12;
        for (const k of o.near) if (ways[k + 5] === 1) d = Math.min(d, away(ways, k, x, z));
        const q = cell(u, v);
        if (q >= 0 && (K[q] & ROAD)) d -= 100;   // (beside the carriageway, if any of the roof is)
        if (d > best) { best = d; bv = v; }
      }
      // (a street that runs ACROSS the shelter is no platform: no post in it, except when the shelter would stand on nothing)
      const px = u * ux + bv * vx + w.x0 - dx, pz = u * uz + bv * vz + w.z0 - dz;
      if ((posts.length || b < bays) && o.near.some((k) => { const ex = ways[k + 2] - ways[k], ez = ways[k + 3] - ways[k + 1]; return !ways[k + 5] && Math.abs(ex * ux + ez * uz) < 0.7 * Math.hypot(ex, ez) && away(ways, k, px, pz) < ways[k + 6] + 0.3; })) continue;
      beams.push(u * ux + lo * vx + w.x0, u * uz + lo * vz + w.z0, u * ux + hi * vx + w.x0, u * uz + hi * vz + w.z0, posts.length / 2, 1);
      posts.push(u * ux + bv * vx + w.x0, u * uz + bv * vz + w.z0); under.push(u * ux + bv * vx + w.x0, u * uz + bv * vz + w.z0);
      continue;
    }
    // the samples across: 1 roof, 2 free for a post, 4 a track is near, 8 the model stands, 16 no post may stand, 32 nothing may stand (outside the window: unknown, so nothing stands there), 64 another building, 128 a carriageway
    for (let j = 0; j < ns; j++) { const q = cell(u, at(j)), bk = q >= 0 && blk(q); S[j] = q < 0 ? 176 : (own[q] ? 1 | ((K[q] & KEEP) || bk ? 0 : 2) : 0) | (K[q] & RAIL ? 4 : 0) | (K[q] & STANDS ? 8 : 0) | (K[q] & KEEP ? 16 : 0) | (K[q] & HARD ? 32 : 0) | (bk ? 64 : 0) | (K[q] & ROAD ? 128 : 0); }
    const p0 = posts.length;
    let none = false;
    for (let j = 0; j < ns;) {
      if (!(S[j] & 1)) { j++; continue; }
      let e = j; while (e + 1 < ns && (S[e + 1] & 1)) e++;       // the roof from sample j to sample e
      const first = posts.length / 2, put = (v) => {   // a post, and the place under the roof that it carries (a post may stand beside its roof)
        const vr = Math.min(at(e), Math.max(at(j), v));
        posts.push(u * ux + v * vx + w.x0, u * uz + v * vz + w.z0); under.push(u * ux + vr * vx + w.x0, u * uz + vr * vz + w.z0);
      };
      // a track runs beside the strip that ends at sample k: its band begins there, or behind what else keeps posts away (the line of a
      // platform's edge, a footway along it) within TRACK_NEAR
      const track = (k, sgn, end) => { for (let d = 0; d * step <= TRACK_NEAR; d++, k += sgn) { if (S[k] & 4) return k === end || d || (S[k + sgn] & 16) ? 1 : 0; if (k === end || !(S[k + sgn] & 16)) return 0; } return 0; };
      for (let a = j; a <= e;) {
        if (!(S[a] & 2)) { a++; continue; }
        let z = a; while (z < e && (S[z + 1] & 2)) z++;         // a free strip from a to z
        const va = at(a), vb = at(z), wv = vb - va + step, ra = track(a, -1, j), rb = track(z, 1, e);
        if (mode === 2) { /* an arcade stands at its edges: below */ }
        else if (ra && rb) { if (wv > WIDE) { put(va + wv * 0.25); put(vb - wv * 0.25); } else if (wv >= (mode === 3 ? 1.2 : 0.5)) put((va + vb) / 2); }
        else if (ra || rb) {
          const back = ra ? vb : va, sgn = ra ? -1 : 1, shut = mode === 3 && (ra ? z < ns - 1 && (S[z + 1] & 8) : a > 0 && (S[a - 1] & 8));
          if (!shut && wv >= (mode === 3 ? 1.2 : 0.5)) { put(back + sgn * Math.min(mode === 3 ? 0.6 : 0.5, wv / 2)); if (wv > WIDE) put((ra ? va : vb) - sgn * 1.0); }
        } else if (mode === 1) { if (wv >= 3.2) { put(va + EDGE); put(vb - EDGE); } else if (wv >= 0.5) put((va + vb) / 2); }
        a = z + 1;
      }
      // (a storey is carried by the parts of the model that stand beside the way; where none stands within SPAN, columns at its edges)
      const stLo = mode === 3 && j > 0 && (S[j - 1] & 8), stHi = mode === 3 && e < ns - 1 && (S[e + 1] & 8);
      if (posts.length / 2 === first && !borne(u, at(j), at(e)) && (mode !== 3 || !((stLo && stHi) || ((stLo || stHi) && (e - j + 1) * step < SPAN)))) {
        // nothing stands yet: posts at the edges of the roof, moved outwards off a way where the roof ends over one
        const lo = at(j), hi = at(e), wide = hi - lo + step;
        // a post at an edge of the roof, moved outwards (by `reach` at most) off what `mask` forbids
        const edge = (v, sgn, j0, mask = 80, reach = ROOF_REACH - 0.2) => {
          let k = 0; while (k * step <= wide / 2 - 0.6 && (S[j0 + sgn * k] & 64)) k++;   // (a building reaches under the roof at this edge: the post stands in front of it)
          if (k && k * step <= wide / 2 - 0.6 && !(S[j0 + sgn * k] & mask)) { put(v + sgn * k * step); return; }
          for (k = 0; k * step <= reach; k++) { const jj = j0 - sgn * k; if (jj < 0 || jj >= ns) return; if (!(S[jj] & mask)) { put(v - sgn * k * step); return; } }
        };
        const EG = mode === 3 ? half + 0.1 : EDGE;
        if (wide >= 3.2) { if (!stLo) edge(lo + EG, 1, j); if (!stHi) edge(hi - EG, -1, e); }
        else {   // a narrow roof along one side of a way: one row, on the side of the way (the kerb), or in the middle
          const wayLo = j > 0 && (S[j - 1] & 16) || (S[j] & 16), wayHi = e < ns - 1 && (S[e + 1] & 16) || (S[e] & 16);
          if (wayLo && !wayHi) { let k = j; while (k < e && (S[k] & 16)) k++; if (!(S[k] & 80)) put(at(k)); }
          else if (wayHi && !wayLo) { let k = e; while (k > j && (S[k] & 16)) k--; if (!(S[k] & 80)) put(at(k)); }
          else if (!(S[(j + e) >> 1] & 80)) put((lo + hi) / 2);
        }
        if (mode === 1 && posts.length / 2 === first) {
          // tracks under all of it: slim posts between the tracks, outside their structure gauge (as the posts of a gantry stand), or beside them
          for (let a = j; a <= e;) { if (S[a] & 96) { a++; continue; } let z = a; while (z < e && !(S[z + 1] & 96)) z++; put((at(a) + at(z)) / 2); a = z + 1; }
          if (posts.length / 2 === first) { edge(lo, 1, j, 96); edge(hi, -1, e, 96); }
        }
        if (mode !== 3 && posts.length / 2 === first) { edge(lo, 1, j, 80, FAR_REACH); edge(hi, -1, e, 80, FAR_REACH); }   // a way under all of it: a portal across the way
        if (mode === 2 && !o.across && posts.length / 2 > first) {   // … but only where the roof itself lies across the way: that of a pavement arcade does not reach over the street, and has no beams over it: it rests on the houses beside it
          let v2 = Infinity, v3 = -Infinity;
          for (let k = first; k < posts.length / 2; k++) { const v = (posts[k * 2] - w.x0) * vx + (posts[k * 2 + 1] - w.z0) * vz; if (v < v2) v2 = v; if (v > v3) v3 = v; }
          if (Math.max(hi, v3) - Math.min(lo, v2) > wide * 2 + 1) {
            posts.length = under.length = first * 2; left = true;
            for (let k = Math.max(0, j - Math.ceil(2.5 / step)), m = Math.min(ns - 1, e + Math.ceil(2.5 / step)); k <= m; k++) if (S[k] & 64) house = true;
          }
        }
        if (mode === 3 && posts.length / 2 === first) {
          if (!o.far) none = true;
          else {   // the same for a storey: a column on either side of the way (or the part of the model that stands there) and a girder across; never one that only reaches out
            const m0 = posts.length;
            if (!stLo) edge(lo + EG, 1, j, 80, out);
            const a = stLo || posts.length > m0, m1 = posts.length;
            if (!stHi) edge(hi - EG, -1, e, 80, out);
            if (!a || !(stHi || posts.length > m1)) { posts.length = m0; under.length = m0; }
            else {
              let v2 = lo, v3 = hi;
              for (let k = first; k < posts.length / 2; k++) { const v = (posts[k * 2] - w.x0) * vx + (posts[k * 2 + 1] - w.z0) * vz; if (v < v2) v2 = v; if (v > v3) v3 = v; }
              if (low(u, v2, v3)) { posts.length = m0; under.length = m0; }
              else beams.push(u * ux + v2 * vx + w.x0, u * uz + v2 * vz + w.z0, u * ux + v3 * vx + w.x0, u * uz + v3 * vz + w.z0, first, posts.length / 2 - first);
            }
          }
        }
        if ((mode === 1 || o.far) && posts.length / 2 === first) {
          // the last resort: between the two tracks that lie farthest apart under it, clear of the cars (exact, from the lines of the tracks)
          const X = [];
          for (const k of o.near) if (ways[k + 5] === 1) {
            const ax = ways[k] + dx - w.x0, az = ways[k + 1] + dz - w.z0, bx = ways[k + 2] + dx - w.x0, bz = ways[k + 3] + dz - w.z0, ua = ax * ux + az * uz - u, ub = bx * ux + bz * uz - u;
            if (ua * ub > 0 || ua === ub) continue;
            const f = ua / (ua - ub), l = Math.hypot(bx - ax, bz - az) || 1;
            X.push((ax + (bx - ax) * f) * vx + (az + (bz - az) * f) * vz, Math.abs((bx - ax) * ux + (bz - az) * uz) / l);
          }
          let best = 0, bv = 0, off = Infinity;
          for (let a = 0; a < X.length; a += 2) {   // (few tracks: every one against its next neighbour above)
            let nb = Infinity, nc = 1;
            for (let c = 0; c < X.length; c += 2) if (X[c] > X[a] + 0.01 && X[c] < nb) { nb = X[c]; nc = X[c + 1]; }
            if (nb === Infinity) continue;
            const mid = (X[a] + nb) / 2, px = u * ux + mid * vx + w.x0 - dx, pz = u * uz + mid * vz + w.z0 - dz;
            let g = (nb - X[a]) / 2 * Math.min(X[a + 1], nc);
            for (const k of o.near) if (ways[k + 5] === 1) g = Math.min(g, away(ways, k, px, pz));   // (a track that ends or branches off beside this slice)
            if (mode === 1) { if (mid > lo && mid < hi && g > best) { best = g; bv = mid; } }
            else { const d = Math.max(0, lo - mid, mid - hi); if (g >= 1.5 + half && d < Math.min(off, out)) { off = d; best = g; bv = mid; } }   // (a storey: a pier between the two tracks nearest to it, clear of the cars, with a girder that reaches out to it, as the T-shaped piers of a monorail)
          }
          if (best >= BODY && !(S[Math.max(0, Math.min(ns - 1, Math.round((bv - v0 + ext) / step)))] & 192)) {   // (never on a street that crosses under it, nor in a building)
            const v2 = Math.min(lo, bv), v3 = Math.max(hi, bv);
            if (mode !== 3 || !low(u, v2, v3)) put(bv);
            if (mode === 3 && posts.length / 2 > first) { beams.push(u * ux + v2 * vx + w.x0, u * uz + v2 * vz + w.z0, u * ux + v3 * vx + w.x0, u * uz + v3 * vz + w.z0, first, 1); }
          }
        }
      }
      const n = posts.length / 2 - first;
      if (n && mode !== 3) {   // the beam across: under the whole width of the roof, and out to a post that stands beside it
        let lo = at(j) + 0.1, hi = at(e) - 0.1;
        for (let k = first; k < first + n; k++) { const v = (posts[k * 2] - w.x0) * vx + (posts[k * 2 + 1] - w.z0) * vz; if (v < lo) lo = v; if (v > hi) hi = v; }
        beams.push(u * ux + lo * vx + w.x0, u * uz + lo * vz + w.z0, u * ux + hi * vx + w.x0, u * uz + hi * vz + w.z0, first, n);
      }
      j = e + 1;
    }
    bare = none && posts.length === p0 ? bare + 1 : 0; if (bare > run) run = bare;
  }
  if (run > 1 || run > bays) {   // a way lies under all of it, or under two slices in a row (one alone is a span between its other columns): once more, with room for columns beside the way
    const c = Math.ceil((PORTAL_REACH + 1) / res), W = { x0: w.x0 - c * res, z0: w.z0 - c * res, res, nx: nx + 2 * c, nz: nz + 2 * c }, lab = new Int16Array(W.nx * W.nz);
    for (let r = 0; r < nz; r++) for (let q = 0; q < nx; q++) lab[(r + c) * W.nx + q + c] = o.lab[r * nx + q];
    return roofPlan({ ...o, w: W, lab, far: true });
  }
  if (!posts.length && left && !house) return roofPlan({ ...o, across: true });   // (nothing at all beside it: then the portal after all, or it would hang in the air)
  if (!posts.length) return null;
  const lines = [];
  let reach = 0;   // how far a post stands from the place under the roof that it carries
  for (let k = 0; k < posts.length; k += 2) {
    const x = posts[k], z = posts[k + 1];
    lines.push(x - ux * half, z - uz * half, x + ux * half, z + uz * half);
    if (half >= 0.25) lines.push(x - vx * half, z - vz * half, x + vx * half, z + vz * half);
    reach = Math.max(reach, Math.hypot(x - under[k], z - under[k + 1]));
  }
  return { mode, half, ux, uz, reach, posts: new Float32Array(posts), under: new Float32Array(under), beams: new Float32Array(beams), lines: new Float32Array(lines) };
}

// An arcade over more than one street, or over a bent one: a pair of posts at every PITCH along each street or footway
// that runs under the roof, one at either edge of the roof (moved outwards off the way where the roof ends over it), and
// a beam across; none where the roof goes on to the side (another street joins).
function alongStreets(o, w, own, K, blk, ux, uz) {
  const ways = o.ways, dx = o.dx, dz = o.dz, { nx, nz, res } = w, step = res * 0.5, far = 12, pitch = PITCH[2], half = HALF[2];
  const cell = (x, z) => { const c = Math.floor((x - w.x0) / res), r = Math.floor((z - w.z0) / res); return c < 0 || r < 0 || c >= nx || r >= nz ? -1 : r * nx + c; };
  const posts = [], under = [], beams = [];
  let s = 0, px = NaN, pz = NaN;
  for (const k of o.near) {
    if (ways[k + 5] === 1) continue;
    const ax = ways[k] + dx, az = ways[k + 1] + dz, bx = ways[k + 2] + dx, bz = ways[k + 3] + dz, l = Math.hypot(bx - ax, bz - az);
    if (l < 0.01) continue;
    if (!(Math.abs(ax - px) < 0.05 && Math.abs(az - pz) < 0.05)) s = pitch / 2;   // (a new street: its first pair stands half a pitch in)
    px = bx; pz = bz;
    const ex = (bx - ax) / l, ez = (bz - az) / l, nX = -ez, nZ = ex;
    for (; s <= l; s += pitch) {
      const cx = ax + ex * s, cz = az + ez * s, q0 = cell(cx, cz);
      if (q0 < 0 || !own[q0]) continue;
      const edge = (sgn) => { let d = 0; while (d < far) { const q = cell(cx + nX * sgn * (d + step), cz + nZ * sgn * (d + step)); if (q < 0 || !own[q]) break; d += step; } return d; };
      const d0 = edge(-1), d1 = edge(1), first = posts.length / 2;
      if (d0 >= far || d1 >= far || d0 + d1 < 2.4) continue;
      for (let e = 0; e < 2; e++) {
        const sgn = e ? 1 : -1, d = e ? d1 : d0, v0 = Math.max(0, d - EDGE), at = (v) => cell(cx + nX * sgn * v, cz + nZ * sgn * v);
        let v = v0, q = at(v);
        while (v > 1.2 && q >= 0 && blk(q)) { v -= step; q = at(v); }   // (a building reaches under the roof: the post stands in front of it)
        if (!(v < v0 && q >= 0 && !(K[q] & KEEP) && !blk(q))) { v = -1; for (let m = 0; m * step <= ROOF_REACH - 0.2; m++) { q = at(v0 + m * step); if (q >= 0 && !(K[q] & KEEP) && !blk(q)) { v = v0 + m * step; break; } } }
        if (v >= 0) { posts.push(cx + nX * sgn * v, cz + nZ * sgn * v); under.push(cx + nX * sgn * Math.min(v, v0), cz + nZ * sgn * Math.min(v, v0)); }
      }
      const n = posts.length / 2 - first;
      if (n) {
        let lo = -d0 + 0.1, hi = d1 - 0.1;
        for (let j = first; j < first + n; j++) { const v = (posts[j * 2] - cx) * nX + (posts[j * 2 + 1] - cz) * nZ; if (v < lo) lo = v; if (v > hi) hi = v; }
        beams.push(cx + nX * lo, cz + nZ * lo, cx + nX * hi, cz + nZ * hi, first, n);
      }
    }
    s -= l;
  }
  if (!posts.length) return null;
  const lines = [];
  for (let k = 0; k < posts.length; k += 2) lines.push(posts[k] - ux * half, posts[k + 1] - uz * half, posts[k] + ux * half, posts[k + 1] + uz * half);
  return { mode: 2, half, ux, uz, reach: ROOF_REACH, posts: new Float32Array(posts), under: new Float32Array(under), beams: new Float32Array(beams), lines: new Float32Array(lines) };
}

/**
 * The posts and beams of a plan as triangles. foot[k], top[k]: where post k stands and how high it reaches (the caller knows
 * the ground and the roof); rgb: their colour; rep: metres per repeat of the wall texture;
 * rail: the highest rail under it (for the girders of a storey), NaN where there is none.
 * → { pos, nrm (Int8), rgb (Uint8), fuv (u, v, −1 = plain wall: js/meshers.js) }, three corners per triangle.
 */
export function roofFrame(P, foot, top, rgb, rep, rail = NaN) {
  const np = P.posts.length / 2, nb = P.beams.length / 6, h = P.half, ux = P.ux, uz = P.uz, vx = -uz, vz = ux, { put, side, geo } = faces(np * 24 + nb * 18, rgb, rep);
  for (let k = 0; k < np; k++) {
    const x = P.posts[k * 2], z = P.posts[k * 2 + 1], y0 = foot[k], y1 = Math.max(y0, top[k]);
    const ax = x - ux * h - vx * h, az = z - uz * h - vz * h, bx = x + ux * h - vx * h, bz = z + uz * h - vz * h, cx = x + ux * h + vx * h, cz = z + uz * h + vz * h, ex = x - ux * h + vx * h, ez = z - uz * h + vz * h;
    side(ax, az, bx, bz, y0, y1, -vx, -vz); side(bx, bz, cx, cz, y0, y1, ux, uz); side(cx, cz, ex, ez, y0, y1, vx, vz); side(ex, ez, ax, az, y0, y1, -ux, -uz);
  }
  for (let k = 0; k < nb; k++) {
    const o = k * 6, ax = P.beams[o], az = P.beams[o + 1], bx = P.beams[o + 2], bz = P.beams[o + 3];
    let y1 = Infinity;
    for (let j = P.beams[o + 4], e = j + P.beams[o + 5]; j < e; j++) if (top[j] < y1) y1 = top[j];
    const bl = Math.hypot(bx - ax, bz - az), sx = bl > 0.05 ? (bz - az) / bl : ux, sz = bl > 0.05 ? -(bx - ax) / bl : uz;   // (the side of the beam: across its own direction)
    let y0 = y1 - BEAM_D, bw = BEAM_W;
    if (P.mode === 3) { bw = GIRDER_W; y0 = y1 - Math.max(BEAM_D, Math.min(GIRDER_D, y1 - foot[P.beams[o + 4]] - RAIL_CLEAR + GIRDER_D)); if (rail === rail && y0 < rail + GIRDER_CLEAR) y0 = Math.min(y1 - 0.02, rail + GIRDER_CLEAR); }   // (a girder: deep where there is room over what passes below)
    const wx = sx * bw / 2, wz = sz * bw / 2;
    side(bx - wx, bz - wz, ax - wx, az - wz, y0, y1, -sx, -sz); side(ax + wx, az + wz, bx + wx, bz + wz, y0, y1, sx, sz);
    put(ax - wx, y0, az - wz, 0, -127, 0, 0); put(bx + wx, y0, bz + wz, 0, -127, 0, bw); put(bx - wx, y0, bz - wz, 0, -127, 0, 0);
    put(ax - wx, y0, az - wz, 0, -127, 0, 0); put(ax + wx, y0, az + wz, 0, -127, 0, bw); put(bx + wx, y0, bz + wz, 0, -127, 0, bw);
  }
  return geo;
}

/**
 * Roofs over tracks that are lower than a train (the model does not fit the tracks of the map, or the ground of the game is
 * not the ground it stands on), raised to the clearance as plain slabs: lids = [polygon seen from above ({ x, z }), number of its
 * way]×n, ways[i].y0 = the clearance, thick (m), rgb: the colour of the building, under: that of undersides. → as roofFrame
 */
export function lidSlab(lids, ways, thick, rgb, under, rep) {
  const key = (p) => Math.round(p.x * 50) + ',' + Math.round(p.z * 50), E = new Set();
  let nv = 0;
  for (let k = 0; k < lids.length; k += 2) { const p = lids[k]; nv += (p.length - 2) * 6; for (let j = 0; j < p.length; j++) E.add(key(p[j]) + '|' + key(p[(j + 1) % p.length])); }
  const rim = (a, b) => !E.has(key(b) + '|' + key(a));   // (an edge that two pieces share is inside the slab)
  for (let k = 0; k < lids.length; k += 2) { const p = lids[k]; for (let j = 0; j < p.length; j++) if (rim(p[j], p[(j + 1) % p.length])) nv += 6; }
  const { put, side, geo } = faces(nv, rgb, rep);
  for (let k = 0; k < lids.length; k += 2) {
    const p = lids[k], y0 = ways[lids[k + 1]].y0, y1 = y0 + thick;
    for (let j = 1; j + 1 < p.length; j++) {
      for (const e of [p[0], p[j], p[j + 1]]) put(e.x, y1, e.z, 0, 127, 0, e.x);
      for (const e of [p[0], p[j + 1], p[j]]) put(e.x, y0, e.z, 0, -127, 0, e.x, under);
    }
    for (let j = 0; j < p.length; j++) {
      const a = p[j], b = p[(j + 1) % p.length], l = Math.hypot(b.x - a.x, b.z - a.z) || 1;
      if (rim(a, b)) side(b.x, b.z, a.x, a.z, y0, y1, -(b.z - a.z) / l, (b.x - a.x) / l);
    }
  }
  return geo;
}
/** A convex polygon seen from above ({ x, z }), d metres larger all round: pieces of one ceiling laid over each other leave no bright hairline where they meet. */
export function grown(p, d) {
  const n = p.length;
  let a = 0;
  for (let j = 0; j < n; j++) { const q = p[(j + 1) % n]; a += p[j].x * q.z - q.x * p[j].z; }
  if (Math.abs(a) < 1e-4) return p;
  const s = a > 0 ? d : -d, N = p.map((e, j) => { const q = p[(j + 1) % n], l = Math.hypot(q.x - e.x, q.z - e.z); return l > 1e-4 ? [(q.z - e.z) / l * s, (e.x - q.x) / l * s] : null; });
  return p.map((e, j) => {
    const b = N[j] || N[(j + n - 1) % n], c = N[(j + n - 1) % n] || b;
    if (!b || !c) return e;
    const f = 1 / Math.max(0.3, 1 + (b[0] * c[0] + b[1] * c[1]) / (d * d));
    return { x: e.x + (b[0] + c[0]) * f, z: e.z + (b[1] + c[1]) * f };
  });
}
// a writer of plain faces (see roofFrame): put a corner, or an upright face from a to b between y0 and y1, seen from the side (nx, nz)
function faces(nv, rgb, rep) {
  const pos = new Float32Array(nv * 3), nrm = new Int8Array(nv * 3), col = new Uint8Array(nv * 3), fuv = new Float32Array(nv * 3);
  let v = 0;
  const put = (x, y, z, nx, ny, nz, s, c = rgb) => { const o = v++ * 3; pos[o] = x; pos[o + 1] = y; pos[o + 2] = z; nrm[o] = nx; nrm[o + 1] = ny; nrm[o + 2] = nz; col[o] = c[0]; col[o + 1] = c[1]; col[o + 2] = c[2]; fuv[o] = s / rep; fuv[o + 1] = (ny ? z : y) / rep; fuv[o + 2] = -1; };
  const side = (ax, az, bx, bz, y0, y1, nx, nz) => {
    const l = Math.hypot(bx - ax, bz - az), NX = Math.round(nx * 127), NZ = Math.round(nz * 127);
    put(bx, y0, bz, NX, 0, NZ, l); put(ax, y0, az, NX, 0, NZ, 0); put(ax, y1, az, NX, 0, NZ, 0);
    put(bx, y0, bz, NX, 0, NZ, l); put(ax, y1, az, NX, 0, NZ, 0); put(bx, y1, bz, NX, 0, NZ, l);
  };
  return { put, side, geo: { pos, nrm, rgb: col, fuv } };
}
