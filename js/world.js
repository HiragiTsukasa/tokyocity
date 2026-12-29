// World: the real map around the player, on the main thread.
//  - the cells (a z14 map tile, ≈ 1987 m wide at Tokyo, is split into CONFIG.CELLS² of them) are BUILT elsewhere: js/cellbuilder.js
//    turns map tiles and elevation data into everything a cell needs, in the cell worker (js/cellworker.js, js/celllink.js). This
//    module says where cells are needed (_scan), takes over the finished ones (_take), draws them (js/meshers.js: mountCell) and
//    answers from their records what is asked about heights, walls, water and decks
//  - cells are built up to viewRadius+48 m, hidden once fully inside the fog, disposed beyond viewRadius+150 m
//  - collision queries run against a per-cell spatial hash of building footprints (+ water areas, track-side fences)
//  - relief: every cell carries ONE height surface, cell.lat (js/lattice.js), made from the elevation data (js/terrain.js). It is
//    what is drawn (js/cellmesh.js lays every flat layer on it) and what terrainY() / groundY() answer from. A cell built on a
//    fallback because its elevation data could not be had is built again when better data has come (js/cellbuilder.js: "terrain")
//  - open water lies below the ground (js/water.js: levels, banks, the ground beside it). The surface goes on over it at
//    the height of the bank; where it is water the ground is opened (js/cellmesh.js) and nobody walks (_keep)
//  - a bridge, and any other way that crosses water, is a deck stretched from bank to bank: cell.decks. The way's record
//    keeps its whole line; along a deck it carries the height of every point (rd.ey) and a flag per piece (rd.on)
//  - stairs, footbridges and ways below the ground are floors in the same list (js/stairs.js, js/footways.js, js/lowways.js):
//    stair: 1 a flight; low: 1 a floor below the street, open to the sky; low: 2 a tunnel (clear: its height); lid: 1 the cover over
//    one. Whoever is on a level stays on it: a low floor counts only for feet that are down there, the sides of all of them hold
//    (_keep), and no single step leads over an edge between two levels (DROP)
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
import { shutAt } from './shutways.js?v=10';
import { CONFIG } from './config.js?v=10';
import { K, KEYM, BUCKET, cellCoord, cellRect, rectDist, pointInRing, clipRing } from './grid.js?v=10';
import { CellLink } from './celllink.js?v=10';
import * as codec from './cellpack.js?v=10';
import { initMeshers, mountCell, disposeCellMeshes, updateMaterials } from './meshers.js?v=10';
import { drapePolygon } from './drape.js?v=10';
import { deckAt, plateY, bedAt, waterY, waterRing } from './levels.js?v=10';
import { due } from './step.js?v=10';

const GATE_SLACK = 40;     // the walk gate only waits for neighbours this far inside the view radius (cells are built beyond it: js/grid.js: PREFETCH)
const WS = CONFIG.WORLD_SCALE; // 1 at true scale; the place-name distances below are written in real metres × WS
const WALL_R = 0.1;        // half thickness of an extra wall line (m)
const WALK_UNDER = 2.4;      // houses that begin this high above the ground stop nobody who walks (as in js/cellbuilder.js)
const BAY_H = 6, FENCE_TOP = 1.35;      // for the camera: heights of the front of a room under a viaduct and of a fence
const FACES_TOP = 7, FACES_LOW = 0.4;   // … and the faces it looks at begin less than this above the ground, and end more than this above it
const PARAPET = 1.3, PARA_OUT = 0.5, PARA_IN = 0.1;   // m that the side of a viaduct or a stair stands over its floor, and how far beside its edge it lies, for the camera
const WA = { d: 0, e: 0, over: 0, end: 0, i: 0, t: 0 };
const FENCE_R = 0.12;      // half thickness of a track-side fence (m)
const Y_SIDEWALK = 0.15, Y_PLATFORM = 0.156;
const DROP = 0.7;           // from a deck nobody steps down further than this …
const STEP_UP = 0.65;       // … nor up onto one that lies higher than this
const HEAD = 1.9;           // room somebody needs below a deck (m)
const LID = 2.9;            // over a stair that goes down the ground closes from this depth on (js/stairs.js)
const FACE_H = 1.8, FACE_D = 0.35;   // sheer(): a face in the ground of this height (m) within this distance stops who walks towards it
const EDGE = 0.3;           // nobody comes nearer than this to the edge of a bank or of a deck (m)
const now = () => performance.now();

// What is kept with a cell for the questions below, made when it is first asked (all in one object that looks the same for every cell)
class Look { constructor() { this.dsq = this.fsq = this.csq = this.shb = this.shut = this.ssq = this.nb = null; } }
// The standing cells around one (World._around), and what of them is asked for so often that it is worth a list of its own: at = which of them
// it is itself (−1: there is none), shut = those with closed rooms under a viaduct, walls = the extra walls that reach into it (and when that was looked up)
class Around extends Array { constructor(rev, own) { super(); this.rev = rev; this.own = own; this.at = -1; this.shut = null; this.walls = null; this.wrev = -1; } }
const look = (cell) => cell._look || (cell._look = new Look());
// What a cell is asked most often, how it is looked through fastest: the boxes [x0, z0, x1, z1] of its decks, after one around all of them, …
function deckBoxes(cell) {
  const D = cell.decks, B = cell._dbx = new Float64Array(D.length * 4 + 4);
  B[0] = B[1] = Infinity; B[2] = B[3] = -Infinity;
  for (let i = 0, o = 4; i < D.length; i++, o += 4) {
    const d = D[i];
    B[o] = d.x0; B[o + 1] = d.z0; B[o + 2] = d.x1; B[o + 3] = d.z1;
    if (d.x0 < B[0]) B[0] = d.x0; if (d.z0 < B[1]) B[1] = d.z0; if (d.x1 > B[2]) B[2] = d.x1; if (d.z1 > B[3]) B[3] = d.z1;
  }
  return B;
}
// … squares of the ground with the numbers of those things that lie in them, in their order: a place is asked about what is around it and not
// about all that a cell holds. at(x, z) → square, or −1 outside all of them; items[start[s]] … items[start[s + 1] − 1] are in it.
class Squares {
  /** n things; box(i, put): calls put(x0, z0, x1, z1) for each piece of thing i, as far out as it may matter */
  constructor(n, box) {
    this.of = null; this.n = n;
    let x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity, i = 0;
    const each = (put) => { for (i = 0; i < n; i++) box(i, put); };
    each((a, b, c, d) => { if (a < x0) x0 = a; if (b < z0) z0 = b; if (c > x1) x1 = c; if (d > z1) z1 = d; });
    if (!(x1 >= x0)) { x0 = z0 = x1 = z1 = 0; }
    const s = this.s = Math.max(SQUARE, (x1 - x0) / 60, (z1 - z0) / 60), nx = this.nx = Math.floor((x1 - x0) / s) + 1, nz = this.nz = Math.floor((z1 - z0) / s) + 1;
    this.x0 = x0; this.z0 = z0;
    const start = this.start = new Uint32Array(nx * nz + 1), last = new Int32Array(nx * nz).fill(-1), over = (f) => { last.fill(-1); each((a, b, c, d) => { for (let v = Math.floor((b - z0) / s), v1 = Math.floor((d - z0) / s); v <= v1; v++) for (let u = Math.floor((a - x0) / s), u1 = Math.floor((c - x0) / s); u <= u1; u++) { const k = v * nx + u; if (last[k] !== i) { last[k] = i; f(k); } } }); };
    over((k) => start[k + 1]++);
    for (let k = 0; k < nx * nz; k++) start[k + 1] += start[k];
    const items = this.items = n < 65536 ? new Uint16Array(start[nx * nz]) : new Uint32Array(start[nx * nz]), to = start.slice();
    over((k) => { items[to[k]++] = i; });
  }
  at(x, z) { const u = Math.floor((x - this.x0) / this.s), v = Math.floor((z - this.z0) / this.s); return u < 0 || v < 0 || u >= this.nx || v >= this.nz ? -1 : v * this.nx + u; }
}
const SQUARE = 8, REACH = 1.8;     // m; things are listed this far around them: whoever asks for more looks through all
const line = (p, m, put) => { for (let k = 0; k + 3 < p.length; k += 2) put(Math.min(p[k], p[k + 2]) - m, Math.min(p[k + 1], p[k + 3]) - m, Math.max(p[k], p[k + 2]) + m, Math.max(p[k + 1], p[k + 3]) + m); };
const deckSquares = (cell) => look(cell).dsq || (look(cell).dsq = new Squares(cell.decks.length, (i, put) => { const d = cell.decks[i]; if (d.ring) put(d.x0 - REACH, d.z0 - REACH, d.x1 + REACH, d.z1 + REACH); else line(d.pts, Math.max(d.l, d.r) + REACH, put); }));
const fenceSquares = (cell) => look(cell).fsq || (look(cell).fsq = new Squares(cell.barriers.length, (i, put) => { const f = cell.barriers[i]; line(f.pts, (f.top ? f.run : 0) + REACH, put); }));
const wallSquares = (w) => w.sq || (w.sq = new Squares(w.items.length / 6, (i, put) => { const o = i * 6, I = w.items; put(I[o] - REACH, I[o + 1] - REACH, I[o + 2] + REACH, I[o + 3] + REACH); }));
// (the piers of a landmark come and go: js/structures.js)
function columnSquares(cell) {
  const C = cell.columns; let S = look(cell).csq;
  if (!S || S.of !== C || S.n !== C.length) { S = look(cell).csq = new Squares(C.length, (i, put) => { const c = C[i], a = c.a + REACH, w = c.w + REACH, ex = Math.abs(c.ux) * a + Math.abs(c.uz) * w, ez = Math.abs(c.uz) * a + Math.abs(c.ux) * w; put(c.x - ex, c.z - ez, c.x + ex, c.z + ez); }); S.of = C; }
  return S;
}
// the closed rooms under its viaducts (outlines, each once), and the box around all of them
const ringBox = (r, put) => { let x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity; for (let i = 0; i < r.length; i += 2) { const x = r[i], z = r[i + 1]; if (x < x0) x0 = x; if (x > x1) x1 = x; if (z < z0) z0 = z; if (z > z1) z1 = z; } put(x0, z0, x1, z1); };
function shutBox(cell) {
  const B = look(cell).shb = [Infinity, Infinity, -Infinity, -Infinity], S = new Set();
  for (const f of cell.barriers || []) if (f.shut) S.add(f.shut);
  look(cell).shut = [...S];
  for (const r of S) ringBox(r, (a, b, c, d) => { B[0] = Math.min(B[0], a); B[1] = Math.min(B[1], b); B[2] = Math.max(B[2], c); B[3] = Math.max(B[3], d); });
  return B;
}
// … and of its kerb corners (outlines of six points; pt: cell.patches or cell.patchesUp)
function patchBoxes(cell, pt) {
  const k = pt === cell.patches ? '_pbx' : '_pbu';
  if (cell[k]) return cell[k];
  const B = cell[k] = new Float64Array(pt.length / 3);
  for (let o = 0; o + 11 < pt.length; o += 12) {
    let x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity;
    for (let i = o; i < o + 12; i += 2) { const x = pt[i], z = pt[i + 1]; if (x < x0) x0 = x; if (x > x1) x1 = x; if (z < z0) z0 = z; if (z > z1) z1 = z; }
    const q = o / 3;
    B[q] = x0; B[q + 1] = z0; B[q + 2] = x1; B[q + 3] = z1;
  }
  return B;
}

