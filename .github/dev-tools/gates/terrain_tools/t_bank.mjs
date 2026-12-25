// bankAt() along the edges of the water polygons near each site, against the bank heights read from the 1 m model earlier.
import { makeTerrain, load, geo } from './tnode.mjs';
import { createRequire } from 'module'; const require = createRequire(import.meta.url); const O = require('./ofm.cjs');
const SITES = [['神田川 御茶ノ水', 35.70030, 139.76500, 10.5], ['日本橋川', 35.68410, 139.77450, 3.5], ['隅田川 吾妻橋', 35.71000, 139.79850, 3.9], ['千鳥ヶ淵', 35.69000, 139.74580, 20.9], ['牛ヶ淵', 35.69380, 139.75150, 9.4], ['桜田濠', 35.67900, 139.75050, 9.6],
  ['日比谷濠', 35.67650, 139.75950, 2.5], ['外濠 市ヶ谷', 35.69200, 139.73550, 12.3], ['多摩川 二子玉川', 35.60850, 139.62600, 7.7], ['石神井川 王子', 35.75270, 139.73300, 13.9], ['お台場', 35.62980, 139.77450, 1.9], ['不忍池', 35.71200, 139.77050, 5.1],
  ['奥多摩湖', 35.78950, 139.04700, 530.5], ['多摩湖', 35.76300, 139.42000, 106.3], ['小名木川 東', 35.68450, 139.82700, 0.3], ['荒川 平井大橋', 35.70500, 139.85100, 1.8]];
const t = await makeTerrain(), R = 150;
const pct = (a, p) => { if (!a.length) return NaN; const s = Float64Array.from(a).sort(), k = (s.length - 1) * p, i = Math.floor(k); return s[i] + (s[Math.min(s.length - 1, i + 1)] - s[i]) * (k - i); };
const f1 = (v) => (v === v ? v.toFixed(1) : 'n/a');
const pip = (rings, x, z) => { let c = false; for (const r of rings) for (let i = 0, j = r.length - 1; i < r.length; j = i++) { const a = r[i], b = r[j]; if ((a.z > z) !== (b.z > z) && x < (b.x - a.x) * (z - a.z) / (b.z - a.z) + a.x) c = !c; } return c; };
console.log('site | bank top from the 1 m model | bankAt: samples, top p25/p50/p75, dist p50 m, rise p50 m, wall share % | water level there (p50)');
for (const [name, lat, lon, truth] of SITES) {
  const c = geo.lonLatToWorld(lon, lat); await load(t, c.x - R - 450, c.z - R - 450, c.x + R + 450, c.z + R + 450);
  const wa = await O.layerFeatures('water', lon - 0.004, lat - 0.003, lon + 0.004, lat + 0.003); const tops = [], dists = [], rises = [], lv = []; let walls = 0;
  for (const f of wa) { if (f.type !== 3 || f.props.brunnel === 'tunnel') continue; let cur = null; const list = [];
    for (const g of f.geom) { if (g.length < 6) continue; let a = 0; for (let i = 0, j = g.length - 2; i < g.length; j = i, i += 2) a += g[j] * g[i + 1] - g[i] * g[j + 1]; const r = O.ringLL(g, f.tx, f.ty, f.ext).map((p) => geo.lonLatToWorld(p[0], p[1])); if (a > 0) { cur = { rings: [r] }; list.push(cur); } else if (cur) cur.rings.push(r); }
    for (const p of list) for (const r of p.rings) for (let i = 0; i + 1 < r.length; i++) { const u = r[i], v = r[i + 1], l = Math.hypot(v.x - u.x, v.z - u.z); if (l < 2) continue;
      for (let s = 2; s < l; s += 6) { const x = u.x + (v.x - u.x) * s / l, z = u.z + (v.z - u.z) * s / l; if (Math.hypot(x - c.x, z - c.z) > R) continue; let nx = (v.z - u.z) / l, nz = -(v.x - u.x) / l; if (pip(p.rings, x + nx * 1.5, z + nz * 1.5)) { nx = -nx; nz = -nz; }
        if (pip(p.rings, x + nx * 1.5, z + nz * 1.5)) continue; const b = t.bankAt(x, z, nx, nz), w = t.waterAt(x, z); tops.push(b.top); dists.push(b.dist); if (w.level === w.level) { lv.push(w.level); rises.push(b.top - w.level); } if (b.wall) walls++; } } }
  console.log(`${name} | ${truth} | ${tops.length}, ${f1(pct(tops, 0.25))}/${f1(pct(tops, 0.5))}/${f1(pct(tops, 0.75))}, ${f1(pct(dists, 0.5))}, ${f1(pct(rises, 0.5))}, ${(100 * walls / Math.max(1, tops.length)).toFixed(0)} | ${f1(pct(lv, 0.5))}`);
}
