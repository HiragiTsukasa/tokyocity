// Which face the banks of still waters get, in metres of shore.  usage: node faces.mjs tx/ty|lat,lon …   (env MIN = smallest area shown)
import { rig, tileOf } from './nodeworld.mjs';
const R = await rig(), NAME = ['CONCRETE', 'STONE', 'EARTH', 'GRAVEL', 'SAND', 'POOL', 'WEIR', 'ROCK'], MIN = +(process.env.MIN || 100);
for (const a of process.argv.slice(2)) {
  let tx, ty; if (a.includes('/')) [tx, ty] = a.split('/').map(Number); else { const [la, lo] = a.split(',').map(Number); ({ tx, ty } = tileOf(la, lo)); }
  const { W } = await R.build(tx, ty), own = W._tiles.get(tx * R.KEYM + ty), B = own.data.water.body, T = new Map();
  for (const c of W.cells.values()) for (const s of c.shores) { if (s.face < 0 || B[s.b * 12] !== 1) continue; let l = 0; for (let k = 0; k + 1 < s.n; k++) l += Math.hypot(s.p[k * 2 + 2] - s.p[k * 2], s.p[k * 2 + 3] - s.p[k * 2 + 1]); let t = T.get(s.b); if (!t) T.set(s.b, t = {}); t[NAME[s.face]] = Math.round((t[NAME[s.face]] || 0) + l); }
  console.log('tile', tx + '/' + ty, 'still waters', T.size);
  const sum = {}; for (const [b, t] of [...T].sort((p, q) => B[q[0] * 12 + 10] - B[p[0] * 12 + 10])) { for (const k in t) sum[k] = (sum[k] || 0) + t[k]; const o = b * 12, ll = R.geo.worldToLonLat((B[o + 5] + B[o + 7]) / 2, (B[o + 6] + B[o + 8]) / 2); if (B[o + 10] >= MIN) console.log('  body', b, 'moat', B[o + 1], 'm2', Math.round(B[o + 10]), ll.lat.toFixed(5) + ',' + ll.lon.toFixed(5), JSON.stringify(t)); }
  console.log('  all', JSON.stringify(sum));
}
