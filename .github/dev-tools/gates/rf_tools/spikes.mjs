// False mounds / pits beside streets: the drawn ground against the elevation data, where the data says "level with the street".
// spikes.mjs name:lat,lon … ; per z14 tile
import fs from 'fs';
import { makeWorld, geo } from '/tmp/claude-0/s/543019230490/scratchpad/tw/tools/wn.mjs';
const args = process.argv.slice(2), K = 8, tot = { st: 0, up: 0, dn: 0, up2: 0 }, all = [];
for (const a of args) {
  const [nm, ll] = a.split(':'), [lat, lon] = ll.split(',').map(Number), M = await makeWorld(), W = M.W, tl = await M.at(lat, lon, 1); let nd = 0; const cells = [];
  for (let cy = 0; cy < K; cy++) for (let cx = 0; cx < K; cx++) { try { const c = M.cell(tl.tx * K + cx, tl.ty * K + cy); cells.push(c); W.cells.set(c.gx * 1048576 + c.gy, c); nd += c.decks.length; } catch (e) { console.log(nm, 'cell', cx, cy, e.message); } }
  W._nDecks = nd; const t = M.t; let st = 0, up = 0, dn = 0, up2 = 0; const hits = [];
  for (const c of cells) for (const r of c.roads) {
    if (r.tunnel || r.elev || r.cls === 'path' || r.cls === 'rail' || r.cls === 'transit' || r.cls === 'motorway' || r.di >= 0) continue;
    const q = r.pts; for (let i = 0; i + 3 < q.length; i += 2) { const ex = q[i + 2] - q[i], ez = q[i + 3] - q[i + 1], l = Math.hypot(ex, ez), n = Math.floor(l / 4); for (let k = 0; k <= n; k++) { const f = l ? Math.min(1, k * 4 / l) : 0, x = q[i] + ex * f, z = q[i + 1] + ez * f, nx = ez / l, nz = -ex / l; if (x < c.x0 || x >= c.x1 || z < c.z0 || z >= c.z1) continue; const dc = t.heightAt(x, z);
      for (const s of [-1, 1]) { const hw = r.width / 2 + r.sidewalk; let hi = 0, lo = 0, hx = 0, hz = 0; for (const o of [0.5, 2, 4]) { const px = x + nx * s * (hw + o), pz = z + nz * s * (hw + o); if (W._wetAt(px, pz)) break; const pc = W._cellAt(px, pz); if (!pc) break; const d = t.heightAt(px, pz), y = W.terrainY(px, pz); if (Math.abs(d - dc) > 0.7) continue; const e = y - d; if (e > hi) { hi = e; hx = px; hz = pz; } if (e < lo) lo = e; }
        st++; if (hi > 1) { up++; hits.push([hi, hx, hz, r.cls]); } if (hi > 2) up2++; if (lo < -1) dn++; } } }
  }
  // clusters of 40 m
  hits.sort((p, q) => q[0] - p[0]); const cl = []; for (const h of hits) { const g = cl.find((v) => Math.hypot(v.x - h[1], v.z - h[2]) < 40); if (g) g.n++; else cl.push({ x: h[1], z: h[2], hi: h[0], cls: h[3], n: 1 }); }
  tot.st += st; tot.up += up; tot.dn += dn; tot.up2 += up2;
  console.log(`${nm}: ${st} stations beside streets, false mound > 1 m ${up} (${(up / st * 100).toFixed(2)} %), > 2 m ${up2}, false pit > 1 m ${dn} (${(dn / st * 100).toFixed(2)} %)`);
  for (const g of cl.slice(0, 5)) { const p = geo.worldToLonLat(g.x, g.z); console.log(`    +${g.hi.toFixed(1)} m at (${g.x.toFixed(0)}, ${g.z.toFixed(0)}) ${p.lat.toFixed(5)},${p.lon.toFixed(5)} ${g.cls}, ${g.n} stations within 40 m`); all.push({ nm, ...g }); }
}
console.log('ALL', JSON.stringify(tot)); fs.writeFileSync('/tmp/claude-0/s/543019230490/scratchpad/rf/out/spikes.json', JSON.stringify(all)); process.exit(0);
