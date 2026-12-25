// where two water bodies touch, and their levels there: node touch.mjs <names | lat,lon …>
import { make, WT } from './hy.mjs';
const A = process.argv.slice(2), names = A.length ? A : ['chidori', 'okutamako', 'ichigaya', 'ocha'];
const { H, at } = await make();
for (const nm of names) {
  const p = WT.list.find((q) => q.name === nm) || { lat: +nm.split(',')[0], lon: +nm.split(',')[1], name: nm };
  const tile = await at(p.lat, p.lon, 0), d = tile.data, tw = H.of(tile), B = d.water.body, K = 8, pairs = new Map();
  // rings of all bodies per cell
  const cells = [];
  for (let c = 0; c < K * K; c++) { const ib = (c * d.kinds + 3) * 2, l = []; for (let i = d.idx[ib], e = i + d.idx[ib + 1]; i < e; i += 3) l.push({ b: d.nums[i + 2], r: d.coords.subarray(d.nums[i], d.nums[i] + d.nums[i + 1] * 2) }); cells.push(l); }
  const inR = (r, x, z) => { let c = false; for (let i = 0, n = r.length >> 1, j = n - 1; i < n; j = i++) { const a = r[i * 2 + 1], b = r[j * 2 + 1]; if ((a > z) !== (b > z) && x < (r[j * 2] - r[i * 2]) * (z - a) / (b - a) + r[i * 2]) c = !c; } return c; };
  for (let c = 0; c < K * K; c++) for (const s of cells[c]) for (let i = 0, n = s.r.length >> 1, j = n - 1; i < n; j = i++) {
    const ax = s.r[j * 2], az = s.r[j * 2 + 1], ex = s.r[i * 2] - ax, ez = s.r[i * 2 + 1] - az, l = Math.hypot(ex, ez); if (l < 0.3) continue;
    const m = Math.ceil(l / 4);
    for (let k = 0; k < m; k++) { const x = ax + ex * (k + 0.5) / m, z = az + ez * (k + 0.5) / m, ox = x + ez / l * 0.1, oz = z - ex / l * 0.1;
      for (const o of cells[c]) if (o.b !== s.b && inR(o.r, ox, oz)) { const key = s.b + '>' + o.b, q = pairs.get(key) || { n: 0, len: 0, d: 0, at: null }; q.n++; q.len += l / m; const e = tw.level(s.b, x, z) - tw.level(o.b, x, z); if (Math.abs(e) >= Math.abs(q.d)) { q.d = e; q.at = [x.toFixed(1), z.toFixed(1), tw.level(s.b, x, z).toFixed(2), tw.level(o.b, x, z).toFixed(2)]; } pairs.set(key, q); } }
  }
  console.log(nm, 'bodies', tw.nb);
  for (const [k, q] of [...pairs].sort((a, b) => Math.abs(b[1].d) - Math.abs(a[1].d)).slice(0, 14)) { const [a, b] = k.split('>').map(Number); console.log('  ', k, 'cls', B[a * 12], B[b * 12], 'moat', B[a * 12 + 1], B[b * 12 + 1], 'grp', B[a * 12 + 9], B[b * 12 + 9], 'len', q.len.toFixed(1), 'largest step', q.d.toFixed(2), 'at', q.at.join(' ')); }
}
process.exit(0);
