// node loose2.mjs <name|lat,lon>: where the mask of a cell jumps from open to land without an edge being known (after World._tracks)
import { makeWorld, WT } from './wn.mjs';
import { outsideBeds } from '/home/user/tokyocity/js/beds.js?v=4';
import fs from 'fs';
let src = fs.readFileSync('/home/user/tokyocity/js/opening.js', 'utf8').replace('loose++;', 'loose++; (globalThis.__L || (globalThis.__L = [])).push(a, b);');
fs.writeFileSync('/tmp/claude-0/s/543019230490/scratchpad/tw/chk_open2.mjs', src);
const { cutMask } = await import('/tmp/claude-0/s/543019230490/scratchpad/tw/chk_open2.mjs');
const PL = { yotsuya: [35.6862, 139.7305], ueno: [35.7138, 139.7773], shinagawa: [35.6285, 139.7387] };
const nm = process.argv[2], p = PL[nm] || WT.P[nm] || nm.split(',').map(Number), M = await makeWorld(), tl = await M.at(p[0], p[1], 1);
for (let cy = 0; cy < 8; cy++) for (let cx = 0; cx < 8; cx++) {
  const c = M.cell(tl.tx * 8 + cx, tl.ty * 8 + cy); for (const _ of M.W._tracks(c, tl));
  const B = c.beds; if (!B || !B.cut) continue;
  const O = c.opening, o = !O ? B.cut : { rings: O.rings.concat(B.cut.rings), quads: O.quads.concat(B.cut.quads), edges: outsideBeds(B, O.edges).concat(B.cut.edges) };
  globalThis.__L = []; const m = cutMask(o, c), L = globalThis.__L; if (!m.loose) continue;
  const N = Math.round(Math.sqrt(m.data.length)), sx = (c.x1 - c.x0) / (N - 1), sz = (c.z1 - c.z0) / (N - 1), pt = [];
  for (let i = 0; i < L.length; i += 2) { const a = L[i]; pt.push([c.x0 + (a % N) * sx, c.z0 + ((a / N) | 0) * sz]); }
  // clusters
  const cl = [];
  for (const q of pt) { let g = cl.find((h) => Math.hypot(h.x - q[0], h.z - q[1]) < 6 + h.r); if (!g) cl.push(g = { x: q[0], z: q[1], r: 0, n: 0 }); g.n++; g.r = Math.max(g.r, Math.hypot(g.x - q[0], g.z - q[1])); }
  console.log(cx, cy, 'loose', m.loose, cl.map((h) => `(${h.x.toFixed(1)},${h.z.toFixed(1)}) n${h.n} r${h.r.toFixed(1)}`).join('  '));
}
