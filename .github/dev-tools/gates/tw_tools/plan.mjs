// plan of the water around a place as a picture: node plan.mjs <tile name | lat,lon> <x> <z> <half width m> <out.png>
import { make, WT } from './hy.mjs';
import { execFileSync } from 'node:child_process';
import { writeFileSync } from 'node:fs';
const A = process.argv.slice(2), K = 8, p = WT.list.find((q) => q.name === A[0]) || { lat: +A[0].split(',')[0], lon: +A[0].split(',')[1] }, [x, z, R] = A.slice(1, 4).map(Number), out = A[4];
const { H, at } = await make(); const tile = await at(p.lat, p.lon, 0), d = tile.data, tw = H.of(tile), J = { x, z, R, own: [], ch: [], sh: [], cells: [Array.from(d.xb), Array.from(d.zb)] };
for (let cy = 0; cy < K; cy++) for (let cx = 0; cx < K; cx++) {
  if (d.xb[cx] > x + R || d.xb[cx + 1] < x - R || d.zb[cy] > z + R || d.zb[cy + 1] < z - R) continue;
  const ib = (cy * K + cx) * d.kinds * 2, ls = (k) => d.nums.subarray(d.idx[ib + k * 2], d.idx[ib + k * 2] + d.idx[ib + k * 2 + 1]);
  const cell = { x0: d.xb[cx], x1: d.xb[cx + 1], z0: d.zb[cy], z1: d.zb[cy + 1] }; const g = tw.fill(cell, ls(3), ls(4)); while (!g.next().done);
  const w = ls(3); for (let i = 0; i < w.length; i += 3) J.own.push({ b: w[i + 2], p: Array.from(d.coords.subarray(w[i], w[i] + w[i + 1] * 2)) });
  for (const c of tw.channels(cell.x0, cell.z0, cell.x1, cell.z1)) J.ch.push({ b: c.b, p: Array.from(c.ring), y: Array.from(c.sides[0].W) });
  for (const s of cell.shores) if (!s.rail) J.sh.push({ b: s.b, f: s.face, p: Array.from(s.p.subarray(0, s.n * 2)), lv: Array.from(s.lv), top: s.top ? Array.from(s.top) : null });
}
const f = out.replace(/\.png$/, '.json'); writeFileSync(f, JSON.stringify(J));
execFileSync('python3', ['-I', '/tmp/claude-0/s/543019230490/scratchpad/tw/tools/plan.py', f, out], { stdio: 'inherit' });
process.exit(0);
