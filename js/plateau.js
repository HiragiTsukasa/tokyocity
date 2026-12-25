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
import { CONFIG } from './config.js?v=6';
import { LON0, LAT0, MX, MZ, lonLatToWorld, worldToLonLat } from './geo.js?v=6';
import { initMeshers, applyHiddenBuildings, buildingMaterial, facadeSpec } from './meshers.js?v=6';
import { stamp, fill, rasterize, planOpening, planMargin, wallCuts, closings, clip, split } from './cutout.js?v=6';
import { roofKind, platformRoof, roofPlan, roofFrame, lidSlab, railZone, platforms, overTracks, grown, besideTrack, waysAlong, ARCADE_MAX_H, ARCADE_WIDE, FAR_REACH, PORTAL_REACH, GIRDER_CLEAR } from './roofs.js?v=6';

const VER = '?v=6';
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
const COVER = 0.35;                    // a generated building is hidden when this share of its footprint is under real roofs
const HS = CONFIG.HEIGHT_SCALE || 1;    // building heights are scaled by this (1 at true scale): height thresholds follow
const OPEN_FRAME_H = 77 * HS;          // m: models at least this tall can count as open frames (lattice towers)
const SOLID_IN = 1.1;                  // m: a point this far inside a footprint on all sides is inside the building
const WALL_MIN_H = 2.2;                // real models lower than this (kerbs, planters) are no obstacle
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
const SEAT_MS = 2.5;                   // of these, for seating buildings again after new ground has been drawn
const SEAT_PAD = 30;                   // m: new ground this near to a building can change how it stands (the streets on it)
const DIP_STEP = 0.5;                  // m: a floor that comes to lie this much deeper under the ground, or less deep, is looked at again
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
// whatever the height (see _passages). The height of the real underside is not in the data: the way through is
// CANOPY_CLEAR high, or lower under a lower roof.
const STATION_M2 = 400;            // m²: a model over this much track bed is a station: all of its railway zone is opened, platforms too
const CANOPY_ROAD_H = 8.4 * HS, CANOPY_SHED_H = 11.6 * HS, CANOPY_MAX_H = 32 * HS, CANOPY_SLAB = 0.45, CANOPY_CLEAR = 4.6, CANOPY_LEAST = 2.4, CANOPY_PART_M2 = 60, CANOPY_THIN = 0.15;   // (CANOPY_THIN: m, a roof stays at least this thick, and no post reaches higher, also where the ground beside it is so high that CANOPY_LEAST would ask for more: stations in a cutting)
const CANOPY_LONG = 6, CANOPY_LONG_W = 2.2;   // m: a street of at least twice this width that runs this far lengthwise under a model
const CANOPY_CUT_H = 48 * HS, CANOPY_CUT_RUN = 2.25;   // (CANOPY_CUT_RUN: the end of a street reaching less than this into a model is no way through)
const CANOPY_SIDE = 5;                 // m: a way takes in what belongs to the street this far beside its carriageway or the tracks
const CUT_RES = 0.95, CUT_CELLS = 120000;   // cells of a way: at most this large (m), and at most so many over one model
const UNDER_DECK = 4;                  // m: a model whose roof is no more than this above the rails of a viaduct stands under it, not over it
const ROOF_POST = [205, 208, 206];     // the paint of the steel posts under a roof
const LINER_DEEP = 0.6;                // m: the walls along a way through a building begin this far under the lowest ground of the way
const STREET = 1, TRACKS = 2, CARRIAGE = 4, FOOTWAY = 8, TRACKBED = 16, HOUSE = 32, MAPPED = 64;   // what the map has in a cell (see _survey)
const ALL = 65535;
const LOADING = 1, PREPARING = 2, SHOWN = 3;
const resolveQuery = (code) => '{area(code:' + JSON.stringify(code) + '){datasets(input:{includeTypes:["bldg"]}){items{url format ... on PlateauDatasetItem{lod texture}}}}}';
const now = () => performance.now() / 1000;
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

