const L = require('./lib.cjs');
const pts = [['東京駅', 35.6812, 139.7671], ['渋谷', 35.6590, 139.7006], ['新宿', 35.6905, 139.7005], ['御茶ノ水', 35.7000, 139.7650], ['高尾山', 35.6251, 139.2437], ['奥多摩駅', 35.8092, 139.0968], ['雲取山', 35.8555, 138.9439], ['立川', 35.6985, 139.4137], ['お台場', 35.6300, 139.7750], ['二子玉川', 35.6115, 139.6265], ['葛西', 35.6640, 139.8730], ['町田', 35.5420, 139.4455], ['青梅', 35.7905, 139.2580], ['檜原', 35.7270, 139.1490]];
(async () => {
  for (const [name, lat, lon] of pts) {
    const out = [];
    for (const z of [15, 16, 17]) {
      const x = Math.floor(L.lonToX(lon, z)), y = Math.floor(L.latToY(lat, z));
      const t = await L.demTile('dem1a_png', z, x, y);
      if (!t) { out.push('z' + z + ':404'); continue; }
      let nn = 0; for (const v of t) if (Number.isNaN(v)) nn++;
      out.push('z' + z + ':ok nodata ' + (nn / 655.36).toFixed(1) + '%');
    }
    console.log(name, out.join('  '));
  }
})();
