// Are the false mounds a matter of direction? All ground (not only streets) within 25 m of a scarp: drawn ground against data on a 3 m grid, by the direction of the scarp.
import { makeWorld, geo } from '/tmp/claude-0/s/543019230490/scratchpad/tw/tools/wn.mjs';
const K = 8, sum = {};
for (const a of process.argv.slice(2)) {
  const [nm, ll] = a.split(':'), [lat, lon] = ll.split(',').map(Number), M = await makeWorld(), W = M.W, tl = await M.at(lat, lon, 1), cells = [];
  for (let cy = 0; cy < K; cy++) for (let cx = 0; cx < K; cx++) { try { const c = M.cell(tl.tx * K + cx, tl.ty * K + cy); cells.push(c); W.cells.set(c.gx * 1048576 + c.gy, c); } catch (e) { } }
  const t = M.t, B = [0, 1, 2, 3].map(() => ({ n: 0, up1: 0, up2: 0, dn1: 0, sq: 0 }));
  for (const c of cells) for (let z = c.z0 + 1; z < c.z1; z += 3) for (let x = c.x0 + 1; x < c.x1; x += 3) {
    const gx = (t.heightAt(x + 6, z) - t.heightAt(x - 6, z)) / 12, gz = (t.heightAt(x, z + 6) - t.heightAt(x, z - 6)) / 12, s = Math.hypot(gx, gz); if (!(s > 0.3) || W._wetAt(x, z)) continue;
    // direction of the contour: angle of the gradient mod 180 → 0 E–W gradient, 45 = gradient towards SE/NW (contour NE–SW), 90 N–S, 135 = gradient NE/SW (contour NW–SE)
    let an = Math.atan2(gz, gx) * 180 / Math.PI; an = ((an % 180) + 180) % 180; const k = Math.round(an / 45) % 4, e = W.terrainY(x, z) - t.heightAt(x, z), b = B[k]; b.n++; b.sq += e * e; if (e > 1) b.up1++; if (e > 2) b.up2++; if (e < -1) b.dn1++;
  }
  const NM = ['contour N–S', 'contour NE–SW', 'contour E–W', 'contour NW–SE']; console.log(nm);
  B.forEach((b, k) => { console.log('   ', NM[k].padEnd(14), 'steep points', String(b.n).padStart(6), 'rms', Math.sqrt(b.sq / b.n).toFixed(2), 'm  > +1 m', (b.up1 / b.n * 100).toFixed(1), '%  > +2 m', (b.up2 / b.n * 100).toFixed(1), '%  < -1 m', (b.dn1 / b.n * 100).toFixed(1), '%'); const s = sum[k] || (sum[k] = { n: 0, up1: 0, up2: 0, dn1: 0, sq: 0 }); for (const q in s) s[q] += b[q]; });
}
console.log('ALL'); for (const k in sum) { const b = sum[k]; console.log('   ', k, b.n, 'rms', Math.sqrt(b.sq / b.n).toFixed(2), '+1', (b.up1 / b.n * 100).toFixed(1), '+2', (b.up2 / b.n * 100).toFixed(1), '-1', (b.dn1 / b.n * 100).toFixed(1)); }
process.exit(0);
