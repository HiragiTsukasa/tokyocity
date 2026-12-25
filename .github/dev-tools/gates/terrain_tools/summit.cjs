// local maximum / minimum search around a point: confirms summit heights independent of my hand-typed coordinates
const L = require('./lib.cjs');
const pts = [['高尾山頂', 35.62510, 139.24365, 599.3, 200], ['雲取山頂', 35.85555, 138.94390, 2017.1, 300], ['箱根山(戸山公園)', 35.70435, 139.71345, 44.6, 400],
  ['愛宕山', 35.66480, 139.74850, 25.7, 150], ['飛鳥山', 35.75095, 139.73870, 25.4, 250], ['御岳山', 35.78250, 139.14960, 929, 300], ['大岳山', 35.76530, 139.13050, 1266.4, 300],
  ['陣馬山', 35.65230, 139.16650, 854.8, 300], ['景信山', 35.64300, 139.19850, 727.3, 300], ['三頭山', 35.73920, 139.01250, 1531, 500], ['川苔山', 35.84630, 139.10380, 1363.2, 300]];
(async () => {
  for (const [name, lat, lon, exp, rad] of pts) {
    const res = {};
    for (const [layer, z] of [['dem5a_png', 15], ['dem_png', 14]]) {
      const m = L.mpp(lat, z), r = Math.ceil(rad / m), gx = Math.round(L.lonToX(lon, z) * 256 - 0.5), gy = Math.round(L.latToY(lat, z) * 256 - 0.5);
      let best = -1e9, bx = 0, by = 0, nn = 0;
      for (let j = -r; j <= r; j++) for (let i = -r; i <= r; i++) { const h = await L.px(layer, z, gx + i, gy + j); if (Number.isNaN(h)) { nn++; continue; } if (h > best) { best = h; bx = gx + i; by = gy + j; } }
      res[layer] = { max: best, lat: L.yToLat((by + 0.5) / 256, z).toFixed(5), lon: L.xToLon((bx + 0.5) / 256, z).toFixed(5), nodata: nn };
    }
    console.log(name, 'expected', exp, '| dem5a max', L.f2(res.dem5a_png.max), '@', res.dem5a_png.lat, res.dem5a_png.lon, 'nodata', res.dem5a_png.nodata, '| dem10 max', L.f2(res.dem_png.max), '@', res.dem_png.lat, res.dem_png.lon);
  }
  console.log(L.net());
})();
