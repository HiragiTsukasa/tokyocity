// Pictures of the DEM around a place: hillshade + height tint, void pixels blue, cell grid; and |n-lattice - DEM| error maps.
// node demview.cjs <name> <lat> <lon> [cells half-width=3] [scale=3]
const M = require('/tmp/claude-0/s/543019230490/scratchpad/terrain/tools/mosaic.cjs');
const L = require('/tmp/claude-0/s/543019230490/scratchpad/terrain/tools/lib.cjs');
const { writePNG } = require('/tmp/claude-0/s/543019230490/scratchpad/terrain/tools/png_write.cjs');
const fs = require('fs');
const [name, lat, lon, hw = 3, SC = 3] = process.argv.slice(2).map((v, i) => i ? +v : v);
(async () => {
  const gx = L.lonToX(lon, 15) * 256, gy = L.latToY(lat, 15) * 256, mpp = L.mpp(lat, 15);
  const c0 = Math.floor(gx / 64) - hw, r0 = Math.floor(gy / 64) - hw, NC = hw * 2 + 1;
  const I0 = c0 * 64 - 2, J0 = r0 * 64 - 2, W = NC * 64 + 4, H = NC * 64 + 4;
  const P = new Float32Array(W * H), F = new Uint8Array(W * H);
  for (let ty = J0 >> 8; ty <= (J0 + H - 1) >> 8; ty++) for (let tx = I0 >> 8; tx <= (I0 + W - 1) >> 8; tx++) {
    const t = await M.tile(tx, ty);
    for (let j = Math.max(J0, ty << 8); j < Math.min(J0 + H, (ty + 1) << 8); j++) for (let i = Math.max(I0, tx << 8); i < Math.min(I0 + W, (tx + 1) << 8); i++) { P[(j - J0) * W + i - I0] = t.h[(j & 255) * 256 + (i & 255)]; F[(j - J0) * W + i - I0] = t.flags[(j & 255) * 256 + (i & 255)]; }
  }
  let lo = Infinity, hi = -Infinity; for (let k = 0; k < P.length; k++) { if (P[k] < lo) lo = P[k]; if (P[k] > hi) hi = P[k]; }
  const w = NC * 64, img = new Uint8Array(w * SC * w * SC * 3);
  const put = (x, y, r, g, b) => { for (let a = 0; a < SC; a++) for (let c = 0; c < SC; c++) { const o = ((y * SC + a) * w * SC + x * SC + c) * 3; img[o] = r; img[o + 1] = g; img[o + 2] = b; } };
  for (let j = 0; j < w; j++) for (let i = 0; i < w; i++) {
    const a = (j + 2) * W + i + 2, gxh = (P[a + 1] - P[a - 1]) / (2 * mpp), gzh = (P[a + W] - P[a - W]) / (2 * mpp);
    // light from NW, exaggeration 4
    const ex = 4, nx = -gxh * ex, nz = -gzh * ex, ny = 1, l = Math.hypot(nx, ny, nz), sh = Math.max(0, (nx * -0.6 + ny * 0.65 + nz * -0.45) / l);
    const t = (P[a] - lo) / Math.max(1e-6, hi - lo);
    let r = 90 + 150 * t, g = 150 + 60 * t - 60 * t * t, b = 90 + 40 * t;
    const k = 0.35 + 0.95 * sh; r = Math.min(255, r * k); g = Math.min(255, g * k); b = Math.min(255, b * k);
    if (F[a] & 128) { r = r * 0.4; g = g * 0.5; b = Math.min(255, b * 0.5 + 120); }
    if (i % 64 === 0 || j % 64 === 0) { r *= 0.6; g *= 0.6; b *= 0.6; }
    put(i, j, r, g, b);
  }
  fs.writeFileSync(`../out/dem_${name}.png`, writePNG(w * SC, w * SC, img));
  // error maps for n = 8, 16, 32 against the n=64 lattice (at pixel centres)
  for (const n of [8, 16, 32]) {
    const s = 64 / n, im2 = new Uint8Array(w * SC * w * SC * 3);
    const node = (I, J) => { const a = (J + 1) * W + I + 1; return 0.25 * (P[a] + P[a + 1] + P[a + W] + P[a + W + 1]); };   // corner (I,J) of block pixel grid
    const lat_ = (I, J, st) => { const qi = Math.floor(I / st) * st, qj = Math.floor(J / st) * st, fu = (I + 0.5 - qi) / st, fv = (J + 0.5 - qj) / st;
      const h00 = node(qi, qj), h10 = node(qi + st, qj), h01 = node(qi, qj + st), h11 = node(qi + st, qj + st);
      return fu >= fv ? h00 + fu * (h10 - h00) + fv * (h11 - h10) : h00 + fv * (h01 - h00) + fu * (h11 - h01); };
    for (let j = 0; j < w; j++) for (let i = 0; i < w; i++) {
      const e = lat_(i, j, s) - lat_(i, j, 1);
      const m = Math.min(1, Math.abs(e) / 1.0);        // full colour at 1 m
      let r = 255, g = 255, b = 255; if (e > 0) { g = 255 * (1 - m); b = 255 * (1 - m); } else { r = 255 * (1 - m); g = 255 * (1 - m * 0.6); }
      if (i % 64 === 0 || j % 64 === 0) { r *= 0.7; g *= 0.7; b *= 0.7; }
      const o0 = i, o1 = j; for (let a = 0; a < SC; a++) for (let c = 0; c < SC; c++) { const o = ((o1 * SC + a) * w * SC + o0 * SC + c) * 3; im2[o] = r; im2[o + 1] = g; im2[o + 2] = b; }
    }
    fs.writeFileSync(`../out/err${n}_${name}.png`, writePNG(w * SC, w * SC, im2));
  }
  console.log(name, 'window', NC, 'cells', 'range', lo.toFixed(1), hi.toFixed(1));
})();
