// fg.mjs [part n/of] : the 256 places where the survey holds a deck as ground: how high the street below it lies in the game, against the true ground there
import fs from 'fs';
import { makeWorld, geo, ROOT } from './wn.mjs';
const P = JSON.parse(fs.readFileSync('/tmp/claude-0/s/543019230490/scratchpad/st/sd-levels/out/dev-tools/falseground.json', 'utf8')).places;
const [pn, po] = (process.argv[2] || '1/1').split('/').map(Number), out = [];
const by = new Map(); P.forEach((p, i) => { const g = geo.worldToLonLat(p[0], p[1]), n = 2 ** 14, tx = Math.floor((g.lon + 180) / 360 * n), r = g.lat * Math.PI / 180, ty = Math.floor((1 - Math.log(Math.tan(r) + 1 / Math.cos(r)) / Math.PI) / 2 * n), k = tx + '/' + ty; (by.get(k) || by.set(k, []).get(k)).push([p, g, i]); });
let q = 0; const keys = [...by.keys()].sort();
for (const k of keys) {
  if (q++ % po !== pn - 1) continue;
  const L = by.get(k), M = await makeWorld(), W = M.W; let ok = true;
  try { await M.at(L[0][1].lat, L[0][1].lon, 1); } catch (e) { console.log('no data', k, e.message); continue; }
  for (const [p, g, i] of L) {
    const c0 = { ...W._cellCoord(p[0], p[1]) }; let c; try { c = M.cell(c0.gx, c0.gy); } catch (e) { continue; }
    W.cells.set(c0.gx * 1048576 + c0.gy, c);
    // the street whose footprint holds the place (or passes within 6 m of it)
    let b = null; for (const r of c.roads) { if (r.tunnel || r.elev || r.di >= 0 || ['path', 'rail', 'transit'].includes(r.cls)) continue; const a = r.pts, o = r.width / 2 + r.sidewalk; for (let s = 0; s + 3 < a.length; s += 2) { const ex = a[s + 2] - a[s], ez = a[s + 3] - a[s + 1], l2 = ex * ex + ez * ez || 1, t = Math.max(0, Math.min(1, ((p[0] - a[s]) * ex + (p[1] - a[s + 1]) * ez) / l2)), x = a[s] + ex * t, z = a[s + 1] + ez * t, d = Math.hypot(x - p[0], z - p[1]) - o; if (d < 6 && (!b || d < b.d)) b = { d, x, z, cls: r.cls, r, ux: ex / Math.sqrt(l2), uz: ez / Math.sqrt(l2) }; } }
    const h = W.terrainY(p[0], p[1]);
    if (!b) { out.push([i, null, h, p]); continue; }
    const y = W.terrainY(b.x, b.z), e = b.r.width / 2 - 0.4, y0 = W.terrainY(b.x + b.uz * e, b.z - b.ux * e), y1 = W.terrainY(b.x - b.uz * e, b.z + b.ux * e);
    out.push([i, y, h, p, b.cls, +(Math.abs(y0 - y1) / (2 * e)).toFixed(3), +M.t.heightAt(b.x, b.z).toFixed(2), +b.d.toFixed(1), +b.x.toFixed(1), +b.z.toFixed(1)]);
  }
}
fs.writeFileSync(process.env.OUT || '../out/fg.json', JSON.stringify(out));
const S = out.filter((o) => o[1] !== null && o[1] === o[1]), er = S.map((o) => o[1] - o[3][3]);
console.log(ROOT, 'places', out.length, 'with a street', S.length, '| street above the true ground by > 1 m:', er.filter((v) => v > 1).length, '> 2 m:', er.filter((v) => v > 2).length, '> 3 m:', er.filter((v) => v > 3).length, 'below it by > 1 m:', er.filter((v) => v < -1).length, '| tilted > 10 %:', S.filter((o) => o[5] > 0.1).length, '> 20 %:', S.filter((o) => o[5] > 0.2).length, '| data itself above by > 1 m:', S.filter((o) => o[6] - o[3][3] > 1).length, '> 2 m:', S.filter((o) => o[6] - o[3][3] > 2).length);
process.exit(0);
