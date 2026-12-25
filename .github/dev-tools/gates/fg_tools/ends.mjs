// Does the ground carry a street up to its bridge? At the last 0.3 m before the end of every street at a bridge, on five lines across its carriageway: height of the drawn ground against that 3 … 6 m before the end on the centre line (carried on). ROOT=<checkout> node ends.mjs name:lat,lon …
import { makeWorld, geo } from './wn.mjs';
const K = 8, tot = { n: 0, a: 0, b: 0, c: 0 };
for (const a of process.argv.slice(2)) {
  const [nm, ll] = a.split(':'), [lat, lon] = ll.split(',').map(Number), M = await makeWorld(), W = M.W, tl = await M.at(lat, lon, 1), cells = [];
  for (let cy = 0; cy < K; cy++) for (let cx = 0; cx < K; cx++) { try { const c = M.cell(tl.tx * K + cx, tl.ty * K + cy); cells.push(c); W.cells.set(c.gx * 1048576 + c.gy, c); } catch (e) { } }
  const EK = new Set(), key = (x, z) => Math.round(x * 2) + '/' + Math.round(z * 2); for (const c of cells) for (const r of c.roads) if ((r.elev || r.ey) && !['rail', 'transit', 'path'].includes(r.cls)) { const p = r.pts, e = p.length - 2; for (const k of [0, e]) for (let u = -1; u <= 1; u++) for (let v = -1; v <= 1; v++) EK.add((Math.round(p[k] * 2) + u) + '/' + (Math.round(p[k + 1] * 2) + v)); }
  const capOf = (r) => { const p = r.pts, e = p.length - 2; return (EK.has(key(p[0], p[1])) ? 1 : 0) | (EK.has(key(p[e], p[e + 1])) ? 2 : 0); };
  let n = 0, n1 = 0, n2 = 0, n3 = 0; const out = [];
  for (const c of cells) for (const r of c.roads) {
    if (r.tunnel || r.elev || r.ey || ['path', 'rail', 'transit'].includes(r.cls) || r.width < 2.5 ) continue; const cap = capOf(r); if (!cap) continue;
    const q = r.pts, L = q.length;
    for (const e of [1, 2]) { if (!(cap & e)) continue; const i = e === 1 ? 0 : L - 2, j = e === 1 ? 2 : L - 4; let ux = q[j] - q[i], uz = q[j + 1] - q[i + 1]; let ll = 0; for (let u = 0; u + 3 < L; u += 2) ll += Math.hypot(q[u + 2] - q[u], q[u + 3] - q[u + 1]); if (ll < 3) continue; const l = Math.hypot(ux, uz) || 1; ux /= l; uz /= l;
      const Y = (s, o) => { const x = q[i] + ux * s - uz * o, z = q[i + 1] + uz * s + ux * o; return W._cellAt(x, z) ? W.terrainY(x, z) : NaN; };
      const y3 = Y(3, 0), y6 = Y(6, 0), to = l > 6 ? y3 + (y3 - y6) * 0.9 : y3; let d = 0; for (const o of [-0.8, -0.4, 0, 0.4, 0.8]) d = Math.max(d, Math.abs(Y(0.3, o * r.width / 2) - to)); if (!(d >= 0)) continue;
      n++; if (d > 0.3) n1++; if (d > 0.6) n2++; if (d > 1.2) { n3++; const g = geo.worldToLonLat(q[i], q[i + 1]); out.push([d, `${d.toFixed(1)} m at (${q[i].toFixed(0)}, ${q[i + 1].toFixed(0)}) ${g.lat.toFixed(5)},${g.lon.toFixed(5)} ${r.cls} ${r.name || ''}`]); } }
  }
  out.sort((p, q) => q[0] - p[0]); console.log(nm.padEnd(11), n, 'ends at bridges; the last bit of the road off its line by > 0.3 / 0.6 / 1.2 m:', n1, n2, n3); for (const o of out.slice(0, 3)) console.log('     ', o[1]);
  tot.n += n; tot.a += n1; tot.b += n2; tot.c += n3;
}
console.log('ALL', JSON.stringify(tot)); process.exit(0);
