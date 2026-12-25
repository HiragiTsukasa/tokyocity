// who.mjs x,z [x,z …]: which ways claim a place, with the rank js/streets.js gives them (its formulas, _trace)
import { makeWorld, geo, ROOT } from './wn.mjs';
const { Streets } = await import(ROOT + '/js/streets.js?' + (globalThis.VQ || 'v=4'));
const P = process.argv.slice(2).map((s) => s.split(',').map(Number)), M = await makeWorld(), ll = geo.worldToLonLat(P[0][0], P[0][1]); await M.at(ll.lat, ll.lon, 1); const W = M.W;
let S = null; const d0 = Streets.prototype.divide; Streets.prototype.divide = function (m) { S = this; return d0.call(this, m); };
const c0 = { ...W._cellCoord(P[0][0], P[0][1]) }, c = M.cell(c0.gx, c0.gy); W.cells.set(c0.gx * 1048576 + c0.gy, c);
console.log('side', S.side.toFixed(2));
for (const [x, z] of P) {
  console.log(`== ${x},${z} ground ${W.terrainY(x, z).toFixed(2)} data ${M.t.heightAt(x, z).toFixed(2)}`); const L = [];
  for (const w of S.list) for (let s = 0; s + 1 < w.n; s++) {
    const p = w.p, ax = p[s * 2], az = p[s * 2 + 1], bx = p[s * 2 + 2], bz = p[s * 2 + 3], dx = bx - ax, dz = bz - az, L1 = Math.hypot(dx, dz); if (L1 < 1e-3) continue; const tx = dx / L1, tz = dz / L1, rim = S.side * Math.max(Math.abs(tx), Math.abs(tz)) + 0.02, end0 = s === 0 && (w.cap & 1), end1 = s + 2 === w.n && (w.cap & 2);
    const qx = x - ax, qz = z - az, cr = qx * tz - qz * tx, side = cr > 0 ? cr - w.l : -cr - w.r; let t = (qx * tx + qz * tz) / L1, past = 0, d = side;
    if (t < 0) { if (end0) past = -t * L1; else d = Math.hypot(qx, qz) - (cr > 0 ? w.l : w.r); t = 0; } else if (t > 1) { if (end1) past = (t - 1) * L1; else d = Math.hypot(x - bx, z - bz) - (cr > 0 ? w.l : w.r); t = 1; }
    if (d > 13.5 || past > 2) continue; const at = w.cum[s] + t * L1, last = (w.cap & 1 && at < rim) || (w.cap & 2 && w.len - at < rim); let r = 7; if (last && d <= 0) r = 0; else if (past > 0) d = Math.max(d, 0) + past; if (r === 7 && d <= rim) r = (w.low || S._dive(w, at) < 200 ? 4 : 1) + (past > 0 || S._raised(w, at) ? 0 : d > 0 ? 2 : Math.abs(cr) > w.hw ? 1 : 0);
    L.push([r, d, `rank ${r} d ${d.toFixed(2)} past ${past.toFixed(2)} at ${at.toFixed(1)}/${w.len.toFixed(1)} level ${S.level(w, at).toFixed(2)} cap ${w.cap} raised ${S._raised(w, at)} ${w.rd.cls} L${w.rd.layer} w ${w.rd.width.toFixed(1)} sw ${w.rd.sidewalk} (${p[0].toFixed(1)}, ${p[1].toFixed(1)}) → (${p[w.n * 2 - 2].toFixed(1)}, ${p[w.n * 2 - 1].toFixed(1)})`]);
  }
  L.sort((a, b) => a[0] - b[0] || a[1] - b[1]); for (const l of L.slice(0, 5)) console.log('  ', l[2]);
}
process.exit(0);
