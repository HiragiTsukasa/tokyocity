// rings.mjs <lat,lon> <x> <z> <r>: water pieces (opening.surf) of the cell at a place, vertices near it
import { makeWorld } from './wn.mjs';
const [ll, X, Z, R] = process.argv.slice(2), [la, lo] = ll.split(',').map(Number), x = +X, z = +Z, r = +R;
const M = await makeWorld(), tl = await M.at(la, lo, 1), d = tl.data;
let cx = 0, cy = 0; while (cx < 7 && d.xb[cx + 1] < x) cx++; while (cy < 7 && d.zb[cy + 1] < z) cy++;
const c = M.cell(tl.tx * 8 + cx, tl.ty * 8 + cy), O = c.opening;
console.log('cell', cx, cy, c.x0.toFixed(2), c.z0.toFixed(2), c.x1.toFixed(2), c.z1.toFixed(2), 'surf', O ? O.surf.length : 0);
if (O) for (const s of O.surf) { const out = []; for (let i = 0, n = s.ring.length >> 1, j = n - 1; i < n; j = i++) { const ax = s.ring[j * 2], az = s.ring[j * 2 + 1], ex = s.ring[i * 2] - ax, ez = s.ring[i * 2 + 1] - az, l2 = ex * ex + ez * ez || 1; let t = ((x - ax) * ex + (z - az) * ez) / l2; t = t < 0 ? 0 : t > 1 ? 1 : t; const D = Math.hypot(x - ax - ex * t, z - az - ez * t); if (D < r) out.push(`${ax.toFixed(2)},${az.toFixed(2)}(${s.y[j].toFixed(3)}) → ${s.ring[i * 2].toFixed(2)},${s.ring[i * 2 + 1].toFixed(2)}(${s.y[i].toFixed(3)}) d ${D.toFixed(2)}`); } console.log('body', s.b, 'n', s.ring.length >> 1, out.join(' | ')); }
process.exit(0);
