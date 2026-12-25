// the bridges mapped as an area in some map tiles: heights of the plate against the ground, the water and the way decks along it. usage: node carried.mjs tx/ty …
import { rig } from './nodeworld.mjs';
const R = await rig();
for (const a of process.argv.slice(2)) {
  const [tx, ty] = a.split('/').map(Number); let W, own; try { ({ W, own } = await R.build(tx, ty)); } catch (e) { console.log(a, 'EXC', e.stack.slice(0, 400)); continue; }
  const by = new Map();
  for (const c of W.cells.values()) for (const ar of c.areas) if (ar.flag <= -2) { const l = by.get(ar.flag) || []; l.push([c, ar]); by.set(ar.flag, l); }
  for (const [f, l] of by) {
    const tw = W.hydro.of(own), d = -2 - f, P = tw.deck(d), D = tw.w.deck; let lo = Infinity, hi = -Infinity, wet = 0, sink = 0, n = 0, air = 0, stepMax = 0, gd = [];
    for (const [c, ar] of l) { if (!ar.carried) { console.log('  no plate in', c.cx, c.cy); continue; } const r = ar.carried.ring; let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9; for (let i = 0; i < r.length; i += 2) { x0 = Math.min(x0, r[i]); x1 = Math.max(x1, r[i]); z0 = Math.min(z0, r[i + 1]); z1 = Math.max(z1, r[i + 1]); }
      for (let z = z0 + 0.25; z < z1; z += 0.5) for (let x = x0 + 0.25; x < x1; x += 0.5) { let q = false; for (let i = 0, m = r.length >> 1, j = m - 1; i < m; j = i++) if ((r[i * 2 + 1] > z) !== (r[j * 2 + 1] > z) && x < (r[j * 2] - r[i * 2]) * (z - r[i * 2 + 1]) / (r[j * 2 + 1] - r[i * 2 + 1]) + r[i * 2]) q = !q; if (!q) continue; n++; const y = ar.carried.at(x, z), g = W.terrainY(x, z), w = W._waterRingAt(c, x, z); lo = Math.min(lo, y); hi = Math.max(hi, y); if (w) { wet++; for (let i = 0; i < c.water.length; i++) if (c.water[i] === w && y < tw.level(c.waterBody[i], x, z) + 0.2) sink++; } else { gd.push(y - g); if (y - g > 0.65) air++; } } }
    gd.sort((p, q) => p - q); const ll = R.geo.worldToLonLat(l[0][1].ring[0], l[0][1].ring[1]);
    console.log(a, 'deck', d, 'class', D[d * 13 + 8], 'halfwidth', D[d * 13 + 4].toFixed(1), ll.lat.toFixed(5) + ',' + ll.lon.toFixed(5), 'm2', (n / 4).toFixed(0), 'wet', (wet / 4).toFixed(0), 'below water', sink, 'plate', lo.toFixed(2), '..', hi.toFixed(2), 'over land: plate-ground p5/50/95', [0.05, 0.5, 0.95].map((q) => gd.length ? gd[Math.floor(q * (gd.length - 1))].toFixed(2) : '-').join('/'), 'deck y', P.y[0].toFixed(2), P.y[P.y.length - 1].toFixed(2), 'spans', P.spans.map((v) => v.toFixed(0)).join(' '), 'len', P.s[P.s.length - 1].toFixed(0));
  }
}
