// Bake data/dem.json: which GSI elevation layers to fetch for every z15 tile of mainland Tokyo (+ one ring), and the
// GSIGEO2011 geoid grid (to turn PLATEAU ellipsoidal heights into elevations).
const fs = require('fs'), L = require('./lib.cjs');
const N = JSON.parse(fs.readFileSync(L.ROOT + '/out/need5a.json', 'utf8'));
const S = JSON.parse(fs.readFileSync(L.ROOT + '/out/survey.json', 'utf8')), R = JSON.parse(fs.readFileSync(L.ROOT + '/out/survey_ring.json', 'utf8'));
const G = JSON.parse(fs.readFileSync(L.ROOT + '/out/geoid2011_grid.json', 'utf8'));
const z14 = Object.assign({}, S.z14, R.z14);
// tiles whose voids are land the laser models miss (10 m model far above the void fill): merge the 10 m model there
const LANDGAP = new Set((fs.existsSync(L.ROOT + '/out/voidcheck.json') ? JSON.parse(fs.readFileSync(L.ROOT + '/out/voidcheck.json', 'utf8')) : []).filter(r => r.hi >= 200 && r.hi / r.voids >= 0.8).map(r => r.k));
const CORE = 4;   // dem5a / dem5b are worth a request when they add at least this many "core" pixels (3x3 blocks) to the better layer
(async () => {
  let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
  for (const k of Object.keys(N)) { const [x, y] = k.split('/').map(Number); if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
  const w = x1 - x0 + 1, h = y1 - y0 + 1;
  const LAY = ['dem1a_png', 'dem5a_png', 'dem5b_png', 'dem_png'];   // legend layer ids (index 3 = 10 m, z14 parent)
  const states = new Map(), rows = [], count = {};
  for (let y = y0; y <= y1; y++) {
    let row = '';
    for (let x = x0; x <= x1; x++) {
      const r = N[x + '/' + y];
      if (!r) { row += '-'; continue; }                              // not surveyed
      const p = z14[(x >> 1) + '/' + (y >> 1)]; let e10 = 0;
      if (p) { // does the 10 m parent hold land in this quadrant?
        const d = await L.demTile('dem_png', 14, x >> 1, y >> 1), qx = (x & 1) * 128, qy = (y & 1) * 128; let c = 0;
        for (let j = 0; j < 128; j++) for (let i = 0; i < 128; i++) if (!Number.isNaN(d[(qy + j) * 256 + qx + i])) c++;
        e10 = c >= 16 ? 1 : 0;
      }
      let use = [], fb = [];
      if (r.has1) { use.push(0); if (r.has5 && r.core5 >= CORE) use.push(1); else if (r.has5) fb.push(1); if (r.hasB && r.coreB >= CORE) use.push(2); }
      else if (r.has5) { use.push(1); if (r.hasB && r.coreB >= CORE) use.push(2); }
      else if (r.hasB) use.push(2);
      else if (e10) use.push(3);                                     // land without any laser / photogrammetric 5 m data
      if (LANDGAP.has(x + '/' + y) && e10 && !use.includes(3)) use.push(3);
      if (e10 && !use.includes(3)) fb.push(3);
      const key = use.join('') + '|' + fb.join('');
      if (!states.has(key)) states.set(key, { use, fb, n: 0 });
      states.get(key).n++; row += '\u0000' + key + '\u0001';
    }
    rows.push(row);
  }
  // letters by frequency
  const sorted = [...states.entries()].sort((a, b) => b[1].n - a[1].n), letters = 'abcdefghijklmnopqrstuvwxyz', codes = {};
  let li = 0; sorted.forEach(([key, s]) => { s.letter = key === '|' ? '0' : letters[li++]; });
  for (const [key, s] of sorted) codes[s.letter] = [s.use.map(i => LAY[i]), s.fb.map(i => LAY[i])];
  const tiles = rows.map(r => r.replace(/\u0000([^\u0001]*)\u0001/g, (m, key) => states.get(key).letter));
  for (const [key, s] of sorted) console.log(s.letter, 'use', JSON.stringify(s.use.map(i => LAY[i])), 'fallback', JSON.stringify(s.fb.map(i => LAY[i])), s.n);
  const out = {
    v: 1,
    source: '国土地理院 標高タイル（基盤地図情報数値標高モデル）',
    attribution: '地理院タイル',
    link: 'https://maps.gsi.go.jp/development/ichiran.html',
    datum: '標高 (T.P. 東京湾平均海面)',
    url: 'https://cyberjapandata.gsi.go.jp/xyz/{layer}/{z}/{x}/{y}.png',
    layers: { dem1a_png: { z: 15, mesh: 1 }, dem5a_png: { z: 15, mesh: 5 }, dem5b_png: { z: 15, mesh: 5 }, dem_png: { z: 14, mesh: 10 } },
    z: 15, x0, y0, w, h,
    codes,          // letter -> [layers to fetch and merge (best first), layers to fall back to when one of them fails]; '0' = no data (sea), '-' = not surveyed
    tiles,          // h strings of w letters, row y0 first (north), column x0 first (west)
    outside: [['dem5a_png', 'dem_png'], []],   // tiles that were not surveyed: try these, a 404 just means "no such tile"
    geoid: { model: 'GSIGEO2011 (日本のジオイド2011)', lon0: G.lon0, lat0: G.lat0, dlon: G.dlon, dlat: G.dlat, nx: G.nx, ny: G.ny, cm: G.v.map(v => Math.round(v * 100)) },
  };
  let s = JSON.stringify(out);
  // one tile row per line keeps the file readable and diff-friendly
  s = s.replace('"tiles":[', '"tiles":[\n').replace(/","(?=[a-z0\-]{20,})/g, '",\n"').replace('],"outside"', '\n],"outside"');
  fs.writeFileSync('/home/user/tokyocity/data/dem.json', s + '\n');
  console.log('wrote data/dem.json', s.length, 'bytes; grid', w, 'x', h, 'x0', x0, 'y0', y0);
  JSON.parse(fs.readFileSync('/home/user/tokyocity/data/dem.json', 'utf8'));
})();
