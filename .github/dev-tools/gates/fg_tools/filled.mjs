// filled.mjs name:lat,lon …: metres of way raised to the street beside them (ramps), by class
import { makeWorld, geo, ROOT } from './wn.mjs';
const { Streets } = await import(ROOT + '/js/streets.js?' + (globalThis.VQ || 'v=4'));
for (const a of process.argv.slice(2)) {
  const [nm, ll] = a.split(':'), [lat, lon] = ll.split(',').map(Number), M = await makeWorld(), W = M.W, tl = await M.at(lat, lon, 1), S = {}; let pieces = [];
  let st = null; const d0 = Streets.prototype.divide; Streets.prototype.divide = function (m) { st = this; return d0.call(this, m); };
  for (let cy = 0; cy < 8; cy++) for (let cx = 0; cx < 8; cx++) { st = null; const c = M.cell(tl.tx * 8 + cx, tl.ty * 8 + cy); if (!st) continue; for (const w of st.list) { const mid = [(w.rd.x0 + w.rd.x1) / 2, (w.rd.z0 + w.rd.z1) / 2]; if (mid[0] < c.x0 || mid[0] >= c.x1 || mid[1] < c.z0 || mid[1] >= c.z1) continue; let m = 0, up = 0; for (let i = 0; i < w.y.length; i++) { st.level(w, Math.min(w.len, i * 2)); if (w.f[i] > 0.1) { m += 2; up = Math.max(up, w.y[i] - st._centre(w, Math.min(w.len, i * 2))); } } if (m) { const k = w.rd.cls + (w.rd.layer < 0 ? ' L-' : ''); S[k] = (S[k] || 0) + m; pieces.push([up, m, k, mid]); } } }
  Streets.prototype.divide = d0; pieces.sort((p, q) => q[0] - p[0]);
  console.log(nm, JSON.stringify(S), pieces.slice(0, 5).map(([u, m, k, p]) => { const g = geo.worldToLonLat(p[0], p[1]); return u.toFixed(1) + ' m up over ' + m + ' m ' + k + ' ' + g.lat.toFixed(5) + ',' + g.lon.toFixed(5); }).join(' | '));
}
process.exit(0);
