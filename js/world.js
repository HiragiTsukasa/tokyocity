// World: streams real map data around the player.
//  - z14 vector tiles are fetched/decoded in js/tileworker.js (≤2 in flight, tiles ahead of the player are prefetched), ≤8 decoded tiles kept (LRU)
//    A z14 tile is ≈ 1987 m wide at Tokyo, so at most 4 are needed at once; the rest of the cache serves walking back.
//  - each tile is split into CONFIG.CELLS² cells; cells near the player are meshed (≤1 at a time, time-sliced)
//  - cells are built up to viewRadius+48 m, hidden once fully inside the fog, disposed beyond viewRadius+150 m
//  - collision queries run against a per-cell spatial hash of building footprints (+ water areas, track-side fences)
//  - relief: every cell carries ONE height surface, cell.lat (js/lattice.js), made from the elevation data of
//    G.terrain (js/terrain.js) when the cell is built. It is what is drawn (js/meshers.js lays every flat layer on it)
//    and what terrainY() / groundY() answer from. A cell waits for its elevation tiles; if they cannot be had it is built
//    on the coarse or level fallback and rebuilt when the terrain reports better data (see "terrain" below).
//    Along roads and tracks at ground level the surface is levelled across the way (_bedOf).
//  - open water lies below the ground (js/water.js: levels, banks, the ground beside it). The surface goes on over it at
//    the height of the bank; where it is water the ground is opened (js/meshers.js) and nobody walks (_keep)
//  - a bridge, and any other way that crosses water, is a deck stretched from bank to bank: cell.decks. The way's record
//    keeps its whole line; along a deck it carries the height of every point (rd.ey) and a flag per piece (rd.on)
//  - railway tracks have an even level of their own (js/tracks.js). The ground beside them takes it where it lies nearly
//    there; in cuttings and along walls it is opened, with a bed, slopes and retaining walls inside: cell.beds (js/beds.js)
//
// Surface API (all heights are world y in metres; the surface is defined wherever a cell is built, elsewhere the raw
// elevation data answers):
//   terrainY(x, z)            height of the ground surface (the drawn lattice triangles; over water that of its bank)
//   floorY(x, z, y)           what one stands on: a bridge deck, else the ground. y: height of the feet, so that whoever
//                             walks under a bridge stays down there; without it the deck is taken
//   groundY(x, z, y)          height of the walking surface = floorY + kerbAt (raised pavements, platforms)
//   roofY(x, z, y)            underside of the lowest deck over somebody at height y (Infinity: none)
//   bridgeOver(x, z, m)       a bridge passes above the ground there, or less than m metres beside it
//   kerbAt(x, z, y)           0, 0.15 on a pavement or kerb corner, 0.156 on a platform
//   surfaceQuality(x, z)      3 final data, 2 data with coarser parts, 1 coarse stand-in, 0 level fallback
//   surfaceRange(ring, out)   { min, max } of the surface under a polygon (flat [x, z, …])
//   surfaceNormal(x, z, out)  { x, y, z, slope } of the triangle under a point
//   drape(ring, y, out)       triangles of a flat convex polygon laid on the surface at offset y → out [x, y, z, …]
//   onCellBuilt(fn) / onCellDisposed(fn): a cell whose surface changed (better elevation data, a neighbour's map tile)
//                             is disposed and built again in the same frame; the new cell has cell.rebuilt = true
//   cell.lat                  the surface itself (js/lattice.js: heightAt, normalAt, rangeUnder, ymin, ymax, quality)
import * as THREE from '../lib/three.module.min.js';
import { CONFIG } from './config.js?v=6';
import { LON0, LAT0, worldToLonLat, lonLatToWorld, lonToTileX, latToTileY, tileXToLon, tileYToLat } from './geo.js?v=6';
import { initMeshers, buildCellMeshes, disposeCellMeshes, updateMaterials } from './meshers.js?v=6';
import { latticeSteps, quadtree, flatLattice } from './lattice.js?v=6';
import { begin, due } from './step.js?v=6';
import { drapePolygon } from './drape.js?v=6';
import { windowHeight } from './terrain.js?v=6';
import { Hydro, seatDeck, deckAt } from './water.js?v=6';
import { Tracks, isTrack } from './tracks.js?v=6';
import { trackBeds, bedAt, fenceOn } from './beds.js?v=6';
import { Streets, REACH } from './streets.js?v=6';

const K = CONFIG.CELLS;
const KEYM = 1048576;
const MAX_TILES = 8;
const BUCKET = 8;          // collision grid bucket (m)
const WALK_UNDER = 2.4;    // building parts starting at or above this height (overpasses, decks: minH is ≥ 3 m) do not block walking
const PREFETCH = 48;       // cells are requested this far beyond the view radius …
const GATE_SLACK = 40;     // … and the walk gate only waits for neighbours this far inside it
const TILE_AHEAD = 220;    // tiles are downloaded this far beyond the view radius (≈ 40 s ahead of a running player)
const WS = CONFIG.WORLD_SCALE; // 1 at true scale; the place-name distances below are written in real metres × WS
const WALL_R = 0.1;        // half thickness of an extra wall line (m)
const FENCE_R = 0.12;      // half thickness of a track-side fence (m)
const Y_SIDEWALK = 0.15, Y_PLATFORM = 0.156;
const DEM_WAIT = 7000;     // a cell waits this long (ms) for elevation tiles that are still loading, then it is built on the fallback surface
const TRACK_FLAT = 11, TRACK_BLEND = 6;      // the ground beside a track goes on at its level this far beyond the bed, and returns to the terrain over the next stretch (m) …
const RAIL_HW = 1.9;                         // half the width of a track bed (js/tileworker.js: W_RAIL)
const TRACK_REACH = 14;                      // tracks this far beyond a cell matter to the beds in it (m; js/beds.js: REACH)
const TRACK_NEAR = 0.35, TRACK_FAR = 1.1;    // … where it lies nearly at that level anyway; from this difference on it is left as it is (js/tracks.js: beds)
const REDO_HOLD = 6000;     // ms a cell with elevation tiles still failing waits after the last improvement before it is rebuilt
const REDO_SETTLE = 1500;   // ms without further news before any rebuild starts (tiles arrive in bursts: one rebuild, not one per tile)
const Q_FULL = 3;          // terrain QUALITY.FULL
const DROP = 0.7;           // from a deck nobody steps down further than this …
const STEP_UP = 0.65;       // … nor up onto one that lies higher than this
const HEAD = 1.9;           // room somebody needs below a deck (m)
const EDGE = 0.3;           // nobody comes nearer than this to the edge of a bank or of a deck (m)
const CM = 4;               // js/water.js works a cell's pixels out this many beyond its border
const PIER_H = 1.2;         // a pier that does not touch the land stands this far above the water (m)
const lineLen = (p) => { let l = 0; for (let i = 0; i + 3 < p.length; i += 2) l += Math.hypot(p[i + 2] - p[i], p[i + 3] - p[i + 1]); return l; };
const THROUGH = 100;                         // a tunnel of a street that may turn out to be none is no longer than this (m; see _through)
const DECK_T = 1, DECK_T_RAIL = 1.2, DECK_T_PATH = 0.5, DECK_T_MIN = 0.25;   // thickness of a bridge deck (m)
const NONE = [];
const DECK_RING = [1, 0, 0.5, 0.866, -0.5, 0.866, -1, 0, -0.5, -0.866, 0.5, -0.866];
const GREEN_KIND = ['park', 'wood', 'grass', 'grass', 'grass'];
const GREEN_TONE = ['park', 'wood', 'grass', 'farm', 'sand'];
const now = () => (typeof performance !== 'undefined' ? performance.now() : Date.now());
// elevation pixels needed around a cell P pixels wide: its four neighbours, and beyond them what their banks look at
const margin = (P) => P + (P >> 2);

function rectDist(c, x, z) {
  const dx = x < c.x0 ? c.x0 - x : x > c.x1 ? x - c.x1 : 0, dz = z < c.z0 ? c.z0 - z : z > c.z1 ? z - c.z1 : 0;
  return Math.sqrt(dx * dx + dz * dz);
}
function pointInRing(r, x, z) {
  let inside = false;
  const n = r.length >> 1;
  for (let i = 0, j = n - 1; i < n; j = i++) {
    const zi = r[i * 2 + 1], zj = r[j * 2 + 1];
    if ((zi > z) !== (zj > z) && x < (r[j * 2] - r[i * 2]) * (z - zi) / (zj - zi) + r[i * 2]) inside = !inside;
  }
  return inside;
}

// bounds of a line or an outline, written to o
function bounds(o, p) {
  let ax = Infinity, az = Infinity, bx = -Infinity, bz = -Infinity;
  for (let k = 0; k < p.length; k += 2) { if (p[k] < ax) ax = p[k]; if (p[k] > bx) bx = p[k]; if (p[k + 1] < az) az = p[k + 1]; if (p[k + 1] > bz) bz = p[k + 1]; }
  o.x0 = ax; o.z0 = az; o.x1 = bx; o.z1 = bz;
  return o;
}

// the part of a line { pts, y, s } between two arc lengths
function between(L, a, b) {
  const P = [], Y = [], S = L.s, n = S.length;
  const put = (s, k) => { const f = S[k + 1] > S[k] ? Math.max(0, Math.min(1, (s - S[k]) / (S[k + 1] - S[k]))) : 0; P.push(L.pts[k * 2] + (L.pts[k * 2 + 2] - L.pts[k * 2]) * f, L.pts[k * 2 + 1] + (L.pts[k * 2 + 3] - L.pts[k * 2 + 1]) * f); Y.push(L.y[k] + (L.y[k + 1] - L.y[k]) * f); };
  let k = 0;
  while (k < n - 2 && S[k + 1] <= a) k++;
  put(a, k);
  while (k < n - 2 && S[k + 1] < b - 1e-3) { k++; if (S[k] > a + 1e-3) put(S[k], k); }
  put(b, k);
  return { pts: P, y: Y };
}
// the part of a polygon (flat [x, z, …]) inside a rectangle { x0, z0, x1, z1 }
function clipRing(ring, r) {
  let a = Array.prototype.slice.call(ring);
  for (let e = 0; e < 4 && a.length >= 6; e++) {
    const b = [], m = a.length >> 1, ax = e < 2 ? 0 : 1, lim = e === 0 ? r.x0 : e === 1 ? r.x1 : e === 2 ? r.z0 : r.z1, sg = e & 1 ? -1 : 1;
    for (let i = 0, j = m - 1; i < m; j = i++) {
      const pj = (a[j * 2 + ax] - lim) * sg, pi = (a[i * 2 + ax] - lim) * sg;
      if ((pj >= 0) !== (pi >= 0)) { const t = pj / (pj - pi); b.push(a[j * 2] + (a[i * 2] - a[j * 2]) * t, a[j * 2 + 1] + (a[i * 2 + 1] - a[j * 2 + 1]) * t); }
      if (pi >= 0) b.push(a[i * 2], a[i * 2 + 1]);
    }
    a = b;
  }
  return a;
}

export class World {
  constructor(G) {
    this.G = G;
    this.cells = new Map();            // built (active) cells
    this.status = { loading: 0, failed: false, error: null };
    this.buildBudgetMs = 8;
    this.hurry = false;                // nobody sees the 3D view (title, dark screen of a trip): cells are built in larger portions
    this.lastBuildMs = 0;              // total CPU time spent meshing the most recently finished cell
    this.stats = { cellsBuilt: 0, buildMsTotal: 0, buildMsMax: 0, stepMsMax: 0 };   // stepMsMax: longest uninterrupted piece of a cell build (ms)
    this._tiles = new Map();           // key -> {key,tx,ty,state,data,error,used}
    this._inflight = 0; this._pending = 0;   // map tiles being downloaded; needed ones that are not there yet
    this.netAt = 0; this.netBytes = 0;   // when map data last arrived, and how much of it so far
    this._queue = [];                  // tiles waiting to be requested
    this._reqId = 0;
    this._worker = null;
    this._workerMode = 'none';         // 'worker' | 'main'
    this._builtCbs = [];
    this._disposedCbs = [];
    this._waiters = [];
    this._linger = [];                 // recently resolved teleport targets kept alive for a moment
    this._px = 0; this._pz = 0; this._hasPos = false;
    this._scanX = 1e12; this._scanZ = 1e12; this._dirty = true; this._frame = 0;
    this._wanted = [];                 // [{gx,gy,key,d}] unbuilt cells sorted by priority
    this._builder = null;
    this._lastUpdate = 0;
    this._pumpTimer = 0;
    this._qid = 1;
    this._town = { x: 1e12, z: 1e12, v: 0, cb: -1, name: null, label: null };
    this._tileVersion = 0;
    this._cellRectCache = new Map();
    this._tmp = { x: 0, z: 0 };
    this._hint = { x: 0, z: 0, until: 0 };   // last point a failed isReadyAt() asked about
    this._scanG = { gx: 1e9, gy: 1e9 };
    this._walls = new Map();           // extra wall lines (see setWalls)
    this._solid = null; this._escape = null;   // real building models (see setSolid)
    // terrain
    this._nCache = new Map();          // cell key → block division of its surface (kept only when derived from final elevation data)
    this._win = null;                  // scratch elevation window of the cell being built
    this._st = {}; this._st2 = {};     // scratch results of terrain.statePx
    this._demSince = new Map();        // cell key → when it started to wait for elevation data
    this._redo = new Map();            // cell key → when better elevation data for a built cell was last reported
    this._areaKey = '';                // what the terrain was last asked for
    this._baseSerial = 0;              // counts the arrivals of coarse stand-in data (see _startRebuild)
    this._lastCell = null;             // most recent answer of _cellAt
    // water and decks
    this.hydro = new Hydro(this);
    this.tracks = new Tracks(this);
    this._unsettled = new Map();       // cell key → hydro.serial it was last looked at: its water or decks rest on data still to come
    this._demNews = 0;                 // when elevation data last arrived
    this._check = null;                // the cell being looked at (see _recheck)
    this._nDecks = 0;                  // decks in all standing cells
    this._dk = { top: 0, deck: null, street: 0, roof: 0, slab: 0, over: null };   // answer of _decksAt
    this._do = { d: 0, e: 0, over: 0, end: 0, i: 0, t: 0 };   // scratch of deckAt
    this.terrainStats = { fallbackBuilds: 0, rebuilds: 0, latticeMs: 0, lattices: 0 };
  }

  // ------------------------------------------------------------------ public API
  async init() {
    try { this._ensureWorker(); } catch (e) { /* created lazily on first use instead */ }
    const t = this.G && this.G.terrain;
    if (t && t.on && !this._terrainHooked) { this._terrainHooked = true; t.on('update', (e) => this._onTerrain(e)); }
  }
  onCellBuilt(fn) { this._builtCbs.push(fn); this.cells.forEach((c) => { try { fn(c); } catch (e) { console.error(e); } }); }
  onCellDisposed(fn) { this._disposedCbs.push(fn); }

  update(px, pz) {
    this._px = px; this._pz = pz; this._hasPos = true;
    this._lastUpdate = now();
    this._tick(this.hurry ? 3 * this.buildBudgetMs : this.buildBudgetMs);
  }

