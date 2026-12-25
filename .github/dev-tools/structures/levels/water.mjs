// step 3d: the water areas of all map tiles -> work/water.ndjson { t: [x, y], rings: [[x z ...], ...] } world metres, first ring = outline. Covered water (brunnel tunnel) is left out
import fs from 'fs'; import { ST, WORK } from './paths.mjs'; const { TILES, tile, toW } = await import(ST + '/st-levels/tools/tl.mjs');
const O = []; const area = g => { let s = 0; const n = g.length / 2; for (let i = 0, j = n - 1; i < n; j = i++) s += g[j * 2] * g[i * 2 + 1] - g[i * 2] * g[j * 2 + 1]; return s / 2; };
for (const [x, y] of TILES) {
  const w = tile(x, y, { water: 1 }).water; if (!w) continue;
  for (const f of w.features) {
    if (f.type !== 3 || f.props.brunnel === 'tunnel' || f.props.class === 'swimming_pool') continue; let cur = null;
    for (const g of f.geom) { if (g.length < 6) continue; const r = Array.from(toW(x, y, g)).map(v => Math.round(v * 100) / 100); if (area(Array.from(g)) > 0) { cur = { t: [x, y], c: f.props.class, rings: [r] }; O.push(cur); } else if (cur) cur.rings.push(r); }
  }
}
fs.writeFileSync(WORK + 'water.ndjson', O.map(o => JSON.stringify(o)).join('\n') + '\n'); console.log('water areas', O.length);
