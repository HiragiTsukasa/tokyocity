// Independent look at the map data around a point (no game logic): is it on water, how far is the nearest walkable
// way that lies inside Tokyo, which municipality is it in. Used to cross-check what the map picker says.
// usage: node land.mjs lon,lat [lon,lat ...]     (z14 OpenFreeMap tiles through the on-disk cache)
import { createRequire } from 'module';
import fs from 'fs';
const require = createRequire(import.meta.url);
const { cachedGet, ROOT } = require('./g.js');
const { decodeMVT } = await import(ROOT + '/js/mvt.js');
const WARDS = JSON.parse(fs.readFileSync(ROOT + '/data/wards.json', 'utf8'));
const inRing = (r, lon, lat) => { let ins = false; for (let i = 0, j = r.length - 1; i < r.length; j = i++) { const yi = r[i][1], yj = r[j][1]; if ((yi > lat) !== (yj > lat) && lon < (r[j][0] - r[i][0]) * (lat - yi) / (yj - yi) + r[i][0]) ins = !ins; } return ins; };
export function wardAt(lon, lat) { for (const w of WARDS) for (const poly of w.polys) { if (!inRing(poly[0], lon, lat)) continue; let hole = false; for (let k = 1; k < poly.length; k++) if (inRing(poly[k], lon, lat)) hole = true; if (!hole) return w.name; } return null; }
// metres per degree on the GRS80 ellipsoid at a latitude (meridian / prime-vertical radii of curvature)
export function perDeg(lat) { const a = 6378137, f = 1 / 298.257222101, e2 = f * (2 - f), s = Math.sin(lat * Math.PI / 180), W = Math.sqrt(1 - e2 * s * s); return { kx: Math.PI / 180 * a * Math.cos(lat * Math.PI / 180) / W, ky: Math.PI / 180 * a * (1 - e2) / (W * W * W) }; }
const Z = 14, N = 2 ** Z;
const tx = (lon) => (lon + 180) / 360 * N, ty = (lat) => { const r = lat * Math.PI / 180; return (1 - Math.log(Math.tan(r) + 1 / Math.cos(r)) / Math.PI) / 2 * N; };
const lonOf = (x) => x / N * 360 - 180, latOf = (y) => Math.atan(Math.sinh(Math.PI * (1 - 2 * y / N))) * 180 / Math.PI;
let TEMPLATE = null;
const tiles = new Map();
async function tile(x, y) {
  const k = x + '/' + y; if (tiles.has(k)) return tiles.get(k);
  if (!TEMPLATE) { const r = await cachedGet('https://tiles.openfreemap.org/planet', {}); TEMPLATE = JSON.parse(r.body.toString('utf8')).tiles[0]; }
  const r = await cachedGet(TEMPLATE.replace('{z}', Z).replace('{x}', x).replace('{y}', y), {});
  const t = r.meta.status === 200 ? decodeMVT(r.body, { water: 1, transportation: 1 }) : {};
  tiles.set(k, t); return t;
}
const WALK = new Set(['trunk', 'primary', 'secondary', 'tertiary', 'minor', 'service', 'track', 'path']);
export async function look(lon, lat, R = 700) {
  const { kx, ky } = perDeg(lat);
  const x0 = Math.floor(tx(lon - R / kx)), x1 = Math.floor(tx(lon + R / kx)), y0 = Math.floor(ty(lat + R / ky)), y1 = Math.floor(ty(lat - R / ky));
  let water = false, best = Infinity, bestAny = Infinity, at = null;
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
    const t = await tile(x, y);
    const toLL = (ext, px, py) => [lonOf(x + px / ext), latOf(y + py / ext)];
    const wl = t.water;
    if (wl && Math.floor(tx(lon)) === x && Math.floor(ty(lat)) === y) {
      const px = (tx(lon) - x) * wl.extent, py = (ty(lat) - y) * wl.extent;
      for (const f of wl.features) {
        if (f.type !== 3 || f.props.brunnel === 'tunnel') continue;
        // even-odd over all rings of the feature (outer rings and holes)
        let ins = false;
        for (const r of f.geom) { const n = r.length >> 1; for (let i = 0, j = n - 1; i < n; j = i++) { const ax = r[i * 2], ay = r[i * 2 + 1], bx = r[j * 2], by = r[j * 2 + 1]; if ((ay > py) !== (by > py) && px < (bx - ax) * (py - ay) / (by - ay) + ax) ins = !ins; } }
        if (ins) water = true;
      }
    }
    const tl = t.transportation;
    if (tl) for (const f of tl.features) {
      if (f.type !== 2 || !WALK.has(f.props.class) || f.props.brunnel || f.props.subclass === 'platform') continue;
      for (const ln of f.geom) for (let i = 0; i + 3 < ln.length; i += 2) {
        const a = toLL(tl.extent, ln[i], ln[i + 1]), b = toLL(tl.extent, ln[i + 2], ln[i + 3]);
        const ax = (a[0] - lon) * kx, ay = (a[1] - lat) * ky, ex = (b[0] - lon) * kx - ax, ey = (b[1] - lat) * ky - ay, l2 = ex * ex + ey * ey;
        let u = l2 > 1e-9 ? -(ax * ex + ay * ey) / l2 : 0; u = u < 0 ? 0 : u > 1 ? 1 : u;
        const qx = ax + ex * u, qy = ay + ey * u, d = Math.hypot(qx, qy);
        if (d < bestAny) bestAny = d;
        if (d < best && wardAt(lon + qx / kx, lat + qy / ky)) { best = d; at = [+(lon + qx / kx).toFixed(6), +(lat + qy / ky).toFixed(6), f.props.class]; }
      }
    }
  }
  return { lon, lat, ward: wardAt(lon, lat), water, wayInTokyo: best === Infinity ? null : +best.toFixed(1), wayAny: bestAny === Infinity ? null : +bestAny.toFixed(1), at };
}
if (process.argv[1].endsWith('land.mjs')) {
  for (const a of process.argv.slice(2)) { const [lon, lat] = a.split(',').map(Number); console.log(JSON.stringify(await look(lon, lat))); }
}
