// Prototype of the per-cell lattice resolution choice. Prints error statistics of n = 8/16/32/64 lattices against the z15 DEM
// and the n histogram for candidate rules.   node nproto.cjs [radius m]
const M = require('/tmp/claude-0/s/543019230490/scratchpad/terrain/tools/mosaic.cjs');
const L = require('/tmp/claude-0/s/543019230490/scratchpad/terrain/tools/lib.cjs');
const PL = { '東京駅': [35.68140, 139.76555], '銀座': [35.6717, 139.7650], '世田谷': [35.6465, 139.6530], '渋谷': [35.6595, 139.7005], '御茶ノ水': [35.70030, 139.76530],
  '多摩センター': [35.62470, 139.42350], '高尾山口': [35.63230, 139.26990], '奥多摩': [35.8093, 139.0967], '神楽坂': [35.70130, 139.74080], '九段': [35.69520, 139.74770], '目白台': [35.71330, 139.72330], '新宿': [35.6896, 139.7006], '八王子': [35.6557, 139.3390] };
const R = +(process.argv[2] || 650);
async function win(I0, J0, w, h) {          // pixel window (global z15 px), Float32
  const out = new Float32Array(w * h), fl = new Uint8Array(w * h);
  for (let ty = J0 >> 8; ty <= (J0 + h - 1) >> 8; ty++) for (let tx = I0 >> 8; tx <= (I0 + w - 1) >> 8; tx++) {
    const t = await M.tile(tx, ty);
    const a0 = Math.max(I0, tx << 8), a1 = Math.min(I0 + w, (tx + 1) << 8), b0 = Math.max(J0, ty << 8), b1 = Math.min(J0 + h, (ty + 1) << 8);
    for (let j = b0; j < b1; j++) for (let i = a0; i < a1; i++) { out[(j - J0) * w + (i - I0)] = t.h[(j & 255) * 256 + (i & 255)]; fl[(j - J0) * w + (i - I0)] = t.flags[(j & 255) * 256 + (i & 255)]; }
  }
  return { out, fl };
}
function cellStats(P, W, ci, cj) {          // P: pixel window with 1 px margin around the cell block; cell origin at pixel (ci, cj) in window coords
  // node heights at pixel corners (65 x 65)
  const N = new Float32Array(65 * 65);
  for (let j = 0; j <= 64; j++) for (let i = 0; i <= 64; i++) { const a = (cj + j - 1) * W + ci + i - 1; N[j * 65 + i] = 0.25 * (P[a] + P[a + 1] + P[a + W] + P[a + W + 1]); }
  // local slope per pixel (central differences of the pixel grid, m/m), px size
  const res = {};
  for (const n of [8, 16, 32, 64]) {
    const s = 64 / n; const errs = new Float32Array(4096); let k = 0, sum2 = 0, mx = 0;
    for (let j = 0; j < 64; j++) for (let i = 0; i < 64; i++) {
      const qi = Math.floor(i / s), qj = Math.floor(j / s), fu = (i + 0.5 - qi * s) / s, fv = (j + 0.5 - qj * s) / s;
      const h00 = N[qj * s * 65 + qi * s], h10 = N[qj * s * 65 + (qi + 1) * s], h01 = N[(qj + 1) * s * 65 + qi * s], h11 = N[(qj + 1) * s * 65 + (qi + 1) * s];
      const h = fu >= fv ? h00 + fu * (h10 - h00) + fv * (h11 - h10) : h00 + fv * (h01 - h00) + fu * (h11 - h01);
      const e = Math.abs(h - P[(cj + j) * W + ci + i]); errs[k++] = e; sum2 += e * e; if (e > mx) mx = e;
    }
    res[n] = { errs, rms: Math.sqrt(sum2 / 4096), max: mx };
  }
  const slope = new Float32Array(4096); let sm = 0;
  for (let j = 0; j < 64; j++) for (let i = 0; i < 64; i++) { const a = (cj + j) * W + ci + i; const gx = (P[a + 1] - P[a - 1]) / 2, gz = (P[a + W] - P[a - W]) / 2; slope[j * 64 + i] = Math.hypot(gx, gz); sm += slope[j * 64 + i]; }
  res.slope = slope; res.meanSlope = sm / 4096; let lo = Infinity, hi = -Infinity; for (let j = 0; j < 64; j++) for (let i = 0; i < 64; i++) { const v = P[(cj + j) * W + ci + i]; if (v < lo) lo = v; if (v > hi) hi = v; } res.relief = hi - lo;
  return res;
}
const pct = (arr, p) => { const a = Float32Array.from(arr).sort(); return a[Math.min(a.length - 1, Math.floor(a.length * p))]; };
// candidate rules: return n
const RULES = {
  'max<=0.15': (st) => [8, 16, 32, 64].find((n) => st[n].max <= 0.15) || 64,
  'rms<=0.12': (st) => [8, 16, 32, 64].find((n) => st[n].rms <= 0.12) || 64,
  'p95<=0.15': (st) => [8, 16, 32, 64].find((n) => pct(st[n].errs, 0.95) <= 0.15) || 64,
  'p95<=0.25': (st) => [8, 16, 32, 64].find((n) => pct(st[n].errs, 0.95) <= 0.25) || 64,
};
for (const [t0, d, frac] of [[0.15, 0.25, 0.03], [0.15, 0.5, 0.03], [0.15, 0.75, 0.03], [0.2, 0.75, 0.03], [0.15, 1.0, 0.03], [0.15, 0.5, 0.01], [0.2, 0.5, 0.05], [0.25, 0.5, 0.03], [0.3, 0.75, 0.03]]) {
  RULES[`t${t0}+${d}s f${frac}`] = (st, px) => [8, 16, 32, 64].find((n) => { let c = 0; const e = st[n].errs, s = st.slope; for (let k = 0; k < 4096; k++) if (e[k] > Math.max(t0, d * s[k] / px * 1)) c++; return c <= 4096 * frac; }) || 64;
}
(async () => {
  const table = {};
  for (const name of Object.keys(PL)) {
    const [lat, lon] = PL[name];
    const gx = L.lonToX(lon, 15) * 256, gy = L.latToY(lat, 15) * 256, mpp = L.mpp(lat, 15);
    const rp = R / mpp, c0 = Math.floor((gx - rp) / 64), c1 = Math.floor((gx + rp) / 64), r0 = Math.floor((gy - rp) / 64), r1 = Math.floor((gy + rp) / 64);
    const I0 = c0 * 64 - 2, J0 = r0 * 64 - 2, W = (c1 - c0 + 1) * 64 + 4, Hh = (r1 - r0 + 1) * 64 + 4;
    const { out: P } = await win(I0, J0, W, Hh);
    const hist = {}; const rows = []; let cells = 0;
    for (let r = r0; r <= r1; r++) for (let c = c0; c <= c1; c++) {
      const cxp = c * 64 + 32, cyp = r * 64 + 32; if (Math.hypot(cxp - gx, cyp - gy) > rp) continue;
      const st = cellStats(P, W, c * 64 - I0, r * 64 - J0); cells++;
      rows.push(st);
      for (const k of Object.keys(RULES)) { const n = RULES[k](st, mpp); (hist[k] = hist[k] || { 8: 0, 16: 0, 32: 0, 64: 0 })[n]++; }
    }
    const med = (f) => { const a = rows.map(f).sort((x, y) => x - y); return a[a.length >> 1]; };
    console.log(`\n== ${name}  cells ${cells}  px ${mpp.toFixed(2)} m  relief(med) ${med((s) => s.relief).toFixed(1)}  meanSlope(med) ${(med((s) => s.meanSlope) / mpp * 100).toFixed(1)}%`);
    for (const n of [8, 16, 32, 64]) console.log(`  n=${n}: rms med ${med((s) => s[n].rms).toFixed(3)}  p95 med ${med((s) => pct(s[n].errs, 0.95)).toFixed(3)}  max med ${med((s) => s[n].max).toFixed(2)}`);
    for (const k of Object.keys(RULES)) { const h = hist[k]; const tris = h[8] * 128 + h[16] * 512 + h[32] * 2048 + h[64] * 8192; console.log(`  ${k.padEnd(18)} n8 ${String(h[8]).padStart(3)}  n16 ${String(h[16]).padStart(3)}  n32 ${String(h[32]).padStart(3)}  n64 ${String(h[64]).padStart(3)}   base tris/cell ${(tris / cells).toFixed(0)}`); }
    table[name] = hist;
  }
})();
