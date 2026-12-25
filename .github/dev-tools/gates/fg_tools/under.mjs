// under.mjs idx,idx,… : why does the street at a place of the false-ground list (out/fg_v4.json) still stand on it? profile along the street
import fs from 'fs';
import { makeWorld, geo, ROOT } from './wn.mjs';
const { Streets } = await import(ROOT + '/js/streets.js?' + (globalThis.VQ || 'v=4'));
const R = JSON.parse(fs.readFileSync('/tmp/claude-0/s/543019230490/scratchpad/fg/out/fg_v4.json', 'utf8')), by = new Map(R.map((r) => [r[0], r]));
for (const i of process.argv[2].split(',').map(Number)) {
  const r = by.get(i), p = r[3], g = geo.worldToLonLat(p[0], p[1]);
  try {
  const M = await makeWorld(), W = M.W; await M.at(g.lat, g.lon, 1); const c0 = { ...W._cellCoord(r[8], r[9]) };
  let st = null; const d0 = Streets.prototype.divide; Streets.prototype.divide = function (m) { st = this; return d0.call(this, m); }; const c = M.cell(c0.gx, c0.gy); Streets.prototype.divide = d0; W.cells.set(c0.gx * 1048576 + c0.gy, c);
  if (!st) { console.log('#' + i, 'no streets object'); continue; }
  let b = null; for (const w of st.list) { if (w.rd.cls !== r[4]) continue; for (let s = 0; s <= w.len; s += 1) { const q = st._place(w, s), d = Math.hypot(q.x - r[8], q.z - r[9]); if (!b || d < b.d) b = { d, w, s }; } }
  if (!b) { console.log('#' + i, 'way not found'); continue; }
  const w = b.w, U = st._under(w), q = { ...st._place(w, b.s) };
  console.log(`#${i} ${r[4]} "${w.rd.name || ''}" at ${r[8]},${r[9]} (${g.lat.toFixed(5)},${g.lon.toFixed(5)}) true ${p[3]} deck ${p[2]} n${p[4]} street now ${r[1].toFixed(2)} | way len ${w.len.toFixed(0)} s ${b.s} w ${w.rd.width.toFixed(1)} cap ${w.cap} layer ${w.rd.layer} U ${U.map((v) => v.toFixed(1)).join(' ')}`);
  const ov = []; for (const v of st.over) { let bd = 1e9, sn = 0; for (let k = 0; k + 3 < v.pts.length; k += 2) { const ex = v.pts[k + 2] - v.pts[k], ez = v.pts[k + 3] - v.pts[k + 1], l2 = ex * ex + ez * ez; if (l2 < 1e-6) continue; const t = Math.max(0, Math.min(1, ((q.x - v.pts[k]) * ex + (q.z - v.pts[k + 1]) * ez) / l2)), d = Math.hypot(v.pts[k] + ex * t - q.x, v.pts[k + 1] + ez * t - q.z); if (d < bd) { bd = d; sn = Math.abs(ex * q.tz - ez * q.tx) / Math.sqrt(l2); } } if (bd < 60) ov.push(`${v.cls} L${v.layer}${v.elev ? ' elev' : ''} w${v.width.toFixed(1)} d${bd.toFixed(0)} sin${sn.toFixed(2)}`); }
  console.log('   over:', ov.slice(0, 8).join(' | ') || 'NONE');
  const ra = []; for (const l of c.rails || []) { let bd = 1e9, sn = 0; const v = l; for (let k = 0; k + 3 < v.pts.length; k += 2) { const ex = v.pts[k + 2] - v.pts[k], ez = v.pts[k + 3] - v.pts[k + 1], l2 = ex * ex + ez * ez; if (l2 < 1e-6) continue; const t = Math.max(0, Math.min(1, ((q.x - v.pts[k]) * ex + (q.z - v.pts[k + 1]) * ez) / l2)), d = Math.hypot(v.pts[k] + ex * t - q.x, v.pts[k + 1] + ez * t - q.z); if (d < bd) { bd = d; sn = Math.abs(ex * q.tz - ez * q.tx) / Math.sqrt(l2); } } if (bd < 30) ra.push(`${l.cls || 'rail'} L${l.layer} ${l.elev ? 'elev' : ''}${l.tunnel ? 'tun' : ''} d${bd.toFixed(0)} sin${sn.toFixed(2)}`); }
  if (!ov.length) console.log('   rails:', ra.slice(0, 6).join(' | ') || 'none');
  let a = '   s    ', e = '   data ', f = '   game ', h = '   lev  ';
  for (let s = b.s - 60; s <= b.s + 60; s += 5) { const v = st._place(w, s), x = v.x, z = v.z; a += String(Math.round(s - b.s)).padStart(6); e += M.t.heightAt(x, z).toFixed(1).padStart(6); f += W.terrainY(x, z).toFixed(1).padStart(6); h += (s >= 0 && s <= w.len ? st.level(w, s).toFixed(1) : '-').padStart(6); }
  console.log(a + '\n' + e + '\n' + f + '\n' + h);
  } catch (err) { console.log('#' + i, err.message); }
}
process.exit(0);
