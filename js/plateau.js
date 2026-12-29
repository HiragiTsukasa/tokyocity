// Real buildings: MLIT Project PLATEAU 3D city models (CC BY 4.0, 出典: 国土交通省 PLATEAU), streamed as 3D Tiles.
// data/plateau.json lists the best building tileset of every Tokyo municipality (LOD2 with photo textures where
// published, LOD1 otherwise). Around the player the full-detail tiles are fetched and converted in js/plateauworker.js
// (geometry arrives in the game's world frame at true scale, every building with y = 0 at its own lowest vertex and
// with the real height of that vertex) and are dropped again when far away. Every model stands on the terrain at its
// true elevation (see _seat), with a foundation wall where the ground falls away under it (see _skirt). Where a real
// model is on screen, the generated building of the map layer is hidden; everything else of the map layer (minimap,
// props) stays. Collision follows what is drawn: a hidden generated building no longer blocks, the real models block
// with their own ground-level wall lines and footprints. Where PLATEAU has no data, is still loading or fails, the
// generated buildings simply remain.
//
//   G.plateau = new Plateau(G); await plateau.init(); plateau.update(x, z) every frame.
//   plateau.setEnabled(bool) / setLite(bool) / setQuality(name) / applyQuality() / retry() / whenSettled(x, z, ms)
//   plateau.heightAt(x, z) / baseAt(x, z) / solidAt(x, z) / wallNear(…) / mapTiles()
//   plateau.status → { loading, tiles, failed, error };  plateau.stats → counters for diagnostics.
// Heights: heightAt(), wallNear().top and the tiles' height maps are heights above a model's own floor; baseAt() and
// wallNear().base give the world y of that floor (the model's lowest vertex, where its walls begin).
import * as THREE from '../lib/three.module.min.js';
import { feet } from './stairfeet.js?v=10';
import { CONFIG } from './config.js?v=10';
import { LON0, LAT0, MX, MZ, lonLatToWorld, worldToLonLat } from './geo.js?v=10';
import { initMeshers, applyHiddenBuildings, buildingMaterial, facadeSpec } from './meshers.js?v=10';
import { clip, split } from './cutout.js?v=10';
import { CANOPY_SHED_H, CANOPY_SLAB, CANOPY_CLEAR, CANOPY_LEAST, CANOPY_THIN, survey, surveyJob, posts, postsJob, setPosts, cutsOf } from './openings.js?v=10';
import { ask as askHelper } from './helper.js?v=10';
import { roofFrame, lidSlab, overTracks, TRAIN_CLEAR, grown, PORTAL_REACH } from './roofs.js?v=10';
import { deckAt } from './levels.js?v=10';
import { bandsStep, lidsOf, near, cutBands, liningStep, wallBeside, linesBeside, lowWall, LOW_HALF, LOW_ROOM } from './deckcut.js?v=10';
import { begin, due, run } from './step.js?v=10';

const VER = '?v=10';
// Per quality preset (distances in metres: the world is at true scale):
//  radius      tiles whose box is nearer than this are loaded, nearest first. It reaches past the end of the fog of
//              the preset (js/config.js: 325 / 425 / 565 m), so the real shapes cover everything that can be seen and
//              no generated building is shown where a real one exists
//  keep        a loaded tile is dropped once it is radius + keep away
//  photoRadius tiles farther than this come as shapes only (generated facades): their photos are not even downloaded.
//              low / mid: where the fog has taken three quarters of the picture (a tile is measured by its nearest
//              point, so the rest of it lies deeper in the fog still); high: every tile, as far as the caps allow
//  texBudget   texture pixels per tile after resizing in the worker (1024² ≈ 5.6 MB of GPU memory with mipmaps)
//  nearRadius / nearBudget / maxSharp   the few tiles right next to the player are rebuilt with a sharper texture
//              (close walls gain little beyond this: the survey photos themselves are taken from the air)
//  maxTiles / maxTexMB / maxTris        hard caps; over the texture cap the farthest tiles lose their photos
//  concurrency tiles in flight;  cacheMB  downloaded payloads kept in the worker (those of the nearest tiles), so that
//  a tile is not downloaded a second time when it is rebuilt with sharper photos or gets its photos later;  settleMs
//  longest extra wait for the real buildings around an arrival point (fast travel, train, start)
export const PLATEAU_QUALITY = {
  low:  { radius: 335, keep: 60, photoRadius: 285, texBudget: 512 * 512,   nearRadius: 25, nearBudget: 1024 * 1024, maxSharp: 2, maxTiles: 44,  maxTexMB: 70,  maxTris: 600000,  concurrency: 2, aniso: 2, cacheMB: 40,  settleMs: 5000 },
  mid:  { radius: 435, keep: 70, photoRadius: 375, texBudget: 724 * 724,   nearRadius: 35, nearBudget: 1448 * 1448, maxSharp: 2, maxTiles: 66,  maxTexMB: 180, maxTris: 1000000, concurrency: 3, aniso: 4, cacheMB: 80,  settleMs: 6000 },
  high: { radius: 575, keep: 80, photoRadius: 575, texBudget: 1024 * 1024, nearRadius: 50, nearBudget: 2048 * 2048, maxSharp: 3, maxTiles: 110, maxTexMB: 600, maxTris: 2000000, concurrency: 4, aniso: 8, cacheMB: 128, settleMs: 7000 },
};
// 通信量節約 (data saver): photos only right around the player, one sharp tile. The real shapes still cover the whole
// radius (nothing generated stands in for a real building anywhere in view, and no building changes shape in sight);
// the tiles shown as shapes come from the edition of the tileset without photos where there is one (see _shapeUrl).
const LITE = { photoRadius: 60, maxSharp: 1, concurrency: 2 };
function preset(name, lite) {
  const q = { ...(PLATEAU_QUALITY[name] || PLATEAU_QUALITY.mid) };
  if (lite) for (const k in LITE) q[k] = Math.min(q[k], LITE[k]);
  return q;
}
/**
 * Should the data saver be on while the player has not chosen? Yes when the browser reports a metered connection
 * (Save-Data, or a mobile network). Yes as well on a phone or tablet whose browser says nothing about the connection:
 * iOS / iPadOS Safari and Firefox for Android never do, and without the saver arriving in a dense ward costs 46–83 MB
 * at 画質 中 (measured; 13–44 MB with it) and walking on up to 75 MB a kilometre. No on a phone that reports Wi-Fi,
 * and on computers.
 */
export function meteredConnection() {
  phoneDefault = false;
  if (typeof navigator === 'undefined') return false;
  const c = navigator.connection || navigator.mozConnection || navigator.webkitConnection || null;
  if (c && c.saveData) return true;
  if (c && c.type && c.type !== 'unknown') return c.type === 'cellular';
  const ua = navigator.userAgent || '';
  phoneDefault = /Android|iPhone|iPad|iPod/i.test(ua) || (navigator.maxTouchPoints > 1 && /Macintosh/.test(ua));
  return phoneDefault;
}
let phoneDefault = false;   // the last answer was yes only because the browser of this phone / tablet does not say how it is connected
const TEX_BYTES = 4 * 1.34;            // RGBA8 with mipmaps, bytes per pixel
const SETTLE_R = 80;                   // tiles this near an arrival point are waited for
export const WALLS_R = 130;                   // … and until those on screen have been opened and have their walls (he may end up beside the point, and looks for a free view)
const SEE_R = 250, SEE_MS = 2000;      // … and those that would be seen to appear or to be opened, but no longer than this once the others stand
const CLOSE_MS = 24;                   // … a frame, for opening those and finding their walls (nobody sees anything yet)
const REST_MS = 3000;                  // … and for so long the others are left alone after that, until the first picture is there
const COVER = 0.35;                    // a generated building is hidden when this share of its footprint is under real roofs
const HS = CONFIG.HEIGHT_SCALE || 1;    // building heights are scaled by this (1 at true scale): height thresholds follow
const OPEN_FRAME_H = 77 * HS;          // m: models at least this tall can count as open frames (lattice towers)
const SOLID_IN = 1.1;                  // m: a point this far inside a footprint on all sides is inside the building
const WALL_MIN_H = 2.2;                // real models lower than this (kerbs, planters) are no obstacle
const BANK = 2.5, BANK_SHARE = 0.25;   // m over the rails, share of the ground under an opening: the hillside beside the tracks
const STOREY_LEAST = 2.4;              // m: a floor lower than this under the roof is the roof
// The openings in the floor of a hall where stairs come up through it, or a walkway lies lower than it: what of a piece of the floor (its underside at y0) lies beside them, with
// room for the head of whoever climbs there. steps: js/deckcut.js bandsStep
function stepsOut(steps, piece, y0, mix) {
  let left = [piece];
  for (const S of steps || []) {
    let a = 0, b = S.l;
    const lo = (y0 - HALL_LEAST - S.y) / (S.k || 1e-9), hi = (y0 + HALL_FLOOR + 0.02 - S.y) / (S.k || 1e-9);      // (where along it the steps are at these heights)
    a = Math.max(a, Math.min(lo, hi)); b = Math.min(b, Math.max(lo, hi));
    if (!(b - a > 0.3)) continue;
    const s = (p) => (p.x - S.x) * S.ux + (p.z - S.z) * S.uz, e = (p) => (p.x - S.x) * S.uz - (p.z - S.z) * S.ux, next = [];
    for (let p of left) {
      for (const g of [(q) => a - s(q), (q) => s(q) - b, (q) => S.a - e(q), (q) => e(q) - S.b]) {
        const o = clip(p, g, mix);
        if (o.length > 2) next.push(o);
        p = clip(p, (q) => -g(q), mix);
        if (p.length < 3) break;
      }
    }
    left = next;
  }
  return left;
}
const DOOR_LOW = 1;      // m: how far below the underside of a storey a way may run that still goes in through a door
const HALL_H = 4, HALL_LEAST = 2.2, HALL_FLOOR = 0.3, HALL_CEIL = [226, 226, 222], HALL_PAVE = [128, 126, 121];      // m: the height of a hall over the tracks, its least height, its floor above the underside of the storey; colours
const DECK_REACH = 4, TRACK_FREE = 1.9; // m: how far a post is moved on to a deck beside it; what it keeps from the middle of a track
const POST_UP = 2;                     // m: a post or a column stands on a platform or a railway deck that lies this much over the ground
const BST = 12;                        // numbers per building in a tile's list (see js/plateauworker.js: bld)
// Standing on the terrain (see _seat, _skirt). The ground along every wall line is measured every SEAT_STEP metres.
// A model stays at its true elevation unless the drawn ground departs from the elevation data around it:
//  - more than three quarters of its outline sunk deeper than SEAT_SINK, or standing higher than SEAT_RISE above the
//    ground, than the elevation data say → moved by the smallest amount that ends this;
//  - its street fronts (the outline within SEAT_FRONT_M of a street; there the ground is the walking surface just
//    outside the wall, pavement included) more than a step (SEAT_SILL) below or above the ground line of the wall,
//    and a move of at most SEAT_FRONT brings them within a step → moved by that.
// A foundation wall is drawn under a wall whose foot is more than SKIRT_MIN above the lowest ground measured along it;
// it reaches SKIRT_DEEP below that ground. Between two measured points the ground can dip a little further where it
// is folded: SKIRT_FOLD of the height difference along the wall is allowed for, both in the test and in the depth.
const SEAT_STEP = 2, SEAT_MIN = 0.004, SEAT_SINK = 0.10, SEAT_RISE = 0.25, SEAT_SILL = 0.15, SEAT_FRONT = 0.5, SEAT_FRONT_M = 3;
const SKIRT_MIN = 0.02, SKIRT_DEEP = 0.4, SKIRT_FOLD = 0.3;
const APPLY_MS = 4;                    // per frame for putting tiles on screen (see _apply) and for seating
// Where the ground is replaced, what can be seen follows it in the same picture, the rest within a few frames, before it comes into view:
const SEAT_HERE = 40, SEAT_SHADE = 100;      // m from the player: all around him (the latter: with shadows, those of things behind him)
const SEAT_SIGHT = 0.35;               // … and what lies within the picture or so far (rad) beside it
const SEAT_MS = 2.5;                   // of these, for seating buildings again after new ground has been drawn
const DARK_MS = 12;                    // … while nobody sees the 3D view (title, trips): for either of the two
const SEAT_PAD = 30;                   // m: new ground this near to a building can change how it stands (the streets on it)
const DIP_STEP = 0.5;                  // m: a floor that comes to lie this much deeper under the ground, or less deep, is looked at again
const ROOF_POST = [205, 208, 206];     // the paint of the steel posts under a roof
const LINER_DEEP = 0.6;                // m: the walls along a way through a building begin this far under the lowest ground of the way
const ALL = 65535, NOTHING = new Float32Array(0);
const NEED = {};
const STREET_ROOM = 4.6;                // m: over a public street through a building
const SURVEYS = 3;                     // tiles whose models are being looked at away from the main thread at a time (see _look)
const LOADING = 1, PREPARING = 2, SHOWN = 3;
const resolveQuery = (code) => '{area(code:' + JSON.stringify(code) + '){datasets(input:{includeTypes:["bldg"]}){items{url format ... on PlateauDatasetItem{lod texture}}}}}';
const now = () => performance.now() / 1000;
// The pieces of one street (js/waysplit.js cuts it where its kind or its level changes) as one line again: whether a model cuts a
// street off (passages in js/openings.js) cannot be seen on a piece of a few metres.
function joined(L) {
  const at = new Map(), key = (p, k) => Math.round(p[k] * 4) + ',' + Math.round(p[k + 1] * 4), gone = new Set(), out = [];
  for (const l of L) for (const k of [0, l[0].length - 2]) { const q = key(l[0], k), e = at.get(q); if (e) e.push(l, k); else at.set(q, [l, k]); }
  // the piece that goes on at the end k of l, straight on, with its end there
  const next = (l, k) => {
    const e = at.get(key(l[0], k)), p = l[0], j = k ? k - 2 : 2, dx = p[k] - p[j], dz = p[k + 1] - p[j + 1];
    let best = null, bc = 0.94;
    for (let i = 0; i < e.length; i += 2) {
      const m = e[i], a = e[i + 1], q = m[0], b = a ? a - 2 : 2;
      if (m === l || gone.has(m) || m[4] !== l[4] || m[5] !== l[5] || m[6].cls !== l[6].cls || m[6].name !== l[6].name || Math.abs(m[1] - l[1]) > 1.2) continue;
      const ex = q[b] - q[a], ez = q[b + 1] - q[a + 1], c = (dx * ex + dz * ez) / ((Math.hypot(dx, dz) || 1) * (Math.hypot(ex, ez) || 1));
      if (c > bc) { bc = c; best = [m, a]; }
    }
    return best;
  };
  for (const l of L) {
    if (gone.has(l)) continue;
    gone.add(l);
    const back = [], on = [];
    let tight = l[1], hw = l[2], p = null;
    for (const [list, k0] of [[back, 0], [on, l[0].length - 2]]) for (let q = next(l, k0); q; q = next(q[0], q[1] ? 0 : q[0][0].length - 2)) { gone.add(q[0]); list.push(q); tight = Math.min(tight, q[0][1]); hw = Math.max(hw, q[0][2]); }
    if (back.length || on.length) {
      p = [];
      const put = (q, turned) => { const n = q.length; for (let i = 0; i < n; i += 2) { const k = turned ? n - 2 - i : i; if (p.length && i === 0) continue; p.push(q[k], q[k + 1]); } };
      for (let i = back.length - 1; i >= 0; i--) put(back[i][0][0], !back[i][1]);
      put(l[0], false);
      for (const [m, a] of on) put(m[0], a > 0);
    }
    out.push([p || l[0], tight, hw, null, l[4], l[5]]);
  }
  return out;
}

// what the streets, ways and tracks of a map cell cover: [x0, z0, x1, z1]×n, a little more rather than less (kept with the cell)
function roadBoxes(c) {
  if (c._rbx) return c._rbx;
  const R = c.roads, B = c._rbx = new Float32Array(R.length * 4);
  for (let r = 0; r < R.length; r++) {
    const p = R[r].pts;
    let x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity;
    for (let k = 0; k + 1 < p.length; k += 2) { if (p[k] < x0) x0 = p[k]; if (p[k] > x1) x1 = p[k]; if (p[k + 1] < z0) z0 = p[k + 1]; if (p[k + 1] > z1) z1 = p[k + 1]; }
    B[r * 4] = x0 - 0.1; B[r * 4 + 1] = z0 - 0.1; B[r * 4 + 2] = x1 + 0.1; B[r * 4 + 3] = z1 + 0.1;
  }
  return B;
}
function rectDist(px, pz, r) { const dx = Math.max(r.x0 - px, 0, px - r.x1), dz = Math.max(r.z0 - pz, 0, pz - r.z1); return Math.sqrt(dx * dx + dz * dz); }

// Photo textures already contain the daylight of the survey flight. They are lit like everything else (sun, sky,
// shadows, fog), but with the contrast between sunlit and shaded sides reduced so walls are not darkened twice.
const PHOTO_FLAT = 1.0, PHOTO_MIX = 0.5;
// Survey photos are exposed very differently from flight to flight (and are darker than the game's own materials):
// every tile gets one gain that brings the mean brightness of its photos to PHOTO_TARGET (linear), within limits.
const PHOTO_TARGET = 0.27, PHOTO_GAIN_MIN = 1, PHOTO_GAIN_MAX = 2.4;
const FADE_S = 0.4;   // a tile arriving during play dissolves in over this many seconds
const photoKey = () => 'tw-plateau-photo';
function photoMaterial(map) {
  const mat = new THREE.MeshLambertMaterial({ map }), fade = mat.userData.fade = { value: 1 }, lift = mat.userData.lift = { value: 0 };
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.twFade = fade; sh.uniforms.twLiftOn = lift;
    // (an underside has no photo of its own, what the survey put there is a smear of black: the plain grey of a soffit)
    // twLift: per-vertex brightening of photos taken in deep shadow (byte, 32 = ×1); only read where the geometry has it
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float twLift;\nuniform float twLiftOn;\nvarying float vTwLift;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvTwLift = normal.y < -0.9 ? -1.0 : mix(1.0, twLift * 7.96875, twLiftOn);');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform float twFade;\nvarying float vTwLift;')
      .replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>
        if (twFade < 0.999 && fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) > twFade) discard;`)
      .replace('#include <color_fragment>', '#include <color_fragment>\nif (vTwLift < 0.0) diffuseColor.rgb = vec3(0.22, 0.215, 0.205); else diffuseColor.rgb *= vTwLift;')
      .replace('#include <opaque_fragment>', `outgoingLight = mix(outgoingLight, diffuseColor.rgb * ${PHOTO_FLAT.toFixed(3)}, ${PHOTO_MIX.toFixed(3)});
        #include <opaque_fragment>`);
  };
  mat.customProgramCacheKey = photoKey;
  return mat;
}

// the level of the rails on the deck that carries a track at a place: measured, where data/struct knows it (not the street or footbridge that crosses above it), NaN where there is none
function railDeck(w, x, z, roof = Infinity) {      // (roof: of a model over it. A track higher than it leaves room for runs over the model: the next one below counts, if there is one)
  let over = NaN;
  if (w._decksAt) for (let n = 0, y; n < 6; n++) {
    const D = w._decksAt(x, z, y, 0, true);
    if (!D.deck) break;
    if (D.deck.rail) { if (D.top < roof - 3) return D.top; over = D.top; }
    y = D.top - 1;
  }
  return over;
}

// boxes around every WAY_ROW / 7 ways of a list (Plateau._ways), as far as a front at them counts: [x0, z0, x1, z1]×n
const WAY_ROW = 7 * 12;
function wayBoxes(W) {
  const n = Math.ceil(W.length / WAY_ROW), R = new Float64Array(n * 4);
  for (let q = 0; q < n; q++) {
    let x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity;
    for (let k = q * WAY_ROW, e = Math.min(W.length, k + WAY_ROW); k < e; k += 7) {
      const m = W[k + 4] + SEAT_FRONT_M, ax = W[k], az = W[k + 1], bx = W[k + 2], bz = W[k + 3];
      if ((ax < bx ? ax : bx) - m < x0) x0 = (ax < bx ? ax : bx) - m; if ((ax > bx ? ax : bx) + m > x1) x1 = (ax > bx ? ax : bx) + m;
      if ((az < bz ? az : bz) - m < z0) z0 = (az < bz ? az : bz) - m; if ((az > bz ? az : bz) + m > z1) z1 = (az > bz ? az : bz) + m;
    }
    R[q * 4] = x0; R[q * 4 + 1] = z0; R[q * 4 + 2] = x1; R[q * 4 + 3] = z1;
  }
  R.n = W.length;
  return R;
}

// The triangles u … e of a building laid on the cells of a height map (_ownStep), about 4000 cells at a time → the triangle to go on with (O.r: its row).
// A plain function: the engine runs what stands inside a generator that is called once a building in its slowest way.
function roofTris(O, X, P, u, e, seat) {
  const { G, E, nc, nr, ox, oz, res, m } = O, I = X.I, L = X.list;
  let work = 0;
  for (; u < e; u++) {
    const f = L[u] * 3, ia = (I ? I[f] : f) * 3, ib = (I ? I[f + 1] : f + 1) * 3, ic = (I ? I[f + 2] : f + 2) * 3;
    const ax = P[ia], az = P[ia + 2]; let bx = P[ib], bz = P[ib + 2], cx = P[ic], cz = P[ic + 2], d = (bx - ax) * (cz - az) - (bz - az) * (cx - ax);
    const d2 = d < 0, area = Math.abs(d);
    if (d2) { d = bx; bx = cx; cx = d; d = bz; bz = cz; cz = d; } else if (d < 1e-6) continue;      // (a wall)
    const c1 = Math.max(0, Math.ceil((Math.min(ax, bx, cx) - m - ox) / res)), c2 = Math.min(nc - 1, Math.floor((Math.max(ax, bx, cx) + m - ox) / res)), r1 = Math.max(0, Math.ceil((Math.min(az, bz, cz) - m - oz) / res)), r2 = Math.min(nr - 1, Math.floor((Math.max(az, bz, cz) + m - oz) / res));
    const ay = P[ia + 1] - seat, y1 = P[d2 ? ic + 1 : ib + 1] - seat - ay, y2 = P[d2 ? ib + 1 : ic + 1] - seat - ay, lo = Math.min(0, y1, y2), hi = Math.max(0, y1, y2), m1 = m * Math.hypot(bx - ax, bz - az), m2 = m * Math.hypot(cx - bx, cz - bz), m3 = m * Math.hypot(ax - cx, az - cz);
    for (let r = O.r < 0 ? r1 : O.r; r <= r2; r++) {
      if (work > 4000) { O.r = r; return u; }
      work += c2 - c1 + 8;
      for (let c = c1, q = r * nc + c1; c <= c2; c++, q++) {
        const x = ox + c * res, z = oz + r * res;
        const e1 = (bx - ax) * (z - az) - (bz - az) * (x - ax); if (e1 <= -m1) continue;
        const e2 = (cx - bx) * (z - bz) - (cz - bz) * (x - bx); if (e2 <= -m2) continue;
        const e3 = (ax - cx) * (z - cz) - (az - cz) * (x - cx); if (e3 <= -m3) continue;
        const in1 = e1 >= 0 && e2 >= 0 && e3 >= 0 ? 2 : 1, was = E[q];      // (beside its edge only where nothing else of it lies over the middle of the cell)
        if (in1 < was) continue;
        let y = (e3 * y1 + e1 * y2) / area; y = ay + (y < lo ? lo : y > hi ? hi : y);
        if (in1 > was || y > G[q]) { G[q] = y; E[q] = in1; }
      }
    }
    O.r = -1;
  }
  return e;
}

export class Plateau {
  constructor(G, opts = {}) {
    this.G = G;
    this.quality = opts.quality || CONFIG.quality; this.lite = !!opts.lite;
    this._hint = this.lite && phoneDefault;   // say once that the data saver is on by default (it may be Wi-Fi after all)
    this.q = preset(this.quality, this.lite);
    this.base = opts.base || new URL('../', import.meta.url).href; // site root (the directory of index.html)
    this.group = new THREE.Group(); this.group.name = 'plateau';
    this.sets = []; this.tiles = new Map(); this.jobs = new Map(); this.seq = 0;
    this.status = { loading: 0, tiles: 0, failed: false, error: null };
    this.stats = { bytes: 0, netBytes: 0, canopies: 0, tris: 0, texMB: 0, drawCalls: 0, loaded: 0, rebuilt: 0, cancelled: 0, failed: 0, disposed: 0, hidden: 0, walls: 0, rangeTiles: 0, msFetch: 0, msDraco: 0, msBuild: 0, msApplyMax: 0, msUpkeepMax: 0,
      seats: 0, seatsKept: 0, reseats: 0, moved: 0, reopened: 0, skirts: 0, skirtCut: 0, skirtWrites: 0, msSeat: 0, msSeatMax: 0, msSeatFirst: 0, msSeatSlice: 0, msSeatNow: 0 };
    this.worker = null; this.enabled = opts.enabled !== false; this.ready = false; this.failed = false;
    this.attribution = '国土交通省 PLATEAU'; this.resolver = null;
    this._lx = Infinity; this._lz = Infinity; this._lt = -1; this._want = []; this._dirty = true;
    this._px = 0; this._pz = 0;
    this._queue = [];                 // finished worker results waiting to be put on screen (one step per frame)
    this._shown = [];                 // tiles on screen
    this._cellDirty = new Set();      // map cells whose generated buildings must be re-checked against the real ones
    this._cellSoon = new Set();       // … those of them that an arrival waits for (see _settledAt)
    this._wallDirty = new Set();      // tiles whose collision walls must be re-derived
    this._seatDirty = new Set();      // tiles with buildings standing on ground that has been drawn anew (see _seat)
    this._gc = null; this._geoid = false;
    this._groundRev = 0;              // counts the changes of the ground and of the elevation data (see _seat)
    this._applyEnd = 0;               // performance.now() at which this frame's work on arriving tiles ends (see _apply)
    this._wallsR = WALLS_R;           // what an arrival waits for in any case: farther than WALLS_R where its place lies far away (see whenSettled)
    this._passRev = 0;                // counts what stopped or began to block of the map's own houses (_refreshCell)
    this._waits = 0;                  // arrivals that wait (whenSettled)
    this._spent = 0;                  // … and how long (ms) the last one did
    this._tail = false;               // somebody has arrived, and models farther away than he waited for still have to be opened
    this._byNear = false;             // nobody sees anything yet, and models right at the place of an arrival still have to be opened
    this._rest = 0;                   // performance.now() until which only what an arrival still waits for goes on (see whenSettled)
    this._setJobs = new Map(); this._restarts = 0; this._hooked = false; this._propT = 0;
    this._fading = []; this._ft = 0; this._waited = this._upkeepFirst = false;   // tiles dissolving in
  }

