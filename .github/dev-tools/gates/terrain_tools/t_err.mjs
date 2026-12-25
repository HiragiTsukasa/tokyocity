// How good is the zoom-15 data, and a mesh of step s built from it, against the 1 m model (zoom 17)?
import { makeTerrain, load, geo } from './tnode.mjs';
import { createRequire } from 'module'; const require = createRequire(import.meta.url); const L = require('./lib.cjs');
const AREAS = [['平地 銀座', 35.6717, 139.7650], ['平地 浅草', 35.7120, 139.7950], ['坂 渋谷道玄坂', 35.6580, 139.6975], ['坂 神楽坂', 35.7018, 139.7390], ['谷 御茶ノ水', 35.7000, 139.7655], ['台地 目白台', 35.7135, 139.7240],
  ['多摩 八王子駅', 35.6560, 139.3390], ['多摩丘陵 多摩センター', 35.6235, 139.4240], ['山 高尾山口', 35.6310, 139.2680], ['山 奥多摩', 35.8085, 139.0965], ['山 雲取山', 35.8555, 138.9440]];
const t = await makeTerrain(); const half = 150, STEPS = [2, 4, 6, 8, 12, 16, 24];
const st = (a) => { const s = Float64Array.from(a).sort(), n = s.length; let q = 0; for (const v of s) q += v * v; return [Math.sqrt(q / n), s[Math.floor(n * 0.5)], s[Math.floor(n * 0.95)], s[Math.floor(n * 0.99)], s[n - 1]]; };
console.log('area | relief m, mean slope % | z15 heightAt vs 1 m model: rms/p50/p95/p99/max |err| | rms of a mesh of step s (bilinear cells) vs 1 m model, s = ' + STEPS.join(', ') + ' m');
for (const [name, lat, lon] of AREAS) {
  const c = geo.lonLatToWorld(lon, lat); await load(t, c.x - half - 40, c.z - half - 40, c.x + half + 40, c.z + half + 40);
  const pts = []; for (let z = -half; z <= half; z += 2) for (let x = -half; x <= half; x += 2) pts.push([c.x + x + 0.37, c.z + z + 0.61]);
  const truth = await Promise.all(pts.map(([x, z]) => { const ll = geo.worldToLonLat(x, z); return L.sampleLayer('dem1a_png', 17, ll.lon, ll.lat, true); }));
  const e15 = [], es = STEPS.map(() => []); let mn = 1e9, mx = -1e9, sl = 0, sn = 0;
  pts.forEach(([x, z], k) => { const tr = truth[k]; if (!(tr === tr) || t.isVoid(x, z)) return; const h = t.heightAt(x, z); e15.push(Math.abs(h - tr)); mn = Math.min(mn, tr); mx = Math.max(mx, tr);
    sl += Math.hypot(t.heightAt(x + 4, z) - t.heightAt(x - 4, z), t.heightAt(x, z + 4) - t.heightAt(x, z - 4)) / 8; sn++;
    STEPS.forEach((s, si) => { const gx = Math.floor(x / s) * s, gz = Math.floor(z / s) * s, fu = (x - gx) / s, fv = (z - gz) / s; const m = (t.heightAt(gx, gz) * (1 - fu) + t.heightAt(gx + s, gz) * fu) * (1 - fv) + (t.heightAt(gx, gz + s) * (1 - fu) + t.heightAt(gx + s, gz + s) * fu) * fv; es[si].push(Math.abs(m - tr)); }); });
  const a = st(e15); console.log(`${name} | ${(mx - mn).toFixed(0)}, ${(100 * sl / sn).toFixed(1)} | ${a.map((v) => v.toFixed(2)).join('/')} | ${es.map((e) => st(e)[0].toFixed(2)).join(', ')}`);
}