  /**
   * True when the cell under (x,z) is built and its neighbours well inside the view radius are standing.
   * Cells are requested PREFETCH m beyond the view radius and only required GATE_SLACK m inside it, so anything
   * this gate can wait for was asked for ~90 m earlier; a failed query also registers the point as a loading
   * target, which guarantees that whatever is missing gets loaded even if the caller never moves closer.
   * reach: only what lies as near as that counts (m).
   */
  isReadyAt(x, z, reach = Infinity) {
    if (this._ready(x, z, Math.min(reach, this._viewRadius() - GATE_SLACK))) return true;
    const h = this._hint;
    if (now() > h.until || Math.abs(h.x - x) > 2 || Math.abs(h.z - z) > 2) this._dirty = true;
    h.x = x; h.z = z; h.until = now() + 2500;
    return false;
  }
  _ready(x, z, rad) {
    const g = this._cellCoord(x, z), gx = g.gx, gy = g.gy;
    if (!this.cells.has(gx * KEYM + gy)) return false;
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      if (!dx && !dy) continue;
      if (rectDist(this._cellRect(gx + dx, gy + dy), x, z) > rad) continue;
      if (!this.cells.has((gx + dx) * KEYM + gy + dy)) return false;
    }
    return true;
  }
  // cells of the block around (x, z) that an arrival waits for: [standing, all]
  _progress(x, z, reach = Infinity) {
    const g = this._cellCoord(x, z), rad = Math.min(reach, this._viewRadius() - GATE_SLACK);
    let n = 0, all = 0;
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      if ((dx || dy) && rectDist(this._cellRect(g.gx + dx, g.gy + dy), x, z) > rad) continue;
      all++; if (this.cells.has((g.gx + dx) * KEYM + g.gy + dy)) n++;
    }
    return [n, all];
  }
  // arrival points (spawn, fast travel, train): everything inside the view radius stands, so nobody arrives in a void
  _arrived(x, z, reach = Infinity) { return this._ready(x, z, Math.min(reach, this._viewRadius())); }

  whenReadyAt(x, z, reach) {
    if (this._arrived(x, z, reach)) { if (reach === undefined) this._addLinger(x, z); return Promise.resolve(); }
    return new Promise((resolve, reject) => {
      this._waiters.push({ x, z, reach, resolve, reject });
      this._dirty = true;
      this._startPump();
    });
  }

  /** Nobody waits for the arrival at (x, z) any more (see whenReadyAt). */
  forget(x, z) {
    for (let i = this._waiters.length - 1; i >= 0; i--) { const w = this._waiters[i]; if (w.x === x && w.z === z) { this._waiters.splice(i, 1); w.reject(new Error('called off')); } }
    this._hint.until = 0; this._dirty = true;
  }
  /**
   * Somebody waits for an arrival, and map or elevation data it rests on is still on its way: other downloads (the real
   * buildings) leave the link to it.
   */
  groundFirst() {
    if (!this._waiters.length) return false;
    const t = this.G && this.G.terrain;
    return this._pending > 0 || !!(t && t.busy);
  }
  /** Asks again for the map tiles that failed, and for those that have been loading for a while without a sign of life. */
  retry() {
    this._tiles.forEach((t, key) => {
      if (t.state === 'loading' && now() - Math.max(t.since, this.netAt) > 5000) this._drop(t);
      else if (t.state === 'failed') this._tiles.delete(key);
    });
    this.status.failed = false; this.status.error = null;
    this._dirty = true;
    if (this._waiters.length) this._startPump();
  }

  /**
   * Pushes a circle out of buildings and walls, off the water, back from the edge of a bank and between the railings of a
   * bridge. y: height of the feet; without it a bridge counts for the way it carries, whatever passes below. Returns a new
   * { x, z }, with stop = true where there is no going on that way (too little room under a deck).
   */
  collide(x, z, r, y) {
    let px = x, pz = z;
    for (let it = 0; it < 3; it++) {
      const qid = ++this._qid;
      let moved = false;
      for (const cell of this.cells.values()) {
        const col = cell._col;
        if (!col || px + r < col.x0 || px - r > col.x1 || pz + r < col.z0 || pz - r > col.z1) continue;
        const bx0 = Math.max(0, Math.floor((px - r - col.x0) / BUCKET)), bx1 = Math.min(col.nx - 1, Math.floor((px + r - col.x0) / BUCKET));
        const bz0 = Math.max(0, Math.floor((pz - r - col.z0) / BUCKET)), bz1 = Math.min(col.nz - 1, Math.floor((pz + r - col.z0) / BUCKET));
        for (let bz = bz0; bz <= bz1; bz++) for (let bx = bx0; bx <= bx1; bx++) {
          const bi = bz * col.nx + bx;
          for (let k = col.start[bi]; k < col.start[bi + 1]; k++) {
            const b = cell.buildings[col.items[k]];
            if (b._q === qid || b.pass) continue;   // (pass: a real model stands in its place and brings its own collision)
            b._q = qid;
            if (y !== undefined && b.baseY + b.h < y - 0.3) continue;   // (a roof below the bridge somebody walks on)
            if (px + r < b._x0 || px - r > b._x1 || pz + r < b._z0 || pz - r > b._z1) continue;
            const res = this._probe(b, cell.tileRect, px, pz);
            if (res.d === Infinity) continue;
            if (res.inside) {
              let dx = res.qx - px, dz = res.qz - pz, d = Math.sqrt(dx * dx + dz * dz);
              if (d < 1e-5) { dx = res.nx; dz = res.nz; d = 1; }
              px = res.qx + dx / d * (r + 0.02); pz = res.qz + dz / d * (r + 0.02);
              moved = true;
            } else if (res.d < r) {
              let dx = px - res.qx, dz = pz - res.qz, d = res.d;
              if (d < 1e-5) { dx = res.nx; dz = res.nz; d = 1; }
              px = res.qx + dx / d * (r + 0.002); pz = res.qz + dz / d * (r + 0.002);
              moved = true;
            }
          }
        }
      }
      const f = this._fencePush(px, pz, r, y);
      if (f) { px = f.x; pz = f.z; moved = true; }
      const c = this._columnPush(px, pz, r, y);
      if (c) { px = c.x; pz = c.z; moved = true; }
      if (this._walls.size) { const w = this._wallPush(px, pz, r); if (w) { px = w.x; pz = w.z; moved = true; } }
      if (!moved) break;
    }
    // well inside a real building model (arrived there, or the model appeared around this spot): out to open ground
    if (this._solid && this._solid(px, pz)) {
      const e = this._escape(px, pz);
      if (e) { px = e.x; pz = e.z; const w2 = this._walls.size ? this._wallPush(px, pz, r) : null; if (w2) { px = w2.x; pz = w2.z; } }
    }
    const w = this._keep(px, pz, y);
    if (!w) return { x: px, z: pz };
    // (between two waters, at the tip of a pier: no dry place where it leads)
    const lost = !w.stop && y !== undefined && this._wetAt(w.x, w.z) && !(this._nDecks && this._decksAt(w.x, w.z, y, 0).top >= y - DROP);
    return { x: w.x, z: w.z, stop: w.stop || lost };
  }

  /** True if a circle overlaps a building (pass water=true to also treat open water as blocked). */
  isBlocked(x, z, r, water, y) {
    r = r || 0;
    const qid = ++this._qid;
    for (const cell of this.cells.values()) {
      const col = cell._col;
      if (!col || x + r < col.x0 || x - r > col.x1 || z + r < col.z0 || z - r > col.z1) continue;
      const bx0 = Math.max(0, Math.floor((x - r - col.x0) / BUCKET)), bx1 = Math.min(col.nx - 1, Math.floor((x + r - col.x0) / BUCKET));
      const bz0 = Math.max(0, Math.floor((z - r - col.z0) / BUCKET)), bz1 = Math.min(col.nz - 1, Math.floor((z + r - col.z0) / BUCKET));
      for (let bz = bz0; bz <= bz1; bz++) for (let bx = bx0; bx <= bx1; bx++) {
        const bi = bz * col.nx + bx;
        for (let k = col.start[bi]; k < col.start[bi + 1]; k++) {
          const b = cell.buildings[col.items[k]];
          if (b._q === qid || b.pass) continue;
          b._q = qid;
          if (x + r < b._x0 || x - r > b._x1 || z + r < b._z0 || z - r > b._z1) continue;
          if (y !== undefined && b.baseY + b.h < y - 0.3) continue;   // (a roof below the bridge at height y)
          const res = this._probe(b, cell.tileRect, x, z);
          if (res.inside || res.d < r) return true;
        }
      }
    }
    if (this._columnPush(x, z, r, y, true)) return true;
    if (this._walls.size && this._wallPush(x, z, r, true)) return true;
    if (this._solid && this._solid(x, z)) return true;
    if (water && this.isWater(x, z)) return true;
    return false;
  }

  /** The built cell containing (x,z), or null. */
  cellAt(x, z) { return this._cellAt(x, z); }
  /** True if (x,z) lies inside a solid building footprint of the map data (shown or hidden), or within r of one of its walls. */
  inFootprint(x, z, r) {
    r = r || 0;
    const qid = ++this._qid;
    for (const cell of this.cells.values()) {
      const col = cell._col;
      if (!col || x + r < col.x0 || x - r > col.x1 || z + r < col.z0 || z - r > col.z1) continue;
      const bx0 = Math.max(0, Math.floor((x - r - col.x0) / BUCKET)), bx1 = Math.min(col.nx - 1, Math.floor((x + r - col.x0) / BUCKET));
      const bz0 = Math.max(0, Math.floor((z - r - col.z0) / BUCKET)), bz1 = Math.min(col.nz - 1, Math.floor((z + r - col.z0) / BUCKET));
      for (let bz = bz0; bz <= bz1; bz++) for (let bx = bx0; bx <= bx1; bx++) {
        const bi = bz * col.nx + bx;
        for (let k = col.start[bi]; k < col.start[bi + 1]; k++) {
          const b = cell.buildings[col.items[k]];
          if (b._q === qid) continue;
          b._q = qid;
          if (x + r < b._x0 || x - r > b._x1 || z + r < b._z0 || z - r > b._z1) continue;
          const res = this._probe(b, cell.tileRect, x, z);
          if (res.inside || res.d < r) return true;
        }
      }
    }
    return false;
  }

  /**
   * Does the ground or a building of the map data (shown, or with a real model in its place) stand between two points? The
   * line is looked at every 2.5 m; a building around the first point does not count, bridges and trees are left out.
   */
  hides(ax, ay, az, bx, by, bz) {
    const dx = bx - ax, dy = by - ay, dz = bz - az, n = Math.ceil(Math.sqrt(dx * dx + dz * dz) / 2.5);
    for (const cell of this.cells.values()) {
      const col = cell._col;
      if (!col) continue;
      let t0 = 0, t1 = 1;                                    // the part of the line that passes over the buildings of this cell
      if (dx !== 0) { const p = (col.x0 - ax) / dx, q = (col.x1 - ax) / dx; t0 = Math.max(t0, Math.min(p, q)); t1 = Math.min(t1, Math.max(p, q)); } else if (ax < col.x0 || ax > col.x1) continue;
      if (dz !== 0) { const p = (col.z0 - az) / dz, q = (col.z1 - az) / dz; t0 = Math.max(t0, Math.min(p, q)); t1 = Math.min(t1, Math.max(p, q)); } else if (az < col.z0 || az > col.z1) continue;
      for (let i = Math.max(1, Math.ceil(t0 * n)), e = Math.min(n - 1, Math.floor(t1 * n)); i <= e; i++) {
        const t = i / n, x = ax + dx * t, y = ay + dy * t, z = az + dz * t;
        const u = Math.min(col.nx - 1, Math.max(0, Math.floor((x - col.x0) / BUCKET))), v = Math.min(col.nz - 1, Math.max(0, Math.floor((z - col.z0) / BUCKET))), bi = v * col.nx + u;
        for (let k = col.start[bi]; k < col.start[bi + 1]; k++) {
          const b = cell.buildings[col.items[k]];
          if (y < b.baseY + b.h && this._within(b, x, z) && !this._within(b, ax, az)) return true;
        }
      }
    }
    for (let i = 1; i < n; i++) { const t = i / n; if (this.terrainY(ax + dx * t, az + dz * t) > ay + dy * t) return true; }
    return false;
  }
  _within(b, x, z) {
    if (x < b._x0 || x > b._x1 || z < b._z0 || z > b._z1 || !pointInRing(b.ring, x, z)) return false;
    for (let i = 0; i < b.holes.length; i++) if (pointInRing(b.holes[i], x, z)) return false;
    return true;
  }

  /**
   * Real building models: solid(x,z) → true well inside one, escape(x,z) → nearest open ground {x,z}|null.
   * Used by collide / isBlocked in addition to the wall lines below.
   */
  setSolid(solid, escape) { this._solid = solid || null; this._escape = escape || null; }
  /**
   * Extra walls: ground-level wall lines of the real building models on screen, so that nobody walks through them
   * (the generated buildings they replace are marked `pass` and stop blocking). set = { x0,z0,x1,z1 (world bounds), ox, oz, items: Float64Array [x0,z0,x1,z1,first,count]×n
   * (world bounds of one building + its range in segs), segs: Float32Array [x0,z0,x1,z1]×m relative to ox/oz }; null removes.
   */
  setWalls(key, set) { if (set && set.items.length) this._walls.set(key, set); else this._walls.delete(key); }
  /** Distance from (x, z) to the nearest wall of a real building model, at most `most`. */
  wallDist(x, z, most) {
    let m = most * most;
    for (const w of this._walls.values()) {
      if (x + most < w.x0 || x - most > w.x1 || z + most < w.z0 || z - most > w.z1) continue;
      const it = w.items, sg = w.segs, lx = x - w.ox, lz = z - w.oz;
      for (let i = 0; i < it.length; i += 6) {
        if (x + most < it[i] || x - most > it[i + 2] || z + most < it[i + 1] || z - most > it[i + 3]) continue;
        for (let k = it[i + 4] * 4, e = k + it[i + 5] * 4; k < e; k += 4) {
          const ex = sg[k + 2] - sg[k], ez = sg[k + 3] - sg[k + 1], l2 = ex * ex + ez * ez;
          let t = l2 > 0 ? ((lx - sg[k]) * ex + (lz - sg[k + 1]) * ez) / l2 : 0; t = t < 0 ? 0 : t > 1 ? 1 : t;
          const ox = lx - sg[k] - ex * t, oz = lz - sg[k + 1] - ez * t, d = ox * ox + oz * oz;
          if (d < m) m = d;
        }
      }
    }
    return Math.sqrt(m);
  }
  // pushes a circle off the extra walls it overlaps; returns the corrected point or null (test = only report a hit)
  _wallPush(x, z, r, test) {
    const rr = r + WALL_R;
    let hit = false, px = x, pz = z;
    for (const w of this._walls.values()) {
      if (px + rr < w.x0 || px - rr > w.x1 || pz + rr < w.z0 || pz - rr > w.z1) continue;
      const it = w.items, sg = w.segs, lx = px - w.ox, lz = pz - w.oz;
      let qx = lx, qz = lz;
      for (let i = 0; i < it.length; i += 6) {
        if (px + rr < it[i] || px - rr > it[i + 2] || pz + rr < it[i + 1] || pz - rr > it[i + 3]) continue;
        for (let k = it[i + 4] * 4, e = k + it[i + 5] * 4; k < e; k += 4) {
          const ax = sg[k], az = sg[k + 1], ex = sg[k + 2] - ax, ez = sg[k + 3] - az, l2 = ex * ex + ez * ez;
          let t = l2 > 0 ? ((qx - ax) * ex + (qz - az) * ez) / l2 : 0; t = t < 0 ? 0 : t > 1 ? 1 : t;
          const cx = ax + ex * t, cz = az + ez * t;
          let ox = qx - cx, oz = qz - cz, d = Math.sqrt(ox * ox + oz * oz);
          if (d >= rr) continue;
          if (test) return true;
          if (d < 1e-5) { const l = Math.sqrt(l2) || 1; ox = ez / l; oz = -ex / l; d = 1; }
          qx = cx + ox / d * (rr + 0.002); qz = cz + oz / d * (rr + 0.002);
          hit = true;
        }
      }
      px = qx + w.ox; pz = qz + w.oz;
    }
    if (!hit) return null;
    const out = this._wp || (this._wp = { x: 0, z: 0 });
    out.x = px; out.z = pz;
    return out;
  }

  // pushes a circle off the columns of viaducts it overlaps (cell.columns, see js/meshers.js buildDeck); returns the
  // corrected point or null (test = only report a hit). y: where its feet are; a column ends below its viaduct.
  _columnPush(x, z, r, y, test) {
    let hit = false, px = x, pz = z;
    for (const cell of this.cells.values()) {
      const bb = cell._cbb;
      if (!bb || px + r < bb[0] || px - r > bb[2] || pz + r < bb[1] || pz - r > bb[3]) continue;
      for (const c of cell.columns) {
        const dx = px - c.x, dz = pz - c.z, u = dx * c.ux + dz * c.uz, v = dx * c.uz - dz * c.ux;
        const eu = Math.abs(u) - c.a, ev = Math.abs(v) - c.w;
        if (eu >= r || ev >= r || (eu > 0 && ev > 0 && eu * eu + ev * ev >= r * r) || (y !== undefined && c.y1 < y + 0.3)) continue;
        if (test) return true;
        let nu = u, nv = v;
        if (eu > 0 && ev > 0) { const k = (r + 0.002) / Math.sqrt(eu * eu + ev * ev); nu = Math.sign(u) * (c.a + eu * k); nv = Math.sign(v) * (c.w + ev * k); }
        else if (eu > ev) nu = (u < 0 ? -1 : 1) * (c.a + r + 0.002);
        else nv = (v < 0 ? -1 : 1) * (c.w + r + 0.002);
        px = c.x + nu * c.ux + nv * c.uz; pz = c.z + nu * c.uz - nv * c.ux;
        hit = true;
      }
    }
    if (!hit) return null;
    const out = this._cp || (this._cp = { x: 0, z: 0 });
    out.x = px; out.z = pz;
    return out;
  }

  /** Nearest free point on a walkable road/path of the loaded cells (kerb side where the road has a sidewalk). */
  nearestWalkable(x, z) {
    const cand = [];
    for (const cell of this.cells.values()) {
      for (const rd of cell.roads) {
        if (rd.tunnel || rd.elev || rd.cls === 'motorway' || rd.cls === 'rail' || rd.cls === 'transit' || rd.sub === 'platform') continue;
        const p = rd.pts, n = p.length >> 1;
        let bd = Infinity, bx = 0, bz = 0, bux = 0, buz = 0;
        for (let i = 0; i < n - 1; i++) {
          const ax = p[i * 2], az = p[i * 2 + 1], ex = p[i * 2 + 2] - ax, ez = p[i * 2 + 3] - az, l2 = ex * ex + ez * ez;
          if (l2 < 1e-6) continue;
          let t = ((x - ax) * ex + (z - az) * ez) / l2; t = t < 0 ? 0 : t > 1 ? 1 : t;
          const cx = ax + ex * t, cz = az + ez * t, d = (cx - x) * (cx - x) + (cz - z) * (cz - z);
          if (d < bd) { bd = d; bx = cx; bz = cz; const l = Math.sqrt(l2); bux = ex / l; buz = ez / l; }
        }
        if (bd < Infinity) cand.push({ d: Math.sqrt(bd), x: bx, z: bz, ux: bux, uz: buz, rd });
      }
    }
    if (!cand.length) return null;
    cand.sort((a, b) => a.d - b.d);
    // a standing spot beside centreline point (cx,cz) of road rd: sidewalk centre, the painted margin of a narrow street, or the path itself
    const spot = (rd, cx, cz, ux, uz) => {
      let off = 0;
      if (rd.cls !== 'path' && rd.cls !== 'service') off = rd.sidewalk > 0 ? rd.width / 2 + rd.sidewalk * 0.5 : Math.max(0, rd.width / 2 - 0.8);
      if (off > 0) {
        const lx = uz, lz = -ux; // left of travel direction
        let side = ((x - cx) * lx + (z - cz) * lz) >= 0 ? 1 : -1;
        if (rd.swSide === 1) side = 1;
        for (let k = 0; k < 2; k++) {
          const qx = cx + lx * off * side, qz = cz + lz * off * side;
          if (!this.isBlocked(qx, qz, 0.6, true) && this._cellAt(qx, qz)) return { x: qx, z: qz };
          if (rd.swSide === 1) break;
          side = -side;
        }
      }
      if (!this.isBlocked(cx, cz, 0.5, true) && this._cellAt(cx, cz)) return { x: cx, z: cz };
      return null;
    };
    let best = null, bestD = Infinity;
    for (let i = 0; i < cand.length; i++) {
      const c = cand[i], p = spot(c.rd, c.x, c.z, c.ux, c.uz);
      if (p) { best = p; bestD = c.d; break; }
    }
    if (best && bestD < 6) return best;
    // the closest points of nearer ways are inside buildings (station concourses, arcades): walk along those ways instead
    const STEP = 4;
    for (let i = 0; i < cand.length; i++) {
      const c = cand[i];
      if (c.d >= bestD) break;
      const p = c.rd.pts, n = p.length >> 1;
      for (let k = 0; k < n - 1; k++) {
        const ax = p[k * 2], az = p[k * 2 + 1], ex = p[k * 2 + 2] - ax, ez = p[k * 2 + 3] - az, l = Math.sqrt(ex * ex + ez * ez);
        if (l < 1e-3) continue;
        const m = Math.max(1, Math.ceil(l / STEP));
        for (let q = 0; q <= m; q++) {
          const sx = ax + ex * q / m, sz = az + ez * q / m, d = Math.sqrt((sx - x) * (sx - x) + (sz - z) * (sz - z));
          if (d >= bestD) continue;
          const sp = spot(c.rd, sx, sz, ex / l, ez / l);
          if (sp) { best = sp; bestD = d; }
        }
      }
    }
    return best;
  }

  /** Height of the ground (world y) as drawn: the lattice triangles of the cell under the point, or the bed of a track there. */
  terrainY(x, z) {
    const c = this._cellAt(x, z);
    if (c) { if (c.beds && c.beds.cut) { const y = bedAt(c.beds, x, z); if (y === y) return y; } return c.lat.heightAt(x, z); }
    const t = this.G && this.G.terrain;
    return t && t.heightAt ? t.heightAt(x, z) : 0;
  }
  /**
   * What somebody at (x, z) stands on: a bridge deck, else the ground. y: height of the feet, which decides between a
   * bridge and what lies below it (nobody climbs more than a step onto a deck); without it the deck is taken.
   */
  floorY(x, z, y) {
    const g = this.terrainY(x, z);
    if (!this._nDecks) return g;
    const t = this._decksAt(x, z, y, 0).top;
    return t > g || (t > -Infinity && this._wetAt(x, z)) ? t : g;
  }
  // heights of the bridges at a place that can carry somebody, the highest first (those a step apart count as one)
  _deckLevels(x, z) {
    const O = this._do, g = this._cellCoord(x, z), H = [];
    if (this._nDecks) for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      const cell = this.cells.get((g.gx + dx) * KEYM + g.gy + dy);
      if (cell) for (const d of cell.decks) {
        if (d.rail || x < d.x0 || x > d.x1 || z < d.z0 || z > d.z1) continue;
        if (d.ring) { if (pointInRing(d.ring, x, z)) H.push(d.at ? d.at(x, z) : d.y); continue; }
        const h = deckAt(d.pts, d.ey, x, z, O);
        if (!(O.over > 0.02 && O.end) && O.e <= (O.d >= 0 ? d.l : d.r)) H.push(h);
      }
    }
    H.sort((a, b) => b - a);
    let n = 0;
    for (const h of H) if (!n || H[n - 1] - h > STEP_UP) H[n++] = h;
    H.length = n;
    return H;
  }
  /**
   * What carries somebody whose feet are at height y: { ground: not a bridge, above: the number of bridges above him }.
   * floorOf() finds the same again when the ground was rebuilt on better elevation data, whatever height it has now.
   */
  standing(x, z, y) {
    const H = this._deckLevels(x, z);
    let above = 0;
    while (above < H.length && H[above] > y + STEP_UP) above++;
    return { ground: !(above < H.length && (H[above] > this.terrainY(x, z) || this._wetAt(x, z))), above };
  }
  floorOf(x, z, on) {
    if (!on || !on.above) return this.floorY(x, z);        // (open sky above him: if there is a bridge now, he was on it)
    if (on.ground) return this.terrainY(x, z);
    const H = this._deckLevels(x, z);
    return H.length ? H[Math.min(on.above, H.length - 1)] : this.terrainY(x, z);
  }
  /** Underside of the lowest deck above somebody whose feet are at height y (Infinity: open sky). */
  roofY(x, z, y) { return this._nDecks ? this._decksAt(x, z, y, 0).roof : Infinity; }
  /** Does a bridge pass above the ground at (x, z), or less than m beside it? (No place for a tree or a lamp.) */
  bridgeOver(x, z, m) {
    if (!this._nDecks) return false;
    const O = this._do, c = this._cellCoord(x, z);
    let g = NaN;
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      const cell = this.cells.get((c.gx + dx) * KEYM + c.gy + dy);
      if (cell) for (const d of cell.decks) {
        if (x < d.x0 - m || x > d.x1 + m || z < d.z0 - m || z > d.z1 + m) continue;
        let h = d.y;
        if (d.ring) { if (!pointInRing(d.ring, x, z)) continue; if (d.at) h = d.at(x, z); }
        else { h = deckAt(d.pts, d.ey, x, z, O); if ((O.end && O.over > m) || O.e > (O.d >= 0 ? d.l : d.r) + m) continue; }
        if (g !== g) g = this.terrainY(x, z);
        if (h > g + 0.5) return true;
      }
    }
    return false;
  }
  /** Height of the walking surface: the floor plus raised sidewalks, kerb corners and station platforms. */
  groundY(x, z, y) { return this.floorY(x, z, y) + this.kerbAt(x, z, y); }
  /** What stands on the floor under a walker: 0.15 on a sidewalk or kerb corner, 0.156 on a platform, else 0. */
  kerbAt(x, z, y) {
    const own = this._cellAt(x, z);
    if (!own) return 0;
    const gx = own.gx, gy = own.gy;
    // on a deck only its own pavement counts, below one only those on the ground: 0 any, 1 carried, 2 not carried
    let lvl = 0, h = Y_SIDEWALK, plate = null;
    if (this._nDecks) {
      const d = this._decksAt(x, z, y, 0);
      if (d.deck) plate = d.deck.ar;
      lvl = d.top > -Infinity ? 1 : d.roof < Infinity ? 2 : 0;
      if (lvl === 1 && d.street < d.top) h = Math.max(0, d.street + Y_SIDEWALK - d.top);   // (on a footway of its own beside the street, or a plate: the pavement below it shows as far as it is higher)
    }
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      const cell = (dx || dy) ? this.cells.get((gx + dx) * KEYM + gy + dy) : own;
      if (!cell || (cell !== own && rectDist(cell, x, z) > 16)) continue;
      if (this._onSidewalk(cell, x, z, lvl)) return h;
    }
    const ar = own.areas;
    for (let i = 0; i < ar.length; i++) if (ar[i].kind === 'platform' && (lvl !== 1 || ar[i] === plate) && pointInRing(ar[i].ring, x, z)) return Y_PLATFORM;
    return 0;
  }
  /**
   * How good the surface under a point is: 3 = final elevation data, 2 = data with coarser parts (final data on its
   * way), 1 = the coarse stand-in raster, 0 = level fallback (no elevation data could be had).
   */
  surfaceQuality(x, z) {
    const c = this._cellAt(x, z);
    if (c) return c.terrainQuality;
    const t = this.G && this.G.terrain;
    return t && t.qualityAt ? t.qualityAt(x, z) : 0;
  }
  /**
   * Lowest and highest surface height under a polygon (ring: flat [x, z, …] world coordinates, closed implicitly),
   * written to out { min, max }. Exact where cells are built; elsewhere the elevation data at the vertices answers.
   */
  surfaceRange(ring, out = {}) {
    const m = ring.length >> 1;
    let bx0 = Infinity, bz0 = Infinity, bx1 = -Infinity, bz1 = -Infinity, lo = Infinity, hi = -Infinity;
    for (let i = 0; i < m; i++) { const x = ring[i * 2], z = ring[i * 2 + 1]; if (x < bx0) bx0 = x; if (x > bx1) bx1 = x; if (z < bz0) bz0 = z; if (z > bz1) bz1 = z; }
    const g0 = this._cellCoord(bx0, bz0), gx0 = g0.gx, gy0 = g0.gy, g1 = this._cellCoord(bx1, bz1), gx1 = g1.gx, gy1 = g1.gy;
    const r = this._rng || (this._rng = { min: 0, max: 0 });
    let open = false;
    for (let gy = gy0; gy <= gy1; gy++) for (let gx = gx0; gx <= gx1; gx++) {
      const cell = this.cells.get(gx * KEYM + gy);
      if (!cell) { open = true; continue; }
      const part = gx0 === gx1 && gy0 === gy1 ? ring : clipRing(ring, cell.lat);
      if (part.length < 6) continue;
      cell.lat.rangeUnder(part, r);
      if (r.min < lo) lo = r.min;
      if (r.max > hi) hi = r.max;
    }
    if (open || lo === Infinity) for (let i = 0; i < m; i++) { const y = this.terrainY(ring[i * 2], ring[i * 2 + 1]); if (y < lo) lo = y; if (y > hi) hi = y; }
    out.min = lo; out.max = hi;
    return out;
  }
  /** Unit normal of the surface triangle under a point, written to out { x, y, z, slope } (slope = rise / run). */
  surfaceNormal(x, z, out = {}) {
    const c = this._cellAt(x, z);
    if (c) return c.lat.normalAt(x, z, out);
    const t = this.G && this.G.terrain;
    if (t && t.normalAt) { t.normalAt(x, z, out); out.slope = out.y > 1e-6 ? Math.sqrt(Math.max(0, 1 - out.y * out.y)) / out.y : 1e6; }
    else { out.x = 0; out.y = 1; out.z = 0; out.slope = 0; }
    return out;
  }
  /**
   * Lays a flat convex polygon on the surface (paint, decals): ring = flat [x, z, …] world coordinates, y = offset above
   * the ground. Appends triangles [x, y, z] × 3 (world coordinates, facing up, cut along the lattice lines so they lie
   * exactly parallel to the drawn ground) to `out` and returns it. Parts over cells that are not built are left out.
   */
  drape(ring, y = 0, out = []) {
    const m = ring.length >> 1;
    let bx0 = Infinity, bz0 = Infinity, bx1 = -Infinity, bz1 = -Infinity;
    for (let i = 0; i < m; i++) { const x = ring[i * 2], z = ring[i * 2 + 1]; if (x < bx0) bx0 = x; if (x > bx1) bx1 = x; if (z < bz0) bz0 = z; if (z > bz1) bz1 = z; }
    const g0 = this._cellCoord(bx0, bz0), gx0 = g0.gx, gy0 = g0.gy, g1 = this._cellCoord(bx1, bz1), gx1 = g1.gx, gy1 = g1.gy;
    for (let gy = gy0; gy <= gy1; gy++) for (let gx = gx0; gx <= gx1; gx++) {
      const cell = this.cells.get(gx * KEYM + gy);
      if (cell) drapePolygon(cell.lat, ring, y, out);
    }
    return out;
  }
  _onSidewalk(cell, x, z, lvl) {
    const walks = cell.walks;
    let bb = cell._wkbb;
    if (!bb) {
      bb = cell._wkbb = new Float64Array(walks.length * 4);
      for (let i = 0; i < walks.length; i++) {
        const w = walks[i], p = w.pts, m = w.hw + w.sw + 0.05;
        let x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity;
        for (let k = 0; k < p.length; k += 2) { if (p[k] < x0) x0 = p[k]; if (p[k] > x1) x1 = p[k]; if (p[k + 1] < z0) z0 = p[k + 1]; if (p[k + 1] > z1) z1 = p[k + 1]; }
        bb[i * 4] = x0 - m; bb[i * 4 + 1] = z0 - m; bb[i * 4 + 2] = x1 + m; bb[i * 4 + 3] = z1 + m;
      }
    }
    for (let i = 0; i < walks.length; i++) {
      if (x < bb[i * 4] || x > bb[i * 4 + 2] || z < bb[i * 4 + 1] || z > bb[i * 4 + 3]) continue;
      const w = walks[i], p = w.pts, n = p.length >> 1, lo = w.hw, hi = w.hw + w.sw;
      if (lvl && (w.di >= 0) !== (lvl === 1)) continue;
      for (let k = 0; k < n - 1; k++) {
        const ax = p[k * 2], az = p[k * 2 + 1], ex = p[k * 2 + 2] - ax, ez = p[k * 2 + 3] - az, l2 = ex * ex + ez * ez;
        if (l2 < 1e-6) continue;
        const t = ((x - ax) * ex + (z - az) * ez) / l2, l = Math.sqrt(l2);
        const lat = ((x - ax) * ez - (z - az) * ex) / l * w.side; // > 0 on the strip's side of the centreline
        if (lat <= 0) continue;
        if (t >= 0 && t <= 1) { if (lat >= lo && lat <= hi) return true; continue; }
        // beyond a bend the strip is the wedge around the shared vertex; strips stop square at their two ends
        if ((t < 0 && k === 0) || (t > 1 && k === n - 2)) continue;
        const vx = t < 0 ? ax : ax + ex, vz = t < 0 ? az : az + ez, d = Math.sqrt((x - vx) * (x - vx) + (z - vz) * (z - vz));
        if (d >= lo && d <= hi) return true;
      }
    }
    for (const pt of lvl === 1 ? [cell.patchesUp] : lvl === 2 || !cell.patchesUp.length ? [cell.patches] : [cell.patches, cell.patchesUp]) for (let o = 0; o + 11 < pt.length; o += 12) {
      let inside = false;
      for (let i = 0, j = 5; i < 6; j = i++) {
        const zi = pt[o + i * 2 + 1], zj = pt[o + j * 2 + 1];
        if ((zi > z) !== (zj > z) && x < (pt[o + j * 2] - pt[o + i * 2]) * (z - zi) / (zj - zi) + pt[o + i * 2]) inside = !inside;
      }
      if (inside) return true;
    }
    return false;
  }

  /**
   * Town name for the HUD: the place label (neighbourhood / chome preferred, district names when clearly closer)
   * nearest to the point within 700 real metres. `accept(place)` may veto labels (e.g. labels lying in another ward).
   * The current name is kept until another label is clearly closer, so it does not flicker on boundaries.
   */
  townAt(x, z, accept) {
    const t = this._town;
    if (t.v === this._tileVersion && t.cb === this.stats.cellsBuilt && Math.abs(t.x - x) < 4 && Math.abs(t.z - z) < 4) return t.name;
    const list = this._townList || (this._townList = []);
    list.length = 0;
    this._tiles.forEach((tile) => {
      if (!tile.data) return;
      const pl = tile.data.places;
      for (let i = 0; i < pl.length; i++) {
        const p = pl[i], d = (p.x - x) * (p.x - x) + (p.z - z) * (p.z - z);
        if (d > 490000 * WS * WS) continue; // 700 real metres
        const c = p.cls;
        if (c === 'neighbourhood') list.push({ p, s: Math.sqrt(d) });
        else if (c === 'quarter' || c === 'suburb' || c === 'village' || c === 'hamlet') list.push({ p, s: Math.sqrt(d) / 0.6 }); // districts win only when clearly nearer
      }
    });
    list.sort((a, b) => a.s - b.s);
    // town boundaries follow railways and rivers far more often than they cut across them: a label on the other side
    // of the tracks or of open water is treated as 1.6 × further away (checked for the nearest few labels only)
    const m = Math.min(list.length, 6);
    for (let i = 0; i < m; i++) { const e = list[i]; if (e.s < 900 * WS && this._separated(x, z, e.p.x, e.p.z)) e.s *= 1.6; }
    list.sort((a, b) => a.s - b.s);
    const ok = (p) => { if (!accept) return true; try { return accept(p) !== false; } catch (e) { return true; } };
    let pick = null, ps = Infinity;
    for (let i = 0; i < list.length; i++) if (ok(list[i].p)) { pick = list[i].p; ps = list[i].s; break; }
    if (pick && pick.cls !== 'neighbourhood') {
      // a district name won: when the nearest chome label belongs to that district, show the chome (銀座 → 銀座四丁目)
      for (let i = 0; i < list.length; i++) {
        const p = list[i].p;
        if (p.cls !== 'neighbourhood' || !ok(p)) continue;
        if (p.name.length > pick.name.length && p.name.indexOf(pick.name) === 0) { pick = p; ps = Math.min(ps, list[i].s); }
        break;
      }
    }
    // hysteresis: stay with the current label unless the new one is ≥ 20 % (at most 25 m) closer
    const jumped = Math.abs(t.x - x) > 150 * WS || Math.abs(t.z - z) > 150 * WS;
    if (t.label && pick && !jumped && pick.name !== t.label.name) {
      let cs = Infinity;
      for (let i = 0; i < list.length; i++) if (list[i].p === t.label || (list[i].p.name === t.label.name && list[i].p.cls === t.label.cls)) { cs = list[i].s; break; }
      if (cs < Infinity && ok(t.label) && ps > cs - Math.min(25 * WS, cs * 0.2)) pick = t.label;
    }
    t.x = x; t.z = z; t.v = this._tileVersion; t.cb = this.stats.cellsBuilt; t.label = pick; t.name = pick ? pick.name : null;
    return t.name;
  }

  // true when the straight line from (x,z) to (tx,tz) crosses a surface railway or open water in the loaded cells
  _separated(x, z, tx, tz) {
    const x0 = Math.min(x, tx), x1 = Math.max(x, tx), z0 = Math.min(z, tz), z1 = Math.max(z, tz), dx = tx - x, dz = tz - z;
    const len = Math.sqrt(dx * dx + dz * dz);
    if (len < 20) return false;
    for (const cell of this.cells.values()) {
      if (cell.x1 < x0 || cell.x0 > x1 || cell.z1 < z0 || cell.z0 > z1) continue;
      const roads = cell.roads;
      for (let ri = 0; ri < roads.length; ri++) {
        const rd = roads[ri];
        if (rd.cls !== 'rail' || rd.tunnel) continue;
        const p = rd.pts, n = p.length >> 1;
        for (let i = 0; i < n - 1; i++) {
          const ax = p[i * 2], az = p[i * 2 + 1], ex = p[i * 2 + 2] - ax, ez = p[i * 2 + 3] - az, den = dx * ez - dz * ex;
          if (Math.abs(den) < 1e-9) continue;
          const t = ((ax - x) * ez - (az - z) * ex) / den, u = ((ax - x) * dz - (az - z) * dx) / den;
          if (t > 0 && t < 1 && u >= 0 && u <= 1) return true;
        }
      }
    }
    // open water: three consecutive samples (≥ 20 m) inside a water area
    let wet = 0;
    for (let d = 10; d < len; d += 10) {
      const px = x + dx * d / len, pz = z + dz * d / len;
      if (this._waterRingAt(this._cellAt(px, pz), px, pz)) { if (++wet >= 3) return true; } else wet = 0;
    }
    return false;
  }

  /** Dispose everything (used when the game is torn down). */
  dispose() {
    clearTimeout(this._pumpTimer);
    for (const cell of Array.from(this.cells.values())) this._disposeCell(cell);
    if (this._worker && this._worker.terminate) this._worker.terminate();
    this._worker = null;
  }

  // ------------------------------------------------------------------ coordinates
  _cellCoord(x, z) {
    const ll = worldToLonLat(x, z);
    const t = this._tmpG || (this._tmpG = { gx: 0, gy: 0 });
    t.gx = Math.floor(lonToTileX(ll.lon) * K); t.gy = Math.floor(latToTileY(ll.lat) * K);
    return t;
  }
  _cellAt(x, z) {
    const c = this._lastCell;
    if (c && x >= c.x0 && x < c.x1 && z >= c.z0 && z < c.z1) return c;
    const g = this._cellCoord(x, z), cell = this.cells.get(g.gx * KEYM + g.gy) || null;
    if (cell) this._lastCell = cell;
    return cell;
  }
  _cellRect(gx, gy) {
    const key = gx * KEYM + gy;
    let r = this._cellRectCache.get(key);
    if (!r) {
      if (this._cellRectCache.size > 4000) this._cellRectCache.clear();
      const a = lonLatToWorld(tileXToLon(gx / K), tileYToLat(gy / K)), b = lonLatToWorld(tileXToLon((gx + 1) / K), tileYToLat((gy + 1) / K));
      r = { x0: a.x, z0: a.z, x1: b.x, z1: b.z };
      this._cellRectCache.set(key, r);
    }
    return r;
  }
  _viewRadius() { const q = (this.G && this.G.config && this.G.config.q) || CONFIG.q; return q.viewRadius; }

  // ------------------------------------------------------------------ main tick
  _tick(budget) {
    const t0 = now();
    this._frame++;
    updateMaterials(t0 / 1000);
    // waiters
    if (this._waiters.length) this._checkWaiters();
    if (this._linger.length) {
      for (let i = this._linger.length - 1; i >= 0; i--) {
        const l = this._linger[i];
        if (t0 > l.until || (this._hasPos && Math.abs(l.x - this._px) < 60 && Math.abs(l.z - this._pz) < 60)) { this._linger.splice(i, 1); this._dirty = true; }
      }
    }
    const mdx = this._px - this._scanX, mdz = this._pz - this._scanZ;
    let rescan = this._dirty || mdx * mdx + mdz * mdz > 64 || (this._frame & 15) === 0;
    if (!rescan) { const g = this._cellCoord(this._px, this._pz); rescan = g.gx !== this._scanG.gx || g.gy !== this._scanG.gy; }
    if (rescan) this._scan();
    this._pumpTiles();
    // build
    let spent = 0;
    while (true) {
      if (!this._builder) {
        if (!this._startNextBuild()) { this._recheck(t0 + budget); break; }
      }
      const b = this._builder, s0 = now();
      let done = false;
      try {
        do { const q0 = now(); begin(); done = b.gen.next().done; const q = now() - q0; if (q > this.stats.stepMsMax) this.stats.stepMsMax = q; } while (!done && now() - t0 < budget);
      } catch (err) {
        console.error('[world] cell build failed', err);
        done = true; b.failed = true;
      }
      b.ms += now() - s0;
      if (done) { this._finishBuild(b); spent++; }
      if (now() - t0 >= budget || spent >= 1) break;
    }
    this._updateStatus();
  }

  _interest(out) {
    out.length = 0;
    // (x, z, first: cells of the block around it as near as this are what somebody waits for)
    for (const w of this._waiters) out.push(w.x, w.z, Math.min(w.reach || Infinity, this._viewRadius() - GATE_SLACK));
    if (this._hasPos) out.push(this._px, this._pz, -1);
    if (now() <= this._hint.until) out.push(this._hint.x, this._hint.z, -1);
    for (const l of this._linger) out.push(l.x, l.z, -1);
    return out;
  }

  _scan() {
    this._dirty = false; this._scanX = this._px; this._scanZ = this._pz;
    { const g = this._cellCoord(this._px, this._pz); this._scanG.gx = g.gx; this._scanG.gy = g.gy; }
    const pts = this._interest(this._ipts || (this._ipts = []));
    const R = this._viewRadius(), RW = R + PREFETCH, RT = R + TILE_AHEAD, wanted = this._wanted;
    this._ensureDem(pts, RW);
    wanted.length = 0;
    const needTiles = this._needTiles || (this._needTiles = new Map());
    needTiles.clear();
    const seen = this._seen || (this._seen = new Set());
    seen.clear();
    for (let i = 0; i < pts.length; i += 3) {
      const x = pts[i], z = pts[i + 1], first = pts[i + 2], mid = this._cellCoord(x, z), mx = mid.gx, my = mid.gy;
      const g0 = this._cellCoord(x - RT, z - RT), gx0 = g0.gx, gy0 = g0.gy; // north-west (z-RT is north → smaller gy)
      const g1 = this._cellCoord(x + RT, z + RT), gx1 = g1.gx, gy1 = g1.gy;
      for (let gy = gy0; gy <= gy1; gy++) for (let gx = gx0; gx <= gx1; gx++) {
        const key = gx * KEYM + gy, rect = this._cellRect(gx, gy), d = rectDist(rect, x, z);
        if (d > RT) continue;
        const tx = Math.floor(gx / K), ty = Math.floor(gy / K), tkey = tx * KEYM + ty;
        // cells beyond the build ring only pull their tile in ahead of time (after everything that is needed now)
        const score = d - (first < 0 ? 0 : Math.abs(gx - mx) <= 1 && Math.abs(gy - my) <= 1 && d <= first ? 200000 : 100000) + (d > RW ? 10000 : 0);
        const prev = needTiles.get(tkey);
        if (prev === undefined || score < prev) needTiles.set(tkey, score);
        if (d > RW) continue;
        // a cell also draws what the ways of its neighbours put on its ground: at a tile border their tiles are needed too
        const ex = gx - tx * K, ey = gy - ty * K;
        if (ex === 0 || ex === K - 1 || ey === 0 || ey === K - 1) {
          for (let ny = -1; ny <= 1; ny++) for (let nx = -1; nx <= 1; nx++) {
            const nk = Math.floor((gx + nx) / K) * KEYM + Math.floor((gy + ny) / K);
            if (nk === tkey) continue;
            const pv = needTiles.get(nk);
            if (pv === undefined || score + 1 < pv) needTiles.set(nk, score + 1);
          }
        }
        if (seen.has(key)) { if (!this.cells.has(key)) { for (const w of wanted) if (w.key === key && score < w.d) w.d = score; } continue; }
        seen.add(key);
        if (!this.cells.has(key)) wanted.push({ gx, gy, key, d: score, tkey });
      }
    }
    wanted.sort((a, b) => a.d - b.d);
    // request tiles (nearest first)
    this._queue.length = 0;
    const t = now();
    needTiles.forEach((score, tkey) => {
      let tile = this._tiles.get(tkey);
      if (!tile) {
        tile = { key: tkey, tx: Math.floor(tkey / KEYM), ty: tkey % KEYM, state: 'queued', data: null, error: null, used: t };
        this._tiles.set(tkey, tile);
      }
      tile.used = t; tile.score = score;
      if (tile.state === 'queued') this._queue.push(tile);
    });
    this._queue.sort((a, b) => a.score - b.score);
    // dispose far cells; cells that are kept for hysteresis but lie completely inside the fog are not drawn
    const far = R + 150, q = (this.G && this.G.config && this.G.config.q) || CONFIG.q, vis = (q.fogFar || R + 40) + 16;
    for (const cell of this.cells.values()) {
      let near = false;
      for (let i = 0; i < pts.length; i += 3) if (rectDist(cell, pts[i], pts[i + 1]) <= far) { near = true; break; }
      if (!near) { (this._toDispose || (this._toDispose = [])).push(cell); continue; }
      const show = !this._hasPos || rectDist(cell, this._px, this._pz) <= vis;
      if (cell.group.visible !== show) cell.group.visible = show;
    }
    if (this._toDispose && this._toDispose.length) {
      for (const cell of this._toDispose) this._disposeCell(cell);
      this._toDispose.length = 0;
    }
    // abandon an in-progress build that is no longer wanted
    if (this._builder && !seen.has(this._builder.cell.key)) { this._abortBuild(); }
    // tile cache: drop queued tiles nobody needs, evict least recently used decoded tiles beyond the cap
    let ready = 0;
    this._tiles.forEach((tile, key) => {
      if (tile.state === 'queued' && !needTiles.has(key)) this._tiles.delete(key);
      else if (tile.state === 'ready') ready++;
      // a download nobody needs any more (a trip was called off, or goes elsewhere) makes room for the others
      else if (tile.state === 'loading') { if (needTiles.has(key)) tile.idle = 0; else if (this._queue.length || (tile.idle && t - tile.idle > 3000)) this._drop(tile); else if (!tile.idle) tile.idle = t; }
    });
    if (ready > MAX_TILES) {
      const list = [];
      this._tiles.forEach((tile) => { if (tile.state === 'ready' && !needTiles.has(tile.key)) list.push(tile); });
      list.sort((a, b) => a.used - b.used);
      for (let i = 0; i < list.length && ready > MAX_TILES; i++, ready--) { this._tiles.delete(list[i].key); this._tileVersion++; }
    }
  }

  _startNextBuild() {
    const wanted = this._wanted;
    for (let i = 0; i < wanted.length; i++) {
      const w = wanted[i];
      if (this.cells.has(w.key)) { wanted.splice(i--, 1); continue; }
      const tile = this._tiles.get(w.tkey);
      if (!tile || tile.state !== 'ready') continue;
      if (this._neighbourTiles(w.gx, w.gy) === 1) continue;        // a neighbour's map tile is still on its way
      if (this._demState(w.gx, w.gy, w.key) === 1) continue;       // so is the elevation data
      wanted.splice(i, 1);
      this._begin(tile, w.gx, w.gy, false);
      return true;
    }
    return this._startRebuild();
  }
  _begin(tile, gx, gy, redo) {
    tile.used = now();
    const cell = this._makeCell(tile, gx, gy);
    if (!this._mat) this._mat = initMeshers(this.G && this.G.renderer);
    this._demSince.delete(cell.key);
    this._builder = { cell, gen: this._buildGen(cell, tile), ms: 0, failed: false, redo };
  }
  * _buildGen(cell, tile) {
    const relief = !!(this.G && this.G.terrain && this.G.terrain.windowPx);
    cell.tw = relief ? this.hydro.of(tile) : null;
    cell.overMissing = null; cell.settled = true; cell.serial = this.hydro.serial;
    if (relief) yield* this._heights(cell);
    yield* this._surface(cell);
    yield;
    if (relief) { yield* this._openWater(cell, tile); yield* this._decks(cell, tile); }
    this._levels(cell, tile);
    yield;
    if (relief) yield* this._tracks(cell, tile);
    cell.over = this._overhang(cell);
    yield;
    yield* buildCellMeshes(cell);
    cell.over = null;
  }

  _finishBuild(b) {
    this._builder = null;
    const cell = b.cell;
    if (b.failed) { disposeCellMeshes(cell); cell.group.clear(); cell.over = null; if (!cell.lat) cell.lat = flatLattice(this._cellRect(cell.gx, cell.gy)); }
    cell.demY = cell.deckY = cell.beyond = cell.waysBy = cell.tw = null;      // (they answer from the scratch window of this build)
    // a rebuilt cell replaces the standing one in the same step: nobody sees a hole or a cell without its surface
    const old = this.cells.get(cell.key);
    // (next: what stands or moves on it can tell from that that its cell goes on: js/props.js, js/traffic.js)
    if (old) { if (this.beforeSwap) this.beforeSwap(cell); old.next = cell; this._disposeCell(old); cell.rebuilt = true; this.terrainStats.rebuilds++; }
    this._buildCollision(cell);
    this.cells.set(cell.key, cell);
    this._nDecks += cell.decks.length;
    if (!cell.settled && !b.failed) this._unsettled.set(cell.key, cell.serial); else cell.cooked = null;
    const scene = this.G && this.G.scene;
    if (scene) scene.add(cell.group);
    this.lastBuildMs = b.ms;
    cell.buildMs = b.ms;
    this.stats.cellsBuilt++; this.stats.buildMsTotal += b.ms; if (b.ms > this.stats.buildMsMax) this.stats.buildMsMax = b.ms;
    if (cell.terrainQuality < Q_FULL) { this.terrainStats.fallbackBuilds++; this._redo.set(cell.key, now()); }
    // a neighbour's map tile that arrived while the cell was being built without it
    if (cell.overMissing && !b.failed) for (const k of cell.overMissing) { const nt = this._tiles.get(k); if (nt && nt.state === 'ready') { cell.overRedo = true; this._redo.set(cell.key, now()); break; } }
    if (!b.failed) this._checkFootings(cell);
    for (const fn of this._builtCbs) { try { fn(cell); } catch (e) { console.error('[world] onCellBuilt handler failed', e); } }
    if (this._waiters.length) this._checkWaiters();
  }

  _abortBuild() {
    const b = this._builder;
    this._builder = null;
    if (!b) return;
    try { b.gen.return(); } catch (e) { /* generator already finished */ }
    disposeCellMeshes(b.cell);
    b.cell.group.clear(); b.cell.over = null;
  }

  _disposeCell(cell) {
    if (this.cells.get(cell.key) === cell) this._nDecks -= cell.decks.length;
    this.cells.delete(cell.key);
    this._unsettled.delete(cell.key);
    if (this._lastCell === cell) this._lastCell = null;
    this._redo.delete(cell.key);
    for (const fn of this._disposedCbs) { try { fn(cell); } catch (e) { console.error('[world] onCellDisposed handler failed', e); } }
    disposeCellMeshes(cell);
    if (cell.group.parent) cell.group.parent.remove(cell.group);
    cell.group.clear();
    cell._col = null;
  }

  // ------------------------------------------------------------------ terrain
  // Elevation data is asked for around every point of interest whenever the cell under one of them changes. The last
  // request names the area the terrain keeps in memory and retries: the arrival point while somebody waits for one,
  // otherwise the player.
  _ensureDem(pts, RW) {
    const t = this.G && this.G.terrain;
    if (!t || !t.ensureArea || !t.ready) return;
    let key = RW + (t.online ? 'o' : 'x');
    for (let i = 0; i < pts.length; i += 3) { const g = this._cellCoord(pts[i], pts[i + 1]); key += '|' + g.gx + ',' + g.gy; }
    if (key === this._areaKey) return;
    this._areaKey = key;
    // (a little more than the cells wait for: water levels are read 100 m along the shore)
    const P = t.pixelsPerCell(K), MG = margin(P) + 26;
    for (let i = pts.length - 3; i >= 0; i -= 3) {
      const a = this._cellCoord(pts[i] - RW, pts[i + 1] - RW), ax = a.gx, ay = a.gy, b = this._cellCoord(pts[i] + RW, pts[i + 1] + RW);
      const r = t.pixelRectToWorld(ax * P - MG, ay * P - MG, (b.gx - ax + 1) * P + 2 * MG, (b.gy - ay + 1) * P + 2 * MG);
      const pr = t.ensureArea(r.x0 + 0.01, r.z0 + 0.01, r.x1 - 0.01, r.z1 - 0.01);
      if (pr && pr.catch) pr.catch(() => {});
    }
  }
  // Elevation data for cell (gx, gy): 0 = all there, 1 = still loading (wait), 2 = build on the fallback surface (what is
  // missing has failed for now, or has kept the cell waiting too long); such a cell is rebuilt when the data arrives.
  _demState(gx, gy, key) {
    const t = this.G && this.G.terrain;
    if (!t || !t.statePx) return 0;
    if (t.ready) {
      const P = t.pixelsPerCell(K), MG = margin(P), st = t.statePx(gx * P - MG, gy * P - MG, P + 2 * MG, P + 2 * MG, this._st);
      if (st.ready) return 0;
      if (st.missing) this._areaKey = '';              // never asked for, or dropped since: ask again at the next scan
      else if (!st.pending) return 2;
    }
    const tnow = now();
    let w = this._demSince.get(key);
    if (!w || tnow - w[1] > 3000) { if (this._demSince.size > 2000) this._demSince.clear(); this._demSince.set(key, w = [tnow, tnow]); }
    w[1] = tnow;
    // (somebody who arrives on a slow link gets the real ground, as long as it keeps coming)
    return tnow - (this._waiters.length && t.newsAt > w[0] ? t.newsAt : w[0]) > DEM_WAIT ? 2 : 1;
  }
  // map tiles of the eight neighbours: 0 = all decoded, 1 = some still loading, 2 = some failed (and none loading)
  _neighbourTiles(gx, gy) {
    const own = Math.floor(gx / K) * KEYM + Math.floor(gy / K);
    const ex = gx - Math.floor(gx / K) * K, ey = gy - Math.floor(gy / K) * K;
    if (ex > 0 && ex < K - 1 && ey > 0 && ey < K - 1) return 0;
    let res = 0;
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      const k = Math.floor((gx + dx) / K) * KEYM + Math.floor((gy + dy) / K);
      if (k === own) continue;
      const t = this._tiles.get(k);
      if (!t) { this._dirty = true; return 1; }
      if (t.state === 'failed') res = 2;
      else if (t.state !== 'ready') return 1;
    }
    return res;
  }
  // the terrain loaded or improved a tile: cells that stand on a fallback surface over it are due for a rebuild
  _onTerrain(e) {
    const t = this.G && this.G.terrain;
    this.hydro.serial++; this._demNews = now();
    if (!t || !this.cells.size) return;
    const tnow = now();
    if (e.base) { this._baseSerial++; for (const c of this.cells.values()) if (c.terrainQuality < 1) this._redo.set(c.key, tnow); return; }
    if (e.z !== t.z) return;
    const P = t.pixelsPerCell(K), MG = margin(P), i0 = e.tx * 256, j0 = e.ty * 256;
    for (const c of this.cells.values()) {
      if (c.terrainQuality >= Q_FULL) continue;
      if (c.gx * P - MG < i0 + 256 && c.gx * P + P + MG > i0 && c.gy * P - MG < j0 + 256 && c.gy * P + P + MG > j0) this._redo.set(c.key, tnow);
    }
  }
  // One rebuild per cell once everything that was on its way has arrived (or has kept it waiting DEM_WAIT), nearest first.
  _startRebuild() {
    if (!this._redo.size) return false;
    const t = this.G && this.G.terrain, tnow = now();
    let best = null, bd = Infinity;
    for (const [key, since] of this._redo) {
      const cell = this.cells.get(key);
      if (!cell) { this._redo.delete(key); continue; }
      const tile = this._tiles.get(cell.tx * KEYM + cell.ty);
      if (!tile || tile.state !== 'ready') continue;               // its map tile is being fetched again
      if (this._neighbourTiles(cell.gx, cell.gy) === 1) continue;
      if (tnow - since < REDO_SETTLE) continue;
      let better = !!cell.overRedo;
      if (t && t.statePx && t.ready) {
        const P = t.pixelsPerCell(K), MG = margin(P), st = t.statePx(cell.gx * P - MG, cell.gy * P - MG, P + 2 * MG, P + 2 * MG, this._st);
        if ((st.pending || st.missing) && tnow - since < DEM_WAIT) continue;
        if (st.failed && tnow - since < REDO_HOLD) continue;          // more of it may follow in a moment: one rebuild, not one per tile
        if (cell.terrainQuality >= 1) { if (st.score > cell.demScore) better = true; }
        // A cell on the level fallback is never rebuilt on a patchwork (real heights where tiles have arrived, the
        // fallback level where they have not — a cliff across the cell): it waits until its whole window has data,
        // from the detail tiles or, once since it was built, from the coarse stand-in.
        else if (st.ready || (cell.baseSerial !== this._baseSerial && this._standIn(t, cell))) better = true;
      }
      if (!better) { this._redo.delete(key); continue; }
      const d = this._hasPos ? rectDist(cell, this._px, this._pz) : 0;
      if (d < bd) { bd = d; best = cell; }
    }
    if (!best) return false;
    this._redo.delete(best.key);
    this._begin(this._tiles.get(best.tx * KEYM + best.ty), best.gx, best.gy, true);
    return true;
  }
  // Water levels, banks and the heights of long bridges rest on elevation data further away than the cell's own. A cell
  // built before all of that had arrived is looked at again after new data, in small steps while nothing is being built,
  // and built again if something moved.
  _recheck(until) {
    const h = this.hydro;
    let c = this._check;
    if (!c) {
      if (!this._unsettled.size || now() - this._demNews < REDO_SETTLE) return;
      for (const [key, at] of this._unsettled) {
        if (at === h.serial) continue;
        const cell = this.cells.get(key);
        if (!cell) { this._unsettled.delete(key); return; }
        const tile = this._tiles.get(cell.tx * KEYM + cell.ty);
        if (!tile || tile.state !== 'ready' || this._neighbourTiles(cell.gx, cell.gy) === 1) continue;
        c = this._check = { cell, tile, at: h.serial, gen: this._moved(cell, tile) };
        break;
      }
      if (!c) return;
    }
    const cell = c.cell, tile = c.tile;
    if (this.cells.get(cell.key) !== cell || this._tiles.get(tile.key) !== tile) { this._check = null; return; }
    let r;
    do { begin(); r = c.gen.next(); } while (!r.done && now() < until);
    if (!r.done) return;
    this._check = null;
    if (r.value === 2) { this._unsettled.delete(cell.key); this._begin(tile, cell.gx, cell.gy, true); }
    else if (r.value === 1) this._unsettled.set(cell.key, c.at);
    else { this._unsettled.delete(cell.key); cell.cooked = null; }
  }
  // returns 2 = its water, banks or decks lie elsewhere now, 1 = not all data there yet, 0 = settled
  * _moved(cell, tile) {
    const h = this.hydro, tw = h.of(tile), pr = cell.probes, ck = h.cook(cell.gx, cell.gy), was = cell.cooked;
    let open = false;
    if (!ck !== !was) return 2;
    if (ck) {
      if (!ck.full) open = true;
      if (ck !== was) for (let i = 0; i < ck.d.length; i += 3) if (Math.abs(ck.d[i] - was.d[i]) > 0.05) return 2;
    }
    yield;
    for (let i = 0; i < pr.length; i += 4) {
      tw.open = false;
      if (Math.abs(tw.level(pr[i], pr[i + 1], pr[i + 2]) - pr[i + 3]) > 0.04) return 2;
      if (tw.open) open = true;
      yield;
    }
    for (const [rd, [t, P]] of cell.railProbes) {
      if (this._tiles.get(t.key) !== t) { open = true; continue; }
      const w = h.of(t);
      yield* this.tracks.trace(rd, w);
      const Q = this.tracks.profile(rd, w);
      this.tracks.open = false;
      if (!Q.final) open = true;
      if (Q !== P) { if (Q.n !== P.n) return 2; for (let i = 0; i < P.n; i++) if (Math.abs(Q.y[i] - P.y[i]) > 0.05) return 2; }
      yield;
    }
    const dp = cell.deckProbes, ds = [];
    for (let i = 0; i < dp.length; i += 3) if (ds[ds.length - 1] !== dp[i]) ds.push(dp[i]);
    yield* tw.prepare(ds);
    for (let i = 0; i < dp.length; i += 3) {
      const P = tw.deck(dp[i]);
      if (!P.final) open = true;
      if (Math.abs(tw.constructor.yAt(P, dp[i + 1]) - dp[i + 2]) > 0.05) return 2;
    }
    return open ? 1 : 0;
  }
  // the coarse stand-in raster answers all around a cell's elevation window (its corners and its centre)
  _standIn(t, cell) {
    const m = (cell.x1 - cell.x0) * 1.1 + 8;
    return t.qualityAt(cell.ox, cell.oz) >= 1 && t.qualityAt(cell.x0 - m, cell.z0 - m) >= 1 && t.qualityAt(cell.x1 + m, cell.z0 - m) >= 1 &&
      t.qualityAt(cell.x0 - m, cell.z1 + m) >= 1 && t.qualityAt(cell.x1 + m, cell.z1 + m) >= 1;
  }
  // The ground under streets and tracks. The elevation data is too coarse to show the shelf a road is built on: on a hillside
  // the surface would tilt the carriageway sideways with the slope. So the surface nodes near a road at ground level take the
  // height of the road itself, and the blocks at its edge are divided where that differs from the ground beside it
  // (js/streets.js); those beside a track at ground level take the height of the track (_trackBeds). Only independent nodes
  // move (lat.free), so large flat blocks stay as they are.
  // Returns { divide, adjust } for buildLattice, or null.
  // A node's new height depends only on its position, the ways near it (the same records whichever cell asks: the
  // cell itself and its eight neighbours cover everything within reach of a border node) and the elevation data, so
  // both cells that share a node move it alike.
  _bedOf(cell, demY, win) {
    const ways = [], around = [], mouths = [], over = [], seen = new Set(), ends = [], far = REACH + 60;
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      const gx = cell.gx + dx, gy = cell.gy + dy, tile = this._tiles.get(Math.floor(gx / K) * KEYM + Math.floor(gy / K));
      if (!tile || tile.state !== 'ready') { this._missing(cell, Math.floor(gx / K) * KEYM + Math.floor(gy / K)); continue; }   // (built again when that tile arrives)
      if (!seen.has(tile)) {
        const tw = this.hydro.of(tile);
        seen.add(tile);
        if (tw) { const had = tw.open; tw.open = false; ends.push(...tw.abutments(cell.x0 - far, cell.z0 - far, cell.x1 + far, cell.z1 + far)); if (tw.open) cell.settled = false; tw.open = had; }
      }
      const all = this._split(tile, this._records(tile, gx, gy)), R = all.ground;
      for (const rd of all.roads) if (!rd.tunnel && rd.cls !== 'path' && (rd.elev || rd.bridge || rd.layer > 0)) over.push(rd);
      for (let i = 0; i < R.length; i++) {
        const rd = R[i];
        if (rd.elev || rd.cls === 'path' || !(rd.width >= 2.5) || isTrack(rd)) continue;
        if (rd.tunnel) { if (rd.cls !== 'rail' && rd.cls !== 'transit') mouths.push(rd); continue; }
        around.push(rd);
        const m = rd.width / 2 + rd.sidewalk + REACH + 64;           // (64: a block of the neighbour, js/streets.js: RING)
        if (rd.x1 + m > cell.x0 && rd.x0 - m < cell.x1 && rd.z1 + m > cell.z0 && rd.z0 - m < cell.z1) ways.push(rd);
      }
    }
    const rails = this._railsBy(cell, TRACK_FLAT + TRACK_BLEND);
    if (!ways.length && !rails.length) return null;
    // before a bridge a street stays on the line on which it comes (js/water.js: abut)
    const rise = !ends.length ? null : (x, z, y) => {
      for (const q of ends) {
        if (Math.abs(x - q.x) > 14 || Math.abs(z - q.z) > 14) continue;
        for (let i = 0, s = 0; i + 3 < q.p.length; i += 2) {
          const ex = q.p[i + 2] - q.p[i], ez = q.p[i + 3] - q.p[i + 1], l = Math.sqrt(ex * ex + ez * ez) || 1;
          let t = ((x - q.p[i]) * ex + (z - q.p[i + 1]) * ez) / l; t = t < 0 ? 0 : t > l ? l : t;
          if (Math.hypot(x - q.p[i] - ex / l * t, z - q.p[i + 1] - ez / l * t) < 1.5) y = Math.max(y, q.y + q.m * (s + t));
          s += l;
        }
      }
      return y;
    };
    const W = this, S = ways.length ? new Streets({ win, gx: cell.gx, gy: cell.gy, P: this.G.terrain.pixelsPerCell(K), rect: (gx, gy) => this._cellRect(gx, gy), demY, rise, ways, around, mouths, over }) : null;
    return {
      divide: S ? (maps) => S.divide(maps) : null,
      adjust: function* (lat) {
        if (S) yield* S.adjust(lat);
        if (rails.length) yield* W._trackBeds(lat, rails, cell, S);
      },
    };
  }
  // the tracks at ground level (bridges included) that come within m of a cell's edge, as profiles (js/tracks.js)
  _railsBy(cell, m) {
    const out = [], T = this.tracks;
    T.open = false;
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      const gx = cell.gx + dx, gy = cell.gy + dy, tile = this._tiles.get(Math.floor(gx / K) * KEYM + Math.floor(gy / K));
      if (!tile || tile.state !== 'ready') continue;
      for (const rd of this._records(tile, gx, gy).roads) {
        const w = rd.width / 2 + m;
        if (!isTrack(rd) || !(rd.x1 + w > cell.x0 && rd.x0 - w < cell.x1 && rd.z1 + w > cell.z0 && rd.z0 - w < cell.z1)) continue;
        const P = T.profile(rd, this.hydro.of(tile));
        if (P.n > 1) out.push({ rd, P, own: !dx && !dy, tile, gx, gy });
        if (!P.final && !cell.railProbes.has(rd)) cell.railProbes.set(rd, [tile, P]);
      }
    }
    if (T.open) { cell.settled = false; T.open = false; }
    return out;
  }
  // Tracks lie level across and climb evenly. The nodes beside one take its height where the ground is nearly there anyway
  // (survey noise); at a level crossing they take it in any case, so that street and track meet. Elsewhere a street keeps its
  // own height up to its edge (S: js/streets.js), unless the track runs in it.
  * _trackBeds(lat, rails, cell, S) {
    const n = lat.n, N1 = n + 1, nn = N1 * N1, h = lat.h, free = lat.free, R = TRACK_FLAT + TRACK_BLEND;
    const E = new Float64Array(nn).fill(Infinity), Y = new Float64Array(nn);
    for (const { rd, P } of rails) {
      if (due()) yield;
      const p = P.p, hw = rd.width / 2, m = hw + R;
      for (let s = 0; s + 1 < P.n; s++) {
        const ax = p[s * 2], az = p[s * 2 + 1], dx = p[s * 2 + 2] - ax, dz = p[s * 2 + 3] - az, L2 = dx * dx + dz * dz;
        const i0 = Math.max(0, Math.ceil((Math.min(ax, ax + dx) - m - lat.x0) * lat.ix)), i1 = Math.min(n, Math.floor((Math.max(ax, ax + dx) + m - lat.x0) * lat.ix));
        const j0 = Math.max(0, Math.ceil((Math.min(az, az + dz) - m - lat.z0) * lat.iz)), j1 = Math.min(n, Math.floor((Math.max(az, az + dz) + m - lat.z0) * lat.iz));
        for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
          const k = j * N1 + i;
          if (!free[k]) continue;
          const x = lat.nodeX(i) - ax, z = lat.nodeZ(j) - az;
          let t = (x * dx + z * dz) / L2; t = t < 0 ? 0 : t > 1 ? 1 : t;
          const e = Math.sqrt((x - dx * t) ** 2 + (z - dz * t) ** 2) - hw, y = P.y[s] + (P.y[s + 1] - P.y[s]) * t;
          if (e < E[k] - 1e-6 || (e < E[k] + 1e-6 && y < Y[k])) { E[k] = e; Y[k] = y; }     // (ties: the same in every cell)
        }
      }
    }
    const smooth = (t) => (t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t)), X = this._atGrade(cell, R + 6);
    for (let k = 0; k < nn; k++) {
      if ((k & 63) === 0 && due()) yield;
      const e = E[k];
      if (!(e < R)) continue;
      const d = h[k] - Y[k];
      let far = S && e > 0.5 && S.holds(k % N1, (k / N1) | 0, n) ? 1 : smooth((Math.abs(d) - TRACK_NEAR) / (TRACK_FAR - TRACK_NEAR));
      if (far > 0 && X.length) {                   // (what is higher or lower still belongs to another street: the end of a bridge)
        const x = lat.nodeX(k % N1), z = lat.nodeZ((k / N1) | 0), other = smooth(Math.abs(d) - 1.5);
        let at = 1;
        for (let q = 0; q < X.length; q += 3) at *= smooth((Math.hypot(x - X[q], z - X[q + 1]) - X[q + 2]) / 8);
        far *= Math.max(at, other);
      }
      h[k] = Y[k] + d * (1 - (1 - far) * smooth((R - e) / TRACK_BLEND));
    }
  }
  // level crossings around a cell: [x, z, how far the ground there belongs to the track, …]
  _atGrade(cell, m) {
    const out = [];
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      const gx = cell.gx + dx, gy = cell.gy + dy, tile = this._tiles.get(Math.floor(gx / K) * KEYM + Math.floor(gy / K));
      if (!tile || tile.state !== 'ready') continue;
      const X = this._records(tile, gx, gy).railCrossings, tw = this.hydro.of(tile), had = tw.open;
      tw.open = false;
      for (let i = 0; i + 7 < X.length; i += 8) {
        const x = X[i], z = X[i + 1], c = X[i + 7] * 6, C = tw.w.cross;
        if (x + m < cell.x0 || x - m > cell.x1 || z + m < cell.z0 || z - m > cell.z1) continue;
        if (c >= 0 && C[c + 2] >= 0 && C[c + 4] < 0) continue;       // (a railway bridge: the street below it has nothing to do with its height)
        if (!tw.crossing(X[i + 7], x, z).apart) out.push(x, z, X[i + 4] + 12);
      }
      if (tw.open) cell.settled = false;
      tw.open = had;
    }
    return out;
  }
  // block division of a cell (js/lattice.js: quadtree): from its own elevation pixels where water has touched them,
  // else from the elevation window of the cell being built
  _mapOf(win, gx, gy, P, ck, keep) {
    const key = gx * KEYM + gy;
    let m = this._nCache.get(key);
    if (m !== undefined) return m;
    const n = P + 2 * CM, NB = P >> 1, fine = new Uint8Array(NB * NB);
    // (along tracks the smallest blocks, so that every node beside them can take their level)
    if (!this.tracks.corridor(gx, gy, this._cellRect(gx, gy), NB, RAIL_HW + TRACK_FLAT, fine)) keep = false;
    m = quadtree(ck ? { i0: gx * P - CM, j0: gy * P - CM, w: n, h: n, data: ck.d, voids: ck.v } : win, gx * P, gy * P, P, this.tracks.hit ? fine : null);
    if (keep) {                        // (all of it final data: nothing in it will change any more)
      if (this._nCache.size > 1500) this._nCache.clear();
      this._nCache.set(key, m);
    }
    return m;
  }
  // works out the heights of the decks and tracks in and around a cell (they are kept with the map tile)
  * _heights(cell) {
    // first, in small steps, what they rest on: the water levels, the elevation with its banks, the samples of the tracks
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      const gx = cell.gx + dx, gy = cell.gy + dy, tx = Math.floor(gx / K), ty = Math.floor(gy / K), tw = this.hydro.at(tx, ty);
      if (!tw) continue;
      yield* tw.warm(gx - tx * K, gy - ty * K);
      this.hydro.cook(gx, gy);
      if (due()) yield;
    }
    yield* this.tracks.warm(cell.gx, cell.gy);
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      const gx = cell.gx + dx, gy = cell.gy + dy, tile = this._tiles.get(Math.floor(gx / K) * KEYM + Math.floor(gy / K));
      if (!tile || tile.state !== 'ready') continue;
      const R = this._records(tile, gx, gy);
      if (R.di.length) yield* this.hydro.of(tile).prepare(R.di);
      const m = RAIL_HW + TRACK_FLAT + TRACK_BLEND;
      for (const rd of R.roads) if (isTrack(rd) && rd.x1 + m > cell.x0 && rd.x0 - m < cell.x1 && rd.z1 + m > cell.z0 && rd.z0 - m < cell.z1) yield* this.tracks.trace(rd, this.hydro.of(tile));
    }
    yield;
  }
  // gives a cell its height surface and the absolute profiles of its viaducts (in pieces: none of them is long)
  * _surface(cell) {
    let t0 = now();
    const own = this._tiles.get(Math.floor(cell.gx / K) * KEYM + Math.floor(cell.gy / K));
    if (own && own.state === 'ready') this._records(own, cell.gx, cell.gy).roads.forEach((r, i) => { if (r.tun) { const rd = cell.roads[i]; rd.tunnel = r.tunnel; rd.covered = !r.tunnel; if (r.throughAt !== Infinity) cell.settled = false; } });
    const t = this.G && this.G.terrain, gx = cell.gx, gy = cell.gy, rect = this._cellRect(gx, gy), ts = this.terrainStats;
    if (t && t.windowPx) {
      const P = t.pixelsPerCell(K), MG = margin(P), w = P + 2 * MG, h = this.hydro, N = P + 2 * CM;
      const win = this._win = t.windowPx(gx * P - MG, gy * P - MG, w, w, this._win), D = win.data, V = win.voids;
      cell.demScore = t.statePx(gx * P - MG, gy * P - MG, w, w, this._st).score; cell.baseSerial = this._baseSerial;
      // beside water the ground is not what the raw data says (js/water.js): the pixels of the cell and of its neighbours,
      // each as worked out from the map tile it belongs to
      const cooks = new Map();
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        const ax = gx + dx, ay = gy + dy, tkey = Math.floor(ax / K) * KEYM + Math.floor(ay / K), tile = this._tiles.get(tkey), known = !!tile && tile.state === 'ready';
        if (!known) this._missing(cell, tkey);
        const ck = known ? h.cook(ax, ay) : null;
        cooks.set(ax * KEYM + ay, { ck, known });
        if (ck) {
          if (!ck.full) cell.settled = false;
          for (let j = 0; j < P; j++) {
            const a = (j + CM) * N + CM, b = (dy * P + MG + j) * w + dx * P + MG;
            for (let i = 0; i < P; i++) { D[b + i] = ck.d[a + i]; V[b + i] = ck.v[a + i]; }
          }
        }
        ts.latticeMs += now() - t0; yield; t0 = now();
      }
      cell.cooked = cooks.get(gx * KEYM + gy).ck;
      // the block divisions of the cell and of its four neighbours (most of them known from earlier cells)
      const final = win.quality >= Q_FULL, maps = new Map();
      const at = (ax, ay) => {
        const k = ax * KEYM + ay;
        let m = maps.get(k);
        if (!m) { const c = cooks.get(k); m = this._mapOf(win, ax, ay, P, c.ck, final && c.known && (!c.ck || c.ck.full)); maps.set(k, m); }
        return m;
      };
      at(gx, gy); at(gx, gy - 1);
      ts.latticeMs += now() - t0; yield; t0 = now();
      // (the window is this cell's own until its build is over: nothing else writes to it in between)
      at(gx + 1, gy); at(gx, gy + 1);
      ts.latticeMs += now() - t0; yield; t0 = now();
      at(gx - 1, gy);
      // elevation at any place, banks included: from the window within the nine cells, beyond them by asking
      const u0 = (gx - 1) * P, u1 = (gx + 2) * P - 1, v0 = (gy - 1) * P, v1 = (gy + 2) * P - 1;
      cell.demY = (x, z) => { const u = t._u(x, z), v = t._v(x, z); return u >= u0 && u <= u1 && v >= v0 && v <= v1 ? windowHeight(win, u, v) : h.groundAt(x, z); };
      ts.latticeMs += now() - t0; yield; t0 = now();
      const bed = this._bedOf(cell, cell.demY, win);
      if (due()) { ts.latticeMs += now() - t0; yield; t0 = now(); }
      cell.lat = yield* latticeSteps(win, gx, gy, P, at, rect, bed && bed.adjust, bed && bed.divide);
      cell.terrainQuality = cell.lat.quality = win.quality;
    } else {
      const lat = cell.lat = flatLattice(rect);
      cell.terrainQuality = 0; cell.demScore = Infinity;
      cell.demY = (x, z) => lat.heightAt(x, z);
    }
    cell.deckY = (x, z, rel) => this._deckY(cell, x, z, rel);
    cell.beyond = (ring, out) => this._beyond(cell, ring, out);
    cell.waysBy = () => this._waysBy(cell);
    ts.latticeMs += now() - t0; ts.lattices++;
    yield;
    const roads = cell.roads;
    let pts = 0;
    for (let i = 0; i < roads.length; i++) {
      const rd = roads[i], rel = rd.elev;
      if (!rel) continue;
      const p = rd.pts, n = Math.min(rel.length, p.length >> 1), abs = new Float32Array(n);
      for (let k = 0; k < n; k++) abs[k] = this._deckY(cell, p[k * 2], p[k * 2 + 1], rel[k]);
      rd.elevRel = rel; rd.elev = abs;
      if ((pts += n) > 60) { pts = 0; yield; }
    }
  }
  // the open water of a cell: outlines, levels, shores, what the ground opens for (js/water.js)
  * _openWater(cell, tile) {
    const d = tile.data, ib = (cell.cy * K + cell.cx) * d.kinds * 2, tw = this.hydro.of(tile);
    const list = (kind) => d.nums.subarray(d.idx[ib + kind * 2], d.idx[ib + kind * 2] + d.idx[ib + kind * 2 + 1]);
    yield* tw.fill(cell, list(3), list(4));
    if (!cell.levelsFinal) cell.settled = false;
    for (const s of cell.shores) bounds(s, s.p);
    // paved areas that reach out over the water (js/tileworker.js decides for the whole outline): a pier, or what is nearly all
    // water, is a level plate at the height of the bank it starts from (flag −1); of others the part over the water goes on at
    // the height of the ground beside it (1). A bridge that is mapped as an area lies at the height of its deck (see _decks).
    if (cell.water.length) for (const ar of cell.areas) {
      if (ar.flag !== 1 && ar.flag !== -1) continue;
      const b = bounds({}, ar.ring), n = 12;
      let all = 0, wet = 0;
      for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
        const x = b.x0 + (b.x1 - b.x0) * (i + 0.5) / n, z = b.z0 + (b.z1 - b.z0) * (j + 0.5) / n;
        if (pointInRing(ar.ring, x, z)) { all++; if (this._waterRingAt(cell, x, z)) wet++; }
      }
      if (ar.flag < 0 && (wet || ar.kind === 'pier')) {
        let y;
        if (ar.lx === ar.lx) { y = this.hydro.groundAt(ar.lx, ar.lz); if (tw._final(ar.lx, ar.lz) === false) cell.settled = false; }
        else { const q = cell.water.findIndex((r) => pointInRing(r, ar.ring[0], ar.ring[1])); y = (q >= 0 ? tw.level(cell.waterBody[q], ar.ring[0], ar.ring[1]) : cell.lat.heightAt(ar.ring[0], ar.ring[1])) + PIER_H; }
        ar.y = y;
        cell.decks.push({ ring: ar.ring, ar, y, th: DECK_T_PATH, rail: false, x0: b.x0, z0: b.z0, x1: b.x1, z1: b.z1 });
      } else if (ar.flag > 0 && wet > all * 0.05) { ar.over = true; cell.covered.push(ar.ring); }
    }
    yield;
  }
  // The decks of a cell: ways that belong to a bridge or cross water, cut into what lies on the ground and what is carried
  // (rd.parts, wk.parts), the carried parts seated on the surface where they meet it. The record of a way stays one line,
  // with the height of the deck at each of its points and a flag for each of its pieces.
  * _decks(cell, tile) {
    const tw = this.hydro.of(tile), lat = cell.lat, seen = new Set(), W = cell.water, wetAt = (x, z) => { for (let i = 0; i < W.length; i++) if (pointInRing(W[i], x, z)) return true; return false; };
    let n = 0;
    const cut = (rec) => {
      const P = tw.deck(rec.di), parts = tw.cut(rec);
      if (!P.final) cell.settled = false;
      if (!seen.has(rec.di)) { seen.add(rec.di); for (const s of [P.s[0], P.s[P.s.length - 1]]) cell.deckProbes.push(rec.di, s, tw.constructor.yAt(P, s)); }
      return parts.length === 1 && !parts[0].ey ? null : parts;
    };
    for (const rd of cell.roads) {
      if (rd.di < 0 || !(rd.parts = cut(rd))) continue;
      const rail = rd.cls === 'rail' || rd.cls === 'transit', path = rd.cls === 'path';
      for (const p of rd.parts) {
        if (!p.ey) continue;
        const hw = p.width / 2, out = hw + rd.sidewalk;
        if (!isTrack(rd)) seatDeck(p, lat, out, wetAt);  // (a track has its own level on either side of the bridge)
        if (p.of) {                                     // (a footway of a street bridge: level with its pavement, or that very pavement)
          const n = p.ey.length, c = new Float64Array(n);
          for (let i = 1; i < n; i++) c[i] = c[i - 1] + Math.hypot(p.pts[i * 2] - p.pts[i * 2 - 2], p.pts[i * 2 + 1] - p.pts[i * 2 - 1]);
          for (let i = 0; i < n; i++) p.ey[i] += p.of.lift * Math.min(1, p.touch[0] ? c[i] / 3 : 1, p.touch[1] ? (c[n - 1] - c[i]) / 3 : 1);
          if (p.of.in) { p.skip = true; continue; }
        }
        // the slab is as thick as the room above the ways that pass below and above the water allows
        let th = rail ? Math.min(DECK_T_RAIL, tw.slab(rd.di)) : Math.min(path ? DECK_T_PATH : DECK_T, tw.clearance(rd.di) - HEAD - 0.1);
        for (let i = 0; i < p.over.length; i++) {
          if (!p.over[i]) continue;
          const x = (p.pts[i * 2] + p.pts[i * 2 + 2]) / 2, z = (p.pts[i * 2 + 1] + p.pts[i * 2 + 3]) / 2;
          for (let q = 0; q < cell.water.length; q++) if (pointInRing(cell.water[q], x, z)) { th = Math.min(th, Math.min(p.ey[i], p.ey[i + 1]) - tw.level(cell.waterBody[q], x, z) - 0.3); break; }
        }
        p.th = Math.max(DECK_T_MIN, th);
        const dk = bounds({ pts: p.pts, ey: p.ey, l: out, r: rd.swSide === 1 ? hw : out, th: p.th, rail, path, rd: p }, p.pts), m = out + 0.1;
        dk.x0 -= m; dk.z0 -= m; dk.x1 += m; dk.z1 += m;
        cell.decks.push(dk);
      }
      // one line again
      let m = 1;
      for (const p of rd.parts) m += (p.pts.length >> 1) - 1;
      const pts = new Float64Array(m * 2), ey = new Float32Array(m).fill(NaN), on = new Uint8Array(m);
      let k = 0;
      for (const p of rd.parts) {
        const c = p.pts.length >> 1;
        for (let i = 0; i < c; i++) { pts[(k + i) * 2] = p.pts[i * 2]; pts[(k + i) * 2 + 1] = p.pts[i * 2 + 1]; if (p.ey) ey[k + i] = p.ey[i]; if (p.ey && i < c - 1) on[k + i] = 1; }
        k += c - 1;
      }
      rd.pts = pts; rd.ey = ey; rd.on = on;
      if ((++n & 3) === 0) yield;
    }
    for (const wk of cell.walks) {
      if (wk.di < 0 || !(wk.parts = cut(wk))) continue;
      for (const p of wk.parts) if (p.ey) seatDeck(p, lat, wk.hw + wk.sw, wetAt);
      if ((++n & 7) === 0) yield;
    }
    // a plate over the water that a way crosses lies at the height of that way
    for (const d of cell.decks) if (d.ring) {
      let best = 1, y = d.y;
      for (const q of cell.decks) {
        if (q.ring || q.rail || q.x1 < d.x0 || q.x0 > d.x1 || q.z1 < d.z0 || q.z0 > d.z1) continue;
        for (let i = 0; i < q.ey.length; i++) if (Math.abs(q.ey[i] - d.y) < best && pointInRing(d.ring, q.pts[i * 2], q.pts[i * 2 + 1])) {
          const P = tw.deck(q.rd.di), m = (P.y[0] + P.y[P.y.length - 1]) / 2;           // (the same in every cell that has a part of it)
          best = Math.abs(q.ey[i] - d.y); y = Math.abs(m - d.y) < 1 ? m : q.ey[i];
        }
      }
      d.y = d.ar.y = y;
    }
    // a bridge that is mapped as an area: as wide as that, at the height of the way along it (js/water.js: carried)
    for (const ar of cell.areas) {
      if (ar.flag > -2) continue;
      const di = -2 - ar.flag, P = tw.deck(di), q = tw.carried(ar);
      if (!P.final) cell.settled = false;
      for (const s of [P.s[0], P.s[P.s.length - 1]]) cell.deckProbes.push(di, s, tw.constructor.yAt(P, s));
      if (!q) continue;
      let th = Math.min(DECK_T, tw.clearance(di) - HEAD - 0.1);
      for (let i = 0; i < q.ring.length; i += 2) for (let k = 0; k < cell.water.length; k++) if (pointInRing(cell.water[k], q.ring[i], q.ring[i + 1])) { th = Math.min(th, q.at(q.ring[i], q.ring[i + 1]) - tw.level(cell.waterBody[k], q.ring[i], q.ring[i + 1]) - 0.3); break; }
      q.th = Math.max(DECK_T_MIN, th);
      ar.carried = q;
      cell.decks.push(bounds({ ring: q.ring, ar, at: q.at, y: NaN, th: q.th, rail: false }, q.ring));
      yield;
    }
    // (the outline of a bridge whose deck has left the ground: the deck is drawn from its line and width)
    for (const ar of cell.areas) if (ar.flag >= 2) { const P = tw.deck(ar.flag - 2); ar.skip = P.spans.length > 0; }
    yield;
  }
  // The tracks of a cell at their own level, what the ground opens for beside them, and the fences along them (js/beds.js).
  * _tracks(cell, tile) {
    const rails = this._railsBy(cell, TRACK_REACH);
    if (!rails.length) return;
    const M = 12, near = (r, m) => r.x1 + m > cell.x0 - M && r.x0 - m < cell.x1 + M && r.z1 + m > cell.z0 - M && r.z0 - m < cell.z1 + M, tw = cell.tw;
    const ways = [], plats = [], recs = [];
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      const gx = cell.gx + dx, gy = cell.gy + dy, t = this._tiles.get(Math.floor(gx / K) * KEYM + Math.floor(gy / K));
      if (!t || t.state !== 'ready') continue;
      const R = this._split(t, this._records(t, gx, gy));
      recs.push(R);
      for (const r of R.ground) if (!r.tunnel && !r.elev && !(r.cls === 'rail' || r.cls === 'transit') && near(r, r.width / 2 + r.sidewalk)) ways.push({ pts: r.pts, half: r.width / 2 + r.sidewalk, road: r.cls !== 'path' ? r.width / 2 : 0, x: r.cls !== 'path' ? 2 : r.sub === 'steps' || r.sub === 'platform' || r.sub === 'corridor' ? 0 : 1, cap: r.cap | 0 });
    }
    // (a platform above a street that passes below its tracks is no ground: it would stand across the street like a wall)
    let St = null;
    const above = (ring) => {
      const b = bounds({}, ring);
      for (const R of recs) for (const r of R.ground) {
        if (r.tunnel || r.elev || r.cls === 'path' || r.cls === 'rail' || r.cls === 'transit' || r.x1 < b.x0 || r.x0 > b.x1 || r.z1 < b.z0 || r.z0 > b.z1) continue;
        for (let i = 0, p = r.pts; i + 3 < p.length; i += 2) {
          const ex = p[i + 2] - p[i], ez = p[i + 3] - p[i + 1], n = Math.ceil(Math.sqrt(ex * ex + ez * ez) / 2);
          for (let k = 0; k <= n; k++) {
            const x = p[i] + ex * k / n, z = p[i + 1] + ez * k / n;
            if (!(x > b.x0 && x < b.x1 && z > b.z0 && z < b.z1) || !pointInRing(ring, x, z)) continue;
            St = St || this.tracks._streets(cell.gx, cell.gy);
            if (this.tracks.at(x, z, 14) - St.levelAt(x, z) > 2) return true;
          }
        }
      }
      return false;
    };
    const own = cell.areas.filter((a) => a.kind === 'platform' && a.y !== a.y && !a.over && !above(a.ring));
    for (const a of own) plats.push(a.ring);
    for (const R of recs) if (R !== this._records(tile, cell.gx, cell.gy)) for (const a of R.areas) if (a.kind === 'platform' && near(bounds({}, a.ring), 0) && !above(a.ring)) plats.push(a.ring);
    if (this.tracks.open) { cell.settled = false; this.tracks.open = false; }
    yield;
    for (const r of rails) {
      const w = this.hydro.of(r.tile), d = r.rd.di, s0 = r.rd.s0;
      r.rect = this._cellRect(r.gx, r.gy);
      r.up = d >= 0 ? (s) => { const y = w.lifted(d, s0 + s); return y === y; } : () => false;
    }
    const O = cell.opening, any = cell.water.length > 0;
    const B = cell.beds = yield* trackBeds(cell, {
      rails, ways, plats, own: own.length, solids: cell.buildings.filter((b) => b.minH < WALK_UNDER).map((b) => b.ring),
      water: O ? O.rings.concat(O.quads.map((q) => q.p)) : [],
      wet: any ? (x, z) => { for (let i = 0; i < cell.water.length; i++) if (pointInRing(cell.water[i], x, z)) return tw.level(cell.waterBody[i], x, z); return NaN; } : () => NaN,
      shore: any || cell.cooked ? (x, z) => this._waterRingAt(cell, x, z) !== null || tw.inWater(x, z) : () => false,
      // does a tunnel go on where the track rd has its first or last point?
      tunnel: (rd, e) => {
        const p = rd.pts, k = e ? p.length - 2 : 0;
        for (const R of recs) for (const r of R.roads) if (r.tunnel && (r.cls === 'rail' || r.cls === 'transit')) for (const q of [0, r.pts.length - 2]) if (Math.abs(r.pts[q] - p[k]) < 0.6 && Math.abs(r.pts[q + 1] - p[k + 1]) < 0.6) return true;
        return false;
      },
    });
    for (const [i, D] of B.plates) own[i].lat = D.lat;
    // the parts of each track that are not on a bridge, as lines with heights
    const list = this._records(tile, cell.gx, cell.gy).roads;
    cell.tracks = [];
    for (let i = 0; i < list.length; i++) {
      const L = B.lines.get(list[i]), rd = cell.roads[i];
      if (!L) continue;
      rd.line = L;                              // (the whole track at the level at which it is drawn, bridges included: js/traffic.js)
      const put = (a, b, kind, k0, k1) => { if (b - a > 0.05) cell.tracks.push(Object.assign({ rd, kind, k0, k1 }, between(L, a, b))); };
      for (let q = 0; q < L.air.length; q += 2) put(L.air[q], L.air[q + 1], 'air', NaN, NaN);
      // (on the slab over a street the ballast lies flat between its edges)
      const ballast = (a, b, k0, k1) => {
        for (let q = 0, A = L.air; q < A.length; q += 2) {
          const u = Math.max(a, A[q]), v = Math.min(b, A[q + 1]);
          if (v - u < 0.05) continue;
          put(a, u, 'ballast', k0, NaN); put(u, v, 'flat', NaN, NaN);
          a = v; k0 = NaN;
        }
        put(a, b, 'ballast', k0, k1);
      };
      // in its ballast (k0, k1: the edge of a carriageway at that end, NaN: none), or let into a carriageway
      const lay = (a, b) => {
        let k = NaN;
        for (let q = 0, P = L.paved; q < P.length; q += 4) {
          const u = Math.max(a, P[q]), v = Math.min(b, P[q + 1]);
          if (v - u < 0.05) continue;
          const ku = u > a ? P[q + 2] : 0, kv = v < b ? P[q + 3] : 0;
          ballast(a, u, k, ku); put(u, v, 'paved', ku, kv);
          a = v; k = kv;
        }
        ballast(a, b, k, NaN);
      };
      if (!rd.parts) lay(0, L.s[L.s.length - 1]);
      else for (const p of rd.parts) if (!p.ey) lay(p.s0 - rd.s0, p.s0 - rd.s0 + p.len);
    }
    yield;
    const DO = this._do, add = [], up = cell.decks.filter((d) => !d.rail && !d.ring);
    const over = up.length ? {
      near: (x0, z0, x1, z1) => up.some((d) => x1 > d.x0 && x0 < d.x1 && z1 > d.z0 && z0 < d.z1),
      hits: (x, z, y) => {
        for (const d of up) {
          if (x < d.x0 || x > d.x1 || z < d.z0 || z > d.z1) continue;
          const h = deckAt(d.pts, d.ey, x, z, DO);
          if (!(DO.over > 0.3 && DO.end) && DO.e < (DO.d >= 0 ? d.l : d.r) + 0.2 && h > y - 0.6 && h - d.th < y + 1.4) return true;
        }
        return false;
      },
    } : null;
    let n = 0;
    for (const f of cell.fences) {
      const D = f.di >= 0 ? cell.decks.filter((d) => d.rail && d.rd.di === f.di) : NONE;
      const q = fenceOn(cell, f.pts, D.length ? (x, z) => { let y = NaN; for (const d of D) { const h = deckAt(d.pts, d.ey, x, z, DO); if (!(DO.over > 0.5 && DO.end) && !(h <= y)) y = h; } return y; } : null, B.onWay, over);
      if (q.length) Object.assign(f, q[0]); else f.pts = NONE;
      for (let i = 1; i < q.length; i++) add.push(Object.assign({}, f, q[i]));
      if ((++n & 7) === 0) yield;
    }
    for (const f of add) { cell.fences.push(f); cell.barriers.push(f); }
  }
  // Small flat things and fences on their level: corner patches, stop lines and crossing plates lie on the ground or on a
  // bridge, and where a track and a street pass over each other there is no crossing: its fences are closed (cell.maybe).
  _levels(cell, tile) {
    const tw = cell.tw, F = this._split(tile, this._records(tile, cell.gx, cell.gy)).flat;
    cell.patches = F.patches; cell.patchesUp = F.patchesUp; cell.stopLines = F.stops; cell.stopLinesUp = F.stopsUp; cell.railCrossings = F.plates; cell.railCrossingsUp = F.platesUp;
    for (const f of cell.maybe) {
      const apart = !!tw && f.on.every((c) => tw.crossing(c).apart);
      if (apart === f.guard) continue;             // (a guard closes the track beside a crossing at grade, a fence stands where there is none)
      cell.barriers.push(f);
      if (!f.guard) cell.fences.push(f);
    }
  }
  // the ways on the ground of a cell and its neighbours, as the map has them (where a column may stand: js/meshers.js)
  _waysBy(cell) {
    const out = [];
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      const gx = cell.gx + dx, gy = cell.gy + dy, key = Math.floor(gx / K) * KEYM + Math.floor(gy / K), tile = this._tiles.get(key);
      if (!tile || tile.state !== 'ready') { this._missing(cell, key); continue; }
      for (const rd of this._records(tile, gx, gy).roads) if (!rd.tunnel && !rd.elev) out.push(rd);
    }
    return out;
  }
  // Lowest surface under the parts of a footprint that stand on the cells around `cell`, as far as those are built
  // (exact, out.min; Infinity if none). A building is given its floor and footing from this and, where the neighbour is
  // not built yet, from the elevation data (js/meshers.js: buildingBase).
  _beyond(cell, ring, out) {
    const m = ring.length >> 1, r = this._rngB || (this._rngB = { min: 0, max: 0 });
    let bx0 = Infinity, bz0 = Infinity, bx1 = -Infinity, bz1 = -Infinity, lo = Infinity;
    for (let i = 0; i < m; i++) { const x = ring[i * 2], z = ring[i * 2 + 1]; if (x < bx0) bx0 = x; if (x > bx1) bx1 = x; if (z < bz0) bz0 = z; if (z > bz1) bz1 = z; }
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      if (!dx && !dy) continue;
      const nb = this.cells.get((cell.gx + dx) * KEYM + cell.gy + dy);
      if (!nb || nb.terrainQuality < cell.terrainQuality || bx1 < nb.x0 || bx0 > nb.x1 || bz1 < nb.z0 || bz0 > nb.z1) continue;   // (a stand-in surface is no measure)
      const part = clipRing(ring, nb.lat);
      if (part.length < 6) continue;
      nb.lat.rangeUnder(part, r);
      if (r.min < lo) lo = r.min;
    }
    out.min = lo;
    return out;
  }
  // The other half of that: when a cell is built, the buildings of the cells around it that reach onto it got their
  // footing from the elevation data. Where this cell's surface (road beds, large blocks) lies lower than such a wall
  // reaches, that neighbour is built once more — now with this surface to measure on.
  _checkFootings(cell) {
    const r = this._rngB || (this._rngB = { min: 0, max: 0 });
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      if (!dx && !dy) continue;
      const nb = this.cells.get((cell.gx + dx) * KEYM + cell.gy + dy);
      if (!nb || nb.overRedo || cell.terrainQuality < nb.terrainQuality) continue;
      const bs = nb.buildings;
      for (let i = 0; i < bs.length; i++) {
        const b = bs[i];
        if (!(b.footY === b.footY) || b._x1 < cell.x0 || b._x0 > cell.x1 || b._z1 < cell.z0 || b._z0 > cell.z1) continue;
        const part = clipRing(b.ring, cell.lat);
        if (part.length < 6) continue;
        cell.lat.rangeUnder(part, r);
        if (r.min < b.footY + 0.05) { nb.overRedo = true; this._redo.set(nb.key, now()); break; }
      }
    }
  }
  // Height of a viaduct deck that the map data puts `rel` above the ground. Low down (ramps) it follows the ground it
  // rises from; from 4 m up it stands that high above the ground averaged over a 64 m disc, so a viaduct crosses a
  // hollow or a cutting level instead of dipping into it — but never closer than 2 m to the ground right under it.
  // A function of the position alone (surface heights agree on cell borders), so the pieces of one viaduct meet.
  _deckY(cell, x, z, rel) {
    const s = cell.lat.heightAt(x, z);
    if (!(rel > 0.05)) return s + rel;
    const f = cell.demY;
    let g = f(x, z);
    for (let i = 0; i < 12; i += 2) g += f(x + DECK_RING[i] * 32, z + DECK_RING[i + 1] * 32) + f(x + DECK_RING[i] * 64, z + DECK_RING[i + 1] * 64);
    g /= 13;
    const y = s + rel + (rel >= 4 ? 1 : rel / 4) * (g - s), lo = s + (rel < 2 ? rel : 2);
    return y > lo ? y : lo;
  }
  // a neighbour's map tile the cell had to be built without (its road beds and its share of the ground layers)
  _missing(cell, tkey) {
    const m = cell.overMissing || (cell.overMissing = []);
    if (m.indexOf(tkey) < 0) m.push(tkey);
  }
  // Flat-layer records of the eight neighbours that reach into the cell (a carriageway along the border, a pavement,
  // a junction corner …): the cell lays them on its own surface, cut at its border (js/meshers.js).
  _overhang(cell) {
    const out = [], x0 = cell.x0, z0 = cell.z0, x1 = cell.x1, z1 = cell.z1, relief = !!cell.tw;
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      if (!dx && !dy) continue;
      const gx = cell.gx + dx, gy = cell.gy + dy, tkey = Math.floor(gx / K) * KEYM + Math.floor(gy / K), tile = this._tiles.get(tkey);
      if (!tile || tile.state !== 'ready') { this._missing(cell, tkey); continue; }
      const R = this._split(tile, this._records(tile, gx, gy)), G = R.ground, W = R.walksGround;
      const o = { ctx: { ox: cell.ox, oz: cell.oz, junctionBoxes: R.junctionBoxes, areas: R.areas, green: R.green, roads: G }, src: R, roads: [], walks: [], patches: [], crossings: [], stops: [] };
      for (let i = 0; i < G.length; i++) {
        const rd = G[i];
        if (rd.tunnel || rd.elev || (relief && isTrack(rd))) continue;      // (a track is a body of its own: its cell draws all of it)
        const m = rd.width / 2 + rd.sidewalk + 0.4;
        if (rd.x1 + m > x0 && rd.x0 - m < x1 && rd.z1 + m > z0 && rd.z0 - m < z1) o.roads.push(rd);
      }
      for (let i = 0; i < W.length; i++) {
        const wk = W[i], m = wk.hw + wk.sw + 0.1;
        if (wk.x1 + m > x0 && wk.x0 - m < x1 && wk.z1 + m > z0 && wk.z0 - m < z1) o.walks.push(wk);
      }
      const pt = R.flat.patches;
      for (let i = 0; i + 11 < pt.length; i += 12) {
        let ax = Infinity, az = Infinity, bx = -Infinity, bz = -Infinity;
        for (let k = 0; k < 12; k += 2) { const x = pt[i + k], z = pt[i + k + 1]; if (x < ax) ax = x; if (x > bx) bx = x; if (z < az) az = z; if (z > bz) bz = z; }
        if (bx > x0 && ax < x1 && bz > z0 && az < z1) o.patches.push(i);
      }
      const xr = R.flat.plates;
      for (let i = 0; i + 7 < xr.length; i += 8) { const m = xr[i + 4] + xr[i + 5]; if (xr[i] + m > x0 && xr[i] - m < x1 && xr[i + 1] + m > z0 && xr[i + 1] - m < z1) o.crossings.push(i); }
      const sl = R.flat.stops;
      for (let i = 0; i + 3 < sl.length; i += 4) {
        if (Math.max(sl[i], sl[i + 2]) + 0.3 > x0 && Math.min(sl[i], sl[i + 2]) - 0.3 < x1 && Math.max(sl[i + 1], sl[i + 3]) + 0.3 > z0 && Math.min(sl[i + 1], sl[i + 3]) - 0.3 < z1) o.stops.push(i);
      }
      if (o.roads.length || o.walks.length || o.patches.length || o.crossings.length || o.stops.length) out.push(o);
    }
    return out;
  }
  // the ways of a cell's records without the parts that are decks (kept with them once the heights are final)
  _split(tile, R) {
    const h = this.hydro;
    if (R.ground && (R.splitAt < 0 || R.splitAt === h.serial)) return R;
    const tw = h.of(tile);
    if (!h.terrain) { R.ground = R.roads; R.walksGround = R.walks; R.flat = this._flat(null, R); return R; }
    let final = true;
    for (const r of R.roads) if (r.tun) { this._through(r); if (r.throughAt !== Infinity) final = false; }
    const ups = [], walks = [];
    const ground = (list) => {
      const out = [];
      for (const r of list) {
        if (r.di < 0) { out.push(r); continue; }
        if (!tw.deck(r.di).final) final = false;
        for (const p of tw.cut(r)) if (!p.ey) out.push(p === r ? r : bounds(p, p.pts)); else (r.cls !== 'path' ? ups : walks).push(p.pts);
      }
      return out;
    };
    R.ground = ground(R.roads); R.walksGround = ground(R.walks);
    // where a way on the ground goes over into a bridge (cap: 1 at its first point, 2 at its last)
    const key = (x, z) => Math.round(x * 4) * 1e8 + Math.round(z * 4), ends = (list) => {
      const at = new Set();
      for (const p of list) for (const o of [0, p.length - 2]) for (let q = 0; q < 9; q++) at.add(key(p[o] + (q % 3 - 1) * 0.25, p[o + 1] + (((q / 3) | 0) - 1) * 0.25));
      return at;
    };
    if (ups.length || walks.length) {
      const a = ends(ups), b = ends(walks);
      for (const r of R.ground) { const at = r.cls === 'path' ? b : a, p = r.pts, e = p.length - 2; r.cap = (at.has(key(p[0], p[1])) ? 1 : 0) | (at.has(key(p[e], p[e + 1])) ? 2 : 0); }
    }
    const had = tw.open;
    tw.open = false; R.flat = this._flat(tw, R);
    if (tw.open) final = false; else tw.open = had;
    R.splitAt = final ? -1 : h.serial;
    return R;
  }
  // corner patches, stop lines and crossing plates sorted by what they lie on: the ground, or (…Up) the deck of a bridge
  _flat(tw, R) {
    const F = { patches: R.patches, stops: R.stopLines, plates: R.railCrossings, patchesUp: NONE, stopsUp: NONE, platesUp: NONE };
    if (!tw) return F;
    const O = this._do;
    // is the street nearest to a place on a bridge there?
    const up = (x, z) => {
      let best = 4, y = NaN;
      for (const r of R.roads) {
        const m = r.width / 2 + best;
        if (r.tunnel || r.elev || r.cls === 'rail' || r.cls === 'transit' || r.cls === 'path' || x < r.x0 - m || x > r.x1 + m || z < r.z0 - m || z > r.z1 + m) continue;
        deckAt(r.pts, NONE, x, z, O);
        const e = O.e - r.width / 2;
        if (e >= best) continue;
        best = e; y = NaN;
        if (r.di >= 0) {
          let s = r.s0;
          for (let i = 0; i <= O.i; i++) s += Math.hypot(r.pts[i * 2 + 2] - r.pts[i * 2], r.pts[i * 2 + 3] - r.pts[i * 2 + 1]) * (i === O.i ? O.t : 1);
          y = tw.lifted(r.di, s);
        }
      }
      return y === y && y - this.hydro.groundAt(x, z) > 0.3 ? 1 : 0;
    };
    const sort = (a, n, of) => {
      const g = [], u = [];
      for (let i = 0; i + n <= a.length; i += n) { const q = of(i), to = q === 0 ? g : q === 1 ? u : null; if (to) for (let j = 0; j < n; j++) to.push(a[i + j]); }
      return [g, u];
    };
    if (R.di.length) {
      [F.patches, F.patchesUp] = sort(R.patches, 12, (i) => up(R.patches[i], R.patches[i + 1]));
      [F.stops, F.stopsUp] = sort(R.stopLines, 4, (i) => up((R.stopLines[i] + R.stopLines[i + 2]) / 2, (R.stopLines[i + 1] + R.stopLines[i + 3]) / 2));
    }
    // (plates: 2 = the track and the street do not meet)
    [F.plates, F.platesUp] = sort(R.railCrossings, 8, (i) => { const q = tw.crossing(R.railCrossings[i + 7], R.railCrossings[i], R.railCrossings[i + 1]); return q.apart ? 2 : q.up ? 1 : 0; });
    return F;
  }
  // Does a street that the map has in a tunnel run on the surface? So it does where the ground goes on level from one mouth to the
  // other: the tunnel is then the room below a railway or a building (rd: a record with tun).
  _through(rd) {
    const h = this.hydro;
    if (rd.throughAt === Infinity || rd.throughAt === h.serial) return rd.through;
    let final = true, len = rd.len0 || (rd.len0 = lineLen(rd.pts));
    // the points of the tunnel from its end (x, z) on to where a street goes on, or null
    const seen = new Set([rd]), on = (x, z) => {
      const L = [];
      for (let n = 0; n < 12 && len <= THROUGH; n++) {
        const c = this._cellCoord(x, z), cx = c.gx, cy = c.gy;
        let next = null, last = false;
        for (let q = 0; q < 9; q++) {
          const gx = cx + q % 3 - 1, gy = cy + ((q / 3) | 0) - 1, tile = this._tiles.get(Math.floor(gx / K) * KEYM + Math.floor(gy / K));
          if (!tile || tile.state !== 'ready') { final = false; continue; }
          for (const r of this._records(tile, gx, gy).roads) {
            if (r.elev || r.cls === 'path' || r.cls === 'rail' || r.cls === 'transit' || seen.has(r) || x < r.x0 - 1 || x > r.x1 + 1 || z < r.z0 - 1 || z > r.z1 + 1) continue;
            const p = r.pts, e = p.length - 2, a = Math.abs(p[0] - x) + Math.abs(p[1] - z) < 0.6;
            if (!a && !(Math.abs(p[e] - x) + Math.abs(p[e + 1] - z) < 0.6)) continue;
            if (r.tun) next = [r, a]; else if (!r.tunnel) last = true;
          }
        }
        if (last) return L;
        if (!next) return null;
        const [r, a] = next, p = r.pts;
        seen.add(r); len += r.len0 || (r.len0 = lineLen(p));
        for (let i = 2; i < p.length; i += 2) { const k = a ? i : p.length - 2 - i; L.push([p[k], p[k + 1]]); }
        [x, z] = L[L.length - 1];
      }
      return null;
    };
    const p = rd.pts, e = p.length - 2, A = on(p[0], p[1]), B = A && on(p[e], p[e + 1]);
    let yes = !!B && len <= THROUGH;
    if (yes) {
      const P = A.reverse();
      for (let i = 0; i <= e; i += 2) P.push([p[i], p[i + 1]]);
      P.push(...B);
      const y0 = h.groundAt(P[0][0], P[0][1]), y1 = h.groundAt(P[P.length - 1][0], P[P.length - 1][1]);
      yes = Math.abs(y1 - y0) < 1 + 0.08 * len;
      for (let i = 0, s = 0; i + 1 < P.length; i++) {
        const ex = P[i + 1][0] - P[i][0], ez = P[i + 1][1] - P[i][1], l = Math.sqrt(ex * ex + ez * ez), n = Math.ceil(l / 4);
        for (let k = 0; k <= n; k++) {
          const t = n ? k / n : 0, x = P[i][0] + ex * t, z = P[i][1] + ez * t;
          if (!h.finalAt(x, z)) final = false;
          if (Math.abs(h.groundAt(x, z) - y0 - (y1 - y0) * (s + l * t) / len) > 1) yes = false;
        }
        s += l;
      }
    }
    rd.through = yes; rd.throughAt = final ? Infinity : h.serial;
    return yes;
  }
  // the flat-layer records of one cell of a decoded tile, with their bounds (kept with the tile)
  _records(tile, gx, gy) {
    const d = tile.data, cx = gx - tile.tx * K, cy = gy - tile.ty * K, ci = cy * K + cx;
    const recs = tile.recs || (tile.recs = new Array(K * K));
    let R = recs[ci];
    if (R) return R;
    const C = d.coords, S = d.strs, NUMS = d.nums, IDX = d.idx, ib = ci * d.kinds * 2;
    const list = (kind) => NUMS.subarray(IDX[ib + kind * 2], IDX[ib + kind * 2] + IDX[ib + kind * 2 + 1]);
    const sub = (o, n) => C.subarray(o, o + n * 2);
    // (di: the decks its ways belong to; ground, walksGround: see _split)
    R = recs[ci] = { roads: [], walks: [], green: [], areas: [], patches: list(9), stopLines: list(10), junctionBoxes: list(11), railCrossings: list(13), di: [], ground: null, walksGround: null, flat: null, splitAt: -1 };
    const ds = new Set();
    let a = list(1);
    for (let i = 0; i < a.length; i += 14) {
      const n = a[i + 1], fl = a[i + 6];
      if (a[i + 12] >= 0) ds.add(a[i + 12]);
      R.roads.push(bounds({
        cls: S[a[i + 2]], sub: S[a[i + 3]], width: a[i + 4], sidewalk: a[i + 5], pts: sub(a[i], n),
        bridge: (fl & 1) !== 0, tunnel: (fl & 2) !== 0, oneway: (fl & 4) !== 0, layer: a[i + 7], name: null, len: a[i + 9],
        swSide: a[i + 10], surface: (fl & 16) ? 'unpaved' : (fl & 32) ? 'paved' : null, elev: a[i + 11] >= 0, di: a[i + 12], s0: a[i + 13],
      }, sub(a[i], n)));
      const rd = R.roads[R.roads.length - 1];
      if (rd.tunnel && !rd.elev && rd.layer >= -1 && !/^(path|rail|transit|motorway)$/.test(rd.cls)) { rd.tun = true; rd.through = false; rd.throughAt = -1; Object.defineProperty(rd, 'tunnel', { get: () => !this._through(rd) }); }
    }
    a = list(5); for (let i = 0; i < a.length; i += 3) R.green.push({ ring: sub(a[i], a[i + 1]), kind: GREEN_KIND[a[i + 2]], tone: GREEN_TONE[a[i + 2]] });
    a = list(7); for (let i = 0; i < a.length; i += 6) { if (a[i + 3] < -1) ds.add(-2 - a[i + 3]); R.areas.push({ ring: sub(a[i], a[i + 1]), kind: S[a[i + 2]] }); }
    a = list(8);
    for (let i = 0; i < a.length; i += 7) {
      if (a[i + 5] >= 0) ds.add(a[i + 5]);
      R.walks.push(bounds({ pts: sub(a[i], a[i + 1]), hw: a[i + 2], sw: a[i + 3], side: a[i + 4], di: a[i + 5], s0: a[i + 6] }, sub(a[i], a[i + 1])));
    }
    R.di = Array.from(ds);
    return R;
  }

  _updateStatus() {
    let pendingTiles = 0, failed = false, err = null;
    const need = this._needTiles;
    // tiles that are only being fetched ahead of time (score ≥ 5000) are neither "loading" nor a failure yet
    this._tiles.forEach((t) => {
      const sc = need ? need.get(t.key) : -1;
      if (sc === undefined || sc >= 5000) return;
      if (t.state === 'queued' || t.state === 'loading') pendingTiles++;
      else if (t.state === 'failed') { failed = true; err = t.error; }
    });
    let pendingCells = this._builder ? 1 : 0;
    for (const w of this._wanted) { const t = this._tiles.get(w.tkey); if (t && t.state !== 'failed') pendingCells++; }
    this._pending = pendingTiles;
    this.status.loading = pendingTiles + pendingCells;
    this.status.failed = failed;
    this.status.error = failed ? (err || '地図データを取得できませんでした') : null;
  }

  // ------------------------------------------------------------------ waiters / pump
  _addLinger(x, z) { this._linger.push({ x, z, until: now() + 30000 }); this._dirty = true; }
  _checkWaiters() {
    for (let i = this._waiters.length - 1; i >= 0; i--) {
      const w = this._waiters[i];
      if (this._arrived(w.x, w.z, w.reach)) {
        this._waiters.splice(i, 1);
        if (w.reach === undefined) this._addLinger(w.x, w.z);        // (after a first look at a place, the wait for the spot itself follows)
        w.resolve();
        continue;
      }
      // fail if any tile under the 3×3 cell block failed
      const g = this._cellCoord(w.x, w.z), gx = g.gx, gy = g.gy;
      let bad = null;
      for (let dy = -1; dy <= 1 && !bad; dy++) for (let dx = -1; dx <= 1 && !bad; dx++) {
        const t = this._tiles.get(Math.floor((gx + dx) / K) * KEYM + Math.floor((gy + dy) / K));
        if (t && t.state === 'failed') bad = t;
      }
      if (bad) {
        this._waiters.splice(i, 1);
        this._dirty = true;
        w.reject(new Error(bad.error || '地図データを取得できませんでした'));
      }
    }
  }
  _startPump() {
    if (this._pumpTimer) return;
    const step = () => {
      this._pumpTimer = 0;
      if (!this._waiters.length) return;
      // the game loop may be paused (menus, train ride): keep loading on our own clock
      if (now() - this._lastUpdate > 120) {
        if (!this._hasPos) { this._px = this._waiters[0].x; this._pz = this._waiters[0].z; }
        this._tick(12);
      }
      if (this._waiters.length) this._pumpTimer = setTimeout(step, 16);
    };
    this._pumpTimer = setTimeout(step, 16);
  }

  // ------------------------------------------------------------------ tiles / worker
  _pumpTiles() {
    while (this._inflight < 2 && this._queue.length) {
      const tile = this._queue.shift();
      if (tile.state !== 'queued' || this._tiles.get(tile.key) !== tile) continue;
      tile.state = 'loading';
      this._inflight++;
      this._ensureWorker();
      this._load(tile);
    }
  }
  _ensureWorker() {
    if (this._workerMode !== 'none') return;
    const init = { type: 'init', tilejson: CONFIG.TILEJSON, CELLS: K, LON0, LAT0, WORLD_SCALE: CONFIG.WORLD_SCALE };
    try {
      const w = new Worker(new URL('./tileworker.js?v=6', import.meta.url));
      w.onmessage = (e) => this._onTile(e.data);
      w.onerror = (e) => {
        // the worker script could not be started: run the same pipeline on the main thread instead
        if (e && e.preventDefault) e.preventDefault();
        if (this._workerMode !== 'worker') return;
        console.warn('[world] tile worker unavailable, decoding on the main thread');
        try { w.terminate(); } catch (err) { /* already gone */ }
        this._startMainThread(init, true);
      };
      this._worker = w; this._workerMode = 'worker';
      w.postMessage(init);
    } catch (err) {
      this._startMainThread(init, false);
    }
  }
  _startMainThread(init, resend) {
    this._workerMode = 'main';
    const fake = { postMessage: (m) => { setTimeout(() => this._onTile(m), 0); }, onmessage: null, decodeMVT: null };
    const pending = [];
    this._worker = { postMessage: (m) => pending.push(m) };
    const boot = Promise.all([
      fetch(new URL('./tileworker.js?v=6', import.meta.url)).then((r) => { if (!r.ok) throw new Error('HTTP ' + r.status); return r.text(); }),
      import('./mvt.js?v=6'),
    ]).then(([src, mvt]) => {
      fake.decodeMVT = mvt.decodeMVT;
      new Function('self', src)(fake);
      fake.onmessage({ data: init });
      this._worker = { postMessage: (m) => fake.onmessage({ data: m }) };
      for (const m of pending) fake.onmessage({ data: m });
    });
    boot.catch((err) => {
      this._worker = { postMessage: (m) => { if (m.type === 'load') setTimeout(() => this._onTile({ type: 'tile', id: m.id, tx: m.tx, ty: m.ty, ok: false, error: String(err && err.message || err) }), 0); } };
      for (const m of pending) this._worker.postMessage(m);
    });
    if (resend) {
      this._tiles.forEach((t) => { if (t.state === 'loading') this._load(t); });
    }
  }
  _post(m) { this._worker.postMessage(m); }
  _drop(tile) { this._post({ type: 'cancel', id: tile.req }); this._inflight = Math.max(0, this._inflight - 1); this._tiles.delete(tile.key); }
  _load(tile) { tile.req = ++this._reqId; tile.since = now(); this._post({ type: 'load', id: tile.req, tx: tile.tx, ty: tile.ty }); }
  _onTile(m) {
    if (m && m.type === 'net') { this.netAt = now(); this.netBytes += m.bytes; }
    if (!m || m.type !== 'tile') return;
    const key = m.tx * KEYM + m.ty, tile = this._tiles.get(key);
    if (!tile || tile.state !== 'loading' || m.id !== tile.req) return; // answer to a request that was made again (main-thread fallback, retry)
    this._inflight = Math.max(0, this._inflight - 1);
    if (m.ok) {
      tile.state = 'ready'; tile.data = m.data; tile.error = null; this._tileVersion++; this.hydro.serial++;
      // cells that were built without this tile's share of their ground layers get it now
      for (const c of this.cells.values()) if (c.overMissing && c.overMissing.indexOf(key) >= 0) { c.overRedo = true; this._redo.set(c.key, now()); }
    }
    else { tile.state = 'failed'; tile.error = this._friendlyError(m.error); console.warn('[world] tile ' + m.tx + '/' + m.ty + ' failed: ' + m.error); }
    tile.used = now();
    this._dirty = true;
    if (this._waiters.length) this._startPump();
  }
  _friendlyError(e) {
    const s = String(e || '');
    if (/abort/i.test(s)) return '地図サーバーの応答がありません（タイムアウト）';
    if (/Failed to fetch|NetworkError|Load failed|network/i.test(s)) return '地図サーバーに接続できません。通信環境を確認してください';
    if (/HTTP (\d+)/.test(s)) return '地図サーバーがエラーを返しました（' + s.match(/HTTP \d+/)[0] + '）';
    return '地図データを取得できませんでした（' + s.slice(0, 80) + '）';
  }

  // ------------------------------------------------------------------ cell materialisation
  _makeCell(tile, gx, gy) {
    const d = tile.data, cx = gx - tile.tx * K, cy = gy - tile.ty * K, rec = d.cells[cy * K + cx], C = d.coords, S = d.strs;
    const x0 = d.xb[cx], x1 = d.xb[cx + 1], z0 = d.zb[cy], z1 = d.zb[cy + 1];
    // per-cell record lists live in one transferred Float64Array; d.idx holds [offset, length] per (cell, kind)
    const NUMS = d.nums, IDX = d.idx, ib = (cy * K + cx) * d.kinds * 2;
    const list = (kind) => NUMS.subarray(IDX[ib + kind * 2], IDX[ib + kind * 2] + IDX[ib + kind * 2 + 1]);
    const group = new THREE.Group();
    group.position.set((x0 + x1) / 2, 0, (z0 + z1) / 2);
    group.matrixAutoUpdate = false; group.updateMatrix();
    group.name = 'cell ' + gx + ',' + gy;
    const cell = {
      key: gx * KEYM + gy, tx: tile.tx, ty: tile.ty, cx, cy, gx, gy, x0, z0, x1, z1, ox: (x0 + x1) / 2, oz: (z0 + z1) / 2, group,
      buildings: [], roads: [], nodes: [], pois: rec.pois, places: rec.places, water: [], green: [],
      // extensions used by the meshers (and available to other modules)
      waterHoles: [], landuse: [], areas: [], walks: [], patches: list(9), stopLines: list(10), junctionBoxes: list(11),
      fences: [], railCrossings: list(13), barriers: [], columns: [],   // barriers: fences + unseen crossing guards, columns: of viaducts (collision)
      patchesUp: NONE, stopLinesUp: NONE, railCrossingsUp: NONE, maybe: [],   // the same on bridges, and fences that depend on one (_levels)
      // open water and decks (see _openWater, _decks): the body each outline of cell.water belongs to, real shores with the
      // water on their right, what the ground opens for, areas that cover water, decks (and piers) one can stand on
      waterBody: [], shores: [], opening: null, covered: [], decks: [],
      // what they were made from, to see whether better data moves them (_moved)
      settled: true, serial: 0, probes: [], deckProbes: [], railProbes: new Map(), levelsFinal: true, cooked: null,
      // tracks at their own level: lines with heights [{ rd, pts, y, air: only its underside, above a street }], and what
      // the ground opens for beside them (js/beds.js)
      tracks: null, beds: null,
      tileRect: { x0: d.xb[0], z0: d.zb[0], x1: d.xb[K], z1: d.zb[K] }, meshes: null, _col: null, _wkbb: null, _fbb: null, _cbb: null, buildMs: 0,
      // relief (see _surface): the height surface, how good its elevation data was (terrain QUALITY 0 … 3), whether this
      // cell replaced an earlier build of itself, and what the mesher needs to seat viaducts and buildings
      lat: null, terrainQuality: 0, demScore: 0, baseSerial: -1, rebuilt: false, demY: null, deckY: null, beyond: null, waysBy: null, over: null, overMissing: null, overRedo: false,
    };
    const sub = (o, n) => C.subarray(o, o + n * 2);
    let a = list(0), i = 0;
    while (i < a.length) {
      const nh = a[i + 9], holes = [];
      for (let h = 0; h < nh; h++) holes.push(sub(a[i + 10 + h * 2], a[i + 11 + h * 2]));
      cell.buildings.push({ ring: sub(a[i], a[i + 1]), holes, h: a[i + 2], minH: a[i + 3], cx: a[i + 4], cz: a[i + 5], rad: a[i + 6], area: a[i + 7], estimated: (a[i + 8] & 1) === 1, colour: a[i + 8] >= 2 ? Math.floor(a[i + 8] / 2) - 1 : -1, _q: 0, _x0: 0, _z0: 0, _x1: 0, _z1: 0 });
      i += 10 + nh * 2;
    }
    a = list(1);
    for (i = 0; i < a.length; i += 14) {
      const n = a[i + 1], fl = a[i + 6], yo = a[i + 11];
      cell.roads.push({
        cls: S[a[i + 2]], sub: S[a[i + 3]], width: a[i + 4], sidewalk: a[i + 5], pts: sub(a[i], n),
        bridge: (fl & 1) !== 0, tunnel: (fl & 2) !== 0, oneway: (fl & 4) !== 0, layer: a[i + 7], name: a[i + 8] ? S[a[i + 8]] : null, len: a[i + 9],
        swSide: a[i + 10], surface: (fl & 16) ? 'unpaved' : (fl & 32) ? 'paved' : null, elev: yo >= 0 ? d.elevY.subarray(yo, yo + n) : null,
        di: a[i + 12], s0: a[i + 13], parts: null, ey: null, on: null, line: null, deckLine: null,   // (parts, ey, on: see _decks; line: see _tracks; deckLine: js/meshers.js)
      });
    }
    a = list(2); i = 0;
    while (i < a.length) {
      const na = a[i + 3], arms = [];
      for (let k = 0; k < na; k++) { const o = i + 4 + k * 5; arms.push({ dx: a[o], dz: a[o + 1], width: a[o + 2], sidewalk: a[o + 3], cls: S[a[o + 4] + 1] }); }
      cell.nodes.push({ x: a[i], z: a[i + 1], major: a[i + 2] === 1, arms });
      i += 4 + na * 5;
    }
    a = list(5); for (i = 0; i < a.length; i += 3) cell.green.push({ ring: sub(a[i], a[i + 1]), kind: GREEN_KIND[a[i + 2]], tone: GREEN_TONE[a[i + 2]] });
    a = list(6); for (i = 0; i < a.length; i += 3) cell.landuse.push({ ring: sub(a[i], a[i + 1]), kind: a[i + 2] });
    a = list(7); for (i = 0; i < a.length; i += 6) cell.areas.push({ ring: sub(a[i], a[i + 1]), kind: S[a[i + 2]], flag: a[i + 3], lx: a[i + 4], lz: a[i + 5], y: NaN, over: false, skip: false, carried: null });
    a = list(8); for (i = 0; i < a.length; i += 7) cell.walks.push({ pts: sub(a[i], a[i + 1]), hw: a[i + 2], sw: a[i + 3], side: a[i + 4], di: a[i + 5], s0: a[i + 6], parts: null });
    // (fences and guards: [offset, n, deck, conditions: offset, count])
    for (const kind of [12, 14]) {
      a = list(kind);
      for (i = 0; i < a.length; i += 5) {
        const f = { pts: sub(a[i], a[i + 1]), di: a[i + 2], guard: kind === 14, on: a[i + 4] ? Array.from(d.water.cond.subarray(a[i + 3], a[i + 3] + a[i + 4])) : null };
        if (f.on) cell.maybe.push(f); else { cell.barriers.push(f); if (!f.guard) cell.fences.push(f); }
      }
    }
    return cell;
  }

  _buildCollision(cell) {
    const bs = cell.buildings;
    let x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity, solid = 0;
    for (let i = 0; i < bs.length; i++) {
      const b = bs[i], r = b.ring, n = r.length >> 1;
      let ax = Infinity, az = Infinity, bx = -Infinity, bz = -Infinity;
      for (let k = 0; k < n; k++) { const x = r[k * 2], z = r[k * 2 + 1]; if (x < ax) ax = x; if (x > bx) bx = x; if (z < az) az = z; if (z > bz) bz = z; }
      b._x0 = ax; b._z0 = az; b._x1 = bx; b._z1 = bz;
      if (b.minH >= WALK_UNDER) continue;
      solid++;
      if (ax < x0) x0 = ax; if (az < z0) z0 = az; if (bx > x1) x1 = bx; if (bz > z1) z1 = bz;
    }
    const fs = cell.barriers;
    if (fs.length) {
      const fb = cell._fbb = new Float64Array(fs.length * 4);
      for (let i = 0; i < fs.length; i++) {
        const p = fs[i].pts;
        let ax = Infinity, az = Infinity, bx = -Infinity, bz = -Infinity;
        for (let k = 0; k < p.length; k += 2) { if (p[k] < ax) ax = p[k]; if (p[k] > bx) bx = p[k]; if (p[k + 1] < az) az = p[k + 1]; if (p[k + 1] > bz) bz = p[k + 1]; }
        fb[i * 4] = ax; fb[i * 4 + 1] = az; fb[i * 4 + 2] = bx; fb[i * 4 + 3] = bz;
      }
    }
    cell._cbb = null;
    if (cell.columns.length) {
      const cb = cell._cbb = [Infinity, Infinity, -Infinity, -Infinity];
      for (const c of cell.columns) { const e = c.a + c.w; cb[0] = Math.min(cb[0], c.x - e); cb[1] = Math.min(cb[1], c.z - e); cb[2] = Math.max(cb[2], c.x + e); cb[3] = Math.max(cb[3], c.z + e); }
    }
    if (!solid) { cell._col = null; return; }
    const nx = Math.max(1, Math.ceil((x1 - x0) / BUCKET)), nz = Math.max(1, Math.ceil((z1 - z0) / BUCKET));
    const count = new Int32Array(nx * nz + 1);
    const each = (fn) => {
      for (let i = 0; i < bs.length; i++) {
        const b = bs[i];
        if (b.minH >= WALK_UNDER) continue;
        const c0 = Math.min(nx - 1, Math.floor((b._x0 - x0) / BUCKET)), c1 = Math.min(nx - 1, Math.floor((b._x1 - x0) / BUCKET));
        const r0 = Math.min(nz - 1, Math.floor((b._z0 - z0) / BUCKET)), r1 = Math.min(nz - 1, Math.floor((b._z1 - z0) / BUCKET));
        for (let r = r0; r <= r1; r++) for (let c = c0; c <= c1; c++) fn(r * nx + c, i);
      }
    };
    each((bi) => { count[bi + 1]++; });
    for (let i = 0; i < nx * nz; i++) count[i + 1] += count[i];
    const items = new Int32Array(count[nx * nz]), fill = count.slice(0, nx * nz);
    each((bi, i) => { items[fill[bi]++] = i; });
    cell._col = { x0, z0, x1, z1, nx, nz, start: count, items };
  }

  // nearest real wall point of a building footprint + whether (x,z) is inside the solid
  _probe(b, tb, x, z) {
    const out = this._pr || (this._pr = { inside: false, d: Infinity, qx: 0, qz: 0, nx: 0, nz: 0 });
    let inside = false, best = Infinity, qx = 0, qz = 0, nx = 0, nz = 0;
    const nr = b.holes.length + 1;
    for (let ri = 0; ri < nr; ri++) {
      const r = ri === 0 ? b.ring : b.holes[ri - 1], n = r.length >> 1;
      for (let i = 0, j = n - 1; i < n; j = i++) {
        const ax = r[j * 2], az = r[j * 2 + 1], bx = r[i * 2], bz = r[i * 2 + 1];
        if ((bz > z) !== (az > z) && x < (ax - bx) * (z - bz) / (az - bz) + bx) inside = !inside;
        // edges created by tile clipping are not walls
        if ((ax === bx && (Math.abs(ax - tb.x0) < 1e-6 || Math.abs(ax - tb.x1) < 1e-6)) || (az === bz && (Math.abs(az - tb.z0) < 1e-6 || Math.abs(az - tb.z1) < 1e-6))) continue;
        const ex = bx - ax, ez = bz - az, l2 = ex * ex + ez * ez;
        let t = l2 > 0 ? ((x - ax) * ex + (z - az) * ez) / l2 : 0; t = t < 0 ? 0 : t > 1 ? 1 : t;
        const cx = ax + ex * t, cz = az + ez * t, d = (cx - x) * (cx - x) + (cz - z) * (cz - z);
        if (d < best) { best = d; qx = cx; qz = cz; const l = Math.sqrt(l2) || 1; nx = ez / l; nz = -ex / l; }
      }
    }
    out.inside = inside; out.d = best === Infinity ? Infinity : Math.sqrt(best); out.qx = qx; out.qz = qz; out.nx = nx; out.nz = nz;
    return out;
  }

  // ------------------------------------------------------------------ track-side fences
  // pushes a circle off the nearest fence line it overlaps; returns the corrected point or null
  _fencePush(x, z, r, y) {
    const g = this._cellCoord(x, z), gx = g.gx, gy = g.gy, rr = r + FENCE_R;
    let hit = false, px = x, pz = z;
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      const cell = this.cells.get((gx + dx) * KEYM + gy + dy);
      if (!cell || !cell._fbb || ((dx || dy) && rectDist(cell, px, pz) > rr)) continue;
      const fs = cell.barriers, fb = cell._fbb;
      for (let i = 0; i < fs.length; i++) {
        if (px + rr < fb[i * 4] || px - rr > fb[i * 4 + 2] || pz + rr < fb[i * 4 + 1] || pz - rr > fb[i * 4 + 3]) continue;
        const p = fs[i].pts, n = p.length >> 1;
        for (let k = 0; k < n - 1; k++) {
          const ax = p[k * 2], az = p[k * 2 + 1], ex = p[k * 2 + 2] - ax, ez = p[k * 2 + 3] - az, l2 = ex * ex + ez * ez;
          let t = l2 > 0 ? ((px - ax) * ex + (pz - az) * ez) / l2 : 0; t = t < 0 ? 0 : t > 1 ? 1 : t;
          const cx = ax + ex * t, cz = az + ez * t;
          let ox = px - cx, oz = pz - cz, d = Math.sqrt(ox * ox + oz * oz);
          if (d >= rr) continue;
          // a fence on a bridge does not stop who passes below, nor one on the ground who crosses above
          // (no height given: that of somebody who walks there)
          const Y = fs[i].y;
          if (Y) { const h = Y[k] + (Y[k + 1] - Y[k]) * t - (y === undefined ? this.floorY(px, pz) : y); if (h > 1 || h < -1.5) continue; }
          else if (y !== undefined && this._nDecks) {
            const t = fs[i].di >= 0 ? this._decksAt(cx, cz, undefined, 0, true).top : -Infinity;
            if (Math.abs((t > -Infinity ? t : this.terrainY(cx, cz)) - y) > 2) continue;
          }
          if (d < 1e-5) { const l = Math.sqrt(l2) || 1; ox = ez / l; oz = -ex / l; d = 1; }
          px = cx + ox / d * (rr + 0.002); pz = cz + oz / d * (rr + 0.002);
          hit = true;
        }
      }
    }
    if (!hit) return null;
    const out = this._fp || (this._fp = { x: 0, z: 0 });
    out.x = px; out.z = pz;
    return out;
  }

  // ------------------------------------------------------------------ water, banks and decks
  _waterRingAt(cell, x, z) {
    if (!cell || !cell.water.length) return null;
    for (let i = 0; i < cell.water.length; i++) if (pointInRing(cell.water[i], x, z)) return cell.water[i];
    return null;
  }
  // open water, not covered by a paved area
  _wetAt(x, z) {
    const cell = this._cellAt(x, z);
    if (!this._waterRingAt(cell, x, z)) return false;
    for (const r of cell.covered) if (pointInRing(r, x, z)) return false;
    return true;
  }
  /** Level of the open water at a place of this cell; NaN on land and on a paved area above the water, −Infinity when it is no longer known (the map tile has gone). */
  waterAt(cell, x, z) {
    for (let i = 0; i < cell.water.length; i++) if (pointInRing(cell.water[i], x, z)) {
      for (const r of cell.covered) if (pointInRing(r, x, z)) return NaN;
      const tw = this.hydro.at(Math.floor(cell.gx / K), Math.floor(cell.gy / K));
      return tw ? tw.level(cell.waterBody[i], x, z) : -Infinity;
    }
    return NaN;
  }
  // The decks at a place, for somebody whose feet are at height y (undefined: the highest one counts): top = the surface
  // that carries him (−Infinity: none; `inset` m inside its edges), street = the highest carriageway among those that could
  // (a footway beside it may lie a little higher), roof = the lowest underside above him, slab = the bed of
  // a railway bridge at the height of his feet or below (rails: such a one carries, too).
  _decksAt(x, z, y, inset, rails) {
    const R = this._dk, O = this._do, g = this._cellCoord(x, z), gx = g.gx, gy = g.gy;
    R.top = R.street = R.slab = -Infinity; R.roof = Infinity; R.deck = R.over = null;
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      const cell = this.cells.get((gx + dx) * KEYM + gy + dy);
      if (!cell) continue;
      const D = cell.decks;
      for (let i = 0; i < D.length; i++) {
        const d = D[i];
        if (x < d.x0 || x > d.x1 || z < d.z0 || z > d.z1) continue;
        let h;
        if (d.ring) { if (!pointInRing(d.ring, x, z)) continue; h = d.at ? d.at(x, z) : d.y; }
        else {
          h = deckAt(d.pts, d.ey, x, z, O);
          if (O.over > 0.02 && O.end) continue;
          if (O.e > (O.d >= 0 ? d.l : d.r)) continue;
        }
        if (y === undefined || h <= y + STEP_UP) {
          if (d.rail && !rails) { if (y !== undefined && h > R.slab) R.slab = h; continue; }     // (nobody walks on the tracks of a bridge)
          if (inset && !d.ring && O.e > (O.d >= 0 ? d.l : d.r) - inset) continue;
          if (h > R.top) { R.top = h; R.deck = d; }
          if (h > R.street && !d.ring && !d.path) R.street = h;
        } else if (h - d.th < R.roof) { R.roof = h - d.th; R.over = d; }
      }
    }
    return R;
  }
  // is the ground opened for a railway at a place, or right beside it?
  _walled(x, z) {
    for (let i = 0; i < 4; i++) { const c = this._cellAt(x + (i & 1 ? 0.5 : -0.5), z + (i & 2 ? 0.5 : -0.5)); if (c && c.beds && c.beds.cut) return true; }
    return false;
  }
  // the nearest real shore: { d, qx, qz, nx, nz (towards the land) }; null when none is within `reach`
  _shoreNear(x, z, reach) {
    const g = this._cellCoord(x, z), gx = g.gx, gy = g.gy, S = this._sh || (this._sh = { d: 0, qx: 0, qz: 0, nx: 0, nz: 0 });
    let best = reach * reach, hit = false;
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      const cell = this.cells.get((gx + dx) * KEYM + gy + dy);
      if (!cell || !cell.shores.length || ((dx || dy) && rectDist(cell, x, z) > reach)) continue;
      for (const s of cell.shores) {
        if (s.face < 0 || s.top || x < s.x0 - reach || x > s.x1 + reach || z < s.z0 - reach || z > s.z1 + reach) continue;
        const p = s.p;
        for (let k = 0; k + 1 < s.n; k++) {
          const ax = p[k * 2], az = p[k * 2 + 1], ex = p[k * 2 + 2] - ax, ez = p[k * 2 + 3] - az, l2 = ex * ex + ez * ez;
          if (l2 < 1e-8) continue;
          let t = ((x - ax) * ex + (z - az) * ez) / l2; t = t < 0 ? 0 : t > 1 ? 1 : t;
          const cx = ax + ex * t, cz = az + ez * t, d = (cx - x) * (cx - x) + (cz - z) * (cz - z);
          if (d < best) { best = d; hit = true; const l = Math.sqrt(l2); S.qx = cx; S.qz = cz; S.nx = ez / l; S.nz = -ex / l; }
        }
      }
    }
    S.d = Math.sqrt(best);
    return hit ? S : null;
  }
  /** Distance to the nearest real shore; Infinity when it is further away than `reach`. */
  shoreDist(x, z, reach) { const s = this._shoreNear(x, z, reach); return s ? s.d : Infinity; }
  /** Open water at (x, z), with no bridge over it. */
  isWater(x, z) { return this._wetAt(x, z) && !(this._nDecks && this._decksAt(x, z, undefined, 0).top > -Infinity); }
  // on a street, its pavement or a path that lies on the ground there?
  _onWay(cell, x, z) {
    if (cell) for (const rd of cell.roads) {
      if (rd.tunnel || rd.elev || rd.cls === 'rail' || rd.cls === 'transit') continue;
      const p = rd.pts, r = rd.width / 2 + rd.sidewalk + 0.3;
      for (let i = 0; i + 3 < p.length; i += 2) {
        if (rd.on && rd.on[i >> 1]) continue;
        const ax = p[i], az = p[i + 1], ex = p[i + 2] - ax, ez = p[i + 3] - az, l2 = ex * ex + ez * ez;
        let t = l2 > 0 ? ((x - ax) * ex + (z - az) * ez) / l2 : 0; t = t < 0 ? 0 : t > 1 ? 1 : t;
        const dx = ax + ex * t - x, dz = az + ez * t - z;
        if (dx * dx + dz * dz < r * r) return true;
      }
    }
    return false;
  }
  /**
   * Does somebody with his feet at height y stand where nobody can come (in the water, under something too low)? He got
   * there because the ground, a bridge or his place changed, and may leave in any direction.
   */
  isAstray(x, z, y) {
    if (this._nDecks && this._decksAt(x, z, y, 0).top >= y - DROP) return false;
    if (this._wetAt(x, z)) return true;
    if (!this._nDecks) return false;
    const D = this._decksAt(x, z, y, 0), g = this.terrainY(x, z);
    return (D.roof - g < HEAD && D.roof > g - 0.5) || D.slab > g + 0.35;
  }
  // Keeps somebody on what carries him (feet at height y, or unknown): null when (x, z) is fine, else the nearest spot that
  // is, on the bank or on the deck he walks on; stop = true where the way under a deck becomes too low.
  _keep(x, z, y) {
    let D = null;
    if (this._nDecks) {
      D = this._decksAt(x, z, y, EDGE);
      if (D.top > -Infinity && (y === undefined || D.top >= y - DROP)) return null;            // on a deck, clear of its edges
      if (this._goesOn(x, z, y)) return null;                                                  // … or beside another one
    }
    const wet = this._wetAt(x, z), out = this._tmp;
    out.stop = false;
    let near = null, bad = wet;
    if (!bad) {
      const g = this.terrainY(x, z), cell = this._cellAt(x, z);
      near = this._shoreNear(x, z, EDGE);
      if (near && cell) for (const r of cell.covered) if (pointInRing(r, x, z)) { near = null; break; }
      bad = !!near && !(this._nDecks && this._deckNear(x, z, y, 0.6));          // (right before a bridge the way is open)
      if (!bad && this._nDecks && y !== undefined) {
        // too little room below a bridge, or the bed of a railway bridge in the way: only the ways that the map leads there pass
        if (((D.roof - g < HEAD && D.roof > g - 0.5) || D.slab > g + 0.35) && !this._onWay(cell, x, z)) { out.x = x; out.z = z; out.stop = true; return out; }
        if (g < y - DROP && this._decksAt(x, z, y, 0).top === -Infinity) bad = this._deckNear(x, z, y, 3) !== null;   // off the side of a deck
        else if (g < y - DROP) bad = true;
      }
      // the wall beside a railway: nobody climbs it or falls down it
      if (!bad && y !== undefined && (g > y + STEP_UP || g < y - DROP) && this._walled(x, z)) { out.x = x; out.z = z; out.stop = true; return out; }
    }
    if (!bad) return null;
    let best = Infinity;
    const dk = this._nDecks ? this._deckNear(x, z, y, wet && y === undefined ? 40 : 3) : null;
    if (dk) { best = dk.m; out.x = dk.x; out.z = dk.z; }
    const S = near || this._shoreNear(x, z, wet ? 400 : 3);
    if (S) {
      // on the land side of the shore, EDGE away from it
      let nx = S.nx, nz = S.nz;
      if (!wet && S.d > 1e-3) { nx = (x - S.qx) / S.d; nz = (z - S.qz) / S.d; }
      const tx = S.qx + nx * (EDGE + 0.002), tz = S.qz + nz * (EDGE + 0.002), m = Math.hypot(tx - x, tz - z);
      if (m < best && (y === undefined || !this._nDecks || best === Infinity || this.terrainY(tx, tz) >= y - DROP)) { best = m; out.x = tx; out.z = tz; }
    }
    return best < Infinity ? out : null;
  }
  // On a deck, nearer than EDGE to its side: does the floor go on beyond it (the other carriageway, a footway, level ground)?
  // No railing is drawn there (js/meshers.js: buildSpan), so that side is no edge.
  _goesOn(x, z, y) {
    const R = this._decksAt(x, z, y, 0), d = R.deck, O = this._do, p = d && d.pts;
    if (!d || d.ring || (y !== undefined && R.top < y - DROP)) return false;
    const h = y === undefined ? R.top : y;
    deckAt(p, d.ey, x, z, O);
    const i = O.i * 2, e = O.e;
    if (e < 1e-6) return false;
    // away from the line of the deck, just over its side and on to where he would be clear of it
    const nx = (x - p[i] - (p[i + 2] - p[i]) * O.t) / e, nz = (z - p[i + 1] - (p[i + 3] - p[i + 1]) * O.t) / e, q = (O.d >= 0 ? d.l : d.r) - e;
    for (let k = 0; k < 3; k++) {
      const m = q + (k === 0 ? 0.01 : k === 1 ? 0.15 : EDGE + 0.02), px = x + nx * m, pz = z + nz * m;
      if (this._decksAt(px, pz, h, 0).top >= h - DROP) continue;
      const g = this._wetAt(px, pz) ? -Infinity : this.terrainY(px, pz);
      if (!(g >= h - DROP && g <= h + STEP_UP)) { this._decksAt(x, z, y, EDGE); return false; }        // (_keep goes on with the record of this place)
    }
    return true;
  }
  // the nearest place on a deck at about the height of the feet, EDGE inside its sides: { m (how far), x, z } or null
  _deckNear(x, z, y, reach) {
    const O = this._do, g = this._cellCoord(x, z), gx = g.gx, gy = g.gy, R = this._dn || (this._dn = { m: 0, x: 0, z: 0 });
    R.m = reach;
    let hit = false;
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      const cell = this.cells.get((gx + dx) * KEYM + gy + dy);
      if (!cell) continue;
      for (const d of cell.decks) {
        if (d.rail || x < d.x0 - reach || x > d.x1 + reach || z < d.z0 - reach || z > d.z1 + reach) continue;
        let tx, tz, h;
        if (d.ring) {
          h = d.at ? d.at(x, z) : d.y;
          let bd = Infinity;
          const r = d.ring, n = r.length >> 1;
          for (let i = 0, j = n - 1; i < n; j = i++) {
            const ax = r[j * 2], az = r[j * 2 + 1], ex = r[i * 2] - ax, ez = r[i * 2 + 1] - az, l2 = ex * ex + ez * ez;
            let t = l2 > 0 ? ((x - ax) * ex + (z - az) * ez) / l2 : 0; t = t < 0 ? 0 : t > 1 ? 1 : t;
            const cx = ax + ex * t, cz = az + ez * t, e = (cx - x) * (cx - x) + (cz - z) * (cz - z);
            if (e < bd) { bd = e; const l = Math.sqrt(e) || 1; tx = cx + (cx - x) / l * 0.05; tz = cz + (cz - z) / l * 0.05; }
          }
        } else {
          h = deckAt(d.pts, d.ey, x, z, O);
          const i = O.i, ax = d.pts[i * 2], az = d.pts[i * 2 + 1], ex = d.pts[i * 2 + 2] - ax, ez = d.pts[i * 2 + 3] - az, l = Math.sqrt(ex * ex + ez * ez) || 1;
          const o = Math.max(-(d.r - EDGE), Math.min(d.l - EDGE, O.d)), k = (O.d >= 0 ? 1 : -1) * (O.end ? 0 : Math.max(0, O.e - Math.abs(O.d)));
          tx = ax + ex * O.t + ez / l * (o - k); tz = az + ez * O.t - ex / l * (o - k);
        }
        if (y !== undefined && Math.abs(h - y) > DROP + 0.3) continue;
        const m = Math.hypot(tx - x, tz - z);
        if (m < R.m) { R.m = m; R.x = tx; R.z = tz; hit = true; }
      }
    }
    return hit ? R : null;
  }
}
