// Builds the map cells: from the decoded map tiles (js/tileworker.js) and the elevation data (js/terrain.js) to everything the
// main thread needs of a cell — heights, records, collision and the finished arrays of its meshes. It runs in the cell worker
// (js/cellworker.js); where that cannot be had, js/celllink.js runs the same code on the main thread. No three.js, no DOM, no
// window in here or in anything it imports.
//
// What comes in (js/world.js → hear()):  want: places where cells are needed and how far around them, gone: cells that no longer
// stand, retry, online, adopt, lost.  What goes out (o.send): { type: 'cell' | 'state' | 'places' | 'ground' }, see _finishBuild,
// _updateStatus, _onTile, startBuilder. The builder decides what is built next and what has to be built again; it keeps a short
// record of every cell that stands (_stand). Which cells are taken away is decided by the main thread.
//
// The way of a cell (_buildGen; a generator: it hands back every few milliseconds, js/step.js):
//   _heights    water levels, banks, the samples and levels of decks and tracks around it (js/water.js, js/tracks.js)
//   _surface    the one height surface cell.lat (js/lattice.js), levelled along streets and tracks (_bedOf, js/streets.js)
//   _openWater  outlines, levels and shores of open water, what the ground opens for (js/water.js)
//   _decks      bridges and other ways over water: cell.decks, and the heights along those ways
//   _levels     patches, stop lines, crossing plates and fences sorted by what they lie on
//   _tracks     tracks at their own level, the ground opened beside them (js/beds.js), fences
//   _overhang   what the ways of the neighbours put on this cell's ground
//   buildCellMeshes (js/cellmesh.js)   the arrays of its meshes: cell.meshes, cell.mask
//   _collision  what stops a walker
// A step reads and writes the cell's record (_makeCell). js/cellpack.js says which of its fields go to the main thread.
import { CONFIG } from './config.js?v=11';
import { restDrape } from './drape.js?v=11';
import { restWriters } from './meshwriter.js?v=11';
import { restMask } from './opening.js?v=11';
import { restStreets } from './streets.js?v=11';
import { K, KEYM, BUCKET, PREFETCH, DEM_PAD, STRUCT, tilesInit, cellCoord, cellRect, rectDist, pointInRing, bounds, clipRing } from './grid.js?v=11';
import { Lattice, latticeSteps, quadtree, flatLattice } from './lattice.js?v=11';
import { begin, due } from './step.js?v=11';
import { Terrain, windowHeight } from './terrain.js?v=11';
import { Hydro, seatDeck } from './water.js?v=11';
import { Tracks } from './tracks.js?v=11';
import { trackBeds, fenceOn } from './beds.js?v=11';
import { Streets, REACH } from './streets.js?v=11';
import { lowWays } from './lowways.js?v=11';
import { plates } from './plates.js?v=11';
import { terraces } from './terraces.js?v=11';
import { stairSteps } from './stairs.js?v=11';
import { clearHouses } from './clearhouses.js?v=11';
import { leadOn } from './leads.js?v=11';
import { measureHouses, keepOff } from './housetops.js?v=11';
import { railHouses, streetHouses, closeUp } from './railhouses.js?v=11';
import { hallsOf, stopsOf, platformBridges } from './platforms.js?v=11';
import { deckAt, bedTable, isTrack, waterRing } from './levels.js?v=11';
import { setupSurfaces } from './surfaces.js?v=11';
import { buildCellMeshes } from './cellmesh.js?v=11';
import { planSpans } from './spans.js?v=11';
// (the structures of the real city: ordinary scripts that put TWStruct and its readers on globalThis)
import './structdata.js?v=11';
import './structlevels.js?v=11';
import './structshapes.js?v=11';
import './walldata.js?v=11';
import './stationdata.js?v=11';
import { CellWalls, hasWalls } from './cellwalls.js?v=11';
import { softenGreen, roughGreen } from './greenedge.js?v=11';

const MAX_TILES = 8;
const WALK_UNDER = 2.4;    // building parts starting at or above this height (overpasses, decks: minH is ≥ 3 m) do not block walking
const TILE_AHEAD = 220;    // tiles are downloaded this far beyond the view radius (≈ 40 s ahead of a running player)
const RESCAN = 270;        // ms after which the needs are looked through again even if nothing is known to have changed
const DEM_WAIT = 7000;     // a cell waits this long (ms) for elevation tiles that are still loading, then it is built on the fallback surface
const TRACK_FLAT = 11, TRACK_BLEND = 6;      // the ground beside a track goes on at its level this far beyond the bed, and returns to the terrain over the next stretch (m) …
const RAIL_HW = 1.9;                         // half the width of a track bed (js/tileworker.js: W_RAIL)
const TRACK_REACH = 14;                      // tracks this far beyond a cell matter to the beds in it (m; js/beds.js: REACH)
const TRACK_NEAR = 0.35, TRACK_FAR = 1.1;    // … where it lies nearly at that level anyway; from this difference on it is left as it is (js/tracks.js: beds)
const REDO_HOLD = 6000;     // ms a cell with elevation tiles still failing waits after the last improvement before it is rebuilt
const REDO_SETTLE = 1500;   // ms without further news before any rebuild starts (tiles arrive in bursts: one rebuild, not one per tile)
const Q_FULL = 3;          // terrain QUALITY.FULL
const HEAD = 1.9;           // room somebody needs below a deck (m)
const WALLS_FAR = 280;      // retaining walls count this far around a cell (m), what its streets need
const CM = 4;               // js/water.js works a cell's pixels out this many beyond its border
const PIER_H = 1.2;         // a pier that does not touch the land stands this far above the water (m)
const lineLen = (p) => { let l = 0; for (let i = 0; i + 3 < p.length; i += 2) l += Math.hypot(p[i + 2] - p[i], p[i + 3] - p[i + 1]); return l; };
const THROUGH = 100;                         // a tunnel of a street that may turn out to be none is no longer than this (m; see _through)
const DECK_T = 1, DECK_T_RAIL = 1.2, DECK_T_PATH = 0.5, DECK_T_MIN = 0.25;   // thickness of a bridge deck (m)
const NONE = [];
const GREEN_KIND = ['park', 'wood', 'grass', 'grass', 'grass'];
const GREEN_TONE = ['park', 'wood', 'grass', 'farm', 'sand'];
const now = () => (typeof performance !== 'undefined' ? performance.now() : Date.now());
// elevation pixels needed around a cell P pixels wide: its four neighbours, and beyond them what their banks look at
const margin = (P) => P + (P >> 2);

/**
 * Starts a builder with its elevation data. o: { send(message), wake() (something came in that run() should look at; null: it is
 * called all the time anyway), tiles, dem: what js/tileworker.js and js/terrainworker.js answer through (null: there is none) }
 */
