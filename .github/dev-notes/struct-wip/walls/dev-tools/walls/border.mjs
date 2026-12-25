// cuts the parts of work/w1 at the tile border and makes the two halves of a wall meet: work/w1 -> work/w2
//   node border.mjs [x_y ...]
import fs from 'fs'; import * as G from './geo.mjs';
const IN = G.ME + '/work/w1/', OUT = G.ME + '/work/w2/'; fs.mkdirSync(OUT, { recursive: true });
/** pieces of a part inside the rectangle; e0 / e1: 'x' or 'z' side the piece ends on (0 = not on the border) */
export function clip(q, B) {
  const n = q.f.length, out = []; let cur = null; const inn = (x, z) => x >= B.x0 && x <= B.x1 && z >= B.z0 && z <= B.z1;
  const start = (e) => { cur = { p: [], f: [], h: [], e0: e, e1: 0 }; out.push(cur); }, add = (x, z, f, h) => { cur.p.push(x, z); cur.f.push(f); cur.h.push(h); };
  for (let i = 0; i < n; i++) {
    const x = q.p[i * 2], z = q.p[i * 2 + 1]; if (i) { // crossings of the piece i-1 .. i
      const ax = q.p[i * 2 - 2], az = q.p[i * 2 - 1], dx = x - ax, dz = z - az; let t0 = 0, t1 = 1, s0 = 0, s1 = 0, ok = true;
      for (const [d, a, lo, hi, L, H] of [[dx, ax, B.x0, B.x1, 'W', 'E'], [dz, az, B.z0, B.z1, 'N', 'S']]) { if (Math.abs(d) < 1e-9) { if (a < lo || a > hi) ok = false; continue; } let a0 = (lo - a) / d, a1 = (hi - a) / d, l0 = L, l1 = H; if (a0 > a1) { [a0, a1] = [a1, a0]; [l0, l1] = [l1, l0]; } if (a0 > t0) { t0 = a0; s0 = l0; } if (a1 < t1) { t1 = a1; s1 = l1; } }
      if (ok && t1 - t0 > 1e-6) { const at = (t) => [ax + dx * t, az + dz * t, q.f[i - 1] + (q.f[i] - q.f[i - 1]) * t, q.h[i - 1] + (q.h[i] - q.h[i - 1]) * t]; if (!cur) { start(s0); add(...at(t0)); } add(...at(t1)); if (s1) { cur.e1 = s1; cur = null; } }
    } else if (inn(x, z)) { start(0); add(x, z, q.f[0], q.h[0]); }
  }
  return out.filter((c) => c.f.length > 1);
}
const cache = new Map(); function cutTile(tx, ty) {
  const k = tx + '_' + ty; let v = cache.get(k); if (v !== undefined) return v; const f = IN + k + '.json'; if (!fs.existsSync(f)) { cache.set(k, null); return null; }
  const D = JSON.parse(fs.readFileSync(f, 'utf8')), B = G.bounds(tx, ty), parts = [], X = { W: [], E: [], N: [], S: [] }; let id = 0;
  for (const q of D.parts) { const c = clip(q, B); c.forEach((r, i) => { const o = { ...q, ...r, id: id++ }; o.go = q.go && r.e1 === 0 && i === c.length - 1 ? 1 : 0; o.from = q.from && r.e0 === 0 && i === 0 ? 1 : 0; if (r.e0 || i) o.ts = r.e0 ? 4 : o.ts; if (r.e1) o.te = 4; else if (i < c.length - 1) o.te = 0; o.L = 0; for (let j = 2; j < o.p.length; j += 2) o.L += Math.hypot(o.p[j] - o.p[j - 2], o.p[j + 1] - o.p[j - 1]); parts.push(o); if (r.e0) X[r.e0].push({ o, i: 0, dir: 1 }); if (r.e1) X[r.e1].push({ o, i: r.f.length - 1, dir: -1 }); }); }
  D.parts = parts; D.X = X; D.B = B; D.open = D.open.filter((o) => o.x >= B.x0 && o.x < B.x1 && o.z >= B.z0 && o.z < B.z1); cache.set(k, D); if (cache.size > 60) cache.delete(cache.keys().next().value); return D;
}
// both tiles of a border come to the same pairs: each works with the pristine cut of itself and of the neighbour
function match(a, b, ax) { // lists of the two sides, ax: index of the coordinate along the border
  const P = []; a.forEach((p, i) => b.forEach((q, j) => { if (p.dir === q.dir) return; const u = p.o.p[p.i * 2 + ax], v = q.o.p[q.i * 2 + ax], d = Math.abs(u - v), hd = Math.abs(p.o.f[p.i] - q.o.f[q.i]) + Math.abs(p.o.h[p.i] - q.o.h[q.i]); if (d < 1.6 && hd < 1.6) P.push([d + hd * 0.5, i, j]); })); P.sort((x, y) => x[0] - y[0] || x[1] - y[1] || x[2] - y[2]); const A = new Set(), C = new Set(), out = []; for (const [, i, j] of P) { if (A.has(i) || C.has(j)) continue; A.add(i); C.add(j); out.push([a[i], b[j]]); } return out;
}
export function settle(tx, ty, stat) {
  const D = cutTile(tx, ty); if (!D) return null; const B = D.B, R = JSON.parse(JSON.stringify({ parts: D.parts })).parts, set = (e, along, val, f, h, ax) => { const o = R[e.o.id], k = e.i * 2; o.p[k + ax] = val; o.f[e.i] = f; o.h[e.i] = h; o['m' + (e.i ? 1 : 0)] = 1; void along; };
  for (const [s, dx, dy, t, ax] of [['W', -1, 0, 'E', 1], ['E', 1, 0, 'W', 1], ['N', 0, -1, 'S', 0], ['S', 0, 1, 'N', 0]]) {
    const own = D.X[s]; const N = cutTile(tx + dx, ty + dy), edge = s === 'W' ? B.x0 : s === 'E' ? B.x1 : s === 'N' ? B.z0 : B.z1; for (const e of own) R[e.o.id].p[e.i * 2 + 1 - ax] = edge; if (!N) { stat.edge += own.length; continue; }
    const M = dx + dy < 0 ? match(N.X[t], own, ax).map(([p, q]) => [q, p]) : match(own, N.X[t], ax); stat.cross += own.length; stat.met += M.length;
    for (const [e, q] of M) set(e, 0, (e.o.p[e.i * 2 + ax] + q.o.p[q.i * 2 + ax]) / 2, (e.o.f[e.i] + q.o.f[q.i]) / 2, (e.o.h[e.i] + q.o.h[q.i]) / 2, ax);
    // unmatched ones within 0.3 m of the border are only grazing it; others end there
  }
  return { tile: D.tile, stat: D.stat, parts: R, open: D.open };
}
if (process.argv[1].endsWith('border.mjs')) {
  const list = process.argv[2] ? process.argv.slice(2).map((s) => s.split('_').map(Number)) : G.TILES, stat = { cross: 0, met: 0, edge: 0 }; let n = 0;
  for (const [tx, ty] of list) { const D = settle(tx, ty, stat); if (!D) continue; n++; fs.writeFileSync(`${OUT}${tx}_${ty}.json`, JSON.stringify(D)); } console.log('tiles', n, stat);
}
