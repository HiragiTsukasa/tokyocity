// node gaps.mjs <names>: footway bridges 2.5 to 8 m off the edge of a street bridge, and whether there is one on its other side as well
import { makeWorld, WT } from './wn.mjs';
const PL = { shinagawa: [35.6285, 139.7387], ueno: [35.7138, 139.7773], shibuya: [35.6585, 139.7013], oji: [35.7528, 139.7378], shinjuku: [35.6896, 139.7006] };
for (const nm of process.argv.slice(2)) {
  const p = PL[nm] || WT.P[nm] || nm.split(',').map(Number), M = await makeWorld(), tl = await M.at(p[0], p[1], 0), tw = M.W.hydro.of(tl); tw._graph();
  const D = tw.w.deck, C = tw.C, F = [];
  for (let d = 0; d < tw.nd; d++) {
    const o = d * 13; if (D[o + 8] !== 7) continue; const a = D[o], n = D[o + 1], c = tw.cum[d], L = c[n - 1], m = Math.max(2, Math.ceil(L / 4)); let k = 0; const by = new Map();
    for (let i = 0; i <= m; i++) {
      const s = L * i / m; while (k < n - 2 && c[k + 1] < s) k++; const l = c[k + 1] - c[k] || 1, f = (s - c[k]) / l, dx = C[a + k * 2 + 2] - C[a + k * 2], dz = C[a + k * 2 + 3] - C[a + k * 2 + 1], x = C[a + k * 2] + dx * f, z = C[a + k * 2 + 1] + dz * f;
      for (let e = 0; e < tw.nd; e++) { const q = e * 13; if (D[q + 8] < 1 || D[q + 8] > 6) continue; const A = D[q], N = D[q + 1], ce = tw.cum[e]; for (let j = 0; j + 1 < N; j++) { const ex = C[A + j * 2 + 2] - C[A + j * 2], ez = C[A + j * 2 + 3] - C[A + j * 2 + 1], ll = ce[j + 1] - ce[j]; if (ll < 1e-6 || Math.abs(ex * dx + ez * dz) < 0.94 * ll * l) continue; const t = ((x - C[A + j * 2]) * ex + (z - C[A + j * 2 + 1]) * ez) / ll / ll; if (t * ll < -0.6 || (t - 1) * ll > 0.6) continue; const v = ((x - C[A + j * 2]) * ez - (z - C[A + j * 2 + 1]) * ex) / ll, w = v < 0 && D[q + 6] === 1 ? D[q + 4] : D[q + 4] + D[q + 5], gap = Math.abs(v) - w - D[o + 4]; if (gap > 9) continue; let r = by.get(e); if (!r) by.set(e, r = []); r.push([gap, v, w]); } }
    }
    let b = null; for (const [e, r] of by) if (r.length > 0.6 * (m + 1)) { r.sort((u, v) => u[0] - v[0]); const g = r[r.length >> 1]; if (!b || g[0] < b.gap) b = { e, gap: g[0], v: g[1], w: g[2], half: D[e * 13 + 4], sw: D[e * 13 + 5], cls: D[e * 13 + 8], one: D[e * 13 + 6] }; }
    if (b) F.push({ d, L, x: C[a], z: C[a + 1], ...b });
  }
  for (const f of F) if (f.gap > 2.2 && f.gap < 8) { const o = F.filter((q) => q !== f && (q.v > 0) !== (f.v > 0) && (q.e === f.e)); console.log(nm, f.d, 'at', f.x.toFixed(0) + ',' + f.z.toFixed(0), 'len', f.L.toFixed(0), 'gap', f.gap.toFixed(1), 'off', f.v.toFixed(1), 'street', f.e, 'half', f.half.toFixed(1), '+', f.sw.toFixed(1), 'side', f.one, 'cls', f.cls, '| other side:', o.map((q) => q.v.toFixed(1)).join(' ') || '-'); }
}
process.exit(0);