// Is a raised way of the map a flight: one that climbs, stairs or a ramp? (its foot counts too: the model of a station stands around it)
function climbs(d) {
  if (d.up === undefined) {
    let lo = Infinity, hi = -Infinity;
    if (d.path && !d.motor && !d.rail && !d.low && d.ey) for (const v of d.ey) { if (v < lo) lo = v; if (v > hi) hi = v; }
    d.up = hi - lo > 0.8;
  }
  return d.up;
}
export class World {
  /** link: the line to the builder of the cells, if it is at work already (js/early.js). */
  constructor(G, link) {
    this.G = G;
    this.cells = new Map();            // the cells that stand
    this.status = { loading: 0, failed: false, error: null };
    this.buildBudgetMs = 8;
    this.hurry = false;                // nobody sees the 3D view (title, dark screen of a trip): there is more time for the cells
    this.lastBuildMs = 0;              // CPU time that building the most recently finished cell took (in the cell worker)
    this.stats = { cellsBuilt: 0, buildMsTotal: 0, buildMsMax: 0, stepMsMax: 0, takeMsMax: 0 };   // stepMsMax: longest uninterrupted piece of a cell build, takeMsMax: longest time it took this thread to take a cell over (ms)
    this.netAt = 0; this.netBytes = 0;   // when map data last arrived, and how much of it so far
    this._pending = 0;                 // needed map tiles that are not there yet
    this._places = new Map(); this._placesRev = 0;   // key of a map tile → its place names
    this._builtCbs = [];
    this._disposedCbs = [];
    this._waiters = [];
    this._linger = [];                 // recently resolved teleport targets kept alive for a moment
    this._px = 0; this._pz = 0; this._hasPos = false;
    this._scanX = 1e12; this._scanZ = 1e12; this._dirty = true; this._frame = 0;
    this._lastUpdate = 0;
    this._pumpTimer = 0;
    this._qid = 1;
    this._town = { x: 1e12, z: 1e12, v: 0, cb: -1, name: null, label: null };
    this._tmp = { x: 0, z: 0 };
    this._tmpG = { gx: 0, gy: 0 };
    this._hint = { x: 0, z: 0, until: 0 };   // last point a failed isReadyAt() asked about
    this._scanG = { gx: 1e9, gy: 1e9 };
    this._walls = new Map();           // extra wall lines (see setWalls)
    this._faceQ = []; this._faceRev = 0;   // cells whose faces are still to be kept (see _keepFaces)
    this._solid = null; this._escape = null;   // real building models (see setSolid)
    this._lastCell = null;             // most recent answer of _cellAt
    this._nDecks = 0;                  // decks in all standing cells
    this._rev = 0; this._bars = 0; this._deep = 0; this._wrev = 0; this._nbAt = { x: NaN, z: NaN, list: null };     // counts up with every cell that comes or goes; see _around
    this._dk = { top: 0, deck: null, street: 0, roof: 0, slab: 0, over: null };   // answer of _decksAt
    this._da = new Float64Array(5).fill(NaN);   // what it was asked
    this._do = { d: 0, e: 0, over: 0, end: 0, i: 0, t: 0 };   // scratch of deckAt
    this.terrainStats = { fallbackBuilds: 0, rebuilds: 0, latticeMs: 0, lattices: 0 };
    // the builder (js/cellbuilder.js) and what it has said last about how things stand (_updateStatus there)
    this.link = link || new CellLink(); this._linked = false;
    this._state = { loading: 0, pending: 0, failed: false, error: null, bad: [], round: 0, seen: 0, net: 0, dem: 0, busy: false, tiles: 0, stats: null };
    this._asked = 0; this._need = null;    // number and content of the last message about where cells are needed
    this._round = 0;                   // how often retry() was called
    this._inbox = [];                  // finished cells that have come and wait to be put up
    this._gone = [];                   // cells taken away, for the builder: [key, id, …]
    this._lastId = 0;                  // the highest id of a cell so far
  }

  // ------------------------------------------------------------------ public API
  /** Starts the workers, and the painting of the textures. init() does it if nobody has before: the earlier, the earlier the first cells stand. */
  start() {
    if (this._linked) return;
    this._linked = true;
    this._look = initMeshers(this.G.renderer);
    this.link.attach((m) => this._onBuilder(m), () => this._standing(), codec);
    this.link.start();
  }
  async init() { this.start(); }
  onCellBuilt(fn) { this._builtCbs.push(fn); this.cells.forEach((c) => { try { fn(c); } catch (e) { console.error(e); } }); }
  onCellDisposed(fn) { this._disposedCbs.push(fn); }

