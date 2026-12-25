// border.mjs name:lat,lon …: do neighbouring cells of a tile have the same ground along their common border? also NaN and the size of the lattices
import { makeWorld, ROOT } from './wn.mjs';
const K = 8; let bad = 0, n = 0, worst = 0, nan = 0;
for (const a of process.argv.slice(2)) {
  const [nm, ll] = a.split(':'), [lat, lon] = ll.split(',').map(Number), M = await makeWorld(), W = M.W, tl = await M.at(lat, lon, 1), C = new Map(); let b0 = bad, w0 = 0, wx = null;
  // one row and column beyond the tile: borders between map tiles too
  for (let cy = -1; cy <= K; cy++) for (let cx = -1; cx <= K; cx++) { const gx = tl.tx * K + cx, gy = tl.ty * K + cy, c = M.cell(gx, gy); C.set(gx + ',' + gy, c); for (const v of c.lat.h) if (!(v === v)) nan++; }
  for (const c of C.values()) for (const [dx, dy] of [[1, 0], [0, 1]]) {
    const d = C.get((c.gx + dx) + ',' + (c.gy + dy)); if (!d) continue;
    for (let q = 0; q <= 1024; q++) { const f = q / 1024, x = dx ? c.x1 : c.x0 + (c.x1 - c.x0) * f, z = dx ? c.z0 + (c.z1 - c.z0) * f : c.z1; const e = Math.abs(c.lat.heightAt(x, z) - d.lat.heightAt(x, z)); n++; if (e > 0.002) { bad++; if (e > w0) { w0 = e; wx = [x, z, c.gx, c.gy, dx, dy, c.lat.n, d.lat.n]; } } }
  }
  worst = Math.max(worst, w0); console.log(nm.padEnd(11), 'places on borders that differ:', bad - b0, 'worst', w0.toFixed(3), wx ? wx.map((v) => +v.toFixed(1)).join(' ') : '');
}
console.log('ALL', n, 'places, differing', bad, 'worst', worst.toFixed(3), 'NaN nodes', nan); process.exit(0);
