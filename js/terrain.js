// Terrain: ground elevation of Tokyo from the elevation tiles of the Geospatial Information Authority of Japan
// (国土地理院 標高タイル — 地理院タイル, https://maps.gsi.go.jp/development/ichiran.html).
//
// Heights are elevations above Tokyo Bay mean sea level (標高, T.P.) in metres, multiplied by `vscale` (default
// CONFIG.WORLD_SCALE, so slopes stay true at any map scale) to give world y. The data are 256 × 256 px Web-Mercator tiles
// of zoom 15 (one pixel ≈ 3.9 m at Tokyo); every pixel is the elevation at the pixel's centre, and heightAt() interpolates
// bilinearly between pixel centres, across tile borders. data/dem.json says which layers hold data for each tile (1 m and
// 5 m laser models, 5 m photogrammetric model, 10 m contour model), so nothing is ever probed with a failing request.
// js/terrainworker.js downloads, decodes (bit-exact) and merges the layers and fills the pixels no layer covers.
//
// This module runs where the map cells are built: in the cell worker (js/cellworker.js) as a rule, on the main thread where that
// cannot be had. What the main thread needs of the elevation data comes with the finished cells (js/elevation.js).
//
// The elevation models describe the bare ground: buildings, bridges and viaducts are not in them, real embankments and
// cuttings are. Over water the laser models hold no data ("void" pixels): those are filled from the lowest shore next to
// them and flagged, and waterAt() derives the water level from the shore around a void.
//
//   const terrain = new Terrain();
//   await terrain.init();                                  // never rejects; a failed start leaves a flat world at fallbackHeight
//   await terrain.ensureArea(x0, z0, x1, z1, { timeout: 4000 });
//   const y = terrain.heightAt(x, z);                      // synchronous; see QUALITY for what it returns before the data arrive
//   const g = terrain.grid(x0, z0, x1, z1, 4);             // Float32Array for a worker (transferable)
//   terrain.on('update', (e) => rebuild(e.x0, e.z0, e.x1, e.z1));
//
// World frame: metres, +x east, −z north (js/geo.js). Every conversion goes through js/geo.js.
import { CONFIG } from './config.js?v=10';
import { worldToLonLat, lonLatToWorld, lonToTileX, latToTileY, tileXToLon, tileYToLat, geoidHeight, TILE_Z } from './geo.js?v=10';

// What heightAt() is based on at a position (qualityAt, grid().quality, ensureArea() result):
//   FULL      every layer of the tile's chain arrived                              → final value
//   DEGRADED  a stand-in layer was used (network trouble); the tile is asked for again and an 'update' follows
//   COARSE    the detail tile is not loaded; value from the coarse 10 m base raster (about ±3 m, worse in the mountains)
//   NONE      nothing loaded: heightAt() returns `fallbackHeight`
export const QUALITY = { NONE: 0, COARSE: 1, DEGRADED: 2, FULL: 3 };
// Tide: the laser surveys caught Tokyo Bay and its tidal rivers between −1.0 m and +0.4 m. A level inside this band on a
// sea / river / canal polygon is the tide of the survey day and should be drawn at `level` (mean sea level, T.P. 0);
// lakes, ponds and moats keep their own level, and so do the canals of eastern Koto that are held near −2 m.
export const TIDAL = { min: -1.0, max: 0.6, level: 0 };
export const ATTRIBUTION = { text: '地理院タイル', title: '国土地理院 標高タイル（基盤地図情報数値標高モデル）', url: 'https://maps.gsi.go.jp/development/ichiran.html' };

const PX = 256, NN = PX * PX, TILE_BYTES = NN * 5;
const BASE_Z = 12, BASE_LAYER = 'dem_png', BASE_KEEP = 6;
const FALLBACK_INDEX = {
  v: 1, url: 'https://cyberjapandata.gsi.go.jp/xyz/{layer}/{z}/{x}/{y}.png', z: 15, x0: 0, y0: 0, w: 0, h: 0, codes: {}, tiles: [],
  layers: { dem1a_png: { z: 15, mesh: 1 }, dem5a_png: { z: 15, mesh: 5 }, dem5b_png: { z: 15, mesh: 5 }, dem_png: { z: 14, mesh: 10 } },
  outside: [['dem5a_png', 'dem_png'], []], geoid: null,
};
function defaultMemoryMB() {
  const nav = typeof navigator !== 'undefined' ? navigator : null;
  const small = nav && ((nav.deviceMemory && nav.deviceMemory <= 4) || /Mobi|Android|iPhone|iPad|iPod/.test(nav.userAgent || ''));
  return small ? 16 : 32;
}
export class Terrain {
  /**
   * @param {object} [opts]
   *   memoryMB        budget for decoded tiles (default 32, 16 on phones; never below 12 tiles)
   *   concurrency     tiles downloaded at once (default 4; a tile is one or two PNG requests)
   *   timeout         ms without any data after which a request is given up (default 15000);  retries: per request (default 2, with back-off)
   *   decoder         'auto' | 'stream' | 'inflate' | 'bitmap' (see js/terrainworker.js)
   *   vscale          world y per metre of elevation (default CONFIG.WORLD_SCALE)
   *   fallbackHeight  world y returned where nothing is loaded (default 0)
   *   base            also load the coarse base raster (zoom 12 of the 10 m model, one ≈ 55 KB request per ≈ 8 km) so that
   *                   heightAt() is roughly right before, or without, the detail tiles (default true)
   *   retryDelay      ms before a failed tile of the active area is asked for again (default 4000, then ×3 up to 2 min)
   *   upgradeDelay    ms before a degraded tile is asked for again (default 20000, then ×3 up to 5 min)
   *                   (both are cut short when the host delivers any tile in full: see _hostAnswers)
   *   port            what js/terrainworker.js answers through, when it has been started by somebody else (js/celllink.js)
   *   indexUrl, workerUrl   overrides for tests
   */
  constructor(opts = {}) {
    this.opts = Object.assign({ memoryMB: defaultMemoryMB(), concurrency: 4, timeout: 15000, retries: 2, decoder: 'auto',
      vscale: CONFIG.WORLD_SCALE, fallbackHeight: 0, base: true, retryDelay: 4000, upgradeDelay: 20000, port: null, indexUrl: null, workerUrl: null }, opts);
    this.vs = this.opts.vscale;
    this.index = FALLBACK_INDEX;
    this.z = FALLBACK_INDEX.z;
    this.ready = false;            // init() finished
    this.online = false;           // worker running: tiles can be loaded
    this.decoders = null;          // { stream, inflate, bitmap } as reported by the worker
    this.tiles = new Map();        // key → record (detail tiles, zoom this.z)
    this.baseTiles = new Map();    // key → record (coarse base, zoom BASE_Z)
    this.worker = null;
    this._jobs = new Map();        // job id → record
    this._queue = [];
    this._nextId = 1;
    this._tick = 0;
    this._lk = -1; this._lt = null;
    this._listeners = { update: [], error: [] };
    this._areas = [];              // pending ensureArea() promises
    this._active = null;           // tile range of the most recent ensureArea()
    this._focus = null;
    this._retryTimer = 0;
    this._fullAt = 0;              // when the host last delivered a tile in full
    this._mem = 0;
    this.newsAt = 0; this.netBytes = 0;   // when elevation data last arrived (performance.now()), and how much of it so far
    this._st = { bytes: 0, requests: 0, loaded: 0, failed: 0, evicted: 0, aborted: 0, decodeMs: 0, netMs: 0, decoded: 0, degraded: 0, upgraded: 0, decoder: '' };
    this._setScale();
    // world → lon/lat is affine in js/geo.js; measured here instead of assumed, and used without allocating per call
    const o = worldToLonLat(0, 0), ex = worldToLonLat(1000, 0), ez = worldToLonLat(0, 1000), t = worldToLonLat(737, -311);
    const P = { a: o.lon, b: (ex.lon - o.lon) / 1000, c: (ez.lon - o.lon) / 1000, d: o.lat, e: (ex.lat - o.lat) / 1000, f: (ez.lat - o.lat) / 1000 };
    this._p = (Math.abs(P.a + P.b * 737 + P.c * -311 - t.lon) < 1e-10 && Math.abs(P.d + P.e * 737 + P.f * -311 - t.lat) < 1e-10) ? P : null;
    this._onOnline = () => this.wake();
    if (typeof window !== 'undefined' && window.addEventListener) window.addEventListener('online', this._onOnline);
  }

