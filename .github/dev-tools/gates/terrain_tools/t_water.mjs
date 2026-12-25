// waterAt(): per-vertex levels of whole water polygons for two search radii; truth from the 1 m model where known.
import { makeTerrain, load, geo } from './tnode.mjs';
import { createRequire } from 'module'; const require = createRequire(import.meta.url); const O = require('./ofm.cjs');
const SITES = [['千鳥ヶ淵', 35.6900, 139.7458, 16.3], ['牛ヶ淵', 35.6938, 139.7515, 3.8], ['桜田濠', 35.6790, 139.7505, 4.0], ['日比谷濠', 35.6765, 139.7595, 1.0], ['外濠 市ヶ谷', 35.6920, 139.7355, 4.8], ['不忍池', 35.7120, 139.7705, 4.28],
  ['奥多摩湖', 35.7895, 139.0470, 520.8], ['多摩湖', 35.7630, 139.4200, 97.4], ['神田川 御茶ノ水', 35.7003, 139.7650, -0.40], ['日本橋川', 35.6841, 139.7745, -0.46], ['隅田川 吾妻橋', 35.7100, 139.7985, -0.2], ['多摩川 二子玉川', 35.6085, 139.6260, 4.9],
  ['石神井川 王子', 35.7527, 139.7330, 4.8], ['小名木川 東', 35.6845, 139.8270, -2.1], ['荒川 平井大橋', 35.7050, 139.8510, -0.35], ['お台場', 35.6298, 139.7745, -0.55], ['目黒川 中目黒', 35.6440, 139.6990, NaN], ['神田川 高田馬場', 35.7130, 139.7030, NaN], ['渋谷川 並木橋', 35.6542, 139.7056, NaN], ['善福寺川', 35.6890, 139.6430, NaN]];
const t = await makeTerrain();
const pct = (a, p) => { if (!a.length) return NaN; const s = Float64Array.from(a).sort(), k = (s.length - 1) * p, i = Math.floor(k); return s[i] + (s[Math.min(s.length - 1, i + 1)] - s[i]) * (k - i); };
const f2 = (v) => (v === v ? v.toFixed(2) : 'n/a');
const pip = (rings, x, z) => { let c = false; for (const r of rings) for (let i = 0, j = r.length - 1; i < r.length; j = i++) { const a = r[i], b = r[j]; if ((a.z > z) !== (b.z > z) && x < (b.x - a.x) * (z - a.z) / (b.z - a.z) + a.x) c = !c; } return c; };
console.log('site | truth | class, vertices | r=100: p05/p10/p50/p95 (methods) ms/query | r=300: p05/p10/p50/p95 ms/query');
for (const [name, lat, lon, truth] of SITES) {
  const c = geo.lonLatToWorld(lon, lat); const wa = await O.layerFeatures('water', lon - 0.012, lat - 0.01, lon + 0.012, lat + 0.01);
  // the polygon (outer ring + holes, per tile piece) that contains the site, else the nearest ring
  let best = null, bd = 1e18;
  for (const f of wa) { if (f.type !== 3 || f.props.brunnel === 'tunnel') continue; let cur = null; const list = [];
    for (const g of f.geom) { if (g.length < 6) continue; let a = 0; for (let i = 0, j = g.length - 2; i < g.length; j = i, i += 2) a += g[j] * g[i + 1] - g[i] * g[j + 1]; const r = O.ringLL(g, f.tx, f.ty, f.ext).map((p) => geo.lonLatToWorld(p[0], p[1])); if (a > 0) { cur = { cls: f.props.class, rings: [r] }; list.push(cur); } else if (cur) cur.rings.push(r); }
    for (const p of list) { let d = pip(p.rings, c.x, c.z) ? 0 : Math.min(...p.rings[0].map((v) => Math.hypot(v.x - c.x, v.z - c.z))); if (d < bd) { bd = d; best = p; } } }
  if (!best || bd > 60) { console.log(`${name} | no water polygon within 60 m`); continue; }
  const vs = best.rings.flat(); let x0 = 1e18, x1 = -1e18, z0 = 1e18, z1 = -1e18; for (const v of vs) { x0 = Math.min(x0, v.x); x1 = Math.max(x1, v.x); z0 = Math.min(z0, v.z); z1 = Math.max(z1, v.z); }
  await load(t, x0 - 450, z0 - 450, x1 + 450, z1 + 450);
  const out = [];
  for (const radius of [100, 300]) { const lv = [], meth = {}; const t0 = performance.now(); for (const v of vs) { const w = t.waterAt(v.x, v.z, { radius }); meth[w.method] = (meth[w.method] || 0) + 1; if (w.level === w.level) lv.push(w.level); } const ms = (performance.now() - t0) / vs.length;
    out.push(`${f2(pct(lv, 0.05))}/${f2(pct(lv, 0.1))}/${f2(pct(lv, 0.5))}/${f2(pct(lv, 0.95))} ${radius === 100 ? JSON.stringify(meth) + ' ' : ''}${ms.toFixed(2)}ms`); }
  console.log(`${name} | ${truth} | ${best.cls}, ${vs.length} | ${out[0]} | ${out[1]}`);
}
