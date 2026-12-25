// flags of the paved areas over water. usage: node area_flags.mjs tx/ty … → every area whose flag is not 0 / not a mere bridge outline
import { rig } from './nodeworld.mjs';
const R = await rig(), K = 8, seen = new Map();
for (const a of process.argv.slice(2)) {
  const [tx, ty] = a.split('/').map(Number); let d; try { d = R.tw.tile(tx, ty); } catch (e) { console.log(a, 'EXC', e.message.slice(0, 200)); continue; }
  for (let i = 0; i < K * K; i++) { const o = (i * d.kinds + 7) * 2; for (let j = d.idx[o]; j < d.idx[o] + d.idx[o + 1]; j += 6) { const f = d.nums[j + 3], kind = d.strs[d.nums[j + 2]]; if (f === 0 || f >= 2) continue; const r = d.coords.subarray(d.nums[j], d.nums[j] + d.nums[j + 1] * 2); let ar = 0; for (let q = 0, n = r.length >> 1, p = n - 1; q < n; p = q++) ar += r[p * 2] * r[q * 2 + 1] - r[q * 2] * r[p * 2 + 1]; const k = a + ' ' + kind + ' ' + f + ' ' + d.nums[j + 4].toFixed(1) + ' ' + d.nums[j + 5].toFixed(1), l = R.geo.worldToLonLat(r[0], r[1]); const s = seen.get(k) || { m2: 0, parts: 0, at: l.lat.toFixed(5) + ',' + l.lon.toFixed(5) }; s.m2 += Math.abs(ar) / 2; s.parts++; seen.set(k, s); } }
}
const c = {}; for (const [k, s] of seen) { const f = +k.split(' ')[2]; const g = f <= -2 ? 'bridge' : f === -1 ? 'plate' : 'over'; c[g] = (c[g] || 0) + 1; if (f <= -2 || process.env.ALL) console.log(k, 'm2', s.m2.toFixed(0), 'parts', s.parts, s.at); }
console.log(JSON.stringify(c));
