// The grid of the map cells: a z14 map tile is split into K × K of them. Shared by the builder of the cells (js/cellbuilder.js, in
// the cell worker) and the main thread (js/world.js), with the few things about outlines that both need. No three.js, no DOM.
import { CONFIG } from './config.js?v=10';
import { LON0, LAT0, worldToLonLat, lonLatToWorld, lonToTileX, latToTileY, tileXToLon, tileYToLat } from './geo.js?v=10';

export const STRUCT = new URL('../data/struct/', import.meta.url).href;      // the files of the structure data (js/structdata.js)
export const K = CONFIG.CELLS;
// The key of a square of a look-up grid as a small whole number (these a Map finds much faster): unique within 32768 squares each way
export const sq = (u, v) => ((u & 32767) << 15) | (v & 32767);
export const KEYM = 1048576;                 // key of a cell or map tile: x * KEYM + y
export const BUCKET = 8;                     // side of a square of the collision grid of a cell (m)
export const PREFETCH = 48;                  // cells are built this far beyond the view radius (m)
export const DEM_PAD = 8;                    // a cell brings the elevation data under it along, and this many pixels (31 m) more on every side

/** What the worker for map tiles (js/tileworker.js) has to know first. */
export const tilesInit = () => ({ type: 'init', tilejson: CONFIG.TILEJSON, CELLS: K, LON0, LAT0, WORLD_SCALE: CONFIG.WORLD_SCALE, structBase: STRUCT });
/** The cell a place lies in, written to out { gx, gy }. */
export function cellCoord(x, z, out) {
  const ll = worldToLonLat(x, z);
  out.gx = Math.floor(lonToTileX(ll.lon) * K); out.gy = Math.floor(latToTileY(ll.lat) * K);
  return out;
}
const RECTS = new Map();
/** World rectangle of a cell { x0, z0, x1, z1 } (shared: not to be written to). */
export function cellRect(gx, gy) {
  const key = gx * KEYM + gy;
  let r = RECTS.get(key);
  if (!r) {
    if (RECTS.size > 4000) RECTS.clear();
    const a = lonLatToWorld(tileXToLon(gx / K), tileYToLat(gy / K)), b = lonLatToWorld(tileXToLon((gx + 1) / K), tileYToLat((gy + 1) / K));
    r = { x0: a.x, z0: a.z, x1: b.x, z1: b.z };
    RECTS.set(key, r);
  }
  return r;
}
/** Distance of a place from a rectangle. */
export function rectDist(c, x, z) {
  const dx = x < c.x0 ? c.x0 - x : x > c.x1 ? x - c.x1 : 0, dz = z < c.z0 ? c.z0 - z : z > c.z1 ? z - c.z1 : 0;
  return Math.sqrt(dx * dx + dz * dz);
}
/** Does an outline (flat [x, z, …], closed implicitly) contain a place? */
export function pointInRing(r, x, z) {
  let inside = false;
  const n = r.length >> 1;
  for (let i = 0, j = n - 1; i < n; j = i++) {
    const zi = r[i * 2 + 1], zj = r[j * 2 + 1];
    if ((zi > z) !== (zj > z) && x < (r[j * 2] - r[i * 2]) * (z - zi) / (zj - zi) + r[i * 2]) inside = !inside;
  }
  return inside;
}
/** Bounds of a line or an outline, written to o { x0, z0, x1, z1 }. */
export function bounds(o, p) {
  let ax = Infinity, az = Infinity, bx = -Infinity, bz = -Infinity;
  for (let k = 0; k < p.length; k += 2) { if (p[k] < ax) ax = p[k]; if (p[k] > bx) bx = p[k]; if (p[k + 1] < az) az = p[k + 1]; if (p[k + 1] > bz) bz = p[k + 1]; }
  o.x0 = ax; o.z0 = az; o.x1 = bx; o.z1 = bz;
  return o;
}
/** The part of an outline inside a rectangle { x0, z0, x1, z1 }. */
export function clipRing(ring, r) {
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