  /** The worker behind opts.port has reported an error: if it does not run yet, it never will. */
  lost(e) { this._lost = true; if (this._end) this._end(e); }
  get geoid() { return this._geoid || null; }
  /** The browser is back online: what failed is asked for again at once. */
  wake() { for (const r of this.tiles.values()) if (r.state === 2) r.retryAt = 0; this._retryDue(); }
  _setScale() { this._s = Math.pow(2, this.z - TILE_Z) * PX; this._sb = Math.pow(2, BASE_Z - TILE_Z) * PX; this._kmul = Math.pow(2, this.z); this._la = NaN; this._lv = 0; }

  // ------------------------------------------------------------------------------------------- start / stop
  /** Loads data/dem.json and starts the worker. Never rejects. `opts.index` passes the index directly (tests). */
  async init(opts = {}) {
    if (this.ready) return this;
    let index = opts.index || null;
    if (!index) {
      try {
        const url = this.opts.indexUrl || new URL('../data/dem.json?v=10', import.meta.url);
        const r = await fetch(url);
        if (!r.ok) throw new Error('data/dem.json (HTTP ' + r.status + ')');
        index = await r.json();
        if (!index || !index.url || !index.layers || !Array.isArray(index.tiles)) throw new Error('data/dem.json');
      } catch (e) { index = null; this._emit('error', { reason: 'index', error: String(e && e.message || e) }); }
    }
    if (index) { this.index = index; this.z = index.z; this._setScale(); }
    this._geoid = this.index.geoid && this.index.geoid.cm ? this.index.geoid : null;
    if (opts.worker !== false) await this._startWorker();
    this.ready = true;
    return this;
  }

  _startWorker() {
    return new Promise((resolve) => {
      let done = false;
      const finish = (ok) => { if (done) return; done = true; this.online = ok; resolve(); };
      try {
        const w = this.worker = this.opts.port || new Worker(this.opts.workerUrl || new URL('./terrainworker.js?v=10', import.meta.url));
        w.onmessage = (ev) => {
          const m = ev.data;
          if (m.type === 'ready') { this.decoders = m.decoders; const late = done && !this.online; this.online = true; finish(true); if (late) this._retryDue(); }
          else if (m.type === 'tile') this._onTile(m);
          else if (m.type === 'net') { this.newsAt = performance.now(); this.netBytes += m.bytes; }
          else if ((m.type === 'decoded' || m.type === 'selftest') && this._hooks && this._hooks.has(m.id)) { const f = this._hooks.get(m.id); this._hooks.delete(m.id); f(m); }
        };
        this._end = (e) => { if (!done) { this.worker = null; finish(false); this._emit('error', { reason: 'worker', error: String(e && e.message || 'worker') }); } };
        w.onerror = (e) => { if (e && e.preventDefault) e.preventDefault(); this._end(e); };
        if (this._lost) { this._end(); return; }
        w.postMessage({ type: 'init', url: this.index.url, timeout: this.opts.timeout, retries: this.opts.retries, decoder: this.opts.decoder, sea: 0 });
        setTimeout(() => finish(false), 8000);
      } catch (e) { this.worker = null; finish(false); this._emit('error', { reason: 'worker', error: String(e && e.message || e) }); }
    });
  }

  dispose() {
    if (this.worker) { if (this.worker.terminate) this.worker.terminate(); this.worker = null; }
    if (this._retryTimer) { clearTimeout(this._retryTimer); this._retryTimer = 0; }
    if (typeof window !== 'undefined' && window.removeEventListener) window.removeEventListener('online', this._onOnline);
    for (const a of this._areas) { if (a.timer) clearTimeout(a.timer); a.resolve(this._areaResult(a, true)); }
    this._areas.length = 0; this._queue.length = 0; this._jobs.clear(); this.tiles.clear(); this.baseTiles.clear();
    this._mem = 0; this._lk = -1; this._lt = null; this.online = false;
  }

  /** on('update', fn): tile data arrived or improved — fn({ x0, z0, x1, z1, tx, ty, z, quality, previous, base }) with the
   *  world rectangle whose heights changed. on('error', fn): fn({ reason, tx, ty, error }). Returns a function that unsubscribes. */
  on(type, fn) {
    const l = this._listeners[type];
    if (!l) throw new Error('Terrain.on: unknown event ' + type);
    l.push(fn);
    return () => { const i = l.indexOf(fn); if (i >= 0) l.splice(i, 1); };
  }
  _emit(type, detail) { for (const fn of this._listeners[type].slice()) { try { fn(detail); } catch (e) { console.error(e); } } }

