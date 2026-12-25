// Offline: do PLATEAU buildings have flat bottoms at one level (their lowest ground point), or parts at several levels?
// node bottoms.cjs <b3dm|glb>...
const path = require('path');
const P = '/tmp/claude-0/s/543019230490/scratchpad/plateau';
const { decode, ecef2lla, toEcef } = require(P + '/tools/decode.js');
const MX = 90525.2, MZ = 110953.1;
(async () => {
  for (const f of process.argv.slice(2)) {
    const d = await decode(f);
    let nb = 0;
    for (const p of d.prims) { const B = (p.attrs._BATCHID || p.attrs._FEATURE_ID_0).a; for (let i = 0; i < B.length; i++) if (B[i] + 1 > nb) nb = B[i] + 1; }
    const gmin = new Float64Array(nb).fill(Infinity), top = new Float64Array(nb).fill(-Infinity);
    const prims = [];
    for (const p of d.prims) {
      const Pp = p.attrs.POSITION.a, B = (p.attrs._BATCHID || p.attrs._FEATURE_ID_0).a, X = new Float64Array(p.nv), Z = new Float64Array(p.nv), H = new Float64Array(p.nv);
      for (let i = 0; i < p.nv; i++) { const l = ecef2lla(...toEcef(d.rtc, Pp[i * 3], Pp[i * 3 + 1], Pp[i * 3 + 2])); X[i] = (l[0] - 139.7671) * MX; Z[i] = -(l[1] - 35.6812) * MZ; H[i] = l[2]; const b = B[i] | 0; if (l[2] < gmin[b]) gmin[b] = l[2]; if (l[2] > top[b]) top[b] = l[2]; }
      prims.push({ X, Z, H, B, I: p.index });
    }
    const dn0 = new Float64Array(nb), dnHi = new Float64Array(nb), up = new Float64Array(nb), wallLo = new Float64Array(nb), wallHi = new Float64Array(nb), dnLevels = Array.from({ length: nb }, () => new Map());
    for (const p of prims) {
      const { X, Z, H, B, I } = p;
      for (let k = 0; k < I.length; k += 3) {
        const a = I[k], b2 = I[k + 1], c = I[k + 2], bi = B[a] | 0, g = gmin[bi];
        const x0 = X[a], z0 = Z[a], y0 = H[a] - g, x1 = X[b2], z1 = Z[b2], y1 = H[b2] - g, x2 = X[c], z2 = Z[c], y2 = H[c] - g;
        const e1x = x1 - x0, e1y = y1 - y0, e1z = z1 - z0, e2x = x2 - x0, e2y = y2 - y0, e2z = z2 - z0;
        const nx = e1y * e2z - e1z * e2y, ny = e1z * e2x - e1x * e2z, nz = e1x * e2y - e1y * e2x, nl = Math.hypot(nx, ny, nz);
        if (nl < 1e-9) continue;
        const uy = ny / nl;
        if (uy > 0.5) up[bi] += ny / 2;
        else if (uy < -0.5) { const ym = Math.max(y0, y1, y2); if (ym < 1) dn0[bi] -= ny / 2; else { dnHi[bi] -= ny / 2; const lv = Math.round(Math.min(y0, y1, y2) * 2) / 2; dnLevels[bi].set(lv, (dnLevels[bi].get(lv) || 0) - ny / 2); } }
        else if (Math.abs(uy) <= 0.02) {
          const lo = Math.min(y0, y1, y2), hi = Math.max(y0, y1, y2), len = Math.hypot(nx, nz) / Math.max(0.01, hi - lo);
          if (lo < 1.0 && hi > 1.6) wallLo[bi] += len; else if (lo >= 1.0 && lo < 12 && hi - lo > 1.6) wallHi[bi] += len;
        }
      }
    }
    let n = 0, multi = 0, noGround = 0, big = [];
    for (let b = 0; b < nb; b++) {
      if (!(top[b] - gmin[b] >= 2.2) || up[b] < 12) continue;
      n++;
      const tot = dn0[b] + dnHi[b];
      if (tot < up[b] * 0.5) noGround++;
      if (dnHi[b] > Math.max(8, up[b] * 0.1)) { multi++; big.push([b, up[b].toFixed(0), dn0[b].toFixed(0), dnHi[b].toFixed(0), [...dnLevels[b]].sort((a, c) => c[1] - a[1]).slice(0, 4).map(e => e[0] + 'm:' + e[1].toFixed(0)).join(' '), (top[b] - gmin[b]).toFixed(1)]); }
    }
    console.log(path.basename(path.dirname(f)) + '/' + path.basename(f), 'buildings', n, 'undersides above 1 m (>10% of roof area):', multi, 'without ground faces:', noGround);
    big.sort((a, c) => c[3] - a[3]);
    for (const r of big.slice(0, 6)) console.log('   bld', r[0], 'roof', r[1], 'm2  ground<1m', r[2], ' undersides>=1m', r[3], ' levels', r[4], ' height', r[5]);
  }
})();
