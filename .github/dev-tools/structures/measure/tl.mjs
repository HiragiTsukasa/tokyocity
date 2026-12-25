// shared helpers: tiles of Tokyo, decoded transportation layer, clipping to the tile, world metres
import fs from 'fs';
import { decodeMVT } from 'REPO/js/mvt.js';
export const S = 'SCRATCH', ME = S + '/st/st-levels';
export const LON0 = 139.7671, LAT0 = 35.6812, D2R = Math.PI / 180, N14 = 16384;
const E2 = 0.00669438002290, SIN0 = Math.sin(LAT0 * D2R), W0 = Math.sqrt(1 - E2 * SIN0 * SIN0);
export const MX = 6378137 / W0 * Math.cos(LAT0 * D2R) * D2R, MZ = 6378137 * (1 - E2) / (W0 * W0 * W0) * D2R;
export const ll2w = (lon, lat) => [(lon - LON0) * MX, -(lat - LAT0) * MZ];
export const w2ll = (x, z) => [LON0 + x / MX, LAT0 - z / MZ];
export const lonX = (lon, n = N14) => (lon + 180) / 360 * n;
export const latY = (lat, n = N14) => { const r = lat * D2R; return (1 - Math.log(Math.tan(r) + 1 / Math.cos(r)) / Math.PI) / 2 * n; };
export const xLon = (x, n = N14) => x / n * 360 - 180;
export const yLat = (y, n = N14) => Math.atan(Math.sinh(Math.PI * (1 - 2 * y / n))) / D2R;
export const TILES = JSON.parse(fs.readFileSync(ME + '/data/tiles14.json', 'utf8'));
export function tile(x, y, wanted) { const f = `${ME}/cache/t14/${x}_${y}.pbf`; if (!fs.existsSync(f)) return {}; const b = fs.readFileSync(f); if (!b.length) return {}; return decodeMVT(new Uint8Array(b.buffer, b.byteOffset, b.length), wanted); }
export const toW = (tx, ty, g, ext = 4096) => { const o = new Array(g.length); for (let i = 0; i < g.length; i += 2) { const p = ll2w(xLon(tx + g[i] / ext), yLat(ty + g[i + 1] / ext)); o[i] = p[0]; o[i + 1] = p[1]; } return o; };
// clip an open polyline in tile units to [0,ext]^2 -> list of polylines
export function clipLine(g, ext = 4096) {
  const out = []; let cur = null;
  for (let i = 0; i + 3 < g.length; i += 2) {
    const ax = g[i], ay = g[i + 1], bx = g[i + 2], by = g[i + 3], dx = bx - ax, dy = by - ay; let t0 = 0, t1 = 1, ok = true;
    for (const [p, q] of [[-dx, ax], [dx, ext - ax], [-dy, ay], [dy, ext - ay]]) {
      if (p === 0) { if (q < 0) { ok = false; break; } } else { const r = q / p; if (p < 0) { if (r > t1) { ok = false; break; } if (r > t0) t0 = r; } else { if (r < t0) { ok = false; break; } if (r < t1) t1 = r; } }
    }
    if (!ok || t1 <= t0) { cur = null; continue; }
    const px = ax + dx * t0, py = ay + dy * t0, qx = ax + dx * t1, qy = ay + dy * t1;
    if (!cur || t0 > 0) { cur = [px, py]; out.push(cur); }
    cur.push(qx, qy); if (t1 < 1) cur = null;
  }
  return out;
}
export const len = w => { let s = 0; for (let i = 2; i < w.length; i += 2) s += Math.hypot(w[i] - w[i - 2], w[i + 1] - w[i - 1]); return s; };
export function clipPoly(g, ext = 4096) { // Sutherland-Hodgman
  let p = []; for (let i = 0; i < g.length; i += 2) p.push([g[i], g[i + 1]]);
  for (const [ax, s, lim] of [[0, 1, 0], [0, -1, -ext], [1, 1, 0], [1, -1, -ext]]) {
    const o = []; for (let i = 0; i < p.length; i++) { const a = p[i], b = p[(i + 1) % p.length], da = s * a[ax] - lim, db = s * b[ax] - lim; if (da >= 0) o.push(a); if ((da >= 0) !== (db >= 0)) { const t = da / (da - db); o.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]); } }
    p = o; if (!p.length) return [];
  }
  return p.flat();
}
export const area = w => { let s = 0; const n = w.length / 2; for (let i = 0, j = n - 1; i < n; j = i++) s += w[j * 2] * w[i * 2 + 1] - w[i * 2] * w[j * 2 + 1]; return s / 2; };
// municipalities
const wards = JSON.parse(fs.readFileSync('REPO/data/wards.json', 'utf8'));
const WB = []; for (const w of wards) for (const poly of w.polys) { let a = 1e9, b = 1e9, c = -1e9, d = -1e9; for (const [x, y] of poly[0]) { a = Math.min(a, x); c = Math.max(c, x); b = Math.min(b, y); d = Math.max(d, y); } WB.push({ name: w.name, poly, a, b, c, d }); }
export function wardAt(lon, lat) {
  for (const w of WB) { if (lon < w.a || lon > w.c || lat < w.b || lat > w.d) continue; let ins = false; for (const r of w.poly) for (let i = 0, j = r.length - 1; i < r.length; j = i++) { const yi = r[i][1], yj = r[j][1]; if ((yi > lat) !== (yj > lat) && lon < (r[j][0] - r[i][0]) * (lat - yi) / (yj - yi) + r[i][0]) ins = !ins; } if (ins) return w.name; }
  return null;
}
