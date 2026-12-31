// building features of the z14 tile around a point, straight from the tile data: node bldat.mjs lon lat [radius m]
import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const { cachedGet, ROOT } = require('./g.js');
const { decodeMVT } = await import(ROOT + '/js/mvt.js');
const { perDeg } = await import('./land.mjs');
const lon = +process.argv[2], lat = +process.argv[3], R = +(process.argv[4] || 40);
const Z = 14, N = 2 ** Z;
const tx = (lon) => (lon + 180) / 360 * N, ty = (lat) => { const r = lat * Math.PI / 180; return (1 - Math.log(Math.tan(r) + 1 / Math.cos(r)) / Math.PI) / 2 * N; };
const lonOf = (x) => x / N * 360 - 180, latOf = (y) => Math.atan(Math.sinh(Math.PI * (1 - 2 * y / N))) * 180 / Math.PI;
const T = JSON.parse((await cachedGet('https://tiles.openfreemap.org/planet', {})).body.toString('utf8')).tiles[0];
const { kx, ky } = perDeg(lat);
const X = Math.floor(tx(lon)), Y = Math.floor(ty(lat));
const r = await cachedGet(T.replace('{z}', Z).replace('{x}', X).replace('{y}', Y), {});
const t = decodeMVT(r.body, { building: 1, transportation: 1 });
const L = t.building;
const out = [];
for (const f of L.features) {
  if (f.type !== 3) continue;
  let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9, area = 0, rings = f.geom.length, npts = 0;
  for (const g of f.geom) { let a = 0; for (let i = 0; i + 1 < g.length; i += 2) { const mx = (lonOf(X + g[i] / L.extent) - lon) * kx, my = (latOf(Y + g[i + 1] / L.extent) - lat) * ky; x0 = Math.min(x0, mx); x1 = Math.max(x1, mx); y0 = Math.min(y0, my); y1 = Math.max(y1, my); const j = (i + 2) % g.length; const nx = (lonOf(X + g[j] / L.extent) - lon) * kx, ny = (latOf(Y + g[j + 1] / L.extent) - lat) * ky; a += mx * ny - nx * my; npts++; } area += a / 2; }
  if (x0 > R || x1 < -R || y0 > R || y1 < -R) continue;
  out.push({ props: f.props, rings, npts, bbox: [x0, y0, x1, y1].map((v) => Math.round(v)), w: Math.round(x1 - x0), d: Math.round(y1 - y0), area: Math.round(Math.abs(area)) });
}
out.sort((a, b) => (b.w * b.d) / (b.area + 1) - (a.w * a.d) / (a.area + 1));
for (const e of out.slice(0, 14)) console.log(JSON.stringify(e));
