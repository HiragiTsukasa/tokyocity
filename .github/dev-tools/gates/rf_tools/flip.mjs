// How much of the false mounds beside streets goes away if every smallest quad is split along the diagonal that fits the data better?
import { makeWorld, geo } from '/tmp/claude-0/s/543019230490/scratchpad/tw/tools/wn.mjs';
const K = 8, tot = { st: 0, up: 0, alt: 0, up2: 0, alt2: 0, quads: 0, flips: 0 };
for (const a of process.argv.slice(2)) {
  const [nm, ll] = a.split(':'), [lat, lon] = ll.split(',').map(Number), M = await makeWorld(), W = M.W, tl = await M.at(lat, lon, 1), cells = [];
  for (let cy = 0; cy < K; cy++) for (let cx = 0; cx < K; cx++) { try { const c = M.cell(tl.tx * K + cx, tl.ty * K + cy); cells.push(c); W.cells.set(c.gx * 1048576 + c.gy, c); } catch (e) { } }
  const t = M.t, memo = new Map();
  const quad = (c, i, j) => { const k = c.gx + '/' + c.gy + '/' + i + '/' + j; let q = memo.get(k); if (q) return q; const h = (c.x1 - c.x0) / 32, e = 1e-3, Y = (p, r) => W.terrainY(Math.min(c.x1 - e, Math.max(c.x0 + e, c.x0 + p * h)), Math.min(c.z1 - e, Math.max(c.z0 + e, c.z0 + r * h)));
    q = { a: Y(i, j), b: Y(i + 1, j), c: Y(i, j + 1), d: Y(i + 1, j + 1), h }; let e0 = 0, e1 = 0; for (let u = 0.125; u < 1; u += 0.25) for (let v = 0.125; v < 1; v += 0.25) { const D = t.heightAt(c.x0 + (i + u) * h, c.z0 + (j + v) * h); const y0 = cur(q, u, v), y1 = alt(q, u, v); e0 += (y0 - D) ** 2; e1 += (y1 - D) ** 2; } q.flip = e1 < e0 * 0.98; q.e0 = e0; q.e1 = e1; memo.set(k, q); if (Math.abs(q.a + q.d - q.b - q.c) > 0.5) { tot.quads++; if (q.flip) tot.flips++; } return q; };
  const cur = (q, u, v) => u >= v ? q.a + u * (q.b - q.a) + v * (q.d - q.b) : q.a + v * (q.c - q.a) + u * (q.d - q.c), alt = (q, u, v) => u + v <= 1 ? q.a + u * (q.b - q.a) + v * (q.c - q.a) : q.d + (1 - u) * (q.c - q.d) + (1 - v) * (q.b - q.d);
  let st = 0, up = 0, al = 0, up2 = 0, al2 = 0, chk = 0;
  for (const c of cells) for (const r of c.roads) {
    if (r.tunnel || r.elev || ['path', 'rail', 'transit', 'motorway'].includes(r.cls) || r.di >= 0) continue;
    const q = r.pts; for (let i = 0; i + 3 < q.length; i += 2) { const ex = q[i + 2] - q[i], ez = q[i + 3] - q[i + 1], l = Math.hypot(ex, ez), n = Math.floor(l / 4); for (let k = 0; k <= n; k++) { const f = l ? Math.min(1, k * 4 / l) : 0, x = q[i] + ex * f, z = q[i + 1] + ez * f, nx = ez / l, nz = -ex / l; if (x < c.x0 || x >= c.x1 || z < c.z0 || z >= c.z1) continue; const dc = t.heightAt(x, z);
      for (const s of [-1, 1]) { const hw = r.width / 2 + r.sidewalk; let hi = 0, ha = 0; for (const o of [0.5, 2, 4]) { const px = x + nx * s * (hw + o), pz = z + nz * s * (hw + o); if (W._wetAt(px, pz)) break; const pc = W._cellAt(px, pz); if (!pc) break; const d = t.heightAt(px, pz); if (Math.abs(d - dc) > 0.7) continue; const y = W.terrainY(px, pz), h = (pc.x1 - pc.x0) / 32, u = (px - pc.x0) / h, v = (pz - pc.z0) / h, qi = quad(pc, Math.floor(u), Math.floor(v)), fu = u - Math.floor(u), fv = v - Math.floor(v), y0 = cur(qi, fu, fv), ya = qi.flip ? alt(qi, fu, fv) : y0; chk = Math.max(chk, Math.abs(y0 - y)); hi = Math.max(hi, y - d); ha = Math.max(ha, ya - d); }
        st++; if (hi > 1) up++; if (hi > 2) up2++; if (ha > 1) al++; if (ha > 2) al2++; } } }
  }
  tot.st += st; tot.up += up; tot.alt += al; tot.up2 += up2; tot.alt2 += al2; console.log(nm, 'stations', st, '> 1 m now', up, 'with the better diagonal', al, '| > 2 m now', up2, 'better', al2, '| check of my surface against the game', chk.toFixed(3));
}
console.log(JSON.stringify(tot)); process.exit(0);
