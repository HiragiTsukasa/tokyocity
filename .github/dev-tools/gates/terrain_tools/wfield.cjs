// Is the void-fill field of the game's DEM a usable water-level field?  Fill values inside OSM water vs the levels measured before.
const fs = require('fs'), L = require('./lib.cjs'), O = require('./ofm.cjs'), M = require('./mosaic.cjs'), { Frame } = require('./raster.cjs');
const SITES = [['神田川 御茶ノ水', 35.70030, 139.76500, 150, -0.40], ['日本橋川', 35.68410, 139.77450, 150, -0.46], ['隅田川 吾妻橋', 35.71000, 139.79850, 250, -0.2], ['千鳥ヶ淵', 35.69000, 139.74580, 220, 16.3],
  ['牛ヶ淵(+日本橋川)', 35.69380, 139.75150, 150, 3.8], ['桜田濠', 35.67900, 139.75050, 220, 4.0], ['日比谷濠', 35.67650, 139.75950, 180, 1.0], ['外濠 市ヶ谷', 35.69200, 139.73550, 200, 4.8],
  ['多摩川 二子玉川', 35.60850, 139.62600, 350, 4.9], ['石神井川 王子', 35.75270, 139.73300, 150, 4.8], ['お台場', 35.62980, 139.77450, 300, -0.55], ['不忍池', 35.71200, 139.77050, 250, 4.28],
  ['奥多摩湖', 35.78950, 139.04700, 350, 520.8], ['多摩湖', 35.76300, 139.42000, 350, 97.4], ['小名木川 東', 35.68450, 139.82700, 150, -2.1], ['荒川 平井大橋', 35.70500, 139.85100, 400, -0.35]];
const pct = (a, p) => { if (!a.length) return NaN; const s = Float64Array.from(a).sort(), k = (s.length - 1) * p, i = Math.floor(k); return s[i] + (s[Math.min(s.length - 1, i + 1)] - s[i]) * (k - i); };
(async () => {
  console.log('site | truth | void px in OSM water: n, fill p05/p50/p95 | shore px (valid, 8-adjacent to void, within 8 m of water): n, min/p05/p10/p25 | fill-truth p50');
  for (const [name, lat, lon, half, truth] of SITES) {
    const F = new Frame(lon, lat, half, 1), n = F.n, pad = (half + 30) / F.mLon, padLat = (half + 30) / F.mLat;
    const feats = await O.layerFeatures('water', lon - pad, lat - padLat, lon + pad, lat + padLat); const mask = new Uint8Array(n * n);
    for (const f of feats) { if (f.type !== 3 || f.props.brunnel === 'tunnel') continue; const gs = f.geom.filter(g => g.length >= 6); let cur = [];
      const flush = () => { if (cur.length) { const tmp = new Uint8Array(n * n); F.fill(tmp, cur, 1); for (let i = 0; i < tmp.length; i++) if (tmp[i]) mask[i] = 1; } cur = []; };
      for (const g of gs) { let a = 0; for (let i = 0, j = g.length - 2; i < g.length; j = i, i += 2) a += g[j] * g[i + 1] - g[i] * g[j + 1]; if (a > 0) flush(); cur.push(O.ringLL(g, f.tx, f.ty, f.ext).map(p => F.toXY(p[0], p[1]))); } flush(); }
    const inMask = (x, y, r) => { const i = F.idx(x), j = F.idx(y); for (let dj = -r; dj <= r; dj += Math.max(1, r)) for (let di = -r; di <= r; di += Math.max(1, r)) { const ii = i + di, jj = j + dj; if (ii >= 0 && jj >= 0 && ii < n && jj < n && mask[jj * n + ii]) return true; } return false; };
    const [lo0, la0] = F.toLL(-half, half), [lo1, la1] = F.toLL(half, -half);
    const i0 = Math.floor(L.lonToX(lo0, 15) * 256), i1 = Math.floor(L.lonToX(lo1, 15) * 256), j0 = Math.floor(L.latToY(la1, 15) * 256), j1 = Math.floor(L.latToY(la0, 15) * 256);
    const fill = [], shore = [];
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      const [h, v] = await M.px(i, j); const [x, y] = F.toXY(L.xToLon((i + 0.5) / 256, 15), L.yToLat((j + 0.5) / 256, 15));
      if (v) { if (inMask(x, y, 0)) fill.push(h); continue; }
      if (!inMask(x, y, 8)) continue;
      let adj = false; for (let dj = -1; dj <= 1 && !adj; dj++) for (let di = -1; di <= 1; di++) { if ((await M.px(i + di, j + dj))[1]) { adj = true; break; } }
      if (adj) shore.push(h);
    }
    const f2 = v => (v === v ? v.toFixed(2) : 'n/a');
    console.log(`${name} | ${truth} | ${fill.length}: ${f2(pct(fill, 0.05))}/${f2(pct(fill, 0.5))}/${f2(pct(fill, 0.95))} | ${shore.length}: ${f2(pct(shore, 0))}/${f2(pct(shore, 0.05))}/${f2(pct(shore, 0.1))}/${f2(pct(shore, 0.25))} | ${f2(pct(fill, 0.5) - truth)}`);
  }
})();
