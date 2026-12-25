import { makeTerrain, load, loadAround, geo, M, QUALITY } from './tnode.mjs';
import { createRequire } from 'module'; const require = createRequire(import.meta.url); const L = require('./lib.cjs');
const t = await makeTerrain();
console.log('affine projection used:', !!t._p, ' z', t.z, ' px size at origin', t.pixelSize(0, 0).toFixed(4));
const P = [['東京駅丸の内', 35.68120, 139.76620, 3.0], ['新宿駅東口', 35.69090, 139.70130, 38.5], ['渋谷ハチ公前', 35.65905, 139.70060, 15.4], ['道玄坂上', 35.65720, 139.69570, 35.6], ['高尾山頂', 35.62510, 139.24370, 599], ['江東区東砂', 35.67300, 139.83900, -2.5], ['奥多摩駅', 35.80930, 139.09680, 339.5]];
for (const [n, lat, lon, exp] of P) {
  const c = await loadAround(t, lon, lat, 60);
  const h = t.heightAt(c.x, c.z), ref1 = await L.sampleLayer('dem1a_png', 15, lon, lat), ref5 = await L.sampleLayer('dem5a_png', 15, lon, lat), n1 = t.geoidAt(lon, lat);
  console.log(n, 'heightAt', h.toFixed(2), 'lib.cjs dem1a', ref1 === ref1 ? ref1.toFixed(2) : 'nodata', 'dem5a', ref5 === ref5 ? ref5.toFixed(2) : 'nodata', 'expected≈', exp, 'q', t.qualityAt(c.x, c.z), 'geoid', n1.toFixed(3));
}
// exactness of the mapping: heightAt at pixel centres must equal the pixel values; across a tile seam it must be continuous
{ const c = await loadAround(t, 139.7006, 35.65905, 1200); const pc = t.worldToPixel(c.x, c.z); let maxd = 0, n = 0;
  for (let dj = -300; dj <= 300; dj += 7) for (let di = -300; di <= 300; di += 7) { const i = pc.i + di, j = pc.j + dj, w = t.pixelToWorld(i, j), [v] = await M.px(i, j); const d = Math.abs(t.heightAt(w.x, w.z) - v); if (d > maxd) maxd = d; n++; }
  console.log('pixel centres:', n, 'samples, max |heightAt − pixel| =', maxd.toExponential(2));
  // round trip world→pixel→world
  const w = t.pixelToWorld(pc.i, pc.j), b = t.worldToPixel(w.x, w.z); console.log('round trip pixel', pc.i === b.i && pc.j === b.j);
  // seam continuity: step across the tile border in 1 cm steps
  const ti = (pc.i >> 8) * 256, wa = t.pixelToWorld(ti - 1, pc.j), wb = t.pixelToWorld(ti, pc.j); let maxStep = 0, prev = null;
  for (let k = 0; k <= 400; k++) { const x = wa.x + (wb.x - wa.x) * k / 400, h = t.heightAt(x, wa.z); if (prev !== null) maxStep = Math.max(maxStep, Math.abs(h - prev)); prev = h; }
  console.log('across a tile seam: pixel values', (await M.px(ti - 1, pc.j))[0].toFixed(2), (await M.px(ti, pc.j))[0].toFixed(2), 'max step per', ((wb.x - wa.x) / 400 * 100).toFixed(2), 'cm =', maxStep.toFixed(4));
  // grid(): shared edges identical, values equal heightAt
  const g1 = t.grid(c.x - 124, c.z - 124, c.x + 124, c.z + 124, 4, { voids: true }), g2 = t.grid(c.x + 124, c.z - 124, c.x + 372, c.z + 124, 4); let same = true, eq = true;
  for (let j = 0; j < g1.nz; j++) if (g1.data[j * g1.nx + g1.nx - 1] !== g2.data[j * g2.nx]) same = false;
  for (let j = 0; j < g1.nz; j += 5) for (let i = 0; i < g1.nx; i += 5) if (Math.abs(g1.data[j * g1.nx + i] - t.heightAt(g1.x0 + i * g1.dx, g1.z0 + j * g1.dz)) > 1e-4) eq = false;
  console.log('grid', g1.nx, 'x', g1.nz, 'dx', g1.dx.toFixed(3), 'quality', g1.quality, 'min/max', g1.min.toFixed(2), g1.max.toFixed(2), 'shared edge identical', same, 'equals heightAt', eq);
  const t0 = performance.now(); let s = 0; for (let k = 0; k < 2e6; k++) s += t.heightAt(c.x + (k % 1000) * 0.5 - 250, c.z + ((k / 1000) | 0) * 0.25 - 250); const dt = performance.now() - t0;
  console.log('heightAt speed', (dt / 2e6 * 1e9).toFixed(0), 'ns per call (Node)'); const t1 = performance.now(); for (let k = 0; k < 20; k++) t.grid(c.x - 124, c.z - 124, c.x + 124, c.z + 124, 2); console.log('grid 248 m @2 m (125x125):', ((performance.now() - t1) / 20).toFixed(2), 'ms');
  console.log('unloaded position → heightAt', t.heightAt(c.x + 50000, c.z), 'quality', t.qualityAt(c.x + 50000, c.z), 'isReady', t.isReady(c.x - 100, c.z - 100, c.x + 100, c.z + 100), t.isReady(c.x + 49000, c.z, c.x + 50000, c.z + 10)); }
