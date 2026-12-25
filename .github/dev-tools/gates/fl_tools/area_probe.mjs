// the paved areas over water of one map tile, whole: outline with ground heights, share over water, decks that cross it. usage: node area_probe.mjs lat,lon
import { createRequire } from 'module';
import { rig, tileOf } from './nodeworld.mjs';
const require = createRequire(import.meta.url);
const [lat, lon] = process.argv[2].split(',').map(Number), { tx, ty } = tileOf(lat, lon);
const R = await rig();
const T = require('./rig/tw.js').load({ root: process.env.ROOT, patch: (s) => s.replace("bucketPoly(ag, 'ar', S(areas[i].kind)", "(self.__areas || (self.__areas = [])).push({ ring: Array.from(ag), kind: areas[i].kind, af: af, alx: alx, alz: alz, props: areas[i].props }); bucketPoly(ag, 'ar', S(areas[i].kind)") });
T.tile(tx, ty);
const c0 = R.geo.lonLatToWorld(lon, lat), inR = (r, x, z) => { let q = false; for (let i = 0, n = r.length >> 1, j = n - 1; i < n; j = i++) if ((r[i * 2 + 1] > z) !== (r[j * 2 + 1] > z) && x < (r[j * 2] - r[i * 2]) * (z - r[i * 2 + 1]) / (r[j * 2 + 1] - r[i * 2 + 1]) + r[i * 2]) q = !q; return q; };
const { W } = await R.build(tx, ty, { cells: () => false });
const H = W.hydro, tw = H.of(W._tiles.get(tx * R.KEYM + ty));
for (const a of T.self.__areas) {
  const r = a.ring; let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
  for (let i = 0; i < r.length; i += 2) { x0 = Math.min(x0, r[i]); x1 = Math.max(x1, r[i]); z0 = Math.min(z0, r[i + 1]); z1 = Math.max(z1, r[i + 1]); }
  if (c0.x < x0 - 30 || c0.x > x1 + 30 || c0.z < z0 - 30 || c0.z > z1 + 30) continue;
  let all = 0, wet = 0; for (let j = 0; j < 60; j++) for (let i = 0; i < 60; i++) { const x = x0 + (x1 - x0) * (i + 0.5) / 60, z = z0 + (z1 - z0) * (j + 0.5) / 60; if (!inR(r, x, z)) continue; all++; if (tw.inWater(x, z)) wet++; }
  console.log('AREA', a.kind, 'flag', a.af, 'lx', a.alx, a.alz, 'pts', r.length / 2, 'box', x0.toFixed(1), z0.toFixed(1), x1.toFixed(1), z1.toFixed(1), 'share', (wet / all).toFixed(3), 'm2', Math.round(all / 3600 * (x1 - x0) * (z1 - z0)));
  if (process.argv[3] === 'list') continue;
  const n = r.length / 2;
  for (let i = 0, j = n - 1; i < n; j = i++) { const l = Math.hypot(r[i * 2] - r[j * 2], r[i * 2 + 1] - r[j * 2 + 1]), m = Math.max(1, Math.round(l / 12)), out = []; for (let k = 0; k < m; k++) { const x = r[j * 2] + (r[i * 2] - r[j * 2]) * k / m, z = r[j * 2 + 1] + (r[i * 2 + 1] - r[j * 2 + 1]) * k / m; out.push((tw.inWater(x, z) ? '~' : '') + H.groundAt(x, z).toFixed(2)); } console.log('  ', r[j * 2].toFixed(1) + ',' + r[j * 2 + 1].toFixed(1), 'L', l.toFixed(1), out.join(' ')); }
}
// decks near
const D = tw.w.deck, C = tw.C;
tw._graph();
for (let d = 0; d < tw.nd; d++) { const o = d * 13; const a = D[o], n = D[o + 1]; const mx = C[a + (n >> 1) * 2], mz = C[a + (n >> 1) * 2 + 1]; if (Math.hypot(mx - c0.x, mz - c0.z) > 250) continue; const P = tw.deck(d); console.log('DECK', d, 'cls', D[o + 8], 'hw', D[o + 4], 'sw', D[o + 5], 'pts', n, Array.from(C.subarray(a, a + n * 2)).map((v) => v.toFixed(0)).join(','), 'y', P.y.map((v) => v.toFixed(2)).slice(0, 12).join(' '), 's', P.s.map((v) => v.toFixed(0)).slice(0, 12).join(' '), 'spans', P.spans.map((v) => v.toFixed(1)).join(' ')); }
