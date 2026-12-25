// stretches of street centre lines that are blocked by real models: node blocked.mjs place,place
//   per stretch: street, length, model, cv, share of samples with a map building on the centre line, free width left / right of the model inside the carriageway
import { bench, ROOT } from './pbench.mjs';
import { PL } from './places.mjs';
for (const name of (process.argv[2] || 'tamacenter').split(',')) {
  const [lat, lon] = PL[name] || name.split(":").map(Number), B = await bench({ lat, lon }), { pl, W, X, Z } = B, R = 330, seen = new Set(), out = [];
  const who = (x, z) => { for (const t of pl._shown) { const h = t.hm; if (x < h.x0 - 2 || x > h.x1 + 2 || z < h.z0 - 2 || z > h.z1 + 2) continue; let best = null, bd = 1.2; for (let i = 0; i < t.cv.length; i++) { const o = i * 12, b = t.bld; if (x < b[o] - 1 || x > b[o + 2] + 1 || z < b[o + 1] - 1 || z > b[o + 3] + 1 || b[o + 4] < 2.2) continue; for (let k = b[o + 8], e = k + b[o + 9]; k < e; k++) { const ax = t.segs[k * 4] + t.ox, az = t.segs[k * 4 + 1] + t.oz, ex = t.segs[k * 4 + 2] + t.ox - ax, ez = t.segs[k * 4 + 3] + t.oz - az, l2 = ex * ex + ez * ez; let u = l2 ? ((x - ax) * ex + (z - az) * ez) / l2 : 0; u = Math.max(0, Math.min(1, u)); const d = Math.hypot(ax + ex * u - x, az + ez * u - z); if (d < bd) { bd = d; best = t.key + '#' + i + ' cv' + t.cv[i] + ' top' + (b[o + 4] - t.dip[i]).toFixed(0) + ' area' + b[o + 7].toFixed(0); } } } if (best) return best; } return pl.footAt(x, z) ? 'inside' : '?'; };
  for (const c of W.cells.values()) for (const rd of c.roads) {
    if (rd.tunnel || rd.elev || ['path', 'service', 'motorway', 'rail', 'transit'].includes(rd.cls) || rd.sub === 'steps') continue;
    const p = rd.pts, half = Math.max(1.2, rd.width / 2 - 0.3); let run = null;
    for (let i = 0; i + 3 < p.length; i += 2) {
      const ax = p[i], az = p[i + 1], ex = p[i + 2] - ax, ez = p[i + 3] - az, l = Math.hypot(ex, ez); if (l < 0.05) continue;
      const m = Math.max(1, Math.ceil(l / 0.5));
      for (let q = 0; q < m; q++) { const x = ax + ex * (q + 0.5) / m, z = az + ez * (q + 0.5) / m, key = x.toFixed(0) + ',' + z.toFixed(0) + (rd.name || rd.cls);
        const near = Math.hypot(x - X, z - Z) < R && W.cellAt(x, z) === c, blk = near && (pl.footAt(x, z) || W.isBlocked(x, z, 0.35, false)) && !(W.isBlocked(x, z, 0.35, false) && !who(x, z).includes('#') && !pl.footAt(x, z));
        if (blk) { const nx = ez / l, nz = -ex / l; let L = 0, Rr = 0; const f = (s) => { for (let u = 0; u <= half; u += 0.25) if (!pl.footAt(x + nx * u * s, z + nz * u * s) && !W.isBlocked(x + nx * u * s, z + nz * u * s, 0.35, false)) return half - u; return 0; };
          if (!run) run = { n: rd.name || rd.cls, cls: rd.cls, w: +(half * 2).toFixed(1), len: 0, house: 0, k: 0, x: +x.toFixed(1), z: +z.toFixed(1), L: 9, R: 9, by: new Set() }; run.len += l / m; run.k++; if (W.inFootprint(x, z, 0)) run.house++; run.L = Math.min(run.L, f(1)); run.R = Math.min(run.R, f(-1)); const w0 = who(x, z); if (w0 !== 'inside') run.by.add(w0); }
        else if (run) { if (run.len > 0.6) out.push(run); run = null; } } }
    if (run && run.len > 0.6) out.push(run);
  }
  const K = new Set(); console.log('==', name, B.net.miss);
  for (const r of out.sort((a, b) => b.len - a.len)) { const k = Math.round(r.x / 3) + ',' + Math.round(r.z / 3); if (K.has(k)) continue; K.add(k); console.log(`  ${r.n} (${r.cls}) carriageway ${r.w} m  blocked ${r.len.toFixed(1)} m  house ${(r.house / r.k * 100).toFixed(0)}%  free ${r.L.toFixed(1)}/${r.R.toFixed(1)}  at ${r.x},${r.z}  ${[...r.by].join(' | ')}`); }
}
process.exit(0);