  // ------------------------------------------------------------------------------------------- coordinates
  // world → global pixel coordinates of the detail zoom, in units where pixel (i, j) has its CENTRE at (i, j)
  _u(x, z) { const P = this._p; return lonToTileX(P ? P.a + P.b * x + P.c * z : worldToLonLat(x, z).lon) * this._s - 0.5; }
  // (the same z is asked for several times in a row as a rule, and a logarithm and a tangent are the dearest part of it)
  _v(x, z) {
    const P = this._p, lat = P ? P.d + P.e * x + P.f * z : worldToLonLat(x, z).lat;
    if (lat === this._la) return this._lv;
    this._la = lat;
    return (this._lv = latToTileY(lat) * this._s - 0.5);
  }
  /** World position of the centre of detail pixel (i, j) (global pixel indices). */
  pixelToWorld(i, j) { return lonLatToWorld(tileXToLon((i + 0.5) / this._s), tileYToLat((j + 0.5) / this._s)); }
  /** Global pixel indices { i, j } of the detail pixel that contains the world position. */
  worldToPixel(x, z) { return { i: Math.floor(this._u(x, z) + 0.5), j: Math.floor(this._v(x, z) + 0.5) }; }
  /** Ground distance covered by one detail pixel at this position, in world metres (≈ 3.9 at true scale). */
  pixelSize(x, z) { const a = this.worldToPixel(x, z), p = this.pixelToWorld(a.i, a.j), q = this.pixelToWorld(a.i + 1, a.j); return Math.hypot(q.x - p.x, q.z - p.z); }
  // pixel index range (inclusive) that bilinear sampling touches for a world rectangle
  _range(x0, z0, x1, z1) {
    const us = [this._u(x0, z0), this._u(x1, z0), this._u(x0, z1), this._u(x1, z1)], vs = [this._v(x0, z0), this._v(x1, z0), this._v(x0, z1), this._v(x1, z1)];
    return { i0: Math.floor(Math.min(...us)), i1: Math.floor(Math.max(...us)) + 1, j0: Math.floor(Math.min(...vs)), j1: Math.floor(Math.max(...vs)) + 1 };
  }
  _tileRange(x0, z0, x1, z1) { const r = this._range(x0, z0, x1, z1); return { tx0: r.i0 >> 8, tx1: r.i1 >> 8, ty0: r.j0 >> 8, ty1: r.j1 >> 8 }; }
  _key(tx, ty) { return ty * this._kmul + tx; }
  // world rectangle whose heights depend on a tile (the tile plus the half-pixel seam shared with its neighbours)
  _tileWorldRect(tx, ty, zoomScale) {
    const s = zoomScale, a = lonLatToWorld(tileXToLon((tx * PX - 1) / s), tileYToLat((ty * PX - 1) / s)), b = lonLatToWorld(tileXToLon(((tx + 1) * PX + 1) / s), tileYToLat(((ty + 1) * PX + 1) / s));
    return { x0: Math.min(a.x, b.x), z0: Math.min(a.z, b.z), x1: Math.max(a.x, b.x), z1: Math.max(a.z, b.z) };
  }

  // ------------------------------------------------------------------------------------------- sampling
  _tile(tx, ty) {
    const k = ty * this._kmul + tx;
    if (k === this._lk) return this._lt;
    const r = this.tiles.get(k);
    this._lk = k;
    if (r && r.h) { r.used = ++this._tick; return (this._lt = r); }
    return (this._lt = null);
  }
  _pix(i, j) { const t = this._tile(i >> 8, j >> 8); return t ? t.h[(j & 255) * PX + (i & 255)] : NaN; }
  // bilinear between pixel centres at detail pixel coordinates (u, v); NaN when no pixel of the footprint is loaded
  _bil(u, v) {
    const i0 = Math.floor(u), j0 = Math.floor(v), fu = u - i0, fv = v - j0, pi = i0 & 255, pj = j0 & 255;
    if (pi !== 255 && pj !== 255) {
      const t = this._tile(i0 >> 8, j0 >> 8);
      if (!t) return NaN;
      const h = t.h, q = pj * PX + pi;
      return (h[q] * (1 - fu) + h[q + 1] * fu) * (1 - fv) + (h[q + PX] * (1 - fu) + h[q + PX + 1] * fu) * fv;
    }
    // the footprint straddles a tile border: a neighbour that is not loaded is left out (its weight goes to the others)
    const a = this._pix(i0, j0), b = this._pix(i0 + 1, j0), c = this._pix(i0, j0 + 1), d = this._pix(i0 + 1, j0 + 1);
    const wa = (1 - fu) * (1 - fv), wb = fu * (1 - fv), wc = (1 - fu) * fv, wd = fu * fv;
    let s = 0, w = 0;
    if (a === a) { s += a * wa; w += wa; }
    if (b === b) { s += b * wb; w += wb; }
    if (c === c) { s += c * wc; w += wc; }
    if (d === d) { s += d * wd; w += wd; }
    if (w > 1e-9) return s / w;
    return a === a ? a : b === b ? b : c === c ? c : d;       // on the exact corner of a loaded pixel (weights 0)
  }
  // coarse base raster at lon/lat (metres) or NaN
  _coarse(lon, lat) {
    if (!this.baseTiles.size) return NaN;
    const u = lonToTileX(lon) * this._sb - 0.5, v = latToTileY(lat) * this._sb - 0.5, i0 = Math.floor(u), j0 = Math.floor(v), fu = u - i0, fv = v - j0;
    const mul = Math.pow(2, BASE_Z), M = this.baseTiles;
    const get = (i, j) => { const r = M.get((j >> 8) * mul + (i >> 8)); return r && r.h ? r.h[(j & 255) * PX + (i & 255)] : NaN; };
    const a = get(i0, j0), b = get(i0 + 1, j0), c = get(i0, j0 + 1), d = get(i0 + 1, j0 + 1);
    const wa = (1 - fu) * (1 - fv), wb = fu * (1 - fv), wc = (1 - fu) * fv, wd = fu * fv;
    let s = 0, w = 0;
    if (a === a) { s += a * wa; w += wa; }
    if (b === b) { s += b * wb; w += wb; }
    if (c === c) { s += c * wc; w += wc; }
    if (d === d) { s += d * wd; w += wd; }
    return w > 1e-9 ? s / w : NaN;
  }

  /** Ground height (world y) at a world position. Synchronous, never NaN:
   *  loaded detail tile → bilinear value; else coarse base raster; else `fallbackHeight`. See qualityAt(). */
  heightAt(x, z) {
    const h = this._bil(this._u(x, z), this._v(x, z));
    if (h === h) return h * this.vs;
    const P = this._p, c = P ? this._coarse(P.a + P.b * x + P.c * z, P.d + P.e * x + P.f * z) : NaN;
    return c === c ? c * this.vs : this.opts.fallbackHeight;
  }
  /** The same for a longitude / latitude (degrees). */
  heightAtLonLat(lon, lat) {
    const h = this._bil(lonToTileX(lon) * this._s - 0.5, latToTileY(lat) * this._s - 0.5);
    if (h === h) return h * this.vs;
    const c = this._coarse(lon, lat);
    return c === c ? c * this.vs : this.opts.fallbackHeight;
  }
  /** QUALITY of heightAt() at a position. */
  qualityAt(x, z) {
    const u = this._u(x, z), v = this._v(x, z), t = this._tile(Math.floor(u + 0.5) >> 8, Math.floor(v + 0.5) >> 8);
    if (t) return t.quality;
    const ll = worldToLonLat(x, z), c = this._coarse(ll.lon, ll.lat);
    return c === c ? QUALITY.COARSE : QUALITY.NONE;
  }
  /** True where no elevation layer has data (water surface, sea): the height there is a fill value from the shore. */
  isVoid(x, z) {
    const i = Math.floor(this._u(x, z) + 0.5), j = Math.floor(this._v(x, z) + 0.5), t = this._tile(i >> 8, j >> 8);
    return !!t && (t.flags[(j & 255) * PX + (i & 255)] & 128) !== 0;
  }
  /** Unit normal of the ground (world frame) from central differences over `d` metres; writes { x, y, z } into out. */
  normalAt(x, z, out = {}, d = 2) {
    const hx = this.heightAt(x + d, z) - this.heightAt(x - d, z), hz = this.heightAt(x, z + d) - this.heightAt(x, z - d);
    const nx = -hx, ny = 2 * d, nz = -hz, l = Math.hypot(nx, ny, nz) || 1;
    out.x = nx / l; out.y = ny / l; out.z = nz / l;
    return out;
  }

