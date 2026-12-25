// land points within 5 m of a real water edge: ground surface against the height of the bank
import { make, geo, WT } from './hy.mjs';
import { surface } from './surf.mjs';
const only = process.argv[2] ? process.argv[2].split(',') : null, PER = +(process.argv[3] || 6);
const { t, H, at } = await make();
let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const all = [], by = {}; let blocks0 = 0, blocks1 = 0, cells = 0, ms = 0;
for (const p of WT.list) {
  if (only && !only.includes(p.name)) continue;
  const tl = await at(p.lat, p.lon, 0, 420), tw = H.of(tl), w = tl.data.water, R = w.run;
  // cells with shore runs
  const cs = new Map();
  for (let r = 0; r < tw.nr; r++) { if (!R[r * 8 + 1] || tw.cls(R[r * 8 + 2]) === 3) continue; const S = tw._shore(r); for (let k = 0; k < S.n; k++) { const cx = Math.floor((S.p[k * 2] - tw.x0) / (tw.x1 - tw.x0) * 8), cy = Math.floor((S.p[k * 2 + 1] - tw.z0) / (tw.z1 - tw.z0) * 8); if (cx < 0 || cy < 0 || cx > 7 || cy > 7) continue; const key = cy * 8 + cx; if (!cs.has(key)) cs.set(key, []); cs.get(key).push([r, k]); } }
  const keys = [...cs.keys()]; const sub = []; for (let i = 0; i < Math.min(PER, keys.length); i++) sub.push(keys.splice(Math.floor(rnd() * keys.length), 1)[0]);
  const es = [];
  for (const key of sub) {
    const gx = tl.tx * 8 + key % 8, gy = tl.ty * 8 + (key >> 3), t0 = performance.now(), sf = surface(H, t, gx, gy); ms += performance.now() - t0; const lat = sf.lat;
    cells++; blocks1 += lat.blocks; if (PER < 20) blocks0 += surface(H, t, gx, gy, false).lat.blocks;
    for (const v of lat.h) if (!(v > -30 && v < 3000)) { console.log('BAD height', p.name, key, v); break; }
    const pts = cs.get(key);
    for (let q = 0; q < 12; q++) {
      const [r, k0] = pts[Math.floor(rnd() * pts.length)], S = tw._shore(r), k = Math.min(k0, S.n - 2);
      const ax = S.p[k * 2], az = S.p[k * 2 + 1], ex = S.p[k * 2 + 2] - ax, ez = S.p[k * 2 + 3] - az, l = Math.hypot(ex, ez); if (l < 0.05) continue;
      const f = rnd(), d = 0.3 + 4.7 * rnd(), x = ax + ex * f + ez / l * d, z = az + ez * f - ex / l * d;
      if (x < lat.x0 || x > lat.x1 || z < lat.z0 || z > lat.z1) continue;
      // on land and no other shore nearer
      if (tl.data.dbg.waterAt(x, z) >= 0) continue;
      let e = 1e9, best = null; for (const [r2, k2] of pts) { const S2 = tw._shore(r2); if (k2 + 1 >= S2.n) continue; const bx = S2.p[k2 * 2], bz = S2.p[k2 * 2 + 1], gx2 = S2.p[k2 * 2 + 2] - bx, gz2 = S2.p[k2 * 2 + 3] - bz, L2 = gx2 * gx2 + gz2 * gz2; let u = L2 ? ((x - bx) * gx2 + (z - bz) * gz2) / L2 : 0; u = u < 0 ? 0 : u > 1 ? 1 : u; const g = Math.hypot(x - bx - gx2 * u, z - bz - gz2 * u); if (g < e) { e = g; best = [S2, k2, u]; } }
      const [S2, k2, u] = best, T = S2.T[k2] + (S2.T[k2 + 1] - S2.T[k2]) * u, D = S2.D[k2] + (S2.D[k2 + 1] - S2.D[k2]) * u, W = S2.W[k2] + (S2.W[k2 + 1] - S2.W[k2]) * u, wall = S2.wall[k2] && S2.wall[k2 + 1];
      // height of the bank there: the wall's top, or the ground of the elevation data
      const raw = t.heightAt(x, z), want = wall && e <= D ? Math.max(T, raw) : t.isVoid(x, z) ? T : Math.max(raw, W + 0.3), y = lat.heightAt(x, z);
      es.push({ e: y - want, y, want, W, wall, d: e, raw, T, x, z, cls: tw.cls(S2.b), key });
    }
  }
  all.push(...es); by[p.name] = es;
}
const pc = (a, f) => a.slice().sort((x, y) => x - y)[Math.min(a.length - 1, Math.floor(a.length * f))];
const rep = (n, es) => { if (!es.length) return; const a = es.map(o => o.e), ab = a.map(Math.abs); console.log(n.padEnd(20), 'n', String(es.length).padStart(5), 'median', pc(a, 0.5).toFixed(2).padStart(6), 'p05', pc(a, 0.05).toFixed(2).padStart(6), 'p95', pc(a, 0.95).toFixed(2).padStart(6), 'within 0.3', (ab.filter(v => v <= 0.3).length / ab.length * 100).toFixed(1) + '%', 'within 0.6', (ab.filter(v => v <= 0.6).length / ab.length * 100).toFixed(1) + '%', 'below water', es.filter(o => o.y < o.W).length); };
rep('all', all); rep('walls', all.filter(o => o.wall)); rep('natural', all.filter(o => !o.wall)); for (const c of [0, 1, 2]) { rep('class ' + c + ' wall', all.filter(o => o.cls === c && o.wall)); rep('class ' + c + ' natural', all.filter(o => o.cls === c && !o.wall)); }
if (process.argv[4]) for (const k in by) rep(k, by[k]);
console.log(cells, 'cells; blocks per cell', (blocks1 / cells).toFixed(0), 'before', (blocks0 / cells).toFixed(0), 'ms per surface', (ms / cells).toFixed(1), JSON.stringify(H.stats, (k, v) => typeof v === 'number' ? +v.toFixed(1) : v));
const w = all.slice().sort((a, b) => a.e - b.e).slice(0, 8); for (const o of w) console.log(JSON.stringify(o, (k, v) => typeof v === 'number' ? +v.toFixed(2) : v));
