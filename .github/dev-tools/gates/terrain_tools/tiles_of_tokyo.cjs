// z15 tiles intersecting the 53 mainland municipalities of data/wards.json  ->  out/tokyo_z15.json
const fs = require('fs'), L = require('./lib.cjs');
const wards = JSON.parse(fs.readFileSync('/home/user/tokyocity/data/wards.json', 'utf8'));
const Z = 15;
const set = new Map(); // key -> {x,y,inside:bool}
function inPoly(poly, lon, lat) { // poly: [ring...] ring: [[lon,lat]...]; even-odd over all rings
  let inside = false;
  for (const r of poly) for (let i = 0, j = r.length - 1; i < r.length; j = i++) {
    const yi = r[i][1], yj = r[j][1];
    if ((yi > lat) !== (yj > lat) && lon < (r[j][0] - r[i][0]) * (lat - yi) / (yj - yi) + r[i][0]) inside = !inside;
  }
  return inside;
}
let bb = [1e9, 1e9, -1e9, -1e9];
for (const w of wards) for (const poly of w.polys) {
  let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
  for (const [lon, lat] of poly[0]) { const x = L.lonToX(lon, Z), y = L.latToY(lat, Z); if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
  // edges: walk every ring in steps of 1/16 tile
  for (const r of poly) for (let i = 0, j = r.length - 1; i < r.length; j = i++) {
    const ax = L.lonToX(r[j][0], Z), ay = L.latToY(r[j][1], Z), bx = L.lonToX(r[i][0], Z), by = L.latToY(r[i][1], Z);
    const n = Math.max(1, Math.ceil(Math.hypot(bx - ax, by - ay) * 16));
    for (let k = 0; k <= n; k++) { const x = Math.floor(ax + (bx - ax) * k / n), y = Math.floor(ay + (by - ay) * k / n); const key = x + '/' + y; if (!set.has(key)) set.set(key, { x, y, edge: true, w: w.name }); }
  }
  // interior: tile centres
  for (let y = Math.floor(y0); y <= Math.floor(y1); y++) for (let x = Math.floor(x0); x <= Math.floor(x1); x++) {
    const key = x + '/' + y; if (set.has(key)) continue;
    if (inPoly(poly, L.xToLon(x + 0.5, Z), L.yToLat(y + 0.5, Z))) set.set(key, { x, y, edge: false, w: w.name });
  }
  if (x0 < bb[0]) bb[0] = x0; if (y0 < bb[1]) bb[1] = y0; if (x1 > bb[2]) bb[2] = x1; if (y1 > bb[3]) bb[3] = y1;
}
const tiles = [...set.values()].sort((a, b) => a.y - b.y || a.x - b.x);
const x0 = Math.floor(bb[0]), y0 = Math.floor(bb[1]), x1 = Math.floor(bb[2]), y1 = Math.floor(bb[3]);
console.log('z15 tiles', tiles.length, 'edge', tiles.filter(t => t.edge).length, 'bbox x', x0, x1, 'y', y0, y1, 'cols', x1 - x0 + 1, 'rows', y1 - y0 + 1);
console.log('lon', L.xToLon(x0, Z).toFixed(4), L.xToLon(x1 + 1, Z).toFixed(4), 'lat', L.yToLat(y1 + 1, Z).toFixed(4), L.yToLat(y0, Z).toFixed(4));
const z14 = new Set(tiles.map(t => (t.x >> 1) + '/' + (t.y >> 1)));
console.log('z14 parents', z14.size);
fs.mkdirSync(L.ROOT + '/out', { recursive: true });
fs.writeFileSync(L.ROOT + '/out/tokyo_z15.json', JSON.stringify({ z: Z, x0, y0, x1, y1, tiles: tiles.map(t => [t.x, t.y, t.edge ? 1 : 0]) }));