  async init() {
    const G = this.G;
    if (G.scene) G.scene.add(this.group);
    const r = await fetch(this.base + 'data/plateau.json' + VER);
    if (!r.ok) throw new Error('plateau.json ' + r.status);
    const idx = await r.json();
    this.attribution = idx.attribution || this.attribution; this.resolver = idx.resolver || null;
    this.sets = idx.sets.map((s) => {
      const a = lonLatToWorld(s.b[0], s.b[3]), b = lonLatToWorld(s.b[2], s.b[1]);
      // shapeDir: the same tiles without photos (the "no texture" edition of the tileset: s.nu), used for the tiles shown
      // as shapes while the data saver is on.  whole: the files cannot be fetched in parts (s.z: stored compressed on
      // the host; also found out while loading, see the worker)
      return { code: s.c, name: s.n, lod: s.lod, tex: !!s.tex, url: idx.base + s.u, dir: dirOf(idx.base + s.u), shapeDir: s.nu ? dirOf(idx.base + s.nu) : null, whole: !!s.z,
        x0: a.x, z0: a.z, x1: b.x, z1: b.z, state: 0, leaves: null, resolved: false, retryAt: 0, fails: 0 };
    });
    this._startWorker();
    if (G.world && !this._hooked) {
      this._hooked = true;
      // (a cell that comes under models that are there already, or takes the place of one: its houses are compared with them before the first picture)
      G.world.onCellBuilt((cell) => { this._cellDirty.add(cell.key); for (const t of this._shown) if (overlap(t.hm, cell, 2)) { t.came = (t.came | 0) + 1; this._wallDirty.add(t); if (G.noRender || this._tail) this._cellSoon.add(cell.key); } this._groundChanged(cell); });
      G.world.onCellDisposed((cell) => { this._cellDirty.delete(cell.key); this._cellSoon.delete(cell.key); for (const b of cell.buildings || []) if (b.hidden) this.stats.hidden--; });
      if (G.world.setSolid) G.world.setSolid((x, z) => this.solidAt(x, z), (x, z) => this.escape(x, z));
    }
    // back on line / back in the foreground: do not sit out a back-off that a dropped connection caused
    if (typeof window !== 'undefined' && !this._netHooked) {
      this._netHooked = true;
      window.addEventListener('online', () => this.retry());
      document.addEventListener('visibilitychange', () => { if (!document.hidden && (this.status.failed || this.stats.failed !== this._failSeen)) { this._failSeen = this.stats.failed; this.retry(); } });
    }
    this.ready = true;
  }
  _startWorker() {
    const G = this.G;
    let maxTex = 4096;
    try { maxTex = Math.min(4096, G.renderer.capabilities.maxTextureSize || 4096); } catch (e) { maxTex = 2048; }
    const w = this.worker = new Worker(this.base + 'js/plateauworker.js' + VER);
    w.onmessage = (e) => { const m = e.data; if (m.type === 'tile') this._onTile(m); else if (m.type === 'set') this._onSet(m); };
    w.onerror = (e) => { if (e && e.preventDefault) e.preventDefault(); this._workerDied(); };
    w.postMessage({ type: 'init', draco: this.base + 'lib/draco/', ver: VER, mx: MX, mz: MZ, lon0: LON0, lat0: LAT0,
      ws: CONFIG.WORLD_SCALE, hs: CONFIG.HEIGHT_SCALE, range: true, cacheMB: this.q.cacheMB, maxTex, strips: !!G.renderer.capabilities.isWebGL2, fac: facadeSpec(), debug: /[?&]pldebug=1/.test(location.search) });
  }
  // the worker itself failed (script could not be loaded, out of memory): forget what was in flight and start over later
  _workerDied() {
    if (this.worker) { try { this.worker.terminate(); } catch (e) { /* already gone */ } this.worker = null; }
    for (const job of this.jobs.values()) if (job.tile.state === LOADING) this.tiles.delete(job.tile.key); else job.tile.job = 0;
    this.jobs.clear();
    for (const s of this.sets) if (s.state === 1) { s.state = 3; s.retryAt = now() + 30; }
    this._setJobs.clear();
    this.status.failed = true; this.status.error = 'worker';
    if (this._restarts++ < 3) setTimeout(() => { if (!this.worker && this.ready) { try { this._startWorker(); this._dirty = true; } catch (e) { /* stays off */ } } }, 30000 * this._restarts);
  }

  setEnabled(on) {
    on = !!on;
    if (on === this.enabled) return;
    this.enabled = on;
    if (!on) this._dropAll(); else this.retry();
    this._dirty = true;
  }
  /** Data saver on / off (see LITE). */
  setLite(on) {
    on = !!on;
    this._hint = false;
    if (on === this.lite) return;
    this.lite = on; this.q = preset(this.quality, on); this._dirty = true;
  }
  // The data saver is on although nobody chose it (see meteredConnection): tell the player, once per device, where to
  // turn it off, as soon as the first real buildings are on screen.
  _liteHint() {
    this._hint = false;
    const ui = this.G.ui, key = CONFIG.SAVE_KEY + ':lite-hint';
    try { if (localStorage.getItem(key)) return; localStorage.setItem(key, '1'); } catch (e) { /* private mode: say it anyway */ }
    if (ui && ui.toast) ui.toast('「通信量を節約」がオンです', 'Wi-Fi のときはメニューの「画質」でオフにできます', 9000);
  }
  // Tiles on screen are brought in line with the new preset by _select/_pump: photos above the new budget are rebuilt
  // smaller from the worker's cache, tiles beyond the new radius or caps are dropped.
  setQuality(name) {
    if (!PLATEAU_QUALITY[name]) return;
    this.quality = name; this.q = preset(name, this.lite);
    if (this.worker) this.worker.postMessage({ type: 'cache', mb: this.q.cacheMB });
    this._dirty = true;
    this.applyQuality();
  }
  /** Re-read the render settings of the active quality preset (shadows, texture filtering). */
  applyQuality() {
    const shadow = !!(CONFIG.q && CONFIG.q.shadow);
    for (const t of this.tiles.values()) { for (const mesh of t.meshes) { mesh.castShadow = shadow; mesh.receiveShadow = shadow; } if (t.liner) t.liner.receiveShadow = shadow; }
  }
  _aniso() { let m = 1; try { m = this.G.renderer.capabilities.getMaxAnisotropy(); } catch (e) { m = 1; } return Math.max(1, Math.min(this.q.aniso, m)); }
  /** Start over after a network problem: forget back-off times and abandon requests that are still hanging. */
  retry() {
    this.status.failed = false; this.status.error = null;
    for (const s of this.sets) { if (s.state === 3) { s.state = 0; s.retryAt = 0; } if (s.leaves) for (const lf of s.leaves) { lf.fails = 0; lf.retryAt = 0; lf.rtAt = 0; } }
    for (const t of [...this.tiles.values()]) if (t.job) this._cancel(t);
    this._dirty = true;
  }

