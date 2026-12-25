// node teeth.mjs <names> [--list]: how even the upper edge of the banks is: height of the drawn ground along every real shore, every metre,
// against its own mean over ±8 m;  also against the bank height that js/water.js wants there
import { makeWorld, WT } from './wn.mjs';
const LIST = process.argv.includes('--list'), PL = { yotsuya: [35.6862, 139.7305], futako: [35.6115, 139.6262] };
const pct = (a, p) => a.length ? a[Math.min(a.length - 1, Math.floor(a.length * p))] : NaN;
for (const nm of process.argv.slice(2).filter((a) => !a.startsWith('--'))) {
  const p = PL[nm] || WT.P[nm] || nm.split(',').map(Number), M = await makeWorld(), tl = await M.at(p[0], p[1], 1), A = [], W = [], rows = [];
  for (let cy = 0; cy < 8; cy++) for (let cx = 0; cx < 8; cx++) {
    const c = M.cell(tl.tx * 8 + cx, tl.ty * 8 + cy); if (!c.shores || !c.shores.length) continue;
    for (const s of c.shores) {
      if (s.face < 0 || s.n < 2) continue;
      const X = [], Z = [], H = []; let s0 = 0;
      for (let i = 0; i + 1 < s.n; i++) { const ax = s.p[i * 2], az = s.p[i * 2 + 1], dx = s.p[i * 2 + 2] - ax, dz = s.p[i * 2 + 3] - az, L = Math.hypot(dx, dz); if (L < 1e-6) continue; let q = Math.ceil(s0) - s0; for (; q < L; q++) { X.push(ax + dx * q / L); Z.push(az + dz * q / L); H.push(c.lat.heightAt(X[X.length - 1], Z[Z.length - 1])); } s0 += L; }
      const m = H.length; if (m < 12) continue; let w = 0, wi = 0;
      for (let i = 0; i < m; i++) { let n0 = 0, a = 0, b = 0, aa = 0, ab = 0; for (let j = Math.max(0, i - 8); j <= Math.min(m - 1, i + 8); j++) { const d = j - i; n0++; a += d; b += H[j]; aa += d * d; ab += d * H[j]; } const det = n0 * aa - a * a, y = det > 1e-6 ? (b * aa - a * ab) / det : H[i], v = Math.abs(H[i] - y); A.push(v); if (v > w) { w = v; wi = i; } }
      rows.push([w.toFixed(2), cx, cy, X[wi].toFixed(1) + ',' + Z[wi].toFixed(1), 'len', m, 'face', s.face, 'body', s.body !== undefined ? s.body : '', H.slice(Math.max(0, wi - 10), wi + 11).map((v) => v.toFixed(1)).join(' ')].join(' '));
    }
  }
  A.sort((a, b) => a - b);
  console.log(nm, 'shore m', A.length, 'unevenness 50/90/95/99/max', [.5, .9, .95, .99, 1].map((q) => pct(A, q).toFixed(2)).join(' '));
  if (LIST) for (const r of rows.sort((a, b) => parseFloat(b) - parseFloat(a)).slice(0, 14)) console.log('  ', r);
}
process.exit(0);