export function startBuilder(o) {
  const terrain = new Terrain({ port: o.dem || null }), B = new CellBuilder({ send: o.send, wake: o.wake, terrain, tiles: o.tiles });
  // (elevation data is optional by design: init() never rejects and nothing waits for it for long; without it the ground is level)
  terrain.init({ worker: !!o.dem }).then(() => { o.send({ type: 'ground', geoid: terrain.geoid }); B._wake(); });
  return B;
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

// What is left of an outline when strips are taken out of it: L = [[nx, nz, c, half], …], a strip is where |nx x + nz z - c| < half
function withoutBands(ring, L) {
  const half = (r, nx, nz, c) => {      // (the part where nx x + nz z > c)
    const out = [];
    for (let i = 0, n = r.length, k = n - 2; i < n; k = i, i += 2) {
      const p = nx * r[k] + nz * r[k + 1] - c, q = nx * r[i] + nz * r[i + 1] - c;
      if ((p > 0) !== (q > 0)) { const t = p / (p - q); out.push(r[k] + (r[i] - r[k]) * t, r[k + 1] + (r[i + 1] - r[k + 1]) * t); }
      if (q > 0) out.push(r[i], r[i + 1]);
    }
    let a = 0;
    for (let i = 0, n = out.length, k = n - 2; i < n; k = i, i += 2) a += out[k] * out[i + 1] - out[i] * out[k + 1];
    return Math.abs(a) > 8 ? Float64Array.from(out) : null;
  };
  let P = [ring];
  for (const [nx, nz, c, h] of L) { const N = []; for (const r of P) { const a = half(r, nx, nz, c + h), b = half(r, -nx, -nz, h - c); if (a) N.push(a); if (b) N.push(b); } P = N; }
  return P;
}


// a surface with what it takes to ask it for heights (js/lattice.js: heightAt, rangeUnder); its normals and blocks are drawn already
const heights = (lat) => { if (!(lat instanceof Lattice)) return lat; const o = Object.assign(Object.create(Lattice.prototype), lat); o.nrm = o.lv = o.eb = o.ebn = o.free = null; return o; };
// does the piece i of a line lie altogether beside a rectangle?
const aside = (p, i, b) => { const m = 1e-3, u = p[i], v = p[i + 2], w = p[i + 1], t = p[i + 3]; return (u < b.x0 - m && v < b.x0 - m) || (u > b.x1 + m && v > b.x1 + m) || (w < b.z0 - m && t < b.z0 - m) || (w > b.z1 + m && t > b.z1 + m); };
export class CellBuilder {
  /**
   * o: { send(message), wake() or null (see startBuilder), terrain: a Terrain (js/terrain.js), tiles: the tile worker or a port to it
   * (postMessage, onmessage); null: map tiles are decoded in this thread }
   */
  constructor(o) {
    this.o = o;
    this.G = { terrain: o.terrain };   // (where js/water.js and js/tracks.js look for the elevation data)
    this.cells = new Map();            // the cells that stand: key → what is needed of them here (_stand)
    this.stats = { cellsBuilt: 0, buildMsTotal: 0, buildMsMax: 0, stepMsMax: 0 };   // stepMsMax: longest uninterrupted piece of a cell build (ms)
    this.terrainStats = { fallbackBuilds: 0, rebuilds: 0, latticeMs: 0, lattices: 0 };
    this.need = { n: 0, pts: [], R: CONFIG.q.viewRadius, px: 0, pz: 0, here: false, waiting: false };   // see want()
    this._seenNeed = 0;                // … the last one that has been looked through
    this.netBytes = 0;                 // map data received so far
    this._ids = 0;
    this._tiles = new Map();           // key -> {key,tx,ty,state,data,error,used}
    this._inflight = 0; this._pending = 0;   // map tiles being downloaded; needed ones that are not there yet
    this._queue = [];                  // tiles waiting to be requested
    this._reqId = 0;
    this._netAt = 0; this._tileAt = 0;
    this._worker = null;
    this._spare = null; this._more = 0;      // a second tile worker, while somebody waits for several tiles (js/celllink.js); 1: asked for, 2: here, −1: there is none to be had
    this._mode = 'none';               // where map tiles are decoded: 'worker' | 'here'
    this._dirty = true; this._scanAt = 0;
    this._wanted = [];                 // [{gx,gy,key,d}] cells to build sorted by priority
    this._needTiles = new Map(); this._seen = new Set();
    this._builder = null;              // the cell being built
    this._told = ''; this._round = 0;  // the last state that was sent; how often retry() was called
    // terrain
    this._nCache = new Map();          // cell key → block division of its surface (kept only when derived from final elevation data)
    this._win = null;                  // scratch elevation window of the cell being built
    this._st = {};                     // scratch result of terrain.statePx
    this._demSince = new Map();        // cell key → when it started to wait for elevation data
    this._redo = new Map();            // cell key → when better elevation data for a built cell was last reported
    this._areaKey = '';                // what the terrain was last asked for
    this._baseSerial = 0;              // counts the arrivals of coarse stand-in data (see _startRebuild)
    // what is known about the structures of a map tile that has come in: this.struct.tile(tx, ty), near(x, z, r), deckAt(x, z, y) (js/structdata.js)
    this.struct = globalThis.TWStruct ? globalThis.TWStruct.page({ base: STRUCT, query: '?v=11', marks: 12 }) : null;
    // water and decks
    this.hydro = new Hydro(this);
    this.tracks = new Tracks(this);
    this._unsettled = new Map();       // cell key → hydro.serial it was last looked at: its water or decks rest on data still to come
    this._demNews = 0;                 // when elevation data last arrived
    this._check = null;                // the cell being looked at (see _recheck)
    this._do = { d: 0, e: 0, over: 0, end: 0, i: 0, t: 0 };   // scratch of deckAt
    if (o.terrain && o.terrain.on) o.terrain.on('update', (e) => this._onTerrain(e));
  }

  // ------------------------------------------------------------------ what the main thread asks for
  hear(m) {
    if (m.type === 'want') this.want(m);
    else if (m.type === 'gone') this.gone(m.list);
    else if (m.type === 'retry') this.retry(m.round);
    else if (m.type === 'online') this.G.terrain.wake();
    else if (m.type === 'adopt') { for (const l of m.lats) Object.setPrototypeOf(l, Lattice.prototype); this.adopt(m.data, m.last); }
    else if (m.type === 'spare') this._spareHere(m.port);
    else if (m.type === 'lost') { if (m.what === 'tiles') this.tilesHere(); else this.G.terrain.lost(); }
  }
  /**
   * Cells are needed around the places pts = [x, z, first, …] (first: cells of the block around it as near as this are what
   * somebody waits for, −1: nobody does) up to R + PREFETCH m away. px, pz: where the player is (here: if he is anywhere yet);
   * waiting: somebody waits for an arrival; textured: the ground is drawn with textures (js/surfaces.js); n: its number (the next
   * message about the state of things names the last one that has been looked through); round: how often retry() was called.
   */
  want(n) {
    this.need = n;
    if (n.round !== undefined) this._round = n.round;
    if (n.textured !== undefined && n.textured !== this._textured) {
      // (js/early.js had to guess: what has been built the other way is built again)
      if (this._textured !== undefined) { if (this._builder) this._abortBuild(); this.cells.clear(); this._unsettled.clear(); this._redo.clear(); this._check = null; }
      this._textured = n.textured; setupSurfaces(n.textured);
    }
    this._dirty = true;
  }
  /** Cells that have been taken away: [key, id, …]. */
  gone(list) {
    for (let i = 0; i < list.length; i += 2) {
      const key = list[i], c = this.cells.get(key);
      if (!c || c.id !== list[i + 1]) continue;             // (it has been built again in the meantime)
      this.cells.delete(key); this._unsettled.delete(key); this._redo.delete(key);
    }
    this._dirty = true;
  }
  /** Asks again for the map tiles that failed, and for those that have been loading for a while without a sign of life. */
  retry(round) {
    this._round = round;
    this._tiles.forEach((t, key) => {
      if (t.state === 'loading' && now() - Math.max(t.since, this._netAt) > 5000) this._drop(t);
      else if (t.state === 'failed') this._tiles.delete(key);
    });
    this._dirty = true;
  }

  /** Cells that stand already, made by a builder that is no more (js/world.js: _standing): they are kept. last: the highest id it has given. */
  adopt(list, last) {
    for (const c of list) this.cells.set(c.key, c);
    this._ids = Math.max(this._ids, last);
    this._dirty = true;
  }
  _wake() { if (this.o.wake) this.o.wake(); }
  /** Nothing to do for a while: what only a build needs, and the next one makes anew, is given back. False: a build is under way. */
  rest() {
    if (this._builder) return false;
    restDrape(); restWriters(); restMask(); restStreets(); this._win = null;
    this._tiles.forEach((t) => { t.recs = null; });      // (the ways and areas of its cells as objects: read from its data again when a cell beside them is built, _records)
    return true;
  }
  /** Is something on its way, or due after a while? (Then run() has to be called again before long, even if nothing comes in.) */
  get waiting() {
    const t = this.G.terrain;
    return this._wanted.length > 0 || this._inflight > 0 || this._queue.length > 0 || this._redo.size > 0 || this._unsettled.size > 0 || this._check !== null || !!(t && (t.busy || !t.ready));
  }

  // ------------------------------------------------------------------ work
  /** Works for about `budget` ms, or until a cell is finished. True: there is more to do at once. */
  run(budget) {
    const t0 = now();
    if (this._dirty || t0 - this._scanAt > RESCAN) this._scan();
    this._pumpTiles();
    let more = true;
    while (true) {
      if (!this._builder) {
        if (!this._startNextBuild()) { more = this._recheck(t0 + budget); break; }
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
      if (done) { this._finishBuild(b); break; }
      if (now() - t0 >= budget) break;
    }
    this._updateStatus();
    return more;
  }

  _scan() {
    this._dirty = false; this._scanAt = now(); this._seenNeed = this.need.n;
    const pts = this.need.pts, R = this.need.R, RW = R + PREFETCH, RT = R + TILE_AHEAD, wanted = this._wanted;
    this._ensureDem(pts, RW);
    wanted.length = 0;
    const needTiles = this._needTiles;
    needTiles.clear();
    const seen = this._seen;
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
      for (let i = 0; i < list.length && ready > MAX_TILES; i++, ready--) { if (list[i].owed) this._post({ type: 'cancel', id: list[i].req, tx: list[i].tx, ty: list[i].ty }, list[i].w); this._tiles.delete(list[i].key); this.hydro.forget(); this.o.send({ type: 'places', key: list[i].key, list: null }); }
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
    if (relief) { yield* this._openWater(cell, tile); yield* this._decks(cell, tile); terraces(cell); yield* lowWays(this, cell, tile); yield* stairSteps(this, cell, tile); leadOn(cell); plates(cell); measureHouses(cell); clearHouses(cell); cell.halls = hallsOf(cell, this.struct, this._groundOf(cell)); platformBridges(cell); cell.stops = stopsOf(cell, this.struct); yield; railHouses(this, cell); keepOff(this, cell); closeUp(cell); streetHouses(this, cell); }
    this._levels(cell, tile);
    yield;
    if (relief) yield* this._tracks(cell, tile);
    cell.over = this._overhang(cell);
    yield;
    if (relief) yield* planSpans(this, cell);                // (the bodies of viaducts and bridges that the measured data holds: js/spans.js)
    yield* buildCellMeshes(cell);
    cell.over = cell.raised = null;
    yield;
    this._collision(cell);
    if (cell.tw) cell.tw.keep(cell);
  }

  _finishBuild(b) {
    this._builder = null;
    const cell = b.cell, key = cell.key;
    if (b.failed) {
      cell.meshes = []; cell.mask = null; cell.faces = cell.over = cell.raised = null;
      if (!cell.lat) cell.lat = flatLattice(this._cellRect(cell.gx, cell.gy));
      try { this._collision(cell); } catch (e) { console.error('[world] cell collision failed', e); cell._col = null; }
    }
    cell.demY = cell.beyond = cell.waysBy = cell.tw = cell.wallsNear = cell.walls = cell.shapes = null;      // (they answer from the scratch window of this build)
    const old = this.cells.get(key), s = this._stand(cell);
    this._redo.delete(key); this._unsettled.delete(key);
    if (old) this.terrainStats.rebuilds++;
    this.cells.set(key, s);
    if (!cell.settled && !b.failed) this._unsettled.set(key, cell.serial); else s.cooked = s.probes = s.railProbes = s.deckProbes = null;
    cell.buildMs = b.ms;
    this.stats.cellsBuilt++; this.stats.buildMsTotal += b.ms; if (b.ms > this.stats.buildMsMax) this.stats.buildMsMax = b.ms;
    if (cell.terrainQuality < Q_FULL) { this.terrainStats.fallbackBuilds++; this._redo.set(key, now()); }
    // a neighbour's map tile that arrived while the cell was being built without it
    if (cell.overMissing && !b.failed) for (const k of cell.overMissing) { const nt = this._tiles.get(k); if (nt && nt.state === 'ready') { s.overRedo = true; this._redo.set(key, now()); break; } }
    if (!b.failed) this._checkFootings(cell);
    this.o.send({ type: 'cell', cell, step: this.stats.stepMsMax });
  }
  // What is remembered of a cell that stands: its surface and the feet of the buildings that reach beyond it, for the cells beside it;
  // how good its elevation data was; and what it was made from, to see whether better data moves it (_startRebuild, _moved).
  _stand(c) {
    const feet = [];
    for (const b of c.buildings) if (b.footY === b.footY && b.footY !== undefined && (b._x0 < c.x0 || b._x1 > c.x1 || b._z0 < c.z0 || b._z1 > c.z1)) feet.push({ ring: Float64Array.from(b.ring), footY: b.footY, _x0: b._x0, _x1: b._x1, _z0: b._z0, _z1: b._z1 });
    return { key: c.key, id: c.id = ++this._ids, tx: c.tx, ty: c.ty, gx: c.gx, gy: c.gy, x0: c.x0, z0: c.z0, x1: c.x1, z1: c.z1, ox: c.ox, oz: c.oz, lat: heights(c.lat), buildings: feet,
      terrainQuality: c.terrainQuality, demScore: c.demScore, baseSerial: c.baseSerial, overMissing: c.overMissing, overRedo: c.overRedo, cooked: c.cooked, probes: c.probes, railProbes: c.railProbes, deckProbes: c.deckProbes };
  }

  _abortBuild() {
    const b = this._builder;
    this._builder = null;
    if (!b) return;
    try { b.gen.return(); } catch (e) { /* generator already finished */ }
  }

  _cellCoord(x, z) { return cellCoord(x, z, this._tmpG || (this._tmpG = { gx: 0, gy: 0 })); }
  _cellRect(gx, gy) { return cellRect(gx, gy); }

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
    return tnow - (this.need.waiting && t.newsAt > w[0] ? t.newsAt : w[0]) > DEM_WAIT ? 2 : 1;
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
    this.hydro.serial++; this._demNews = now(); this._wake();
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
      const d = this.need.here ? rectDist(cell, this.need.px, this.need.pz) : 0;
      if (d < bd) { bd = d; best = cell; }
    }
    if (!best) return false;
    this._redo.delete(best.key);
    this._begin(this._tiles.get(best.tx * KEYM + best.ty), best.gx, best.gy, true);
    return true;
  }
  // Water levels, banks and the heights of long bridges rest on elevation data further away than the cell's own. A cell
  // built before all of that had arrived is looked at again after new data, in small steps while nothing is being built,
  // and built again if something moved. True: there is more to do.
  _recheck(until) {
    const h = this.hydro;
    let c = this._check;
    if (!c) {
      if (!this._unsettled.size || now() - this._demNews < REDO_SETTLE) return false;
      for (const [key, at] of this._unsettled) {
        if (at === h.serial) continue;
        const cell = this.cells.get(key);
        if (!cell) { this._unsettled.delete(key); return true; }
        const tile = this._tiles.get(cell.tx * KEYM + cell.ty);
        if (!tile || tile.state !== 'ready' || this._neighbourTiles(cell.gx, cell.gy) === 1) continue;
        c = this._check = { cell, tile, at: h.serial, gen: this._moved(cell, tile) };
        break;
      }
      if (!c) return false;
    }
    const cell = c.cell, tile = c.tile;
    if (this.cells.get(cell.key) !== cell || this._tiles.get(tile.key) !== tile) { this._check = null; return true; }
    let r;
    do { begin(); r = c.gen.next(); } while (!r.done && now() < until);
    if (!r.done) return true;
    this._check = null;
    if (r.value === 2) { this._unsettled.delete(cell.key); this._begin(tile, cell.gx, cell.gy, true); }
    else if (r.value === 1) this._unsettled.set(cell.key, c.at);
    else { this._unsettled.delete(cell.key); cell.cooked = null; }
    return true;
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
  // height of the ground: the lattice of the cell, beside it the elevation data
  _groundOf(cell) { const h = this.hydro; return (x, z) => (x >= cell.x0 && x < cell.x1 && z >= cell.z0 && z < cell.z1 ? cell.lat.heightAt(x, z) : h.groundAt(x, z)); }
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
      for (const rd of all.roads) if (!rd.tunnel && rd.cls !== 'path' && (rd.bridge || rd.layer > 0)) over.push(rd);
      for (let i = 0; i < R.length; i++) {
        const rd = R[i];
        if (rd.cls === 'path' || !(rd.width >= 2.5) || isTrack(rd)) continue;
        if (rd.tunnel) { if (rd.cls !== 'rail' && rd.cls !== 'transit') mouths.push(rd); continue; }
        around.push(rd);
        const m = rd.width / 2 + rd.sidewalk + REACH + 64;           // (64: a block of the neighbour, js/streets.js: RING)
        if (rd.x1 + m > cell.x0 && rd.x0 - m < cell.x1 && rd.z1 + m > cell.z0 && rd.z0 - m < cell.z1) ways.push(rd);
      }
    }
    const rails = this._railsBy(cell, TRACK_FLAT + TRACK_BLEND), walls = cell.wallsNear;
    if (!ways.length && !rails.length && !walls) return null;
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
    const W = this, S = ways.length ? new Streets({ win, gx: cell.gx, gy: cell.gy, P: this.G.terrain.pixelsPerCell(K), rect: (gx, gy) => this._cellRect(gx, gy), demY, rise, ways, around, mouths, over, walls, plain: walls ? cell.plainY : null }) : null;
    return {
      street: S && walls ? (x, z, y) => { const v = S.levelAt(x, z); return v === v ? v : y; } : null,
      divide: S ? (maps) => S.divide(maps, walls ? walls.marks : null) : null,
      adjust: function* (lat) {
        if (S) yield* S.adjust(lat);
        else if (walls) for (let j = 0, N1 = lat.n + 1; j < N1; j++) { if ((j & 7) === 0 && due()) yield; for (let i = 0; i < N1; i++) { const k = j * N1 + i; if (lat.free[k]) lat.h[k] = walls.node(lat.nodeX(i), lat.nodeZ(j), lat.h[k]); } }
        if (rails.length) yield* W._trackBeds(lat, rails, cell, S);
      },
    };
  }
  // the ways of a cell that lie on the ground, or are on it for a part of their length
  _groundBy(gx, gy) {
    const t = this._tiles.get(Math.floor(gx / K) * KEYM + Math.floor(gy / K));
    return t && t.state === 'ready' ? this._split(t, this._records(t, gx, gy)).ground : [];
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
  _mapOf(win, gx, gy, P, ck, keep, walls) {
    const key = gx * KEYM + gy;
    let m = this._nCache.get(key);
    if (m !== undefined) return m;
    const n = P + 2 * CM, NB = P >> 1, fine = new Uint8Array(NB * NB);
    // (along tracks the smallest blocks, so that every node beside them can take their level)
    if (!this.tracks.corridor(gx, gy, this._cellRect(gx, gy), NB, RAIL_HW + TRACK_FLAT, fine)) keep = false;
    let hit = this.tracks.hit;
    // (and where a retaining wall passes: those get a step, js/cellwalls.js)
    if (walls && walls.squares(this._cellRect(gx, gy), fine)) hit = true;
    if (keep && this.struct) for (let q = 0; q < 9 && keep; q++) { const t = this._tiles.get(Math.floor((gx + q % 3 - 1) / K) * KEYM + Math.floor((gy + Math.floor(q / 3) - 1) / K)); if (!t || t.state !== 'ready') keep = false; }
    m = quadtree(ck ? { i0: gx * P - CM, j0: gy * P - CM, w: n, h: n, data: ck.d, voids: ck.v } : win, gx * P, gy * P, P, hit ? fine : null);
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
      {        // the elevation data as it is, for the main thread (js/elevation.js)
        const n = P + 2 * DEM_PAD, e = cell.dem = new Float32Array(n * n), o = MG - DEM_PAD;
        for (let j = 0; j < n; j++) e.set(D.subarray((j + o) * w + o, (j + o) * w + o + n), j * n);
      }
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
      if (cell.green.length) softenGreen(cell.green, cell.tileRect, (x, z) => {
        const g = cellCoord(x, z, { gx: 0, gy: 0 }), a = this._tiles.get(Math.floor(g.gx / K) * KEYM + Math.floor(g.gy / K));
        return a && a.state === 'ready' ? this._records(a, g.gx, g.gy).green : null;
      });
      roughGreen(cell.green, cell);
      // the retaining walls around it
      const near = [];
      for (let q = 0; q < 9; q++) { const a = this._tiles.get(Math.floor((gx + (q % 3 - 1) * 2) / K) * KEYM + Math.floor((gy + (Math.floor(q / 3) - 1) * 2) / K)); if (a && a.state === 'ready' && a.walls && near.indexOf(a.walls) < 0) near.push(a.walls); }
      let walls = near.length ? new CellWalls(near, win, rect, WALLS_FAR) : null;
      if (walls && !walls.any) walls = null;
      cell.wallsNear = walls; cell.walls = walls && own ? own.walls : null;
      ts.latticeMs += now() - t0; yield; t0 = now();
      // the block divisions of the cell and of its four neighbours (most of them known from earlier cells)
      const final = win.quality >= Q_FULL, maps = new Map();
      const at = (ax, ay) => {
        const k = ax * KEYM + ay;
        let m = maps.get(k);
        if (!m) { const c = cooks.get(k); m = this._mapOf(win, ax, ay, P, c.ck, final && c.known && (!c.ck || c.ck.full), walls); maps.set(k, m); }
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
      if (walls) walls.marks = [[0, 0], [0, -1], [1, 0], [0, 1], [-1, 0]].map((q) => walls.squares(this._cellRect(gx + q[0], gy + q[1]), null));
      if (walls) { const plain = cell.plainY = cell.demY; cell.demY = (x, z) => walls.at(x, z, plain(x, z)); }      // (that has a wall as a slope)
      const bed = this._bedOf(cell, cell.demY, win);
      if (due()) { ts.latticeMs += now() - t0; yield; t0 = now(); }
      cell.lat = yield* latticeSteps(win, gx, gy, P, at, rect, bed && bed.adjust, bed && bed.divide);
      if (walls) yield* walls.steps(cell.lat, bed && bed.street);
      cell.terrainQuality = cell.lat.quality = win.quality;
    } else {
      const lat = cell.lat = flatLattice(rect);
      cell.terrainQuality = 0; cell.demScore = Infinity;
      cell.demY = (x, z) => lat.heightAt(x, z);
    }
    cell.beyond = (ring, out) => this._beyond(cell, ring, out);
    cell.waysBy = () => this._waysBy(cell);
    ts.latticeMs += now() - t0; ts.lattices++;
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
        if (pointInRing(ar.ring, x, z)) { all++; if (waterRing(cell, x, z)) wet++; }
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
        const dk = bounds({ pts: p.pts, ey: p.ey, l: out, r: rd.swSide === 1 ? hw : out, th: p.th, rail, path, motor: rd.cls === 'motorway', rd: p }, p.pts), m = out + 0.1;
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
      // (all of it so high that things stand below it: js/props.js)
      rd.high = true;
      for (let i = 0; i < m && rd.high; i++) if (!(ey[i] - lat.heightAt(pts[i * 2], pts[i * 2 + 1]) > 4.5)) rd.high = false;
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
      cell.decks.push(bounds({ ring: q.ring, ar, along: q.along, y: NaN, th: q.th, rail: false }, q.ring));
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
      for (const r of R.ground) if (!r.tunnel && !(r.cls === 'rail' || r.cls === 'transit') && near(r, r.width / 2 + r.sidewalk)) ways.push({ pts: r.pts, half: r.width / 2 + r.sidewalk, road: r.cls !== 'path' ? r.width / 2 : 0, x: r.cls !== 'path' ? 2 : r.sub === 'steps' || r.sub === 'platform' || r.sub === 'corridor' ? 0 : 1, cap: r.cap | 0 });
    }
    // (a platform above a street that passes below its tracks is no ground: it would stand across the street like a wall)
    let St = null;
    const above = (ring) => {
      const b = bounds({}, ring);
      for (const R of recs) for (const r of R.ground) {
        if (r.tunnel || r.cls === 'path' || r.cls === 'rail' || r.cls === 'transit' || r.x1 < b.x0 || r.x0 > b.x1 || r.z1 < b.z0 || r.z0 > b.z1) continue;
        for (let i = 0, p = r.pts; i + 3 < p.length; i += 2) {
          if (aside(p, i, b)) continue;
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
    // (and one that a street of the ground covers, though the map has no bridge there — 甲州街道 over the tracks of 新宿 — ends at the edges of that street)
    const parts = (ring) => {
      const b = bounds({}, ring), L = [];
      for (const R of recs) for (const r of R.ground) {
        if (r.tunnel || r.cls === 'path' || r.cls === 'rail' || r.cls === 'transit' || r.x1 < b.x0 || r.x0 > b.x1 || r.z1 < b.z0 || r.z0 > b.z1) continue;
        for (let i = 0, p = r.pts; i + 3 < p.length; i += 2) {
          if (aside(p, i, b)) continue;
          const ex = p[i + 2] - p[i], ez = p[i + 3] - p[i + 1], l = Math.sqrt(ex * ex + ez * ez), n = Math.ceil(l / 2);
          for (let k = 0; k <= n && l > 0.1; k++) {
            const x = p[i] + ex * k / n, z = p[i + 1] + ez * k / n;
            if (!(x > b.x0 && x < b.x1 && z > b.z0 && z < b.z1) || !pointInRing(ring, x, z)) continue;
            St = St || this.tracks._streets(cell.gx, cell.gy);
            if (St.levelAt(x, z) - this.tracks.at(x, z, 14) > 2.5) { L.push([-ez / l, ex / l, (-ez * p[i] + ex * p[i + 1]) / l, r.width / 2 + r.sidewalk]); break; }
          }
        }
      }
      return L.length ? withoutBands(ring, L) : null;
    };
    for (const a of cell.areas.slice()) if (a.kind === 'platform' && a.y !== a.y && !a.over) {
      const q = parts(a.ring);
      if (q) cell.areas.splice(cell.areas.indexOf(a), 1, ...q.map((ring) => Object.assign({}, a, { ring })));
    }
    const own = cell.areas.filter((a) => a.kind === 'platform' && a.y !== a.y && !a.over && !above(a.ring));
    for (const a of own) plats.push(a.ring);
    for (const R of recs) if (R !== this._records(tile, cell.gx, cell.gy)) for (const a of R.areas) if (a.kind === 'platform' && near(bounds({}, a.ring), 0) && !above(a.ring)) for (const q of parts(a.ring) || [a.ring]) plats.push(q);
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
      shore: any || cell.cooked ? (x, z) => waterRing(cell, x, z) !== null || tw.inWater(x, z) : () => false,
      // does a tunnel go on where the track rd has its first or last point?
      tunnel: (rd, e) => {
        const p = rd.pts, k = e ? p.length - 2 : 0;
        for (const R of recs) for (const r of R.roads) if (r.tunnel && (r.cls === 'rail' || r.cls === 'transit')) for (const q of [0, r.pts.length - 2]) if (Math.abs(r.pts[q] - p[k]) < 0.6 && Math.abs(r.pts[q + 1] - p[k + 1]) < 0.6) return true;
        return false;
      },
    });
    if (B.cut) bedTable(B);                       // (what is walked on there)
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
  // the ways on the ground of a cell and its neighbours, as the map has them (where a column may stand: js/cellmesh.js)
  _waysBy(cell) {
    const out = [];
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      const gx = cell.gx + dx, gy = cell.gy + dy, key = Math.floor(gx / K) * KEYM + Math.floor(gy / K), tile = this._tiles.get(key);
      if (!tile || tile.state !== 'ready') { this._missing(cell, key); continue; }
      for (const rd of this._records(tile, gx, gy).roads) if (!rd.tunnel && !(rd.di >= 0 && rd.bridge && this.hydro.of(tile).known(rd.di))) out.push(rd);
    }
    return out;
  }
  // Lowest surface under the parts of a footprint that stand on the cells around `cell`, as far as those are built
  // (exact, out.min; Infinity if none). A building is given its floor and footing from this and, where the neighbour is
  // not built yet, from the elevation data (js/cellmesh.js: buildingBase).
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
  // a neighbour's map tile the cell had to be built without (its road beds and its share of the ground layers)
  _missing(cell, tkey) {
    const m = cell.overMissing || (cell.overMissing = []);
    if (m.indexOf(tkey) < 0) m.push(tkey);
  }
  // Flat-layer records of the eight neighbours that reach into the cell (a carriageway along the border, a pavement,
  // a junction corner …): the cell lays them on its own surface, cut at its border (js/cellmesh.js).
  _overhang(cell) {
    const out = [], x0 = cell.x0, z0 = cell.z0, x1 = cell.x1, z1 = cell.z1, relief = !!cell.tw, up = cell.raised = [];      // (raised: their ways above the ground around it, js/cellmesh.js: lowFaces)
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      if (!dx && !dy) continue;
      const gx = cell.gx + dx, gy = cell.gy + dy, tkey = Math.floor(gx / K) * KEYM + Math.floor(gy / K), tile = this._tiles.get(tkey);
      if (!tile || tile.state !== 'ready') { this._missing(cell, tkey); continue; }
      const R = this._split(tile, this._records(tile, gx, gy)), G = R.ground, W = R.walksGround;
      for (const d of R.raised || []) if (d.x1 + 60 > x0 && d.x0 - 60 < x1 && d.z1 + 60 > z0 && d.z0 - 60 < z1) up.push(d);
      const o = { ctx: { ox: cell.ox, oz: cell.oz, junctionBoxes: R.junctionBoxes, areas: R.areas, green: R.green, roads: G }, src: R, roads: [], walks: [], patches: [], crossings: [], stops: [] };
      for (let i = 0; i < G.length; i++) {
        const rd = G[i];
        if (rd.tunnel || (relief && isTrack(rd))) continue;      // (a track is a body of its own: its cell draws all of it)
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
    const ups = [], walks = [], raised = [];
    const ground = (list) => {
      const out = [];
      for (const r of list) {
        if (r.di < 0) { out.push(r); continue; }
        if (!tw.deck(r.di).final) final = false;
        for (const p of tw.cut(r)) if (!p.ey) out.push(p === r ? r : bounds(p, p.pts)); else { (r.cls !== 'path' ? ups : walks).push(p.pts); if (list === R.roads && !isTrack(r) && r.cls !== 'motorway') raised.push(bounds({ pts: p.pts, ey: p.ey, l: r.width / 2 + r.sidewalk }, p.pts)); }
      }
      return out;
    };
    R.ground = ground(R.roads); R.walksGround = ground(R.walks); R.raised = raised;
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
        if (r.tunnel || r.cls === 'rail' || r.cls === 'transit' || r.cls === 'path' || x < r.x0 - m || x > r.x1 + m || z < r.z0 - m || z > r.z1 + m) continue;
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
            if (r.cls === 'path' || r.cls === 'rail' || r.cls === 'transit' || seen.has(r) || x < r.x0 - 1 || x > r.x1 + 1 || z < r.z0 - 1 || z > r.z1 + 1) continue;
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
        swSide: a[i + 10], surface: (fl & 16) ? 'unpaved' : (fl & 32) ? 'paved' : null, di: a[i + 12], s0: a[i + 13], pr: this.hydro.profileOf(tile, a[i + 11]),
      }, sub(a[i], n)));
      const rd = R.roads[R.roads.length - 1];
      if (rd.tunnel && rd.layer >= -1 && !rd.pr && !/^(path|rail|transit|motorway)$/.test(rd.cls)) { rd.tun = true; rd.through = false; rd.throughAt = -1; Object.defineProperty(rd, 'tunnel', { get: () => !this._through(rd) }); }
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

  // tells the main thread how things stand, when that has changed: { loading: map tiles and cells still to come, pending: map tiles
  // among them that are still being downloaded, failed: a tile that is needed now could not be had, error, bad: [key, error, …] of all that failed, round: the
  // last retry() this knows of, seen: the last want() it rests on, net / dem: bytes of map and elevation data so far, busy: elevation data is on its way, stats }
  _updateStatus() {
    let pendingTiles = 0, come = 0, failed = false, err = null;
    const need = this._needTiles, bad = [];
    // tiles that are only being fetched ahead of time (score ≥ 5000) are neither "loading" nor a failure yet
    this._tiles.forEach((t) => {
      if (t.state === 'failed') bad.push(t.key, t.error);
      const sc = need.get(t.key);
      if (sc === undefined || sc >= 5000) return;
      if (t.state === 'queued' || t.state === 'loading') { pendingTiles++; if (t.here) come++; }
      else if (t.state === 'failed') { failed = true; err = t.error; }
    });
    let pendingCells = this._builder ? 1 : 0;
    for (const w of this._wanted) { const t = this._tiles.get(w.tkey); if (t && t.state !== 'failed') pendingCells++; }
    this._pending = pendingTiles;
    const away = pendingTiles - come;
    const t = this.G.terrain, m = { type: 'state', loading: pendingTiles + pendingCells, pending: away, failed, error: failed ? (err || '地図データを取得できませんでした') : null, bad, round: this._round, seen: this._seenNeed,
      net: this.netBytes, dem: t ? t.netBytes : 0, busy: !!(t && t.busy), tiles: this._tiles.size };
    const s = m.loading + ' ' + m.pending + ' ' + m.error + ' ' + bad.length + ' ' + m.round + ' ' + m.net + ' ' + m.dem + ' ' + m.busy + ' ' + m.tiles + ' ' + m.seen;
    if (s === this._told) return;
    this._told = s;
    m.stats = Object.assign({ cells: this.cells.size, wanted: this._wanted.length }, this.stats, this.terrainStats, { terrain: t && t.stats ? t.stats() : null, hydro: this.hydro.stats });
    this.o.send(m);
  }

  // ------------------------------------------------------------------ tiles / worker
  _pumpTiles() {
    if (this.need.waiting && !this._more && this._inflight + this._queue.length > 1) this._ensureWorker();      // (the second one is told what the first one has been told)
    if (this.need.waiting && !this._more && this._mode === 'worker' && this._inflight + this._queue.length > 1) { this._more = 1; this._moreAt = now(); this.o.send({ type: 'more', on: true }); }
    else if (this._more > 0 && !this.need.waiting && !this._queue.length && !this._wanted.length && !this._inflight) {
      let used = false;
      if (this._spare) this._tiles.forEach((t) => { if (t.w === this._spare && t.owed && t.state === 'ready') used = true; });
      if (!used) { this._more = 0; this._spare = null; this.o.send({ type: 'more', on: false }); }
    }
    // (the first one goes to the first worker; the others wait a moment for the second one)
    const most = this._more === 1 && now() - this._moreAt < 1500 ? 1 : this._spare ? 4 : 2;
    while (this._inflight < most && this._queue.length) {
      const tile = this._queue.shift();
      if (tile.state !== 'queued' || this._tiles.get(tile.key) !== tile) continue;
      tile.state = 'loading';
      this._inflight++;
      this._ensureWorker();
      this._load(tile);
    }
  }
  _ensureWorker() {
    if (this._mode !== 'none') return;
    this._hello = tilesInit();
    const w = this.o.tiles;
    if (!w) { this._startHere(false); return; }
    w.onmessage = (e) => this._onTile(e.data);
    this._worker = w; this._mode = 'worker';
    w.postMessage(this._hello);
  }
  _spareHere(port) {
    const old = this._spare;
    this._spare = null;
    if (this._more !== 1 && port) { port.close(); return; }      // (no longer needed)
    this._more = port ? 2 : -1;
    if (port) { port.onmessage = (e) => this._onTile(e.data); port.postMessage(this._hello); this._spare = port; }
    // (it broke: what it had is asked for again)
    if (old) this._tiles.forEach((t) => { if (t.w === old) { if (t.state === 'loading') this._load(t); else t.w = this._worker; } });
  }
  /** The tile worker could not be started: the same code runs in this thread instead. */
  tilesHere() {
    if (this._mode === 'here') return;
    if (this._mode === 'none') { this.o.tiles = null; return; }
    console.warn('[world] tile worker unavailable, decoding without it');
    this._spare = null; this._more = -1; this.o.send({ type: 'more', on: false });
    this._startHere(true);
  }
  _startHere(resend) {
    const init = this._hello;
    this._mode = 'here';
    const fake = { postMessage: (m) => { setTimeout(() => this._onTile(m), 0); }, onmessage: null, decodeMVT: null };
    const pending = [];
    this._worker = { postMessage: (m) => pending.push(m) };
    const boot = Promise.all([
      fetch(new URL('./tileworker.js?v=11', import.meta.url)).then((r) => { if (!r.ok) throw new Error('HTTP ' + r.status); return r.text(); }),
      import('./mvt.js?v=11'), import('./waysplit.js?v=11').catch(() => null), import('./wallfit.js?v=11').catch(() => null),
    ]).then(([src, mvt]) => {
      fake.decodeMVT = mvt.decodeMVT; fake.TWStruct = globalThis.TWStruct; fake.TWWays = globalThis.TWWays; fake.TWWallFit = globalThis.TWWallFit;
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
  _post(m, w) { (w && w === this._spare ? w : this._worker).postMessage(m); }
  _drop(tile) { this._post({ type: 'cancel', id: tile.req, tx: tile.tx, ty: tile.ty }, tile.w); this._inflight = Math.max(0, this._inflight - 1); this._tiles.delete(tile.key); }
  _load(tile) { tile.req = ++this._reqId; tile.since = now(); tile.here = false; tile.w = this._idler(tile); this._post({ type: 'load', id: tile.req, tx: tile.tx, ty: tile.ty }, tile.w); }
  // the tile worker that has less to do
  _idler(tile) {
    let n = 0;
    if (this._spare) this._tiles.forEach((t) => { if (t !== tile && t.state === 'loading') n += t.w === this._spare ? -1 : 1; });
    return n > 0 ? this._spare : this._worker;
  }
  // The structure data of a tile that was built without it has come (js/tileworker.js: owe): its cells, and those beside it that asked it for its
  // decks, walls and tracks, are built anew, as after better elevation data. Until then they stay as they stand
  _onLate(old, m) {
    const s = m.struct && this.struct ? this.struct.take(m.struct) : null;
    const b = this._builder;
    if (b && b.redo) { const c = this.cells.get(b.cell.key); if (c) { c.overRedo = true; this._redo.set(c.key, now()); } }      // (what is being built anew just now begins again)
    this._abortBuild(); this._check = null;
    // (what was worked out from the old one goes with it, also what the tiles beside it found when they looked over the border)
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      const key = (old.tx + dx) * KEYM + old.ty + dy, t = this._tiles.get(key);
      this.hydro.levels.delete(key);
      if (!t || t.state !== 'ready') continue;
      const n = { key, tx: t.tx, ty: t.ty, state: 'ready', data: t.data, error: null, used: t.used, req: t.req, since: t.since, owed: t.owed, walls: t.walls, w: t.w };
      if (t === old) { n.data = m.data; n.owed = false; n.walls = s && hasWalls() ? s.walls : null; }
      this._tiles.set(key, n);
    }
    this._nCache.clear();
    this.hydro.serial++;
    const x0 = old.tx * K - 2, z0 = old.ty * K - 2;
    for (const c of this.cells.values()) if (c.gx >= x0 && c.gx <= x0 + K + 3 && c.gy >= z0 && c.gy <= z0 + K + 3) { c.overRedo = true; this._redo.set(c.key, now()); }
    this._dirty = true;
  }
  _onTile(m) {
    if (m && m.type === 'net') { this._netAt = now(); this.netBytes += m.bytes; }
    if (m && m.type === 'lame' && this._mode === 'worker' && this._more >= 0) { this._spareHere(null); this.o.send({ type: 'more', on: false }); }      // (it works from the map alone: all tiles or none)
    if (!m || (m.type !== 'tile' && m.type !== 'here')) return;
    this._wake();
    const key = m.tx * KEYM + m.ty, tile = this._tiles.get(key);
    if (m.type === 'here') { if (tile && tile.state === 'loading' && m.id === tile.req) { tile.here = true; this._netAt = now(); } return; }      // (downloaded; working it out takes a while)
    if (m.late) { if (tile && tile.state === 'ready' && m.id === tile.req) this._onLate(tile, m); return; }
    if (!tile || tile.state !== 'loading' || m.id !== tile.req) return; // answer to a request that was made again (main-thread fallback, retry)
    this._inflight = Math.max(0, this._inflight - 1);
    if (m.ok) {
      tile.state = 'ready'; tile.data = m.data; tile.owed = !!m.owed; tile.error = null; if (m.struct && this.struct) { const s = this.struct.take(m.struct); tile.walls = s && hasWalls() ? s.walls : null; } this.hydro.serial++;
      this.o.send({ type: 'places', key, list: m.data.places });
      // cells that were built without this tile's share of their ground layers get it now
      for (const c of this.cells.values()) if (c.overMissing && c.overMissing.indexOf(key) >= 0) { c.overRedo = true; this._redo.set(c.key, now()); }
    }
    else { tile.state = 'failed'; tile.error = this._friendlyError(m.error); console.warn('[world] tile ' + m.tx + '/' + m.ty + ' failed: ' + m.error); }
    tile.used = now();
    this._dirty = true;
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
    const cell = {
      key: gx * KEYM + gy, tx: tile.tx, ty: tile.ty, cx, cy, gx, gy, x0, z0, x1, z1, ox: (x0 + x1) / 2, oz: (z0 + z1) / 2, id: 0,
      buildings: [], roads: [], nodes: [], pois: rec.pois, places: rec.places, water: [], green: [],
      // extensions used by the meshers (and available to other modules)
      waterHoles: [], landuse: [], areas: [], walks: [], patches: list(9), stopLines: list(10), junctionBoxes: list(11),
      fences: [], railCrossings: list(13), barriers: [], columns: [],   // barriers: fences + unseen crossing guards, columns: of viaducts (collision)
      patchesUp: NONE, stopLinesUp: NONE, railCrossingsUp: NONE, maybe: [],   // the same on bridges, and fences that depend on one (_levels)
      // open water and decks (see _openWater, _decks): the body each outline of cell.water belongs to, real shores with the
      // water on their right, what the ground opens for, areas that cover water, decks (and piers) one can stand on
      waterBody: [], shores: [], opening: null, covered: [], decks: [], halls: null, levels: null,
      // what they were made from, to see whether better data moves them (_moved)
      settled: true, serial: 0, probes: [], deckProbes: [], railProbes: new Map(), levelsFinal: true, cooked: null,
      // tracks at their own level: lines with heights [{ rd, pts, y, air: only its underside, above a street }], and what
      // the ground opens for beside them (js/beds.js)
      tracks: null, beds: null,
      // stairs and lifts (js/stairs.js); low: what the ground opens for along stairs and ways below it (js/lowways.js), and shutters
      stairs: null, lifts: [], shapes: null, low: { cut: { rings: [], quads: [], edges: [] }, gates: [], ways: [], roofs: [] }, plates: [],
      tileRect: { x0: d.xb[0], z0: d.zb[0], x1: d.xb[K], z1: d.zb[K] }, _col: null, _fbb: null, _cbb: null, buildMs: 0,
      // the result (js/cellmesh.js): the arrays of its meshes, the mask of what is open in its ground
      meshes: null, mask: null, faces: null,      // (faces: what the camera keeps clear of)
      // relief (see _surface): the height surface, the elevation data under it, how good that was (terrain QUALITY 0 … 3), and
      // what the mesher needs to seat viaducts and buildings
      lat: null, dem: null, terrainQuality: 0, demScore: 0, baseSerial: -1, demY: null, beyond: null, waysBy: null, over: null, overMissing: null, overRedo: false,
    };
    const sub = (o, n) => C.subarray(o, o + n * 2);
    let a = list(0), i = 0;
    while (i < a.length) {
      const nh = a[i + 9], holes = [];
      for (let h = 0; h < nh; h++) holes.push(sub(a[i + 10 + h * 2], a[i + 11 + h * 2]));
      if (a[i + 2] < 0) cell.low.roofs.push(sub(a[i], a[i + 1]));                 // (the roof over a stair that goes down: js/stairs.js)
      else cell.buildings.push({ ring: sub(a[i], a[i + 1]), holes, h: a[i + 2], minH: a[i + 3], cx: a[i + 4], cz: a[i + 5], rad: a[i + 6], area: a[i + 7], estimated: (a[i + 8] & 1) === 1, colour: a[i + 8] >= 2 ? Math.floor(a[i + 8] / 2) - 1 : -1, _q: 0, _x0: 0, _z0: 0, _x1: 0, _z1: 0 });
      i += 10 + nh * 2;
    }
    a = list(1);
    for (i = 0; i < a.length; i += 14) {
      const n = a[i + 1], fl = a[i + 6], yo = a[i + 11];
      cell.roads.push({
        cls: S[a[i + 2]], sub: S[a[i + 3]], width: a[i + 4], sidewalk: a[i + 5], pts: sub(a[i], n),
        bridge: (fl & 1) !== 0, tunnel: (fl & 2) !== 0, oneway: (fl & 4) !== 0, layer: a[i + 7], name: a[i + 8] ? S[a[i + 8]] : null, len: a[i + 9],
        swSide: a[i + 10], surface: (fl & 16) ? 'unpaved' : (fl & 32) ? 'paved' : null, covered: (fl & 64) !== 0, pr: this.hydro.profileOf(tile, yo),
        di: a[i + 12], s0: a[i + 13], parts: null, ey: null, on: null, high: false, line: null,                // (parts, ey, on: see _decks; line: see _tracks)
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

  // what stops a walker: the bounds of the buildings and of the fences, and the buildings by squares of BUCKET m (js/world.js: collide)
  _collision(cell) {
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
        const e = fs[i].run || 0;        // (a retaining wall is as thick as it leans)
        fb[i * 4] = ax - e; fb[i * 4 + 1] = az - e; fb[i * 4 + 2] = bx + e; fb[i * 4 + 3] = bz + e;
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
}