  /** True when every detail tile the rectangle needs is loaded (FULL or DEGRADED): heightAt() is then final or near final. */
  isReady(x0, z0, x1, z1) {
    const r = this._tileRange(x0, z0, x1, z1);
    for (let ty = r.ty0; ty <= r.ty1; ty++) for (let tx = r.tx0; tx <= r.tx1; tx++) { const t = this.tiles.get(this._key(tx, ty)); if (!t || !t.h) return false; }
    return true;
  }
  /** Lowest QUALITY over the rectangle. */
  qualityOf(x0, z0, x1, z1) {
    const r = this._tileRange(x0, z0, x1, z1);
    let q = QUALITY.FULL;
    for (let ty = r.ty0; ty <= r.ty1; ty++) for (let tx = r.tx0; tx <= r.tx1; tx++) {
      const t = this.tiles.get(this._key(tx, ty));
      if (t && t.h) { if (t.quality < q) q = t.quality; continue; }
      const p = this.pixelToWorld(tx * PX + 128, ty * PX + 128), ll = worldToLonLat(p.x, p.z), c = this._coarse(ll.lon, ll.lat);
      q = Math.min(q, c === c ? QUALITY.COARSE : QUALITY.NONE);
    }
    return q;
  }

  /**
   * Heights on a regular world grid, for draping meshes in a worker.
   * Samples lie at x = x0 + i·dx (i = 0 … nx−1) and z = z0 + j·dz (j = 0 … nz−1) with dx = (x1−x0)/(nx−1) ≈ step, so both
   * edges of the rectangle are sampled exactly and two rectangles that share an edge get identical values along it.
   * @returns {{ data: Float32Array, voids: Uint8Array|undefined, nx, nz, x0, z0, dx, dz, quality, min, max }}
   *   data[j·nx + i] = world y; `voids` (with opts.voids) is 1 where the nearest pixel is a void (water); quality = lowest
   *   QUALITY among the samples. data.buffer and voids.buffer are fresh and may be transferred.
   */
  grid(x0, z0, x1, z1, step, opts = {}) {
    const nx = Math.max(2, Math.round((x1 - x0) / step) + 1), nz = Math.max(2, Math.round((z1 - z0) / step) + 1);
    const dx = (x1 - x0) / (nx - 1), dz = (z1 - z0) / (nz - 1), data = new Float32Array(nx * nz), voids = opts.voids ? new Uint8Array(nx * nz) : undefined;
    const P = this._p, s = this._s, vs = this.vs, fb = this.opts.fallbackHeight;
    let mn = Infinity, mx = -Infinity, q = QUALITY.FULL, k = 0;
    for (let j = 0; j < nz; j++) {
      const z = j === nz - 1 ? z1 : z0 + j * dz;
      for (let i = 0; i < nx; i++, k++) {
        const x = i === nx - 1 ? x1 : x0 + i * dx;
        let lon, lat;
        if (P) { lon = P.a + P.b * x + P.c * z; lat = P.d + P.e * x + P.f * z; } else { const ll = worldToLonLat(x, z); lon = ll.lon; lat = ll.lat; }
        const u = lonToTileX(lon) * s - 0.5, v = latToTileY(lat) * s - 0.5;
        let h = this._bil(u, v);
        if (h === h) {
          const pi = Math.floor(u + 0.5), pj = Math.floor(v + 0.5), t = this._tile(pi >> 8, pj >> 8);
          if (t) { if (t.quality < q) q = t.quality; if (voids && (t.flags[(pj & 255) * PX + (pi & 255)] & 128)) voids[k] = 1; }
          else if (q > QUALITY.COARSE) q = QUALITY.COARSE;
          h *= vs;
        } else {
          const c = this._coarse(lon, lat);
          if (c === c) { h = c * vs; if (q > QUALITY.COARSE) q = QUALITY.COARSE; } else { h = fb; q = QUALITY.NONE; }
        }
        data[k] = h;
        if (h < mn) mn = h;
        if (h > mx) mx = h;
      }
    }
    return { data, voids, nx, nz, x0, z0, dx, dz, quality: q, min: mn, max: mx };
  }

