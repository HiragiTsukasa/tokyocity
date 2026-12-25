// drawn heights against the data, line by line of the data (every 8 m): node acc.mjs place … (R=radius, V=1: worst places)
import * as H from './h.mjs';
const { deckAt } = H.levels, O = { d: 0, e: 0, over: 0, end: 0, i: 0, t: 0 }, R = +(process.env.R || 200), KN = ['ground', 'viaduct', 'bridge', 'ramp', 'embank', 'cutting', 'underpass', 'tunnel', 'foot', 'deck', 'indoor'], GN = ['rail', 'mway', 'road', 'road', 'path'];
const all = { n: 0, ok: 0, miss: 0 };
for (const nm of process.argv.slice(2)) {
  const P = await H.place(nm, R), T = {}, bad = [];
  const cellAt = (x, z) => P.cells.find((c) => x >= c.x0 && x < c.x1 && z >= c.z0 && z < c.z1);
  for (const t of P.B._tiles.values()) {
    const L = t.data && t.data.struct && t.data.struct.levels; if (!L) continue;
    for (let i = 0; i < L.n; i++) {
      const code = L.cls[i], g = code < 10 ? 0 : code < 20 ? 1 : code < 40 ? 2 : 4, len = L.lengthOf(i); let j = L.p0[i];
      for (let s = 4; s < len; s += 8) {
        while (j + 2 < L.p0[i + 1] && L.s[j + 1] < s) j++;
        const f = (s - L.s[j]) / (L.s[j + 1] - L.s[j] || 1), x = L.xz[j * 2] + (L.xz[j * 2 + 2] - L.xz[j * 2]) * f, z = L.xz[j * 2 + 1] + (L.xz[j * 2 + 3] - L.xz[j * 2 + 1]) * f;
        if (Math.hypot(x - P.w.x, z - P.w.z) > R) continue;
        const y = L.height(i, s), kd = L.rv[L.stretch(i, s)] & 15; if (y !== y || kd === 7 || kd === 10) continue;
        const c = cellAt(x, z); if (!c) continue;
        const up = kd === 1 || kd === 2 || kd === 3 || kd === 8 || kd === 9; if (!up && g >= 2 && kd === 0) continue;
        let h = NaN, m = 9;
        if (g === 0) { for (const rd of c.roads) if (rd.line && (rd.cls === 'rail' || rd.cls === 'transit')) { const q = rd.pts; let a = 0; for (let k = 0; k + 3 < q.length; k += 2) { const ex = q[k + 2] - q[k], ez = q[k + 3] - q[k + 1], l = Math.hypot(ex, ez) || 1e-6, u = Math.max(0, Math.min(1, ((x - q[k]) * ex + (z - q[k + 1]) * ez) / l / l)), d = Math.hypot(q[k] + ex * u - x, q[k + 1] + ez * u - z); if (d < 1.2) { const v = H.levels.profileY(rd.line, a + l * u); if (d + Math.abs(v - y) < m) { m = d + Math.abs(v - y); h = v; } } a += l; } } }
        if (h !== h) for (const d of c.decks) { if (d.ring || x < d.x0 || x > d.x1 || z < d.z0 || z > d.z1 || (g === 0) !== !!d.rail || (g === 1) !== !!d.motor) continue; const v = deckAt(d.pts, d.ey, x, z, O); if (O.e > 1.5) continue; if (O.e + Math.abs(v - y) < m) { m = O.e + Math.abs(v - y); h = v; } }
        if (h !== h && g === 4) for (const d of c.decks) { if (d.ring || x < d.x0 || x > d.x1 || z < d.z0 || z > d.z1 || d.rail || d.motor) continue; const v = deckAt(d.pts, d.ey, x, z, O); if (O.e > (O.d >= 0 ? d.l : d.r) + 0.5) continue; if (Math.abs(v - y) < m) { m = Math.abs(v - y); h = v; } }
        const gy = c.lat.heightAt(x, z), key = GN[g === 4 ? 4 : g] + ' ' + KN[kd], q = T[key] || (T[key] = { n: 0, ok: 0, miss: 0, max: 0 });
        q.n++; all.n++;
        if (h !== h && (!up || Math.abs(gy - y) < 0.45 || g === 0)) { if (g === 0) { q.miss++; all.miss++; bad.push([9, key, x, z, y, gy, NaN, code]); continue; } h = gy; }
        if (h !== h) { q.miss++; all.miss++; bad.push([y - gy, key + ' MISSING', x, z, y, gy, h, code, L.lay[i]]); continue; }
        const e = Math.abs(h - y); if (e <= 0.3) { q.ok++; all.ok++; } else bad.push([e, key, x, z, y, gy, h, code]); if (e > q.max) q.max = e;
      }
    }
  }
  console.log(nm.padEnd(12), 'decks', P.cells.reduce((a, c) => a + c.decks.length, 0), Object.entries(T).map(([k, q]) => `${k} ${q.ok}/${q.n}${q.miss ? ' miss ' + q.miss : ''} max ${q.max.toFixed(2)}`).join(' | '));
  if (process.env.V) { bad.sort((a, b) => b[0] - a[0]); for (const b of bad.filter((_, i) => i % Math.max(1, Math.floor(bad.length / +process.env.V)) === 0).slice(0, +process.env.V)) console.log('   ', b.map((v) => typeof v === 'number' ? +v.toFixed(2) : v).join(' ')); }
}
console.log('ALL', all, (all.ok / all.n * 100).toFixed(1) + '%');