  update(px, pz) {
    this._px = px; this._pz = pz; this._hasPos = true; this._da[0] = NaN;
    this._lastUpdate = now();
    this._tick(this.hurry ? 3 * this.buildBudgetMs : this.buildBudgetMs);
    if (this._faceQ.length && !this.hurry) this._faceWork();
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

  /** Is somebody waiting for cells to arrive at a place (see whenReadyAt)? */
  get awaited() { return this._waiters.length > 0; }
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
    return this._pending > 0 || this._state.busy || this._state.seen !== this._asked;
  }
  /** Asks again for the map tiles that failed, and for those that have been loading for a while without a sign of life. */
  retry() {
    this.link.post({ type: 'retry', round: ++this._round });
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
    if (y !== undefined && this.isBelow(x, z, y)) return this._below(x, z, r, y);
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
            if (b.thru && this._aloft(px, pz, y)) continue;             // (a raised floor leads through it: js/clearhouses.js)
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
      if (this._walls.size && !this._aloft(px, pz, y)) { const w = this._wallPush(px, pz, r); if (w) { px = w.x; pz = w.z; moved = true; } }
      if (!moved) break;
    }
    // well inside a real building model (arrived there, or the model appeared around this spot): out to open ground
    if (this._solid && !this._aloft(px, pz, y) && this._solid(px, pz)) {
      const e = this._escape(px, pz);
      if (e) { px = e.x; pz = e.z; const w2 = this._walls.size ? this._wallPush(px, pz, r) : null; if (w2) { px = w2.x; pz = w2.z; } }
    }
    const w = this._keep(px, pz, y);
    if (!w) return { x: px, z: pz };
    // (between two waters, at the tip of a pier: no dry place where it leads)
    const lost = !w.stop && y !== undefined && this._wetAt(w.x, w.z) && !(this._nDecks && this._decksAt(w.x, w.z, y, 0).top >= y - DROP);
    return { x: w.x, z: w.z, stop: w.stop || lost };
  }

  /** Is somebody with his feet at height y in a tunnel or a cutting, more than a man's height below the ground? (Houses and fences up there are not in his way.) */
  isBelow(x, z, y) {
    if (!this._nDecks) return false;
    const D = this._decksAt(x, z, y, 0);
    return D.low > y - DROP && this.terrainY(x, z) > y + 2;
  }
  /**
   * Somebody on the ground at (x, z), feet at height y, on his way in the direction (dx, dz): is he right before a face in the ground, a retaining wall
   * without a railing, higher than a man climbs or jumps down? Who stands on the slope of the face itself is let go.
   */
  sheer(x, z, dx, dz, y) {
    const l = Math.sqrt(dx * dx + dz * dz);
    if (l < 1e-6 || Math.abs(this.terrainY(x, z) - y) > 0.3) return false;
    const u = dx / l * (l + FACE_D), v = dz / l * (l + FACE_D), f = this.floorY(x + u, z + v, y);
    if (!(Math.abs(f - y) > FACE_H)) return false;
    return Math.abs(this.floorY(x - u, z - v, y) - y) < FACE_H / 2 && (this._abuts(x, z, y, f) || !(this._led(x + u, z + v, dx / l, dz / l, f) && this._led(x, z, dx / l, dz / l, y)));
  }
  // Is the face before him the abutment of the bridge above him? (the way up there leads over it, not the one he is on)
  _abuts(x, z, y, f) {
    if (!this._nDecks || f < y) return false;
    const D = this._decksAt(x, z, y, 0, true);
    return D.over !== null && Math.abs(D.roof + D.over.th - f) < 1;
  }
  /** The same for a step already found, from (x, z) to (qx, qz): does it end more than FACE_H above or below him, though he does not stand on a slope that steep? */
  leaps(x, z, qx, qz, y) {
    const f = this.floorY(qx, qz, y);
    if (!(Math.abs(f - y) > FACE_H)) return false;
    const l = Math.hypot(qx - x, qz - z) || 1, ux = (qx - x) / l, uz = (qz - z) / l;
    return Math.abs(this.floorY(x, z, y) - y) < FACE_H / 2 && Math.abs(this.floorY(2 * x - qx, 2 * z - qz, y) - y) < FACE_H / 2 && (this._abuts(x, z, y, f) || !(this._led(qx, qz, ux, uz, f) && this._led(x, z, ux, uz, y)));
  }
  // (where a way of the map leads over the wall it stays open: better a high step than a street that ends)
  // (for who follows it: beside it, across it the wall is a wall; and he must be on it at his height y: the street that begins on top of an abutment is not his)
  _led(x, z, ux, uz, y) {
    const c = this._cellAt(x, z);
    if (c) for (const rd of c.roads) {
      if (rd.tunnel || rd.cls === 'motorway' || rd.cls === 'rail' || rd.cls === 'transit') continue;
      const p = rd.pts, r = rd.width / 2;
      for (let i = 0; i + 3 < p.length; i += 2) {
        const ax = p[i], az = p[i + 1], ex = p[i + 2] - ax, ez = p[i + 3] - az, l = Math.sqrt(ex * ex + ez * ez) || 1;
        if (Math.abs(ex * ux + ez * uz) < 0.75 * l) continue;
        const t = Math.max(0, Math.min(1, ((x - ax) * ex + (z - az) * ez) / (l * l))), qx = ax + ex * t - x, qz = az + ez * t - z;
        if (qx * qx + qz * qz >= r * r) continue;
        if (rd.on && rd.ey && rd.on[i / 2] && Math.abs(rd.ey[i / 2] + (rd.ey[i / 2 + 1] - rd.ey[i / 2]) * t - y) > 1) continue;
        // (a way that ends here reaches no further than its end)
        const o = ((x - ax) * ex + (z - az) * ez) / l; if ((i === 0 && o < -0.15) || (i + 5 >= p.length && o > l + 0.15)) continue;
        return true;
      }
    }
    return false;
  }
  _below(x, z, r, y) {
    const f = this._fencePush(x, z, r, y);
    if (f) { x = f.x; z = f.z; }
    const w = this._keep(x, z, y);
    return w ? { x: w.x, z: w.z, stop: w.stop } : { x, z };
  }

  /** True if a circle overlaps a building (pass water=true to also treat open water as blocked). */
  isBlocked(x, z, r, water, y) {
    r = r || 0;
    if (y !== undefined && this.isBelow(x, z, y)) return false;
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
          if (b.thru && this._aloft(x, z, y)) continue;
          const res = this._probe(b, cell.tileRect, x, z);
          if (res.inside || res.d < r) return true;
        }
      }
    }
    if (this._columnPush(x, z, r, y, true)) return true;
    if (this._inShut(x, z, y)) return true;
    if (!this._aloft(x, z, y)) {
      if (this._walls.size && this._wallPush(x, z, r, true)) return true;
      if (this._solid && this._solid(x, z)) return true;
    }
    if (water && this.isWater(x, z)) return true;
    return false;
  }

  /** Is the place, for somebody with his feet at height y, inside a pier or a column, or on a wall or a railing (r: his radius)? all: or in a house. */
  barred(x, z, r, y, all) { return (all ? this.isBlocked(x, z, r, false, y) : this._columnPush(x, z, r, y, true) === true) || this._fencePush(x, z, r, y) !== null; }

  /** The built cell containing (x,z), or null. */
  cellAt(x, z) { return this._cellAt(x, z); }
  /** Do all the map cells stand that reach into a rectangle? */
  covers(x0, z0, x1, z1) {
    const a = cellCoord(x0, z0, {}), b = cellCoord(x1, z1, {});
    for (let gx = a.gx; gx <= b.gx; gx++) for (let gy = a.gy; gy <= b.gy; gy++) if (!this.cells.has(gx * KEYM + gy)) return false;
    return true;
  }
  /** True if (x,z) lies inside a solid building footprint of the map data (shown or hidden), or within r of one of its walls. */
  inFootprint(x, z, r, y) {
    r = r || 0;
    if (y !== undefined && this.isBelow(x, z, y)) return false;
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
  setWalls(key, set) { this._wrev++; if (set && set.items.length) this._walls.set(key, set); else this._walls.delete(key); }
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
  // does a circle touch one of the extra walls?
  _wallHit(x, z, rr) {
    const L = this._around(x, z);
    if (L.wrev !== this._wrev) {
      const c = L.own; L.wrev = this._wrev; L.walls = [];
      for (const w of this._walls.values()) if (!c || (c.x0 - REACH <= w.x1 && c.x1 + REACH >= w.x0 && c.z0 - REACH <= w.z1 && c.z1 + REACH >= w.z0)) L.walls.push(w);
    }
    for (let q = 0; q < L.walls.length; q++) {
      const w = L.walls[q];
      if (x + rr < w.x0 || x - rr > w.x1 || z + rr < w.z0 || z - rr > w.z1) continue;
      const it = w.items, sg = w.segs, S = wallSquares(w), sq = S.at(x, z);
      if (sq < 0) continue;
      const qx = x - w.ox, qz = z - w.oz;
      for (let j = S.start[sq], je = S.start[sq + 1]; j < je; j++) {
        const i = S.items[j] * 6;
        if (x + rr < it[i] || x - rr > it[i + 2] || z + rr < it[i + 1] || z - rr > it[i + 3]) continue;
        for (let k = it[i + 4] * 4, e = k + it[i + 5] * 4; k < e; k += 4) {
          const ax = sg[k], az = sg[k + 1], ex = sg[k + 2] - ax, ez = sg[k + 3] - az, l2 = ex * ex + ez * ez;
          let t = l2 > 0 ? ((qx - ax) * ex + (qz - az) * ez) / l2 : 0; t = t < 0 ? 0 : t > 1 ? 1 : t;
          const ox = qx - ax - ex * t, oz = qz - az - ez * t;
          if (Math.sqrt(ox * ox + oz * oz) < rr) return true;
        }
      }
    }
    return false;
  }
  // pushes a circle off the extra walls it overlaps; returns the corrected point or null (test = only report a hit)
  _wallPush(x, z, r, test) {
    const rr = r + WALL_R;
    if (rr <= REACH) { const on = this._wallHit(x, z, rr); if (test || !on) return on || null; }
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

  // pushes a circle off the columns of viaducts it overlaps (cell.columns, see js/cellmesh.js buildColumns); returns the
  // corrected point or null (test = only report a hit). y: where its feet are; a column ends below its viaduct.
  _columnPush(x, z, r, y, test) {
    let hit = false, px = x, pz = z, top;      // (top: for whoever asks without a height, the floor that floorY gives him there: a pier under the bridge he is on does not stop him)
    for (const cell of this.cells.values()) {
      const bb = cell._cbb;
      if (!bb || px + r < bb[0] || px - r > bb[2] || pz + r < bb[1] || pz - r > bb[3]) continue;
      // (once he has been pushed all that follow are looked at: he may be near others now)
      const C = cell.columns, S = r <= REACH && !hit ? columnSquares(cell) : null, sq = S ? S.at(px, pz) : 0;
      if (sq < 0) continue;
      for (let j = S ? S.start[sq] : 0, e = S ? S.start[sq + 1] : C.length, all = !S; j < e; j++) {
        const at = all ? j : S.items[j], c = C[at];
        const dx = px - c.x, dz = pz - c.z, u = dx * c.ux + dz * c.uz, v = dx * c.uz - dz * c.ux;
        const eu = Math.abs(u) - c.a, ev = Math.abs(v) - c.w;
        if (eu >= r || ev >= r || (eu > 0 && ev > 0 && eu * eu + ev * ev >= r * r) || c.y1 < (y !== undefined ? y : top !== undefined ? top : (top = this.floorY(x, z))) + 0.3) continue;
        if (test) return true;
        let nu = u, nv = v;
        if (eu > 0 && ev > 0) { const k = (r + 0.002) / Math.sqrt(eu * eu + ev * ev); nu = Math.sign(u) * (c.a + eu * k); nv = Math.sign(v) * (c.w + ev * k); }
        else if (eu > ev) nu = (u < 0 ? -1 : 1) * (c.a + r + 0.002);
        else nv = (v < 0 ? -1 : 1) * (c.w + r + 0.002);
        px = c.x + nu * c.ux + nv * c.uz; pz = c.z + nu * c.uz - nv * c.ux;
        hit = true;
        if (!all) { all = true; j = at; e = C.length; }
      }
    }
    if (!hit) return null;
    const out = this._cp || (this._cp = { x: 0, z: 0 });
    out.x = px; out.z = pz;
    return out;
  }

  /** Is there a pier, a column, a wall or a railing whose box reaches into this one? If not, barred() says no everywhere in it. (_bars: counts up whenever that may change) */
  anyBar(x0, z0, x1, z1) {
    for (const cell of this.cells.values()) {
      const cb = cell._cbb, fb = cell._fbb;
      if (cb && x1 >= cb[0] && x0 <= cb[2] && z1 >= cb[1] && z0 <= cb[3]) for (const c of cell.columns) { const e = c.a + c.w; if (c.x + e >= x0 && c.x - e <= x1 && c.z + e >= z0 && c.z - e <= z1) return true; }
      if (fb && x1 >= cell.x0 - 4 && x0 <= cell.x1 + 4 && z1 >= cell.z0 - 4 && z0 <= cell.z1 + 4) for (let o = 0; o < fb.length; o += 4) if (x1 >= fb[o] && x0 <= fb[o + 2] && z1 >= fb[o + 1] && z0 <= fb[o + 3]) return true;
    }
    return false;
  }

  /** Nearest free point on a walkable road/path of the loaded cells (kerb side where the road has a sidewalk). */
  nearestWalkable(x, z) {
    const cand = [];
    for (const cell of this.cells.values()) {
      for (const rd of cell.roads) {
        if (rd.tunnel || rd.cls === 'motorway' || rd.cls === 'rail' || rd.cls === 'transit' || rd.sub === 'platform') continue;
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
    const D = this._decksAt(x, z, y, 0), t = D.top;
    // (a floor below the ground: a stair, a way that is dug in, a tunnel. The ground is open above it, or out of reach)
    if (D.low > -Infinity && (y === undefined ? D.open : D.open || (g > y + STEP_UP && D.low > y - 1.5))) return t;
    if (D.deck && D.deck.lid) return t;                               // (the cover of a tunnel: the ground is open around it)
    return t > g || (t > -Infinity && this._wetAt(x, z)) ? t : g;
  }
  // heights of the bridges at a place that can carry somebody, the highest first (those a step apart count as one)
  _deckLevels(x, z) {
    const O = this._do, g = this._cellCoord(x, z), H = [];
    if (this._nDecks) for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      const cell = this.cells.get((g.gx + dx) * KEYM + g.gy + dy);
      if (cell) for (const d of cell.decks) {
        if (d.rail || d.motor || x < d.x0 || x > d.x1 || z < d.z0 || z > d.z1) continue;
        if (d.ring) { if (pointInRing(d.ring, x, z)) H.push(plateY(d, x, z)); continue; }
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
    if (this._nDecks) { const D = this._decksAt(x, z, y, 0); if (D.low > y - DROP && D.low < this.terrainY(x, z) - 0.3) return { ground: true, above, low: true, y }; }
    return { ground: !(above < H.length && (H[above] > this.terrainY(x, z) || this._wetAt(x, z))), above };
  }
  floorOf(x, z, on) {
    if (on && on.low) { let b = NaN; for (const h of this._deckLevels(x, z)) if (!(Math.abs(h - on.y) >= Math.abs(b - on.y)) && Math.abs(h - on.y) < 2) b = h; if (b === b) return b; }     // (in a tunnel or a cutting)
    if (!on || !on.above) return this.floorY(x, z);        // (open sky above him: if there is a bridge now, he was on it)
    if (on.ground) return this.terrainY(x, z);
    const H = this._deckLevels(x, z);
    return H.length ? H[Math.min(on.above, H.length - 1)] : this.terrainY(x, z);
  }
  /** Underside of the lowest deck above somebody whose feet are at height y (Infinity: open sky). */
  roofY(x, z, y) {
    if (!this._nDecks) return Infinity;
    const D = this._decksAt(x, z, y, 0);
    return D.low > -Infinity && D.clear && (D.open || (y !== undefined && this.terrainY(x, z) > y + STEP_UP)) ? Math.min(D.roof, D.low + D.clear) : D.roof;
  }
  /** Does a bridge pass above the ground at (x, z), or less than m beside it? (No place for a tree or a lamp.) */
  bridgeOver(x, z, m) {
    if (!this._nDecks) return false;
    const O = this._do, c = this._cellCoord(x, z);
    let g = NaN;
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      const cell = this.cells.get((c.gx + dx) * KEYM + c.gy + dy);
      if (cell) for (const d of cell.decks) {
        if (x < d.x0 - m || x > d.x1 + m || z < d.z0 - m || z > d.z1 + m) continue;
        let h;
        if (d.ring) { if (!pointInRing(d.ring, x, z)) continue; h = plateY(d, x, z); }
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
    // (a neighbour matters within 16 m of its border)
    const xa = x - own.x0 > 16.1 ? 0 : -1, xb = own.x1 - x > 16.1 ? 0 : 1, za = z - own.z0 > 16.1 ? 0 : -1, zb = own.z1 - z > 16.1 ? 0 : 1;
    for (let dy = za; dy <= zb; dy++) for (let dx = xa; dx <= xb; dx++) {
      const cell = (dx || dy) ? this.cells.get((gx + dx) * KEYM + gy + dy) : own;
      if (!cell || (cell !== own && rectDist(cell, x, z) > 16)) continue;
      if (this._onSidewalk(cell, x, z, lvl)) return h;
    }
    const ar = own.areas;
    for (let i = 0; i < ar.length; i++) if (ar[i].kind === 'platform' && (lvl !== 1 || ar[i] === plate) && pointInRing(ar[i].ring, x, z)) return Y_PLATFORM;
    return 0;
  }
  /** Is there a platform on the ground at a place? */
  platformAt(x, z) {
    const c = this._cellAt(x, z), ar = c ? c.areas : [];
    for (let i = 0; i < ar.length; i++) if (ar[i].kind === 'platform' && !ar[i].over && pointInRing(ar[i].ring, x, z)) return true;
    return false;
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
    for (const pt of lvl === 1 ? [cell.patchesUp] : lvl === 2 || !cell.patchesUp.length ? [cell.patches] : [cell.patches, cell.patchesUp]) for (let o = 0, B = patchBoxes(cell, pt); o + 11 < pt.length; o += 12) {
      const q = o / 3;
      if (x < B[q] || x > B[q + 2] || z < B[q + 1] || z > B[q + 3]) continue;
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
    if (t.v === this._placesRev && t.cb === this.stats.cellsBuilt && Math.abs(t.x - x) < 4 && Math.abs(t.z - z) < 4) return t.name;
    const list = this._townList || (this._townList = []);
    list.length = 0;
    this._places.forEach((pl) => {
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
    t.x = x; t.z = z; t.v = this._placesRev; t.cb = this.stats.cellsBuilt; t.label = pick; t.name = pick ? pick.name : null;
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
      if (waterRing(this._cellAt(px, pz), px, pz)) { if (++wet >= 3) return true; } else wet = 0;
    }
    return false;
  }

  /** Dispose everything (used when the game is torn down). */
  dispose() {
    clearTimeout(this._pumpTimer);
    for (const cell of Array.from(this.cells.values())) this._disposeCell(cell);
    this.link.stop();
  }

  // ------------------------------------------------------------------ coordinates
  _cellCoord(x, z) { return cellCoord(x, z, this._tmpG); }
  _cellAt(x, z) {
    const c = this._lastCell;
    if (c && x >= c.x0 && x < c.x1 && z >= c.z0 && z < c.z1) return c;
    const g = this._cellCoord(x, z), cell = this.cells.get(g.gx * KEYM + g.gy) || null;
    if (cell) this._lastCell = cell;
    return cell;
  }
  // The standing cells around a place, its own among them, row by row; _deep: how far the place is from the border of its own cell (0: it has none).
  _around(x, z) {
    const M = this._nbAt;              // (one question of somebody's asks this several times over)
    if (M.x === x && M.z === z && M.list !== null && M.list.rev === this._rev) return M.list;
    const c = this._cellAt(x, z), l = c && look(c);
    let L = l && l.nb;
    if (L && L.rev === this._rev) this._deep = Math.min(x - c.x0, c.x1 - x, z - c.z0, c.z1 - z);
    else {
      const g = this._cellCoord(x, z), gx = g.gx, gy = g.gy;
      L = new Around(this._rev, c);
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const o = this.cells.get((gx + dx) * KEYM + gy + dy); if (o) { if (o === c) L.at = L.length; L.push(o); } }
      this._deep = 0;
      if (l) l.nb = L;
    }
    M.x = x; M.z = z; M.list = L;
    return L;
  }
  _cellRect(gx, gy) { return cellRect(gx, gy); }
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
    this.link.run(budget);             // (it builds here if it has to: js/celllink.js)
    // finished cells: one in a frame while somebody plays, more while nobody sees the 3D view
    while (this._inbox.length) { this._take(this._inbox.shift()); if (!this.hurry || now() - t0 >= budget) break; }
    if (this._gone.length) { this.link.post({ type: 'gone', list: this._gone }); this._gone = []; }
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

  // Tells the builder where cells are needed, and takes away those that nobody needs any more.
  _scan() {
    this._dirty = false; this._scanX = this._px; this._scanZ = this._pz;
    { const g = this._cellCoord(this._px, this._pz); this._scanG.gx = g.gx; this._scanG.gy = g.gy; }
    const pts = this._interest([]), R = this._viewRadius(), was = this._need;
    const need = { type: 'want', n: 0, pts, R, px: this._px, pz: this._pz, here: this._hasPos, waiting: this._waiters.length > 0, round: this._round, textured: !this._look || this._look.textured };
    if (!was || was.R !== need.R || was.here !== need.here || was.waiting !== need.waiting || was.textured !== need.textured || was.pts.length !== pts.length || Math.abs(was.px - need.px) + Math.abs(was.pz - need.pz) > 1 || pts.some((v, i) => (i % 3 < 2 ? Math.abs(v - was.pts[i]) > 1 : v !== was.pts[i]))) {
      need.n = ++this._asked; this._need = need;
      this.link.post(need);
    }
    // dispose far cells; cells that are kept for hysteresis but lie completely inside the fog are not drawn
    const q = (this.G && this.G.config && this.G.config.q) || CONFIG.q, vis = (q.fogFar || R + 40) + 16;
    for (const cell of this.cells.values()) {
      if (!this._near(cell)) { (this._toDispose || (this._toDispose = [])).push(cell); continue; }
      const show = !this._hasPos || rectDist(cell, this._px, this._pz) <= vis;
      if (cell.group.visible !== show) cell.group.visible = show;
    }
    if (this._toDispose && this._toDispose.length) {
      for (const cell of this._toDispose) this._disposeCell(cell);
      this._toDispose.length = 0;
    }
  }
  // does a cell lie where somebody still needs it?
  _near(cell) {
    const pts = this._need ? this._need.pts : [], far = this._viewRadius() + 150;
    for (let i = 0; i < pts.length; i += 3) if (rectDist(cell, pts[i], pts[i + 1]) <= far) return true;
    return false;
  }

  // ------------------------------------------------------------------ the builder
  _onBuilder(m) {
    if (m.type === 'cell') { this._lastId = Math.max(this._lastId, m.cell.id); this._inbox.push(m); if (this._waiters.length) this._startPump(); }
    else if (m.type === 'state') {
      if (m.net !== this._state.net) { this.netAt = now(); this.netBytes = m.net; }
      this._state = m;
      this.G.terrain.heard(m);
      if (m.stats) { const s = m.stats, T = this.terrainStats; T.fallbackBuilds = s.fallbackBuilds; T.latticeMs = s.latticeMs; T.lattices = s.lattices; }
      if (this._waiters.length) this._startPump();
    } else if (m.type === 'places') { if (m.list) this._places.set(m.key, m.list); else this._places.delete(m.key); this._placesRev++; }
    else if (m.type === 'ground') this.G.terrain.start(m);
    // (another builder takes over: nothing that was asked of the last one counts, js/celllink.js)
    else if (m.type === 'anew') { this._need = null; this._inbox.length = 0; this._state = Object.assign({}, this._state, { loading: 1, failed: false, bad: [], seen: 0, busy: false, lost: false }); this._dirty = true; if (this._waiters.length) this._startPump(); }
    // (there is none at all: its code could not be loaded)
    else if (m.type === 'lost') this._state = Object.assign({}, this._state, { loading: 0, pending: 0, failed: true, error: m.error, busy: false, lost: true, seen: this._asked, round: this._round });
  }
  // the standing cells for a builder that starts with them (js/cellbuilder.js: adopt). Those built without all of their data are
  // left out: it builds them again.
  _standing() {
    const out = [];
    for (const c of this.cells.values()) {
      if (!c.settled || c.overMissing || c.terrainQuality < 3) continue;
      const feet = [];
      for (const b of c.buildings) if (b.footY === b.footY && b.footY !== undefined && (b._x0 < c.x0 || b._x1 > c.x1 || b._z0 < c.z0 || b._z1 > c.z1)) feet.push({ ring: b.ring, footY: b.footY, _x0: b._x0, _x1: b._x1, _z0: b._z0, _z1: b._z1 });
      out.push({ key: c.key, id: c.id, tx: c.tx, ty: c.ty, gx: c.gx, gy: c.gy, x0: c.x0, z0: c.z0, x1: c.x1, z1: c.z1, ox: c.ox, oz: c.oz, lat: c.lat, buildings: feet,
        terrainQuality: c.terrainQuality, demScore: c.demScore, baseSerial: 0, overMissing: null, overRedo: false, cooked: null, probes: null, railProbes: null, deckProbes: null });
    }
    return { list: out, last: this._lastId };
  }
  // Puts a finished cell up. One that is built again takes the place of the standing one in the same step: nobody sees a hole or a
  // cell without its surface.
  _take(m) {
    const cell = m.cell, t0 = now(), old = this.cells.get(cell.key);
    if (!old && !this._near(cell)) { this._gone.push(cell.key, cell.id); return; }      // (whoever wanted it is somewhere else by now)
    this._keepFaces(cell);
    mountCell(cell, this.G.renderer);
    // (next: what stands or moves on it can tell from that that its cell goes on: js/props.js, js/traffic.js)
    if (old) { if (this.beforeSwap) this.beforeSwap(cell); old.next = cell; this._disposeCell(old); cell.rebuilt = true; this.terrainStats.rebuilds++; }
    this.cells.set(cell.key, cell); this._rev++; this._bars++;
    this._nDecks += cell.decks.length;
    const scene = this.G.scene, st = this.stats;
    if (scene) scene.add(cell.group);
    this.lastBuildMs = cell.buildMs;
    st.cellsBuilt++; st.buildMsTotal += cell.buildMs; st.buildMsMax = Math.max(st.buildMsMax, cell.buildMs); st.stepMsMax = Math.max(st.stepMsMax, m.step || 0);
    for (const fn of this._builtCbs) { try { fn(cell); } catch (e) { console.error('[world] onCellBuilt handler failed', e); } }
    st.takeMsMax = Math.max(st.takeMsMax, now() - t0);
    if (this._waiters.length) this._checkWaiters();
  }
  _disposeCell(cell) {
    if (this.cells.get(cell.key) === cell) { this._nDecks -= cell.decks.length; if (!cell.next) this._gone.push(cell.key, cell.id); }
    this.cells.delete(cell.key); this._rev++; this._bars++;
    cell._look = null; this._nbAt.list = null; for (const c of this.cells.values()) look(c).nb = null;      // (nobody holds on to it)
    if (this._lastCell === cell) this._lastCell = null;
    for (const fn of this._disposedCbs) { try { fn(cell); } catch (e) { console.error('[world] onCellDisposed handler failed', e); } }
    disposeCellMeshes(cell);
    if (cell.group.parent) cell.group.parent.remove(cell.group);
    cell.group.clear();
    cell._col = null; cell.faces = cell._fsrc = cell._hung = null;
  }
  _updateStatus() {
    const s = this._state, st = this.status, old = s.round !== this._round;      // (old: it has not heard of the last retry() yet)
    this._pending = s.pending;
    st.loading = Math.max(s.loading, s.seen !== this._asked || old ? 1 : 0) + this._inbox.length;
    st.failed = s.failed && !old;
    st.error = st.failed ? s.error : null;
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
      const S = this._state, F = S.round !== this._round ? [] : S.lost ? [0, S.error] : S.bad;       // [key of a map tile, error, …]
      let bad = S.lost && F.length ? 0 : -1;
      for (let dy = -1; dy <= 1 && bad < 0; dy++) for (let dx = -1; dx <= 1 && bad < 0; dx++) {
        const k = Math.floor((gx + dx) / K) * KEYM + Math.floor((gy + dy) / K);
        for (let q = 0; q < F.length; q += 2) if (F[q] === k) bad = q;
      }
      if (bad >= 0) {
        this._waiters.splice(i, 1);
        this._dirty = true;
        w.reject(new Error(F[bad + 1] || '地図データを取得できませんでした'));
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

  // ------------------------------------------------------------------ collision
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

  // Is the place inside a room under a viaduct that is closed (js/spans.js: the front of a brick arch, the wall or the fence of a bay)?
  // Its lines stop who comes from outside; who is inside (he started there) may leave. Not for somebody 2 m above or below its ground.
  _inShut(x, z, y) {
    const L = this._around(x, z);
    if (L.shut === null) { L.shut = []; for (let q = 0; q < L.length; q++) { if (!look(L[q]).shb) shutBox(L[q]); if (look(L[q]).shut.length) L.shut.push(L[q]); } }
    for (let q = 0; q < L.shut.length; q++) {
      const cell = L.shut[q], B = look(cell).shb;
      if (x < B[0] || x > B[2] || z < B[1] || z > B[3] || rectDist(cell, x, z) > 20) continue;
      const S = look(cell).ssq || (look(cell).ssq = new Squares(look(cell).shut.length, (i, put) => ringBox(look(cell).shut[i], put))), sq = S.at(x, z);
      for (let j = sq < 0 ? 1 : S.start[sq], e = sq < 0 ? 0 : S.start[sq + 1]; j < e; j++) if (pointInRing(look(cell).shut[S.items[j]], x, z)) return y === undefined || Math.abs(this.terrainY(x, z) - y) <= 2;
    }
    return false;
  }
  // ------------------------------------------------------------------ track-side fences
  // pushes a circle off the nearest fence line it overlaps; returns the corrected point or null
  // The edge of an opening in the ground, at (x, z): is it below a bridge that leads across at the height y?
  _carried(x, z, y, steps) {      // (steps: a flight of stairs counts too)
    if (!this._nDecks) return false;
    const D = this._decksAt(x, z, y, 0);
    return D.top > y - DROP && D.deck !== null && (!D.deck.low && !D.deck.stair || (steps === true && D.deck.stair === 1));
  }
  /** Does a retaining wall, the parapet of a viaduct or the side of a stair stand within r of (x, z), at the height y itself? For the camera: a
   *  walker's wall depends on where his feet are; the lens may be higher than its foot, or beside a bridge that he does not reach. */
  wallAt(x, z, r, y) {
    const O = WA, L = this._around(x, z), own = this._deep > r + 2 ? this._cellAt(x, z) : null;
    for (let q = own ? L.at : 0, n = own ? q + 1 : L.length; q < n; q++) {
      const cell = L[q];
      if (own ? cell !== own : rectDist(cell, x, z) > r + 2) continue;
      const fs = cell.barriers, fb = cell._fbb, SF = fb && r <= REACH ? fenceSquares(cell) : null, qf = SF ? SF.at(x, z) : 0;
      if (fb && qf >= 0) for (let j = SF ? SF.start[qf] : 0, e = SF ? SF.start[qf + 1] : fs.length; j < e; j++) {
        const i = SF ? SF.items[j] : j;
        const F = fs[i], T = F.top, Y = F.y;
        if (!T || x + r < fb[i * 4] || x - r > fb[i * 4 + 2] || z + r < fb[i * 4 + 1] || z - r > fb[i * 4 + 3]) continue;
        const p = F.pts, R = r + F.run;
        for (let k = 0; k + 3 < p.length; k += 2) {
          const ex = p[k + 2] - p[k], ez = p[k + 3] - p[k + 1], l2 = ex * ex + ez * ez, t = l2 > 0 ? Math.max(0, Math.min(1, ((x - p[k]) * ex + (z - p[k + 1]) * ez) / l2)) : 0, cx = p[k] + ex * t, cz = p[k + 1] + ez * t, j = k >> 1;
          if ((x - cx) * (x - cx) + (z - cz) * (z - cz) < R * R && y > Y[j] + (Y[j + 1] - Y[j]) * t - 0.3 && y < T[j] + (T[j + 1] - T[j]) * t + 0.2) return true;
        }
      }
      const D = cell.decks, m = PARA_OUT + r, SD = D.length && m <= REACH ? deckSquares(cell) : null, qd = SD ? SD.at(x, z) : 0;
      if (qd >= 0) for (let j = SD ? SD.start[qd] : 0, e = SD ? SD.start[qd + 1] : D.length; j < e; j++) {
        const d = D[SD ? SD.items[j] : j];
        if (!d.pts || d.ring || d.lid || !(d.stair === 1 || d.rail || d.motor)) continue;
        if (x < d.x0 - m || x > d.x1 + m || z < d.z0 - m || z > d.z1 + m) continue;
        const h = deckAt(d.pts, d.ey, x, z, O), w = O.d >= 0 ? d.l : d.r;
        if (O.e > w + m || (O.end && O.over > r)) continue;
        // (its sides stand up over the floor; below a stair there is its body, below a viaduct its beam)
        if (y < h + (O.e > w - PARA_IN - r ? PARAPET : 0.15) && y > (d.under ? -Infinity : d.stair === 1 ? h - 3 : h - (d.th || 1) - 0.2)) return true;
      }
    }
    return false;
  }
  /**
   * For the camera: does a wall stand within r of (x, z) at the height y, for a walker whose feet are at `floor`? Besides the walls of houses and models
   * and what wallAt() knows: the fences beside the tracks and the fronts of the rooms under a viaduct. high: the houses of the map beside a raised way
   * count, too, where they reach up to y (isBlocked leaves them out for who walks up there). (All else that is drawn: js/camera.js looks at its faces.)
   */
  shuts(x, z, r, y, floor, high) {
    if (this.isBlocked(x, z, r, false, floor) || this.wallAt(x, z, r, y)) return true;
    const L = this._around(x, z), below = this.isBelow(x, z, floor);
    for (let q = below ? L.length : 0; q < L.length; q++) {
      const cell = L[q], fb = cell._fbb;
      if (!fb || rectDist(cell, x, z) > r + 2) continue;
      const fs = cell.barriers, S = fenceSquares(cell), sq = S.at(x, z);
      if (sq >= 0) for (let j = S.start[sq], e = S.start[sq + 1]; j < e; j++) {
        const i = S.items[j], F = fs[i], p = F.pts, Y = F.y;
        if (F.top || x + r < fb[i * 4] || x - r > fb[i * 4 + 2] || z + r < fb[i * 4 + 1] || z - r > fb[i * 4 + 3]) continue;
        for (let k = 0; k + 3 < p.length; k += 2) {
          const ex = p[k + 2] - p[k], ez = p[k + 3] - p[k + 1], l2 = ex * ex + ez * ez, t = l2 > 0 ? Math.max(0, Math.min(1, ((x - p[k]) * ex + (z - p[k + 1]) * ez) / l2)) : 0, cx = p[k] + ex * t, cz = p[k + 1] + ez * t;
          if ((x - cx) * (x - cx) + (z - cz) * (z - cz) >= r * r) continue;
          const foot = Y ? Y[k >> 1] + (Y[(k >> 1) + 1] - Y[k >> 1]) * t : F.di >= 0 ? this._decksAt(cx, cz, undefined, 0, true).top : this.terrainY(cx, cz);
          if (y > foot - 0.3 && y < foot + (F.bay ? BAY_H : FENCE_TOP)) return true;
        }
      }
    }
    return high === true && this._aloft(x, z, floor) && this._houseTop(x, z, r) > y;
  }
  // ---- the faces of the raised structures (viaducts, stairs, walls, station roofs: the mesh 'elevated'), as far as the camera can come near to them.
  // The corners go to the graphics chip and are let go (js/meshers.js); what is kept is small: whole numbers, faces of four corners [x, y, z] x 4 (the last two the same: a triangle) in 1/64 m from the middle
  // of the cell and the height cell.facesY, without what lies on the ground, high above it, or is seen from near by only (railings, wires).
  _keepFaces(cell) {
    cell.faces = null; cell.facesY = 0;
    for (const m of cell.meshes) if (m.name === 'elevated' && m.a.index && m.a.index.length) { this._faceQ.push(cell); cell._fsrc = { P: m.a.position, I: m.a.index, n: m.near === undefined ? m.a.index.length : m.near, at: 0, out: [], k: 0, x0: Infinity, z0: Infinity, x1: -Infinity, z1: -Infinity }; }
  }
  // (up to `most` triangles of a cell) → true: done
  _faceStep(cell, most) {
    const s = cell._fsrc;
    if (!s) return true;
    const P = s.P, I = s.I, lat = cell.lat, hx = (cell.x1 - cell.x0) / 2 - 0.01, hz = (cell.z1 - cell.z0) / 2 - 0.01, mx = (cell.x0 + cell.x1) / 2, mz = (cell.z0 + cell.z1) / 2;
    if (!s.at) {
      cell.facesY = Math.round(lat.heightAt(mx, mz));
      s.lo = Infinity; s.hi = -Infinity;      // (about how high the ground lies in the cell: only near its limits every place is looked up)
      for (let a = -8; a <= 8; a++) for (let b = -8; b <= 8; b++) { const h = lat.heightAt(mx + hx * a / 8, mz + hz * b / 8); if (h < s.lo) s.lo = h; if (h > s.hi) s.hi = h; }
      const L = cell.lat; s.up = [];
      for (const c of this.cells.values()) for (const d of c.decks) if (!d.rail && !d.motor && !d.low && d.x1 + FACES_TOP > L.x0 && d.x0 - FACES_TOP < L.x1 && d.z1 + FACES_TOP > L.z0 && d.z0 - FACES_TOP < L.z1) s.up.push(d);      // (somebody may walk up there: what is above these counts, too)
    }
    const e = Math.min(s.n, s.at + most * 3), y0 = cell.facesY, B = new Int16Array(Math.max(0, e - s.at) * 4);
    const put = (o) => { B[k++] = Math.round(P[o] * 64); B[k++] = Math.round((P[o + 1] - y0) * 64); B[k++] = Math.round(P[o + 2] * 64); };
    let k = 0, last = -1;      // (last: the triangle before this one, if it was kept and has no partner yet)
    for (let f = s.at; f < e; f += 3) {
      const ia = I[f], ib = I[f + 1], ic = I[f + 2], a = ia * 3, b = ib * 3, c = ic * 3;
      // (two triangles of one face: one record of four corners)
      if (last === f - 3 && f > s.at && I[last] === ia && (I[last + 2] === ib || I[last + 1] === ic)) { k -= 3; if (I[last + 2] !== ib) { k -= 6; put(I[last + 2] * 3); put(I[last + 1] * 3); put(b); } else put(c); last = -1; continue; }
      const x = P[a], z = P[a + 2], lo = Math.min(P[a + 1], P[b + 1], P[c + 1]), hi = Math.max(P[a + 1], P[b + 1], P[c + 1]);
      if (lo > s.lo + FACES_TOP || hi < s.hi + FACES_LOW) {
        const g = lat.heightAt(mx + (x < -hx ? -hx : x > hx ? hx : x), mz + (z < -hz ? -hz : z > hz ? hz : z));
        if (hi < g + FACES_LOW) continue;
        if (lo > g + FACES_TOP) { let up = false; for (const d of s.up) if (x + mx > d.x0 - FACES_TOP && x + mx < d.x1 + FACES_TOP && z + mz > d.z0 - FACES_TOP && z + mz < d.z1 + FACES_TOP) { up = true; break; } if (!up) continue; }
      }
      const ux = P[b] - x, uy = P[b + 1] - P[a + 1], uz = P[b + 2] - z, vx = P[c] - x, vy = P[c + 1] - P[a + 1], vz = P[c + 2] - z, nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
      if (nx * nx + ny * ny + nz * nz < 0.0025) continue;      // (less than 0.025 m²)
      put(a); put(b); put(c); put(c); last = f;
    }
    if (k) { s.out.push(B.slice(0, k)); s.k += k; }
    for (let i = 0; i < k; i += 3) { if (B[i] < s.x0) s.x0 = B[i]; if (B[i] > s.x1) s.x1 = B[i]; if (B[i + 2] < s.z0) s.z0 = B[i + 2]; if (B[i + 2] > s.z1) s.z1 = B[i + 2]; }
    s.at = e;
    if (e < s.n) return false;
    if (s.out.length === 1) cell.faces = s.out[0]; else if (s.k) { cell.faces = new Int16Array(s.k); let o = 0; for (const b of s.out) { cell.faces.set(b, o); o += b.length; } }
    cell.facesX = [mx + s.x0 / 64, mz + s.z0 / 64, mx + s.x1 / 64, mz + s.z1 / 64];      // (a long deck reaches far beyond its cell)
    cell._fsrc = null;
    return true;
  }
  // a little of it in every frame
  _faceWork() {
    const Q = this._faceQ, c = Q[0];
    if (this.cells.get(c.key) !== c || this._faceStep(c, 1200)) { c._fsrc = null; Q.shift(); this._faceRev++; }
  }
  /** Into out: the houses of the map within R of (x, z) that hang over the ground (canopies, storeys on posts), which stop nobody who walks: for hangs(). */
  hungNear(x, z, R, out) {
    out.length = 0;
    for (const c of this.cells.values()) {
      if (rectDist(c, x, z) > R) continue;
      let L = c._hung;
      if (!L) { L = c._hung = []; for (const b of c.buildings) if (b.minH >= WALK_UNDER) L.push(b); }
      for (const b of L) if (b._x0 < x + R && b._x1 > x - R && b._z0 < z + R && b._z1 > z - R) out.push(b);
    }
  }
  /** Is the height y at (x, z) inside of one of those, or less than `gap` below it? (Not those with a model in their place: its faces are looked at.) */
  hangs(L, x, z, y, gap) {
    for (let i = 0; i < L.length; i++) { const b = L[i]; if (!b.pass && y > b.baseY + b.minH - gap && y < b.baseY + b.h + gap && x > b._x0 && x < b._x1 && z > b._z0 && z < b._z1 && this._within(b, x, z)) return true; }
    return false;
  }
  /** The faces of the cells within R of (x, z) made ready, a little at a time: where somebody arrives, before the camera asks for them. */
  * faceSteps(x, z, R) { for (const c of [...this.cells.values()]) if (c._fsrc && rectDist(c, x, z) <= R) while (!this._faceStep(c, 1200)) if (due()) yield; }
  /** Calls fn(faces, x, y, z) for every cell within R of (x, z): its faces and the middle that they count from. Those that are not ready yet are made ready. */
  facesNear(x, z, R, fn) {
    for (const c of this.cells.values()) {
      if (c._fsrc && rectDist(c, x, z) <= R) while (!this._faceStep(c, 1e6));
      const X = c.faces && c.facesX;
      if (X && x + R > X[0] && x - R < X[2] && z + R > X[1] && z - R < X[3]) fn(c.faces, (c.x0 + c.x1) / 2, c.facesY, (c.z0 + c.z1) / 2);
    }
  }
  // the highest roof (world y) of the houses of the map that are drawn within r of a place
  _houseTop(x, z, r) {
    let top = -Infinity;
    const L = this._around(x, z);
    for (let q = 0; q < L.length; q++) {
      const col = L[q]._col;
      if (!col || x < col.x0 || x > col.x1 || z < col.z0 || z > col.z1) continue;
      const bi = Math.min(col.nz - 1, Math.floor((z - col.z0) / BUCKET)) * col.nx + Math.min(col.nx - 1, Math.floor((x - col.x0) / BUCKET));
      for (let k = col.start[bi]; k < col.start[bi + 1]; k++) {
        const b = L[q].buildings[col.items[k]];
        if (b.pass || b.baseY + b.h <= top || x + r < b._x0 || x - r > b._x1 || z + r < b._z0 || z - r > b._z1) continue;
        const s = this._probe(b, L[q].tileRect, x, z);
        if (s.inside || s.d < r) top = b.baseY + b.h;
      }
    }
    return top;
  }
  _fencePush(x, z, r, y) {
    const L = this._around(x, z), rr = r + FENCE_R, own = this._deep > rr ? this._cellAt(x, z) : null;      // (own: the only one of these cells he is near to)
    let hit = false, px = x, pz = z, low, shut;      // (low: he is on a stair, on a bridge or in a way below the ground, whose own edges hold him: the retaining wall of the survey runs on across its mouth and ends at the height of the bridge; shut: he is inside a closed room under a viaduct)
    for (let q = own ? L.at : 0; q < L.length; q++) {
      const cell = L[q];
      if (own && !hit && q !== L.at) break;
      if (!cell._fbb || (own && !hit ? cell !== own : cell !== L.own && rectDist(cell, px, pz) > rr)) continue;      // (his own cell counts wherever he has been pushed to)
      const fs = cell.barriers, fb = cell._fbb, S = rr <= REACH && !hit ? fenceSquares(cell) : null, sq = S ? S.at(px, pz) : 0;
      if (sq < 0) continue;
      for (let j = S ? S.start[sq] : 0, e = S ? S.start[sq + 1] : fs.length, all = !S; j < e; j++) {
        const i = all ? j : S.items[j];
        if (px + rr < fb[i * 4] || px - rr > fb[i * 4 + 2] || pz + rr < fb[i * 4 + 1] || pz - rr > fb[i * 4 + 3]) continue;
        const p = fs[i].pts, n = p.length >> 1;
        if (fs[i].shut && (shut === undefined ? (shut = this._inShut(x, z)) : shut)) continue;      // (inside a closed room under a viaduct: free to leave, through the next room as well)
        for (let k = 0; k < n - 1; k++) {
          const ax = p[k * 2], az = p[k * 2 + 1], ex = p[k * 2 + 2] - ax, ez = p[k * 2 + 3] - az, l2 = ex * ex + ez * ez;
          let t = l2 > 0 ? ((px - ax) * ex + (pz - az) * ez) / l2 : 0; t = t < 0 ? 0 : t > 1 ? 1 : t;
          const cx = ax + ex * t, cz = az + ez * t;
          let ox = px - cx, oz = pz - cz, d = Math.sqrt(ox * ox + oz * oz);
          const T = fs[i].top;
          if (d >= rr + (T ? fs[i].run : 0)) continue;
          // a fence on a bridge does not stop who passes below, nor one on the ground who crosses above
          // (no height given: that of somebody who walks there)
          const Y = fs[i].y;
          if (T) {     // a retaining wall: for who stands at its foot and for who stands at its head, not for who is on a bridge above it or in a tunnel below
            const f = y === undefined ? this.floorY(px, pz) : y;
            if (low === undefined) { const D = this._nDecks > 0 ? this._decksAt(x, z, f, 0) : null; low = !!D && (D.low > f - DROP || (D.deck !== null && D.top > f - DROP && (D.deck.stair === 1 || D.top - this.terrainY(x, z) > 1.6))); }
            if (low) continue;
            if (this._nDecks > 0 && this._decksAt(cx, cz, f, 0).low > f - DROP) continue;      // (it stands in a way below the ground, or at its mouth: that one has its own edges)
            if (f < Y[k] + (Y[k + 1] - Y[k]) * t - 1.5 || f > T[k] + (T[k + 1] - T[k]) * t + 1.2) continue;
            if (this._nDecks > 0 && f > T[k] + (T[k + 1] - T[k]) * t - 1 && this._carried(cx, cz, f, true)) continue;      // (a bridge begins at the head of the wall)
          } else if (Y) { const h = Y[k] + (Y[k + 1] - Y[k]) * t - (y === undefined ? this.floorY(px, pz) : y); if (h > 1 || h < -1.5) continue; if (fs[i].low && this._carried(cx, cz, y === undefined ? this.floorY(px, pz) : y, true)) continue; }
          else if (y !== undefined && this._nDecks) {
            const t = fs[i].di >= 0 ? this._decksAt(cx, cz, undefined, 0, true).top : -Infinity;
            const up = (t > -Infinity ? t : this.terrainY(cx, cz)) - y;
            if (up > 2 || up < -2 || (up > 0.9 && this._decksAt(x, z, y, 0).low > y - DROP)) continue;      // (… nor one beside an open cutting who walks in it)
          }
          if (d < 1e-5) { const l = Math.sqrt(l2) || 1; ox = ez / l; oz = -ex / l; d = 1; }
          const R = rr + (T ? fs[i].run : 0) + 0.002;
          px = cx + ox / d * R; pz = cz + oz / d * R;
          hit = true;
        }
        if (hit && !all) { all = true; j = i; e = fs.length; }      // (as with the columns)
      }
    }
    if (!hit) return null;
    const out = this._fp || (this._fp = { x: 0, z: 0 });
    out.x = px; out.z = pz;
    return out;
  }

  // ------------------------------------------------------------------ water, banks and decks
  _waterRingAt(cell, x, z) { return waterRing(cell, x, z); }
  // open water, not covered by a paved area
  _wetAt(x, z) {
    const cell = this._cellAt(x, z);
    if (!this._waterRingAt(cell, x, z)) return false;
    for (const r of cell.covered) if (pointInRing(r, x, z)) return false;
    return true;
  }
  /** Level of the open water at a place of this cell; NaN on land and on a paved area above the water, −Infinity when it is not known. */
  waterAt(cell, x, z) {
    for (let i = 0; i < cell.water.length; i++) if (pointInRing(cell.water[i], x, z)) {
      for (const r of cell.covered) if (pointInRing(r, x, z)) return NaN;
      return cell.levels ? waterY(cell.levels, i, x, z) : -Infinity;
    }
    return NaN;
  }
  // The decks at a place, for somebody whose feet are at height y (undefined: the highest one counts): top = the surface
  // that carries him (−Infinity: none; `inset` m inside its edges), street = the highest carriageway among those that could
  // (a footway beside it may lie a little higher), roof = the lowest underside above him, slab = the bed of
  // a railway bridge at the height of his feet or below (rails: such a one carries, too).
  _decksAt(x, z, y, inset, rails) {
    const R = this._dk, O = this._do, A = this._da;
    // (one question of somebody's asks this several times over for the same place)
    const how = (y === undefined ? 1 : 0) + (rails ? 2 : 0) + this._rev * 4, yy = y === undefined ? 0 : y;
    if (A[0] === x && A[1] === z && A[2] === yy && A[3] === inset && A[4] === how) return R;
    A[0] = x; A[1] = z; A[2] = yy; A[3] = inset; A[4] = how;
    R.top = R.street = R.slab = R.low = -Infinity; R.open = false; R.roof = Infinity; R.deck = R.over = null;
    const L = this._around(x, z);
    for (let q = 0; q < L.length; q++) {
      const cell = L[q], D = cell.decks, B = D.length ? cell._dbx || deckBoxes(cell) : null;      // (B: their boxes in one row, first the one around all)
      if (!B || x < B[0] || x > B[2] || z < B[1] || z > B[3]) continue;
      const S = deckSquares(cell), sq = S.at(x, z);
      if (sq < 0) continue;
      for (let j = S.start[sq], e = S.start[sq + 1]; j < e; j++) {
        const i = S.items[j], o = i * 4 + 4;
        if (x < B[o] || x > B[o + 2] || z < B[o + 1] || z > B[o + 3]) continue;
        const d = D[i];
        let h;
        if (d.ring) { if (!pointInRing(d.ring, x, z)) continue; h = plateY(d, x, z); }
        else {
          h = deckAt(d.pts, d.ey, x, z, O);
          if (O.over > 0.02 && O.end) continue;
          if (O.e > (O.d >= 0 ? d.l : d.r)) continue;
        }
        if (y === undefined || h <= y + STEP_UP) {
          if ((d.rail || d.motor) && !rails) { if (y !== undefined && h > R.slab) R.slab = h; continue; }     // (nobody walks on the tracks of a bridge, or on an expressway)
          if (inset && !d.ring && O.e > (O.d >= 0 ? d.l : d.r) - inset) continue;
          const lid = d.low === 2 || (d.under && this.terrainY(x, z) - h > LID);
          if (lid && y === undefined) continue;                        // (a tunnel: asked from above, the ground counts)
          if (d.low && h > R.low) { R.low = h; R.open = !lid; R.clear = d.clear || 0; }
          // (two flights that meet at a corner overlap there: he goes on with the one he is on, and is not lifted on to the other)
          if (d.stair && y !== undefined && R.deck && R.deck.stair && Math.abs(h - R.top) > 0.2 && Math.min(h, R.top) > y - 0.36) { if (Math.abs(h - y) < Math.abs(R.top - y)) { R.top = h; R.deck = d; } }
          else if (h > R.top) { R.top = h; R.deck = d; }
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
  // on a street, its pavement or a path that lies on the ground there? below: only one that goes on below the deck above that place (not the
  // street that ends at the bridge, or runs beside it: from that nobody gets in under its slab)
  _onWay(cell, x, z, below) {
    if (cell) for (const rd of cell.roads) {
      if (rd.tunnel || rd.cls === 'motorway' || rd.cls === 'rail' || rd.cls === 'transit') continue;
      const p = rd.pts, r = rd.width / 2 + rd.sidewalk + 0.3;
      for (let i = 0; i + 3 < p.length; i += 2) {
        if (rd.on && rd.on[i >> 1]) continue;
        const ax = p[i], az = p[i + 1], ex = p[i + 2] - ax, ez = p[i + 3] - az, l2 = ex * ex + ez * ez;
        let t = l2 > 0 ? ((x - ax) * ex + (z - az) * ez) / l2 : 0; t = t < 0 ? 0 : t > 1 ? 1 : t;
        const dx = ax + ex * t - x, dz = az + ez * t - z;
        if (dx * dx + dz * dz >= r * r) continue;
        if (!below) return true;
        const l = Math.sqrt(l2), a = i ? 0 : 0.5, b = i + 5 < p.length ? l : l - 0.5;
        for (let s = -1; s <= 1; s++) { const at = t * l + s * r; if (at >= a && at <= b && this._decksAt(ax + ex * at / l, az + ez * at / l, this.terrainY(x, z), 0).roof < Infinity) return true; }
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
  // Somebody on a raised way: the real models have been given room for it (js/deckcut.js), or stand below it. Their walls are for those on the ground.
  _aloft(x, z, y) {
    if (y === undefined || !this._nDecks) return false;
    const D = this._decksAt(x, z, y, 0);
    return D.top >= y - DROP && ((D.deck && (D.deck.stair === 1 || climbs(D.deck))) || D.top - this.terrainY(x, z) > 1.6);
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
    let near = null, bad = wet, drop = false;
    if (!bad) {
      const g = this.terrainY(x, z), cell = this._cellAt(x, z);
      if (cell && shutAt(cell, x, z, out)) return out;           // (the lanes of an expressway, the bed of a railway)
      near = this._shoreNear(x, z, EDGE);
      if (near && cell) for (const r of cell.covered) if (pointInRing(r, x, z)) { near = null; break; }
      bad = !!near && !(this._nDecks && this._deckNear(x, z, y, 0.6));          // (right before a bridge the way is open)
      if (!bad && this._nDecks && y !== undefined) {
        // too little room below a bridge, or the bed of a railway bridge in the way: only the ways that the map leads there pass
        const low = D.roof - g < HEAD && D.roof > g - 0.5;
        if ((low || D.slab > g + 0.35) && !this._onWay(cell, x, z, low)) { out.x = x; out.z = z; out.stop = true; return out; }
        if (g < y - DROP && this._decksAt(x, z, y, 0).top === -Infinity) bad = drop = this._deckNear(x, z, y, 3) !== null;   // off the side of a deck
        else if (g < y - DROP) bad = drop = true;
      }
      // beside a way below the ground: nobody walks into its wall, or over the edge above it
      if (!bad && this._nDecks && y !== undefined && g > y + STEP_UP && this._lowNear(x, z, y)) bad = drop = true;
      if (!bad && D && y !== undefined && g > y - DROP) { D = this._decksAt(x, z, y, 0); if (D.top > -Infinity && D.top < y - DROP && (D.open || this.floorY(x, z, y) < y - DROP)) { out.x = x; out.z = z; out.stop = true; return out; } }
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
    // (over the edge between two levels, and no better place beside it: no step further)
    if (drop && !wet && (best === Infinity || Math.abs(this.floorY(out.x, out.z, y) - y) > DROP + 0.1)) { out.x = x; out.z = z; out.stop = true; return out; }
    return best < Infinity ? out : null;
  }
  // is there a floor below the ground beside a place, at about the height of the feet?
  _lowNear(x, z, y) {
    for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4, D = this._decksAt(x + Math.cos(a) * 0.7, z + Math.sin(a) * 0.7, y, 0); if (D.low > y - DROP - 0.4) return true; }
    return false;
  }
  // On a deck, nearer than EDGE to its side: does the floor go on beyond it (the other carriageway, a footway, level ground)?
  // No railing is drawn there (js/cellmesh.js: buildSpan), so that side is no edge.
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
        if (d.rail || d.motor || x < d.x0 - reach || x > d.x1 + reach || z < d.z0 - reach || z > d.z1 + reach) continue;
        let tx, tz, h;
        if (d.ring) {
          h = plateY(d, x, z);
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