  // ------------------------------------------------------------------------------------------- loading
  // layers of a detail tile: { use:[{layer,z}], fallback:[{layer,z}] } or null when the index says there is no data (sea)
  _chain(tx, ty) {
    const I = this.index, i = tx - I.x0, j = ty - I.y0;
    let code = '-';
    if (i >= 0 && j >= 0 && i < I.w && j < I.h) code = I.tiles[j].charAt(i);
    if (code === '0') return null;
    const c = (code !== '-' && I.codes[code]) || I.outside;
    const f = (name) => ({ layer: name, z: I.layers[name].z });
    return { use: c[0].map(f), fallback: c[1].map(f) };
  }
  _request(tx, ty, isBase) {
    const map = isBase ? this.baseTiles : this.tiles, key = isBase ? ty * Math.pow(2, BASE_Z) + tx : this._key(tx, ty);
    let r = map.get(key);
    const now = Date.now();
    if (r) {
      if (r.state === 0) return r;                                       // queued or loading
      if (r.state === 1 && !(r.quality === QUALITY.DEGRADED && now >= r.retryAt)) return r;
      if (r.state === 2 && now < r.retryAt) return r;
    } else {
      r = { key, x: tx, y: ty, base: !!isBase, state: 0, h: null, flags: null, quality: QUALITY.NONE, used: ++this._tick, tries: 0, thin: 0, asked: 0, retryAt: 0, id: 0, layers: [], bytes: 0, min: 0, max: 0, mem: 0 };
      map.set(key, r);
      if (!isBase) {
        const chain = this._chain(tx, ty);
        if (!chain) {                                                    // open sea: known without a request
          r.h = SEA_H; r.flags = SEA_F; r.state = 1; r.quality = QUALITY.FULL; this._lk = -1;
          return r;
        }
      }
    }
    if (!this.worker || !this.online) { if (!r.h) { r.state = 2; r.retryAt = now + 5000; } return r; }
    if (r.state === 1) r.refreshing = true; else r.state = 0;
    if (!r.queued && !r.id) { r.queued = true; this._queue.push(r); }
    return r;
  }
  _pump() {
    if (!this.worker) return;
    const Q = this._queue;
    if (Q.length > 1 && this._focus) {
      const f = this._focus, s = this._s, sb = this._sb;
      // base tiles first, then nearest to the centre of the latest request
      for (const r of Q) { const sc = r.base ? sb : s; r.pri = r.base ? -1 : Math.hypot((r.x + 0.5) * PX / sc - f.u / s, (r.y + 0.5) * PX / sc - f.v / s); }
      Q.sort((a, b) => a.pri - b.pri);
    }
    while (Q.length && this._jobs.size < this.opts.concurrency) {
      const r = Q.shift();
      r.queued = false;
      const id = this._nextId++;
      r.id = id; r.asked = Date.now(); this._jobs.set(id, r);
      const chain = r.base ? { use: [{ layer: BASE_LAYER, z: BASE_Z }], fallback: [] } : this._chain(r.x, r.y);
      this.worker.postMessage({ type: 'load', id, z: r.base ? BASE_Z : this.z, x: r.x, y: r.y, use: chain.use, fallback: chain.fallback });
    }
  }
  _onTile(m) {
    const r = this._jobs.get(m.id);
    if (!r) return;
    this._jobs.delete(m.id);
    r.id = 0;
    const st = this._st, map = r.base ? this.baseTiles : this.tiles;
    st.bytes += m.bytes || 0; st.requests += m.requests || 0;
    const now = Date.now();
    if (m.ok) {
      const previous = r.h ? r.quality : QUALITY.NONE, had = !!r.h;
      if (map.get(r.key) !== r) { if (!r.h) r.state = 2; this._settleAreas(); this._pump(); return; }   // dropped while loading
      if (r.mem) this._mem -= r.mem;
      r.h = m.h; r.flags = m.flags; r.state = 1; r.refreshing = false;
      r.quality = m.quality === 2 ? QUALITY.FULL : QUALITY.DEGRADED;
      r.layers = m.layers; r.bytes = m.bytes; r.min = m.min; r.max = m.max; r.voids = m.voids;
      r.mem = TILE_BYTES; this._mem += r.mem; r.used = ++this._tick;
      // (failures and stand-ins are counted apart: a tile that failed while the host was away and then came as a stand-in has
      // been a stand-in once. If the host delivered another tile in full meanwhile, it is asked again at once, the first time.)
      const full = r.quality === QUALITY.FULL, alive = !r.thin && this._fullAt > r.asked;
      r.tries = 0; r.thin = full ? 0 : r.thin + (alive ? 0.5 : 1);
      r.retryAt = full ? 0 : alive ? now + 500 : now + Math.min(300000, this.opts.upgradeDelay * Math.pow(3, Math.floor(r.thin) - 1));
      if (full) this._fullAt = now;
      st.loaded++; st.decoded++; st.decodeMs += m.ms.decode; st.netMs += m.ms.net; st.decoder = m.decoder || st.decoder;
      if (r.quality === QUALITY.DEGRADED) st.degraded++; else if (had) st.upgraded++;
      this._lk = -1;
      this._evict();
      const rect = this._tileWorldRect(r.x, r.y, r.base ? this._sb : this._s);
      this._emit('update', { x0: rect.x0, z0: rect.z0, x1: rect.x1, z1: rect.z1, tx: r.x, ty: r.y, z: r.base ? BASE_Z : this.z, quality: r.quality, previous, base: r.base });
      if (r.quality === QUALITY.FULL) this._hostAnswers(now);
    } else if (m.aborted) {
      st.aborted++;
      if (!r.h) { r.state = 2; if (map.get(r.key) === r) map.delete(r.key); } else r.refreshing = false;
      this._lk = -1;
    } else {
      st.failed++;
      r.tries++; r.refreshing = false;
      r.retryAt = now + Math.min(120000, this.opts.retryDelay * Math.pow(3, r.tries - 1));
      if (!r.h) r.state = 2;
      this._emit('error', { reason: 'tile', tx: r.x, ty: r.y, z: r.base ? BASE_Z : this.z, base: r.base, error: m.error, status: m.status, tries: r.tries });
    }
    if (!m.ok || r.quality === QUALITY.DEGRADED) this._scheduleRetry();
    this._settleAreas();
    this._pump();
  }
  _evict() {
    const budget = Math.max(12 * TILE_BYTES, this.opts.memoryMB * 1048576);
    if (this._mem <= budget) { this._trimBase(); return; }
    const A = this._active, cand = [];
    for (const r of this.tiles.values()) {
      if (!r.mem || r.id || r.queued) continue;
      if (A && r.x >= A.tx0 && r.x <= A.tx1 && r.y >= A.ty0 && r.y <= A.ty1) continue;      // in use right now
      cand.push(r);
    }
    cand.sort((a, b) => a.used - b.used);
    for (const r of cand) {
      if (this._mem <= budget) break;
      this.tiles.delete(r.key); this._mem -= r.mem; r.mem = 0; r.h = null; r.flags = null; this._st.evicted++;
    }
    this._lk = -1;
    this._trimBase();
  }
  _trimBase() {
    if (this.baseTiles.size <= BASE_KEEP) return;
    const c = [...this.baseTiles.values()].filter((r) => r.mem && !r.id && !r.queued).sort((a, b) => a.used - b.used);
    while (this.baseTiles.size > BASE_KEEP && c.length) { const r = c.shift(); this.baseTiles.delete(r.key); this._mem -= r.mem; r.mem = 0; r.h = null; this._st.evicted++; }
  }
  // The host has just delivered a tile in full: the tiles of the active area that failed, or that had to come from a
  // stand-in layer, while it did not answer are asked for again now instead of at the end of their back-off (up to
  // 2 and 5 minutes). Their count of tries is kept, so a tile that fails again waits longer than before.
  _hostAnswers(now) {
    const A = this._active;
    if (!A) return;
    let n = 0;
    for (let ty = A.ty0; ty <= A.ty1; ty++) for (let tx = A.tx0; tx <= A.tx1; tx++) {
      const r = this.tiles.get(this._key(tx, ty));
      if (r && !r.id && !r.queued && (r.state === 2 || (r.state === 1 && r.quality === QUALITY.DEGRADED)) && r.retryAt > now + 1500) r.retryAt = now + 500 + 120 * n++;
    }
    if (n) this._scheduleRetry();
  }
  _scheduleRetry() {
    if (this._retryTimer) { clearTimeout(this._retryTimer); this._retryTimer = 0; }     // (it may be set for a later time than is needed now)
    if (!this._active) return;
    const A = this._active;
    let at = Infinity;
    for (let ty = A.ty0; ty <= A.ty1; ty++) for (let tx = A.tx0; tx <= A.tx1; tx++) {
      const r = this.tiles.get(this._key(tx, ty));
      if (r && !r.id && !r.queued && (r.state === 2 || (r.state === 1 && r.quality === QUALITY.DEGRADED)) && r.retryAt < at) at = r.retryAt;
    }
    if (at === Infinity) return;
    this._retryTimer = setTimeout(() => { this._retryTimer = 0; this._retryDue(); }, Math.max(250, at - Date.now()));
  }
  _retryDue() {
    const A = this._active;
    if (!A || !this.worker) return;
    for (let ty = A.ty0; ty <= A.ty1; ty++) for (let tx = A.tx0; tx <= A.tx1; tx++) this._request(tx, ty, false);
    this._pump();
    this._scheduleRetry();
  }

