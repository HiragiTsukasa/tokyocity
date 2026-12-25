// steepest places along the streets on the ground around places, and along the tracks: node slope.mjs place… (R)
import * as H from './h.mjs';
const R = +(process.env.R || 60);
for (const nm of process.argv.slice(2)) {
  const P = await H.place(nm, R), out = [], at = (x, z) => { const c = P.cells.find((c) => x >= c.x0 && x < c.x1 && z >= c.z0 && z < c.z1); return c ? c.lat.heightAt(x, z) : NaN; };
  for (const c of P.cells) for (const rd of c.roads) {
    const rail = rd.cls === 'rail' || rd.cls === 'transit'; if (rd.tunnel || rd.cls === 'path') continue;
    const p = rd.pts; let s = 0, last = [];
    for (let i = 0; i + 3 < p.length; i += 2) { const l = Math.hypot(p[i + 2] - p[i], p[i + 3] - p[i + 1]), n = Math.max(1, Math.round(l / 2));
      for (let k = 0; k < n; k++) { const t = k / n, x = p[i] + (p[i + 2] - p[i]) * t, z = p[i + 1] + (p[i + 3] - p[i + 1]) * t, a = s + l * t; if (!rail && rd.on && rd.on[i >> 1]) { last = []; continue; }
        const y = rail ? (rd.line ? H.levels.profileY(rd.line, a) : NaN) : at(x, z); last.push([a, y, x, z]); while (last.length > 2 && a - last[1][0] > 8) last.shift(); const q = last[0]; if (a - q[0] >= 7 && Math.hypot(x - P.w.x, z - P.w.z) < R) out.push([Math.abs(y - q[1]) / (a - q[0]), rail ? 'rail' : rd.cls, x, z, y, rd.pr ? 'k' + rd.pr.kind : '-']); }
      s += l; }
  }
  if (process.env.CLS) { const m = {}; for (const o of out) { const e = m[o[1]] = m[o[1]] || [0, 0, '']; e[1]++; if (o[0] > e[0]) { e[0] = o[0]; e[2] = o[2].toFixed(0) + ',' + o[3].toFixed(0); } } console.log(nm, Object.entries(m).map(([k, e]) => k + ' ' + (e[0] * 100).toFixed(1) + '% at ' + e[2]).join(' | ')); }
  const g = (f) => { const l = out.filter(f).sort((a, b) => b[0] - a[0]); return l.length + ' max ' + (l[0] ? (l[0][0] * 100).toFixed(1) + '% ' + l[0].slice(1).map((v) => typeof v === 'number' ? v.toFixed(1) : v).join(' ') : '-') + ' over5% ' + l.filter((q) => q[0] > 0.05).length; };
  console.log(nm, 'x', P.w.x.toFixed(1), P.w.z.toFixed(1), '| streets', g((q) => q[1] !== 'rail'), '| rails', g((q) => q[1] === 'rail'), '| crossings', P.cells.reduce((a, c) => a + c.railCrossings.length / 8, 0));
}
