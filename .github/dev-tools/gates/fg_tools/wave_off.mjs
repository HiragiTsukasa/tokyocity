// Teeth of the banks beside streets: along lines 1, 2, 3, 4 and 6 m beyond the outer edge of every street (its pavement included): bends of the drawn ground within 12 m that the elevation data does not have. ROOT=<checkout> node wave_off.mjs name:lat,lon …
import { makeWorld, geo } from './wn.mjs';
const K = 8, OFF = [1, 2, 3, 4, 6], T = OFF.map(() => ({ m: 0, a: 0, b: 0, c: 0, s: 0 }));
for (const a of process.argv.slice(2)) {
  const [nm, ll] = a.split(':'), [lat, lon] = ll.split(',').map(Number), M = await makeWorld(), W = M.W, tl = await M.at(lat, lon, 1), cells = [];
  for (let cy = 0; cy < K; cy++) for (let cx = 0; cx < K; cx++) { try { const c = M.cell(tl.tx * K + cx, tl.ty * K + cy); cells.push(c); W.cells.set(c.gx * 1048576 + c.gy, c); } catch (e) { } }
  const R = OFF.map(() => ({ m: 0, a: 0, b: 0, c: 0, s: 0 })), ways = [];
  for (const c of cells) for (const r of c.roads) if (!(r.tunnel || r.elev || ['path', 'rail', 'transit'].includes(r.cls) || r.width < 2.5)) ways.push(r);
  // (is a place inside of any street? Lines that cross another street are not a bank)
  const G = 16, grid = new Map(); for (const r of ways) { const q = r.pts, m = r.width / 2 + (r.sidewalk || 0) + 1; for (let i = 0; i + 3 < q.length; i += 2) { const x0 = Math.floor((Math.min(q[i], q[i + 2]) - m) / G), x1 = Math.floor((Math.max(q[i], q[i + 2]) + m) / G), z0 = Math.floor((Math.min(q[i + 1], q[i + 3]) - m) / G), z1 = Math.floor((Math.max(q[i + 1], q[i + 3]) + m) / G); for (let v = z0; v <= z1; v++) for (let u = x0; u <= x1; u++) { const k = u * 65536 + v; let l = grid.get(k); if (!l) grid.set(k, l = []); l.push(r, i); } } }
  const inside = (x, z) => { const l = grid.get(Math.floor(x / G) * 65536 + Math.floor(z / G)); if (!l) return false; for (let k = 0; k < l.length; k += 2) { const r = l[k], i = l[k + 1], q = r.pts, ex = q[i + 2] - q[i], ez = q[i + 3] - q[i + 1], l2 = ex * ex + ez * ez || 1, t = Math.max(0, Math.min(1, ((x - q[i]) * ex + (z - q[i + 1]) * ez) / l2)); if (Math.hypot(q[i] + ex * t - x, q[i + 1] + ez * t - z) < r.width / 2 + (r.sidewalk || 0) + 0.3) return true; } return false; };
  for (const r of ways) { const q = r.pts;
    for (const s of [-1, 1]) for (let o = 0; o < OFF.length; o++) { const e = r.width / 2 + (s < 0 && r.swSide === 1 ? 0 : r.sidewalk || 0) + OFF[o], Y = [], D = [];
      for (let i = 0; i + 3 < q.length; i += 2) { const ex = q[i + 2] - q[i], ez = q[i + 3] - q[i + 1], l = Math.hypot(ex, ez), n = Math.max(1, Math.round(l / 1.5)); if (l < 1e-3) continue; for (let k = 0; k < n; k++) { const x = q[i] + ex * k / n - s * ez / l * e, z = q[i + 1] + ez * k / n + s * ex / l * e; if (!W._cellAt(x, z) || inside(x, z) || W._wetAt(x, z)) { Y.push(NaN); D.push(NaN); } else { Y.push(W.terrainY(x, z)); D.push(M.t.heightAt(x, z)); } } }
      const sw = (A, i) => { let v = 0; for (let k = 1; k < 8; k++) { const e = A[i + k] - (A[i] + (A[i + 8] - A[i]) * k / 8); if (!(Math.abs(e) <= Math.abs(v))) v = e; } return Math.abs(v); };
      for (let i = 0; i + 8 < Y.length; i++) { const g = sw(Y, i), d = sw(D, i); if (!(g >= 0) || !(d >= 0)) continue; const b = R[o]; b.m += 1.5; const f = g - d; if (f > 0.3) b.a += 1.5; if (f > 0.6) b.b += 1.5; if (f > 1) b.c += 1.5; b.s += Math.max(0, f) * 1.5; } } }
  console.log(nm.padEnd(11), OFF.map((v, o) => `+${v} m: ${(R[o].m / 1000).toFixed(1)} km >0.3 ${(R[o].a).toFixed(0)} >0.6 ${(R[o].b).toFixed(0)} >1 ${(R[o].c).toFixed(0)}`).join(' | '));
  R.forEach((b, o) => { for (const k in b) T[o][k] += b[k]; });
}
console.log('ALL        ', OFF.map((v, o) => `+${v} m: ${(T[o].m / 1000).toFixed(1)} km >0.3 ${(T[o].a).toFixed(0)} >0.6 ${(T[o].b).toFixed(0)} >1 ${(T[o].c).toFixed(0)} mean ${(T[o].s / T[o].m).toFixed(4)}`).join(' | ')); process.exit(0);
