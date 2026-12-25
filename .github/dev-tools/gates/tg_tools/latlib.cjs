// Prototype lattice library (Node): robust node heights per level, per-cell error statistics, n choice.
const M = require('/tmp/claude-0/s/543019230490/scratchpad/terrain/tools/mosaic.cjs');
const L = require('/tmp/claude-0/s/543019230490/scratchpad/terrain/tools/lib.cjs');
async function win(I0, J0, w, h) {
  const P = new Float32Array(w * h), F = new Uint8Array(w * h);
  for (let ty = J0 >> 8; ty <= (J0 + h - 1) >> 8; ty++) for (let tx = I0 >> 8; tx <= (I0 + w - 1) >> 8; tx++) {
    const t = await M.tile(tx, ty);
    for (let j = Math.max(J0, ty << 8); j < Math.min(J0 + h, (ty + 1) << 8); j++) for (let i = Math.max(I0, tx << 8); i < Math.min(I0 + w, (tx + 1) << 8); i++) { P[(j - J0) * w + i - I0] = t.h[(j & 255) * 256 + (i & 255)]; F[(j - J0) * w + i - I0] = t.flags[(j & 255) * 256 + (i & 255)] & 128 ? 1 : 0; }
  }
  return { P, F, I0, J0, w, h };
}
const buf = new Float32Array(64);
// height of the lattice node at pixel corner (I, J) (window coords) for step s px: median of the s x s pixels around the corner (s >= 4), mean of 4 px for s <= 2
function node(Wd, I, J, s) {
  const P = Wd.P, w = Wd.w;
  if (s <= 2) { const a = (J - 1) * w + I - 1; return 0.25 * (P[a] + P[a + 1] + P[a + w] + P[a + w + 1]); }
  const r = s >> 1; let k = 0;
  for (let j = J - r; j < J + r; j++) for (let i = I - r; i < I + r; i++) buf[k++] = P[j * w + i];
  const a = buf.subarray(0, k).sort();
  return 0.5 * (a[(k >> 1) - 1] + a[k >> 1]);
}
function evalTri(h00, h10, h01, h11, fu, fv) { return fu >= fv ? h00 + fu * (h10 - h00) + fv * (h11 - h10) : h00 + fv * (h01 - h00) + fu * (h11 - h01); }
// statistics of one cell (origin pixel ci, cj in window coords): for n = 8,16,32,64: p50/p90/p95/max/rms of |S_n - px| over non-void pixels
function cellStats(Wd, ci, cj, opts) {
  const P = Wd.P, F = Wd.F, w = Wd.w, out = {}, e = new Float32Array(4096);
  let nv = 0; for (let j = 0; j < 64; j++) for (let i = 0; i < 64; i++) if (F[(cj + j) * w + ci + i]) nv++;
  out.voidFrac = nv / 4096;
  for (const n of [8, 16, 32, 64]) {
    const s = 64 / n, N = new Float32Array((n + 1) * (n + 1));
    for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++) N[j * (n + 1) + i] = node(Wd, ci + i * s, cj + j * s, (opts && opts.plain) ? 1 : s);
    let k = 0, s2 = 0;
    for (let j = 0; j < 64; j++) for (let i = 0; i < 64; i++) {
      if (F[(cj + j) * w + ci + i]) continue;
      const qi = Math.floor(i / s), qj = Math.floor(j / s), fu = (i + 0.5 - qi * s) / s, fv = (j + 0.5 - qj * s) / s;
      const h = evalTri(N[qj * (n + 1) + qi], N[qj * (n + 1) + qi + 1], N[(qj + 1) * (n + 1) + qi], N[(qj + 1) * (n + 1) + qi + 1], fu, fv);
      const d = Math.abs(h - P[(cj + j) * w + ci + i]); e[k++] = d; s2 += d * d;
    }
    const a = e.subarray(0, k).sort();
    const q = (p) => k ? a[Math.min(k - 1, Math.floor(k * p))] : 0;
    out[n] = { p50: q(0.5), p90: q(0.9), p95: q(0.95), max: k ? a[k - 1] : 0, rms: k ? Math.sqrt(s2 / k) : 0, nodes: N };
  }
  // slope statistics (m per m) from pixel central differences
  const mpp = Wd.mpp, sl = new Float32Array(4096); let k = 0, lo = Infinity, hi = -Infinity;
  for (let j = 0; j < 64; j++) for (let i = 0; i < 64; i++) { const a = (cj + j) * w + ci + i; if (F[a]) continue; sl[k++] = Math.hypot(P[a + 1] - P[a - 1], P[a + w] - P[a - w]) / (2 * mpp); if (P[a] < lo) lo = P[a]; if (P[a] > hi) hi = P[a]; }
  const b = sl.subarray(0, k).sort(); out.slope50 = k ? b[k >> 1] : 0; out.slope75 = k ? b[Math.floor(k * 0.75)] : 0; out.relief = k ? hi - lo : 0;
  return out;
}
module.exports = { win, node, cellStats, evalTri, L, M };
