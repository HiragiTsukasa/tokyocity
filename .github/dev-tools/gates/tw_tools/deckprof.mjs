// profile of the decks near a point: deck height, drawn ground on the line and at both edges, wet flags
import { make, WT } from './hy.mjs';
import { surface } from './surf.mjs';
import { seatDeck } from '/home/user/tokyocity/js/water.js';
const [name, X, Z] = [process.argv[2], +process.argv[3], +process.argv[4]], K = 8, p = WT.list.find((q) => q.name === name);
const { t, H, at } = await make(), tile = await at(p.lat, p.lon, 0), d = tile.data, tw = H.of(tile);
const cx = d.xb.findIndex((v, i) => X >= v && X < d.xb[i + 1]), cy = d.zb.findIndex((v, i) => Z >= v && Z < d.zb[i + 1]);
const ib = (cy * K + cx) * d.kinds * 2, ls = (k) => d.nums.subarray(d.idx[ib + k * 2], d.idx[ib + k * 2] + d.idx[ib + k * 2 + 1]);
const { lat } = surface(H, t, tile.tx * K + cx, tile.ty * K + cy), roads = ls(1);
console.log('cell', cx, cy);
for (let i = 0; i < roads.length; i += 14) {
  if (!(roads[i + 12] >= 0)) continue;
  const rec = { pts: d.coords.subarray(roads[i], roads[i] + roads[i + 1] * 2), di: roads[i + 12], s0: roads[i + 13] }, half = roads[i + 4] / 2 + roads[i + 5];
  let near = 1e9; for (let k = 0; k < rec.pts.length; k += 2) near = Math.min(near, Math.hypot(rec.pts[k] - X, rec.pts[k + 1] - Z));
  if (near > 60) continue;
  const P = tw.deck(rec.di);
  console.log('road', d.strs[roads[i + 2]], 'w', roads[i + 4], 'sw', roads[i + 5], 'deck', rec.di, 'kind', d.water.deck[rec.di * 13 + 7], 'flags', roads[i + 6], 'name', d.strs[roads[i + 8]], 'spans', [...P.spans].map((v) => v.toFixed(1)).join(' '), 'prof', [...P.s].map((v, k) => v.toFixed(1) + ':' + P.y[k].toFixed(2)).join(' '));
  for (const q of tw.cut(rec)) {
    const n = q.pts.length >> 1; if (q.ey) seatDeck(q, lat, half);
    let c = q.s0; for (let k = 0; k < n; k++) { if (k) c += Math.hypot(q.pts[k*2]-q.pts[k*2-2], q.pts[k*2+1]-q.pts[k*2-1]); const a = Math.max(0, k-1), b = Math.min(n-1, k+1), dx = q.pts[b*2]-q.pts[a*2], dz = q.pts[b*2+1]-q.pts[a*2+1], l = Math.hypot(dx, dz) || 1, x = q.pts[k*2], z = q.pts[k*2+1];
      console.log('  ', q.ey ? 'deck' : 'grnd', c.toFixed(1), x.toFixed(1), z.toFixed(1), 'y', q.ey ? q.ey[k].toFixed(2) : '-', 'g', lat.heightAt(x, z).toFixed(2), 'gl', lat.heightAt(x+dz/l*half, z-dx/l*half).toFixed(2), 'gr', lat.heightAt(x-dz/l*half, z+dx/l*half).toFixed(2), q.wet ? (q.wet[k] ? 'wet' : '') : '', q.touch && (k === 0 || k === n - 1) ? 'touch ' + q.touch : ''); }
  }
}
