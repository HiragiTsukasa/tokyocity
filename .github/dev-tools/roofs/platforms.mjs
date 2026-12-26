// J23: buildings of the map without a height whose centre lies on a platform: node platforms.mjs id:lat,lon …
import { bench } from './rig.mjs';
const pir = (r, x, z) => { let c = false; for (let i = 0, j = r.length - 2; i < r.length; j = i, i += 2) if ((r[i + 1] > z) !== (r[j + 1] > z) && x < (r[j] - r[i]) * (z - r[i + 1]) / (r[j + 1] - r[i + 1]) + r[i]) c = !c; return c; };
for (const a of process.argv.slice(2)) { const [id, ll] = a.split(':'), [lat, lon] = ll.split(',').map(Number), B = await bench({ lat, lon, R: 300, pr: 200 }), W = B.W; let sh = 0; const bad = [], P = [];
  for (const c of W.cells.values()) for (const q of c.areas) if (q.kind === 'platform') P.push(q.ring);
  for (const c of W.cells.values()) for (const b of c.buildings) { if (!P.some((r) => pir(r, b.cx, b.cz))) continue; if (b.estimated && b.minH > 2.4 && b.h - b.minH < 0.5) sh++; else if (b.minH < 2.4) bad.push(`${b.cx.toFixed(0)},${b.cz.toFixed(0)} ${b.area.toFixed(0)}m2 h${b.h.toFixed(1)} ${b.estimated ? 'est' : 'mapped'}${b.pass ? ' hidden' : ''}`); }
  console.log(id, 'platforms', P.length, 'shelters', sh, 'houses on platforms', bad.length, bad.slice(0, 8).join(' | ')); }
process.exit(0);
