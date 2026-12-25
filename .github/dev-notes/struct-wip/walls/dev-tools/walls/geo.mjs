// shared: world frame (same numbers as js/geo.js), map tile corners, 0.5 m ground grid of a tile (work/grid/*.g, see grids.py), wall files WL1
import fs from 'fs'; import zlib from 'zlib';
import path from 'path'; import { fileURLToPath } from 'url';
// folders. STRUCT_SCRATCH: results of the preparation (st-viaducts, st-levels, sd-levels); WALLS_DIR: own folder with work/ and out/. Without them the folders above this file are searched for st-levels
function up() { let d = path.dirname(fileURLToPath(import.meta.url)); while (d !== '/' && !fs.existsSync(d + '/st-levels')) d = path.dirname(d); return d; }
export const ROOT = process.env.STRUCT_SCRATCH || up(), ME = process.env.WALLS_DIR || ROOT + '/sd-walls';
export const LON0 = 139.7671, LAT0 = 35.6812, D2R = Math.PI / 180, N14 = 16384;
const E2 = 0.00669438002290, SIN0 = Math.sin(LAT0 * D2R), W0 = Math.sqrt(1 - E2 * SIN0 * SIN0);
export const MX = 6378137 / W0 * Math.cos(LAT0 * D2R) * D2R, MZ = 6378137 * (1 - E2) / (W0 * W0 * W0) * D2R;
export const wx = (lon) => (lon - LON0) * MX, wz = (lat) => -(lat - LAT0) * MZ, lonOf = (x) => LON0 + x / MX, latOf = (z) => LAT0 - z / MZ;
export const tileLon = (tx) => tx / N14 * 360 - 180, tileLat = (ty) => Math.atan(Math.sinh(Math.PI * (1 - 2 * ty / N14))) / D2R;
export const tileX = (lon) => (lon + 180) / 360 * N14, tileY = (lat) => { const r = lat * D2R; return (1 - Math.log(Math.tan(r) + 1 / Math.cos(r)) / Math.PI) / 2 * N14; };
export function bounds(tx, ty) { return { x0: wx(tileLon(tx)), z0: wz(tileLat(ty)), x1: wx(tileLon(tx + 1)), z1: wz(tileLat(ty + 1)) }; }
export const tileAt = (x, z) => [Math.floor(tileX(lonOf(x))), Math.floor(tileY(latOf(z)))];
export const TILES = fs.readdirSync(ROOT + '/st-levels/walls_all').filter((f) => f.endsWith('.bin')).map((f) => f.slice(0, -4).split('_').map(Number)).sort((a, b) => a[1] - b[1] || a[0] - b[0]);

/** Ground grid of a map tile. at(x, z): bilinear height T.P. in metres, NaN where the scan has none. */
export function readGrid(tx, ty) {
  const f = `${ME}/work/grid/${tx}_${ty}.g`; if (!fs.existsSync(f)) return null;
  const b = fs.readFileSync(f); if (b.toString('latin1', 0, 4) !== 'TWG2') throw new Error('not a grid ' + f);
  const n = b.readUInt32LE(4), hd = JSON.parse(b.toString('utf8', 8, 8 + n)), lo = zlib.inflateSync(b.subarray(8 + n, 8 + n + hd.lo)), hi = zlib.inflateSync(b.subarray(8 + n + hd.lo, 8 + n + hd.lo + hd.hi));
  const w = hd.w, h = hd.h, A = new Int16Array(w * h);
  for (let r = 0, o = 0; r < h; r++) { let left = 0, upLeft = 0; for (let c = 0; c < w; c++, o++) { const v = lo[o] | (hi[o] << 8), d = (v >>> 1) ^ -(v & 1), up = r ? A[o - w] : 0; left = (d + left + up - upLeft) << 16 >> 16; A[o] = left; upLeft = up; } }
  const H = new Float32Array(w * h), u = hd.unit; for (let i = 0; i < H.length; i++) H[i] = A[i] === -32768 ? NaN : A[i] * u + hd.off;
  const { cx, cz, pc, pr } = hd;
  const g = { ...hd, H, A };
  g.col = (x, z) => { const a = (x - cx) / 1000, c = (z - cz) / 1000; return pc[0] + pc[1] * a + pc[2] * c + pc[3] * a * a + pc[4] * a * c + pc[5] * c * c; };
  g.row = (x, z) => { const a = (x - cx) / 1000, c = (z - cz) / 1000; return pr[0] + pr[1] * a + pr[2] * c + pr[3] * a * a + pr[4] * a * c + pr[5] * c * c; };
  g.at = (x, z) => {
    const fc = g.col(x, z), fr = g.row(x, z), c = Math.floor(fc), r = Math.floor(fr); if (c < 0 || r < 0 || c >= w - 1 || r >= h - 1) return NaN;
    const s = fc - c, t = fr - r, o = r * w + c; return (H[o] * (1 - s) + H[o + 1] * s) * (1 - t) + (H[o + w] * (1 - s) + H[o + w + 1] * s) * t;
  };
  return g;
}
/** raw wall lines of a tile in world metres: [{ x, z, foot, top }], high side on the left of the direction of travel: those of st-levels (or baked again from the repaired grid, rebake.py) and the gentler steps of banks.py (soft: 1) */
export function readWL1(tx, ty) {
  const own = `${ME}/work/wl1/${tx}_${ty}.bin`, f = fs.existsSync(own) ? own : `${ROOT}/st-levels/walls_all/${tx}_${ty}.bin`, more = `${ME}/work/wl3/${tx}_${ty}.bin`;
  return (fs.existsSync(f) ? wl1(f, tx, ty) : []).concat(fs.existsSync(more) ? wl1(more, tx, ty).map((l) => ({ ...l, soft: 1 })) : []);
}
function wl1(f, tx, ty) {
  const b = fs.readFileSync(f), T = bounds(tx, ty); let p = 3, X = 0, Z = 0, F0 = 0; if (b[0] !== 87 || b[1] !== 76 || b[2] !== 49) throw new Error('not WL1 ' + f);
  const u = () => { let v = 0, m = 1, c; do { c = b[p++]; v += (c & 127) * m; m *= 128; } while (c & 128); return v; }, s = () => { const v = u(); return v % 2 ? -(v + 1) / 2 : v / 2; };
  const n = u(), out = new Array(n);
  for (let i = 0; i < n; i++) { // a line begins relative to the beginning of the line before it: place and foot
    const k = u(), x = new Float64Array(k), z = new Float64Array(k), foot = new Float64Array(k), top = new Float64Array(k); let cx = X, cz = Z, ft = F0;
    for (let j = 0; j < k; j++) { cx += s(); cz += s(); ft += s(); if (!j) { X = cx; Z = cz; F0 = ft; } const h = u(); x[j] = T.x0 + cx / 4; z[j] = T.z0 + cz / 4; foot[j] = ft / 10; top[j] = (ft + h) / 10; }
    out[i] = { x, z, foot, top };
  }
  return out;
}
