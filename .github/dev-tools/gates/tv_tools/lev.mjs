// levels of the streets around a place as js/streets.js sees them: TWROOT=<checkout> node lev.mjs <x:z> [radius] [name part]
import { makeWorld, geo } from '/tmp/claude-0/s/543019230490/scratchpad/tw/tools/wn.mjs';
const { Streets } = await import((process.env.TWROOT || '/home/user/tokyocity') + '/js/streets.js?' + (globalThis.VQ || 'v=5'));
const made = []; const old = Streets.prototype._dives; Streets.prototype._dives = function () { made.push(this); return old.call(this); };
const [x0, z0] = process.argv[2].split(':').map(Number), R = +(process.argv[3] || 12), NAME = process.argv[4] || '';
const ll = geo.worldToLonLat(x0, z0), M = await makeWorld(); await M.at(ll.lat, ll.lon, 1); const W = M.W, cc = W._cellCoord(x0, z0); made.length = 0; const c = M.cell(cc.gx, cc.gy);
const st = made[made.length - 1]; if (!st) { console.log('no streets'); process.exit(0); }
const f = (v) => (v === v && v !== null && v !== undefined ? (+v).toFixed(2) : '--');
for (const w of st.all) { let d = 1e9; for (let i = 0; i + 3 < w.p.length; i += 2) { const ex = w.p[i + 2] - w.p[i], ez = w.p[i + 3] - w.p[i + 1], l = ex * ex + ez * ez, t = l ? Math.max(0, Math.min(1, ((x0 - w.p[i]) * ex + (z0 - w.p[i + 1]) * ez) / l)) : 0; d = Math.min(d, Math.hypot(x0 - w.p[i] - ex * t, z0 - w.p[i + 1] - ez * t)); }
  if (d > R || (NAME && !(w.rd.name || '').includes(NAME))) continue;
  console.log(d.toFixed(1), w.rd.cls, w.rd.name || '', 'layer', w.rd.layer, 'w', w.rd.width.toFixed(1), 'len', w.len.toFixed(0), 'low', w.low, 'dive', f(w.d0), f(w.d1), 'ends', [w.p[0], w.p[1], w.p[w.p.length - 2], w.p[w.p.length - 1]].map((v) => v.toFixed(0)).join(','));
  const rows = []; for (let s = 0; s <= w.len + 0.01; s += Math.max(4, w.len / 14)) { const lv = st.level(w, s), b = st._bare(w, s), cen = st._centre(w, s), fi = st._fill(w, s, b); rows.push(`${s.toFixed(0)}: ${f(cen)}/${f(b)}+${f(fi)}=${f(lv)}`); }
  console.log('     s: data/own+fill=level  ', rows.join('  ')); }
console.log('ground here', f(W.terrainY ? st.demY(x0, z0) : NaN)); process.exit(0);
