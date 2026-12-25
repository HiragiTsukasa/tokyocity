// fill.mjs x,z [n]: how the filling of the ramp nearest to a place comes about, station by station
import { makeWorld, geo, ROOT } from './wn.mjs';
const { Streets } = await import(ROOT + '/js/streets.js?' + (globalThis.VQ || 'v=4'));
const [x, z] = process.argv[2].split(',').map(Number), g = geo.worldToLonLat(x, z), M = await makeWorld(), W = M.W; await M.at(g.lat, g.lon, 1); const c0 = { ...W._cellCoord(x, z) };
let st = null; const d0 = Streets.prototype.divide; Streets.prototype.divide = function (m) { st = this; return d0.call(this, m); }; M.cell(c0.gx, c0.gy); Streets.prototype.divide = d0;
const L = []; for (const w of st.all) { let b = 1e9; for (let s = 0; s <= w.len; s += 1) { const q = st._place(w, s); b = Math.min(b, Math.hypot(q.x - x, q.z - z)); } if (st._dive(w, 0) < 400 || st._dive(w, w.len) < 400) L.push([b, w]); }
L.sort((a, b) => a[0] - b[0]);
for (const [d, w] of L.slice(0, +(process.argv[3] || 2))) {
  console.log(`way ${w.rd.cls} L${w.rd.layer} at ${d.toFixed(1)} m, len ${w.len.toFixed(0)} hw ${w.hw} d0 ${w.d0.toFixed(0)} d1 ${w.d1.toFixed(0)}`);
  for (let s = 0; s <= w.len; s += 4) {
    const y = st._bare(w, s), q = { ...st._place(w, s) }, P = []; let a = -1e9, b = -1e9; for (let d = w.hw + 4; d <= w.hw + 20; d += 4) { a = Math.max(a, st.demY(q.x + q.tz * d, q.z - q.tx * d)); b = Math.max(b, st.demY(q.x - q.tz * d, q.z + q.tx * d)); }
    st._beside(w, q.x, q.z, q.tx, q.tz, 14, 50, (V, at, gap, past) => P.push(`${V.rd.cls}${V.low ? '(low)' : ''} bare ${st._bare(V, at).toFixed(1)} gap ${gap.toFixed(1)} past ${(past || 0).toFixed(0)}`));
    console.log(`  s ${s} bare ${y.toFixed(1)} level ${st.level(w, s).toFixed(1)} f ${w.f[Math.round(s / 2)].toFixed(2)} banks ${a.toFixed(1)}/${b.toFixed(1)} | ${P.join(' | ')}`);
  }
}
process.exit(0);
