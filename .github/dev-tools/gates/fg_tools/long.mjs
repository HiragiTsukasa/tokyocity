// long.mjs name:lat,lon …: does a street climb or fall along its middle where the elevation data does not? slope over 6 m, every 2 m, per z14 tile
// (steps, i.e. more than 15 % steeper than the data over the same stretch evened out over 16 m); by kind of place: ramp (within 200 m of a tunnel mouth), bridge end, other
import { makeWorld, geo, ROOT } from './wn.mjs';
const { Streets } = await import(ROOT + '/js/streets.js?' + (globalThis.VQ || 'v=4')).catch(() => ({ Streets: null }));
const T = { n: 0, a: 0, b: 0, ramp: 0, cap: 0, oth: 0 };
for (const a of process.argv.slice(2)) {
  const [nm, ll] = a.split(':'), [lat, lon] = ll.split(',').map(Number), M = await makeWorld(), W = M.W, tl = await M.at(lat, lon, 1), S = { n: 0, a: 0, b: 0, ramp: 0, cap: 0, oth: 0 }, hot = [];
  const cells = []; for (let cy = 0; cy < 8; cy++) for (let cx = 0; cx < 8; cx++) { const c = M.cell(tl.tx * 8 + cx, tl.ty * 8 + cy); W.cells.set(c.gx * 1048576 + c.gy, c); cells.push(c); }
  const mouths = []; for (const c of cells) for (const r of c.roads) if (r.tunnel && r.cls !== 'path') mouths.push(r.pts[0], r.pts[1], r.pts[r.pts.length - 2], r.pts[r.pts.length - 1]);
  const seen = new Set();
  for (const c of cells) for (const r of c.roads) {
    if (r.tunnel || r.elev || r.di >= 0 || r.layer > 0 || ['path', 'rail', 'transit'].includes(r.cls) || r.sub === 'steps') continue;
    const p = r.pts, key = p[0].toFixed(1) + p[1].toFixed(1) + p[p.length - 2].toFixed(1) + p[p.length - 1].toFixed(1); if (seen.has(key)) continue; seen.add(key);
    const cum = [0]; for (let i = 2; i < p.length; i += 2) cum.push(cum[cum.length - 1] + Math.hypot(p[i] - p[i - 2], p[i + 1] - p[i - 1])); const len = cum[cum.length - 1];
    const at = (s) => { let i = 0; while (i < cum.length - 2 && cum[i + 1] < s) i++; const l = cum[i + 1] - cum[i] || 1, t = (s - cum[i]) / l; return [p[i * 2] + (p[i * 2 + 2] - p[i * 2]) * t, p[i * 2 + 1] + (p[i * 2 + 3] - p[i * 2 + 1]) * t]; };
    const dat = (s) => { let y = 0; for (let q = -8; q <= 8; q += 4) { const v = at(s + q); y += M.t.heightAt(v[0], v[1]); } return y / 5; };
    for (let s = 0; s + 6 <= len; s += 2) {
      const u = at(s), v = at(s + 6); if (!W._cellAt(u[0], u[1]) || !W._cellAt(v[0], v[1])) continue;
      const g = (W.terrainY(v[0], v[1]) - W.terrainY(u[0], u[1])) / 6; if (g !== g) continue; S.n++;
      if (Math.abs(g) < 0.12) continue;
      const d = (dat(s + 6) - dat(s)) / 6, e = Math.abs(g - d); if (!(e > 0.15)) continue;
      S.a++; if (e > 0.3) S.b++;
      let m = Infinity; for (let i = 0; i < mouths.length; i += 2) m = Math.min(m, Math.hypot(mouths[i] - u[0], mouths[i + 1] - u[1]));
      const k = ((r.cap & 1) && s < 16) || ((r.cap & 2) && len - s < 22) ? 'cap' : m < 200 ? 'ramp' : 'oth'; S[k]++; hot.push([e, r.cls, k, u, W.terrainY(u[0], u[1]), W.terrainY(v[0], v[1]), dat(s), dat(s + 6)]);
    }
  }
  for (const k in T) T[k] += S[k]; hot.sort((x, y) => y[0] - x[0]);
  console.log(`${nm}: ${(S.n * 2 / 1000).toFixed(1)} km; steeper than the data by > 15 %: ${S.a * 2} m, > 30 %: ${S.b * 2} m (near a tunnel mouth ${S.ramp * 2}, at a bridge end ${S.cap * 2}, other ${S.oth * 2})`);
  const L = []; for (const h of hot) { if (L.some((q) => Math.hypot(q[3][0] - h[3][0], q[3][1] - h[3][1]) < 40)) continue; L.push(h); if (L.length >= 6) break; }
  for (const h of L) { const g = geo.worldToLonLat(h[3][0], h[3][1]); console.log(`    ${(h[0] * 100).toFixed(0)} % ${h[1]} ${h[2]} at (${h[3].map((v) => v.toFixed(0))}) ${g.lat.toFixed(5)},${g.lon.toFixed(5)}: game ${h[4].toFixed(1)} -> ${h[5].toFixed(1)}, data ${h[6].toFixed(1)} -> ${h[7].toFixed(1)}`); }
}
console.log('ALL', JSON.stringify(T)); process.exit(0);
