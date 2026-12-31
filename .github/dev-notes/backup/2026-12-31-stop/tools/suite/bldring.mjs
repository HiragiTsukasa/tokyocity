// rings of building features near a point: node bldring.mjs lon lat [radius m]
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
const t = decodeMVT(r.body, { building: 1 });
const L = t.building;
for (const f of L.features) {
  if (f.type !== 3) continue;
  for (const g of f.geom) {
    let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9, a = 0; const n = g.length >> 1;
    const P = []; for (let i = 0; i < n; i++) P.push([(lonOf(X + g[i * 2] / L.extent) - lon) * kx, (latOf(Y + g[i * 2 + 1] / L.extent) - lat) * ky]);
    for (let i = 0; i < n; i++) { const [mx, my] = P[i], [nx, ny] = P[(i + 1) % n]; x0 = Math.min(x0, mx); x1 = Math.max(x1, mx); y0 = Math.min(y0, my); y1 = Math.max(y1, my); a += mx * ny - nx * my; }
    if (x0 > R || x1 < -R || y0 > R || y1 < -R) continue;
    console.log(JSON.stringify({ props: f.props, n, signedArea: Math.round(a / 2), bbox: [x0, y0, x1, y1].map((v) => Math.round(v)) }));
  }
}
