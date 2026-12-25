// how far the ground surface is from the level of the tracks inside their beds: node fit.mjs <names or lat,lon …> [--list]
import { makeWorld, WT, K } from './wn.mjs';
const A = process.argv.slice(2).filter((a) => !a.startsWith('--')), LIST = process.argv.includes('--list');
const { isTrack } = await import((process.env.TWROOT || '/home/user/tokyocity') + '/js/tracks.js?' + (globalThis.VQ || 'v=4'));
for (const nm of A) {
  const p = nm.includes(',') ? { name: nm, lat: +nm.split(',')[0], lon: +nm.split(',')[1] } : WT.list.find((q) => q.name === nm);
  const { W, at, cell } = await makeWorld(), tile = await at(p.lat, p.lon, 1);
  let len = 0, deck = 0, hi = [0, 0, 0, 0], lo = [0, 0, 0, 0], cells = 0, open = 0, ms = 0, worst = 0; const rows = [];
  for (let cy = 0; cy < K; cy++) for (let cx = 0; cx < K; cx++) {
    const t0 = performance.now(), c = cell(tile.tx * K + cx, tile.ty * K + cy); const dt = performance.now() - t0; ms += dt; worst = Math.max(worst, dt);
    let any = 0, bad = 0;
    for (const { rd, P, own } of W._railsBy(c, 0)) {
      if (!own) continue;
      const tw = W.hydro.of(tile);
      for (let s = 1; s < P.s[P.n - 1]; s += 2) {
        let k = 0; while (k < P.n - 2 && P.s[k + 1] < s) k++;
        const f = (s - P.s[k]) / (P.s[k + 1] - P.s[k]), x = P.p[k * 2] + (P.p[k * 2 + 2] - P.p[k * 2]) * f, z = P.p[k * 2 + 1] + (P.p[k * 2 + 3] - P.p[k * 2 + 1]) * f, y = P.y[k] + (P.y[k + 1] - P.y[k]) * f;
        const dx = P.p[k * 2 + 2] - P.p[k * 2], dz = P.p[k * 2 + 3] - P.p[k * 2 + 1], l = Math.hypot(dx, dz), nx = dz / l, nz = -dx / l;
        len += 2; any += 2;
        const up = rd.di >= 0 && tw.lifted(rd.di, rd.s0 + s) === tw.lifted(rd.di, rd.s0 + s);
        let a = -9, b = 9; for (const o of [-2.3, -1.5, 0, 1.5, 2.3]) { const v = c.lat.heightAt(x + nx * o, z + nz * o) - y; a = Math.max(a, v); b = Math.min(b, v); }
        if (up) { deck += 2; if (a > 0.05) hi[3] += 2; continue; }
        const m = Math.max(a, -b); if (m > 0.05) bad += 2;
        [0.05, 0.2, 1].forEach((q, i) => { if (a > q) hi[i] += 2; if (b < -q) lo[i] += 2; });
      }
    }
    if (any) cells++; if (bad) { open++; rows.push([cx, cy, any, bad]); }
  }
  const pc = (v) => (100 * v / (len - deck)).toFixed(1).padStart(5);
  console.log(nm.padEnd(18), 'tracks', len, 'm, on decks', deck, 'm | ground higher than bed by > 0.05', pc(hi[0]), '> 0.2', pc(hi[1]), '> 1', pc(hi[2]), '% | lower', pc(lo[0]), pc(lo[1]), pc(lo[2]), '% | decks under ground', hi[3], 'm | cells with tracks', cells, 'uneven', open, '| ms', ms.toFixed(0), 'worst', worst.toFixed(0));
  if (LIST) console.log(rows.map((r) => r.join(',')).join('  '));
}
process.exit(0);
