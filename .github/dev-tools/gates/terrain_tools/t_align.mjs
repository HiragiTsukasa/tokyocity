// Numeric alignment of OSM roads / water against the relief the game will use (shipped js/terrain.js, zoom-15 mosaic).
import { makeTerrain, load, geo, M } from './tnode.mjs';
import { createRequire } from 'module'; const require = createRequire(import.meta.url); const O = require('./ofm.cjs'), L = require('./lib.cjs');
const PLACES = [['渋谷', 35.6585, 139.7010, 450], ['御茶ノ水', 35.7000, 139.7655, 330], ['皇居', 35.6850, 139.7530, 950], ['九段坂', 35.6950, 139.7480, 420], ['神楽坂', 35.7018, 139.7390, 340], ['高尾山口', 35.6310, 139.2680, 650], ['奥多摩', 35.8085, 139.0965, 750]];
const t = await makeTerrain();
const pct = (a, p) => { if (!a.length) return NaN; const s = Float64Array.from(a).sort(), k = (s.length - 1) * p, i = Math.floor(k); return s[i] + (s[Math.min(s.length - 1, i + 1)] - s[i]) * (k - i); };
const f2 = (v) => (v === v ? v.toFixed(2) : 'n/a');
const pip = (rings, x, z) => { let c = false; for (const r of rings) for (let i = 0, j = r.length - 1; i < r.length; j = i++) { const a = r[i], b = r[j]; if ((a.z > z) !== (b.z > z) && x < (b.x - a.x) * (z - a.z) / (b.z - a.z) + a.x) c = !c; } return c; };
for (const [name, lat, lon, half] of PLACES) {
  const c = geo.lonLatToWorld(lon, lat), x0 = c.x - half, x1 = c.x + half, z0 = c.z - half, z1 = c.z + half; await load(t, x0 - 150, z0 - 150, x1 + 150, z1 + 150);
  const pad = (half + 60) / 90000, padLat = (half + 60) / 110000;
  const tr = await O.layerFeatures('transportation', lon - pad, lat - padLat, lon + pad, lat + padLat), wa = await O.layerFeatures('water', lon - pad, lat - padLat, lon + pad, lat + padLat);
  const W = (f, g) => O.ringLL(g, f.tx, f.ty, f.ext).map((p) => geo.lonLatToWorld(p[0], p[1]));
  const ins = (p) => p.x >= x0 && p.x <= x1 && p.z >= z0 && p.z <= z1;
  // roads: second difference of the height along the centreline (4 m spacing) for lines shifted sideways by d metres
  const offs = [-12, -8, -4, -2, 0, 2, 4, 8, 12], rough = offs.map(() => []), cross = { 2: [], 4: [] }, grade = []; let roadM = 0; const decks = [];
  for (const f of tr) { if (f.type !== 2) continue; const cls = f.props.class; if (!['motorway', 'trunk', 'primary', 'secondary', 'tertiary', 'minor', 'service'].includes(cls)) continue;
    for (const g of f.geom) { const raw = W(f, g), pts = [];
      for (let i = 0; i + 1 < raw.length; i++) { const a = raw[i], b = raw[i + 1], l = Math.hypot(b.x - a.x, b.z - a.z), n = Math.max(1, Math.round(l / 4)); for (let k = 0; k < n; k++) pts.push({ x: a.x + (b.x - a.x) * k / n, z: a.z + (b.z - a.z) * k / n, nx: -(b.z - a.z) / (l || 1), nz: (b.x - a.x) / (l || 1), s: l / n }); }
      if (pts.length < 4 || !pts.every(ins)) continue;
      if (f.props.brunnel === 'bridge') { const a = pts[0], b = pts[pts.length - 1], ya = t.heightAt(a.x, a.z), yb = t.heightAt(b.x, b.z); let mx = -1e9, len = 0; pts.forEach((p, i) => { const deck = ya + (yb - ya) * i / (pts.length - 1); mx = Math.max(mx, deck - t.heightAt(p.x, p.z)); len += p.s; }); decks.push([len, mx, Math.abs(yb - ya) / Math.max(len, 1)]); continue; }
      if (f.props.brunnel) continue;
      offs.forEach((d, oi) => { for (let i = 1; i + 1 < pts.length; i++) { const h = (p) => t.heightAt(p.x + p.nx * d, p.z + p.nz * d); rough[oi].push(Math.abs(h(pts[i - 1]) - 2 * h(pts[i]) + h(pts[i + 1]))); } });
      for (const p of pts) { const h0 = t.heightAt(p.x, p.z); for (const w of [2, 4]) cross[w].push(Math.max(Math.abs(t.heightAt(p.x + p.nx * w, p.z + p.nz * w) - h0), Math.abs(t.heightAt(p.x - p.nx * w, p.z - p.nz * w) - h0))); roadM += p.s / 2; }
      for (let i = 0; i + 5 < pts.length; i += 5) grade.push(Math.abs(t.heightAt(pts[i + 5].x, pts[i + 5].z) - t.heightAt(pts[i].x, pts[i].z)) / 20 * 100); } }
  const rms = (a) => Math.sqrt(a.reduce((s, v) => s + v * v, 0) / Math.max(1, a.length));
  console.log(`\n${name} (${2 * half} m): roads ${(roadM / 1000).toFixed(1)} km`);
  console.log('  roughness (rms 2nd difference, m) at lateral offset ' + offs.map((d, i) => `${d}:${rms(rough[i]).toFixed(3)}`).join('  '));
  console.log(`  |ground at ±2 m − centre| median/p90/p99: ${f2(pct(cross[2], 0.5))}/${f2(pct(cross[2], 0.9))}/${f2(pct(cross[2], 0.99))}   at ±4 m: ${f2(pct(cross[4], 0.5))}/${f2(pct(cross[4], 0.9))}/${f2(pct(cross[4], 0.99))}`);
  console.log(`  road grade over 20 m (%): median ${f2(pct(grade, 0.5))} p90 ${f2(pct(grade, 0.9))} p99 ${f2(pct(grade, 0.99))} max ${f2(pct(grade, 1))}`);
  if (decks.length) console.log(`  bridges ${decks.length}: max clearance of a straight deck over the DEM, median ${f2(pct(decks.map((d) => d[1]), 0.5))} p90 ${f2(pct(decks.map((d) => d[1]), 0.9))} max ${f2(pct(decks.map((d) => d[1]), 1))} m; deck grade median ${(100 * pct(decks.map((d) => d[2]), 0.5)).toFixed(1)}% p90 ${(100 * pct(decks.map((d) => d[2]), 0.9)).toFixed(1)}%`);
  // water: OSM polygons vs void pixels of the game's DEM (pixel centres), and water level per polygon vertex
  const polys = []; for (const f of wa) { if (f.type !== 3 || f.props.brunnel === 'tunnel') continue; let cur = null; for (const g of f.geom) { if (g.length < 6) continue; let a = 0; for (let i = 0, j = g.length - 2; i < g.length; j = i, i += 2) a += g[j] * g[i + 1] - g[i] * g[j + 1]; if (a > 0) { cur = { cls: f.props.class, rings: [] }; polys.push(cur); } if (cur) cur.rings.push(W(f, g)); } }
  const pa = t.worldToPixel(x0, z0), pb = t.worldToPixel(x1, z1); let both = 0, onlyPoly = 0, onlyVoid = 0, onlyVoidFar = 0;
  for (let j = Math.min(pa.j, pb.j); j <= Math.max(pa.j, pb.j); j++) for (let i = Math.min(pa.i, pb.i); i <= Math.max(pa.i, pb.i); i++) { const w = t.pixelToWorld(i, j), v = t.isVoid(w.x, w.z); let inP = false; for (const p of polys) if (pip(p.rings, w.x, w.z)) { inP = true; break; }
    if (v && inP) both++; else if (inP) onlyPoly++; else if (v) { onlyVoid++; let near = false; for (const d of [[6, 0], [-6, 0], [0, 6], [0, -6]]) for (const p of polys) if (pip(p.rings, w.x + d[0], w.z + d[1])) near = true; if (!near) onlyVoidFar++; } }
  const A = t.pixelSize(c.x, c.z) ** 2; console.log(`  water: OSM polygons ∩ DEM voids ${(both * A).toFixed(0)} m², polygon but ground data ${(onlyPoly * A).toFixed(0)} m², void outside polygons ${(onlyVoid * A).toFixed(0)} m² (of which > 6 m from any polygon ${(onlyVoidFar * A).toFixed(0)} m²)`);
  const by = {}; for (const p of polys) { const lv = [], meth = {}; for (const r of p.rings) for (const v of r) { if (!ins(v)) continue; const w = t.waterAt(v.x, v.z); meth[w.method] = (meth[w.method] || 0) + 1; if (w.level === w.level) lv.push(w.level); } if (lv.length < 8) continue; (by[p.cls] = by[p.cls] || []).push(`${lv.length}v ${f2(pct(lv, 0.05))}/${f2(pct(lv, 0.5))}/${f2(pct(lv, 0.95))} ${JSON.stringify(meth)}`); }
  for (const k of Object.keys(by)) console.log(`  waterAt per polygon vertex [${k}] (n, p05/p50/p95, method): ` + by[k].slice(0, 9).join(' | '));
}
