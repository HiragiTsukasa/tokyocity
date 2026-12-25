// fillgap.mjs <lat,lon> <x> <z> : is the water filled around a point? (copy of fillOutline of js/meshers.js)
import { makeWorld } from './wn.mjs';
import fs from 'fs';
const src = fs.readFileSync('/home/user/tokyocity/js/meshers.js', 'utf8');
const cut = (name) => { const a = src.indexOf('function ' + name + '('); let d = 0, i = src.indexOf('{', a); for (let k = i; ; k++) { if (src[k] === '{') d++; else if (src[k] === '}' && --d === 0) return src.slice(a, k + 1); } };
const T = await import('/home/user/tokyocity/lib/three.module.min.js?' + (globalThis.VQ || 'v=4'));
const names = [...src.matchAll(/^function (ec\w+)\(/gm)].map((m) => m[1]); const a0 = src.indexOf('class ENode') >= 0 ? src.indexOf('class ENode') : src.indexOf('function ENode'), a1 = src.indexOf('export function triangulate'); let tri = src.slice(a0, a1) + '\n' + cut('triangulate');
const [ll, X, Z] = process.argv.slice(2), [la, lo] = ll.split(',').map(Number), x = +X, z = +Z;
const M = await makeWorld(), tl = await M.at(la, lo, 1), d = tl.data;
let cx = 0, cy = 0; while (cx < 7 && d.xb[cx + 1] < x) cx++; while (cy < 7 && d.zb[cy + 1] < z) cy++;
const c = M.cell(tl.tx * 8 + cx, tl.ty * 8 + cy), O = c.opening;
const f = new Function('ShapeUtils', 'Vector2', 'TS', 'g', 'ring', 'ys', 'ox', 'oz', 'put', `const _p=[];${tri}\n${cut('fillOutline')}\nreturn fillOutline(g, ring, ys, ox, oz, put);`);
for (const s of O.surf) {
  const V = [], F = [], g = { nv: 0, tri: (a, b, e) => F.push([a, b, e]), quad: (a, b, e, h) => F.push([a, b, e], [a, e, h]) }, put = (x, z, y) => { V.push([x, z, y]); return g.nv++; };
  try { f(T.ShapeUtils, T.Vector2, [], g, s.ring, s.y, c.x0, c.z0, put); } catch (e) { console.log('ERR', e.message); continue; }
  let area = 0; for (let i = 0, n = s.ring.length >> 1, j = n - 1; i < n; j = i++) area += s.ring[j * 2] * s.ring[i * 2 + 1] - s.ring[i * 2] * s.ring[j * 2 + 1];
  let sum = 0, up = 0; for (const [a, b, e] of F) { const w = (V[b][0] - V[a][0]) * (V[e][1] - V[a][1]) - (V[e][0] - V[a][0]) * (V[b][1] - V[a][1]); sum += Math.abs(w); if (w < 0) up++; }
  console.log('body', s.b, 'n', s.ring.length >> 1, 'area', Math.abs(area) / 2, 'filled', sum / 2, 'tris', F.length, 'facing up', up);
  for (const [a, b, e] of F) { const w = (V[b][0] - V[a][0]) * (V[e][1] - V[a][1]) - (V[e][0] - V[a][0]) * (V[b][1] - V[a][1]); if (w >= 0) console.log('   down', w.toFixed(4), [a, b, e].map((q) => (V[q][0] + c.x0).toFixed(3) + ',' + (V[q][1] + c.z0).toFixed(4)).join('  ')); }
  const inT = (px, pz) => F.some(([a, b, e]) => { const A = V[a], B = V[b], E = V[e], s1 = (B[0] - A[0]) * (pz - A[1]) - (B[1] - A[1]) * (px - A[0]), s2 = (E[0] - B[0]) * (pz - B[1]) - (E[1] - B[1]) * (px - B[0]), s3 = (A[0] - E[0]) * (pz - E[1]) - (A[1] - E[1]) * (px - E[0]); return (s1 >= 0 && s2 >= 0 && s3 >= 0) || (s1 <= 0 && s2 <= 0 && s3 <= 0); });
  let row = ''; for (let q = -100; q <= 100; q++) { const pz = z + q * 0.005 - c.z0; row += inT(x - c.x0, pz) ? '#' : '.'; } console.log('across z, 5 mm steps:', row);
}
if (process.argv[5]) for (const s of O.surf) {
  const g = new Function('data', tri + '\nreturn triangulate(data, null);'), D = []; for (let i = 0; i < s.ring.length; i += 2) D.push(s.ring[i] - c.x0, s.ring[i + 1] - c.z0);
  const t = g(D.slice()); let A = 0, S = 0; for (let i = 0, n = D.length / 2, j = n - 1; i < n; j = i++) A += D[j * 2] * D[i * 2 + 1] - D[i * 2] * D[j * 2 + 1];
  for (let i = 0; i < t.length; i += 3) { const a = t[i] * 2, b = t[i + 1] * 2, e = t[i + 2] * 2; S += Math.abs((D[b] - D[a]) * (D[e + 1] - D[a + 1]) - (D[e] - D[a]) * (D[b + 1] - D[a + 1])); }
  console.log('body', s.b, 'ear clipping', S / 2, 'signed area', A / 2, 'tris', t.length / 3, 'of', D.length / 2 - 2);
  console.log(Array.from({ length: D.length / 2 }, (_, i) => i + ':' + s.ring[i * 2].toFixed(2) + ',' + s.ring[i * 2 + 1].toFixed(2)).join(' '));
}
process.exit(0);
