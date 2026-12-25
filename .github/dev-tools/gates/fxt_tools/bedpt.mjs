// bedpt.mjs <name|lat,lon> <x> <z> … : the openings along tracks that hold a point (debug build of js/beds.js with S, j, i in openQ)
import { makeWorld, WT } from './wn.mjs';
const [nm, ...xz] = process.argv.slice(2), PL = { oji: [35.7526, 139.738], ueno: [35.7138, 139.7773], shinagawa: [35.6285, 139.7387] };
const inR = (r, x, z) => { let c = false; for (let i = 0, n = r.length >> 1, j = n - 1; i < n; j = i++) { if ((r[i * 2 + 1] > z) !== (r[j * 2 + 1] > z) && x < (r[j * 2] - r[i * 2]) * (z - r[i * 2 + 1]) / (r[j * 2 + 1] - r[i * 2 + 1]) + r[i * 2]) c = !c; } return c; };
const p = PL[nm] || WT.P[nm] || nm.split(',').map(Number), M = await makeWorld(), tl = await M.at(p[0], p[1], 1), K = 8;
const f = (v) => +(+v).toFixed(2);
for (let q = 0; q + 1 < xz.length; q += 2) {
  const x = +xz[q], z = +xz[q + 1], d = tl.data;
  let cx = 0, cy = 0; while (cx < 7 && d.xb[cx + 1] < x) cx++; while (cy < 7 && d.zb[cy + 1] < z) cy++;
  const c = M.cell(tl.tx * K + cx, tl.ty * K + cy); for (const _ of M.W._tracks(c, tl));
  console.log('point', x, z, 'cell', cx, cy, 'x0..', f(c.x0), f(c.z0), f(c.x1), f(c.z1), 'ground', f(c.lat.heightAt(x, z)));
  for (const o of c.beds.cut.quads) if (inR(o.p, x, z)) { const S = o.S, j = o.j; console.log('  open by track', o.i, 'own', S.r.own ? 1 : 0, 'cls', S.r.rd.cls, 'sec', j, 'of', S.n, 'at', f(S.x[j]), f(S.z[j]), 'y', f(S.y[j]), 'up', S.up[j], S.up[j + 1], 'left ty', S.ty[0][j], S.ty[0][j + 1], 'wi', f(S.wi[0][j]), f(S.wi[0][j + 1]), 'wo', f(S.wo[0][j]), f(S.wo[0][j + 1]), 'oth', S.other[0][j], 'right ty', S.ty[1][j], S.ty[1][j + 1], 'wi', f(S.wi[1][j]), f(S.wi[1][j + 1]), 'wo', f(S.wo[1][j]), f(S.wo[1][j + 1]), 'oth', S.other[1][j]); }
  for (const w of c.beds.quads) if (inR(w.p, x, z)) console.log('  covered by', w.k, Array.from(w.y).map(f).join(' '));
}
process.exit(0);
