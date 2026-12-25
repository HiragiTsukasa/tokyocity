// bedsat.mjs <lat,lon> <x> <z> <r> : pieces of the openings along tracks near a point, and what covers the point
import { makeWorld } from './wn.mjs';
const [ll, X, Z, R] = process.argv.slice(2), [la, lo] = ll.split(',').map(Number), x = +X, z = +Z, r = +(R || 3);
const M = await makeWorld(), tl = await M.at(la, lo, 1), d = tl.data;
let cx = 0, cy = 0; while (cx < 7 && d.xb[cx + 1] < x) cx++; while (cy < 7 && d.zb[cy + 1] < z) cy++;
const c = M.cell(tl.tx * 8 + cx, tl.ty * 8 + cy); for (const _ of M.W._tracks(c, tl)); const B = c.beds, lat = c.lat;
console.log('cell', cx, cy, 'x', c.x0.toFixed(2), c.x1.toFixed(2), 'z', c.z0.toFixed(2), c.z1.toFixed(2), 'ground', lat.heightAt(x, z).toFixed(3), 'cut keys', B && B.cut ? Object.keys(B.cut) : null);
if (!B) process.exit(0);
const inP = (p, n) => { let s = false; for (let i = 0, j = n - 1; i < n; j = i++) if ((p[i * 2 + 1] > z) !== (p[j * 2 + 1] > z) && x < (p[j * 2] - p[i * 2]) * (z - p[i * 2 + 1]) / (p[j * 2 + 1] - p[i * 2 + 1]) + p[i * 2]) s = !s; return s; };
const segd = (a, b) => { const dx = b[0] - a[0], dz = b[1] - a[1], l = dx * dx + dz * dz, t = l ? Math.max(0, Math.min(1, ((x - a[0]) * dx + (z - a[1]) * dz) / l)) : 0; return Math.hypot(a[0] + dx * t - x, a[1] + dz * t - z); };
const near = (p, n) => { let m = 1e9; for (let i = 0, j = n - 1; i < n; j = i++) m = Math.min(m, segd([p[j * 2], p[j * 2 + 1]], [p[i * 2], p[i * 2 + 1]])); return m; };
const f = (p) => Array.from(p, (v, i) => v.toFixed(2)).join(',');
let k = 0; for (const q of B.quads) { const inn = inP(q.p, 4); if (inn || near(q.p, 4) < r) console.log('quad', k, 'k', q.k, q.own ? 'own' : '---', q.hem ? 'hem' : '', inn ? 'COVERS' : '', f(q.p), 'y', f(q.y)); k++; }
for (const w of B.walls) if (segd(w.a, w.b) < r) console.log('wall k', w.k, f(w.a), '|', f(w.b), 'n', w.nx.toFixed(2), w.nz.toFixed(2));
if (B.cut) for (const n of ['rings', 'quads']) if (B.cut[n]) for (const q of B.cut[n]) { const p = q.p || q; if (inP(p, p.length >> 1) || near(p, p.length >> 1) < 0.5) console.log('cut', n, p.length >> 1, inP(p, p.length >> 1) ? 'CONTAINS' : 'near', p.length < 24 ? f(p) : ''); }
process.exit(0);
