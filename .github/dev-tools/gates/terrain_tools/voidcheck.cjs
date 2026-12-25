// (1) Node check of the worker's own PNG decode (pure-JS inflate + unfilter) against lib.cjs/zlib on every cached tile used.
// (2) Are there LAND areas no laser layer covers?  Voids after merging the index's `use` layers vs the 10 m model.
const fs = require('fs'), L = require('./lib.cjs'), W = require('./wk.cjs');
const D = JSON.parse(fs.readFileSync('/home/user/tokyocity/data/dem.json', 'utf8'));
(async () => {
  let nTiles = 0, nPng = 0, bad = 0, tDec = 0, bytes = 0; const rows = []; const hist = { lt_m25: 0, m25_m5: 0, m5_0: 0, p0_2: 0, p2_5: 0, p5_10: 0, p10_25: 0, gt25: 0 }; let voidsTot = 0, voids10 = 0;
  for (let j = 0; j < D.h; j++) for (let i = 0; i < D.w; i++) {
    const c = D.tiles[j][i]; if (c === '-' || c === '0') continue;
    const x = D.x0 + i, y = D.y0 + j, use = D.codes[c][0]; let h = null;
    for (const layer of use) {
      const z = D.layers[layer].z; if (z !== 15) continue;
      const buf = await L.gsiTile(layer, 15, x, y); if (!buf) { rows.push({ k: x + '/' + y, err: 'index says ' + layer + ' exists but cache has none' }); continue; }
      const t0 = performance.now(); const hd = W.parsePng(new Uint8Array(buf)); const raw = W.inflateZlib(hd.idat, hd.h * (hd.w * hd.ch + 1)); const img = W.toRgb(hd, W.unfilter(raw, hd.w, hd.h, hd.ch)); tDec += performance.now() - t0; nPng++; bytes += buf.length;
      const ref = L.pngDecode(buf); let same = ref.rgb.length === img.rgb.length; for (let q = 0; same && q < ref.rgb.length; q++) if (ref.rgb[q] !== img.rgb[q]) same = false; if (!same) bad++;
      const hh = W.rgbToHeights(img);
      if (!h) h = hh; else for (let q = 0; q < 65536; q++) if (h[q] !== h[q]) h[q] = hh[q];
    }
    if (!h) continue; nTiles++;
    const vm = new Uint8Array(65536); let nv = 0; for (let q = 0; q < 65536; q++) if (h[q] !== h[q]) { vm[q] = 1; nv++; }
    if (!nv) continue; voidsTot += nv;
    const flags = new Uint8Array(65536); W.fillVoids(h, flags);
    const p = await L.demTile('dem_png', 14, x >> 1, y >> 1); if (!p) continue;
    const up = W.upsample(p, 1, x & 1, y & 1); let hi = 0, lo = 0, n10 = 0, maxd = -1e9;
    for (let q = 0; q < 65536; q++) { if (!vm[q] || up[q] !== up[q]) continue; n10++; const d = up[q] - h[q]; if (d > maxd) maxd = d;
      if (d < -25) { hist.lt_m25++; lo++; } else if (d < -5) hist.m25_m5++; else if (d < 0) hist.m5_0++; else if (d < 2) hist.p0_2++; else if (d < 5) hist.p2_5++; else if (d < 10) hist.p5_10++; else if (d < 25) hist.p10_25++; else { hist.gt25++; hi++; } }
    voids10 += n10;
    if (hi + lo > 20) rows.push({ k: x + '/' + y, code: c, voids: nv, hi, lo, maxd: +maxd.toFixed(1) });
  }
  console.log('tiles', nTiles, 'PNG decoded with the worker code', nPng, 'mismatch vs zlib reference', bad, 'mean decode ms (Node)', (tDec / nPng).toFixed(2), 'MB', (bytes / 1e6).toFixed(1));
  console.log('void px total', voidsTot, 'with a 10 m value', voids10, 'hist of (10 m - fill):', JSON.stringify(hist));
  rows.sort((a, b) => (b.hi || 0) + (b.lo || 0) - (a.hi || 0) - (a.lo || 0));
  console.log('tiles with > 20 void px where |10 m - fill| > 25 m:', rows.length); for (const r of rows.slice(0, 40)) console.log(JSON.stringify(r));
  fs.writeFileSync(L.ROOT + '/out/voidcheck.json', JSON.stringify(rows));
})();