  /**
   * Asks for every tile the world rectangle needs and resolves when they are all loaded, when the ones still missing have
   * failed for now, or after opts.timeout ms — it never rejects and never blocks: build with what heightAt() returns and
   * rebuild on 'update'. The rectangle of the latest call is the "active" area: its tiles are protected from eviction and
   * failed or degraded tiles inside it are asked for again automatically (4 s, 12 s, 36 s … after a failure; 20 s, 60 s … for
   * an upgrade), and at once when the browser comes back online.
   * @returns {Promise<{ ready: boolean, quality: number, pending: number, failed: number, timedOut: boolean }>}
   */
  ensureArea(x0, z0, x1, z1, opts = {}) {
    const r = this._tileRange(x0, z0, x1, z1);
    this._active = r;
    this._focus = { u: this._u((x0 + x1) / 2, (z0 + z1) / 2), v: this._v((x0 + x1) / 2, (z0 + z1) / 2) };
    const recs = [];
    if (this.opts.base && this.worker && this.online) {
      const k = this._s / this._sb, R = this._range(x0, z0, x1, z1);
      for (let by = Math.floor(R.j0 / k) >> 8; by <= Math.floor(R.j1 / k) >> 8; by++) for (let bx = Math.floor(R.i0 / k) >> 8; bx <= Math.floor(R.i1 / k) >> 8; bx++) this._request(bx, by, true);
    }
    for (let ty = r.ty0; ty <= r.ty1; ty++) for (let tx = r.tx0; tx <= r.tx1; tx++) recs.push(this._request(tx, ty, false));
    this._pump();
    this._scheduleRetry();
    const area = { recs, resolve: null, timer: 0, x0, z0, x1, z1 };
    return new Promise((resolve) => {
      area.resolve = resolve;
      if (!recs.some((t) => t.state === 0)) { resolve(this._areaResult(area, false)); return; }
      if (opts.timeout > 0) area.timer = setTimeout(() => { const i = this._areas.indexOf(area); if (i >= 0) this._areas.splice(i, 1); resolve(this._areaResult(area, true)); }, opts.timeout);
      this._areas.push(area);
    });
  }
  _areaResult(a, timedOut) {
    let pending = 0, failed = 0, q = QUALITY.FULL;
    for (const t of a.recs) { if (t.h) { if (t.quality < q) q = t.quality; } else { if (t.state === 0) pending++; else failed++; } }
    if (pending || failed) q = Math.min(q, this.qualityOf(a.x0, a.z0, a.x1, a.z1));
    return { ready: !pending && !failed, quality: q, pending, failed, timedOut: !!timedOut };
  }
  _settleAreas() {
    for (let i = this._areas.length - 1; i >= 0; i--) {
      const a = this._areas[i];
      if (a.recs.some((t) => t.state === 0)) continue;
      this._areas.splice(i, 1);
      if (a.timer) clearTimeout(a.timer);
      a.resolve(this._areaResult(a, false));
    }
  }
  /** Drops queued loads and aborts running ones outside the world rectangle (after a teleport). */
  abortOutside(x0, z0, x1, z1) {
    const r = this._tileRange(x0, z0, x1, z1), inside = (t) => t.base || (t.x >= r.tx0 && t.x <= r.tx1 && t.y >= r.ty0 && t.y <= r.ty1);
    this._queue = this._queue.filter((t) => { if (inside(t)) return true; t.queued = false; if (!t.h) { this.tiles.delete(t.key); t.state = 2; } else t.refreshing = false; return false; });
    for (const [id, t] of this._jobs) if (!inside(t) && this.worker) { this.worker.postMessage({ type: 'cancel', id }); t.state = t.h ? 1 : 2; }
    this._settleAreas();
  }

  /** Tiles are being downloaded or wait for their turn. */
  get busy() { return this._jobs.size + this._queue.length > 0; }
  /** Counters: bytes downloaded, requests, tiles in memory, memory, average decode time … */
  stats() {
    const s = this._st;
    let ready = 0, failed = 0, degraded = 0;
    for (const r of this.tiles.values()) { if (r.h) { ready++; if (r.quality === QUALITY.DEGRADED) degraded++; } else if (r.state === 2) failed++; }
    return { online: this.online, bytes: s.bytes, requests: s.requests, tilesLoaded: s.loaded, tiles: ready, baseTiles: this.baseTiles.size, loading: this._jobs.size, queued: this._queue.length,
      failedTiles: failed, degradedTiles: degraded, failures: s.failed, aborted: s.aborted, evicted: s.evicted, upgraded: s.upgraded, memoryBytes: this._mem,
      memoryBudget: Math.max(12 * TILE_BYTES, this.opts.memoryMB * 1048576), decodeMs: s.decoded ? s.decodeMs / s.decoded : 0, netMs: s.decoded ? s.netMs / s.decoded : 0, decoder: s.decoder };
  }

  // ------------------------------------------------------------------------------------------- geoid (PLATEAU heights)
  /** Geoid height N (m, GSIGEO2011) at a longitude / latitude: elevation = ellipsoidal height − N.
   *  PLATEAU 3D Tiles store ellipsoidal heights made as elevation + GSIGEO2011, so this turns them back exactly. */
  geoidAt(lon, lat) { return geoidHeight(this._geoid, lon, lat); }
  /** World y of an ellipsoidal height (m) at a longitude / latitude. */
  ellipsoidalToY(lon, lat, hEllipsoid) { return (hEllipsoid - this.geoidAt(lon, lat)) * this.vs; }