// the level of the rails on the deck that carries a track at a place (not the street or footbridge that crosses above it), NaN where there is none
function railDeck(w, x, z) {
  if (w._decksAt) for (let n = 0, y; n < 4; n++) {
    const D = w._decksAt(x, z, y, 0, true);
    if (!D.deck) break;
    if (D.deck.rail) return D.top;
    y = D.top - 1;
  }
  return NaN;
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
    this.worker = null; this.enabled = opts.enabled !== false; this.ready = false;
    this.attribution = '国土交通省 PLATEAU'; this.resolver = null;
    this._lx = Infinity; this._lz = Infinity; this._lt = -1; this._want = []; this._dirty = true;
    this._px = 0; this._pz = 0;
    this._queue = [];                 // finished worker results waiting to be put on screen (one step per frame)
    this._shown = [];                 // tiles on screen
    this._cellDirty = new Set();      // map cells whose generated buildings must be re-checked against the real ones
    this._wallDirty = new Set();      // tiles whose collision walls must be re-derived
    this._seatDirty = new Set();      // tiles with buildings standing on ground that has been drawn anew (see _seat)
    this._gc = null; this._geoid = false;
    this._groundRev = 0;              // counts the changes of the ground and of the elevation data (see _preseat)
    this._applyEnd = 0;               // performance.now() at which this frame's work on arriving tiles ends (see _apply)
    this._setJobs = new Map(); this._restarts = 0; this._hooked = false; this._propT = 0;
    this._fading = []; this._ft = 0;   // tiles dissolving in
    this._cellRev = 0;                 // counts the map cells that have come in (see _refreshWalls)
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
      G.world.onCellBuilt((cell) => { this._cellRev++; this._cellDirty.add(cell.key); for (const t of this._shown) if (overlap(t.hm, cell, 2)) this._wallDirty.add(t); this._groundChanged(cell); });
      G.world.onCellDisposed((cell) => { this._cellDirty.delete(cell.key); for (const b of cell.buildings || []) if (b.hidden) this.stats.hidden--; });
      if (G.world.setSolid) G.world.setSolid((x, z) => this.solidAt(x, z), (x, z) => this.escape(x, z));
    }
    // better elevation data under buildings that are shown: they are seated again (the ground itself is drawn anew by
    // js/world.js where it changes, which seats them as well)
    if (G.terrain && G.terrain.on && !this._demHooked) {
      this._demHooked = true;
      G.terrain.on('update', (e) => { if (!e.base) { this._groundRev++; this._reseatIn(e, false); } });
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
      ws: CONFIG.WORLD_SCALE, hs: CONFIG.HEIGHT_SCALE, range: true, cacheMB: this.q.cacheMB, maxTex, fac: facadeSpec(), debug: /[?&]pldebug=1/.test(location.search) });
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
    this._apply(t0);
    const t1 = performance.now();
    this._housekeeping(t1);
    const t2 = performance.now(), S = this.stats;
    if (t1 - t0 > S.msApplyMax) S.msApplyMax = t1 - t0;
    if (t2 - t1 > S.msUpkeepMax) S.msUpkeepMax = t2 - t1;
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
        seat: null, how: null, runLo: null, runHi: null, sd: null, sdNow: false, skirt: null, undo: null, y0: null, yg: null };
      this.tiles.set(lf.key, tile);
      this._post(tile, lf, lf.bud);
    }
    this.status.loading = pending; this.status.tiles = this._shown.length;
  }
  // Reduce the photos of a tile on screen to `bud` pixels in all (0 = to almost nothing: the tile is over the texture
  // cap). Each texture is drawn into a smaller render target, which then takes its place.
  _shrink(t, bud) {
    const r = this.G.renderer, k = Math.sqrt(Math.max(bud, 64 * 64 * t.texs.length) / t.texPx);
    if (!r || !(k < 1)) { t.bud = bud; return; }
    if (!this._blit) {
      const mat = new THREE.ShaderMaterial({ uniforms: { map: { value: null } }, depthTest: false, depthWrite: false,
        vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
        fragmentShader: 'uniform sampler2D map; varying vec2 vUv; void main() { gl_FragColor = texture2D(map, vUv); }' });
      const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), mat); quad.frustumCulled = false;
      this._blit = { mat, scene: new THREE.Scene().add(quad), cam: new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1) };
    }
    const B = this._blit, prev = r.getRenderTarget(), S = this.stats;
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
    this.worker.postMessage({ type: 'load', id, url: shape || lf.url, shape: !!shape, plain: lf.set.whole, ox: tile.ox, oz: tile.oz, texBudget });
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
    const drop = () => { if (m.groups) for (const g of m.groups) if (g.image && g.image.close) g.image.close(); };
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
    this._queue.push({ t, m, job, built: null, k: 0 });
  }

  // Put finished tiles on screen in small steps (APPLY_MS per frame, seating included, and at least one step): build
  // the meshes, upload the textures one at a time, work out where the buildings stand, then swap the tile in.
  _apply(t0) {
    this._applyEnd = t0 + APPLY_MS;
    if (this._queue.length) do this._applyStep(this._queue[0]); while (this._queue.length && performance.now() < this._applyEnd);
  }
  _applyStep(p) {
    const t = p.t;
    if (this.tiles.get(t.key) !== t || t.job !== p.job.id) { this._queue.shift(); this._discard(p); return; }
    if (!p.built) { p.built = this._build(t, p.m); return; }
    const B = p.built, r = this.G.renderer;
    if (p.k < B.texs.length) {
      const tex = B.texs[p.k++];
      try { if (r && r.initTexture) r.initTexture(tex); } catch (e) { /* uploaded at first use instead */ }
      return;
    }
    if (!this._preseat(p)) return;   // where its buildings stand: a few milliseconds per call
    this._queue.shift();
    const first = t.state !== SHOWN, S = this.stats, m = p.m;
    if (!first || t.group) { this._clearMeshes(t); S.rebuilt++; }
    t.group = B.group; t.meshes = B.meshes; t.bids = B.bids; t.texs = B.texs; t.texMB = B.texMB; t.texPx = B.texPx; t.tris = m.stats.tris;
    t.bud = p.job.texBudget; t.sharp = p.job.sharp && B.texs.length > 0; t.textured = B.texs.length > 0; t.job = 0;
    t.bld = m.bld; t.segs = m.segs; t.segb = m.segb; t.skc = m.skc; t.hm = m.hm; t.hm.x1 = m.hm.x0 + m.hm.nx * m.hm.res; t.hm.z1 = m.hm.z0 + m.hm.nz * m.hm.res;
    t.skirt = B.skirt; t.seat = null;
    // tall models whose roofs cover little of their outline (see _covers)
    t.tall = null;
    for (let o = 0, B = t.bld; o < B.length; o += BST) {
      if (B[o + 4] >= OPEN_FRAME_H && B[o + 7] < (B[o + 2] - B[o]) * (B[o + 3] - B[o + 1]) * 0.45) (t.tall || (t.tall = [])).push(o);
    }
    if (t.cv && (t.cv.length !== t.bld.length / BST || (t.open && t.open.length !== t.hm.nx * t.hm.nz))) {
      // the tile came back from another edition with other buildings (never seen, but nothing below may rely on it): decide again
      for (let i = 0; i < t.cv.length; i++) if (t.cv[i] >= 2) S.canopies--;
      t.cv = null; t.seen = null; t.open = null; t.foot = null; t.cut = null; t.wi = 0;
      this._wallDirty.add(t);
    }
    t.pre = p.pre;
    this._seat(t, true);   // the new meshes stand on the terrain (see _preseat)
    if (t.cut) this._openAgain(t);   // roofs over streets found before the rebuild
    this.group.add(B.group);
    S.tris += t.tris; S.texMB += t.texMB; S.drawCalls += t.meshes.length; S.bytes += m.stats.bytes;
    if (m.stats.wallLuma) { const H = S.wallLuma || (S.wallLuma = new Array(16).fill(0)); for (let i = 0; i < 16; i++) H[i] += m.stats.wallLuma[i]; }
    S.darkTris = (S.darkTris || 0) + m.stats.darkTris;
    S.msFetch += m.stats.msFetch; S.msDraco += m.stats.msDraco; S.msBuild += m.stats.msBuild;
    if (m.stats.range) S.rangeTiles++;
    if (!first) return;
    // During play the photo meshes dissolve in over the generated buildings, which are hidden when the fade ends
    // (see _show). Behind a loading screen, and for tiles without photos, the swap is immediate.
    const G = this.G;
    if (B.texs.length && !G.paused && !G.noRender && !this._fading.includes(t)) {
      t.fade = 0;
      for (const mesh of t.meshes) { const f = mesh.material.userData.fade; if (f) f.value = 0; else mesh.visible = false; }
      t.fading = true; this._fading.push(t);
    } else if (!this._fading.includes(t)) this._show(t);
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
    this._markCells(t.hm); this._wallDirty.add(t);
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
    for (const g of m.groups) if (g.lum > 0) { const w = g.image.width * g.image.height; lumSum += g.lum * w; lumW += w; }
    const gain = lumW ? Math.max(PHOTO_GAIN_MIN, Math.min(PHOTO_GAIN_MAX, PHOTO_TARGET / (lumSum / lumW))) : 1.5;
    for (const g of m.groups) {
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(g.pos, 3));
      geo.setAttribute('normal', new THREE.BufferAttribute(g.nrm, 3, true));
      geo.setAttribute('uv', new THREE.BufferAttribute(g.uv, 2));
      geo.setIndex(new THREE.BufferAttribute(g.index, 1));
      const img = g.image, tex = new THREE.Texture(img);
      tex.flipY = false; tex.colorSpace = THREE.SRGBColorSpace; tex.generateMipmaps = true;
      tex.minFilter = THREE.LinearMipmapLinearFilter; tex.magFilter = THREE.LinearFilter;
      tex.wrapS = tex.wrapT = g.repeat ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
      tex.anisotropy = an; tex.needsUpdate = true;
      texMB += img.width * img.height * TEX_BYTES / 1048576; texPx += img.width * img.height;
      tex.userData.w = img.width; tex.userData.h = img.height;
      tex.onUpdate = () => { tex.onUpdate = null; if (img.close) img.close(); };   // the decoded bitmap is not needed once it is on the GPU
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
    if (p.built) this._freeMeshes(p.built.meshes);
    else for (const g of p.m.groups) if (g.image && g.image.close) g.image.close();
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
    this._freeMeshes(t.meshes);
    if (t.liner) { t.liner.geometry.dispose(); t.liner = null; }
    if (t.group && t.group.parent) t.group.parent.remove(t.group);
    const S = this.stats; S.tris -= t.tris; S.texMB -= t.texMB; S.drawCalls -= t.meshes.length;
    t.meshes = []; t.bids = []; t.texs = []; t.group = null; t.tris = 0; t.texMB = 0; t.texPx = 0;
    if (t.skirt) { S.skirts -= t.skirt.used; t.skirt = null; }
    t.tix = null; t.stale = null;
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
    t.state = 0; t.hm = null; t.bld = null; t.segs = null; t.segb = null; t.skc = null; t.cv = null; t.seen = null; t.open = null; t.foot = null; t.cut = null; t.wW = null;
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
      if (t.open[Math.floor((z - h.z0) / h.res) * h.nx + Math.floor((x - h.x0) / h.res)]) return true;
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
        const C = cut && cut.get(o / BST), sg = C ? C.lines : t.segs;   // (of a model that has been opened: what still stands)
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
  /** Resolves once the real buildings right around (x,z) are on screen, or after `ms` at the latest. Never rejects. */
  whenSettled(x, z, ms) {
    if (!this.enabled || !this.ready || !this.worker) return Promise.resolve();
    const t0 = performance.now(), limit = ms || this.q.settleMs;
    return new Promise((resolve) => {
      const iv = setInterval(() => {
        if (!this.enabled || !this.worker || performance.now() - t0 > limit || this._settledAt(x, z)) { clearInterval(iv); resolve(); }
      }, 120);
    });
  }
  _settledAt(x, z) {
    const t = now();
    for (const s of this.sets) {
      if (rectDist(x, z, s) > SETTLE_R) continue;
      if (s.state === 3) continue;
      if (s.state !== 2) return false;
      for (const lf of s.leaves) {
        if (rectDist(x, z, lf) > SETTLE_R || t < lf.retryAt) continue;
        const tile = this.tiles.get(lf.key);
        if (!tile || tile.state !== SHOWN) return false;
      }
    }
    return this._cellDirty.size === 0 && this._seatDirty.size === 0;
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
    for (let k = 0; k < ways.length; k += 7) {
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
      let rl = Infinity, rh = -Infinity;
      for (let q = 0; q <= c; q++) { const y = take(ax + ex * q / c, az + ez * q / c); if (y === y) { if (y < rl) rl = y; if (y > rh) rh = y; } }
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
      const h = m.hm;
      h.x1 = h.x0 + h.nx * h.res; h.z1 = h.z0 + h.nz * h.res;
      n = p.pre = { bld: B, segs: m.segs, ox: t.ox, oz: t.oz, hm: h, e: new Float32Array(nb), how: new Uint8Array(nb), glo: new Float32Array(nb).fill(Infinity),
        runLo: new Float32Array(m.segs.length / 4).fill(Infinity), runHi: new Float32Array(m.segs.length / 4).fill(-Infinity), i: 0, rev: this._groundRev, ways: null,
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
        if (pre.rev !== this._groundRev) { t.sd.fill(1); this._seatDirty.add(t); }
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
    let ways = null, more = false, n = 0;
    this._gc = null;
    for (let i = 0; i < nb; i++) {
      if (!all && !sd[i]) continue;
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
    t.sdNow = false; t.wS = null;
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
      // or not: _survey, _refreshWalls) is judged by its height above the ground, and again when that changes
      const dip = t.glo[i] < Infinity ? Math.max(0, t.glo[i] - seat[i]) : 0;
      if (first) t.dip[i] = dip;
      else if (Math.abs(dip - t.dip[i]) > DIP_STEP) { t.dip[i] = dip; if (t.cv && t.cv[i] < 2) { t.cv[i] = 0; t.seen[i] = 0; t.wi = 0; t.wRev = -1; } this._wallDirty.add(t); }
    }
    if (moved || first) {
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
        const y = this._railY(t, C.bed);
        if (y === y && !(Math.abs(y - C.rails) < 0.5) && t.seen) { C.rails = y; t.seen[i] = 0; t.wi = 0; t.wRev = -1; this._wallDirty.add(t); }
      }
      for (const [i, C] of t.cut) if (did[i] && (this._levels(t, i, C) || D[i] !== 0)) { if (C.plan) { this._cut(t, i, C); anew = true; } else this._raise(t, i, C); if (C.roof) { this._frame(t, i, C); anew = true; } S.reopened++; }
      if (anew) { this._compile(t); this._line(t); }
    }
    this._skirt(t);
    const ms = performance.now() - tA, kind = first ? 'msSeatFirst' : until ? 'msSeatSlice' : 'msSeatNow';
    S.moved += first ? 0 : moved; S.msSeat += ms; if (ms > S.msSeatMax) S.msSeatMax = ms;
    if (ms > S[kind]) S[kind] = ms;   // (longest: when a tile is swapped in / a slice of a later pass / at once, on ground that was replaced)
    return more;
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
  _groundChanged(cell) { this._groundRev++; this._reseatIn(cell, !!cell.rebuilt || cell.terrainQuality < 3); }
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
  _reseat(t0) {
    const tr = this.G.terrain;
    if (!this._geoid && tr && tr.ready) {   // the geoid grid is in (until then the true elevations came from the fitted surface)
      this._geoid = true; this._groundRev++;
      for (const t of this.tiles.values()) if (t.seat) { t.sd.fill(1); this._seatDirty.add(t); }
    }
    if (!this._seatDirty.size) return;
    // (what stands on ground that has just been replaced: at once; the rest in slices)
    for (const t of this._seatDirty) {
      const urgent = t.sdNow;
      if (!urgent && performance.now() - t0 > SEAT_MS) continue;
      if (!t.seat || !this._seat(t, false, urgent ? 0 : t0 + SEAT_MS)) this._seatDirty.delete(t);
    }
  }

  // ---- coexistence with the map layer ---------------------------------------------------------------------------
  _markCells(r) {
    const world = this.G.world;
    if (!world || !r) return;
    for (const c of world.cells.values()) if (overlap(r, c, 2)) this._cellDirty.add(c.key);
  }
  _housekeeping(t0) {
    const world = this.G.world;
    if (!world) return;
    // collision walls of the real models (first: a generated building hidden below must not leave a gap in the collision)
    // (behind a loading screen there is more time)
    const until = t0 + (this.G.paused || this.G.noRender ? 10 : 3);
    while (this._wallDirty.size && performance.now() < until) {
      const t = this._wallDirty.values().next().value;
      if (t.state !== SHOWN || !this._refreshWalls(t, until)) this._wallDirty.delete(t);
    }
    // generated buildings under a real model are hidden (and shown again when the model goes away)
    while (this._cellDirty.size && !this._wallDirty.size && performance.now() - t0 < 3) {
      const key = this._cellDirty.values().next().value;
      this._cellDirty.delete(key);
      const cell = world.cells.get(key);
      if (cell && cell.meshes) this._refreshCell(cell);
    }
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
  _refreshCell(cell) {
    const bs = cell.buildings, on = this.enabled && this._shown.length > 0;
    let any = false;
    for (let i = 0; i < bs.length; i++) {
      const b = bs[i], c = on ? this._covers(b) : 0, hide = c > 0;
      b.pass = c >= 2;   // the real model brings its own collision here (2), or is a roof opened below with nothing drawn under it (3); under any other roof the map's footprint keeps blocking
      if (hide !== !!b.hidden) { b.hidden = hide; any = true; this.stats.hidden += hide ? 1 : -1; }
    }
    if (any || cell._bIdx) applyHiddenBuildings(cell);
    cell.plateauRev = (cell.plateauRev || 0) + (any ? 1 : 0);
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
  // building → true when some are left.
  _refreshWalls(t, until) {
    const world = this.G.world, B = t.bld, n = B.length / BST;
    if (!world.setWalls) return false;
    // per building: 0 = nothing to open as far as the map around it has come in, 1 = building, 2 = roof over a street or
    // over tracks (open below everywhere), 3 = open below where it crosses a carriageway or tracks, 4 = a building that a
    // street passes through
    if (!t.cv) { t.cv = new Uint8Array(n); t.seen = new Uint16Array(n); t.wi = 0; t.wRev = -1; }
    const cv = t.cv, seen = t.seen;
    if (t.wRev !== this._cellRev) {
      if (!t.wi) t.wScan = this._cellRev;
      let looked = 0;
      for (let i = t.wi; i < n; i++) {
        if (seen[i] === ALL || B[i * BST + 4] - (t.dip ? t.dip[i] : 0) < WALL_MIN_H) continue;   // (height above the ground: a floor can lie under it)
        const c = this._standing(t, i);
        if (c <= seen[i]) continue;
        if (looked++ && performance.now() > until) { t.wi = i; return true; }
        if (this._late(t) && performance.now() > until) { t.wi = i; return true; }
        if (!t.wW || t.wW.rev !== this._cellRev) { t.wW = this._ways(t); t.wW.rev = this._cellRev; }
        seen[i] = c;
        this._decide(t, i, t.wW, c === ALL);
      }
      t.wi = 0; t.wW = null; t.wRev = t.wScan;
      if (t.wRev !== this._cellRev) return true;   // (map cells have come in meanwhile)
    }
    while (this._late(t)) if (performance.now() > until && t.late.length) return true;
    if (t.wNew) { this._compile(t); this._markCells(t.hm); this._line(t); this._skirt(t); }
    if (t.wNew || !t.mapRev) t.mapRev = (t.mapRev | 0) + 1;      // the footprint raster changed (the minimap draws it)
    t.wNew = false;
    let segs = t.segs, items = [], more = segs.length, x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity;
    if (t.cut) {   // the lines of the models that have been opened stand behind those of the tile
      for (const C of t.cut.values()) more += C.lines.length;
      segs = new Float32Array(more); segs.set(t.segs); more = t.segs.length;
    }
    for (let i = 0; i < n; i++) {
      const o = i * BST, C = cv[i] >= 2 ? t.cut.get(i) : null;
      let first = B[o + 8], cnt = B[o + 9];
      if (C) { segs.set(C.lines, more); first = more / 4; cnt = C.lines.length / 4; more += C.lines.length; }
      if (!cnt || B[o + 4] - (t.dip ? t.dip[i] : 0) < WALL_MIN_H) continue;
      const e = C && C.roof ? C.roof.reach + 0.5 : 0;   // (a post may stand beside its roof)
      items.push(B[o] - e, B[o + 1] - e, B[o + 2] + e, B[o + 3] + e, first, cnt);
      if (B[o] - e < x0) x0 = B[o] - e; if (B[o + 1] - e < z0) z0 = B[o + 1] - e; if (B[o + 2] + e > x1) x1 = B[o + 2] + e; if (B[o + 3] + e > z1) z1 = B[o + 3] + e;
    }
    this.stats.walls += items.length / 6 - (t.walls || 0); t.walls = items.length / 6;
    world.setWalls('plateau:' + t.key, items.length ? { x0, z0, x1, z1, ox: t.ox, oz: t.oz, items: new Float64Array(items), segs } : null);
    return false;
  }
  // how much of the map under building i of a tile has come in: ALL, or 1 + the number of places (its corners, and
  // places between them if it is larger than a map cell) where it has
  _standing(t, i) {
    const world = this.G.world, B = t.bld, o = i * BST, nx = Math.ceil((B[o + 2] - B[o]) / 200) || 1, nz = Math.ceil((B[o + 3] - B[o + 1]) / 200) || 1;
    let n = 0;
    for (let r = 0; r <= nz; r++) for (let c = 0; c <= nx; c++) if (world.cellAt(B[o] + (B[o + 2] - B[o]) * c / nx, B[o + 1] + (B[o + 3] - B[o + 1]) * r / nz)) n++;
    return n === (nx + 1) * (nz + 1) ? ALL : n + 1;
  }
  // streets, footways and open railway lines of the map around a tile (reach: how far around, 18 m unless given):
  // [ax, az, bx, bz, half width incl. sidewalks, kind (0 street, 1 tracks, 2 footway), half width of the carriageway / track]×n
  // .lines: the streets again as whole lines, [points, half width of the carriageway, half width incl. sidewalks,
  //         (stations, see _passages), a public street (not a service road or driveway), a street that the map calls a tunnel
  //         though it runs level on the surface: it is built over (js/world.js _through)]×n
  // .houses: the buildings of the map there
  _ways(t, reach) {
    const out = [], h = t.hm, pad = reach || PORTAL_REACH + 4;
    out.lines = []; out.houses = []; out.plats = []; out.decks = new Set();   // (.plats: the platforms of the map, see platforms in js/roofs.js; .decks: the tracks that lie on the deck of a bridge or viaduct)
    for (const c of this.G.world.cells.values()) {
      if (!overlap(h, c, pad)) continue;
      if (!reach) for (const b of c.buildings) if (b.cx + b.rad > h.x0 && b.cx - b.rad < h.x1 && b.cz + b.rad > h.z0 && b.cz - b.rad < h.z1) out.houses.push(b);
      if (!reach) for (const a of c.areas) if (a.kind === 'platform') out.plats.push(a.ring, 0);
      for (const rd of c.roads) {
        if (rd.tunnel || rd.cls === 'motorway') continue;
        const path = rd.cls === 'path', rail = rd.cls === 'rail' || rd.cls === 'transit' ? 1 : path ? 2 : 0, p = rd.pts;   // 2 = footway
        if (rd.sub === 'platform' && !reach) out.plats.push(p, Math.max(1.5, rd.width / 2));
        if (rd.sub === 'platform' || rd.sub === 'steps') continue;
        const hw = rd.width / 2 + (rail === 1 ? 1 : (rd.sidewalk || 0) + 0.3), tight = rail ? rd.width / 2 + 1 : Math.max(1.2, rd.width / 2 - 0.3);
        let used = false;
        for (let k = 0; k + 3 < p.length; k += 2) {
          const ax = p[k], az = p[k + 1], bx = p[k + 2], bz = p[k + 3];
          if (Math.max(ax, bx) < h.x0 - pad || Math.min(ax, bx) > h.x1 + pad || Math.max(az, bz) < h.z0 - pad || Math.min(az, bz) > h.z1 + pad) continue;
          if (rail === 1 && (rd.di >= 0 || rd.bridge)) out.decks.add(out.length);
          out.push(ax, az, bx, bz, hw, rail, tight); used = true;
        }
        if (used && rail === 0) out.lines.push([p, tight, hw, null, rd.cls !== 'service', !!rd.covered]);
      }
    }
    return out;
  }
  // Decides what building i of a tile is (see _refreshWalls) and opens it below where it has to be. mapped: the map under
  // it has come in completely. A model that has been opened on part of the map is opened anew when more of it is there.
  _decide(t, i, ways, mapped) {
    const was = t.cut && t.cut.get(i);
    if (was) this._close(t, i, was);
    const C = this._survey(t, i, ways, mapped), c = t.cv[i] = C ? C.kind : mapped ? 1 : 0;
    this.stats.canopies += (c >= 2 ? 1 : 0) - (was ? 1 : 0);
    if (!C) return;
    const h = t.hm, d = h.data;
    if (!t.open) { t.open = new Uint8Array(d.length); t.foot = new Uint8Array(d.length); for (let q = 0; q < d.length; q++) t.foot[q] = d[q] >> 15; }
    for (const q of C.cells) { t.open[q]++; d[q] &= 32767; }
    (t.cut || (t.cut = new Map())).set(i, C);
    this._levels(t, i, C);
    if (C.plan) this._cut(t, i, C); else this._raise(t, i, C);
    if (C.late) (t.late || (t.late = [])).push([i, C]);
    t.wNew = true;
  }
  // What stands under the roofs opened by _decide is worked out in a step of its own (C.late: js/roofs.js), before the tile is put together. → false: nothing was left
  _late(t) {
    const L = t.late && t.late.pop();
    if (!L) return false;
    const [i, C] = L, f = C.late;
    C.late = null;
    if (f && t.cut && t.cut.get(i) === C) { f(); this._frame(t, i, C); }
    return true;
  }
  // building i of a tile as it was before it was opened
  _close(t, i, C) {
    const d = t.hm.data;
    for (const q of C.cells) if (!--t.open[q] && t.foot[q]) d[q] |= 32768;
    if (C.lifts) this._lower(t, i, C);
    if (C.res) for (const k of C.res.keys()) (t.stale || (t.stale = new Set())).add(k);
    t.cut.delete(i); t.wNew = true;
  }
  // The meshes of a tile have been replaced: what was opened below in the old ones is opened in the new ones.
  _openAgain(t) {
    const d = t.hm.data;
    for (let q = 0; q < d.length; q++) { t.foot[q] = d[q] >> 15; if (t.open[q]) d[q] &= 32767; }
    for (const [i, C] of t.cut) { C.res = null; C.lifts = null; C.plain = null; this._levels(t, i, C); if (C.plan) this._cut(t, i, C); else this._raise(t, i, C); this._frame(t, i, C); }
    this._compile(t); this._line(t);
    this._wallDirty.add(t);
  }
  // What building i of a tile is, by what the map has under it: null = a building, or what has to be opened: { kind (see
  // _refreshWalls), cells (of the height map, opened below), lim (its height, in the units of the height map), lines + nStand
  // (its wall lines that still stand, then the walls along the ways: [ax, az, bx, bz]×n), and for a model that is cut (kind 3
  // and 4) plan + w (see js/cutout.js), tris (the triangles it stands on), from ([wall line, metres along it] per line that
  // stands), shut (the walls along the ways) }.
  _survey(t, i, ways, mapped) {
    const B = t.bld, o = i * BST, bx0 = B[o], bz0 = B[o + 1], bx1 = B[o + 2], bz1 = B[o + 3];
    const dip = t.dip ? t.dip[i] : 0, top = B[o + 4] - dip, low = top < CANOPY_MAX_H;   // top: the height of the model above the ground (the limits are real heights above a street)
    const near = [];   // the ways that pass this model at all
    for (let k = 0; k < ways.length; k += 7) {
      const hw = ways[k + 4];
      if (Math.max(ways[k], ways[k + 2]) < bx0 - hw || Math.min(ways[k], ways[k + 2]) > bx1 + hw || Math.max(ways[k + 1], ways[k + 3]) < bz0 - hw || Math.min(ways[k + 1], ways[k + 3]) > bz1 + hw) continue;
      near.push(k);
    }
    if (!near.length) return null;
    // (the ways as far around it as a post may stand beside its roof: for js/roofs.js)
    const around = (reach) => { const a = []; for (let k = 0; k < ways.length; k += 7) { const r = ways[k + 4] + reach + 1; if (!(Math.max(ways[k], ways[k + 2]) < bx0 - r || Math.min(ways[k], ways[k + 2]) > bx1 + r || Math.max(ways[k + 1], ways[k + 3]) < bz0 - r || Math.min(ways[k + 1], ways[k + 3]) > bz1 + r)) a.push(k); } return a; };
    // what the map has over the cells of a window (dx, dz: from world coordinates to those of the window)
    let below = false;   // it stands under the viaduct that carries the tracks (see below): they do not count for it
    const map = (F, w, dx, dz) => {
      for (const k of near) {
        if (below && ways[k + 5] === 1) continue;
        const ax = ways[k] + dx, az = ways[k + 1] + dz, ex = ways[k + 2] + dx, ez = ways[k + 3] + dz, kind = ways[k + 5];
        stamp(F, w, ax, az, ex, ez, ways[k + 4], kind === 1 ? TRACKS : kind === 2 ? FOOTWAY : STREET);
        if (kind === 0) stamp(F, w, ax, az, ex, ez, ways[k + 6], CARRIAGE);
        else if (kind === 1) stamp(F, w, ax, az, ex, ez, ways[k + 4] - 0.8, TRACKBED);
      }
      if (!mapped) for (const c of this.G.world.cells.values()) if (c.x1 > bx0 && c.x0 < bx1 && c.z1 > bz0 && c.z0 < bz1) fill(F, w, [[c.x0, c.z0, c.x1, c.z0, c.x1, c.z1, c.x0, c.z1]], dx, dz, MAPPED);
    };
    const houses = (F, w, dx, dz) => { for (const b of ways.houses) if (b.cx + b.rad > bx0 && b.cx - b.rad < bx1 && b.cz + b.rad > bz0 && b.cz - b.rad < bz1) fill(F, w, b.holes && b.holes.length ? [b.ring, ...b.holes] : [b.ring], dx, dz, HOUSE); };
    // over the cells of the height map where the model is
    const h = t.hm, d = h.data, res = h.res, c0 = Math.max(0, Math.floor((bx0 - h.x0) / res)), r0 = Math.max(0, Math.floor((bz0 - h.z0) / res));
    const w = { x0: h.x0 + c0 * res, z0: h.z0 + r0 * res, res, nx: Math.min(h.nx - 1, Math.floor((bx1 - h.x0) / res)) - c0 + 1, nz: Math.min(h.nz - 1, Math.floor((bz1 - h.z0) / res)) - r0 + 1 }, N = w.nx * w.nz;
    if (!(w.nx > 0 && w.nz > 0)) return null;
    const lim = Math.round((B[o + 4] + 0.3) * 10) + 1, F = this._F && this._F.length >= N ? this._F.fill(0, 0, N) : (this._F = new Uint8Array(Math.max(N, 4096)));
    map(F, w, 0, 0);
    let all = 0, ns = 0, nRoad = 0, nRail = 0, nWay = 0;
    let bed = [];   // the rails under it (below): first its cells over a track bed
    for (let r = 0, q = 0; r < w.nz; r++) for (let c = 0, p = (r + r0) * h.nx + c0; c < w.nx; c++, p++, q++) {
      const v = d[p] & 32767, f = F[q];
      if (!v || v > lim) { F[q] = 0; continue; }
      all++;
      if (!mapped && !(f & MAPPED)) { F[q] = 0; continue; }
      F[q] |= 128; ns++;   // (128: a cell of the model on the map)
      if (f & TRACKS) nRail++; if (f & (STREET | FOOTWAY)) nRoad++; if (f & CARRIAGE) nWay++;
      if (f & TRACKBED) bed.push(p);
    }
    // the rails under it as points [x, z, 1 if that track lies on the deck of a bridge]: on the lines of the tracks, every 2 m, where they pass
    // under the model itself; if none does, its cells over a track bed. 96 of them at most, spread evenly. (_railsAt gives their heights.)
    let tris = null;
    if (bed.length) {
      // (the model itself from above, what it stands on and its roofs: the height map holds only the highest roof of a cell, and this
      //  model may lie under another)
      const P = [], ownW = new Uint8Array(N), win = { ...w, x0: w.x0 - t.ox, z0: w.z0 - t.oz }, near2 = Math.ceil(2 / res);
      tris = this._standsOn(t, i);
      rasterize(ownW, win, tris, 1);
      if (this._roofs.length !== tris.length) rasterize(ownW, win, this._roofs, 1);   // (tris are its roofs already where it has no ground faces)
      for (const k of near) if (ways[k + 5] === 1) {
        const ax = ways[k], az = ways[k + 1], ex = ways[k + 2] - ax, ez = ways[k + 3] - az, n = Math.max(1, Math.round(Math.hypot(ex, ez) / 2)), dk = ways.decks.has(k) ? 1 : 0;
        for (let j = 0; j < n; j++) {
          const x = ax + ex * (j + 0.5) / n, z = az + ez * (j + 0.5) / n, c = Math.floor((x - w.x0) / res), r = Math.floor((z - w.z0) / res);
          let on = false;   // (the model within 2 m of the line: a car is 1.45 m to each side)
          for (let rr = Math.max(0, r - near2); rr <= r + near2 && rr < w.nz && !on; rr++) for (let cc = Math.max(0, c - near2); cc <= c + near2 && cc < w.nx; cc++) if (ownW[rr * w.nx + cc]) { on = true; break; }
          if (on) P.push(x, z, dk);
        }
      }
      if (!P.length) for (const p of bed) { const c = p % h.nx; P.push(h.x0 + (c + 0.5) * res, h.z0 + ((p - c) / h.nx + 0.5) * res, 0); }
      const m = P.length / 3, step = Math.max(1, m / 96);
      bed = [];
      for (let k = 0; Math.floor(k) < m && bed.length < 288; k += step) { const q = Math.floor(k) * 3; bed.push(P[q], P[q + 1], P[q + 2]); }
    }
    // Tracks on a viaduct that are no more than UNDER_DECK lower than its roof (no train has room there): the model stands under or
    // beside the deck, shops and station rooms, and is no roof over the tracks. It stays the building it is.
    if (bed.length) {
      let nd = 0;
      for (let k = 2; k < bed.length; k += 3) nd += bed[k];
      const y = nd * 6 > bed.length ? this._railY(t, bed) : NaN;
      if ((t.seat ? t.seat[i] : 0) + B[o + 4] - y < UNDER_DECK) {
        below = true; bed = []; nRail = 0;
        for (let q = 0; q < N; q++) F[q] &= ~(TRACKS | TRACKBED);
      }
    }
    const tall = !low && bed.length > 0;   // higher than what is opened otherwise, with a track bed of the map in its box: opened if the track passes under the model itself (below)
    if (!nWay && !tall && !(low && ns >= 6 && (nRail || nRoad >= ns * 0.55))) return null;   // none of the rules below can apply
    houses(F, w, 0, 0);
    let nMap = 0, nPart = 0, sx = 0, sz = 0, sxx = 0, szz = 0, sxz = 0;
    for (let r = 0, q = 0; r < w.nz; r++) for (let c = 0; c < w.nx; c++, q++) {
      const f = F[q];
      if (!(f & 128)) continue;
      sx += c; sz += r; sxx += c * c; szz += r * r; sxz += c * r;
      if (f & HOUSE) nMap++;
      if ((f & TRACKS) || ((f & CARRIAGE) && !(f & HOUSE))) nPart++;
    }
    // (principal axes of the cells: how long and how wide the model is, and which way it lies)
    const mx = sx / ns, mz = sz / ns, pa = sxx / ns - mx * mx, pc = szz / ns - mz * mz, pb = sxz / ns - mx * mz;
    const pm = (pa + pc) / 2, pe = Math.sqrt(Math.max(0, (pa - pc) * (pa - pc) / 4 + pb * pb)), len = Math.sqrt(12 * Math.max(0, pm + pe)) * res, wid = Math.sqrt(12 * Math.max(0.01, pm - pe)) * res;
    // how high it is over the rails under it (a station on an embankment stands on lower ground beside it): what it is depends on that
    const rails = this._railY(t, bed), above = rails === rails ? (t.seat ? t.seat[i] : 0) + B[o + 4] - rails : top;
    // the streets and footways that run under it (metres of their centre lines)
    const streetsUnder = () => {
      let m = 0;
      for (const k of near) if (ways[k + 5] !== 1) {
        const ax = ways[k], az = ways[k + 1], ex = ways[k + 2] - ax, ez = ways[k + 3] - az, l = Math.hypot(ex, ez), n = Math.max(1, Math.round(l / res));
        for (let j = 0; j < n; j++) { const c = Math.floor((ax + ex * (j + 0.5) / n - w.x0) / res), r = Math.floor((az + ez * (j + 0.5) / n - w.z0) / res); if (c >= 0 && r >= 0 && c < w.nx && r < w.nz && (F[r * w.nx + c] & 128)) m += l / n; }
      }
      return m;
    };
    let whole = 0, hut = false;   // what is opened as a whole: 1 a roof on posts over tracks, 2 an arcade, 3 a storey over tracks (js/roofs.js)
    if (low && ns >= 6 && ns >= all * 0.5) {
      if (nRail >= ns * 0.25 && (above < CANOPY_SHED_H || nMap <= ns * 0.3)) hut = !(whole = roofKind({ rail: true, through: bed.length > 0, top: above / HS, len, wid, ang: 0.5 * Math.atan2(2 * pb, pa - pc), ways, near }));   // platform shed, roof, deck or station building over the tracks (0: a hut, which stays as it is)
      else if (ns >= 10 && len >= 10 && len >= wid * 2.5 && (top < CANOPY_ROAD_H || (top < ARCADE_MAX_H * HS && nWay <= ns * 0.3))
        && ((nRoad >= ns * 0.55 && nMap <= ns * 0.3) || (top >= CANOPY_ROAD_H && streetsUnder() >= len * 0.8))) whole = 2;   // long and narrow along a street: an arcade (a high one does not lie over a carriageway; its roof may be wider than the street of the map and reach over the houses, but then a street runs under it from end to end)
    }
    if (low && (!whole || whole === 3) && bed.length && above < CANOPY_SHED_H) {   // … and a shed among other roofs (the cells above are all lower roofs in its box)
      if (!tris) tris = this._standsOn(t, i);
      const own = new Uint8Array(N);
      rasterize(own, { ...w, x0: w.x0 - t.ox, z0: w.z0 - t.oz }, tris, 1);
      if (platformRoof(own, F, w, ways, near, TRACKS, HOUSE, CARRIAGE)) { whole = 1; hut = false; }
    }
    if (whole === 2) {   // … but by the model alone (the cells above are all lower roofs in its box):
      if (!tris) tris = this._standsOn(t, i);
      const own = new Uint8Array(N);
      let a = 0;
      rasterize(own, { ...w, x0: w.x0 - t.ox, z0: w.z0 - t.oz }, tris, 1);
      for (let q = 0; q < N; q++) a += own[q] * res * res;
      const m = waysAlong(own, w, ways, near, 1, 4.5);
      if (m >= 20 && a <= 10 * m) whole = 1;   // tracks run along it (no more than 10 m of roof to a metre of track): the shed of a platform
      else if (a > 600 && a > ARCADE_WIDE * (waysAlong(own, w, ways, near, 0, 0) + waysAlong(own, w, ways, near, 2, 0))) whole = 0;   // a broad block that a path merely leads through: no arcade
    }
    if (hut && !nWay) return null;
    if (tall) whole = 3;
    if (!whole && !nWay && !(low && nPart * res * res >= CANOPY_PART_M2)) return null;
    // the model itself (the height map does not say whose roof it holds)
    const dx = -t.ox, dz = -t.oz, cells = [];
    if (!tris) tris = this._standsOn(t, i);
    // (no post inside another building: a cell of the height map that holds a higher roof, or outside this model a footprint that is not opened)
    const block = (x, z, mine) => { const c = Math.floor((x - dx - h.x0) / res), r = Math.floor((z - dz - h.z0) / res); if (c < 0 || r < 0 || c >= h.nx || r >= h.nz) return false; const v = d[r * h.nx + c]; return (v & 32767) > lim || (!mine && v > 32767); };
    // a roof on posts: all of the model is roof, and stands on what js/roofs.js puts under it
    const roof = (mode) => {
      const own = new Uint8Array(N);
      rasterize(own, { ...w, x0: w.x0 + dx, z0: w.z0 + dz }, tris, 1);
      for (let r = 0, q = 0; r < w.nz; r++) for (let c = 0, p = (r + r0) * h.nx + c0; c < w.nx; c++, p++, q++) if (own[q] && (d[p] & 32767) <= lim) cells.push(p);
      // a shelter lower than a train that reaches over a track stands beside it: moved there (js/roofs.js), and not raised
      const about = around(FAR_REACH), slid = mode === 1 && above < CANOPY_CLEAR + CANOPY_SLAB && wid < 6 && len < 60 ? besideTrack(this._roofs, ways, about, dx, dz) : null, sx = slid ? slid[0] : 0, sz = slid ? slid[1] : 0;
      const C = { kind: 2, cells, lim, lines: new Float32Array(0), nStand: 0, roof: null, bed, rails, slid };
      C.late = () => {
        const R = C.roof = roofPlan({ mode, shelter: !!slid, ways, near: about, dx: dx - sx, dz: dz - sz, tris, box: [bx0 + dx, bz0 + dz, bx1 + dx, bz1 + dz], block: (x, z, mine) => block(x + sx, z + sz, mine) });
        if (R && slid) for (const [A, n] of [[R.posts, 2], [R.under, 2], [R.beams, 6], [R.lines, 2]]) for (let j = 0; j + 1 < A.length; j += n) { A[j] += sx; A[j + 1] += sz; if (n === 6) { A[j + 2] += sx; A[j + 3] += sz; } }   // (planned where the model came, with the ways moved the other way)
        if (R) C.lines = R.lines;
      };
      return C;
    };
    if (whole === 1 || whole === 2) return roof(whole);
    let over = nRail >= ns * 0.25;   // it lies over a railway: it is opened over all of the railway zone, platforms included
    let m = Math.ceil(res / CUT_RES);
    while (m > 1 && N * m * m > CUT_CELLS) m--;
    const s = res / m, pad = planMargin(s), W = { x0: w.x0 + dx - pad * s, z0: w.z0 + dz - pad * s, res: s, nx: w.nx * m + 2 * pad, nz: w.nz * m + 2 * pad }, n = W.nx * W.nz;
    const own = new Uint8Array(n), G = new Uint8Array(n), hit = new Uint8Array(n);
    rasterize(own, W, tris, 1); map(G, W, dx, dz); houses(G, W, dx, dz);
    let area = 0, through = 0;
    for (let q = 0; q < n; q++) {
      const f = G[q];
      if (!own[q] || (!mapped && !(f & MAPPED))) continue;
      if (f & TRACKS) { hit[q] = f & TRACKBED ? 2 : 1; area++; if (f & TRACKBED) through++; }
      else if (!tall && (f & STREET) && !(f & HOUSE)) { hit[q] = f & CARRIAGE ? 2 : 1; if (f & CARRIAGE) area++; }   // (a high building is opened over a street only where the street passes through it: _passages below)
    }
    // a high building: only where the track of the map passes under the model itself (a building over the railway: its trains run through
    // it, as under a station building; a tower beside the tracks that the band of a track merely touches stays as it is)
    if (tall) { if (through * s * s >= CANOPY_PART_M2) over = true; else { whole = 0; if (!nWay) return null; } }
    else if (through * s * s >= STATION_M2) over = true;   // (a station building wider than its tracks)
    const part = (low && area * s * s >= CANOPY_PART_M2) || (whole === 3 && area > 0);
    if (!part) hit.fill(0);
    else if (over) {
      platforms(G, W, ways.plats, dx, dz, 128);
      const Z = railZone(W, G, TRACKS, 128);
      for (let q = 0; q < n; q++) if (Z[q] && own[q] && (mapped || (G[q] & MAPPED))) hit[q] = 2;
    }
    const at = (q) => { const c = q % W.nx, x = Math.floor((W.x0 - dx + (c + 0.5) * s - h.x0) / res), z = Math.floor((W.z0 - dz + ((q - c) / W.nx + 0.5) * s - h.z0) / res); return d[Math.min(h.nz - 1, z) * h.nx + Math.min(h.nx - 1, x)] & 32767; };
    const pass = this._passages(t, i, ways, W, own, G, at);   // the streets it cuts off
    if (pass) for (const q of pass) if (hit[q] < 2) hit[q] = G[q] & CARRIAGE ? 2 : 1;
    const plan = part || pass ? planOpening(W, own, hit, CANOPY_SIDE) : null;
    if (!plan) return whole && low ? roof(1) : null;
    for (const Y of plan.ways) Y.rail = Y.cells.some((q) => G[q] & TRACKBED);   // (a way with tracks in it: see overTracks in js/roofs.js)
    for (let r = 0; r < w.nz; r++) for (let c = 0, p = (r + r0) * h.nx + c0; c < w.nx; c++, p++) {
      const v = d[p] & 32767;
      if (v && v <= lim && plan.lab[(pad + r * m + (m >> 1)) * W.nx + pad + c * m + (m >> 1)] > 0) cells.push(p);
    }
    const C = { kind: part ? 3 : 4, cells, lim, lines: null, nStand: 0, plan, w: W, tris, bed: bed.length ? bed : null, rails, from: null, shut: closings(W, plan, tris), cuts: new Map(), res: null, ceil: null, close: null };
    this._stand(t, i, C);
    // the columns of a storey over tracks, or over a street where little of the model stands beside it; they block as its walls do
    let opened = 0, walls = 0;
    if (!over) { for (const Y of plan.ways) opened += Y.cells.length * s * s; for (let j = 0; j < C.shut.length; j += 5) walls += Math.hypot(C.shut[j + 2] - C.shut[j], C.shut[j + 3] - C.shut[j + 1]); }
    if ((over && part) || (opened >= CANOPY_PART_M2 && walls < Math.sqrt(opened))) C.late = () => {
      // (no bed: the tracks beside it do not count for this model; is one of them so close under its ceiling that a girder would be in the way of a train?)
      const y0 = Math.min(...plan.ways.map((W) => W.y0)), low = C.bed ? null : (x, z) => { const u = railDeck(this.G.world, x, z), g = u === u ? u : this.G.world.terrainY(x, z); return y0 > g && y0 - 0.3 < g + GIRDER_CLEAR; };
      const R = C.roof = roofPlan({ mode: 3, ways, near: around(PORTAL_REACH), dx, dz, w: W, lab: plan.lab, block, low });
      if (!R) return;
      const L = new Float32Array(C.lines.length + R.lines.length);
      L.set(C.lines); L.set(R.lines, C.lines.length); C.lines = L;
    };
    return C;
  }
  // what still stands of the wall lines of building i after the ways have been cut through it, and the walls along the ways (C.lines)
  _stand(t, i, C) {
    const B = t.bld, sg = t.segs, out = [], from = [], walls = C.walls = new Map();
    for (let k = B[i * BST + 8], e = k + B[i * BST + 9]; k < e; k++) {
      const ax = sg[k * 4], az = sg[k * 4 + 1], dx = sg[k * 4 + 2] - ax, dz = sg[k * 4 + 3] - az, l = Math.sqrt(dx * dx + dz * dz);
      if (l < 0.01) continue;
      const nx = dz / l, nz = -dx / l, sa = az * nx - ax * nz;   // (the outside of a wall line lies on the side (bz − az, ax − bx))
      let s = 0;
      const put = (a, b) => { if (b - a < 0.1) return; out.push(ax + dx / l * a, az + dz / l * a, ax + dx / l * b, az + dz / l * b); from.push(k, a); };
      const w = { nx, nz, p: ax * nx + az * nz, s0: sa, s1: sa + l, cuts: this._cutsOf(C, nx, nz, ax * nx + az * nz) }, dir = Math.round(Math.atan2(nz, nx) * 20);
      if (walls.has(dir)) walls.get(dir).push(w); else walls.set(dir, [w]);
      for (const c of w.cuts) { if (c[1] - sa <= s) continue; if (c[0] - sa >= l) break; put(s, Math.min(l, c[0] - sa)); s = c[1] - sa; }
      put(s, l);
    }
    C.nStand = out.length / 4; C.from = from;
    for (let j = 0; j < C.shut.length; j += 5) out.push(C.shut[j], C.shut[j + 1], C.shut[j + 2], C.shut[j + 3]);
    C.lines = new Float32Array(out);
  }
  // the stretches cut out of a wall of a model (see wallCuts in js/cutout.js)
  _cutsOf(C, nx, nz, p) {
    const key = (Math.round(Math.atan2(nz, nx) * 60) + 200) * 100000 + Math.round(p * 8);
    let c = C.cuts.get(key);
    if (!c) C.cuts.set(key, c = wallCuts(C.w, C.plan, nx, nz, p));
    return c;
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
  _tris(t, k) {
    const T = t.tix || (t.tix = []);
    if (T[k]) return T[k];
    const bid = t.bids[k], g = t.meshes[k].geometry, I = g.index ? g.index.array : null, n = (I ? I.length : bid.length) / 3, nb = t.bld.length / BST, off = new Uint32Array(nb + 2);
    for (let f = 0; f < n; f++) { const b = bid[I ? I[f * 3] : f * 3]; if (b < nb) off[b + 2]++; }
    for (let b = 2; b < off.length; b++) off[b] += off[b - 1];
    const list = new Uint32Array(off[nb + 1]);
    for (let f = 0; f < n; f++) { const b = bid[I ? I[f * 3] : f * 3]; if (b < nb) list[off[b + 1]++] = f; }
    return (T[k] = { off, list, I, bid });
  }
  // The triangles building i stands on, seen from above (tile coordinates, [ax, az, bx, bz, cx, cz]×n): its ground faces
  // (also those that end over the ground, but lower than one can walk under), or its roofs where a model has none.
  _standsOn(t, i) {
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
    this._roofs = up;   // (its roofs from above, for whoever asks next: see the rails in _survey)
    return new Float64Array(aDown > aUp * 0.5 ? down : up);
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
  _passages(t, i, ways, w, own, G, at) {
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
  // How high building i of a tile is opened below. For a model that is cut, per way through it: the lowest and the highest
  // ground in it (lo, hi), and the height y0 up to which the model is taken away; for a roof that is opened as a whole the
  // same in C.lo, C.hi, C.y0. The clearance is measured from the ground, not from the floor of the model.
  // → true when anything has changed.
  _levels(t, i, C) {
    const h = t.hm, d = h.data, res = h.res, seat = t.seat ? t.seat[i] : 0, top = t.bld[i * BST + 4], H = [], out = { lo: 0, hi: 0 };
    let changed = false;
    this._gc = null;
    const look = (n, at) => {   // the ground under n cells (or 400 of them), and the heights of the model there
      let lo = Infinity, hi = -Infinity;
      H.length = 0;
      for (let j = 0, every = Math.max(1, Math.floor(n / 400)); j < n; j += every) {
        const p = at(j), c = p % h.nx, y = this._ground(h.x0 + (c + 0.5) * res, h.z0 + ((p - c) / h.nx + 0.5) * res), v = d[p] & 32767;
        if (y === y) { if (y < lo) lo = y; if (y > hi) hi = y; }
        if (v && v <= C.lim) H.push(v);
      }
      out.lo = lo < Infinity ? lo : seat; out.hi = hi > -Infinity ? hi : seat;
    };
    const set = (W, y0) => { if (!(Math.abs(y0 - W.y0) < 0.01 && Math.abs(out.lo - W.lo) < 0.01)) { W.y0 = y0; W.lo = out.lo; W.hi = out.hi; changed = true; } };
    if (!C.plan) {
      look(C.cells.length, (j) => C.cells[j]);
      set(C, clearance(seat + top - CANOPY_SLAB, out.hi, seat + top - out.hi < CANOPY_SHED_H));
      return changed;
    }
    const w = C.w, dx = w.x0 + t.ox - h.x0, dz = w.z0 + t.oz - h.z0, rails = C.bed && C.bed.length ? this._railY(t, C.bed) : NaN;
    for (const W of C.plan.ways) {
      look(W.cells.length, (j) => { const q = W.cells[j], c = q % w.nx; return Math.min(h.nz - 1, Math.floor((dz + ((q - c) / w.nx + 0.5) * w.res) / res)) * h.nx + Math.min(h.nx - 1, Math.floor((dx + (c + 0.5) * w.res) / res)); });
      H.sort((a, b) => a - b);
      const roof = seat + (H.length ? (H[Math.floor(H.length * 0.1)] - 1) / 10 : top) - CANOPY_SLAB, y0 = clearance(roof, out.hi, false);   // (its lower roofs there, but for odd corners)
      set(W, W.rail ? overTracks(roof, rails > out.hi ? rails : out.hi, y0) : y0);   // (rails: the track may lie on the deck of a bridge, higher than the ground; a roof lower than y0 is raised onto it, see _cut)
    }
    return changed;
  }
  // Opens building i of a tile below as a whole: its roofs stay as they are, and every corner of a wall or of its underside
  // is raised to CANOPY_SLAB under the roof at that place (the eaves there, or else the top of the wall): what is left is
  // the roof in its own form, as thick as its eaves board (C.lifts: per mesh the corners raised, with their heights above
  // the floor of the model; C.plain: per mesh the triangles of the eaves board, which are drawn as a plain wall, with
  // the facade they had).
  _raise(t, i, C) {
    if (C.lifts) this._lower(t, i, C);
    if (C.slid) this._slide(t, i, C.slid[0], C.slid[1]);
    const seat = t.seat ? t.seat[i] : 0, slab = seat + t.bld[i * BST + 4] - C.y0, least = C.hi + CANOPY_LEAST, E = new Map(), T = new Map();
    const key = (P, v) => Math.round(P[v * 3] * 16) * 2097152 + Math.round(P[v * 3 + 2] * 16);
    // Over tracks nothing of it stays lower than a train is high: a roof that low lies over the track of the map only because
    // map and model do not fit, or because the ground of the game is not the ground it stands on (a cutting). What is lower
    // is raised to CANOPY_CLEAR over the highest rail under the model (floor), its roofs CANOPY_SLAB more.
    const ry = C.bed && C.bed.length ? this._railY(t, C.bed) : NaN, floor = C.floor = ry === ry && !C.slid ? ry + CANOPY_CLEAR : -Infinity, roofAt = (e) => e < floor ? floor + CANOPY_SLAB : e;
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
  }
  _lower(t, i, C) {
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
    if (!sx && !sz) return;
    for (const m of t.meshes.keys()) {
      const X = this._tris(t, m), pos = t.meshes[m].geometry.attributes.position, P = pos.array, V = new Set();
      for (let u = X.off[i]; u < X.off[i + 1]; u++) for (let e = 0; e < 3; e++) { const f = X.list[u] * 3 + e; V.add(X.I ? X.I[f] : f); }
      if (V.size) { for (const v of V) { P[v * 3] += sx; P[v * 3 + 2] += sz; } pos.needsUpdate = true; }
    }
  }
  // the highest rail under a model (bed: the points of _survey; see _railsAt), NaN where it is not known
  _railY(t, bed) {
    const S = bed && bed.length ? this._railsAt(t, bed) : null;
    let y = -Infinity;
    if (S) for (let k = 2; k < S.length; k += 3) if (S[k] > y) y = S[k];
    return y > -Infinity ? y : NaN;
  }
  // The rails under a model as [x, z (as in its meshes), height]×n (bed: the points of _survey): the ground the track lies
  // on (with the bed that the game builds under it), or the deck of its bridge; null where nothing is known. A track that
  // roadmap item 5 raises onto its viaduct or lowers into its cutting has to answer here: what is opened over tracks takes
  // its heights from this function alone.
  _railsAt(t, bed) {
    const w = this.G.world, S = new Float32Array(bed.length);
    let n = 0;
    for (let k = 0; k < bed.length; k += 3) {
      const x = bed[k], z = bed[k + 1];
      let g = bed[k + 2] ? railDeck(w, x, z) : NaN;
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
  // What stands under building i of a tile (C.roof: the plan of js/roofs.js) as triangles for _line: every post from its
  // foot (_foot) up to the underside of the roof at that place, every column up to the floor over it.
  _frame(t, i, C) {
    const R = C.roof;
    if (!R) return;
    const n = R.posts.length / 2, foot = new Float32Array(n), top = new Float32Array(n), seat = t.seat ? t.seat[i] : 0, h = t.hm, d = h.data, w = C.w;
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
      if (C.plan) { const c = Math.floor((lx - w.x0) / w.res), r = Math.floor((lz - w.z0) / w.res), l = c >= 0 && r >= 0 && c < w.nx && r < w.nz ? C.plan.lab[r * w.nx + c] : 0; top[k] = l > 0 ? C.plan.ways[l - 1].y0 : foot[k]; }
      else { const v = roofAt(x, z); const e = v && v <= C.lim ? seat + (v - 1) / 10 : NaN; top[k] = Math.max(e === e ? Math.min(C.y0, e - CANOPY_THIN, Math.max(C.hi + CANOPY_LEAST, e - CANOPY_SLAB)) : C.y0, C.floor > -Infinity ? C.floor : -Infinity); }
    }
    R.geo = roofFrame(R, foot, top, C.plan ? [t.skc[i * 3], t.skc[i * 3 + 1], t.skc[i * 3 + 2]] : ROOF_POST, facadeSpec().plain, C.plan && C.bed ? this._railY(t, C.bed) : NaN);
  }
  // Cuts the ways through building i of a tile: whatever of its triangles lies inside a way (C.plan) and below its
  // clearance height is taken away. Works on the triangles as they came; the result (C.res: per mesh the triangles of
  // the building as they are now, and the new corners as mixtures of three old ones, so that photo coordinates and the
  // other attributes fit) goes into the meshes in _compile. What is over a way gets a ceiling (C.ceil: polygon, way),
  // what stands beside it a wall (C.close: [ax, az, bx, bz, bottom, top]×n), see _line.
  _cut(t, i, C) {
    const ways = C.plan.ways, seat = t.seat ? t.seat[i] : 0, res = new Map(), ceil = C.ceil = [], lids = C.lids = [], NONE = [];
    let top = -Infinity, x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity;
    for (const W of ways) { const b = W.box; if (W.y0 > top) top = W.y0; if (b[0] < x0) x0 = b[0]; if (b[1] < z0) z0 = b[1]; if (b[2] > x1) x1 = b[2]; if (b[3] > z1) z1 = b[3]; }
    // a corner: its place, and its share of the first two corners of the triangle it lies in
    const mix = (p, q, f) => ({ x: p.x + (q.x - p.x) * f, y: p.y + (q.y - p.y) * f, z: p.z + (q.z - p.z) * f, a: p.a + (q.a - p.a) * f, b: p.b + (q.b - p.b) * f });
    for (let k = 0; k < t.meshes.length; k++) {
      const X = this._tris(t, k), P = t.meshes[k].geometry.attributes.position.array, tris = [], fresh = [];
      let cut = false;
      for (let u = X.off[i]; u < X.off[i + 1]; u++) {
        const f = X.list[u] * 3, ia = X.I ? X.I[f] : f, ib = X.I ? X.I[f + 1] : f + 1, ic = X.I ? X.I[f + 2] : f + 2;
        const ax = P[ia * 3], ay = P[ia * 3 + 1], az = P[ia * 3 + 2], bx = P[ib * 3], by = P[ib * 3 + 1], bz = P[ib * 3 + 2], cx = P[ic * 3], cy = P[ic * 3 + 1], cz = P[ic * 3 + 2];
        const nx = (by - ay) * (cz - az) - (bz - az) * (cy - ay), ny = (bz - az) * (cx - ax) - (bx - ax) * (cz - az), nz = (bx - ax) * (cy - ay) - (by - ay) * (cx - ax);
        const nh = Math.sqrt(nx * nx + nz * nz), nl = Math.sqrt(nh * nh + ny * ny), wall = Math.abs(ny) <= nl * 0.35, y1 = Math.min(ay, by, cy), y2 = Math.max(ay, by, cy);
        let parts = null;
        if (nl > 1e-9 && Math.max(ax, bx, cx) > x0 && Math.min(ax, bx, cx) < x1 && Math.max(az, bz, cz) > z0 && Math.min(az, bz, cz) < z1 && (y1 < top || (!wall && ny > 0))) {
          const poly = [{ x: ax, y: ay, z: az, a: 1, b: 0 }, { x: bx, y: by, z: bz, a: 0, b: 1 }, { x: cx, y: cy, z: cz, a: 0, b: 0 }];
          if (wall) {
            const mx = (ax + bx + cx) / 3, mz = (az + bz + cz) / 3, line = this._wallAt(C, nx / nh, nz / nh, mx, mz), ux = line ? line.nx : nx / nh, uz = line ? line.nz : nz / nh;
            const at = (p) => p.z * ux - p.x * uz, s0 = Math.min(at(poly[0]), at(poly[1]), at(poly[2])), s1 = Math.max(at(poly[0]), at(poly[1]), at(poly[2]));
            let rest = poly;
            for (const [from, to, q] of line ? line.cuts : this._cutsOf(C, ux, uz, mx * ux + mz * uz)) {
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
    const st = t.stale || (t.stale = new Set());
    if (C.res) for (const k of C.res.keys()) st.add(k);
    for (const k of res.keys()) st.add(k);
    C.res = res;
    // the walls along the ways, up to the ceiling or the roof of what stands behind them
    const h = t.hm, d = h.data, shut = C.shut, close = C.close = [];
    for (let j = 0; j < shut.length; j += 5) {
      const ax = shut[j], az = shut[j + 1], bx = shut[j + 2], bz = shut[j + 3], W = ways[shut[j + 4]], l = Math.sqrt((bx - ax) * (bx - ax) + (bz - az) * (bz - az)) || 1;
      let v = 0;
      for (let q = 1; q < 6; q += 2) {
        const c = Math.floor((ax + (bx - ax) * q / 6 - (bz - az) / l * h.res * 0.8 + t.ox - h.x0) / h.res), r = Math.floor((az + (bz - az) * q / 6 - (ax - bx) / l * h.res * 0.8 + t.oz - h.z0) / h.res);
        if (c >= 0 && r >= 0 && c < h.nx && r < h.nz) { const o = d[r * h.nx + c] & 32767; if (o > v && o <= C.lim) v = o; }
      }
      const y = v ? Math.min(W.y0, seat + (v - 1) / 10) : W.y0;
      if (y > W.lo) close.push(ax, az, bx, bz, W.lo - LINER_DEEP, y);
    }
  }
  // the meshes of a tile whose cuts have changed (t.stale) again: the corners as they came, the new ones, and in place of
  // the triangles of the buildings that are cut those that _cut has left (the old buffers are released)
  _compile(t) {
    if (!t.stale) return;
    for (const k of t.stale) {
      const mesh = t.meshes[k], geo = mesh.geometry, X = this._tris(t, k), n0 = X.bid.length, nb = t.bld.length / BST, R = [], gone = new Uint8Array(nb);
      let nNew = 0, nIdx = (X.I ? X.I.length : n0);
      if (t.cut) for (const [i, C] of t.cut) { const r = C.res && C.res.get(k); if (r) { R.push(i, r); gone[i] = 1; nNew += r.fresh.length / 5; nIdx += r.tris.length - (X.off[i + 1] - X.off[i]) * 3; } }
      const n = n0 + nNew, g2 = new THREE.BufferGeometry(), bid = new Uint16Array(n);
      for (const name in geo.attributes) {
        const a = geo.attributes[name], A = a.array, m = a.itemSize, N = new A.constructor(n * m), int = !(A instanceof Float32Array);
        N.set(A.subarray(0, n0 * m));
        for (let j = 1, to = n0 * m; j < R.length; j += 2) for (let F = R[j].fresh, u = 0; u < F.length; u += 5) {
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
      g2.boundingBox = geo.boundingBox; g2.boundingSphere = geo.boundingSphere;
      g2.setDrawRange(geo.drawRange.start, geo.drawRange.count);   // (room for foundation walls at the start of a plain mesh, see _skirt)
      geo.dispose(); mesh.geometry = g2; t.bids[k] = bid;
    }
    t.stale = null;
  }
  // The inside of the ways cut through the buildings of a tile (the models are hollow shells): a ceiling at the clearance
  // height under all roofs over them, and the walls that close the models again beside them, plain and in the colour of the
  // foundation walls (what is really there is not in the data).
  _line(t) {
    if (t.liner) { t.liner.geometry.dispose(); if (t.liner.parent) t.liner.parent.remove(t.liner); t.liner = null; }
    if (!t.cut || !t.group) return;
    let n = 0;
    for (const [i, C] of t.cut) {
      if (C.plan) { n += C.close.length; for (let j = 0; j < C.ceil.length; j += 2) n += (C.ceil[j].length - 2) * 3; }
      if (C.roof && C.roof.geo) n += C.roof.geo.pos.length / 3;   // (posts and columns: js/roofs.js)
      C.lid = C.lids && C.lids.length ? lidSlab(C.lids, C.plan.ways, CANOPY_SLAB, [t.skc[i * 3], t.skc[i * 3 + 1], t.skc[i * 3 + 2]], facadeSpec().soffit, facadeSpec().plain) : null;   // (roofs over tracks raised over the trains)
      if (C.lid) n += C.lid.pos.length / 3;
    }
    if (!n) return;
    const pos = new Float32Array(n * 3), nrm = new Int8Array(n * 3), rgb = new Uint8Array(n * 3), fuv = new Float32Array(n * 3), soffit = facadeSpec().soffit, PP = facadeSpec().plain;
    let v = 0;
    const put = (x, y, z, nx, ny, nz, r, g, b, fu, fv) => {
      const o = v++ * 3;
      pos[o] = x; pos[o + 1] = y; pos[o + 2] = z; nrm[o] = nx; nrm[o + 1] = ny; nrm[o + 2] = nz; rgb[o] = r; rgb[o + 1] = g; rgb[o + 2] = b; fuv[o] = fu / PP; fuv[o + 1] = fv / PP; fuv[o + 2] = -1;
    };
    for (const [i, C] of t.cut) {
      if (!C.plan) continue;
      for (let j = 0; j < C.ceil.length; j += 2) {
        const p = grown(C.ceil[j], 0.012), y = C.plan.ways[C.ceil[j + 1]].y0;
        for (let q = 1; q + 1 < p.length; q++) for (const e of [p[0], p[q + 1], p[q]]) put(e.x, y, e.z, 0, -127, 0, soffit[0], soffit[1], soffit[2], e.x, e.z);
      }
      const r = t.skc[i * 3], g = t.skc[i * 3 + 1], b = t.skc[i * 3 + 2];
      for (let j = 0, S = C.close; j < S.length; j += 6) {
        const ax = S[j], az = S[j + 1], bx = S[j + 2], bz = S[j + 3], lo = S[j + 4], hi = S[j + 5], l = Math.sqrt((bx - ax) * (bx - ax) + (bz - az) * (bz - az)) || 1;
        const nx = Math.round((bz - az) / l * 127), nz = Math.round((ax - bx) / l * 127);
        for (let q = 0; q < 6; q++) {   // (b, bottom) (a, bottom) (a, top) · (b, bottom) (a, top) (b, top)
          const atA = q === 1 || q === 2 || q === 4, y = q === 2 || q >= 4 ? hi : lo;
          put(atA ? ax : bx, y, atA ? az : bz, nx, 0, nz, r, g, b, atA ? 0 : l, y);
        }
      }
    }
    for (const C of t.cut.values()) for (const g of [C.roof && C.roof.geo, C.lid]) if (g) { pos.set(g.pos, v * 3); nrm.set(g.nrm, v * 3); rgb.set(g.rgb, v * 3); fuv.set(g.fuv, v * 3); v += g.pos.length / 3; }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('normal', new THREE.BufferAttribute(nrm, 3, true));
    geo.setAttribute('color', new THREE.BufferAttribute(rgb, 3, true));
    geo.setAttribute('fuv', new THREE.BufferAttribute(fuv, 3));
    geo.computeBoundingSphere();
    const mesh = new THREE.Mesh(geo, buildingMaterial());
    mesh.matrixAutoUpdate = false; mesh.receiveShadow = !!(CONFIG.q && CONFIG.q.shadow);
    t.group.add(mesh); t.liner = mesh;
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
function disposeTex(tex) {
  tex.onUpdate = null;
  if (tex.userData.rt) { tex.userData.rt.dispose(); return; }
  if (tex.image && tex.image.close) tex.image.close();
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
