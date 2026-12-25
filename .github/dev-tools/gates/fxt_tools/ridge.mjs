// ridge.mjs k/n: all crossings below mapped railway bridges: street level there, own height of the track (step 3), heights of the ground along the straight line of the street on both sides
import fs from 'fs';
import { rig, tileOf, PLACES } from './rig.mjs';
const part = process.argv[2] || '0/1', [k, n] = part.split('/').map(Number), R = await rig(), seen = new Set(), out = [], F = 8;
let names = Object.keys(PLACES).filter((nm) => { const t = tileOf(...PLACES[nm]), q = t.tx + '/' + t.ty; if (seen.has(q)) return false; seen.add(q); return true; }).filter((_, i) => i % n === k);
for (const nm of names) {
  const t = tileOf(...PLACES[nm]), { W } = await R.build(t.tx, t.ty), T = W.tracks, h = W.hydro; let c0 = 0;
  for (let gy = t.ty * 8; gy < t.ty * 8 + 8; gy++) for (let gx = t.tx * 8; gx < t.tx * 8 + 8; gx++) {
    const S = T._samples(gx, gy); if (!S) continue;
    const roads = W._records(W._tiles.get(t.tx * 1048576 + t.ty), gx, gy).roads;
    for (const [i, l] of S.over) for (const c of l) {
      // direction of the way there
      let best = 1e9, tx = 0, tz = 0, cls = '', name = '';
      for (const w of roads) { if (w.tunnel || w.elev || w.bridge || w.cls === 'rail' || w.cls === 'transit') continue; const q = w.pts; for (let j = 0; j + 3 < q.length; j += 2) { const ex = q[j + 2] - q[j], ez = q[j + 3] - q[j + 1], l2 = ex * ex + ez * ez || 1; let u = ((c.x - q[j]) * ex + (c.z - q[j + 1]) * ez) / l2; u = u < 0 ? 0 : u > 1 ? 1 : u; const d = Math.hypot(q[j] + ex * u - c.x, q[j + 1] + ez * u - c.z); if (d < best) { best = d; const L = Math.sqrt(l2); tx = ex / L; tz = ez / L; cls = w.cls; name = w.name || ''; } } }
      const g = []; for (let s = -96; s <= 96; s += 8) g.push(+h.groundAt(c.x + tx * s, c.z + tz * s).toFixed(2));
      out.push({ nm, x: +c.x.toFixed(1), z: +c.z.toFixed(1), cls, name, y: +c.y.toFixed(2), v: +T._y2(S, i).toFixed(2), y3: +T._y3(S, i).toFixed(2), br: c.br ? 1 : 0, room: c.room, g }); c0++;
    }
  }
  console.log(nm, c0);
}
fs.writeFileSync('../out/ridge_' + part.replace('/', 'of') + '.json', JSON.stringify(out)); process.exit(0);