  // ------------------------------------------------------------------------------------------- water
  /**
   * A copy of the pixel lattice around a world rectangle: windowHeight() (a pure function below) gives exactly the values of
   * heightAt() on it.
   * @param {number} margin  extra metres around the rectangle
   * @returns {{ z, i0, j0, w, h, data: Float32Array, voids: Uint8Array, vscale, quality }}
   *   data[(j−j0)·w + (i−i0)] = elevation (m) of global pixel (i, j) of zoom z; voids: 0 ground, 1 void (water), 2 not loaded
   *   (data then holds the coarse / fallback height). Pixel (i, j) has its centre at Web-Mercator pixel coordinates
   *   (i + 0.5, j + 0.5) of zoom z, i.e. u = (lon + 180) / 360 · 2^z · 256 − 0.5 and
   *   v = (1 − ln(tan φ + 1 / cos φ) / π) / 2 · 2^z · 256 − 0.5 are the lattice coordinates of a longitude / latitude.
   */
  window(x0, z0, x1, z1, margin = 0) {
    const r = this._range(x0 - margin, z0 - margin, x1 + margin, z1 + margin);
    return this.windowPx(r.i0, r.j0, r.i1 - r.i0 + 1, r.j1 - r.j0 + 1);
  }
  /**
   * The same for a rectangle of global pixel indices (i0 ≤ i < i0 + w, j0 ≤ j < j0 + h) of the detail zoom. A cell of the
   * world grid is a whole number of pixels (see pixelsPerCell), which is what js/lattice.js builds the ground from.
   * `out` may be an earlier result whose arrays are large enough: they are then reused instead of allocated.
   */
  windowPx(i0, j0, w, h, out) {
    const n = w * h;
    const data = out && out.data && out.data.length >= n ? out.data : new Float32Array(n), voids = out && out.voids && out.voids.length >= n ? out.voids : new Uint8Array(n);
    const fb = this.opts.fallbackHeight / (this.vs || 1), S = this._s;
    let q = QUALITY.FULL, k = 0;
    for (let j = j0; j < j0 + h; j++) {
      for (let i = i0; i < i0 + w;) {
        // one run of pixels inside the same tile
        const t = this._tile(i >> 8, j >> 8), end = Math.min(i0 + w, ((i >> 8) + 1) << 8);
        if (t) {
          const th = t.h, tf = t.flags, p = (j & 255) * PX - i + (i & 255);
          if (t.quality < q) q = t.quality;
          for (; i < end; i++, k++) { data[k] = th[p + i]; voids[k] = tf[p + i] & 128 ? 1 : 0; }
        } else {
          for (; i < end; i++, k++) {
            const c = this._coarse(tileXToLon((i + 0.5) / S), tileYToLat((j + 0.5) / S));
            data[k] = c === c ? c : fb; voids[k] = 2; q = Math.min(q, c === c ? QUALITY.COARSE : QUALITY.NONE);
          }
        }
      }
    }
    const res = out || {};
    res.z = this.z; res.i0 = i0; res.j0 = j0; res.w = w; res.h = h; res.data = data; res.voids = voids; res.vscale = this.vs; res.quality = q;
    return res;
  }
  /** Detail pixels along one side of a z14 map tile divided into `cells` cells (64 at 8 cells and detail zoom 15). */
  pixelsPerCell(cells) { return (PX << (this.z - 14)) / cells; }
  /**
   * Loading state of the detail tiles under a rectangle of global pixel indices, written to out:
   *   ready    every tile is loaded            pending  tiles queued or loading
   *   failed   tiles given up for now (retried later)       missing  tiles nobody has asked for (or dropped from memory)
   *   quality  lowest QUALITY                  score    sum of the tiles' QUALITY (rises whenever the data gets better)
   */
  statePx(i0, j0, w, h, out = {}) {
    let pending = 0, failed = 0, missing = 0, score = 0, q = QUALITY.FULL;
    for (let ty = j0 >> 8; ty <= (j0 + h - 1) >> 8; ty++) for (let tx = i0 >> 8; tx <= (i0 + w - 1) >> 8; tx++) {
      const t = this.tiles.get(this._key(tx, ty));
      if (t && t.h) { if (t.quality < q) q = t.quality; score += t.quality; continue; }
      if (!t) missing++; else if (t.state === 0) pending++; else failed++;
      q = Math.min(q, this.baseTiles.size ? QUALITY.COARSE : QUALITY.NONE);
    }
    out.ready = !pending && !failed && !missing; out.pending = pending; out.failed = failed; out.missing = missing; out.quality = q; out.score = score;
    return out;
  }
  /** World rectangle { x0, z0, x1, z1 } covered by a rectangle of global pixel indices (for ensureArea). */
  pixelRectToWorld(i0, j0, w, h) {
    const s = this._s, a = lonLatToWorld(tileXToLon(i0 / s), tileYToLat(j0 / s)), b = lonLatToWorld(tileXToLon((i0 + w) / s), tileYToLat((j0 + h) / s));
    return { x0: Math.min(a.x, b.x), z0: Math.min(a.z, b.z), x1: Math.max(a.x, b.x), z1: Math.max(a.z, b.z) };
  }

  /**
   * Water level around a world position (a vertex of a water polygon, or a point on a waterway line).
   * The laser models hold no data on water, so the level is read off the shore: starting from the void pixel nearest to
   * the position (within `snap` metres), the connected void pixels within `radius` metres are walked and the valid pixels
   * touching them collected; the level is a low percentile of those shore heights (most shore pixels are part bank, the
   * lowest ones are the waterline). Walking only connected voids keeps a moat apart from a river next to it, and the
   * limited radius lets the level follow a river downhill. Where there is no void (a channel narrower than the pixels,
   * a pond the laser saw, the 10 m model) the level is the lowest ground within `snap` metres.
   * A pure function of the position while the tiles around it are loaded, so vertices shared by two cells agree.
   * Use radius 100 (default) for rivers and canals, one value per vertex; for still water (lake, pond, moat, dock) use
   * radius 300 and give the whole polygon the 10th percentile of its vertices' levels.
   * @param {object} [opts] { radius: metres (100), snap: metres (12), percentile: 0…1 (0.05) }
   * @returns {{ level: number, n: number, spread: number, method: 'shore'|'ground'|'none', tidal: boolean }}
   *   level   world y of the water surface; NaN with method 'none': data not loaded, or open water with no shore within
   *           the radius (use the level of the polygon's other vertices, or TIDAL.level for the sea)
   *   n       shore pixels used;  spread: 25th − 5th percentile of the shore heights (m): small = trustworthy
   *   tidal   the level lies in the TIDAL band (draw sea, tidal rivers and canals at TIDAL.level instead)
   */
  waterAt(x, z, opts = {}) {
    const px = this.pixelSize(x, z), WS = CONFIG.WORLD_SCALE, p = opts.percentile === undefined ? 0.05 : opts.percentile;
    const R = Math.max(2, Math.round((opts.radius || 100 * WS) / px)), S = Math.max(1, Math.round((opts.snap || 12 * WS) / px));
    const ci = Math.floor(this._u(x, z) + 0.5), cj = Math.floor(this._v(x, z) + 0.5), out = { level: NaN, n: 0, spread: 0, method: 'none', tidal: false };
    if (!this._tile(ci >> 8, cj >> 8)) return out;
    // the tiles that may be touched
    const tx = (ci - S - R) >> 8, ty = (cj - S - R) >> 8, nx = ((ci + S + R) >> 8) - tx + 1, ny = ((cj + S + R) >> 8) - ty + 1, F = [], H = [];
    for (let k = 0; k < nx * ny; k++) { const t = this._tile(tx + k % nx, ty + Math.floor(k / nx)); F.push(t ? t.flags : null); H.push(t ? t.h : null); }
    // nearest void pixel within the snap distance, and the lowest ground around the position
    let si = 0, sj = 0, best = Infinity, low = Infinity;
    for (let dj = -S; dj <= S; dj++) for (let di = -S; di <= S; di++) {
      const i = ci + di, j = cj + dj, d = di * di + dj * dj, t = ((j >> 8) - ty) * nx + (i >> 8) - tx, q = (j & 255) * PX + (i & 255);
      if (d > S * S || !F[t]) continue;
      if (F[t][q] & 128) { if (d < best) { best = d; si = i; sj = j; } } else if (H[t][q] < low) low = H[t][q];
    }
    const done = (lv, method) => { out.level = lv * this.vs; out.method = method; out.tidal = lv >= -1.0 && lv <= 0.6; return out; };
    if (best === Infinity) return low === Infinity ? out : done(low, 'ground');
    // flood the connected voids within R pixels of the start (4-connected); collect the ground pixels around them (8-connected).
    // SEEN: the square of 2R + 1 pixels in a frame that counts as seen, one row in 2^B bytes
    const N = 2 * R + 3, B = 32 - Math.clz32(N - 1), L = 1 << B, oi = si - R - 1, oj = sj - R - 1;
    if (SEEN.length < N * L) SEEN = new Uint8Array(N * L);
    const seen = SEEN, stack = STACK;
    seen.fill(0, 0, N * L);
    for (let k = 0; k < N; k++) seen[k] = seen[((N - 1) << B) + k] = seen[k << B] = seen[(k << B) + N - 1] = 1;
    DK[0] = 1; DK[1] = -1; DK[2] = L; DK[3] = -L; DK[4] = L + 1; DK[5] = L - 1; DK[6] = 1 - L; DK[7] = -1 - L;
    let m = 1, n = 0;
    stack[0] = ((R + 1) << B) + R + 1; seen[stack[0]] = 1;
    while (m) {
      const k = stack[--m], i = oi + (k & (L - 1)), j = oj + (k >> B), pi = i & 255, pj = j & 255, q = pj * PX + pi, inner = pi > 0 && pi < 255 && pj > 0 && pj < 255;
      if (n + 8 > SHORE.length) { const a = new Float32Array(2 * SHORE.length); a.set(SHORE); SHORE = a; }
      let t = ((j >> 8) - ty) * nx + (i >> 8) - tx, f = F[t], h = H[t];
      for (let e = 0; e < 8; e++) {
        const o = k + DK[e];
        if (seen[o]) continue;
        let g = q + DP[e];
        if (!inner) {                                                  // the neighbour may lie in another tile
          const a = i + DI[e], b = j + DJ[e];
          t = ((b >> 8) - ty) * nx + (a >> 8) - tx; f = F[t]; h = H[t]; g = (b & 255) * PX + (a & 255);
          if (!f) continue;
        }
        if (f[g] & 128) { if (e < 4) { seen[o] = 1; stack[m++] = o; } } else { seen[o] = 1; SHORE[n++] = h[g]; }
      }
    }
    if (!n) return low === Infinity ? out : done(low, 'ground');
    const s = SHORE.subarray(0, n).sort(), pc = (f) => { const k = (n - 1) * f, i = Math.floor(k), j = Math.min(n - 1, i + 1); return s[i] + (s[j] - s[i]) * (k - i); };
    out.n = n; out.spread = (pc(0.25) - pc(0.05)) * this.vs;
    return done(n >= 8 ? pc(p) : s[0], 'shore');
  }

