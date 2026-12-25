// Pixel-level source map of mainland Tokyo: which DEM source is the best one available for every z15 pixel.
// classes: 1 dem1a, 2 dem5a (1a missing), 3 dem5b, 4 only the 10 m dem, 0 nothing.  Writes out/covmap.png, out/cov.json
const fs = require('fs'), L = require('./lib.cjs'), { writePNG } = require('./png_write.cjs');
const T = JSON.parse(fs.readFileSync(L.ROOT + '/out/tokyo_z15.json', 'utf8'));
const wards = JSON.parse(fs.readFileSync('/home/user/tokyocity/data/wards.json', 'utf8'));
const Z = 15, X0 = T.x0, Y0 = T.y0, COLS = T.x1 - T.x0 + 1, ROWS = T.y1 - T.y0 + 1, SUB = 64;   // mask cells per tile side (4 px each)
const MW = COLS * SUB, MH = ROWS * SUB, mask = new Uint8Array(MW * MH);
// scanline fill of every ward polygon (even-odd per polygon incl. holes)
for (const w of wards) for (const poly of w.polys) {
  const E = [];
  for (const r of poly) for (let i = 0, j = r.length - 1; i < r.length; j = i++) E.push([(L.lonToX(r[j][0], Z) - X0) * SUB, (L.latToY(r[j][1], Z) - Y0) * SUB, (L.lonToX(r[i][0], Z) - X0) * SUB, (L.latToY(r[i][1], Z) - Y0) * SUB]);
  let y0 = 1e9, y1 = -1e9; for (const e of E) { y0 = Math.min(y0, e[1], e[3]); y1 = Math.max(y1, e[1], e[3]); }
  for (let my = Math.max(0, Math.floor(y0)); my <= Math.min(MH - 1, Math.ceil(y1)); my++) {
    const yc = my + 0.5, xs = [];
    for (const e of E) if ((e[1] > yc) !== (e[3] > yc)) xs.push(e[0] + (yc - e[1]) / (e[3] - e[1]) * (e[2] - e[0]));
    xs.sort((a, b) => a - b);
    for (let k = 0; k + 1 < xs.length; k += 2) for (let mx = Math.max(0, Math.ceil(xs[k] - 0.5)); mx <= Math.min(MW - 1, Math.floor(xs[k + 1] - 0.5)); mx++) mask[my * MW + mx] = 1;
  }
}
let maskN = 0; for (let i = 0; i < mask.length; i++) maskN += mask[i];
const cellKm2 = (() => { const lat = 35.69, m = L.mpp(lat, Z) * 4; return m * m / 1e6; })();
console.log('mask cells', maskN, '≈', (maskN * cellKm2).toFixed(0), 'km² (rough, at 35.69N scale)');
(async () => {
  const cls = new Uint8Array(MW * MH).fill(255);   // majority class per mask cell
  const tot = [0, 0, 0, 0, 0], totIn = [0, 0, 0, 0, 0], perTile = {};
  let n1aBetter = 0;
  for (const [x, y] of T.tiles) {
    const [a1, a5, b5, d10] = await Promise.all([L.demTile('dem1a_png', 15, x, y), L.demTile('dem5a_png', 15, x, y), L.demTile('dem5b_png', 15, x, y), L.demTile('dem_png', 14, x >> 1, y >> 1)]);
    const qx = (x & 1) * 128, qy = (y & 1) * 128, c = [0, 0, 0, 0, 0], cin = [0, 0, 0, 0, 0];
    let need5a = 0, need5b = 0, need10 = 0;
    for (let sy = 0; sy < SUB; sy++) for (let sx = 0; sx < SUB; sx++) {
      const mi = ((y - Y0) * SUB + sy) * MW + (x - X0) * SUB + sx, inside = mask[mi]; const k = [0, 0, 0, 0, 0];
      for (let py = sy * 4; py < sy * 4 + 4; py++) for (let px = sx * 4; px < sx * 4 + 4; px++) {
        const i = py * 256 + px; let v = 0;
        if (a1 && !Number.isNaN(a1[i])) v = 1; else if (a5 && !Number.isNaN(a5[i])) v = 2; else if (b5 && !Number.isNaN(b5[i])) v = 3;
        else if (d10 && !Number.isNaN(d10[(qy + (py >> 1)) * 256 + qx + (px >> 1)])) v = 4;
        k[v]++;
      }
      let best = 0; for (let v = 1; v < 5; v++) if (k[v] > k[best]) best = v;
      cls[mi] = best;
      for (let v = 0; v < 5; v++) { c[v] += k[v]; if (inside) cin[v] += k[v]; }
      if (inside) { need5a += k[2]; need5b += k[3]; need10 += k[4]; }
    }
    for (let v = 0; v < 5; v++) { tot[v] += c[v]; totIn[v] += cin[v]; }
    perTile[x + '/' + y] = { c, cin, has: [a1 ? 1 : 0, a5 ? 1 : 0, b5 ? 1 : 0, d10 ? 1 : 0] };
  }
  const sum = a => a.reduce((s, v) => s + v, 0), pct = (a) => a.map(v => (100 * v / sum(a)).toFixed(2) + '%');
  const names = ['none', 'dem1a', 'dem5a only', 'dem5b only', '10 m only'];
  console.log('ALL pixels of the', T.tiles.length, 'tiles :', names.map((n, i) => n + ' ' + pct(tot)[i]).join(' | '));
  console.log('INSIDE municipalities       :', names.map((n, i) => n + ' ' + pct(totIn)[i]).join(' | '));
  const pxKm2 = (L.mpp(35.69, Z) ** 2) / 1e6;
  console.log('inside km² (approx):', names.map((n, i) => n + ' ' + (totIn[i] * pxKm2).toFixed(1)).join(' | '), 'total', (sum(totIn) * pxKm2).toFixed(0));
  fs.writeFileSync(L.ROOT + '/out/cov.json', JSON.stringify({ X0, Y0, COLS, ROWS, perTile, tot, totIn }));
  // picture: 16 px per tile (mask cell 64 -> 4:1)
  const PX = 16, W = COLS * PX, H = ROWS * PX, rgb = new Uint8Array(W * H * 3);
  const COL = [[10, 20, 60], [150, 205, 150], [60, 110, 230], [170, 60, 200], [235, 60, 50]];
  for (let py = 0; py < H; py++) for (let px = 0; px < W; px++) {
    const k = [0, 0, 0, 0, 0, 0]; let ins = 0;
    for (let j = 0; j < 4; j++) for (let i = 0; i < 4; i++) { const mi = (py * 4 + j) * MW + px * 4 + i, v = cls[mi]; k[v === 255 ? 5 : v]++; ins += mask[mi]; }
    // minority classes win so that thin features stay visible: 10 m only > 5b > 5a-only > none > 1a
    let v = k[4] ? 4 : k[3] ? 3 : k[2] >= 2 ? 2 : k[0] >= 8 ? 0 : k[1] ? 1 : k[5] === 16 ? 5 : (k[2] ? 2 : 0);
    let c = v === 5 ? [70, 70, 70] : COL[v].slice();
    if (v !== 5 && ins < 8) c = c.map(q => Math.round(q * 0.45 + 40));   // outside the municipalities: dimmed
    rgb[(py * W + px) * 3] = c[0]; rgb[(py * W + px) * 3 + 1] = c[1]; rgb[(py * W + px) * 3 + 2] = c[2];
  }
  // ward outlines
  for (const w of wards) for (const poly of w.polys) for (const r of poly) for (let i = 0, j = r.length - 1; i < r.length; j = i++) {
    const ax = (L.lonToX(r[j][0], Z) - X0) * PX, ay = (L.latToY(r[j][1], Z) - Y0) * PX, bx = (L.lonToX(r[i][0], Z) - X0) * PX, by = (L.latToY(r[i][1], Z) - Y0) * PX, n = Math.ceil(Math.hypot(bx - ax, by - ay) * 1.5) + 1;
    for (let k = 0; k <= n; k++) { const x = Math.round(ax + (bx - ax) * k / n), y = Math.round(ay + (by - ay) * k / n); if (x >= 0 && y >= 0 && x < W && y < H) { rgb[(y * W + x) * 3] = 255; rgb[(y * W + x) * 3 + 1] = 255; rgb[(y * W + x) * 3 + 2] = 255; } }
  }
  fs.writeFileSync(L.ROOT + '/out/covmap.png', writePNG(W, H, rgb));
  console.log('wrote covmap.png', W, H);
})();
