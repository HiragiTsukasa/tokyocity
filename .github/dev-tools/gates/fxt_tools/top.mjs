// top.mjs x,z,r,step [--list]: the topmost drawn surface of bridges (mesh "elevated" and the like) seen from above on a fine grid; '.' = no bridge there (a hole is a '.' among '#')
import { rig, tileOf } from './rig.mjs';
const [x, z, r, st] = process.argv[2].split(',').map(Number), R = await rig(), lat = 35.6812 - z / 110953.1, lon = 139.7671 + x / 90525.2, t = tileOf(lat, lon);
const { W } = await R.build(t.tx, t.ty, { mesh: true });
const T = []; const names = new Set();
for (const c of W.cells.values()) c.group.traverse((o) => {
  if (!o.geometry || !o.geometry.attributes || !o.geometry.attributes.position) return; const nm = o.name || (o.material && o.material.name) || '?'; if (/ground|water|bldg|build/i.test(nm)) return;
  const p = o.geometry.attributes.position.array, I = o.geometry.index ? o.geometry.index.array : null, n = I ? I.length : p.length / 3, ox = c.ox, oz = c.oz; o.updateMatrixWorld && o.updateMatrixWorld(true); const e = o.matrixWorld ? o.matrixWorld.elements : null, dx = e && e[12] ? e[12] : ox, dz = e && e[14] ? e[14] : oz, dy = e ? e[13] : 0;
  for (let k = 0; k + 2 < n; k += 3) { const v = [0, 1, 2].map((q) => (I ? I[k + q] : k + q) * 3), a = v.map((q) => [p[q] + dx, p[q + 1] + dy, p[q + 2] + dz]); const x0 = Math.min(a[0][0], a[1][0], a[2][0]), x1 = Math.max(a[0][0], a[1][0], a[2][0]), z0 = Math.min(a[0][2], a[1][2], a[2][2]), z1 = Math.max(a[0][2], a[1][2], a[2][2]); if (x1 < x - r || x0 > x + r || z1 < z - r || z0 > z + r) continue; T.push([a, nm]); names.add(nm); }
});
console.log('triangles', T.length, [...names].join(','));
const at = (X, Z) => { let y = -Infinity, nm = ''; for (const [a, m] of T) { const d = (a[1][2] - a[2][2]) * (a[0][0] - a[2][0]) + (a[2][0] - a[1][0]) * (a[0][2] - a[2][2]); if (Math.abs(d) < 1e-9) continue; const u = ((a[1][2] - a[2][2]) * (X - a[2][0]) + (a[2][0] - a[1][0]) * (Z - a[2][2])) / d, v = ((a[2][2] - a[0][2]) * (X - a[2][0]) + (a[0][0] - a[2][0]) * (Z - a[2][2])) / d, w = 1 - u - v; if (u < 0 || v < 0 || w < 0) continue; const h = a[0][1] * u + a[1][1] * v + a[2][1] * w; if (h > y && h < 12) { y = h; nm = m; } } return [y, nm]; };
let holes = 0, tot = 0; for (let Z = z - r; Z <= z + r + 1e-6; Z += st) { let s = ''; for (let X = x - r; X <= x + r + 1e-6; X += st) { const [y] = at(X, Z); tot++; const o = y > 3.2 ? (y > 4.9 ? '^' : '#') : '.'; if (o === '.') holes++; s += o; } console.log((Z).toFixed(2), s); }
console.log('open', holes, 'of', tot, 'top at centre', at(x, z));
process.exit(0);