  /**
   * Bank next to water: walks from a point on the water's edge (x, z) along the horizontal unit vector (nx, nz) that
   * points away from the water and returns where the ground stops rising.
   * @returns {{ top: number, dist: number, foot: number, rise: number, wall: boolean }}
   *   top   world y of the bank top: the first place, at least `min` m out and 0.5 m above the start, where the ground
   *         levels off (less than 0.3 m of rise per metre behind and over the next 2 m); else the highest point within `max` m
   *   dist  metres from the start to that place;  foot: ground height at the start;  rise = top − foot
   *   wall  true when the rise is steeper than 35° over the run: draw a vertical revetment (護岸) with its top at `top`
   */
  bankAt(x, z, nx, nz, opts = {}) {
    const ws = CONFIG.WORLD_SCALE, max = (opts.max || 16) * ws, step = (opts.step || 1) * ws, min = (opts.min === undefined ? 2 : opts.min) * ws;
    const foot = this.heightAt(x, z);
    let top = foot, dist = 0, prev = foot, found = false, hi = foot, hiD = 0;
    for (let d = step; d <= max + 1e-6; d += step) {
      const h = this.heightAt(x + nx * d, z + nz * d);
      if (h > hi) { hi = h; hiD = d; }
      if (!found && d >= min) {
        const ahead = this.heightAt(x + nx * (d + 2 * ws), z + nz * (d + 2 * ws));
        if (h - foot >= 0.5 * this.vs && ahead - h < 0.3 * this.vs && h - prev < 0.3 * this.vs) { top = h; dist = d; found = true; }
      }
      prev = h;
    }
    if (!found) { top = hi; dist = hiD; }
    const rise = top - foot;
    return { top, dist, foot, rise, wall: rise > 0.7 * this.vs && rise / Math.max(dist, step) > 0.7 * this.vs / ws };
  }

  // ------------------------------------------------------------------------------------------- tests
  /** Test hook: installs a decoded tile (Float32Array of 65536 elevations in metres, Uint8Array flags) without the network. */
  _setTile(tx, ty, h, flags, quality = QUALITY.FULL) {
    const key = this._key(tx, ty), old = this.tiles.get(key);
    if (old && old.mem) this._mem -= old.mem;
    this.tiles.set(key, { key, x: tx, y: ty, base: false, state: 1, h, flags: flags || new Uint8Array(NN), quality, used: ++this._tick, tries: 0, thin: 0, asked: 0, retryAt: 0, id: 0, layers: [], bytes: 0, min: 0, max: 0, mem: TILE_BYTES });
    this._mem += TILE_BYTES; this._lk = -1;
  }
  /** Test hook: runs a worker request ({ type:'decode', buffer, decoder } or { type:'selftest' }) and resolves with its answer. */
  _workerCall(msg, transfer) {
    if (!this.worker) return Promise.reject(new Error('terrain worker not running'));
    if (!this._hooks) this._hooks = new Map();
    const id = 'h' + this._nextId++;
    return new Promise((resolve) => { this._hooks.set(id, resolve); this.worker.postMessage(Object.assign({}, msg, { id }), transfer || []); });
  }
}

/** Elevation × vscale at lattice coordinates (u, v) of a window: bilinear between pixel centres, clamped at the window's edge. */
export function windowHeight(win, u, v) {
  let fu = u - win.i0, fv = v - win.j0;
  if (fu < 0) fu = 0; else if (fu > win.w - 1) fu = win.w - 1;
  if (fv < 0) fv = 0; else if (fv > win.h - 1) fv = win.h - 1;
  let i = Math.floor(fu), j = Math.floor(fv);
  if (i > win.w - 2) i = Math.max(0, win.w - 2);
  if (j > win.h - 2) j = Math.max(0, win.h - 2);
  fu -= i; fv -= j;
  const d = win.data, q = j * win.w + i, e = win.w > 1 ? 1 : 0, s = win.h > 1 ? win.w : 0;
  return ((d[q] * (1 - fu) + d[q + e] * fu) * (1 - fv) + (d[q + s] * (1 - fu) + d[q + s + e] * fu) * fv) * win.vscale;
}

// scratch of waterAt(): the pixels it has seen, those to go on from, the heights of the shore; its neighbours (index in SEEN, index in a tile, i, j)
let SEEN = new Uint8Array(0), SHORE = new Float32Array(2048);
const STACK = [], DK = new Int32Array(8), DP = [1, -1, PX, -PX, PX + 1, PX - 1, 1 - PX, -1 - PX], DI = [1, -1, 0, 0, 1, -1, 1, -1], DJ = [0, 0, 1, -1, 1, 1, -1, -1];
const SEA_H = new Float32Array(NN), SEA_F = new Uint8Array(NN).fill(128);
