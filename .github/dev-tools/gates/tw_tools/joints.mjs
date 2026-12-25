// node joints.mjs <names>: over all joints of street decks with the ground: how far the ground across the road differs from the deck's end
import { makeWorld, WT } from './wn.mjs';
const pct = (a, p) => { a.sort((x, y) => x - y); return a.length ? a[Math.min(a.length - 1, Math.floor(a.length * p))].toFixed(3) : '-'; };
const all = [], allP = [], bad = [];
for (const nm of process.argv.slice(2)) {
  const p = WT.P[nm] || nm.split(',').map(Number), M = await makeWorld(), tl = await M.at(p[0], p[1], 1), lo = [], hi = [], pa = [];
  for (let cy = 0; cy < 8; cy++) for (let cx = 0; cx < 8; cx++) {
    const c = M.cell(tl.tx * 8 + cx, tl.ty * 8 + cy);
    for (const rd of c.roads) if (rd.parts && rd.cls !== 'rail' && rd.cls !== 'transit') for (const q of rd.parts) if (q.ey) for (const e of [0, 1]) {
      if (!q.touch[e]) continue;
      const n = q.pts.length / 2, i = e ? n - 1 : 0, j = e ? n - 2 : 1, x = q.pts[i * 2], z = q.pts[i * 2 + 1];
      let ux = q.pts[j * 2] - x, uz = q.pts[j * 2 + 1] - z; const l = Math.hypot(ux, uz) || 1; ux /= l; uz /= l;
      const h = rd.width / 2 + rd.sidewalk; let a = 0, b = 0;
      for (let f = -1; f <= 1; f += 0.125) { const X = x + uz * h * f, Z = z - ux * h * f; if (X < c.x0 || X > c.x1 || Z < c.z0 || Z > c.z1) continue; const d = c.lat.heightAt(X, Z) - q.ey[i]; if (d > a) a = d; if (-d > b) b = -d; }
      if (rd.cls === 'path') pa.push(Math.max(a, b)); else { hi.push(a); lo.push(b); if (Math.max(a, b) > 0.3) bad.push([nm, rd.cls, x.toFixed(1), z.toFixed(1), 'hi ' + a.toFixed(2), 'lo ' + b.toFixed(2)].join(' ')); }
    }
  }
  console.log(nm, 'streets', hi.length, 'ground higher by 50/90/95/max', pct(hi, .5), pct(hi, .9), pct(hi, .95), pct(hi, 1), ' lower', pct(lo, .5), pct(lo, .9), pct(lo, .95), pct(lo, 1), ' paths', pa.length, pct(pa, .5), pct(pa, .95), pct(pa, 1));
}
console.log(bad.slice(0, 40).join('\n'));
