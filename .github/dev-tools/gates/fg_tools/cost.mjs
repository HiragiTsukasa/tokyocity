// cost.mjs name:lat,lon …: per tile the ground triangles, the size of the lattices, the time of _surface, and how far the ground lies from the data by the distance from a street
import { makeWorld, geo, ROOT } from './wn.mjs';
const LAT = await import(ROOT + '/js/lattice.js?' + (globalThis.VQ || 'v=4'));
const K = 8, T = { cells: 0, tris: 0, blocks: 0, fine: 0, ms: 0 }, HIST = [0, 0, 0, 0].map(() => ({ n: 0, a: 0, b1: 0, b2: 0 }));
for (const a of process.argv.slice(2)) {
  const [nm, ll] = a.split(':'), [lat, lon] = ll.split(',').map(Number), M = await makeWorld(), W = M.W, tl = await M.at(lat, lon, 1); let tris = 0, blocks = 0, fine = 0, ms = 0, worst = 0, wt = 0; const cells = [];
  const S0 = W._surface; W._surface = function* (c) { const g = S0.call(this, c); let r, t = 0; do { const q = performance.now(); r = g.next(); t += performance.now() - q; } while (!r.done); ms += t; worst = Math.max(worst, t); };
  for (let cy = 0; cy < K; cy++) for (let cx = 0; cx < K; cx++) { const c = M.cell(tl.tx * K + cx, tl.ty * K + cy); cells.push(c); let n = 0; LAT.forEachTriangle(c.lat, () => { n++; }); tris += n; wt = Math.max(wt, n); blocks += c.lat.blocks; if (c.lat.n > 32) fine++; }
  // the ground against the data by the distance beyond the edge of the nearest street: 0–3, 3–8, 8–16, 16–30 m
  const H = [0, 0, 0, 0].map(() => ({ n: 0, a: 0, b1: 0, b2: 0 })); let seed = 5; const rnd = () => (seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff;
  for (const c of cells) {
    const rs = c.roads.filter((r) => !r.tunnel && !r.elev && !(r.di >= 0) && !['path', 'rail', 'transit'].includes(r.cls) && r.width >= 2.5);
    for (let q = 0; q < 700; q++) {
      const x = c.x0 + (c.x1 - c.x0) * rnd(), z = c.z0 + (c.z1 - c.z0) * rnd(); let e = 1e9;
      for (const r of rs) { const p = r.pts, o = r.width / 2 + r.sidewalk; if (x < r.x0 - 45 || x > r.x1 + 45 || z < r.z0 - 45 || z > r.z1 + 45) continue; for (let i = 0; i + 3 < p.length; i += 2) { const ex = p[i + 2] - p[i], ez = p[i + 3] - p[i + 1], l2 = ex * ex + ez * ez || 1, t = Math.max(0, Math.min(1, ((x - p[i]) * ex + (z - p[i + 1]) * ez) / l2)); e = Math.min(e, Math.hypot(p[i] + ex * t - x, p[i + 1] + ez * t - z) - o); } }
      const b = e < 0 ? -1 : e < 3 ? 0 : e < 8 ? 1 : e < 16 ? 2 : e < 30 ? 3 : -1; if (b < 0) continue;
      const d = Math.abs(c.lat.heightAt(x, z) - M.t.heightAt(x, z)); if (M.t.isVoid(x, z)) continue; H[b].n++; H[b].a += d; if (d > 1) H[b].b1++; if (d > 2) H[b].b2++;
    }
  }
  const h = H.map((b, i) => { for (const k in b) HIST[i][k] += b[k]; return (b.a / b.n).toFixed(3) + '/' + (b.b1 / b.n * 100).toFixed(1) + '/' + (b.b2 / b.n * 100).toFixed(1); }).join('  ');
  T.cells += 64; T.tris += tris; T.blocks += blocks; T.fine += fine; T.ms += ms;
  console.log(nm.padEnd(11), 'tris/cell', (tris / 64).toFixed(0).padStart(5), 'most', wt, 'blocks/cell', (blocks / 64).toFixed(0).padStart(4), 'cells with finer blocks', fine, '| _surface ms/cell', (ms / 64).toFixed(1), 'worst', worst.toFixed(0), '| off the data: mean m / % > 1 m / % > 2 m at 0-3, 3-8, 8-16, 16-30 m from a street:', h);
}
console.log('ALL tris/cell', (T.tris / T.cells).toFixed(0), 'blocks/cell', (T.blocks / T.cells).toFixed(0), 'finer', T.fine, 'of', T.cells, 'ms/cell', (T.ms / T.cells).toFixed(1), '|', HIST.map((b) => (b.a / b.n).toFixed(3) + '/' + (b.b1 / b.n * 100).toFixed(2) + '/' + (b.b2 / b.n * 100).toFixed(2)).join('  '));
process.exit(0);
