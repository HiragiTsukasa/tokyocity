// Generated buildings that stay on screen (no real model over them) and whose height is a guess, by the land they stand on.
//   ROOT=<checkout> TAG=x node est.mjs place,place [--dump]      -> ../out/est_<TAG>_<place>.json
import { bench, S } from './pbench.mjs';
import { PL } from './places.mjs';
import { createRequire } from 'module';
import fs from 'fs';
const require = createRequire(import.meta.url), O = require(S + 'terrain/tools/ofm.cjs');
const inR = (r, x, y) => { let c = false; for (let i = 0, j = r.length - 1; i < r.length; j = i++) if ((r[i][1] > y) !== (r[j][1] > y) && x < (r[j][0] - r[i][0]) * (y - r[i][1]) / (r[j][1] - r[i][1]) + r[i][0]) c = !c; return c; };
const inR2 = (r, x, z) => { let c = false; for (let n = r.length >> 1, i = 0, j = n - 1; i < n; j = i++) if ((r[i * 2 + 1] > z) !== (r[j * 2 + 1] > z) && x < (r[j * 2] - r[i * 2]) * (z - r[i * 2 + 1]) / (r[j * 2 + 1] - r[i * 2 + 1]) + r[i * 2]) c = !c; return c; };
const top = (pl, x, z) => { const h = pl.heightAt(x, z); return h === null || h === undefined || !isFinite(h) ? -1e9 : h; };
const TAG = process.env.TAG || 'x', dump = process.argv.includes('--dump');
for (const name of process.argv[2].split(',')) {
  const [lat, lon] = PL[name], B = await bench({ lat, lon, R: 420 }), W = B.W, geo = B.geo, out = [], RAD = 330;
  let gen = 0, hid = 0, real = 0, mapped = 0;
  for (const t of B.pl._shown) for (let i = 0; i < t.bld.length / 12; i++) { const o = i * 12; if (Math.hypot((t.bld[o] + t.bld[o + 2]) / 2 - B.X, (t.bld[o + 1] + t.bld[o + 3]) / 2 - B.Z) < RAD) real++; }
  const d = 0.0045, box = [lon - d, lat - d * 0.85, lon + d, lat + d * 0.85], land = [];
  for (const L of ['landuse', 'landcover']) for (const f of await O.layerFeatures(L, ...box)) { if (f.type !== 3) continue; for (const g of f.geom) land.push({ k: L === 'landuse' ? 'u:' + f.props.class : 'c:' + (f.props.subclass || f.props.class), r: O.ringLL(g, f.tx, f.ty, f.ext) }); }
  const poi = []; for (const f of await O.layerFeatures('poi', ...box)) if (f.type === 1 && f.props.class === 'place_of_worship') { const p = O.ringLL(f.geom[0], f.tx, f.ty, f.ext)[0]; poi.push([p[0], p[1], f.props.subclass, f.props.name]); }
  const seen = new Set();
  for (const cell of W.cells.values()) for (const b of cell.buildings || []) {
    if (Math.hypot(b.cx - B.X, b.cz - B.Z) > RAD || seen.has(b)) continue; seen.add(b);
    if (b.hidden) { hid++; if (!b.estimated) continue; } else gen++;
    if (!b.estimated) { if (!b.hidden) mapped++; continue; }
    const ll = geo.worldToLonLat(b.cx, b.cz), k = [...new Set(land.filter((l) => inR(l.r, ll.lon, ll.lat)).map((l) => l.k))];
    let w = 1e9, wn = ''; for (const p of poi) { const e = Math.hypot((p[0] - ll.lon) * 90525, (p[1] - ll.lat) * 110953); if (e < w) { w = e; wn = p[2]; } }
    let rh = null;   // height of the real model that covers it: middle of the roof heights over its footprint
    if (b.hidden) { const x0 = b.cx - b.rad, z0 = b.cz - b.rad, n = 9, L = [], G2 = []; for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const x = x0 + (i + 0.5) / n * 2 * b.rad, z = z0 + (j + 0.5) / n * 2 * b.rad; if (!W._within ? false : !inR2(b.ring, x, z)) continue; const y = top(B.pl, x, z); if (y > 0) L.push(y); } if (L.length >= 2) { L.sort((p, q) => p - q); rh = +L[L.length >> 1].toFixed(1); } }
    const near = []; let bu = 0; for (const c2 of W.cells.values()) for (const q of c2.buildings || []) { const e = Math.hypot(q.cx - b.cx, q.cz - b.cz); if (e < 150 && q !== b) { bu += q.area; if (!q.estimated) near.push([+e.toFixed(0), +q.h.toFixed(1), Math.round(q.area)]); } }
    out.push({ rh, near: dump ? near.sort((p, q) => p[0] - q[0]).slice(0, 40) : undefined, bu: +(bu / (Math.PI * 22500)).toFixed(3), h: +b.h.toFixed(1), a: Math.round(b.area), at: [+ll.lat.toFixed(6), +ll.lon.toFixed(6)], land: k, poi: w < 80 ? +w.toFixed(0) : null, wn: w < 80 ? wn : '', hidden: b.hidden ? 1 : 0, ring: dump && !b.hidden ? Array.from(b.ring, (v) => +v.toFixed(2)) : undefined, y: +(W.terrainY ? W.terrainY(b.cx, b.cz) : 0).toFixed(1) });
  }
  const vis = out.filter((o) => !o.hidden).sort((a, b) => b.h - a.h), tall = vis.filter((o) => o.h > 20), GREEN = /official_residence|park|garden|wood|forest|cemetery|flowerbed|recreation|village|zoo|theme|playground|meadow|grass|shrub|scrub/;
  console.log(`${name}: real ${real}, generated on screen ${gen} (mapped height ${mapped}, guessed ${vis.length}, guessed > 20 m ${tall.length}, > 10 m ${vis.filter((o) => o.h > 10).length}); on green / palace land guessed ${vis.filter((o) => o.land.some((k) => GREEN.test(k))).length}, of these > 10 m ${vis.filter((o) => o.h > 10 && o.land.some((k) => GREEN.test(k))).length}; under real models ${hid}`);
  if (dump) { for (const o of tall.slice(0, 14)) console.log('   ', o.h, o.a + ' m2', o.at.join(','), o.land.join(' '), o.poi ? `poi ${o.poi} m ${o.wn}` : ''); fs.writeFileSync(`../out/est_${TAG}_${name}.json`, JSON.stringify(out)); }
}
process.exit(0);