  // ---- tileset index -------------------------------------------------------------------------------------------
  // set.state: 0 = not requested, 1 = loading, 2 = ready, 3 = failed (retried after retryAt)
  _loadSet(s) {
    if (!this.worker) return;
    s.state = 1;
    const id = ++this.seq;
    this._setJobs.set(id, s);
    this.worker.postMessage({ type: 'set', id, url: s.url });
  }
  _onSet(m) {
    const s = this._setJobs.get(m.id);
    if (!s) return;
    this._setJobs.delete(m.id);
    if (m.ok) {
      const leaves = new Array(m.uris.length), R = m.rects;
      for (let i = 0; i < leaves.length; i++) leaves[i] = { key: s.code + ':' + i, url: m.uris[i], x0: R[i * 4], z0: R[i * 4 + 1], x1: R[i * 4 + 2], z1: R[i * 4 + 3], set: s, d: 0, sharp: false, fails: 0, retryAt: 0,
        rtAt: 0, bud: 0, srcPx: -1, tris: 0 };   // rtAt: no re-texture before; bud: texture pixels granted; srcPx / tris: known once loaded
      s.leaves = leaves; s.state = 2; s.fails = 0; this._dirty = true;
      if (!this.sets.some((x) => x.state === 3)) { this.status.failed = false; this.status.error = null; }
      return;
    }
    const fail = () => { s.state = 3; s.fails++; s.retryAt = now() + Math.min(300, 20 * Math.pow(2, s.fails - 1)); this.status.failed = true; this.status.error = s.name + ': ' + m.error; };
    if (s.resolved || !this.resolver) { fail(); return; }
    // the asset moved (a newer edition was published): ask the PLATEAU catalogue for the current address
    s.resolved = true;
    this._resolve(s).then((u) => { if (u && u !== s.url) { s.url = u; s.dir = dirOf(u); s.shapeDir = null; s.whole = false; this._loadSet(s); } else fail(); }, fail);
  }
  async _resolve(s) {
    try {
      const r = await fetch(this.resolver, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ query: resolveQuery(s.code) }) });
      if (!r.ok) return null;
      const d = await r.json(), items = [];
      for (const ds of (d.data && d.data.area && d.data.area.datasets) || []) for (const it of ds.items || []) if (it.url && /tileset\.json$/.test(it.url)) items.push(it);
      const pick = items.find((i) => i.lod === 2 && i.texture === 'TEXTURE') || items.find((i) => i.lod === 1) || items[0];
      return pick ? pick.url : null;
    } catch (e) { return null; }
  }

  // ---- per frame -----------------------------------------------------------------------------------------------
  update(px, pz) {
    if (!this.ready) return;
    this._px = px; this._pz = pz;
    const tb = this.G.noRender || !this.G.workT ? performance.now() : this.G.workT;      // (with what this frame has already given to a new map cell)
    if (this.enabled && this.worker) {
      const t = now(), moved = Math.abs(px - this._lx) + Math.abs(pz - this._lz), W = this.G.world, hold = !!(W && W.groundFirst && W.groundFirst());
      if (hold !== this._hold) { this._hold = hold; this._dirty = true; }       // (the ground of an arrival is downloaded first)
      if (this._dirty || moved > 8 || t - this._lt > 1.5) { this._select(px, pz, t); this._lx = px; this._lz = pz; this._lt = t; this._dirty = false; }
      if (!hold) this._pump();
      if (this._hint && this._shown.length && this.G.ui && this.G.ui.started && !this.G.paused) this._liteHint();
    }
    const t0 = performance.now();
    if (this._fading.length) this._fade(Math.min(0.1, (t0 - this._ft) / 1000));
    this._ft = t0;
    this._reseat(t0);
    // Putting tiles on screen and the upkeep take turns at going first. Once this frame has used APPLY_MS the other one waits for
    // the next frame, and so does the first (but never twice in a row): the long steps of a slow phone do not add up in one frame.
    // (somebody is about to arrive and what he waits for stands: the rest of it, his place and the first picture go before tiles farther away)
    if (this._rest > t0 && this.G.noRender && !this._cellSoon.size && !(this.G.world && this.G.world.awaited)) return;
    this._byNear = this.G.noRender && this._nearWalls(px, pz);
    const hurry = this.G.noRender || this.G.paused, late = () => !hurry && performance.now() - tb > APPLY_MS;
    if (this._waited || !late()) {
      const up = !hurry && this._upkeepFirst;
      this._waited = false; this._upkeepFirst = !up;
      this._part(up, t0);
      if (!late()) this._part(!up, t0);
    } else this._waited = true;
  }
  _part(upkeep, t0) {
    const t = performance.now(), S = this.stats, k = upkeep ? 'msUpkeepMax' : 'msApplyMax';
    if (upkeep) this._housekeeping(t); else this._apply(t0);
    const ms = performance.now() - t;
    if (ms > S[k]) S[k] = ms;
  }

  // Which tiles should be on screen, and with how many texture pixels each. Everything here follows from the player's
  // position and the preset alone (not from what happens to be loaded), so it cannot oscillate: a tile is either wanted
  // with a fixed budget or not wanted.
  _select(px, pz, t) {
    const q = this.q, R = q.radius, Rk = R + q.keep, want = [];
    for (const s of this.sets) {
      if (rectDist(px, pz, s) > R) continue;
      if (!this._hold && (s.state === 0 || (s.state === 3 && t > s.retryAt))) this._loadSet(s);
      if (s.state !== 2) continue;
      const L = s.leaves;
      for (let i = 0; i < L.length; i++) { const lf = L[i], d = rectDist(px, pz, lf); if (d <= R && t >= lf.retryAt) { lf.d = d; want.push(lf); } }
    }
    want.sort((a, b) => a.d - b.d);
    if (want.length > q.maxTiles) want.length = q.maxTiles;
    // triangle cap: cut the list where the tiles whose size is known reach it (never the few nearest)
    for (let i = 0, tris = 0; i < want.length; i++) { tris += want[i].tris; if (tris > q.maxTris && i >= 4) { want.length = i; break; } }
    // texture budgets, nearest first, within the texture cap
    let room = q.maxTexMB * 1048576 / TEX_BYTES, sharp = 0, grant = 0;
    for (const lf of want) {
      const tile = this.tiles.get(lf.key), has = !!tile && tile.textured;
      lf.sharp = lf.set.tex && lf.d <= q.nearRadius && q.nearBudget > q.texBudget && sharp++ < q.maxSharp;
      let b = 0;
      if (lf.set.tex) {
        if (lf.sharp || (has && tile.sharp && lf.d <= q.nearRadius + 20)) b = q.nearBudget;   // (a sharp tile stays sharp a little longer)
        else if (lf.d <= q.photoRadius || has || (lf.set.whole && !this._shapeUrl(lf))) b = q.texBudget;   // (whole files bring their photos anyway)
        if (lf.srcPx >= 0 && lf.srcPx < b) b = lf.srcPx;
        if (b > room) { b = Math.min(b, q.texBudget); if (b > room) b = 0; }
        if (b < 128 * 128) b = 0;
        room -= b; grant += b;
      }
      lf.bud = b;
    }
    this._want = want;
    // the worker keeps the downloaded payloads of the nearest of these (for rebuilds without a second download)
    const sig = want.length + ':' + (want.length ? want[0].key + ':' + want[want.length - 1].key : '') + ':' + Math.round(px / 40) + ':' + Math.round(pz / 40);
    if (sig !== this._nearSig) { this._nearSig = sig; this.worker.postMessage({ type: 'near', urls: want.map((lf) => lf.url) }); }
    const wanted = new Set(); for (const lf of want) wanted.add(lf.key);
    // requests that are no longer needed (the player walked on, fast-travelled or took a train) are aborted
    const spare = [];
    for (const tile of [...this.tiles.values()]) {
      tile.d = rectDist(px, pz, tile.leaf);
      if (wanted.has(tile.key)) continue;
      if (tile.state === LOADING) this._cancel(tile);
      else if (tile.d > Rk) this._disposeTile(tile);
      else spare.push(tile);
    }
    // tiles kept only for a quick way back go first when a cap is reached; a wanted tile is never dropped here
    spare.sort((a, b) => b.d - a.d);
    let tris = 0, texMB = grant * TEX_BYTES / 1048576;
    for (const lf of want) tris += lf.tris;
    for (const tile of spare) { tris += tile.tris; texMB += tile.texMB; }
    for (const tile of spare) {
      if (this.tiles.size <= q.maxTiles && texMB <= q.maxTexMB && tris <= q.maxTris) break;
      tris -= tile.tris; texMB -= tile.texMB;
      this._disposeTile(tile);
    }
  }
  _pump() {
    const q = this.q, W = this._want, tn = now();
    let pending = 0;
    // 1. tiles on screen whose photos are above their budget (quality lowered, texture cap, no longer near): made smaller
    //    on the GPU, one tile per frame, largest first. No download, no decoding.
    {
      let big = null, bigLf = null;
      for (const lf of W) {
        const t = this.tiles.get(lf.key);
        if (!t || t.state !== SHOWN || t.job || !(t.texPx > lf.bud * 1.15)) continue;
        if (!big || t.texPx - lf.bud > big.texPx - bigLf.bud) { big = t; bigLf = lf; }
      }
      if (big) this._shrink(big, bigLf.bud);
    }
    // 2. nearest first: load what is missing, sharpen what came near
    for (const lf of W) {
      const t = this.tiles.get(lf.key);
      if (t) {
        if (t.state !== SHOWN) { pending++; continue; }
        if (!t.job && this.jobs.size < q.concurrency && tn >= lf.rtAt && lf.bud > t.bud * 1.3 && lf.bud > t.texPx * 1.3) this._post(t, lf, lf.bud);
        continue;
      }
      pending++;
      if (this.jobs.size >= q.concurrency || this.tiles.size >= q.maxTiles + 4) continue;
      const tile = { key: lf.key, leaf: lf, state: LOADING, ox: Math.round((lf.x0 + lf.x1) / 2), oz: Math.round((lf.z0 + lf.z1) / 2), d: lf.d, group: null, meshes: [], texs: [], bids: [],
        bld: null, segs: null, segb: null, skc: null, hm: null, cv: null, open: null, texMB: 0, texPx: 0, bud: 0, tris: 0, sharp: false, textured: false, job: 0, walls: 0,
        seat: null, how: null, runLo: null, runHi: null, sd: null, sdNow: false, sdSoon: false, skirt: null, undo: null, y0: null, yg: null };
      this.tiles.set(lf.key, tile);
      this._post(tile, lf, lf.bud);
    }
    this.status.loading = pending; this.status.tiles = this._shown.length;
  }
  // what photos are drawn smaller with (its program is prepared behind the title: js/programs.js)
  blit() {
    if (!this._blit) {
      const mat = new THREE.ShaderMaterial({ uniforms: { map: { value: null } }, depthTest: false, depthWrite: false,
        vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
        fragmentShader: 'uniform sampler2D map; varying vec2 vUv; void main() { gl_FragColor = texture2D(map, vUv); }' });
      const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), mat); quad.frustumCulled = false;
      this._blit = { mat, scene: new THREE.Scene().add(quad), cam: new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1) };
    }
    return this._blit;
  }
  // Reduce the photos of a tile on screen to `bud` pixels in all (0 = to almost nothing: the tile is over the texture
  // cap). Each texture is drawn into a smaller render target, which then takes its place.
  _shrink(t, bud) {
    const r = this.G.renderer, k = Math.sqrt(Math.max(bud, 64 * 64 * t.texs.length) / t.texPx);
    if (!r || !(k < 1)) { t.bud = bud; return; }
    const B = this.blit(), prev = r.getRenderTarget(), S = this.stats;
    let texMB = 0, texPx = 0;
    for (let i = 0; i < t.meshes.length; i++) {
      const mat = t.meshes[i].material, old = mat.map;
      if (!old || !old.userData.w) continue;
      const w = Math.max(16, Math.round(old.userData.w * k)), h = Math.max(16, Math.round(old.userData.h * k));
      const rt = new THREE.WebGLRenderTarget(w, h, { depthBuffer: false, stencilBuffer: false, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter,
        wrapS: old.wrapS, wrapT: old.wrapT, anisotropy: old.anisotropy, colorSpace: THREE.SRGBColorSpace });
      B.mat.uniforms.map.value = old;
      r.setRenderTarget(rt); r.render(B.scene, B.cam);
      const tex = rt.texture; tex.userData.w = w; tex.userData.h = h; tex.userData.rt = rt;
      mat.map = tex;
      const j = t.texs.indexOf(old); if (j >= 0) t.texs[j] = tex;
      disposeTex(old);
      texMB += w * h * TEX_BYTES / 1048576; texPx += w * h;
    }
    B.mat.uniforms.map.value = null;
    r.setRenderTarget(prev);
    S.texMB += texMB - t.texMB; t.texMB = texMB; t.texPx = texPx; t.bud = bud; t.sharp = false; S.shrunk = (S.shrunk || 0) + 1;
  }
  _post(tile, lf, texBudget) {
    const id = ++this.seq;
    tile.job = id;
    this.jobs.set(id, { id, tile, texBudget, sharp: texBudget > this.q.texBudget * 1.2, cancelled: false });
    const shape = texBudget ? null : this._shapeUrl(lf);
    this.worker.postMessage({ type: 'load', id, url: shape || lf.url, shape: !!shape, plain: lf.set.whole, ox: tile.ox, oz: tile.oz, texBudget, like: tile.bld ? tile.bld.slice() : null });
  }
  // Where a tile comes from while it is shown without photos, if not from its own file: the no-texture edition of the
  // set, while the data saver is on. Most tiles then never get photos, and the same shapes without photo coordinates
  // are smaller (measured at 銀座四丁目 and 東京駅, 24 and 35 shape tiles: 7 and 5 MB less than the geometry part of
  // the photo edition; where files cannot be fetched in parts, 0.3 MB instead of 2-5 MB a tile). A tile that comes
  // within the photo radius later is fetched again from the photo edition.
  _shapeUrl(lf) {
    const s = lf.set;
    return this.lite && s.shapeDir && lf.url.startsWith(s.dir) ? s.shapeDir + lf.url.slice(s.dir.length) : null;
  }
  _cancel(tile) {
    const job = this.jobs.get(tile.job);
    if (job && !job.cancelled) { job.cancelled = true; this.stats.cancelled++; if (this.worker) this.worker.postMessage({ type: 'cancel', id: job.id }); }
    tile.job = 0;
    if (tile.state === LOADING) this.tiles.delete(tile.key);
  }

  _onTile(m) {
    const job = this.jobs.get(m.id);
    this.jobs.delete(m.id);
    const drop = () => { if (m.groups) for (const g of m.groups) closeImages(g); };
    if (!job) { drop(); return; }
    const t = job.tile;
    if (job.cancelled || this.tiles.get(t.key) !== t || t.job !== job.id) { drop(); return; }
    if (!m.ok) {
      t.job = 0;
      const lf = t.leaf, first = t.state === LOADING;
      if (first) this.tiles.delete(t.key);
      if (!m.aborted) {
        // back off (12, 24, 36, then 45 s); the generated buildings, or the tile as it is, stay meanwhile
        lf.fails++;
        const wait = Math.min(45, 12 * lf.fails);
        if (first) lf.retryAt = now() + wait; else lf.rtAt = now() + wait;
        this.stats.failed++; this.status.failed = true; this.status.error = m.error;
      }
      this._dirty = true;
      return;
    }
    this.stats.netBytes += m.stats.bytes;
    if (m.stats.whole) t.leaf.set.whole = true;     // this municipality's files cannot be fetched in parts (see the worker)
    if (this.status.failed && !this.sets.some((x) => x.state === 3)) { this.status.failed = false; this.status.error = null; }
    const lf = t.leaf;
    lf.fails = 0; lf.tris = m.stats.tris;
    if (!m.stats.geomOnly) lf.srcPx = m.stats.texSrcPx;
    if (t.state === LOADING) t.state = PREPARING;
    m.hm.x1 = m.hm.x0 + m.hm.nx * m.hm.res; m.hm.z1 = m.hm.z0 + m.hm.nz * m.hm.res;
    this._queue.push({ t, m, job, built: null, k: 0 });
  }

  // Put finished tiles on screen in small steps (APPLY_MS per frame, seating included, and at least one step): build
  // the meshes, upload the textures one at a time, work out where the buildings stand, then swap the tile in.
  _apply(t0) {
    if (this.G.noRender && this._queue.length > 1) this._queue.sort((a, b) => a.t.d - b.t.d);      // (the nearest first)
    // (what an arrival waits for goes before tiles that only stand farther away)
    this._applyEnd = t0 + (!this.G.noRender ? APPLY_MS : this._byNear && this._queue.length && this._queue[0].t.d > SEE_R ? 3 : DARK_MS);
    for (let k = 0; k < this._queue.length; ) {
      if (!this._applyStep(this._queue[k])) k++;       // (its ground is still to come: the next one)
      if (performance.now() >= this._applyEnd) break;
    }
  }
  // Somebody is on his way, sees nothing yet, and some of the map cells under this rectangle do not stand: whatever is worked out from
  // the ground there is worked out once, when they do.
  _groundToCome(r) {
    const W = this.G.world, P = SEAT_PAD;
    return !!(this.G.noRender && W && W.awaited && !W.covers(r.x0 - P, r.z0 - P, r.x1 + P, r.z1 + P));
  }
  // → false: nothing can be done for this tile now
  _applyStep(p) {
    const t = p.t, drop = () => this._queue.splice(this._queue.indexOf(p), 1);
    if (this.tiles.get(t.key) !== t || t.job !== p.job.id) { drop(); this._discard(p); return true; }
    if (!p.built) { p.built = this._build(t, p.m); if (this.dense) this.dense.take(t, p); return true; }
    const B = p.built, r = this.G.renderer;
    if (p.k < B.texs.length) {
      const tex = B.texs[p.k];
      if (tex.userData.strips) { if (!fillStrip(r, tex)) p.k++; return true; }
      p.k++;
      try { if (r && r.initTexture) r.initTexture(tex); } catch (e) { /* uploaded at first use instead */ }
      return true;
    }
    if (this.dense && !this.dense.ready(p)) return false;
    if (this._groundToCome(p.m.hm)) return false;
    if (!this._preseat(p)) return true;   // where its buildings stand: a few milliseconds per call
    if (!this._preopen(p)) return true;   // what was opened below in the meshes it replaces: the same
    drop();
    const first = t.state !== SHOWN, S = this.stats, m = p.m;
    if (!first || t.group) { this._clearMeshes(t); S.rebuilt++; }
    t.group = B.group; t.meshes = B.meshes; t.bids = B.bids; t.texs = B.texs; t.texMB = B.texMB; t.texPx = B.texPx; t.tris = m.stats.tris;
    t.bud = p.job.texBudget; t.sharp = p.job.sharp && B.texs.length > 0; t.textured = B.texs.length > 0; t.job = 0;
    const alike = !t.cv || this._alike(p);
    t.bld = m.bld; t.segs = m.segs; t.segb = m.segb; t.skc = m.skc; t.hm = m.hm;
    t.skirt = B.skirt; t.seat = null;
    // tall models whose roofs cover little of their outline (see _covers)
    t.tall = null;
    for (let o = 0, B = t.bld; o < B.length; o += BST) {
      if (B[o + 4] >= OPEN_FRAME_H && B[o + 7] < (B[o + 2] - B[o]) * (B[o + 3] - B[o + 1]) * 0.45) (t.tall || (t.tall = [])).push(o);
    }
    if (t.cv && (!alike || (t.open && t.open.length !== t.hm.nx * t.hm.nz))) {
      // the tile came back from another edition with other buildings (never seen, but nothing below may rely on it): decide again
      for (let i = 0; i < t.cv.length; i++) if (t.cv[i] >= 2) S.canopies--;
      t.cv = null; t.seen = null; t.open = null; t.cut = null; t.look = null;
      this._wallDirty.add(t);
    }
    t.pre = p.pre;
    if (p.next && t.cut) { t.cut = p.next.cut; t.tix = p.next.tix; t.liner = p.next.liner; this._opened(t); }   // roofs over streets found before the rebuild
    this._seat(t, true);   // the new meshes stand on the terrain (see _preseat)
    if (this.dense) this.dense.placed(t, p);
    this.group.add(B.group);
    S.tris += t.tris; S.texMB += t.texMB; S.drawCalls += t.meshes.length; S.bytes += m.stats.bytes;
    if (m.stats.wallLuma) { const H = S.wallLuma || (S.wallLuma = new Array(16).fill(0)); for (let i = 0; i < 16; i++) H[i] += m.stats.wallLuma[i]; }
    S.darkTris = (S.darkTris || 0) + m.stats.darkTris;
    S.msFetch += m.stats.msFetch; S.msDraco += m.stats.msDraco; S.msBuild += m.stats.msBuild;
    if (m.stats.range) S.rangeTiles++;
    if (!first) return true;
    // During play the photo meshes dissolve in over the generated buildings, which are hidden when the fade ends
    // (see _show). Behind a loading screen, and for tiles without photos, the swap is immediate.
    const G = this.G;
    if (B.texs.length && !G.paused && !G.noRender && !this._fading.includes(t)) {
      t.fade = 0;
      for (const mesh of t.meshes) { const f = mesh.material.userData.fade; if (f) f.value = 0; else mesh.visible = false; }
      t.fading = true; this._fading.push(t);
    } else if (!this._fading.includes(t)) this._show(t);
    return true;
  }
  _fade(dt) {
    const F = this._fading;
    for (let i = F.length - 1; i >= 0; i--) {
      const t = F[i];
      if (this.tiles.get(t.key) !== t) { F.splice(i, 1); continue; }
      t.fade = this.G.paused || this.G.noRender ? 1 : Math.min(1, t.fade + dt / FADE_S);
      for (const mesh of t.meshes) { const f = mesh.material.userData.fade; if (f) f.value = t.fade; }
      if (t.fade >= 1) { F.splice(i, 1); this._show(t); }
    }
  }
  // the tile is fully on screen: from now on it replaces the generated buildings under it
  _show(t) {
    t.fading = false;
    for (const mesh of t.meshes) { mesh.visible = !mesh.userData.empty; const f = mesh.material.userData.fade; if (f) f.value = 1; }
    t.state = SHOWN; this._shown.push(t); this.stats.loaded++;
    this._markCells(t.hm, true); this._wallDirty.add(t);
  }
  _build(t, m) {
    const shadow = !!(CONFIG.q && CONFIG.q.shadow), an = this._aniso();
    const group = new THREE.Group(); group.position.set(t.ox, 0, t.oz); group.matrixAutoUpdate = false; group.updateMatrix();
    const meshes = [], texs = [], bids = [];
    let texMB = 0, texPx = 0, skirt = null;
    const add = (geo, mat, box, bid) => {
      bids.push(bid);
      // (a mesh that so far only has room for foundation walls: the outline of the tile; heights follow in _seat)
      if (!(box[0] <= box[3])) { const h = m.hm; box = [h.x0 - t.ox, 0, h.z0 - t.oz, h.x0 + h.nx * h.res - t.ox, 0, h.z0 + h.nz * h.res - t.oz]; }
      geo.boundingBox = new THREE.Box3(new THREE.Vector3(box[0], box[1], box[2]), new THREE.Vector3(box[3], box[4], box[5]));
      geo.boundingSphere = new THREE.Sphere(); geo.boundingBox.getBoundingSphere(geo.boundingSphere);
      const mesh = new THREE.Mesh(geo, mat);
      mesh.matrixAutoUpdate = false; mesh.castShadow = shadow; mesh.receiveShadow = shadow;
      group.add(mesh); meshes.push(mesh);
      return mesh;
    };
    let lumSum = 0, lumW = 0;
    for (const g of m.groups) if (g.lum > 0) { const w = g.iw * g.ih; lumSum += g.lum * w; lumW += w; }
    const gain = lumW ? Math.max(PHOTO_GAIN_MIN, Math.min(PHOTO_GAIN_MAX, PHOTO_TARGET / (lumSum / lumW))) : 1.5;
    for (const g of m.groups) {
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(g.pos, 3));
      geo.setAttribute('normal', new THREE.BufferAttribute(g.nrm, 3, true));
      geo.setAttribute('uv', new THREE.BufferAttribute(g.uv, 2));
      geo.setIndex(new THREE.BufferAttribute(g.index, 1));
      const img = g.image, w = g.iw, h = g.ih, tex = img ? new THREE.Texture(img) : new THREE.FramebufferTexture(w, h);   // (the latter: room without content, filled strip by strip)
      tex.flipY = false; tex.colorSpace = THREE.SRGBColorSpace; tex.generateMipmaps = true;
      tex.minFilter = THREE.LinearMipmapLinearFilter; tex.magFilter = THREE.LinearFilter;
      tex.wrapS = tex.wrapT = g.repeat ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
      tex.anisotropy = an; tex.needsUpdate = true;
      texMB += w * h * TEX_BYTES / 1048576; texPx += w * h;
      tex.userData.w = w; tex.userData.h = h;
      if (!img) tex.userData.strips = g.strips;
      else tex.onUpdate = () => { tex.onUpdate = null; if (img.close) img.close(); };   // the decoded bitmap is not needed once it is on the GPU
      texs.push(tex);
      const mat = photoMaterial(tex);
      // photos taken in deep shadow carry a per-vertex lift (32 = ×1) on top of the tile's exposure gain
      if (g.gain) { geo.setAttribute('twLift', new THREE.BufferAttribute(g.gain, 1, true)); mat.userData.lift.value = 1; }
      mat.color.setScalar(gain);
      add(geo, mat, g.box, g.bid);
    }
    if (m.plain) {
      initMeshers(this.G.renderer);   // the shared facade material (normally created with the first map cell)
      const g = m.plain, geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(g.pos, 3));
      geo.setAttribute('normal', new THREE.BufferAttribute(g.nrm, 3, true));
      geo.setAttribute('color', new THREE.BufferAttribute(g.col, 3, true));
      geo.setAttribute('fuv', new THREE.BufferAttribute(g.fuv, 3));
      // the first g.skirt × 6 vertices are room for the foundation walls, filled from the back and drawn from `used` on (see _skirt)
      geo.setDrawRange(g.skirt * 6, Infinity);
      const mesh = add(geo, buildingMaterial(), g.box, g.bid);
      mesh.userData.empty = g.bid.length === g.skirt * 6; mesh.visible = !mesh.userData.empty;
      if (g.skirt) skirt = { k: meshes.length - 1, cap: g.skirt, used: 0 };
    }
    return { group, meshes, bids, texs, texMB, texPx, skirt };
  }
  _discard(p) {
    if (this.dense) this.dense.dropped(p);
    if (p.next && p.next.liner) p.next.liner.geometry.dispose();
    if (p.built) this._freeMeshes(p.built.meshes);
    else for (const g of p.m.groups) closeImages(g);
  }
  _freeMeshes(meshes) {
    const shared = buildingMaterial();
    for (const mesh of meshes) {
      if (mesh.parent) mesh.parent.remove(mesh);
      mesh.geometry.dispose();
      if (mesh.material !== shared) {
        const tex = mesh.material.map;
        if (tex) disposeTex(tex);
        mesh.material.dispose();
      }
    }
  }
  _clearMeshes(t) {
    if (this.dense) this.dense.cleared(t);
    this._freeMeshes(t.meshes);
    if (t.liner) { t.liner.geometry.dispose(); t.liner = null; }
    if (t.group && t.group.parent) t.group.parent.remove(t.group);
    const S = this.stats; S.tris -= t.tris; S.texMB -= t.texMB; S.drawCalls -= t.meshes.length;
    t.meshes = []; t.bids = []; t.texs = []; t.group = null; t.tris = 0; t.texMB = 0; t.texPx = 0;
    if (t.skirt) { S.skirts -= t.skirt.used; t.skirt = null; }
    t.tix = null; t.own = t.bandsOf = null; t.stale = null; t.fin = null; t.rev = (t.rev | 0) + 1;
  }
  _disposeTile(t) {
    if (t.job) this._cancel(t);
    if (t.group) this._clearMeshes(t);
    if (t.state === SHOWN) {
      const i = this._shown.indexOf(t); if (i >= 0) this._shown.splice(i, 1);
      this._markCells(t.hm);
      this._wallDirty.delete(t);
      if (this.G.world && this.G.world.setWalls) this.G.world.setWalls('plateau:' + t.key, null);
      this.stats.walls -= t.walls || 0; this.stats.disposed++;
      if (t.cv) for (let i = 0; i < t.cv.length; i++) if (t.cv[i] >= 2) this.stats.canopies--;
    }
    t.state = 0; t.hm = null; t.bld = null; t.segs = null; t.segb = null; t.skc = null; t.cv = null; t.seen = null; t.open = null; t.cut = null; t.look = null;
    t.seat = t.how = t.glo = t.dip = t.runLo = t.runHi = t.sd = t.ns = t.wS = t.pre = null;
    this._seatDirty.delete(t);
    this.tiles.delete(t.key);
  }
  _dropAll() {
    for (const t of [...this.tiles.values()]) { if (t.state === LOADING) this._cancel(t); else this._disposeTile(t); }
    for (const p of this._queue) this._discard(p);
    this._queue.length = 0; this._want = []; this._fading.length = 0;
    this.status.loading = 0; this.status.tiles = 0;
  }
  dispose() {
    this._dropAll(); this.ready = false;
    if (this.worker) { this.worker.terminate(); this.worker = null; }
    if (this.group.parent) this.group.parent.remove(this.group);
  }

  // ---- queries --------------------------------------------------------------------------------------------------
  /** Roof height (m) of the real building model on screen at (x,z) above that model's own floor (see baseAt); −1 where no real model covers the point. */
  heightAt(x, z) {
    let best = 0;
    const S = this._shown;
    for (let i = 0; i < S.length; i++) {
      const h = S[i].hm;
      if (x < h.x0 || x >= h.x1 || z < h.z0 || z >= h.z1) continue;
      const v = h.data[Math.floor((z - h.z0) / h.res) * h.nx + Math.floor((x - h.x0) / h.res)] & 32767;
      if (v > best) best = v;
    }
    return best ? (best - 1) / 10 : -1;
  }
  /** True when a real model on screen stands on the ground at (x,z) (its footprint; eaves and roofs over streets do not count). */
  footAt(x, z) {
    const S = this._shown;
    for (let i = 0; i < S.length; i++) {
      const h = S[i].hm;
      if (x < h.x0 || x >= h.x1 || z < h.z0 || z >= h.z1) continue;
      if (h.data[Math.floor((z - h.z0) / h.res) * h.nx + Math.floor((x - h.x0) / h.res)] & 32768) return true;
    }
    return false;
  }
  /** True where a real model on screen has been opened below (a roof over a street or over tracks: see CANOPY_*). */
  openAt(x, z) {
    const S = this._shown;
    for (let i = 0; i < S.length; i++) {
      const t = S[i], h = t.hm;
      if (!t.open || x < h.x0 || x >= h.x1 || z < h.z0 || z >= h.z1) continue;
      if (t.open[Math.floor((z - h.z0) / h.res) * h.nx + Math.floor((x - h.x0) / h.res)] & 127) return true;
    }
    return false;
  }
  /**
   * True when (x,z) is well inside a real model (a good metre from its outline). The wall lines keep walkers out; this
   * catches whoever is inside anyway: an arrival point under a roof, a tile that appeared around the player, a camera probe.
   */
  solidAt(x, z) {
    return this._shown.length > 0 && this.footAt(x, z) && this.footAt(x + SOLID_IN, z) && this.footAt(x - SOLID_IN, z) && this.footAt(x, z + SOLID_IN) && this.footAt(x, z - SOLID_IN);
  }
  /** The nearest open ground to a point inside a real model (searched in rings up to 90 m), or null. */
  escape(x, z) {
    const out = this._esc || (this._esc = { x: 0, z: 0 });
    for (let r = 0.7; r < 90; r += 0.7) {
      const n = Math.max(8, Math.ceil(r * 6.3 / 0.9));
      for (let k = 0; k < n; k++) {
        const a = k / n * 6.2832, qx = x + Math.cos(a) * r, qz = z + Math.sin(a) * r;
        if (this.footAt(qx, qz) || this.footAt(qx + 0.5, qz) || this.footAt(qx - 0.5, qz) || this.footAt(qx, qz + 0.5) || this.footAt(qx, qz - 0.5)) continue;
        out.x = x + Math.cos(a) * (r + 0.6); out.z = z + Math.sin(a) * (r + 0.6);
        return out;
      }
    }
    return null;
  }
  /**
   * How the real buildings that are shown stand: { buildings, atTrue, moved, standIn, noGround, up, down } — at their
   * true elevation, moved with the drawn ground (up / down: the largest moves in metres), on stand-in ground (the
   * elevation data have not arrived), or with no ground drawn under them yet.
   */
  seating() {
    const r = { buildings: 0, atTrue: 0, moved: 0, standIn: 0, noGround: 0, up: 0, down: 0 };
    for (const t of this._shown) {
      if (!t.how) continue;
      for (let i = 0; i < t.how.length; i++) {
        if (t.bld[i * BST + 4] < WALL_MIN_H) continue;
        const h = t.how[i];
        r.buildings++;
        if (h === 1) r.atTrue++; else if (h === 3) r.standIn++; else if (h === 0) r.noGround++;
        else { r.moved++; const d = t.seat[i] - this._trueY(t, i); if (d > r.up) r.up = d; if (d < r.down) r.down = d; }
      }
    }
    return r;
  }
  /**
   * World y of the floor of the real model that stands at (x,z): its lowest vertex, where its walls begin. That is the
   * model's true elevation, unless the ground around it is drawn higher or lower than the elevation data (then it has
   * moved with that ground) or is a stand-in (then it is the lowest ground along its walls), see _seat. On a slope the
   * ground beside the model lies above it on the uphill side, and a floor can lie metres under the ground (a basement
   * ramp, a river bank). NaN where no real model stands.
   */
  baseAt(x, z) {
    let best = Infinity, y = NaN;
    const S = this._shown;
    for (let i = 0; i < S.length; i++) {
      const t = S[i], h = t.hm;
      if (!t.seat || x < h.x0 || x >= h.x1 || z < h.z0 || z >= h.z1) continue;
      if (!(h.data[Math.floor((z - h.z0) / h.res) * h.nx + Math.floor((x - h.x0) / h.res)] & 32767)) continue;
      const B = t.bld, sg = t.segs, lx = x - t.ox, lz = z - t.oz;
      for (let o = 0; o < B.length; o += BST) {   // the model with the nearest wall among those around the point
        if (x < B[o] || x > B[o + 2] || z < B[o + 1] || z > B[o + 3]) continue;
        let d = B[o + 9] ? Infinity : 1e6;
        for (let k = B[o + 8] * 4, e = k + B[o + 9] * 4; k < e; k += 4) {
          const ax = sg[k], az = sg[k + 1], dx = sg[k + 2] - ax, dz = sg[k + 3] - az, l2 = dx * dx + dz * dz;
          let u = l2 > 0 ? ((lx - ax) * dx + (lz - az) * dz) / l2 : 0; u = u < 0 ? 0 : u > 1 ? 1 : u;
          const qx = ax + dx * u - lx, qz = az + dz * u - lz, q = qx * qx + qz * qz;
          if (q < d) d = q;
        }
        if (d < best) { best = d; y = t.seat[o / BST]; }
      }
    }
    return y;
  }
  /**
   * The ground-level wall of a real model nearest to (x,z) that faces roughly (nx,nz), within maxD: { x, z (point on the
   * wall), nx, nz (outward), ex, ez (along the wall), t0, t1 (room to either end), top (model height just behind it,
   * above the model's floor), base (world y of the model's floor: the foot of the wall) }.
   */
  wallNear(x, z, nx, nz, maxD) {
    let best = maxD * maxD, out = null;
    const S = this._shown;
    for (let i = 0; i < S.length; i++) {
      const t = S[i], h = t.hm;
      if (x < h.x0 - maxD || x > h.x1 + maxD || z < h.z0 - maxD || z > h.z1 + maxD) continue;
      const B = t.bld, cut = t.cut, lx = x - t.ox, lz = z - t.oz;
      for (let o = 0; o < B.length; o += BST) {
        if (!B[o + 9] || x < B[o] - maxD || x > B[o + 2] + maxD || z < B[o + 1] - maxD || z > B[o + 3] + maxD) continue;
        const O = cut && cut.get(o / BST), C = O && O.kind >= 2 ? O : null, sg = C ? C.lines : t.segs;   // (of a model that has been opened: what still stands; one that only gave room to raised ways keeps its walls)
        for (let k = C ? 0 : B[o + 8] * 4, e = C ? C.nStand * 4 : k + B[o + 9] * 4; k < e; k += 4) {
          const ax = sg[k], az = sg[k + 1], dx = sg[k + 2] - ax, dz = sg[k + 3] - az, l2 = dx * dx + dz * dz;
          if (l2 < 0.04) continue;
          const l = Math.sqrt(l2), ex = dx / l, ez = dz / l;
          if (Math.abs(-ez * nx + ex * nz) < 0.8) continue;   // not parallel to the wall asked for
          let s = ((lx - ax) * dx + (lz - az) * dz) / l2; s = s < 0 ? 0 : s > 1 ? 1 : s;
          const qx = ax + dx * s, qz = az + dz * s, d = (qx - lx) * (qx - lx) + (qz - lz) * (qz - lz);
          if (d >= best) continue;
          best = d;
          out = out || {};
          out.x = qx + t.ox; out.z = qz + t.oz; out.ex = ex; out.ez = ez; out.t0 = s * l; out.t1 = (1 - s) * l; out.top = B[o + 4];
          out.base = t.seat ? t.seat[o / BST] : 0;
        }
      }
    }
    if (!out) return null;
    // outward = the side the caller's normal points to, unless the model says that side is under its roof
    let ox = -out.ez, oz = out.ex;
    if (ox * nx + oz * nz < 0) { ox = -ox; oz = -oz; }
    out.nx = ox; out.nz = oz;
    const hin = this.heightAt(out.x - ox * 0.7, out.z - oz * 0.7);
    if (hin >= 0) out.top = Math.min(out.top, hin);
    return out;
  }
  /** True when a real-building tile on screen spans (x,z) (whether or not a building stands exactly there). */
  hasTileAt(x, z) {
    const S = this._shown;
    for (let i = 0; i < S.length; i++) { const h = S[i].hm; if (x >= h.x0 && x < h.x1 && z >= h.z0 && z < h.z1) return true; }
    return false;
  }
  /**
   * Resolves once the real buildings right around (x,z) are on screen, or after `ms` at the latest. Never rejects.
   * far: all within that many metres count, for a place that lies away from (x,z), not only those that would be seen to change.
   */
  whenSettled(x, z, ms, far = 0) {
    if (!this.enabled || !this.ready || !this.worker) return Promise.resolve();
    // (a second wait for what lies farther away only has what the first one has left of the time: an arrival takes no longer than settleMs)
    const t0 = performance.now(), spent = far ? this._spent : 0, limit = ms || Math.max(0, this.q.settleMs - spent);
    let near = 0;
    far = Math.min(far, this.q.radius);
    this._rest = 0; this._waits++;
    this._wallsR = Math.max(WALLS_R, far);
    if (far > WALLS_R) for (const key of this._cellDirty) this._cellSoon.add(key);      // (compared so far as if only those near by had their walls)
    const done = () => far > SETTLE_R ? this._settledAt(x, z, far)
      : this._settledAt(x, z, SETTLE_R) && (performance.now() - (near || (near = performance.now())) > SEE_MS || this._settledAt(x, z, SEE_R));
    return new Promise((resolve) => {
      const iv = setInterval(() => {
        if (this.enabled && this.worker && performance.now() - t0 <= limit && !done()) return;
        clearInterval(iv); this._spent = spent + performance.now() - t0; this._waits--; this._tail = true; if (this.G.noRender) this._rest = performance.now() + REST_MS; resolve();
      }, 120);
    });
  }
  /** Are real buildings that belong into this map cell still on their way, or not yet compared with those of the map? */
  comingTo(cell) {
    if (!this.enabled || this.failed) return false;
    if (!this.ready) return true;
    if (!this.worker) return false;
    if (this._cellDirty.has(cell.key) || !this._want.length) return true;
    for (const lf of this._want) { const t = this.tiles.get(lf.key); if ((!t || t.state !== SHOWN) && overlap(lf, cell, 2)) return true; }
    return false;
  }
  _settledAt(x, z, R) {
    const t = now();
    for (const s of this.sets) {
      if (rectDist(x, z, s) > R) continue;
      if (s.state === 3) continue;
      if (s.state !== 2) return false;
      for (const lf of s.leaves) {
        if (rectDist(x, z, lf) > R || t < lf.retryAt) continue;
        const tile = this.tiles.get(lf.key);
        if (R > SETTLE_R && !tile && !this._want.includes(lf)) continue;      // (beyond a cap of this quality)
        if (!tile || tile.state !== SHOWN) return false;
      }
    }
    // (tiles farther away go on being opened and seated after the arrival, as they do while one walks; what they hide of the map has been hidden)
    R = Math.max(WALLS_R, R);
    for (const d of this._seatDirty) if (rectDist(x, z, d.leaf) <= R) return false;
    return this._cellSoon.size === 0 && !this._nearWalls(x, z, R);
  }
  // do models of a tile right around (x, z) still have to be opened, or their walls be found?
  _nearWalls(x, z, R = this._wallsR) {
    for (const t of this._wallDirty) if (t.state === SHOWN && rectDist(x, z, t.leaf) <= R) return true;
    return false;
  }

  /**
   * The tiles whose real models are on screen, for the minimap: each has key, mapRev (changes when its footprint
   * does) and hm = { x0, z0, res, nx, nz, data } where bit 15 of a cell says that a building stands on the ground there.
   */
  mapTiles() { return this.enabled ? this._shown : []; }

  // ---- standing on the terrain ----------------------------------------------------------------------------------
  // A real building is a rigid model with a flat bottom; the tile gives the real height of that bottom (ellipsoidal,
  // bld[10] → js/terrain.js: ellipsoidalToY → elevation). The city models put it at the lowest ground under the
  // building, so on a slope the uphill side stands in the ground, and some models reach far below it (a ramp down to
  // a basement, a river bank, or simply a wrong ground height in the data: their roofs are right, so they are left
  // where they are and the ground hides what is below it).
  // The model is drawn at that true elevation. The drawn ground, however, follows the elevation data only within its
  // own tolerance, and beside streets and tracks it is levelled to them (js/streets.js, js/world.js), which removes the
  // retaining walls of the real city. So along the outline of every model the drawn ground g is compared with the
  // real ground line of its walls (the elevation data d, never below the floor): x = g − max(d, floor). The model
  // leaves its true elevation only as far as the rules at SEAT_SINK say (seatShift), i.e. where the ground it stands
  // on has been drawn too high or too low nearly all around, or a little at its street fronts.
  // Where the ground is a stand-in (elevation data missing or coarse: the real ground line is not known), the floor
  // is put on the lowest ground drawn along the walls, as with the generated buildings. Where no ground is drawn
  // under a model yet, it stands at its true elevation. Every model is seated again when ground arrives or changes
  // (_groundChanged) and when better elevation data arrive.
  // t.seat: world y of the floor of every building as applied to the meshes; t.how: 0 no ground drawn yet, 1 at its
  // true elevation, 2 moved with the drawn ground, 3 on stand-in ground; t.runLo / t.runHi: lowest and highest ground
  // per wall line; t.sd: buildings to seat again.
  _ground(x, z) {   // height of the drawn ground, NaN where none is drawn (this._gc: the cell it lies in)
    let c = this._gc;
    if (!c || x < c.x0 || x >= c.x1 || z < c.z0 || z >= c.z1) c = this._gc = this.G.world.cellAt(x, z);
    return c ? c.lat.heightAt(x, z) : NaN;
  }
  // true elevation (world y) of the floor of building i
  _trueY(t, i) {
    const tr = this.G.terrain, B = t.bld, o = i * BST;
    if (!tr || !tr.ellipsoidalToY) return 0;
    const ll = worldToLonLat(B[o + 5], B[o + 6]);
    return tr.ellipsoidalToY(ll.lon, ll.lat, B[o + 10]);
  }
  // How far building i has to leave its true elevation `base` (see above); measures the ground along its wall lines
  // on the way (t.runLo, t.runHi) and says how it was decided (t.how).
  _shift(t, i, base, ways) {
    const B = t.bld, o = i * BST, sg = t.segs, ox = t.ox, oz = t.oz, tr = this.G.terrain, dem = tr && tr.qualityAt && tr.heightAt ? tr : null;
    let X = this._sx || (this._sx = new Float32Array(1024)), F = this._sf || (this._sf = new Float32Array(1024));
    // the streets and footways that pass the model
    const near = this._sn || (this._sn = []), bx0 = B[o], bz0 = B[o + 1], bx1 = B[o + 2], bz1 = B[o + 3];
    near.length = 0;
    const X4 = ways.boxes && ways.boxes.n === ways.length ? ways.boxes : ways.boxes = wayBoxes(ways);
    for (let k = 0, e = 0; k < ways.length; k += 7) {
      if (k === e) {      // (a stretch of the list that lies elsewhere is passed over as a whole)
        const q = k / WAY_ROW * 4; e = k + WAY_ROW;
        if (X4[q] > bx1 || X4[q + 1] > bz1 || X4[q + 2] < bx0 || X4[q + 3] < bz0) { k = e - 7; continue; }
      }
      if (ways[k + 5] === 1) continue;
      const m = ways[k + 4] + SEAT_FRONT_M;
      if (Math.max(ways[k], ways[k + 2]) < bx0 - m || Math.min(ways[k], ways[k + 2]) > bx1 + m || Math.max(ways[k + 1], ways[k + 3]) < bz0 - m || Math.min(ways[k + 1], ways[k + 3]) > bz1 + m) continue;
      near.push(k);
    }
    let n = 0, m = 0, lo = Infinity, land = Infinity, final = true, onx = 0, onz = 0, kerb = -1;   // (onx, onz): half a metre out of the wall being measured
    const world = this.G.world;
    const take = (x, z) => {   // one point of the outline: → the ground there (NaN: none drawn)
      let g = this._ground(x, z);
      if (g !== g) return g;
      const wl = this._gc.water.length ? world.waterAt(this._gc, x, z) : NaN;   // in the water the wall goes down to its surface …
      if (wl === wl) g = wl > -Infinity ? wl : base; else if (g < land) land = g;
      if (g < lo) lo = g;
      let d = base;
      if (final) {
        if (this._gc.terrainQuality === 3 && dem && dem.qualityAt(x, z) === 3) { const h = dem.heightAt(x, z); if (h > d) d = h; }
        else final = false;
      }
      if (n === X.length) { const X2 = new Float32Array(n * 2); X2.set(X); X = this._sx = X2; }
      if (wl === wl) { X[n++] = 0; return g; }   // … and stands as high as the data say (the ground there is that of the bank, carried on)
      X[n++] = g - d;
      for (let q = 0; q < near.length; q++) {
        const w = near[q], ax = ways[w], az = ways[w + 1], ex = ways[w + 2] - ax, ez = ways[w + 3] - az, l2 = ex * ex + ez * ez, r = ways[w + 4] + SEAT_FRONT_M;
        let u = l2 > 0 ? ((x - ax) * ex + (z - az) * ez) / l2 : 0; u = u < 0 ? 0 : u > 1 ? 1 : u;
        const dx = x - ax - ex * u, dz = z - az - ez * u;
        if (dx * dx + dz * dz > r * r) continue;
        if (m === F.length) { const F2 = new Float32Array(m * 2); F2.set(F); F = this._sf = F2; }
        // at a street: what is walked on in front of the wall (the pavement is looked up at every other point of a wall)
        if (kerb < 0) { kerb = world.kerbAt(x + onx, z + onz, g); F[m++] = g + kerb - d; } else { F[m++] = g + kerb - d; kerb = -1; }
        break;
      }
      return g;
    };
    for (let k = B[o + 8], e = k + B[o + 9]; k < e; k++) {
      const ax = sg[k * 4] + ox, az = sg[k * 4 + 1] + oz, ex = sg[k * 4 + 2] + ox - ax, ez = sg[k * 4 + 3] + oz - az;
      const len = Math.sqrt(ex * ex + ez * ez), c = Math.min(48, Math.max(1, Math.ceil(len / SEAT_STEP)));
      if (len > 0) { onx = ez / len * 0.5; onz = -ex / len * 0.5; } else onx = onz = 0;
      kerb = -1;
      let rl = Infinity, rh = -Infinity, cut = Infinity;
      for (let q = 0; q <= c; q++) {
        const px = ax + ex * q / c, pz = az + ez * q / c, y = take(px, pz);
        if (y !== y) continue;
        if (y < rl) rl = y; if (y > rh) rh = y;
        // (above a railway cutting the drawn ground is open: its walls go down to the bed. The building itself stays where its other sides put it)
        const C = this._gc.beds;
        if (C && C.cut) { const b = world.terrainY(px, pz); if (b < y - 0.3 && b < cut) cut = b; }
      }
      if (cut < rl) { rh = cut + rh - rl; rl = cut; }
      t.runLo[k] = rl; t.runHi[k] = rh;
    }
    if (!B[o + 9]) {   // nothing of it stands on the ground (a roof): the ground under its corners and its middle
      onx = onz = 0; kerb = -1;
      for (let q = 0; q < 4; q++) take(q & 1 ? bx1 : bx0, q & 2 ? bz1 : bz0);
      take(B[o + 5], B[o + 6]);
    }
    t.glo[i] = lo;
    if (!n) { t.how[i] = 0; return 0; }
    if (!final) { t.how[i] = 3; return (land < Infinity ? land : lo) - base; }
    const e = seatShift(X.subarray(0, n).sort(), n, F.subarray(0, m).sort(), m);
    t.how[i] = e > SEAT_MIN || e < -SEAT_MIN ? 2 : 1;
    return t.how[i] === 2 ? e : 0;
  }
  // The buildings of a tile that is about to be shown, in slices (as long as the frame has time, see _apply): how far
  // each leaves its true elevation, then the vertices of its meshes (not on screen yet) to those heights (p.pre, taken
  // over by _seat when the tile is swapped in). → true when all are done.
  // A tile that comes again with the same buildings (sharper photos, the other edition) keeps the seats it has.
  _preseat(p) {
    const t = p.t, m = p.m, B = m.bld, nb = B.length / BST, world = this.G.world;
    let n = p.pre;
    if (!n) {
      n = p.pre = { bld: B, segs: m.segs, ox: t.ox, oz: t.oz, hm: m.hm, e: new Float32Array(nb), how: new Uint8Array(nb), glo: new Float32Array(nb).fill(Infinity),
        runLo: new Float32Array(m.segs.length / 4).fill(Infinity), runHi: new Float32Array(m.segs.length / 4).fill(-Infinity), i: 0, stale: false, ways: null,
        y: null, k: 0, v: 0, y0: Infinity, y1: -Infinity, done: false };
      const O = t.bld;
      if (t.seat && !this._seatDirty.has(t) && O.length === B.length && t.segs.length === m.segs.length) {
        let same = true;
        for (let o = 0; o < B.length && same; o += BST) same = Math.abs(O[o] - B[o]) < 0.01 && Math.abs(O[o + 1] - B[o + 1]) < 0.01 && Math.abs(O[o + 2] - B[o + 2]) < 0.01 && Math.abs(O[o + 3] - B[o + 3]) < 0.01 && Math.abs(O[o + 10] - B[o + 10]) < 0.01 && O[o + 9] === B[o + 9];
        if (same) {
          for (let i = 0; i < nb; i++) n.e[i] = t.seat[i] - this._trueY(t, i);
          n.how.set(t.how); n.glo.set(t.glo); n.runLo.set(t.runLo); n.runHi.set(t.runHi);
          n.i = nb; this.stats.seatsKept++;
        }
      }
    }
    if (n.done) return true;
    const t0 = performance.now(), S = this.stats, end = this._applyEnd;
    if (n.i < nb) {
      if (!(world && world.cells && world.cells.size)) n.i = nb;   // no ground is drawn yet: at the true elevations
      else {
        if (!n.ways) n.ways = this._ways(n, SEAT_PAD);
        this._gc = null;
        for (let k = 0; n.i < nb; n.i++, k++) {
          if (k && performance.now() > end) break;
          n.e[n.i] = this._shift(n, n.i, this._trueY(n, n.i), n.ways);
        }
      }
    }
    if (n.i >= nb) {
      if (!n.y) { n.y = new Float32Array(nb); for (let i = 0; i < nb; i++) n.y[i] = this._trueY(n, i) + n.e[i]; }
      const Bt = p.built, sk = Bt.skirt, Y = n.y;
      for (; n.k < Bt.meshes.length; n.k++, n.v = 0, n.y0 = Infinity, n.y1 = -Infinity) {
        const bid = Bt.bids[n.k], geo = Bt.meshes[n.k].geometry, P = geo.attributes.position.array, nv = bid.length;
        let v = Math.max(n.v, sk && sk.k === n.k ? sk.cap * 6 : 0), y0 = n.y0, y1 = n.y1;
        while (v < nv) {
          for (const e = Math.min(nv, v + 8192); v < e; v++) { const y = (P[v * 3 + 1] += Y[bid[v]]); if (y < y0) y0 = y; if (y > y1) y1 = y; }
          if (v < nv && performance.now() > end) break;
        }
        n.v = v; n.y0 = y0; n.y1 = y1;
        if (v < nv) break;
        setBoxY(geo, y0, y1);
      }
      n.done = n.k >= Bt.meshes.length;
    }
    const ms = performance.now() - t0;
    S.msSeat += ms; if (ms > S.msSeatMax) S.msSeatMax = ms;
    return n.done;
  }
  // Seat the buildings of a tile: all of them (the first time, with what _preseat worked out in t.pre), or those marked
  // in t.sd. until: stop working out seats at this time (performance.now) and leave the rest marked; what has been
  // worked out (t.ns) is applied to the meshes when none is left. → true when some are left.
  _seat(t, all, until) {
    const tA = performance.now(), B = t.bld, nb = B.length / BST, sg = t.segs, S = this.stats, first = !t.seat;
    if (first) {
      const pre = t.pre && t.pre.done && t.pre.y.length === nb ? t.pre : null;
      t.pre = null;
      t.sd = new Uint8Array(nb); t.dip = new Float32Array(nb); t.ns = new Float32Array(nb).fill(NaN);
      S.seats++;
      if (pre) {   // the meshes already stand where _preseat has put them
        t.seat = pre.y; t.how = pre.how; t.glo = pre.glo; t.runLo = pre.runLo; t.runHi = pre.runHi;
        for (let i = 0; i < nb; i++) t.dip[i] = t.glo[i] < Infinity ? Math.max(0, t.glo[i] - t.seat[i]) : 0;
        // ground that arrived while the seats were worked out: looked at again, in slices
        if (pre.stale) { t.sd.fill(1); this._seatDirty.add(t); }
        this._skirt(t);
        const ms = performance.now() - tA;
        S.msSeat += ms; if (ms > S.msSeatMax) S.msSeatMax = ms; if (ms > S.msSeatFirst) S.msSeatFirst = ms;
        return false;
      }
      t.seat = new Float32Array(nb); t.how = new Uint8Array(nb); t.glo = new Float32Array(nb).fill(Infinity);
      t.runLo = new Float32Array(sg.length / 4).fill(Infinity); t.runHi = new Float32Array(sg.length / 4).fill(-Infinity);
      all = true; until = 0;
    } else if (!until) S.reseats++;
    const seat = t.seat, sd = t.sd, ns = t.ns, world = this.G.world, drawn = !!(world && world.cells && world.cells.size);
    let ways = null, more = false, n = 0, left = false;
    // (at once is what can be seen, see SEAT_HERE; the rest follows within a few frames)
    const here = !until && !all && !this.G.noRender && !this.G.paused ? this._sight() : null;
    this._gc = null;
    for (let i = 0; i < nb; i++) {
      if (!all && !sd[i]) continue;
      if (here && !this._inSight(here, t, i)) { left = true; continue; }
      if (until && n++ && performance.now() > until) { more = true; break; }
      sd[i] = 0;
      let y = this._trueY(t, i);
      if (drawn) {
        if (!ways) {   // (kept between the slices of one pass)
          if (!t.wS || t.wS.rev !== this._groundRev) { t.wS = this._ways(t, SEAT_PAD); t.wS.rev = this._groundRev; }
          ways = t.wS;
        }
        y += this._shift(t, i, y, ways);
      }
      ns[i] = y;
    }
    if (more) {
      const ms = performance.now() - tA;
      S.msSeat += ms; if (ms > S.msSeatMax) S.msSeatMax = ms; if (ms > S.msSeatSlice) S.msSeatSlice = ms;
      return true;
    }
    t.sdNow = false; t.sdSoon = left; if (!left) t.wS = null;
    let some = !left;
    if (left) for (let i = 0; i < nb && !some; i++) some = ns[i] === ns[i];
    if (!some) return true;
    if (until) S.reseats++;
    const D = new Float32Array(nb), did = !first && t.cut ? new Uint8Array(nb) : null;
    let moved = 0;
    for (let i = 0; i < nb; i++) {
      const y = ns[i];
      if (y !== y) continue;
      ns[i] = NaN;
      if (did) did[i] = 1;
      const d = y - seat[i];
      if (d > SEAT_MIN || d < -SEAT_MIN) { D[i] = d; seat[i] = y; moved++; }
      // how deep the floor lies under the lowest ground at the outline: what the model is (roof over a street, obstacle
      // or not: survey in js/openings.js, _refreshWalls) is judged by its height above the ground, and again when that changes
      const dip = t.glo[i] < Infinity ? Math.max(0, t.glo[i] - seat[i]) : 0;
      if (first) t.dip[i] = dip;
      else if (Math.abs(dip - t.dip[i]) > DIP_STEP) { t.dip[i] = dip; if (t.cv && t.cv[i] < 2) { t.cv[i] = 0; t.seen[i] = 0; t.wRev = -1; if (t.look) t.look.rev = -1; } this._wallDirty.add(t); }
    }
    if (moved || first) {
      t.rev = (t.rev | 0) + 1;
      const sk = t.skirt;
      for (let k = 0; k < t.meshes.length; k++) {
        const bid = t.bids[k], geo = t.meshes[k].geometry, pos = geo.attributes.position, P = pos.array;
        let any = false, y0 = Infinity, y1 = -Infinity;
        for (let v = sk && sk.k === k ? sk.cap * 6 : 0, n = bid.length; v < n; v++) {
          const d = D[bid[v]];
          if (d !== 0) { P[v * 3 + 1] += d; any = true; }
          const y = P[v * 3 + 1];
          if (y < y0) y0 = y; if (y > y1) y1 = y;
        }
        if (any) pos.needsUpdate = true;
        setBoxY(geo, y0, y1);
      }
    }
    if (did) {   // what was opened below: again, from the ground as it is now (unless nothing has changed for it)
      let anew = false;
      for (const [i, C] of t.cut) if (did[i] && C.bed && C.bed.length) {   // (what a model over tracks is depends on its height over the rails)
        const y = this._railY(t, C.bed, i);
        if (y === y && !(Math.abs(y - C.rails) < 0.5) && t.seen) { C.rails = y; t.seen[i] = 0; t.wRev = -1; if (t.look) { t.look.rev = -1; t.look.skip.add(i); } this._wallDirty.add(t); }
      }
      for (const [i, C] of t.cut) if (did[i] && (this._levels(t, i, C) || D[i] !== 0)) { if (C.plan) { this._cut(t, i, C); anew = true; } else this._raise(t, i, C); if (C.roof) { this._frame(t, i, C); anew = true; } S.reopened++; }
      if (anew) { this._compile(t); this._line(t); }
    }
    this._skirt(t);
    const ms = performance.now() - tA, kind = first ? 'msSeatFirst' : until ? 'msSeatSlice' : 'msSeatNow';
    S.moved += first ? 0 : moved; S.msSeat += ms; if (ms > S.msSeatMax) S.msSeatMax = ms;
    if (ms > S[kind]) S[kind] = ms;   // (longest: when a tile is swapped in / a slice of a later pass / at once, on ground that was replaced)
    return more || left;
  }
  // Foundation walls. Under every wall line whose foot is above the ground beside it, a plain wall in the colour of the
  // building (half way to concrete, t.skc) closes the gap between the foot and the ground: from the foot down to
  // SKIRT_DEEP below the lowest ground measured along the line. They live at the start of the tile's plain mesh (no
  // draw call of their own), are written anew whenever the ground or a seat has changed, and are left out where a
  // model has been opened below. When there is no room for all (the worker leaves room for SKIRT_SHARE of the wall
  // lines), the smallest gaps go without.
  _skirt(t) {
    const sk = t.skirt;
    if (!sk || !t.seat) return;
    const mesh = t.meshes[sk.k], geo = mesh.geometry, A = geo.attributes, P = A.position.array, N = A.normal.array, C = A.color.array, F = A.fuv.array;
    const B = t.bld, sg = t.segs, sb = t.segb, rl = t.runLo, rh = t.runHi, seat = t.seat, cv = t.cv, skc = t.skc, nb = seat.length, S = this.stats;
    const PP = PLAIN_P || (PLAIN_P = facadeSpec().plain);
    // the gap under a wall line: foot − lowest ground, with the allowance for folds (≤ 0: none)
    const gap = (i, k) => (rl[k] < Infinity ? seat[i] + sb[k] - rl[k] + SKIRT_FOLD * (rh[k] - rl[k]) : 0);
    let min = SKIRT_MIN, want = 0;
    for (let i = 0; i < nb; i++) { if (cv && cv[i] === 2) continue; const o = i * BST; for (let k = B[o + 8], e = k + B[o + 9]; k < e; k++) if (gap(i, k) > min) want++; }
    if (want > sk.cap) {   // no room for all: the largest gaps
      const G = new Float32Array(want);
      let n = 0;
      for (let i = 0; i < nb; i++) { if (cv && cv[i] === 2) continue; const o = i * BST; for (let k = B[o + 8], e = k + B[o + 9]; k < e; k++) { const g = gap(i, k); if (g > min) G[n++] = g; } }
      G.sort(); min = G[want - sk.cap];
    }
    let v = sk.cap * 6, low = Infinity, high = -Infinity, left = 0, dirty = false;
    const fr = Math.fround;
    const put = (ax, az, bx, bz, top, bot, i, s0) => {   // one wall from a to b (the outside on the side (bz − az, ax − bx))
      if (v < 6) { left++; return; }
      v -= 6;
      const dx = bx - ax, dz = bz - az, l = Math.sqrt(dx * dx + dz * dz) || 1, nx = Math.round(dz / l * 127), nz = Math.round(-dx / l * 127);
      const r = skc[i * 3], g = skc[i * 3 + 1], b = skc[i * 3 + 2], ua = fr(s0 / PP), ub = fr((s0 + l) / PP), vt = fr((top - seat[i]) / PP), vb = fr((bot - seat[i]) / PP);
      ax = fr(ax); az = fr(az); bx = fr(bx); bz = fr(bz); top = fr(top); bot = fr(bot);
      for (let q = 0; q < 6; q++) {   // (b, bottom) (a, bottom) (a, top) · (b, bottom) (a, top) (b, top): counter-clockwise from outside
        const atA = q === 1 || q === 2 || q === 4, up = q === 2 || q >= 4, o = (v + q) * 3;
        const x = atA ? ax : bx, y = up ? top : bot, z = atA ? az : bz, fu = atA ? ua : ub, fv = up ? vt : vb;
        // (written only when it differs from what is there: most calls find the ground as it was)
        if (P[o] !== x || P[o + 1] !== y || P[o + 2] !== z || N[o] !== nx || N[o + 2] !== nz || C[o] !== r || C[o + 1] !== g || C[o + 2] !== b || F[o] !== fu || F[o + 1] !== fv || F[o + 2] !== -1) {
          P[o] = x; P[o + 1] = y; P[o + 2] = z; N[o] = nx; N[o + 1] = 0; N[o + 2] = nz; C[o] = r; C[o + 1] = g; C[o + 2] = b; F[o] = fu; F[o + 1] = fv; F[o + 2] = -1;
          dirty = true;
        }
      }
      if (bot < low) low = bot; if (top > high) high = top;
    };
    for (let i = 0; i < nb; i++) {
      const o = i * BST, C = cv && cv[i] >= 2 ? t.cut.get(i) : null;
      const wall = (k, ax, az, bx, bz, s0) => { if (gap(i, k) > min) put(ax, az, bx, bz, seat[i] + sb[k], rl[k] - SKIRT_FOLD * (rh[k] - rl[k]) - SKIRT_DEEP, i, s0); };
      // (of a model that has been opened below: under what still stands)
      if (C) for (let j = 0, L = C.lines; j < C.nStand; j++) wall(C.from[j * 2], L[j * 4], L[j * 4 + 1], L[j * 4 + 2], L[j * 4 + 3], C.from[j * 2 + 1]);
      else for (let k = B[o + 8], e = k + B[o + 9]; k < e; k++) wall(k, sg[k * 4], sg[k * 4 + 1], sg[k * 4 + 2], sg[k * 4 + 3], 0);
    }
    const used = sk.cap - v / 6;
    S.skirtCut += left;
    if (used !== sk.used) { S.skirts += used - sk.used; sk.used = used; geo.setDrawRange(v, Infinity); }
    if (dirty) {
      // (the positions whole: the same call may have moved buildings in this mesh, and a range would leave those out)
      S.skirtWrites++;
      A.position.needsUpdate = true;
      for (const a of [A.normal, A.color, A.fuv]) { a.clearUpdateRanges(); a.addUpdateRange(0, sk.cap * 6 * a.itemSize); a.needsUpdate = true; }
    }
    const only = t.bids[sk.k].length === sk.cap * 6, empty = only && !used, bb = geo.boundingBox;
    if (empty !== !!mesh.userData.empty) { mesh.userData.empty = empty; mesh.visible = !empty && (!t.fading || !!mesh.material.userData.fade); }
    if (used) { if (only) { bb.min.y = low; bb.max.y = high; } else if (low < bb.min.y) bb.min.y = low; bb.getBoundingSphere(geo.boundingSphere); }
  }
  // Ground has been drawn anew (a map cell arrived, or was built again on better elevation data): the buildings
  // standing on it are seated again, in the same frame where the ground was replaced or is a stand-in.
  _groundChanged(cell) {
    this._groundRev++; this._reseatIn(cell, !!cell.rebuilt || cell.terrainQuality < 3);
    for (const p of this._queue) if (p.pre && overlap(p.pre.hm, cell, SEAT_PAD)) p.pre.stale = true;
  }
  // the buildings in (or within SEAT_PAD of) a rectangle are seated again: now = before the next frame is drawn
  _reseatIn(r, now) {
    const P = SEAT_PAD;
    for (const t of this.tiles.values()) {
      if (!t.seat || !overlap(t.hm, r, P)) continue;
      const B = t.bld, sd = t.sd;
      let any = false;
      for (let o = 0, i = 0; o < B.length; o += BST, i++) if (B[o + 2] >= r.x0 - P && B[o] <= r.x1 + P && B[o + 3] >= r.z0 - P && B[o + 1] <= r.z1 + P) { sd[i] = 1; any = true; }
      if (any) { this._seatDirty.add(t); if (now) t.sdNow = true; }
    }
  }
  // what the camera sees, for _inSight. (It is moved after this in the same frame: hence a margin)
  _sight() {
    const c = this.G.camera, V = this._sg || (this._sg = { x: 0, y: 0, z: 0, fx: 0, fy: 0, fz: 0, half: 0, far: 0, here: 0 }), q = c.quaternion, F = this.G.scene && this.G.scene.fog;
    V.x = c.position.x; V.y = c.position.y; V.z = c.position.z;
    V.fx = -2 * (q.x * q.z + q.w * q.y); V.fy = -2 * (q.y * q.z - q.w * q.x); V.fz = -1 + 2 * (q.x * q.x + q.y * q.y);
    V.half = Math.atan(Math.tan(c.fov * Math.PI / 360) * Math.hypot(1, c.aspect)) + SEAT_SIGHT;
    V.far = F && F.far ? F.far : Infinity; V.here = CONFIG.q && CONFIG.q.shadow ? SEAT_SHADE : SEAT_HERE;
    return V;
  }
  _inSight(V, t, i) {
    const B = t.bld, o = i * BST, dx = Math.max(B[o] - this._px, 0, this._px - B[o + 2]), dz = Math.max(B[o + 1] - this._pz, 0, this._pz - B[o + 3]);
    if (dx * dx + dz * dz <= V.here * V.here) return true;
    const h = B[o + 4] / 2, x = (B[o] + B[o + 2]) / 2 - V.x, y = t.seat[i] + h - V.y, z = (B[o + 1] + B[o + 3]) / 2 - V.z, r = Math.hypot(B[o + 2] - B[o], B[o + 3] - B[o + 1], B[o + 4]) / 2 + 3, d = Math.hypot(x, y, z);
    if (d <= r) return true;
    return Math.hypot(x, y * 0.25, z) - r <= V.far && Math.acos(Math.max(-1, Math.min(1, (x * V.fx + y * V.fy + z * V.fz) / d))) - Math.asin(r / d) <= V.half;
  }
  // has something of a tile that still waits for its seat, or for being put there, come into view?
  _turnedTo(t) {
    const V = this._sight(), sd = t.sd, ns = t.ns;
    for (let i = 0; i < sd.length; i++) if ((sd[i] || ns[i] === ns[i]) && this._inSight(V, t, i)) return true;
    return false;
  }
  _reseat(t0) {
    const tr = this.G.terrain;
    if (!this._geoid && tr && tr.ready) {   // the geoid grid is in (until then the true elevations came from the fitted surface)
      this._geoid = true; this._groundRev++;
      for (const t of this.tiles.values()) if (t.seat) { t.sd.fill(1); this._seatDirty.add(t); }
      for (const p of this._queue) if (p.pre) p.pre.stale = true;
    }
    if (!this._seatDirty.size) return;
    const ms = this.G.noRender ? DARK_MS : SEAT_MS;
    // (what stands in view on ground that has just been replaced: at once; the rest in slices)
    for (const t of this._seatDirty) {
      if (t.seat && this._groundToCome(t.hm)) continue;
      const urgent = t.sdNow || (t.sdSoon && !this.G.noRender && !this.G.paused && this._turnedTo(t));
      if (!urgent && performance.now() - t0 > ms) continue;
      if (!t.seat || !this._seat(t, false, urgent ? 0 : t0 + (t.sdSoon ? 3 * ms : ms))) this._seatDirty.delete(t);
    }
  }

  // ---- coexistence with the map layer ---------------------------------------------------------------------------
  // soon: an arrival waits until they have been compared, or the tile r stands right there
  _markCells(r, soon) {
    const world = this.G.world;
    this._coverRev = (this._coverRev | 0) + 1;
    if (!world || !r) return;
    for (const c of world.cells.values()) if (overlap(r, c, 2)) { this._cellDirty.add(c.key); if ((this.G.noRender || this._tail) && (soon || rectDist(this._px, this._pz, r) <= this._wallsR)) this._cellSoon.add(c.key); }
  }
  _housekeeping(t0) {
    const world = this.G.world;
    if (!world) return;
    // collision walls of the real models (first: a generated building hidden below must not leave a gap in the collision)
    // (behind a loading screen there is more time)
    const until = t0 + (this._byNear || (this._waits && this.G.noRender) ? CLOSE_MS : this.G.paused || this.G.noRender ? 10 : 3);
    // generated buildings under a real model are hidden (and shown again when the model goes away)
    const cells = (S, end) => {
      while (S.size && performance.now() < end) {
        const J = this._cellJob, key = J && S.has(J.key) ? J.key : S.values().next().value, cell = world.cells.get(key), early = S === this._cellSoon;
        this._cellSoon.delete(key);
        if (S === this._cellDirty) S.delete(key);
        // (a large one takes several frames while one walks. What has changed meanwhile has marked it again)
        if (cell && cell.meshes && !this._refreshCell(cell, early, this.G.noRender || this.G.paused ? Infinity : end)) S.add(key);
      }
    };
    // (at an arrival, and until what he did not wait for is done, as soon as the models right there are; once more when all are)
    if (!this.G.noRender) this._wallsR = WALLS_R;
    if (this._cellSoon.size && this._wallDirty.size && !this._nearWalls(this._px, this._pz)) cells(this._cellSoon, until);
    // (the nearest first: an arrival waits for those, the walk begins among them)
    const walls = this._wallDirty.size > 1 ? [...this._wallDirty].sort((a, b) => a.d - b.d) : this._wallDirty;
    for (const t of walls) {
      if (performance.now() >= until) break;
      if (t.state === SHOWN && this._groundToCome(t.hm)) continue;
      if (t.state !== SHOWN || !this._refreshWalls(t, until)) this._wallDirty.delete(t);
    }
    if (!this._wallDirty.size) { this._tail = false; cells(this._cellDirty, t0 + 3); }
    // wall-mounted props (shop signs, service wires) near the player are re-placed once the buildings they hang on have settled
    const tn = now();
    if (tn - this._propT > 0.7 && !this._cellDirty.size && !this._queue.length) {
      this._propT = tn;
      const props = this.G.props;
      if (props && props.regenerate) for (const c of world.cells.values()) {
        if ((c.plateauRev | 0) === (c._propRev | 0) || c._propRev === undefined || rectDist(this._px, this._pz, c) > 130) continue;
        let busy = false;
        for (const lf of this._want) { const tl = this.tiles.get(lf.key); if ((!tl || tl.state !== SHOWN) && overlap(lf, c, 2)) { busy = true; break; } }
        if (!busy) { c._propRev = c.plateauRev | 0; props.regenerate(c); break; }
      }
    }
  }
  // early: only the models within _wallsR of the player have their walls yet; farther away the footprints of the map go on blocking
  // → false when `until` came first (it goes on where it was if nothing about the models has changed, all is put to use at the end)
  _refreshCell(cell, early, until) {
    const bs = cell.buildings, on = this.enabled && this._shown.length > 0;
    let any = false, J = this._cellJob;
    if (!J || J.bs !== bs || J.rev !== this._coverRev) J = { bs, key: cell.key, rev: this._coverRev, c: [] };
    this._cellJob = null;
    for (let i = J.c.length; i < bs.length; i++) {
      if (i > 0 && performance.now() > until) { this._cellJob = J; return false; }
      const b = bs[i]; J.c.push(on ? (this.dense && this.dense.hides(b.src || b) ? 1 : this._covers(b.src || b)) : 0);
    }
    for (let i = 0; i < bs.length; i++) {
      const b = bs[i], c = J.c[i], hide = c > 0, was = !!b.pass;
      b.pass = c >= 2 && !(early && Math.hypot(b.cx - this._px, b.cz - this._pz) > this._wallsR);   // the real model brings its own collision here (2), or is a roof opened below with nothing drawn under it (3); under any other roof the map's footprint keeps blocking
      if (b.pass !== was) this._passRev++;
      if (hide !== !!b.hidden) { b.hidden = hide; any = true; this.stats.hidden += hide ? 1 : -1; }
    }
    if (any || cell._bIdx) applyHiddenBuildings(cell);
    cell.plateauRev = (cell.plateauRev || 0) + (any ? 1 : 0);
    return true;
  }
  // Does a real model stand where this generated building is? 0 = no, 1 = yes (COVER of the footprint lies under real
  // roofs), 2 = yes, and the model stands on the ground there (not just a roof over it), 3 = yes, under a roof that has
  // been opened below (platform shed, arcade: see CANOPY_*), where a hidden footprint must not block unseen.
  _covers(b) {
    const S = this._shown;
    let near = false;
    for (let i = 0; i < S.length && !near; i++) { const h = S[i].hm; near = b.cx + b.rad >= h.x0 && b.cx - b.rad <= h.x1 && b.cz + b.rad >= h.z0 && b.cz - b.rad <= h.z1; }
    if (!near) return 0;
    // sample a grid of points that really lie inside the outline (L- and U-shaped footprints have their centre outside)
    const r = b.ring, n = r.length >> 1, holes = b.holes;
    let x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity;
    for (let i = 0; i < n; i++) { const x = r[i * 2], z = r[i * 2 + 1]; if (x < x0) x0 = x; if (x > x1) x1 = x; if (z < z0) z0 = z; if (z > z1) z1 = z; }
    const step = Math.max(0.8, Math.sqrt((x1 - x0) * (z1 - z0) / 90));
    let hit = 0, tot = 0, foot = 0, open = 0;
    for (let z = z0 + step * 0.5; z < z1; z += step) for (let x = x0 + step * 0.5; x < x1; x += step) {
      if (!inRing(r, x, z)) continue;
      let hole = false;
      if (holes) for (let k = 0; k < holes.length && !hole; k++) hole = inRing(holes[k], x, z);
      if (hole) continue;
      tot++;
      if (this.heightAt(x, z) >= 0) { hit++; if (this.footAt(x, z)) foot++; else if (this.openAt(x, z)) open++; }
    }
    if (tot < 4) { // a sliver: its edge midpoints, pulled inwards
      for (let i = 0; i < n; i++) {
        const j = (i + 1) % n, mx = (r[i * 2] + r[j * 2]) / 2, mz = (r[i * 2 + 1] + r[j * 2 + 1]) / 2;
        tot++;
        const qx = mx + (b.cx - mx) * 0.3, qz = mz + (b.cz - mz) * 0.3;
        if (this.heightAt(qx, qz) >= 0) { hit++; if (this.footAt(qx, qz)) foot++; else if (this.openAt(qx, qz)) open++; }
      }
    }
    if (hit >= tot * COVER) return foot * 2 >= hit ? 2 : (foot + open) * 2 >= hit ? 3 : 1;
    // an open structure (lattice tower, big frame): its model has hardly any roof, so the map's own version of it, or
    // of its parts, is found by lying within the outline of a tall real model instead
    const k = b.rad * 0.6;
    for (let i = 0; i < S.length; i++) {
      const T = S[i].tall, B = S[i].bld;
      if (T) for (let j = 0; j < T.length; j++) { const o = T[j]; if (b.cx - k >= B[o] && b.cx + k <= B[o + 2] && b.cz - k >= B[o + 1] && b.cz + k <= B[o + 3]) return 1; }
    }
    return 0;
  }

  // Collision for one tile: the ground-level wall lines of every real building in it (never a simplified stand-in).
  // Models over streets and tracks are opened below first (see CANOPY_*); of those only what is still drawn blocks: the
  // wall lines that stand, and the walls along the ways. A building is looked at when the map under it has come in, and
  // again only when more of the map under it has (t.seen). Works until `until` (performance.now), at least on one
  // building → true when some are left, or being looked at away from the main thread (see _look).
  _refreshWalls(t, until) {
    const world = this.G.world, B = t.bld, n = B.length / BST;
    if (!world.setWalls) return false;
    // per building: 0 = nothing to open as far as the map around it has come in, 1 = building, 2 = roof over a street or
    // over tracks (open below everywhere), 3 = open below where it crosses a carriageway or tracks, 4 = a building that a
    // street passes through
    if (!t.cv) { t.cv = new Uint8Array(n); t.seen = new Uint16Array(n); t.wRev = -1; }
    const cv = t.cv;
    if ((t.look || t.wRev !== (t.came | 0)) && this._look(t, until)) return true;
    while (this._late(t)) if (performance.now() > until && t.late.length) return true;
    if (t.wNew) { if (!this._finish(t, until)) return true; this._markCells(t.hm); this._skirt(t); }
    if (t.wNew || !t.mapRev) t.mapRev = (t.mapRev | 0) + 1;      // the footprint raster changed (the minimap draws it)
    t.wNew = false;
    let segs = t.segs, items = [], more = segs.length, x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity;
    const L = new Map();
    if (t.cut) {   // the lines of the models that have been opened stand behind those of the tile
      for (const [i, C] of t.cut) { const l = this._kerb(t, i, C); if (l) { L.set(i, l); more += l.length; } }
      segs = new Float32Array(more); segs.set(t.segs); more = t.segs.length;
    }
    for (let i = 0; i < n; i++) {
      const o = i * BST, C = cv[i] >= 2 ? t.cut.get(i) : null, own = L.get(i);
      let first = B[o + 8], cnt = B[o + 9];
      if (own) { segs.set(own, more); first = more / 4; cnt = own.length / 4; more += own.length; }
      if (!cnt || B[o + 4] - (t.dip ? t.dip[i] : 0) < WALL_MIN_H) continue;
      const e = C && C.roof ? C.roof.reach + 0.5 : 0;   // (a post may stand beside its roof)
      items.push(B[o] - e, B[o + 1] - e, B[o + 2] + e, B[o + 3] + e, first, cnt);
      if (B[o] - e < x0) x0 = B[o] - e; if (B[o + 1] - e < z0) z0 = B[o + 1] - e; if (B[o + 2] + e > x1) x1 = B[o + 2] + e; if (B[o + 3] + e > z1) z1 = B[o + 3] + e;
    }
    this.stats.walls += items.length / 6 - (t.walls || 0); t.walls = items.length / 6;
    world.setWalls('plateau:' + t.key, items.length ? { x0, z0, x1, z1, ox: t.ox, oz: t.oz, items: new Float64Array(items), segs } : null);
    return false;
  }
  // the lines of building i, opened as C says, that block a walker (null: all of its own). Beside the trains and through streets that were taken out of it
  // (low bands in js/deckcut.js) they follow the walls that were put there.
  _kerb(t, i, C) {
    const low = C.bands && C.bands.some((b) => b.low);
    if (!low) return C.kind >= 2 ? C.lines : null;
    const B = t.bld, o = i * BST, out = [], S = C.close || NOTHING;
    if (C.kind === 1) linesBeside(C.bands, t.segs, B[o + 8], B[o + 8] + B[o + 9], out); else linesBeside(C.bands, C.lines, 0, C.lines.length / 4, out);
    for (let j = 0; j < S.length; j += 6) if (lowWall(C.bands, (S[j] + S[j + 2]) / 2, (S[j + 1] + S[j + 3]) / 2)) out.push(S[j], S[j + 1], S[j + 2], S[j + 3]);
    return new Float32Array(out);
  }
  // Looks at the buildings of a tile under which more of the map has come in since the last time (t.seen), and opens those below
  // that have to be. What a building is, is worked out by js/openings.js in the helper worker (js/helper.js): first for all of
  // them, then, with the triangles it stands on, for each that cannot be told without. The answers are put to use when all are
  // there, building by building. Without that worker each is worked out here when its turn comes. t.look: { ask ([building, how
  // much of the map is there]×n), out (answers), slip (what the worker is asked for), here (no worker), k (done so far), rev
  // (of the map; −1: look again afterwards), … (what it was asked about) }. → true while some are left.
  _look(t, until) {
    let L = t.look;
    if (L && (L.cv !== t.cv || L.bld !== t.bld || L.hm !== t.hm)) L = t.look = null;      // (the tile was built anew meanwhile)
    if (!L) {
      let busy = 0;
      for (const o of this._shown) if (o.look && o.look.slip && !o.look.slip.done) busy++;
      if (busy >= SURVEYS || (busy && this.G.noRender && rectDist(this._px, this._pz, t.leaf) > this._wallsR && this._nearWalls(this._px, this._pz))) return true;      // (at an arrival those right there do not queue behind others)
      const B = t.bld, ask = [], small = [];
      for (let i = 0; i < t.cv.length; i++) {
        if (t.seen[i] === ALL) continue;
        const c = this._standing(t, i);
        if (c > t.seen[i]) (B[i * BST + 4] - (t.dip ? t.dip[i] : 0) < WALL_MIN_H ? small : ask).push(i, c);   // (height above the ground: a floor can lie under it)
      }
      if (!ask.length && !small.length) { t.wRev = t.came | 0; return false; }
      L = t.look = { cv: t.cv, bld: B, hm: t.hm, dip: t.dip ? t.dip.slice() : null, ask, small, out: null, slip: null, here: false, k: 0, rev: t.came | 0, skip: new Set(), ways: this._ways(t) };
      if (performance.now() > until) return true;
    }
    if (!L.asked) {
      L.asked = true;
      if (L.ask.length) L.slip = this._survey(t, L, L.ask.map((c, k) => k & 1 ? +(c === ALL) : c), null, null);
      L.here = !L.slip && L.ask.length > 0;
    }
    while (L.slip || L.more) {
      if (!L.more) {
        if (!L.slip.done) return true;
        const V = L.slip.value;
        L.slip = null;
        if (L.last) { if (V) for (let k = 0; k < V.length; k++) if (V[k] !== undefined) setPosts(L.out[k], V[k]); break; }
        if (!V) { L.here = true; break; }
        if (!L.out) { L.out = V; L.on = []; L.rails = []; } else for (let j = 0; j < V.length; j++) L.out[L.open[j]] = V[j];
        L.more = { more: [], on: [], rails: [], open: [], k: 0 };
      }
      const M = L.more, { more, on, rails, open } = M;
      for (; M.k < L.out.length; M.k++) {
        const k = M.k, A = L.out[k], i = L.ask[k * 2];
        if (!A || !A.need) continue;
        if (open.length && performance.now() > until && open[open.length - 1] !== M.at) { M.at = open[open.length - 1]; return true; }      // (at least one a call)
        if (A.need === 'model') L.on[k] = this._model(t, i); else L.rails[k] = this._railY(t, A.bed, i);
        open.push(k); more.push(i, +(L.ask[k * 2 + 1] === ALL)); on.push(L.on[k]); rails.push(L.rails[k]);
      }
      L.more = null; L.open = open;
      if (more.length) { if (!(L.slip = this._survey(t, L, more, on, rails))) L.here = true; continue; }
      // … and in the end what stands under what will be opened (whatever has no answer is worked out in _late)
      if (L.out.some((C) => C && C.late)) {
        const J = postsJob(t, L.ways, L.out.map((C, k) => [L.ask[k * 2], C, t.cut && t.cut.get(L.ask[k * 2])]));
        L.last = true; L.slip = askHelper({ posts: J }, [J.hm.data.buffer, J.ways.buffer, J.pts.buffer]);
      }
    }
    this._dc = null;
    for (let n = 0; L.k < L.ask.length; L.k += 2) {
      if (n++ && performance.now() > until) return true;
      if (this._late(t) && performance.now() > until) return true;
      if (!L.now && this._plain(t, L, L.ask[L.k], L.ask[L.k + 1], L.out && L.out[L.k / 2])) continue;
      // (one that raised ways pass, or a large one that is cut open, takes several steps of a few milliseconds)
      const g = L.now || (L.now = this._openStep(t, L, L.ask[L.k], L.ask[L.k + 1], L.out && L.out[L.k / 2]));
      for (;;) { begin(); if (g.next().done) break; if (performance.now() > until) return true; }
      L.now = null;
    }
    // (a low one is no obstacle and never a roof, but a platform or a shed of it can stand too near to a track: _lowRails)
    for (; L.small.length; L.small.length -= 2) {
      const i = L.small[L.small.length - 2], b = i * BST;
      if (!L.now && !this._lowRails(L.ways, t.bld[b], t.bld[b + 1], t.bld[b + 2], t.bld[b + 3]).length && !this._sunk(t, i)) { t.seen[i] = L.small[L.small.length - 1]; if (performance.now() > until) return true; continue; }
      const g = L.now || (L.now = this._openStep(t, L, i, L.small[L.small.length - 1], null));
      for (;;) { begin(); if (g.next().done) break; if (performance.now() > until) return true; }
      L.now = null;
    }
    t.look = null; t.wRev = L.rev; this._dc = null;
    return t.wRev !== (t.came | 0);      // (map cells have come in meanwhile)
  }
  // most buildings: nothing to open, no way or platform near them, nothing opened before. The same as _openStep, without its steps. False: not one of those
  _plain(t, L, i, c, A) {
    if (A || L.here || (t.cut && t.cut.has(i)) || (L.dip && t.dip[i] !== L.dip[i]) || L.skip.has(i) || this._bandsFrom(t, i, true, L.ways, A).from) return false;
    t.seen[i] = c; t.cv[i] = c === ALL ? 1 : 0;
    return true;
  }
  // decides about building i of a tile and opens it (A: the answer of the survey, c: how much of the map is there)
  *_openStep(t, L, i, c, A) {
    if ((L.dip && t.dip[i] !== L.dip[i]) || L.skip.has(i)) { L.rev = -1; return; }      // (it stands otherwise by now: asked again)
    const here = L.here && (!L.out || (A && A.need));
    if (!here && (!A || A.plan)) {      // (the raised ways through it: worked out first, _decide finds it done)
      for (let n = 0; n < 4; n++) {      // (again, if map cells or better heights have come in meanwhile)
        const bands = yield* this._bandsStep(t, i, !A, L.ways, A);
        if (!bands.length) break;
        if (due()) yield;
        this._dc = null;
        if (this._bandsFrom(t, i, !A, L.ways, A).was) break;
      }
      if ((L.dip && t.dip[i] !== L.dip[i]) || L.skip.has(i)) { L.rev = -1; return; }
    }
    t.seen[i] = c;
    const C = this._decide(t, i, here ? survey(t, i, L.ways, c === ALL, () => this._model(t, i), (bed) => this._railY(t, bed, i)) : A, c === ALL, L.ways);
    if (!C) return;
    // (until it is cut it stands there as it came. If the ground under it changes meanwhile, _seat has cut it already)
    const rev = C.rev;
    if (due()) yield;
    const cut = yield* this._cutStep(t, i, C);
    if (t.cut && t.cut.get(i) === C && C.rev === rev) this._cutDone(t, C, cut);
  }
  // asks the helper worker what some buildings of a tile are (see surveyJob in js/openings.js) → a slip, or null: there is none
  _survey(t, L, ask, on, rails) {
    const J = surveyJob(t, L.ways, ask, on, rails);
    return askHelper({ survey: J }, [J.hm.data.buffer, J.ways.buffer, J.pts.buffer]);
  }
  // building i of a tile seen from above, for survey in js/openings.js: { on: what it stands on, up: its roofs }, triangles as in _standsOn
  _model(t, i) { const on = this._standsOn(t, i), up = this._roofs; return { on, up: up.length === on.length && up.every((v, k) => v === on[k]) ? on : new Float64Array(up) }; }
  // how much of the map that counts for building i of a tile has come in: ALL, or 1 + the number of places where it has (the corners of the building with
  // the ways around it that _ways gives, and places between them if that is larger than a map cell). What it is must not depend on where one comes from.
  _standing(t, i) {
    const world = this.G.world, B = t.bld, o = i * BST, m = PORTAL_REACH + 4, x = B[o] - m, z = B[o + 1] - m, w = B[o + 2] + m - x, d = B[o + 3] + m - z, nx = Math.ceil(w / 200) || 1, nz = Math.ceil(d / 200) || 1;
    let n = 0;
    for (let r = 0; r <= nz; r++) for (let c = 0; c <= nx; c++) if (world.cellAt(x + w * c / nx, z + d * r / nz)) n++;
    return n === (nx + 1) * (nz + 1) ? ALL : n + 1;
  }
  // streets, footways and open railway lines of the map around a tile (reach: how far around, 18 m unless given):
  // [ax, az, bx, bz, half width incl. sidewalks, kind (0 street, 1 tracks, 2 footway), half width of the carriageway / track]×n
  // .lines: the streets again as whole lines, [points, half width of the carriageway, half width incl. sidewalks,
  //         (stations, see passages in js/openings.js), a public street (not a service road or driveway), a street that the map calls a tunnel
  //         though it runs level on the surface: it is built over (js/world.js _through)]×n
  // .up: per piece of way: how high it runs above the ground, if it is raised over all its length (0: it is not)
  // .houses: the buildings of the map there; .cells: the map cells that are there
  _ways(t, reach) {
    const out = [], up = [], h = t.hm, pad = reach || PORTAL_REACH + 4;
    out.up = up; out.lines = []; out.houses = []; out.cells = []; out.plats = []; out.piers = []; out.decks = new Set();   // (.piers: the piers of viaducts, [x, z, half their size, height of their head]×n)
    // (.plats: the platforms of the map, see platforms in js/roofs.js; .decks: the tracks that lie on the deck of a bridge or viaduct)
    for (const c of this.G.world.cells.values()) {
      if (!overlap(h, c, pad)) continue;
      out.cells.push(c);
      const box = roadBoxes(c), roads = c.roads, lines = [];
      // (a house that a public street has been led through counts as it was: c.laned, js/railhouses.js)
      if (!reach) for (const L of c.laned ? [c.buildings, c.laned] : [c.buildings]) for (const b of L) if (!(b.lane && L === c.buildings) && b.cx + b.rad > h.x0 && b.cx - b.rad < h.x1 && b.cz + b.rad > h.z0 && b.cz - b.rad < h.z1) out.houses.push(b);
      if (!reach) for (const a of c.areas) if (a.kind === 'platform') out.plats.push(a.ring, 0);
      if (!reach && c.columns) for (const p of c.columns) if (p.pier && p.y1 - this.G.world.terrainY(p.x, p.z) > 3.5) out.piers.push(p.x, p.z, Math.max(p.a, p.w), p.y1);
      for (let r = 0; r < roads.length; r++) {
        const rd = roads[r];
        if (box[r * 4] > h.x1 + pad || box[r * 4 + 2] < h.x0 - pad || box[r * 4 + 1] > h.z1 + pad || box[r * 4 + 3] < h.z0 - pad) continue;
        if (rd.tunnel || (rd.cls === 'motorway' && (reach || rd.high || rd.bridge))) continue;      // (an expressway on the ground, or in a cut, is a street like the others)
        const path = rd.cls === 'path', rail = rd.cls === 'rail' || rd.cls === 'transit' ? 1 : path ? 2 : 0, p = rd.pts;   // 2 = footway
        if (rd.sub === 'platform' && !reach) out.plats.push(p, Math.max(1.5, rd.width / 2));
        if (rd.sub === 'platform' || rd.sub === 'steps') continue;
        const hw = rd.width / 2 + (rail === 1 ? 1 : (rd.sidewalk || 0) + 0.3), tight = rail ? rd.width / 2 + 1 : Math.max(1.2, rd.width / 2 - 0.3);
        // (a street that is on a structure for a part of its length: how far each piece of it is above, or below, the ground)
        const off = (k) => { const e = rail === 1 || !rd.on || !rd.on[k >> 1] ? NaN : (rd.ey[k >> 1] + rd.ey[(k >> 1) + 1]) / 2; return e === e ? e - this.G.world.terrainY((p[k] + p[k + 2]) / 2, (p[k + 1] + p[k + 3]) / 2) : 0; };
        const part = !reach && rail !== 1 && !rd.high && !!rd.on;
        let used = false, from = -1;
        const line = (a, b) => { if (rail === 0 && a >= 0 && b > a) lines.push([a === 0 && b === p.length - 2 ? p : p.slice(a, b + 2), tight, hw, null, rd.cls === 'service' ? 0 : rd.cls === 'minor' ? 1 : 2, !!rd.covered, rd]); };
        for (let k = 0; k + 3 < p.length; k += 2) {
          const o = part ? off(k) : 0;
          if (o < -3) { if (part) { line(from, k); from = -1; } continue; }      // (it runs below the floor)
          if (part) { if (o > 3) { line(from, k); from = -1; } else if (from < 0) from = k; }
          const ax = p[k], az = p[k + 1], bx = p[k + 2], bz = p[k + 3];
          if (Math.max(ax, bx) < h.x0 - pad || Math.min(ax, bx) > h.x1 + pad || Math.max(az, bz) < h.z0 - pad || Math.min(az, bz) > h.z1 + pad) continue;
          if (rail === 1 && (rd.di >= 0 || rd.bridge)) out.decks.add(out.length);
          out.push(ax, az, bx, bz, hw, rail, tight); used = true;
          up.push(o > 3 ? o : rd.high && !reach ? Math.max(0.1, (rd.ey[k >> 1] + rd.ey[(k >> 1) + 1]) / 2 - this.G.world.terrainY((ax + bx) / 2, (az + bz) / 2)) : 0);
        }
        if (part) line(from, p.length - 2);
        else if (used && !rd.high) line(0, p.length - 2);
      }
      for (const L of joined(lines)) out.lines.push(L);
    }
    return out;
  }
  // Building i of a tile is what C says (survey in js/openings.js: null = a building), and is opened below where it has to be.
  // mapped: the map under it has come in completely. A model that has been opened on part of the map is opened anew when more
  // of it is there.
  _decide(t, i, C, mapped, ways) {
    const was = t.cut && t.cut.get(i), c = t.cv[i] = C ? C.kind : mapped ? 1 : 0;
    if (!C || C.plan) {      // raised ways that pass it (see js/deckcut.js)
      const bands = this._bands(t, i, !C, ways, C);
      if (bands.length) C = C || { kind: 1, cells: bands.cells || NOTHING, lim: 0, lines: NOTHING, nStand: 0, plan: { ways: [] }, w: null, shut: NOTHING, res: null, ceil: null, close: null };
      if (C) { C.bands = bands.length ? bands : null; C.steps = bands.steps && bands.steps.length ? bands.steps : null; }
      if (C && bands.cells && C.cells !== bands.cells) C.cells = Int32Array.from(new Set([...C.cells, ...bands.cells]));
      if (C && C.bands) this._beside(t, bands, ways);
    }
    if (was) this._close(t, i, was);
    this.stats.canopies += (c >= 2 ? 1 : 0) - (was && was.kind >= 2 ? 1 : 0);
    if (!C) return null;
    const h = t.hm, d = h.data;
    if (!t.open) t.open = new Uint8Array(d.length);      // per cell of the height map: how many of what has been opened lies over it; + 128: a model stood on the ground there
    for (const q of C.cells) { if (!t.open[q]) t.open[q] = d[q] >> 15 << 7; t.open[q]++; d[q] &= 32767; }
    (t.cut || (t.cut = new Map())).set(i, C);
    if (C.bed && C.rails === undefined) C.rails = this._railY(t, C.bed, i);
    this._levels(t, i, C);
    if (C.plan) { C.res = null; C.ceil = []; C.close = []; C.lids = null; C.flat = null; C.rev = 0; } else this._raise(t, i, C);
    if (C.late || C.roof) (t.late || (t.late = [])).push([i, C, ways]);
    t.wNew = true;
    return C.plan ? C : null;      // (still to be cut)
  }
  // bands.ground: the open tracks on the ground beside them, so that no wall of a hall is in the way of their trains (js/deckcut.js)
  _beside(t, bands, ways) {
    const g = bands.ground = [], b = bands.box;
    for (let k = 0; k < ways.length; k += 7) {
      if (ways[k + 5] !== 1 || (ways.up && ways.up[k / 7])) continue;
      const ax = ways[k] - t.ox, az = ways[k + 1] - t.oz, bx = ways[k + 2] - t.ox, bz = ways[k + 3] - t.oz, l = Math.hypot(bx - ax, bz - az);
      if (l < 0.05 || Math.max(ax, bx) < b[0] - 2 || Math.min(ax, bx) > b[3] + 2 || Math.max(az, bz) < b[2] - 2 || Math.min(az, bz) > b[5] + 2) continue;
      const ya = this.G.world.terrainY(ways[k], ways[k + 1]), yb = this.G.world.terrainY(ways[k + 2], ways[k + 3]);
      g.push({ x: ax, z: az, ux: (bx - ax) / l, uz: (bz - az) / l, l, y0: ya, k: (yb - ya) / l, bed: 0 });
    }
  }
  // the walls, ceilings and posts of the rooms along the bands of building i (js/deckcut.js) → { close, ceil }, kept while bands and tracks are the same
  *_liningStep(t, i, bands, C) {
    const key = []; for (const g of bands.ground) key.push(g.x, g.z, g.l, g.y0, g.k);
    const was = bands.lined;
    if (was && was.key.length === key.length && was.key.every((v, k) => v === key[k])) return was;
    const close = [], ceil = [], own = bands.own;
    const at = (x, z) => own ? own(x + t.ox, z + t.oz) : -Infinity, f = this._shutAt(t, C);
    yield* liningStep(bands, at, (...w) => close.push(...w), (p, y) => ceil.push(p.map((q) => ({ x: q[0], z: q[1] })), -1 - y), (x, z) => { const y = at(x, z); return y > -Infinity ? f(x + t.ox, z + t.oz, y) : y; });
    return (bands.lined = { key, close, ceil });
  }
  // the pieces of raised platforms that touch a rectangle (js/platforms.js: hallsOf)
  _halls(x0, z0, x1, z1) {
    const out = [];
    for (const c of this.G.world.cells.values()) if (c.halls && c.halls.length && c.x0 < x1 + 150 && c.x1 > x0 - 150 && c.z0 < z1 + 150 && c.z1 > z0 - 150) for (const p of c.halls) if (p.x0 <= x1 && p.x1 >= x0 && p.z0 <= z1 && p.z1 >= z0) out.push(p);
    return out;
  }
  // the floor of the raised platform at a place (the highest one lower than roof), NaN where there is none
  _platformY(x, z, roof = Infinity) {
    let y = NaN;
    for (const p of this._halls(x, z, x, z)) {
      const dx = p.bx - p.ax, dz = p.bz - p.az, l2 = dx * dx + dz * dz || 1, s = ((x - p.ax) * dx + (z - p.az) * dz) / l2;
      if (s < 0 || s > 1 || Math.abs((x - p.ax) * dz - (z - p.az) * dx) > p.hw * Math.sqrt(l2)) continue;
      const v = p.ya + (p.yb - p.ya) * s + p.H;
      if (v < roof && !(v <= y)) y = v;
    }
    return y;
  }
  /**
   * Does a real model on screen have a roof over somebody who stands at (x, z) with his feet at height y (a platform)? One that has been
   * cut away there for the tracks and the platform (js/deckcut.js), or that ends below or just above him, is none.
   */
  roofOver(x, z, y) {
    const S = this._shown;
    for (let i = 0; i < S.length; i++) {
      const t = S[i], h = t.hm;
      if (x < h.x0 || x >= h.x1 || z < h.z0 || z >= h.z1) continue;
      const q = Math.floor((z - h.z0) / h.res) * h.nx + Math.floor((x - h.x0) / h.res), v = h.data[q] & 32767;
      if (!v) continue;
      if (t.open && t.open[q] & 127 && !(t.cut && [...t.cut.values()].some((C) => C.bands && C.bands.box[0] <= x - t.ox && C.bands.box[3] >= x - t.ox && C.bands.box[2] <= z - t.oz && C.bands.box[5] >= z - t.oz))) return true;      // (a roof on posts)
      const B = t.bld;
      for (let o = 0, n = 0; o < B.length; o += BST, n++) {      // (whose roof it is: one whose height fits)
        if (x < B[o] || x > B[o + 2] || z < B[o + 1] || z > B[o + 3] || (v - 1) / 10 > B[o + 4] + 0.3) continue;
        const top = (t.seat ? t.seat[n] : 0) + (v - 1) / 10;
        if (top < y + 2) continue;
        const C = t.cut && t.cut.get(n);
        if (!(C && C.bands && C.bands.some((b) => { const dx = x - t.ox - b.x, dz = z - t.oz - b.z, s = dx * b.ux + dz * b.uz, e = dx * b.uz - dz * b.ux; return s > -0.4 && s < b.l + 0.4 && e > b.a && e < b.b && y > b.y0 + b.k * s && top <= b.y0 + b.k * s + b.h + 0.1; }))) return true;
      }
    }
    return false;
  }
  /** Would somebody with his feet at height y stand in the lid of a real model, up to his knees or his neck? (The model of a station can lie higher than the deck of the map that crosses it; what js/deckcut.js has taken out counts no more.) */
  wades(x, z, y) {
    const S = this._shown;
    for (let i = 0; i < S.length; i++) {
      const t = S[i], h = t.hm;
      if (!t.seat || x < h.x0 || x >= h.x1 || z < h.z0 || z >= h.z1) continue;
      const v = h.data[Math.floor((z - h.z0) / h.res) * h.nx + Math.floor((x - h.x0) / h.res)] & 32767;
      if (!v) continue;
      const B = t.bld;
      for (let o = 0, n = 0; o < B.length; o += BST, n++) {
        if (x < B[o] || x > B[o + 2] || z < B[o + 1] || z > B[o + 3] || (v - 1) / 10 > B[o + 4] + 0.3) continue;
        const top = t.seat[n] + (v - 1) / 10;
        if (top < y + 0.35 || top > y + 1.8) continue;
        const C = t.cut && t.cut.get(n), out = C && (C.bands || C.open);
        if (!(out && out.some((b) => { const dx = x - t.ox - b.x, dz = z - t.oz - b.z, s = dx * b.ux + dz * b.uz, e = dx * b.uz - dz * b.ux; return s > -0.4 && s < b.l + 0.4 && e > b.a && e < b.b && top > b.y0 + b.k * s && top <= b.y0 + b.k * s + b.h + 0.1; }))) return true;
      }
    }
    return false;
  }
  // the raised ways of the map that pass building i of a tile
  _bands(t, i, ground, ways, C) { return run(this._bandsStep(t, i, ground, ways, C)); }
  // what they are worked out from → { cells, halls, from, was: the same as the last time: those bands }
  _bandsFrom(t, i, ground, ways, C) {
    const B = t.bld, o = i * BST, y0 = t.seat ? t.seat[i] : 0, cells = [];
    if (!this._dc) { this._dc = []; for (const c of this.G.world.cells.values()) if (c.decks.length) this._dc.push(c); }      // (the cells with decks: listed once for all buildings that _look decides in one go)
    for (const c of this._dc) if (c.x0 < B[o + 2] + 30 && c.x1 > B[o] - 30 && c.z0 < B[o + 3] + 30 && c.z1 > B[o + 1] - 30) {
      const q = c._dbx;      // (the box around all its decks: js/world.js deckBoxes)
      if (!q || (q[0] <= B[o + 2] && q[2] >= B[o] && q[1] <= B[o + 3] && q[3] >= B[o + 1])) cells.push(c);
    }
    const halls = this._halls(B[o], B[o + 1], B[o + 2], B[o + 3]);
    const low = this._lowRails(ways, B[o], B[o + 1], B[o + 2], B[o + 3]);
    if (cells.length) { const w = this.G.world; feet(cells, B[o], B[o + 1], B[o + 2], B[o + 3], (x, z) => w.terrainY(x, z), low); }      // (stairs that come down behind its wall)
    if (!cells.length && !halls.length && !low.length) return { was: cells };
    // (the same decks and platforms as the last time, at the same height: the same bands. A tile is looked at again with every map cell that comes in)
    const from = [y0, ground]; for (const c of cells) from.push(c.decks, c.decks.length); for (const p of halls) from.push(p); for (const v of low) from.push(v);
    const doors = !!(C && C.plan && C.w && C.plan.ways.some((W) => W.rail));      // (a storey over the tracks: whoever walks into it at its height goes through a door)
    if (low.length || doors) from.push(C && C.plan ? C.plan.lab : null);
    const sunk = ground && cells.length > 0 && this._sunk(t, i);
    if (sunk) from.push('sunk');
    const was = t.bandsOf && t.bandsOf.get(i);
    return { cells, halls, low, from, y0, sunk, doors, was: was && was.from.length === from.length && was.from.every((v, k) => v === from[k]) ? was.bands : null };
  }
  // A building under a viaduct whose roof lies hardly above the ground there: the survey has put it too low by metres (赤羽: the rooms under the
  // tracks, their floor 4 m under the street). What is left of it is a bare sheet at the height of the knees, right through the passage: not a building
  _sunk(t, i) {
    const B = t.bld, o = i * BST;
    if (B[o + 4] - (t.dip ? t.dip[i] : 0) >= WALL_MIN_H || !(t.dip && t.dip[i] > 1)) return false;
    const w = this.G.world, N = 9, H = this._halls(B[o], B[o + 1], B[o + 2], B[o + 3]);      // (H: the platforms up there)
    let n = 0, up = 0;
    for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) {
      const x = B[o] + (B[o + 2] - B[o]) * (c + 0.5) / N, z = B[o + 1] + (B[o + 3] - B[o + 1]) * (r + 0.5) / N, y = this._topOf(t, i, x, z);
      if (!(y > -Infinity)) continue;
      n++;
      const D = w._decksAt(x, z, undefined, 0, true);
      if ((D.deck && D.top > y + 2) || H.some((p) => { const ex = p.bx - p.ax, ez = p.bz - p.az, l = Math.hypot(ex, ez) || 1, s = ((x - p.ax) * ex + (z - p.az) * ez) / l; return p.ya > y + 2 && s > 0 && s < l && Math.abs((x - p.ax) * ez - (z - p.az) * ex) < p.hw * l; })) up++;
    }
    return n > 0 && up * 4 >= n;
  }
  // the open tracks on the ground that pass a rectangle nearer than a train is wide, and the public streets on the ground whose middle runs through it:
  // [ax, az, bx, bz, height at a, at b, half the width and the height of the room they need, how far beside the middle a model is in the way]×n
  _lowRails(ways, x0, z0, x1, z1) {
    const out = [], w = this.G.world;
    if (!ways || !ways.lines) return out;
    if (!ways.low) {
      const L = ways.low = [];
      for (let k = 0; k < ways.length; k += 7) if (ways[k + 5] === 1 && !(ways.up && ways.up[k / 7]) && !(ways.decks && ways.decks.has(k))) L.push([ways[k], ways[k + 1], ways[k + 2], ways[k + 3], LOW_HALF, LOW_ROOM, 2]);
      // (a street that ends in the model leads nowhere: its last metres stay as they are)
      const ends = new Map(), key = (x, z) => Math.round(x) + ',' + Math.round(z);
      for (const l of ways.lines) for (const k of [0, l[0].length - 2]) { const q = key(l[0][k], l[0][k + 1]); ends.set(q, (ends.get(q) || 0) + 1); }
      for (const l of ways.lines) {
        if (l[4] < 1 || l[5]) continue;
        const p = l[0], n = p.length, half = Math.max(1.4, Math.min(l[1], 5)), a = ends.get(key(p[0], p[1])) > 1, b = ends.get(key(p[n - 2], p[n - 1])) > 1;
        for (let k = 0; k + 3 < n; k += 2) L.push([p[k], p[k + 1], p[k + 2], p[k + 3], half, STREET_ROOM, 0.5, p, k, a, b]);
      }
    }
    const X = ways.lowBox || (ways.lowBox = Float32Array.from(ways.low.flatMap(([ax, az, bx, bz, , , r]) => [Math.min(ax, bx) - r - 0.1, Math.min(az, bz) - r - 0.1, Math.max(ax, bx) + r + 0.1, Math.max(az, bz) + r + 0.1])));
    for (let i = 0, k = 0; k < X.length; i++, k += 4) {
      if (X[k] > x1 || X[k + 2] < x0 || X[k + 1] > z1 || X[k + 3] < z0) continue;
      const s = ways.low[i], [ax, az, bx, bz, half, room, reach] = s;
      if (Math.max(ax, bx) < x0 - reach || Math.min(ax, bx) > x1 + reach || Math.max(az, bz) < z0 - reach || Math.min(az, bz) > z1 + reach) continue;
      const p = s[7], n = p ? p.length : 0;
      if (p && ((!s[9] && p[0] > x0 && p[0] < x1 && p[1] > z0 && p[1] < z1) || (!s[10] && p[n - 2] > x0 && p[n - 2] < x1 && p[n - 1] > z0 && p[n - 1] < z1))) continue;
      // (only the part at the model, in pieces between which the ground does not bend: a record of a track can be hundreds of metres long)
      const dx = bx - ax, dz = bz - az;
      let u = 0, v = 1;
      const clip = (p0, d, lo, hi) => { if (Math.abs(d) < 1e-6) return; const f = (lo - p0) / d, g = (hi - p0) / d; u = Math.max(u, Math.min(f, g)); v = Math.min(v, Math.max(f, g)); };
      clip(ax, dx, x0 - reach - 4, x1 + reach + 4); clip(az, dz, z0 - reach - 4, z1 + reach + 4);
      if (v - u < 1e-6) continue;
      const m = Math.max(1, Math.ceil(Math.hypot(dx, dz) * (v - u) / 6)), at = (q) => w.terrainY(ax + dx * (u + (v - u) * q / m), az + dz * (u + (v - u) * q / m));
      let from = 0, y0 = at(0);
      for (let q = 1, last = y0; q <= m; q++) {
        const y = at(q);
        // (the piece ends one place earlier if the ground there is not on the line from its start to here)
        if (q - from > 1 && Math.abs(last - (y0 + (y - y0) * (q - 1 - from) / (q - from))) > 0.12) { put(from, q - 1, y0, last); from = q - 1; y0 = last; }
        last = y;
        if (q === m) put(from, q, y0, y);
      }
      function put(i, j, ya, yb) {
        if (!(ya === ya && yb === yb)) return;
        const f = u + (v - u) * i / m, g = u + (v - u) * j / m;
        // (steeper than any train or street: the wall of an underpass; what crosses it does so on a bridge, which has its own band)
        if (Math.abs(yb - ya) > Math.hypot(dx, dz) * (g - f) * (p ? 0.35 : 0.12)) return;
        out.push(ax + dx * f, az + dz * f, ax + dx * g, az + dz * g, Math.round(ya * 20) / 20, Math.round(yb * 20) / 20, half, room, reach);
      }
    }
    return out;
  }
  // (x, z, height) → that height, or −Infinity where the ways cut through a model (C.plan) leave nothing of it over the ground anyway
  _shutAt(t, C) {
    const w = C && C.plan && C.plan.lab ? C.w : null;
    if (!w) return (x, z, y) => y;
    return (x, z, y) => { const c = Math.floor((x - t.ox - w.x0) / w.res), r = Math.floor((z - t.oz - w.z0) / w.res); return c >= 0 && r >= 0 && c < w.nx && r < w.nz && C.plan.lab[r * w.nx + c] > 0 ? -Infinity : y; };
  }
  *_bandsStep(t, i, ground, ways, C) {
    const B = t.bld, o = i * BST, { cells, halls, low, from, y0, sunk, doors, was } = this._bandsFrom(t, i, ground, ways, C);
    if (was) return was;
    let own = t.own && t.own.get(i) || null, bands = null;
    if (sunk) {      // (all of it is taken out, and the ground under the viaduct is free)
      const w = B[o + 2] - B[o] + 2, d = (B[o + 3] - B[o + 1]) / 2 + 1, x = B[o] - 1 - t.ox, z = (B[o + 1] + B[o + 3]) / 2 - t.oz, top = B[o + 4] + 2;
      bands = [{ x, z, ux: 1, uz: 0, l: w, a: -d, b: d, y0: y0 - 1, k: 0, h: top, box: [x, y0 - 1, z - d, x + w, y0 - 1 + top, z + d], ground: true, over: Infinity }];
      bands.box = bands[0].box; bands.own = own;
    }
    if (!own && halls.length) own = yield* this._ownStep(t, i);      // (needed in any case)
    const h = t.hm, at = (x, z) => {
      if (own) return own(x, z);
      if (x < B[o] || x > B[o + 2] || z < B[o + 1] || z > B[o + 3]) return -Infinity;
      const c = Math.floor((x - h.x0) / h.res), r = Math.floor((z - h.z0) / h.res);
      if (c >= 0 && r >= 0 && c < h.nx && r < h.nz && h.data[r * h.nx + c] & 32767) throw NEED;
      return -Infinity;
    };
    if (low && low.length) { const f = this._shutAt(t, C); low.at = (x, z) => { const y = at(x, z); return y > -Infinity ? f(x, z, y) : y; }; }
    while (!bands) {
      try { bands = yield* bandsStep(cells, [B[o], B[o + 1], B[o + 2], B[o + 3]], y0, y0 + B[o + 4], t.ox, t.oz, at, ground, halls, low, doors ? ((f) => (x, z) => f(x, z, 0) === -Infinity)(this._shutAt(t, C)) : null); }
      catch (e) { if (e !== NEED) throw e; own = yield* this._ownStep(t, i); }      // (a deck runs through the place of the model: where exactly it stands has to be known)
    }
    bands.own = own;
    if (bands.some((b) => (ground && b.ground) || b.low)) bands.cells = this._underWalk(t, i, bands);
    (t.bandsOf || (t.bandsOf = new Map())).set(i, { from, bands });
    return bands;
  }
  // the cells of the height map of a tile where building i is a raised walkway that js/deckcut.js takes out from the ground
  // (bands with .ground): nothing stands there any more, the way below is free
  _underWalk(t, i, bands) {
    const h = t.hm, res = h.res, out = new Set();
    for (const b of bands) {
      if (!b.ground && !b.low) continue;
      const c0 = Math.max(0, Math.floor((b.box[0] + t.ox - h.x0) / res)), c1 = Math.min(h.nx - 1, Math.floor((b.box[3] + t.ox - h.x0) / res)), r0 = Math.max(0, Math.floor((b.box[2] + t.oz - h.z0) / res)), r1 = Math.min(h.nz - 1, Math.floor((b.box[5] + t.oz - h.z0) / res));
      for (let r = r0; r <= r1; r++) for (let c = c0; c <= c1; c++) {
        const x = h.x0 + (c + 0.5) * res, z = h.z0 + (r + 0.5) * res, dx = x - t.ox - b.x, dz = z - t.oz - b.z, s = dx * b.ux + dz * b.uz, e = dx * b.uz - dz * b.ux;
        if (s < -0.4 || s > b.l + 0.4 || e < b.a || e > b.b) continue;
        const y = b.low ? bands.own ? bands.own(x, z) : -Infinity : this._topOf(t, i, x, z);
        if (y > -Infinity && (b.low || y <= b.over)) out.add(r * h.nx + c);
      }
    }
    return Int32Array.from(out);
  }
  // → (x, z) => world height of the roof of building i of a tile there, −Infinity where it does not stand (to three quarters of a cell of the
  // height map). That map holds one height for a place and not whose it is: the sheds of a large station lie side by side, askew in each other's
  // boxes, and where two models overlap it knows the higher one only.
  *_ownStep(t, i) {
    const h = t.hm, res = h.res, B = t.bld, o = i * BST, m = res * 0.75, c0 = Math.max(0, Math.floor((B[o] - h.x0) / res) - 1), r0 = Math.max(0, Math.floor((B[o + 1] - h.z0) / res) - 1), nc = Math.min(h.nx - 1, Math.floor((B[o + 2] - h.x0) / res) + 1) - c0 + 1, nr = Math.min(h.nz - 1, Math.floor((B[o + 3] - h.z0) / res) + 1) - r0 + 1;
    const G = new Float32Array(Math.max(0, nc) * Math.max(0, nr)).fill(-Infinity), E = new Uint8Array(G.length), ox = h.x0 + (c0 + 0.5) * res - t.ox, oz = h.z0 + (r0 + 0.5) * res - t.oz;
    const O = { G, E, nc, nr, ox, oz, res, m, r: -1 };
    for (let k = 0; k < t.meshes.length; k++) {
      if (due()) yield;
      const X = yield* this._trisStep(t, k), P = t.meshes[k].geometry.attributes.position.array;
      for (let u = X.off[i], e = X.off[i + 1]; u < e;) { u = roofTris(O, X, P, u, Math.min(e, u + 32), t.seat ? t.seat[i] : 0);      // (it may be seated anew between two pieces)
        if (due()) yield; }
    }
    const own = (x, z) => { const c = Math.floor((x - h.x0) / res) - c0, r = Math.floor((z - h.z0) / res) - r0; return c >= 0 && r >= 0 && c < nc && r < nr ? G[r * nc + c] + (t.seat ? t.seat[i] : 0) : -Infinity; };
    (t.own || (t.own = new Map())).set(i, own);      // (kept until the model is moved: _slide)
    return own;
  }
  // world height of the roof of building i of a tile at a place, −Infinity where it is not (or where another one is higher)
  _topOf(t, i, x, z) {
    const h = t.hm, B = t.bld, o = i * BST;
    if (x < B[o] || x > B[o + 2] || z < B[o + 1] || z > B[o + 3]) return -Infinity;
    const c = Math.floor((x - h.x0) / h.res), r = Math.floor((z - h.z0) / h.res), v = c >= 0 && r >= 0 && c < h.nx && r < h.nz ? h.data[r * h.nx + c] & 32767 : 0;
    return v && (v - 1) / 10 <= B[o + 4] + 0.3 ? (t.seat ? t.seat[i] : 0) + (v - 1) / 10 : -Infinity;
  }
  // What stands under a roof opened by _decide is built in a step of its own, before the tile is put together, and worked out there if the
  // helper worker has not done it (C.late: posts in js/openings.js). → false: nothing was left
  _late(t) {
    const L = t.late && t.late.pop();
    if (!L) return false;
    const [i, C, ways] = L;
    if (!t.cut || t.cut.get(i) !== C) return true;
    if (C.late) { const w = this.G.world; setPosts(C, posts(t, i, ways, C, (x, z) => { const y = railDeck(w, x, z); return y === y ? y : w.terrainY(x, z); })); }
    this._frame(t, i, C);
    return true;
  }
  // building i of a tile as it was before it was opened
  _close(t, i, C) {
    const d = t.hm.data;
    for (const q of C.cells) if (!(--t.open[q] & 127)) { if (t.open[q]) d[q] |= 32768; t.open[q] = 0; }
    if (C.lifts) this._lower(t, i, C);
    if (C.res) for (const k of C.res.keys()) (t.stale || (t.stale = new Set())).add(k);
    t.cut.delete(i); t.wNew = true; t.rev = (t.rev | 0) + 1;
  }
  // whether the buildings of a tile that comes again are those of the tile on screen, one by one (js/plateauworker.js numbers them alike)
  _alike(p) {
    if (p.alike === undefined) {
      const A = p.t.bld, B = p.m.bld;
      let same = !!A && A.length === B.length;
      for (let o = 0; same && o < B.length; o += BST) if (Math.abs(A[o] - B[o]) + Math.abs(A[o + 1] - B[o + 1]) + Math.abs(A[o + 2] - B[o + 2]) + Math.abs(A[o + 3] - B[o + 3]) + Math.abs(A[o + 4] - B[o + 4]) > 1.6) same = false;
      p.alike = same;
    }
    return p.alike;
  }
  // The meshes of a tile are about to be replaced (sharper photos, the other edition): what is opened below in the old ones is
  // opened in the new ones first, in slices like _preseat, and the tile is swapped in with it. p.next: the tile as it will be, as far
  // as the openings need it (src: what each of them was made from). Whatever is opened, or opened otherwise, in the tile on
  // screen meanwhile is taken over as well. → true when all is done.
  _preopen(p) {
    const t = p.t, m = p.m, B = p.built, end = this._applyEnd, n = m.bld.length / BST;
    const cut = t.cut && t.cv && this._alike(p) && t.open.length === m.hm.nx * m.hm.nz ? t.cut : null;      // (otherwise it is decided anew, see _applyStep)
    let N = p.next;
    if (!N) {
      if (!cut || !cut.size) return true;
      N = p.next = { ox: t.ox, oz: t.oz, hm: m.hm, bld: m.bld, skc: m.skc, seat: p.pre.y, group: B.group, meshes: B.meshes, bids: B.bids, tix: null, stale: null, liner: null, cut: new Map(), src: new Map(), now: null, fin: null, rev: 0 };
    }
    const late = () => performance.now() >= end;
    while (t.late && t.late.length) { this._late(t); if (late()) return false; }      // (what stands under its roofs has to be known)
    for (let k = 0; k < N.meshes.length; k++) if (!N.tix || !N.tix[k]) { this._tris(N, k); if (late()) return false; }
    for (const [i, C] of [...N.src]) {
      if (cut && cut.get(i) === C) continue;
      const D = N.cut.get(i);
      if (D.lifts) this._lower(N, i, D);
      if (D.res) for (const k of D.res.keys()) (N.stale || (N.stale = new Set())).add(k);
      N.cut.delete(i); N.src.delete(i); N.rev++;
    }
    if (cut) for (const [i, C] of cut) {
      if (N.src.has(i)) continue;
      // (a copy: the heights in it are changed, and the tile on screen may stay as it is)
      let D = N.now && N.now.C === C ? N.now.D : null;
      if (!D) {
        D = { ...C, res: null, lifts: null, plain: null, lids: null, lid: null, roof: C.roof ? { ...C.roof, geo: null } : null, plan: C.plan ? { ...C.plan, ways: C.plan.ways.map((W) => ({ ...W })) } : C.plan };
        this._levels(N, i, D);
        N.now = D.plan ? { C, D, g: this._cutStep(N, i, D) } : null;
      }
      if (D.plan) {      // (in several steps; what it is a copy of can be opened otherwise meanwhile)
        for (;;) { begin(); const r = N.now.g.next(); if (r.done) { this._cutDone(N, D, r.value); N.now = null; break; } if (late()) return false; }
      } else this._raise(N, i, D);
      this._frame(N, i, D);
      N.src.set(i, C); N.cut.set(i, D);
      if (late()) return false;
    }
    return this._finish(N, end);
  }
  // a tile has been swapped in with what was opened below: its height map says so, too
  _opened(t) {
    const d = t.hm.data, O = t.open;                     // (the cells of what is opened: O is 0 everywhere else)
    for (const C of t.cut.values()) for (const q of C.cells) O[q] = (O[q] & 127) | (d[q] >> 15 << 7);
    for (const C of t.cut.values()) for (const q of C.cells) d[q] &= 32767;
    this._wallDirty.add(t);
  }
  // The wall line that a drawn wall through (x, z), facing (nx, nz), belongs to: one line can stand for several faces that are
  // not quite in one plane, and they have to be cut where the line is.
  _wallAt(C, nx, nz, x, z) {
    const dir = Math.round(Math.atan2(nz, nx) * 20);
    let best = null, bd = 0.4;
    for (let e = -1; e < 2; e++) {
      const L = C.walls.get(dir + e > 63 ? dir + e - 126 : dir + e < -63 ? dir + e + 126 : dir + e);
      if (L) for (const w of L) {
        const d = Math.abs(x * w.nx + z * w.nz - w.p), s = z * w.nx - x * w.nz;
        if (d < bd && s > w.s0 - 0.3 && s < w.s1 + 0.3 && w.nx * nx + w.nz * nz > 0.996) { bd = d; best = w; }
      }
    }
    return best;
  }
  // The triangles of mesh k of a tile by building, as they came: list[off[i] … off[i + 1]] = numbers of the triangles of
  // building i; I: the indices (null: three vertices each, in order), bid: the building of every vertex.
  _tris(t, k) { return (t.tix && t.tix[k]) || run(this._trisStep(t, k)); }
  *_trisStep(t, k) {
    const T = t.tix || (t.tix = []);
    if (T[k]) return T[k];
    const bid = t.bids[k], g = t.meshes[k].geometry, I = g.index ? g.index.array : null, n = (I ? I.length : bid.length) / 3, nb = t.bld.length / BST, off = new Uint32Array(nb + 2);
    for (let f = 0; f < n; f++) { if (!(f & 8191) && due()) yield; const b = bid[I ? I[f * 3] : f * 3]; if (b < nb) off[b + 2]++; }
    for (let b = 2; b < off.length; b++) off[b] += off[b - 1];
    const list = new Uint32Array(off[nb + 1]);
    for (let f = 0; f < n; f++) { if (!(f & 8191) && due()) yield; const b = bid[I ? I[f * 3] : f * 3]; if (b < nb) list[off[b + 1]++] = f; }
    return (T[k] = { off, list, I, bid });
  }
  // The triangles building i stands on, seen from above (tile coordinates, [ax, az, bx, bz, cx, cz]×n): its ground faces
  // (also those that end over the ground, but lower than one can walk under), or its roofs where a model has none.
  _standsOn(t, i) {
    const was = t.cut && t.cut.get(i), lifted = was && was.lifts;
    if (lifted) this._lower(t, i, was);      // (as it came: its corners may have been raised already, on part of the map)
    const seat = t.seat ? t.seat[i] : 0, down = [], up = [];
    let aDown = 0, aUp = 0;
    for (let k = 0; k < t.meshes.length; k++) {
      const X = this._tris(t, k), P = t.meshes[k].geometry.attributes.position.array;
      for (let u = X.off[i]; u < X.off[i + 1]; u++) {
        const f = X.list[u] * 3, a = (X.I ? X.I[f] : f) * 3, b = (X.I ? X.I[f + 1] : f + 1) * 3, c = (X.I ? X.I[f + 2] : f + 2) * 3;
        const ux = P[b] - P[a], uy = P[b + 1] - P[a + 1], uz = P[b + 2] - P[a + 2], vx = P[c] - P[a], vy = P[c + 1] - P[a + 1], vz = P[c + 2] - P[a + 2];
        const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx, s = Math.sqrt(nx * nx + ny * ny + nz * nz) * 0.5;
        if (ny > s) { up.push(P[a], P[a + 2], P[b], P[b + 2], P[c], P[c + 2]); aUp += ny; }
        else if (ny < -s && Math.min(P[a + 1], P[b + 1], P[c + 1]) - seat < CANOPY_LEAST && Math.max(P[a + 1], P[b + 1], P[c + 1]) - seat < CANOPY_CLEAR) { down.push(P[a], P[a + 2], P[b], P[b + 2], P[c], P[c + 2]); aDown -= ny; }
      }
    }
    this._roofs = up;   // (its roofs from above, see _model)
    if (lifted) this._raise(t, i, was);
    return new Float64Array(aDown > aUp * 0.5 ? down : up);
  }
  // How high building i of a tile is opened below. For a model that is cut, per way through it: the lowest and the highest
  // ground in it (lo, hi), and the height y0 up to which the model is taken away; for a roof that is opened as a whole the
  // same in C.lo, C.hi, C.y0. The clearance is measured from the ground, not from the floor of the model.
  // → true when anything has changed.
  _levels(t, i, C) {
    const h = t.hm, d = h.data, res = h.res, seat = t.seat ? t.seat[i] : 0, top = t.bld[i * BST + 4], H = [], G = [], out = { lo: 0, hi: 0 };
    let changed = false;
    if (C.plan && !C.plan.ways.length) return false;
    this._gc = null;
    const look = (n, at) => {   // the ground under n cells (or 400 of them), and the heights of the model there
      let lo = Infinity, hi = -Infinity;
      H.length = G.length = 0;
      for (let j = 0, every = Math.max(1, Math.floor(n / 400)); j < n; j += every) {
        const p = at(j), c = p % h.nx, y = this._ground(h.x0 + (c + 0.5) * res, h.z0 + ((p - c) / h.nx + 0.5) * res), v = d[p] & 32767;
        if (y === y) { G.push(y); if (y < lo) lo = y; if (y > hi) hi = y; }
        if (v && v <= C.lim) H.push(v);
      }
      out.lo = lo < Infinity ? lo : seat; out.hi = hi > -Infinity ? hi : seat;
    };
    const set = (W, y0) => { if (!(Math.abs(y0 - W.y0) < 0.01 && Math.abs(out.lo - W.lo) < 0.01)) { W.y0 = y0; W.lo = out.lo; W.hi = out.hi; changed = true; } };
    if (!C.plan) {
      look(C.cells.length, (j) => C.cells[j]);
      // (a roof over raised tracks: over the trains up there)
      let up = -Infinity;
      if (this.G.world._nDecks) for (let j = 0, n = C.cells.length, every = Math.max(1, Math.floor(n / 200)); j < n; j += every) { const p = C.cells[j], c = p % h.nx, D = this.G.world._decksAt(h.x0 + (c + 0.5) * res, h.z0 + ((p - c) / h.nx + 0.5) * res, undefined, 0, true); if (D.deck && D.top > up && D.top < seat + top) up = D.top; }
      if (up > out.hi + 4) { set(C, Math.max(up + 4.4, seat + top - CANOPY_SLAB)); return changed; }
      set(C, clearance(seat + top - CANOPY_SLAB, out.hi, seat + top - out.hi < CANOPY_SHED_H));
      return changed;
    }
    const w = C.w, dx = w.x0 + t.ox - h.x0, dz = w.z0 + t.oz - h.z0, rails = C.bed && C.bed.length ? this._railY(t, C.bed, i) : NaN;
    for (const W of C.plan.ways) {
      look(W.cells.length, (j) => { const q = W.cells[j], c = q % w.nx; return Math.min(h.nz - 1, Math.floor((dz + ((q - c) / w.nx + 0.5) * w.res) / res)) * h.nx + Math.min(h.nx - 1, Math.floor((dx + (c + 0.5) * w.res) / res)); });
      if (W.rail && rails < out.lo && rails > out.lo - 3) out.lo = rails;      // (tracks a little below the ground around them: the floor of the model lies over them and goes too)
      H.sort((a, b) => a - b);
      if (W.rail && rails === rails && out.hi > rails + BANK) {      // (a corner of a station that stands on the hillside beside its tracks does not say how high it is open over them: 日暮里)
        let m = 0; for (const y of G) if (y > rails + BANK) m++;
        if (m < G.length * BANK_SHARE) { out.hi = -Infinity; for (const y of G) if (y <= rails + BANK && y > out.hi) out.hi = y; }
      }
      const roof = seat + (H.length ? (H[Math.floor(H.length * 0.1)] - 1) / 10 : top) - CANOPY_SLAB, y0 = clearance(roof, out.hi, false);   // (its lower roofs there, but for odd corners)
      const hall = W.hall || 0;
      set(W, W.rail ? this._underFloor(t, W, roof, overTracks(roof, rails > out.hi ? rails : out.hi, y0), rails) : y0);   // (rails: the track may lie on the deck of a bridge, higher than the ground; a roof lower than y0 is raised onto it, see _cut)
      if ((W.hall || 0) !== hall) changed = true;
    }
    return changed;
  }
  // A storey over the tracks begins below the floor people walk on in it, where a measured way runs through it (the concourse) and a train has room below: y0, or lower.
  // W.hall: whoever walks there is inside: the height of the ceiling over him (0: nobody is), see _cutStep and _lineStep
  _underFloor(t, W, roof, y0, rails) {
    const b = W.box, x0 = b[0] + t.ox, z0 = b[1] + t.oz, x1 = b[2] + t.ox, z1 = b[3] + t.oz, least = rails + TRAIN_CLEAR;
    let top = -Infinity;
    W.hall = 0;
    if (!(rails === rails) || !(y0 >= least - 0.01)) return y0;
    for (const c of this.G.world.cells.values()) {
      if (!c.decks.length || c.x0 > x1 + 30 || c.x1 < x0 - 30 || c.z0 > z1 + 30 || c.z1 < z0 - 30) continue;
      for (const d of c.decks) {
        if (!d.path || !d.pts || !d.ey || d.under || d.x0 > x1 || d.x1 < x0 || d.z0 > z1 || d.z1 < z0) continue;
        for (let k = 0; k < d.ey.length; k++) {
          const x = d.pts[k * 2], z = d.pts[k * 2 + 1], y = d.ey[k] - d.th - 0.1;
          if (!(y >= least - 0.1 && y < roof - STOREY_LEAST && x > x0 && x < x1 && z > z0 && z < z1)) continue;
          if (y > top) top = y;
          if (d.stair) continue;
          W.hall = roof; if (y < y0) y0 = Math.max(y, least);
        }
      }
    }
    if (W.hall) W.hall = Math.min(roof, top + HALL_H);      // (over the highest way in it)
    return y0;
  }
  // Opens building i of a tile below as a whole: its roofs stay as they are, and every corner of a wall or of its underside
  // is raised to CANOPY_SLAB under the roof at that place (the eaves there, or else the top of the wall): what is left is
  // the roof in its own form, as thick as its eaves board (C.lifts: per mesh the corners raised, with their heights above
  // the floor of the model; C.plain: per mesh the triangles of the eaves board, which are drawn as a plain wall, with
  // the facade they had).
  _raise(t, i, C) {
    t.rev = (t.rev | 0) + 1;
    if (C.lifts) this._lower(t, i, C);
    if (C.slid) this._slide(t, i, C.slid[0], C.slid[1]);
    const seat = t.seat ? t.seat[i] : 0, slab = seat + t.bld[i * BST + 4] - C.y0, least = C.hi + CANOPY_LEAST, E = new Map(), T = new Map();
    const key = (P, v) => Math.round(P[v * 3] * 16) * 2097152 + Math.round(P[v * 3 + 2] * 16);
    // Over tracks nothing of it stays lower than a train is high: a roof that low lies over the track of the map only because
    // map and model do not fit, or because the ground of the game is not the ground it stands on (a cutting). What is lower
    // is raised to CANOPY_CLEAR over the highest rail under the model (floor), its roofs CANOPY_SLAB more.
    const ry = C.bed && C.bed.length ? this._railY(t, C.bed, i) : NaN, floor = C.floor = ry === ry && !C.slid ? ry + CANOPY_CLEAR : -Infinity, roofAt = (e) => e < floor ? floor + CANOPY_SLAB : e;
    C.lifts = []; C.plain = [];
    // the roof at a corner of a wall or of the underside: the roof corner there, or (walls lean, floors are a few cm smaller than the roof) the
    // nearest one within 0.6 m, or the lowest roof over that place, or the nearest corner of all
    const U = [];   // the roofs from above, [ax, ay, az, bx, by, bz, cx, cy, cz]×n
    const roof = (P, v) => {
      const q = key(P, v), x = P[v * 3], z = P[v * 3 + 2];
      let e = E.get(q);
      if (e !== undefined) return e;
      let d = Infinity, y = Infinity;
      for (let j = 0; j < U.length; j += 3) { const f = (U[j] - x) * (U[j] - x) + (U[j + 2] - z) * (U[j + 2] - z); if (f < d - 1e-4 || (f < d + 1e-4 && U[j + 1] < e)) { d = Math.min(d, f); e = U[j + 1]; } }
      if (d > 0.36) for (let j = 0; j < U.length; j += 9) {
        const n = (U[j + 5] - U[j + 2]) * (U[j + 6] - U[j]) - (U[j + 3] - U[j]) * (U[j + 8] - U[j + 2]), a = ((U[j + 5] - z) * (U[j + 6] - x) - (U[j + 3] - x) * (U[j + 8] - z)) / n, b = ((U[j + 8] - z) * (U[j] - x) - (U[j + 6] - x) * (U[j + 2] - z)) / n;
        if (a > -0.001 && b > -0.001 && a + b < 1.001) y = Math.min(y, a * U[j + 1] + b * U[j + 4] + (1 - a - b) * U[j + 7]);
      }
      if (y < Infinity) e = y;
      const w = T.get(q);
      e = w === undefined || w < e ? e : w;   // (a wall that ends higher than the roof beside it: its own top)
      E.set(q, e === undefined ? P[v * 3 + 1] : e);
      return E.get(q);
    };
    // pass −1: the heights of roofs (E, lowest) and walls (T, highest) at every corner; 0: the roofs under the floor (only over tracks); 1: all that is no roof
    for (let pass = -1; pass < 2; pass++) for (let k = 0; k < t.meshes.length && (pass || floor > -Infinity); k++) {
      const X = this._tris(t, k), g = t.meshes[k].geometry, pos = g.attributes.position, P = pos.array, fu = g.attributes.fuv, ids = [], st = [];
      for (let u = X.off[i]; u < X.off[i + 1]; u++) {
        const f = X.list[u] * 3, a = X.I ? X.I[f] : f, b = X.I ? X.I[f + 1] : f + 1, c = X.I ? X.I[f + 2] : f + 2, abc = [a, b, c];
        const ex = P[b * 3] - P[a * 3], ey = P[b * 3 + 1] - P[a * 3 + 1], ez = P[b * 3 + 2] - P[a * 3 + 2], fx = P[c * 3] - P[a * 3], fy = P[c * 3 + 1] - P[a * 3 + 1], fz = P[c * 3 + 2] - P[a * 3 + 2];
        const nx = ey * fz - ez * fy, ny = ez * fx - ex * fz, nz = ex * fy - ey * fx, up = ny > 0.35 * Math.sqrt(nx * nx + ny * ny + nz * nz);
        if (pass < 0) { for (const v of abc) { const q = key(P, v), M = up ? E : T, e = M.get(q), y = P[v * 3 + 1]; if (e === undefined || (up ? y < e : y > e)) M.set(q, y); if (up) U.push(P[v * 3], y, P[v * 3 + 2]); } continue; }
        if (!pass) { if (up) for (const v of abc) if (P[v * 3 + 1] < floor) { ids.push(v, P[v * 3 + 1] - seat); P[v * 3 + 1] = floor + CANOPY_SLAB; } continue; }
        if (up) continue;
        let any = false;
        for (const v of abc) {
          const e = roofAt(roof(P, v)), yt = Math.max(Math.min(e - CANOPY_THIN, Math.max(least, e - slab)), Math.min(floor, e));
          if (P[v * 3 + 1] < yt - 0.001) { ids.push(v, P[v * 3 + 1] - seat); P[v * 3 + 1] = yt; any = true; }
        }
        if (any && fu && fu.array[a * 3 + 2] !== -1) { st.push(a, b, c, fu.array[a * 3 + 2]); fu.array[a * 3 + 2] = fu.array[b * 3 + 2] = fu.array[c * 3 + 2] = -1; }
      }
      if (ids.length) { pos.needsUpdate = true; C.lifts.push(k, ids); }
      if (st.length) { fu.needsUpdate = true; C.plain.push(k, st); }
    }
    this._lidsOut(t, i, C);
  }
  // A roof on posts through which a walkway runs lower than a head: that part of it is taken out (js/deckcut.js lidsOf), C.res, C.close, C.ceil as for one that is cut
  _lidsOut(t, i, C) {
    const B = t.bld, o = i * BST, box = [B[o], B[o + 1], B[o + 2], B[o + 3]], cells = [], st = t.stale || (t.stale = new Set());
    if (C.res) for (const k of C.res.keys()) st.add(k);
    C.res = C.close = C.ceil = C.open = null;
    for (const c of this.G.world.cells.values()) if (c.decks.length && c.x0 < box[2] + 30 && c.x1 > box[0] - 30 && c.z0 < box[3] + 30 && c.z1 > box[1] - 30 && c.decks.some((d) => d.path && d.x0 <= box[2] && d.x1 >= box[0] && d.z0 <= box[3] && d.z1 >= box[1])) cells.push(c);
    if (!cells.length) return;
    const own = t.own && t.own.get(i) || run(this._ownStep(t, i)), low = C.floor > -Infinity ? C.floor : -Infinity, at = (x, z) => { const y = own(x, z); return y > -Infinity && y < low ? low + CANOPY_SLAB : y; };
    const bands = lidsOf(cells, box, t.ox, t.oz, at);
    if (!bands.length) return;
    bands.own = at;
    // (the tracks beside them, on the ground or on a deck: no side of the opening stands in the way of their trains)
    const G = bands.ground = [], q = bands.box, w = this.G.world;
    for (const c of cells) for (const rd of c.roads) {
      if (rd.tunnel || rd.sub === 'platform' || (rd.cls !== 'rail' && rd.cls !== 'transit')) continue;
      for (let k = 0, p = rd.pts; k + 3 < p.length; k += 2) {
        const ax = p[k] - t.ox, az = p[k + 1] - t.oz, bx = p[k + 2] - t.ox, bz = p[k + 3] - t.oz, l = Math.hypot(bx - ax, bz - az), up = rd.on && rd.on[k >> 1];
        if (l < 0.05 || Math.max(ax, bx) < q[0] - 2 || Math.min(ax, bx) > q[3] + 2 || Math.max(az, bz) < q[2] - 2 || Math.min(az, bz) > q[5] + 2) continue;
        const ya = up ? rd.ey[k >> 1] : w.terrainY(p[k], p[k + 1]), yb = up ? rd.ey[(k >> 1) + 1] : w.terrainY(p[k + 2], p[k + 3]);
        if (ya === ya && yb === yb) G.push({ x: ax, z: az, ux: (bx - ax) / l, uz: (bz - az) / l, l, y0: ya, k: (yb - ya) / l, bed: 0 });
      }
    }
    const D = run(this._cutStep(t, i, { plan: { ways: [] }, bands, shut: [], walls: null, lim: C.lim }));
    if (!D.res.size) return;
    for (const k of D.res.keys()) st.add(k);
    C.res = D.res; C.close = D.close; C.ceil = D.ceil; C.open = bands;
  }
  _lower(t, i, C) {
    t.rev = (t.rev | 0) + 1;
    const seat = t.seat ? t.seat[i] : 0, L = C.lifts, S = C.plain || [];
    for (let q = L.length - 2; q >= 0; q -= 2) {   // (backwards: the first record of a corner holds its height as it came)
      const pos = t.meshes[L[q]].geometry.attributes.position, P = pos.array, ids = L[q + 1];
      for (let j = ids.length - 2; j >= 0; j -= 2) P[ids[j] * 3 + 1] = seat + ids[j + 1];
      pos.needsUpdate = true;
    }
    for (let q = 0; q < S.length; q += 2) {
      const fu = t.meshes[S[q]].geometry.attributes.fuv, F = fu.array, st = S[q + 1];
      for (let j = 0; j < st.length; j += 4) F[st[j] * 3 + 2] = F[st[j + 1] * 3 + 2] = F[st[j + 2] * 3 + 2] = st[j + 3];
      fu.needsUpdate = true;
    }
    C.lifts = null; C.plain = null;
    if (C.slid) this._slide(t, i, -C.slid[0], -C.slid[1]);
  }
  // moves building i of a tile sideways (a shelter that lies over the track of the map: besideTrack in js/roofs.js)
  _slide(t, i, sx, sz) {
    if (t.own) t.own.delete(i);
    if (t.bandsOf) t.bandsOf.delete(i);
    if (!sx && !sz) return;
    for (const m of t.meshes.keys()) {
      const X = this._tris(t, m), pos = t.meshes[m].geometry.attributes.position, P = pos.array, V = new Set();
      for (let u = X.off[i]; u < X.off[i + 1]; u++) for (let e = 0; e < 3; e++) { const f = X.list[u] * 3 + e; V.add(X.I ? X.I[f] : f); }
      if (V.size) { for (const v of V) { P[v * 3] += sx; P[v * 3 + 2] += sz; } pos.needsUpdate = true; }
    }
  }
  // the highest rail under model i (bed: the points of survey in js/openings.js; see _railsAt), NaN where it is not known
  _railY(t, bed, i) {
    const S = bed && bed.length ? this._railsAt(t, bed, i) : null;
    let y = -Infinity;
    if (S) for (let k = 2; k < S.length; k += 3) if (S[k] > y) y = S[k];
    return y > -Infinity ? y : NaN;
  }
  // The rails under a model as [x, z (as in its meshes), height]×n (bed: the points of survey in js/openings.js): the ground the track lies
  // on (with the bed that the game builds under it), or the deck of its bridge; null where nothing is known. A track on
  // its viaduct answers here with its deck (measured, where data/struct knows it), one in its cutting with the ground there: what
  // is opened over tracks takes its heights from this function alone.
  _railsAt(t, bed, i) {
    const w = this.G.world, roof = (t.seat ? t.seat[i] : 0) + t.bld[i * BST + 4], S = new Float32Array(bed.length);
    let n = 0;
    for (let k = 0; k < bed.length; k += 3) {
      const x = bed[k], z = bed[k + 1];
      let g = bed[k + 2] ? railDeck(w, x, z, roof) : NaN;
      if (!(g === g)) g = w.terrainY ? w.terrainY(x, z) : NaN;
      if (!(g === g)) g = this._ground(x, z);
      if (g === g) { S[n++] = x - t.ox; S[n++] = z - t.oz; S[n++] = g; }
    }
    return n ? S.subarray(0, n) : null;
  }
  // THE height that a post, a column or anything else put under a roof stands on: the walking surface where the map has
  // one (a pavement, a platform), else the drawn ground. Whatever is stood under a roof asks here and nowhere else, so
  // that it follows what it stands on (a platform that is raised later answers here).
  _foot(x, z) { const w = this.G.world, y = w.groundY ? w.groundY(x, z) : NaN; return y === y ? y : this._ground(x, z); }
  // no raised track at height y has its middle nearer than TRACK_FREE to (x, z)
  _trackFree(x, z, y) {
    for (const c of this.G.world.cells.values()) if (c.decks.length && x > c.x0 - 30 && x < c.x1 + 30 && z > c.z0 - 30 && z < c.z1 + 30)
      for (const q of c.decks) if (q.rail && q.pts && x > q.x0 - 3 && x < q.x1 + 3 && z > q.z0 - 3 && z < q.z1 + 3) { const O = { d: 0, e: 0, over: 0, end: 0, i: 0, t: 0 }; if (Math.abs(deckAt(q.pts, q.ey, x, z, O) - y) < 3 && O.e < TRACK_FREE) return false; }
    return true;
  }
  // the nearest place no more than DECK_REACH beside (x, z) where a post can stand on the deck of a railway between two heights, clear of its trains → [x, z, height], or null
  _besideDeck(x, z, lo, hi, on) {
    const w = this.G.world, O = { d: 0, e: 0, over: 0, end: 0, i: 0, t: 0 };
    if (!w._nDecks) return null;
    for (let r = 0.5; r <= DECK_REACH; r += 0.5) for (let a = 0; a < 8; a++) {
      const X = x + r * Math.cos(a * Math.PI / 4), Z = z + r * Math.sin(a * Math.PI / 4), D = w._decksAt(X, Z, hi, 0, true), d = D.deck, y = D.top;
      if (!d || !d.rail || !d.pts || !(y > lo) || !on(X, Z)) continue;
      deckAt(d.pts, d.ey, X, Z, O);
      if (O.e > (O.d >= 0 ? d.l : d.r) - 0.15) continue;
      if (this._trackFree(X, Z, y)) return [X, Z, y];
    }
    return null;
  }
  // What stands under building i of a tile (C.roof: the plan of js/roofs.js) as triangles for _line: every post from its
  // foot (_foot) up to the underside of the roof at that place, every column up to the floor over it.
  _frame(t, i, C) {
    const R = C.roof;
    if (!R) return;
    t.rev = (t.rev | 0) + 1;
    const held = !C.plan && this._postsUp(t, i, C, R), mid = C.up || held;      // (it lies over a viaduct, or over a raised platform here and there)
    const n = R.posts.length / 2, foot = new Float32Array(n), top = new Float32Array(n), seat = t.seat ? t.seat[i] : 0, h = t.hm, d = h.data, w = C.w, free = [], down = [];
    // the roof of the model over a place, in the units of the height map: that of its cell, or, where the post stands at the very edge and the
    // cell holds nothing of this model, the lowest one beside it (0: none; without this such a post stood up to the highest roof, out into the air)
    const mine = C.plan ? null : new Set(C.cells), roofAt = (x, z) => {
      const c = Math.floor((x - h.x0) / h.res), r = Math.floor((z - h.z0) / h.res), q = r * h.nx + c;
      if (mine.has(q)) return d[q] & 32767;
      for (let e = 1; e < 3; e++) { let v = 0; for (let j = -e; j <= e; j++) for (let i = -e; i <= e; i++) { const p = q + j * h.nx + i; if (c + i >= 0 && c + i < h.nx && mine.has(p)) { const y = d[p] & 32767; if (y && (!v || y < v)) v = y; } } if (v) return v; }
      return 0;
    };
    for (let k = 0; k < n; k++) {
      const y = this._foot(R.posts[k * 2] + t.ox, R.posts[k * 2 + 1] + t.oz), lx = R.under[k * 2], lz = R.under[k * 2 + 1], x = lx + t.ox - (C.slid ? C.slid[0] : 0), z = lz + t.oz - (C.slid ? C.slid[1] : 0);   // (the height is read under the roof: a post may stand beside it)
      foot[k] = y === y ? y : C.plan ? seat : C.lo;
      let on = NaN;
      if (mid) {      // (a roof over a viaduct: on its deck where there is one, and then in nobody's way below)
        const D = this.G.world._decksAt(lx + t.ox, lz + t.oz, seat + t.bld[i * BST + 4], 0, true), p = this._platformY(lx + t.ox, lz + t.oz, seat + t.bld[i * BST + 4]);
        if (p > foot[k]) on = p; else if (D.deck && (C.up || (D.deck.rail && this._trackFree(lx + t.ox, lz + t.oz, D.top))) && D.top > foot[k] + (C.up ? 0 : POST_UP)) on = D.top;
      }
      if (C.plan) { const c = Math.floor((lx - w.x0) / w.res), r = Math.floor((lz - w.z0) / w.res), l = c >= 0 && r >= 0 && c < w.nx && r < w.nz ? C.plan.lab[r * w.nx + c] : 0; top[k] = l > 0 ? C.plan.ways[l - 1].y0 : foot[k]; }
      else { const v = roofAt(x, z); const e = v && v <= C.lim ? seat + (v - 1) / 10 : NaN; top[k] = Math.max(e === e ? Math.min(C.y0, e - CANOPY_THIN, Math.max(C.hi + CANOPY_LEAST, e - CANOPY_SLAB)) : C.y0, C.floor > -Infinity ? C.floor : -Infinity); }
      if (C.open) for (const b of C.open) {      // (under a walkway that runs through the roof: up to its underside)
        const s = (lx - b.x) * b.ux + (lz - b.z) * b.uz, e = (lx - b.x) * b.uz - (lz - b.z) * b.ux;
        if (s > -0.3 && s < b.l + 0.3 && e > b.a - 0.3 && e < b.b + 0.3) top[k] = Math.min(top[k], Math.max(foot[k], b.y0 + b.k * s));
      }
      if (C.plan && top[k] > foot[k] + POST_UP) {      // (a column of a storey: on the platform or the deck of a railway that lies there, not through it down to the street)
        const p = this._platformY(lx + t.ox, lz + t.oz, top[k] - POST_UP), D = p === p ? null : this.G.world._decksAt(lx + t.ox, lz + t.oz, top[k] - POST_UP, 0, true), y = D ? D.deck && D.deck.rail && this._trackFree(lx + t.ox, lz + t.oz, D.top) ? D.top : NaN : p;
        if (y > foot[k] + POST_UP) on = y;
      }
      if (on === on) { foot[k] = on; R.posts[k * 2] = lx; R.posts[k * 2 + 1] = lz; }      // (up there it stands under the roof itself, not where the street below would leave room)
      else {      // (one that would stand on the street beside a viaduct and rise over it: on the edge of the deck, if the roof reaches there and no train is in its way)
        const e = !C.plan && !C.slid && top[k] > foot[k] + POST_UP + 1.5 ? this._besideDeck(lx + t.ox, lz + t.oz, foot[k] + POST_UP, top[k] - 1.5, (x, z) => roofAt(x, z) > 0) : null;
        if (e) { foot[k] = e[2]; R.posts[k * 2] = e[0] - t.ox; R.posts[k * 2 + 1] = e[1] - t.oz; } else down.push(k);
      }
    }
    if (C.plan && (C.head !== undefined || down.length < n)) {      // (what stands up there is in nobody's way below)
      if (C.head === undefined) C.head = C.lines.length - R.lines.length;
      for (const k of down) if (k < R.lines.length / 4) free.push(...R.lines.subarray(k * 4, k * 4 + 4));
      const L = new Float32Array(C.head + free.length); L.set(C.lines.subarray(0, C.head)); L.set(free, C.head); C.lines = L;
    } else if (mid || C.wasUp || down.length < n) {      // (one that would go down to the street from a roof that others hold up there: left out)
      C.wasUp = true;
      const low = new Set(down);
      for (const k of down) {
        let held = false;
        for (let j = 0; j < n && !held; j++) if (!low.has(j)) { const x = R.under[j * 2] - R.under[k * 2], z = R.under[j * 2 + 1] - R.under[k * 2 + 1]; held = x * x + z * z < 8 * 8; }
        if (held) foot[k] = top[k]; else if (k < R.lines.length / 4) free.push(...R.lines.subarray(k * 4, k * 4 + 4));
      }
      C.lines = new Float32Array(free);
    }
    R.foot = foot; R.top = top;
    R.geo = roofFrame(R, foot, top, C.plan ? [t.skc[i * 3], t.skc[i * 3 + 1], t.skc[i * 3 + 2]] : ROOF_POST, facadeSpec().plain, C.plan && C.bed ? this._railY(t, C.bed, i) : NaN);
  }
  // A roof over the raised platforms of a viaduct: its posts stand on those platforms, in a row down the middle, or nearer to the back of one where trains
  // stop on one side only. What js/roofs.js has planned from the ground stays only where no platform is within reach.
  _postsUp(t, i, C, R) {
    const S = R.plan0 || (R.plan0 = { posts: Float64Array.from(R.posts), under: Float64Array.from(R.under), beams: Float64Array.from(R.beams), lines: R.lines });
    const B = t.bld, o = i * BST, posts = [], under = [], beams = [], mine = new Set(C.cells), h = t.hm, taken = [];
    const on = (x, z) => mine.has(Math.floor((z + t.oz - h.z0) / h.res) * h.nx + Math.floor((x + t.ox - h.x0) / h.res));
    for (const p of this._halls(B[o], B[o + 1], B[o + 2], B[o + 3])) {
      const dx = p.bx - p.ax, dz = p.bz - p.az, l = Math.hypot(dx, dz) || 1, ux = dx / l, uz = dz / l, m = Math.max(1, Math.round(l / 7.5));
      if (p.hw < 0.8 || Math.max(p.ya, p.yb) + p.H + 1.8 > (t.seat ? t.seat[i] : 0) + B[o + 4]) continue;
      for (let k = 0; k < m; k++) for (const e of p.back ? [p.back * p.hw * 0.48] : p.hw > 4.25 ? [-p.hw * 0.4, p.hw * 0.4] : [0]) {
        const s = l * (k + 0.5) / m, x = p.ax - t.ox + ux * s + uz * e, z = p.az - t.oz + uz * s - ux * e;
        if (!on(x, z) || taken.some((q) => Math.abs(q[0] - x) < 3.5 && Math.abs(q[1] - z) < 3.5)) continue;
        let a = 0, b = 0;      // the beam across: as far as the roof reaches, no farther than over the platform
        while (a < p.hw + e && on(x - uz * (a + 0.4), z + ux * (a + 0.4))) a += 0.4;
        while (b < p.hw - e && on(x + uz * (b + 0.4), z - ux * (b + 0.4))) b += 0.4;
        taken.push([x, z]);
        beams.push(x - uz * a, z + ux * a, x + uz * b, z - ux * b, posts.length / 2, 1);
        posts.push(x, z); under.push(x, z);
      }
    }
    if (!taken.length) { R.posts = Float64Array.from(S.posts); R.under = Float64Array.from(S.under); R.beams = Float64Array.from(S.beams); R.lines = S.lines; return false; }
    const lines = [], add = [];
    const first = posts.length / 2, map = new Map();
    for (let k = 0; k < S.posts.length / 2; k++) {
      const x = S.under[k * 2], z = S.under[k * 2 + 1];
      if (taken.some((q) => (q[0] - x) * (q[0] - x) + (q[1] - z) * (q[1] - z) < 11 * 11)) continue;
      map.set(k, posts.length / 2); add.push(k); posts.push(S.posts[k * 2], S.posts[k * 2 + 1]); under.push(x, z);
    }
    for (let k = 0; k < S.beams.length; k += 6) { const a = S.beams[k + 4], n = S.beams[k + 5]; let ok = true; for (let q = a; q < a + n; q++) ok = ok && map.has(q); if (ok) beams.push(S.beams[k], S.beams[k + 1], S.beams[k + 2], S.beams[k + 3], map.get(a), n); }
    lines.length = first * 4; lines.fill(0);
    for (const k of add) lines.push(...S.lines.subarray(k * 4, k * 4 + 4));
    R.posts = Float64Array.from(posts); R.under = Float64Array.from(under); R.beams = Float64Array.from(beams); R.lines = Float32Array.from(lines);
    return true;
  }
  // Cuts the ways through building i of a tile: whatever of its triangles lies inside a way (C.plan) and below its
  // clearance height is taken away. Works on the triangles as they came; the result (C.res: per mesh the triangles of
  // the building as they are now, and the new corners as mixtures of three old ones, so that photo coordinates and the
  // other attributes fit) goes into the meshes in _compile. What is over a way gets a ceiling (C.ceil: polygon, way),
  // what stands beside it a wall (C.close: [ax, az, bx, bz, bottom, top]×n), see _line.
  _cut(t, i, C) { this._cutDone(t, C, run(this._cutStep(t, i, C))); }
  _cutDone(t, C, D) {
    const st = t.stale || (t.stale = new Set());
    if (C.res) for (const k of C.res.keys()) st.add(k);
    for (const k of D.res.keys()) st.add(k);
    Object.assign(C, D); C.rev = (C.rev | 0) + 1; t.rev = (t.rev | 0) + 1;
  }
  // the doors of a storey (js/deckcut.js doorsAt) only where the way is about at its height: one that runs lower passes under its outer wall
  _doors(C) {
    const all = C.bands.all || C.bands, w = C.w;
    if (!w || !C.plan.lab || !all.some((b) => b.door)) return;
    const floor = (x, z) => { const c = Math.floor((x - w.x0) / w.res), r = Math.floor((z - w.z0) / w.res), q = c >= 0 && r >= 0 && c < w.nx && r < w.nz ? C.plan.lab[r * w.nx + c] : 0; return q > 0 ? C.plan.ways[q - 1].y0 : Infinity; };
    const keep = [];
    for (const b of all) {
      if (!b.door) { keep.push(b); continue; }
      const y = Math.min(floor(b.x, b.z), floor(b.x + b.ux * b.l, b.z + b.uz * b.l)), up = y - b.y0 - Math.min(0, b.k * b.l);
      if (!(b.y0 + b.bed + b.k * b.l / 2 > y - DOOR_LOW)) continue;
      if (up <= 0) { keep.push(b); continue; }
      const q = b.box, d = { ...b, y0: b.y0 + up, h: b.h - up, bed: b.bed - up, box: [q[0], q[1] + up, q[2], q[3], q[4], q[5]] };      // (nothing of it hangs under the storey, into the way of the trains)
      keep.push(d);
    }
    for (const k of ['box', 'own', 'cells', 'steps', 'ground']) keep[k] = all[k];
    keep.all = all; C.bands = keep;
  }
  *_cutStep(t, i, C) {
    if (C.bands) { this._doors(C); for (const b of C.bands) b.hit = false; }
    const ways = C.plan.ways, halls = ways.some((W) => W.hall), seat = t.seat ? t.seat[i] : 0, res = new Map(), ceil = [], lids = [], NONE = [];
    let top = -Infinity, x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity;
    for (const W of ways) { const b = W.box; if (W.y0 > top) top = W.y0; if (b[0] < x0) x0 = b[0]; if (b[1] < z0) z0 = b[1]; if (b[2] > x1) x1 = b[2]; if (b[3] > z1) z1 = b[3]; }
    // a corner: its place, and its share of the first two corners of the triangle it lies in
    const mix = (p, q, f) => ({ x: p.x + (q.x - p.x) * f, y: p.y + (q.y - p.y) * f, z: p.z + (q.z - p.z) * f, a: p.a + (q.a - p.a) * f, b: p.b + (q.b - p.b) * f });
    for (let k = 0; k < t.meshes.length; k++) {
      const X = yield* this._trisStep(t, k), P = t.meshes[k].geometry.attributes.position.array, tris = [], fresh = [];
      let cut = false;
      for (let u = X.off[i]; u < X.off[i + 1]; u++) {
        if (!(u & 7) && due()) yield;
        const f = X.list[u] * 3, ia = X.I ? X.I[f] : f, ib = X.I ? X.I[f + 1] : f + 1, ic = X.I ? X.I[f + 2] : f + 2;
        const ax = P[ia * 3], ay = P[ia * 3 + 1], az = P[ia * 3 + 2], bx = P[ib * 3], by = P[ib * 3 + 1], bz = P[ib * 3 + 2], cx = P[ic * 3], cy = P[ic * 3 + 1], cz = P[ic * 3 + 2];
        const y1 = Math.min(ay, by, cy), y2 = Math.max(ay, by, cy), hits = C.bands && near(C.bands, Math.min(ax, bx, cx), y1, Math.min(az, bz, cz), Math.max(ax, bx, cx), y2, Math.max(az, bz, cz));
        if (!hits && !ways.length) { tris.push(ia, ib, ic); continue; }
        const nx = (by - ay) * (cz - az) - (bz - az) * (cy - ay), ny = (bz - az) * (cx - ax) - (bx - ax) * (cz - az), nz = (bx - ax) * (cy - ay) - (by - ay) * (cx - ax);
        const nh = Math.sqrt(nx * nx + nz * nz), nl = Math.sqrt(nh * nh + ny * ny), wall = Math.abs(ny) <= nl * 0.35;
        let parts = null;
        if (wall && ny > nl * 0.02 && y2 > y1 && halls) {      // (a steep piece of the roof is a wall below, but a hall has its floor and ceiling under it, too)
          const poly = [{ x: ax, y: ay, z: az, a: 1, b: 0 }, { x: bx, y: by, z: bz, a: 0, b: 1 }, { x: cx, y: cy, z: cz, a: 0, b: 0 }];
          for (let q = 0; q < ways.length; q++) if (ways[q].hall && y1 >= ways[q].y0) split(ways[q], poly, (s) => ceil.push(s, q), null, mix);
        }
        if (nl > 1e-9 && Math.max(ax, bx, cx) > x0 && Math.min(ax, bx, cx) < x1 && Math.max(az, bz, cz) > z0 && Math.min(az, bz, cz) < z1 && (y1 < top || (!wall && ny > 0))) {
          const poly = [{ x: ax, y: ay, z: az, a: 1, b: 0 }, { x: bx, y: by, z: bz, a: 0, b: 1 }, { x: cx, y: cy, z: cz, a: 0, b: 0 }];
          if (wall) {
            const mx = (ax + bx + cx) / 3, mz = (az + bz + cz) / 3, line = this._wallAt(C, nx / nh, nz / nh, mx, mz), ux = line ? line.nx : nx / nh, uz = line ? line.nz : nz / nh;
            const at = (p) => p.z * ux - p.x * uz, s0 = Math.min(at(poly[0]), at(poly[1]), at(poly[2])), s1 = Math.max(at(poly[0]), at(poly[1]), at(poly[2]));
            let rest = poly;
            for (const [from, to, q] of line ? line.cuts : cutsOf(C, ux, uz, mx * ux + mz * uz)) {
              const y0 = ways[q].y0;
              if (to <= s0 + 0.005 || from >= s1 - 0.005 || y1 >= y0) continue;
              if (!parts) parts = [];
              if (from > s0) parts.push(clip(rest, (p) => from - at(p), mix));
              if (y2 > y0) parts.push(clip(clip(clip(rest, (p) => at(p) - from, mix), (p) => to - at(p), mix), (p) => p.y - y0, mix));
              rest = clip(rest, (p) => at(p) - to, mix);
            }
            if (parts) parts.push(rest);
          } else {
            let left = [poly], hit = false;
            for (let q = 0; q < ways.length; q++) {
              const W = ways[q], y0 = W.y0;
              if (y1 >= y0) { if (ny > 0) for (const p of left) split(W, p, (s) => ceil.push(s, q), null, mix); continue; }
              if (ny < 0 && y2 <= W.lo + 0.02) continue;   // its floor, in the ground
              let some = false;
              for (const p of left) if (split(W, p, () => {}, null, mix)) some = true;
              if (!some) continue;
              const next = [];
              for (const p of left) split(W, p, (s) => { const o = y2 > y0 ? clip(s, (v) => v.y - y0, mix) : NONE; if (o.length > 2) { (parts || (parts = [])).push(o); if (ny > 0) ceil.push(o, q); }
                if (W.rail && ny > 0 && y1 < y0) { const u = y2 > y0 ? clip(s, (v) => y0 - v.y, mix) : s; if (u.length > 2) lids.push(u, q); }   // (a roof over tracks that is lower than a train: raised to the clearance, in _line)
              }, (s) => next.push(s), mix);
              left = next; hit = true;
            }
            if (hit) parts = parts ? parts.concat(left) : left;
          }
        }
        if (hits) {
          let some = false;
          const all = [];
          for (const p of parts || [[{ x: ax, y: ay, z: az, a: 1, b: 0 }, { x: bx, y: by, z: bz, a: 0, b: 1 }, { x: cx, y: cy, z: cz, a: 0, b: 0 }]]) if (p.length > 2) { if (cutBands(C.bands, p, all, mix)) some = true; else all.push(p); }
          if (some) parts = all;
        }
        if (!parts) { tris.push(ia, ib, ic); continue; }
        cut = true;
        for (const poly of parts) {
          if (poly.length < 3) continue;
          let s = 0;   // (nothing of slivers)
          for (let j = 1; j + 1 < poly.length; j++) { const e = poly[0], g = poly[j], o = poly[j + 1]; s += Math.abs((g.y - e.y) * (o.z - e.z) - (g.z - e.z) * (o.y - e.y)) + Math.abs((g.z - e.z) * (o.x - e.x) - (g.x - e.x) * (o.z - e.z)) + Math.abs((g.x - e.x) * (o.y - e.y) - (g.y - e.y) * (o.x - e.x)); }
          if (s < 0.002) continue;
          const id = poly.map((p) => { if (p.a > 0.99999) return ia; if (p.b > 0.99999) return ib; if (p.a + p.b < 0.00001) return ic; fresh.push(ia, ib, ic, p.a, p.b); return -fresh.length / 5; });
          for (let j = 1; j + 1 < id.length; j++) tris.push(id[0], id[j], id[j + 1]);
        }
      }
      if (cut) res.set(k, { tris, fresh });
    }
    // the walls along the ways, up to the ceiling or the roof of what stands behind them
    const h = t.hm, d = h.data, shut = C.shut, close = [];
    for (let j = 0; j < shut.length; j += 5) {
      const ax = shut[j], az = shut[j + 1], bx = shut[j + 2], bz = shut[j + 3], W = ways[shut[j + 4]], l = Math.sqrt((bx - ax) * (bx - ax) + (bz - az) * (bz - az)) || 1;
      let v = 0;
      for (let q = 1; q < 6; q += 2) {
        const c = Math.floor((ax + (bx - ax) * q / 6 - (bz - az) / l * h.res * 0.8 + t.ox - h.x0) / h.res), r = Math.floor((az + (bz - az) * q / 6 - (ax - bx) / l * h.res * 0.8 + t.oz - h.z0) / h.res);
        if (c >= 0 && r >= 0 && c < h.nx && r < h.nz) { const o = d[r * h.nx + c] & 32767; if (o > v && o <= C.lim) v = o; }
      }
      const y = v ? Math.min(W.y0, seat + (v - 1) / 10) : W.y0;
      if (y > W.lo) { if (C.bands) wallBeside(C.bands, ax, az, bx, bz, W.lo - LINER_DEEP, y, close); else close.push(ax, az, bx, bz, W.lo - LINER_DEEP, y); }
    }
    // a storey in which people walk is a hall: its floor, its ceiling and the inside of its walls (flat: [piece of the roof seen from above, 0 the underside of the storey, 1 the floor, 2 the ceiling, its height]×n),
    // no higher than the roof of the model at the place
    const flat = [];
    if (halls) {
      const roof = (x, z) => { const c = Math.floor((x + t.ox - h.x0) / h.res), r = Math.floor((z + t.oz - h.z0) / h.res), o = c >= 0 && r >= 0 && c < h.nx && r < h.nz ? d[r * h.nx + c] & 32767 : 0; return o && o <= C.lim ? seat + (o - 1) / 10 - 0.35 : Infinity; };
      for (let j = 0; j < ceil.length; j += 2) {
        const W = ways[ceil[j + 1]];
        if (!W.hall) continue;
        let y = W.hall;
        for (const p of ceil[j]) if (p.y - 0.35 < y) y = p.y - 0.35;
        if (!(y > W.y0 + HALL_LEAST)) { flat.push(ceil[j], 0, W.y0); continue; }
        flat.push(ceil[j], 2, y);
        for (const p of stepsOut(C.steps, ceil[j], W.y0, mix)) flat.push(p, 0, W.y0, p, 1, W.y0 + HALL_FLOOR);
      }
      for (const L of C.walls ? C.walls.values() : []) for (const w of L) for (const [from, to, q] of w.cuts) {
        const W = ways[q], a = Math.max(from, w.s0), b = Math.min(to, w.s1), p = w.p - 0.06, n = Math.ceil((b - a) / 3);
        if (!W || !W.hall || !(b - a > 0.05)) continue;
        const at = (s) => Math.min(W.hall, roof(w.nx * (w.p - h.res * 0.8) - w.nz * s, w.nz * (w.p - h.res * 0.8) + w.nx * s));
        for (let k = 0, e; k < n; k = e) {
          const y = at(a + (b - a) * (k + 0.5) / n);
          for (e = k + 1; e < n && Math.abs(at(a + (b - a) * (e + 0.5) / n) - y) < 0.15;) e++;
          if (!(y > W.y0 + HALL_LEAST)) continue;
          const s0 = a + (b - a) * k / n, s1 = a + (b - a) * e / n, S = [w.nx * p - w.nz * s1, w.nz * p + w.nx * s1, w.nx * p - w.nz * s0, w.nz * p + w.nx * s0];
          if (C.bands) wallBeside(C.bands, ...S, W.y0, y, close); else close.push(...S, W.y0, y);
        }
      }
    }
    if (C.bands) { const D = yield* this._liningStep(t, i, C.bands, C); for (let k = 0; k < D.close.length; k++) close.push(D.close[k]); for (let k = 0; k < D.ceil.length; k++) ceil.push(D.ceil[k]); }
    return { res, ceil, lids, close, flat };
  }
  // the meshes of a tile whose cuts have changed (t.stale) again: the corners as they came, the new ones, and in place of
  // the triangles of the buildings that are cut those that _cut has left (the old buffers are released)
  _compile(t) { if (t.stale) this._compileDone(t, run(this._compileStep(t))); }
  _compileDone(t, D) {
    for (let j = 0; j < D.length; j += 3) {
      const mesh = t.meshes[D[j]], geo = mesh.geometry, g2 = D[j + 1];
      g2.boundingBox = geo.boundingBox; g2.boundingSphere = geo.boundingSphere;
      g2.setDrawRange(geo.drawRange.start, geo.drawRange.count);   // (room for foundation walls at the start of a plain mesh, see _skirt)
      geo.dispose(); mesh.geometry = g2; t.bids[D[j]] = D[j + 2];
    }
    t.stale = null;
  }
  // Both, the meshes and the inside of the ways through them (_line), in steps: what is on screen changes in one go when all is ready (when
  // something that they are made from changes meanwhile, t.rev, it begins again). → false: not ready yet
  _finish(t, until) {
    if (!t.fin || t.fin.rev !== (t.rev | 0)) t.fin = { rev: t.rev | 0, g: this._finishStep(t) };
    for (;;) { begin(); const r = t.fin.g.next(); if (r.done) { t.fin = null; if (r.value[0]) this._compileDone(t, r.value[0]); this._lineDone(t, r.value[1]); return true; } if (performance.now() > until) return false; }
  }
  *_finishStep(t) { return [t.stale ? yield* this._compileStep(t) : null, yield* this._lineStep(t)]; }
  *_compileStep(t) {
    const out = [];
    for (const k of [...t.stale]) {
      if (due()) yield;
      const geo = t.meshes[k].geometry, X = this._tris(t, k), n0 = X.bid.length, nb = t.bld.length / BST, R = [], gone = new Uint8Array(nb);
      let nNew = 0, nIdx = (X.I ? X.I.length : n0);
      if (t.cut) for (const [i, C] of t.cut) { const r = C.res && C.res.get(k); if (r) { R.push(i, r); gone[i] = 1; nNew += r.fresh.length / 5; nIdx += r.tris.length - (X.off[i + 1] - X.off[i]) * 3; } }
      const n = n0 + nNew, g2 = new THREE.BufferGeometry(), bid = new Uint16Array(n);
      for (const name in geo.attributes) {
        const a = geo.attributes[name], A = a.array, m = a.itemSize, N = new A.constructor(n * m), int = !(A instanceof Float32Array);
        if (due()) yield;
        N.set(A.subarray(0, n0 * m));
        for (let j = 1, to = n0 * m; j < R.length; j += 2) for (let F = R[j].fresh, u = 0; u < F.length; u += 5) {
          if (!(u % 1280) && due()) yield;
          const va = F[u] * m, vb = F[u + 1] * m, vc = F[u + 2] * m, wa = F[u + 3], wb = F[u + 4], wc = 1 - wa - wb;
          for (let c = 0; c < m; c++) { const v = A[va + c] * wa + A[vb + c] * wb + A[vc + c] * wc; N[to++] = int ? Math.round(v) : v; }
        }
        g2.setAttribute(name, new THREE.BufferAttribute(N, m, a.normalized));
      }
      bid.set(X.bid);
      if (R.length || X.I) {
        const I = new (n > 65535 ? Uint32Array : Uint16Array)(nIdx);
        let q = 0, v = n0;
        for (let f = 0, e = X.I ? X.I.length : n0; f < e; f += 3) {
          if (!(f % 24576) && due()) yield;
          const a = X.I ? X.I[f] : f, b = X.bid[a];
          if (b < nb && gone[b]) continue;
          I[q++] = a; I[q++] = X.I ? X.I[f + 1] : f + 1; I[q++] = X.I ? X.I[f + 2] : f + 2;
        }
        for (let j = 0; j < R.length; j += 2) {
          const T = R[j + 1].tris, c = R[j + 1].fresh.length / 5;
          for (let u = 0; u < T.length; u++) I[q++] = T[u] >= 0 ? T[u] : v - 1 - T[u];
          bid.fill(R[j], v, v + c); v += c;
        }
        g2.setIndex(new THREE.BufferAttribute(I, 1));
      }
      out.push(k, g2, bid);
    }
    return out;
  }
  // The inside of the ways cut through the buildings of a tile (the models are hollow shells): a ceiling at the clearance
  // height under all roofs over them, and the walls that close the models again beside them, plain and in the colour of the
  // foundation walls (what is really there is not in the data).
  _line(t) { this._lineDone(t, run(this._lineStep(t))); }
  _lineDone(t, mesh) {
    if (t.liner) { t.liner.geometry.dispose(); if (t.liner.parent) t.liner.parent.remove(t.liner); t.liner = null; }
    if (mesh && t.group) { t.group.add(mesh); t.liner = mesh; }
  }
  *_lineStep(t) {
    if (!t.cut || !t.group) return null;
    let n = 0;
    for (const [i, C] of t.cut) {
      if (C.close) { n += C.close.length; for (let j = 0; j < C.ceil.length; j += 2) n += (C.ceil[j].length - 2) * 3; for (let j = 0, F = C.flat || []; j < F.length; j += 3) n += (F[j].length - 2) * 3; }
      if (C.roof && C.roof.geo) n += C.roof.geo.pos.length / 3;   // (posts and columns: js/roofs.js)
      C.lid = C.lids && C.lids.length ? lidSlab(C.lids, C.plan.ways, CANOPY_SLAB, [t.skc[i * 3], t.skc[i * 3 + 1], t.skc[i * 3 + 2]], facadeSpec().soffit, facadeSpec().plain) : null;   // (roofs over tracks raised over the trains)
      if (C.lid) n += C.lid.pos.length / 3;
    }
    if (!n) return null;
    if (due()) yield;
    const pos = new Float32Array(n * 3), nrm = new Int8Array(n * 3), rgb = new Uint8Array(n * 3), fuv = new Float32Array(n * 3), soffit = facadeSpec().soffit, PP = facadeSpec().plain;
    let v = 0;
    const put = (x, y, z, nx, ny, nz, r, g, b, fu, fv) => {
      const o = v++ * 3;
      pos[o] = x; pos[o + 1] = y; pos[o + 2] = z; nrm[o] = nx; nrm[o + 1] = ny; nrm[o + 2] = nz; rgb[o] = r; rgb[o + 1] = g; rgb[o + 2] = b; fuv[o] = fu / PP; fuv[o + 1] = fv / PP; fuv[o + 2] = -1;
    };
    const seen = new Set();
    for (const [i, C] of t.cut) {
      if (!C.close) continue;
      const v0 = v;
      for (let j = 0; j < C.ceil.length; j += 2) {
        if (!(j & 31) && due()) yield;
        const u = C.ceil[j + 1];
        if (u >= 0 && C.plan.ways[u].hall) continue;      // (C.flat)
        const p = u < 0 ? C.ceil[j] : grown(C.ceil[j], 0.012), y = u < 0 ? -1 - u : C.plan.ways[u].y0;      // (negative: a height by itself)
        for (let q = 1; q + 1 < p.length; q++) for (const e of [p[0], p[q + 1], p[q]]) put(e.x, y, e.z, 0, -127, 0, soffit[0], soffit[1], soffit[2], e.x, e.z);
      }
      for (let j = 0, F = C.flat || []; j < F.length; j += 3) {      // (its pieces as those of C.ceil)
        if (!(j % 48) && due()) yield;
        const p = grown(F[j], 0.012), up = F[j + 1] === 1, y = F[j + 2], c = up ? HALL_PAVE : F[j + 1] ? HALL_CEIL : soffit;
        for (let q = 1; q + 1 < p.length; q++) for (const e of up ? [p[0], p[q], p[q + 1]] : [p[0], p[q + 1], p[q]]) put(e.x, y, e.z, 0, up ? 127 : -127, 0, c[0], c[1], c[2], e.x, e.z);
      }
      const r = t.skc[i * 3], g = t.skc[i * 3 + 1], b = t.skc[i * 3 + 2];
      for (let j = 0, S = C.close; j < S.length; j += 6) {
        if (!(j % 96) && due()) yield;
        if (C.bands) { const q = Math.round(S[j] * 50) + '|' + Math.round(S[j + 1] * 50) + '|' + Math.round(S[j + 2] * 50) + '|' + Math.round(S[j + 3] * 50) + '|' + Math.round(S[j + 4] * 2) + '|' + Math.round(S[j + 5] * 2); if (seen.has(q)) continue; seen.add(q); }      // (two models that overlap line the same room)
        const ax = S[j], az = S[j + 1], bx = S[j + 2], bz = S[j + 3], lo = S[j + 4], hi = S[j + 5], l = Math.sqrt((bx - ax) * (bx - ax) + (bz - az) * (bz - az)) || 1;
        const nx = Math.round((bz - az) / l * 127), nz = Math.round((ax - bx) / l * 127);
        for (let q = 0; q < 6; q++) {   // (b, bottom) (a, bottom) (a, top) · (b, bottom) (a, top) (b, top)
          const atA = q === 1 || q === 2 || q === 4, y = q === 2 || q >= 4 ? hi : lo;
          put(atA ? ax : bx, y, atA ? az : bz, nx, 0, nz, r, g, b, atA ? 0 : l, y);
        }
      }
      C.nv = v - v0;      // (its corners in this mesh: for .github/dev-tools)
    }
    for (const C of t.cut.values()) for (const g of [C.roof && C.roof.geo, C.lid]) if (g) { pos.set(g.pos, v * 3); nrm.set(g.nrm, v * 3); rgb.set(g.rgb, v * 3); fuv.set(g.fuv, v * 3); v += g.pos.length / 3; }
    if (due()) yield;
    const all = (a) => (v < n ? a.slice(0, v * 3) : a);
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(all(pos), 3));
    geo.setAttribute('normal', new THREE.BufferAttribute(all(nrm), 3, true));
    geo.setAttribute('color', new THREE.BufferAttribute(all(rgb), 3, true));
    geo.setAttribute('fuv', new THREE.BufferAttribute(all(fuv), 3));
    geo.computeBoundingSphere();
    const mesh = new THREE.Mesh(geo, buildingMaterial());
    mesh.matrixAutoUpdate = false; mesh.receiveShadow = !!(CONFIG.q && CONFIG.q.shadow);
    return mesh;
  }
}
// World height up to which a model is opened below: roof = the underside of its roof there, gHi = the highest ground under what
// is opened. A roof that is opened as a whole and is no higher above that ground than a platform shed keeps its own height
// (own); anything else is opened CANOPY_CLEAR above the ground, and never less than CANOPY_LEAST.
function clearance(roof, gHi, own) { return Math.max(gHi + CANOPY_LEAST, own ? roof : Math.min(roof, gHi + CANOPY_CLEAR)); }
// How far a model leaves its true elevation. X: drawn ground − real ground line of the wall at the n points measured
// along its outline, F: walking surface − real ground line at the m of them at its street fronts (both sorted). See
// SEAT_SINK.
function seatShift(X, n, F, m) {
  let e = Math.min(Math.max(0, quantile(X, n, 0.25) - SEAT_SINK), quantile(X, n, 0.75) + SEAT_RISE);
  if (m >= 2) {
    let lo = quantile(F, m, 0.75) - SEAT_SILL, hi = quantile(F, m, 0.25) + SEAT_SILL;
    if (lo > hi) lo = hi = (lo + hi) / 2;
    const f = e < lo ? lo : e > hi ? hi : e;
    if (Math.abs(f - e) <= SEAT_FRONT) e = f;
  }
  return e;
}
function quantile(S, n, q) {   // of the first n values of a sorted array
  const p = (n - 1) * q, i = Math.floor(p), j = i + 1 < n ? i + 1 : i;
  return S[i] + (S[j] - S[i]) * (p - i);
}
function setBoxY(geo, y0, y1) {
  const b = geo.boundingBox;
  if (!b || !(y0 <= y1)) return;
  b.min.y = y0; b.max.y = y1; b.getBoundingSphere(geo.boundingSphere);
}
let PLAIN_P = 0;   // repeat of the plain wall texture (js/meshers.js)
function dirOf(url) { return url.slice(0, url.lastIndexOf('/') + 1); }
const closeImages = (g) => { if (g.image) g.image.close(); if (g.strips) for (const b of g.strips) b.close(); };
// The next step of a photo that came in strips: room for all of it, then one strip per call, the smaller editions with the last one.
// → false: it is complete
function fillStrip(r, tex) {
  const u = tex.userData;
  if (u.row === undefined) { u.row = 0; r.initTexture(tex); tex.generateMipmaps = false; return true; }
  const b = u.strips.shift(), more = u.strips.length > 0;
  if (!more) { tex.generateMipmaps = true; u.strips = null; }
  try { r.copyTextureToTexture({ x: 0, y: u.row }, { image: b }, tex); } catch (e) { /* this strip stays dark; the tile must not hang on it */ }
  u.row += b.height; b.close();
  return more;
}
function disposeTex(tex) {
  tex.onUpdate = null;
  if (tex.userData.rt) { tex.userData.rt.dispose(); return; }
  if (tex.image && tex.image.close) tex.image.close();
  if (tex.userData.strips) for (const b of tex.userData.strips) b.close();
  tex.dispose();
}
function inRing(r, x, z) {
  let inside = false;
  for (let i = 0, n = r.length >> 1, j = n - 1; i < n; j = i++) {
    const zi = r[i * 2 + 1], zj = r[j * 2 + 1];
    if ((zi > z) !== (zj > z) && x < (r[j * 2] - r[i * 2]) * (z - zi) / (zj - zi) + r[i * 2]) inside = !inside;
  }
  return inside;
}
function overlap(r, c, pad) { return !!r && r.x1 + pad >= c.x0 && r.x0 - pad <= c.x1 && r.z1 + pad >= c.z0 && r.z0 - pad <= c.z1; }
