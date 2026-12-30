// What the main thread knows of the elevation data. The data itself (js/terrain.js: downloads, the decoded tiles) is kept where the
// map cells are built, in the cell worker. Every finished cell brings the part under it along: cell.dem, the elevation (m) of its own
// pixels and of DEM_PAD more on every side, as the data have it (the ground that is drawn is cell.lat: js/lattice.js).
import { CONFIG } from './config.js?v=12';
import { worldToLonLat, lonToTileX, latToTileY, geoidHeight } from './geo.js?v=12';
import { K, DEM_PAD, rectDist } from './grid.js?v=12';

export class Elevation {
  constructor(G) {
    this.G = G;
    this.vs = CONFIG.WORLD_SCALE;
    this.ready = false;                   // the geoid grid is in (or cannot be had): ellipsoidalToY() will not change any more
    this._geoid = null;
    this.busy = false;                    // elevation data is on its way
    this.netBytes = 0; this.newsAt = 0;   // how much of it has arrived so far, and when that was last heard of (performance.now())
    this._stats = null;
  }
  // from the builder of the cells (js/world.js: _onBuilder)
  start(m) { this._geoid = m.geoid || null; this.ready = true; }
  heard(m) {
    if (m.dem !== this.netBytes) { this.netBytes = m.dem; this.newsAt = performance.now(); }
    this.busy = m.busy;
    if (m.stats && m.stats.terrain) this._stats = m.stats.terrain;
  }

  /** Geoid height N (m, GSIGEO2011) at a longitude / latitude: elevation = ellipsoidal height − N. */
  geoidAt(lon, lat) { return geoidHeight(this._geoid, lon, lat); }
  /** World y of an ellipsoidal height (m) at a longitude / latitude. */
  ellipsoidalToY(lon, lat, h) { return (h - this.geoidAt(lon, lat)) * this.vs; }

  // the standing cell a place lies in, or the nearest one
  _cell(x, z) {
    const w = this.G.world;
    if (!w) return null;
    const own = w.cellAt(x, z);
    if (own && own.dem) return own;
    let best = null, bd = Infinity;
    for (const c of w.cells.values()) { if (!c.dem) continue; const d = rectDist(c, x, z); if (d < bd) { bd = d; best = c; } }
    return best;
  }
  /** Elevation (world y) at a place, bilinear between the pixels of the data. Beyond the standing cells that of the nearest known pixel; 0 while no cell stands. */
  heightAt(x, z) {
    const c = this._cell(x, z);
    if (!c) return 0;
    const D = c.dem, n = Math.round(Math.sqrt(D.length)), P = n - 2 * DEM_PAD, ll = worldToLonLat(x, z);
    let u = lonToTileX(ll.lon) * K * P - 0.5 - c.gx * P + DEM_PAD, v = latToTileY(ll.lat) * K * P - 0.5 - c.gy * P + DEM_PAD;
    u = u < 0 ? 0 : u > n - 1 ? n - 1 : u; v = v < 0 ? 0 : v > n - 1 ? n - 1 : v;
    const i = Math.min(n - 2, Math.floor(u)), j = Math.min(n - 2, Math.floor(v)), fu = u - i, fv = v - j, q = j * n + i;
    return ((D[q] * (1 - fu) + D[q + 1] * fu) * (1 - fv) + (D[q + n] * (1 - fu) + D[q + n + 1] * fu) * fv) * this.vs;
  }
  /** How good that is (js/terrain.js: QUALITY): 3 all layers of the data, 2 some are missing, 1 the coarse stand-in, 0 nothing. */
  qualityAt(x, z) { const c = this._cell(x, z); return c ? c.terrainQuality : 0; }
  /** Unit normal of the ground at a place from central differences over d metres; written to out { x, y, z }. */
  normalAt(x, z, out = {}, d = 2) {
    const nx = this.heightAt(x - d, z) - this.heightAt(x + d, z), ny = 2 * d, nz = this.heightAt(x, z - d) - this.heightAt(x, z + d), l = Math.hypot(nx, ny, nz) || 1;
    out.x = nx / l; out.y = ny / l; out.z = nz / l;
    return out;
  }
  /** Counters of the downloads (js/terrain.js: stats), as last heard of. */
  stats() { return this._stats; }
}
