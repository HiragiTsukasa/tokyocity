// place labels of the z14 tiles around a point, straight from the tile data: node places.mjs lon lat [radius m]
import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const { cachedGet, ROOT } = require('./g.js');
const { decodeMVT } = await import(ROOT + '/js/mvt.js');
const { perDeg, wardAt } = await import('./land.mjs');
const lon = +process.argv[2], lat = +process.argv[3], R = +(process.argv[4] || 900);
const Z = 14, N = 2 ** Z;
const tx = (lon) => (lon + 180) / 360 * N, ty = (lat) => { const r = lat * Math.PI / 180; return (1 - Math.log(Math.tan(r) + 1 / Math.cos(r)) / Math.PI) / 2 * N; };
const lonOf = (x) => x / N * 360 - 180, latOf = (y) => Math.atan(Math.sinh(Math.PI * (1 - 2 * y / N))) * 180 / Math.PI;
const T = JSON.parse((await cachedGet('https://tiles.openfreemap.org/planet', {})).body.toString('utf8')).tiles[0];
const { kx, ky } = perDeg(lat);
const X = Math.floor(tx(lon)), Y = Math.floor(ty(lat));
const seen = new Map();
for (let y = Y - 1; y <= Y + 1; y++) for (let x = X - 1; x <= X + 1; x++) {
  const r = await cachedGet(T.replace('{z}', Z).replace('{x}', x).replace('{y}', y), {});
  if (r.meta.status !== 200) continue;
  const t = decodeMVT(r.body, { place: 1 });
  const L = t.place; if (!L) continue;
  for (const f of L.features) {
    if (f.type !== 1) continue;
    const g = f.geom[0]; const plon = lonOf(x + g[0] / L.extent), plat = latOf(y + g[1] / L.extent);
    const d = Math.hypot((plon - lon) * kx, (plat - lat) * ky);
    if (d > R) continue;
    const name = f.props['name:ja'] || f.props.name, key = name + '|' + Math.round(d);
    const inTile = g[0] >= 0 && g[0] <= L.extent && g[1] >= 0 && g[1] <= L.extent;
    const e = seen.get(key) || { name, cls: f.props.class, rank: f.props.rank, d: Math.round(d), ward: wardAt(plon, plat), tiles: [], lon: +plon.toFixed(5), lat: +plat.toFixed(5) };
    e.tiles.push((x - X) + ',' + (y - Y) + (inTile ? '' : '(buffer)'));
    seen.set(key, e);
  }
}
console.log('point', lon, lat, wardAt(lon, lat), 'tile', X, Y, 'pos in tile', (tx(lon) - X).toFixed(3), (ty(lat) - Y).toFixed(3));
for (const e of [...seen.values()].sort((a, b) => a.d - b.d)) console.log(JSON.stringify(e));
