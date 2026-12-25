// n map for a rule around a place, drawn on the hillshade.  node nmap.cjs <name> <lat> <lon> <half cells> <T8> <T16> <T32> [pct=p95]
const { win, cellStats, L } = require('./latlib.cjs');
const { writePNG } = require('/tmp/claude-0/s/543019230490/scratchpad/terrain/tools/png_write.cjs');
const fs = require('fs');
const a = process.argv.slice(2), name = a[0], lat = +a[1], lon = +a[2], hw = +a[3], T = { 8: +a[4], 16: +a[5], 32: +a[6] }, pc = a[7] || 'p95', SC = 2;
(async () => {
  const gx = L.lonToX(lon, 15) * 256, gy = L.latToY(lat, 15) * 256, mpp = L.mpp(lat, 15);
  const c0 = Math.floor(gx / 64) - hw, r0 = Math.floor(gy / 64) - hw, NC = hw * 2 + 1, MG = 8;
  const Wd = await win(c0 * 64 - MG, r0 * 64 - MG, NC * 64 + 2 * MG, NC * 64 + 2 * MG); Wd.mpp = mpp;
  const P = Wd.P, W = Wd.w, w = NC * 64, img = new Uint8Array(w * SC * w * SC * 3);
  let lo = Infinity, hi = -Infinity; for (let k = 0; k < P.length; k++) { if (P[k] < lo) lo = P[k]; if (P[k] > hi) hi = P[k]; }
  const ns = [], hist = { 8: 0, 16: 0, 32: 0, 64: 0 }; let txt = '';
  for (let r = 0; r < NC; r++) { let line = '', l2 = ''; for (let c = 0; c < NC; c++) { const st = cellStats(Wd, MG + c * 64, MG + r * 64); const n = [8, 16, 32].find((q) => st[q][pc] <= T[q]) || 64; ns.push(n); hist[n]++; line += String(n).padStart(3) + ' '; l2 += `${st[8][pc].toFixed(2)}/${st[16][pc].toFixed(2)}/${st[32][pc].toFixed(2)}/${st[64][pc].toFixed(2)} s${(st.slope50 * 100).toFixed(0)}  `; } txt += line + '   ' + l2 + '\n'; }
  const COL = { 8: [255, 255, 255], 16: [255, 230, 60], 32: [255, 130, 30], 64: [230, 30, 30] };
  for (let j = 0; j < w; j++) for (let i = 0; i < w; i++) {
    const q = (j + MG) * W + i + MG, gxh = (P[q + 1] - P[q - 1]) / (2 * mpp), gzh = (P[q + W] - P[q - W]) / (2 * mpp);
    const ex = 4, nx = -gxh * ex, nz = -gzh * ex, l = Math.hypot(nx, 1, nz), sh = Math.max(0, (nx * -0.6 + 0.65 + nz * -0.45) / l);
    const t = (P[q] - lo) / Math.max(1e-6, hi - lo); let rr = 90 + 150 * t, g = 150 + 60 * t - 60 * t * t, b = 90 + 40 * t; const k = 0.35 + 0.95 * sh; rr = Math.min(255, rr * k); g = Math.min(255, g * k); b = Math.min(255, b * k);
    if (Wd.F[q]) { rr *= 0.4; g *= 0.5; b = Math.min(255, b * 0.5 + 120); }
    const n = ns[Math.floor(j / 64) * NC + Math.floor(i / 64)], cc = COL[n], li = i % 64, lj = j % 64;
    if (li < 3 || lj < 3 || li > 60 || lj > 60) { rr = cc[0]; g = cc[1]; b = cc[2]; }
    const st = 64 / n; if (n < 64 && (li % st === 0 || lj % st === 0)) { rr = rr * 0.75 + cc[0] * 0.25; g = g * 0.75 + cc[1] * 0.25; b = b * 0.75 + cc[2] * 0.25; }
    for (let u = 0; u < SC; u++) for (let v = 0; v < SC; v++) { const o = ((j * SC + u) * w * SC + i * SC + v) * 3; img[o] = rr; img[o + 1] = g; img[o + 2] = b; }
  }
  fs.writeFileSync(`../out/nmap_${name}.png`, writePNG(w * SC, w * SC, img));
  const tot = NC * NC; console.log(`== ${name}  T8 ${T[8]} T16 ${T[16]} T32 ${T[32]} ${pc}   n8 ${hist[8]}  n16 ${hist[16]}  n32 ${hist[32]}  n64 ${hist[64]}   tris/cell ${((hist[8] * 128 + hist[16] * 512 + hist[32] * 2048 + hist[64] * 8192) / tot).toFixed(0)}`);
  if (process.env.V) console.log(txt);
})();
