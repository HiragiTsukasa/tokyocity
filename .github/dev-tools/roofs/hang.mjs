// corners of roofs on posts that hang lower than 1.9 m, or more than 2.5 m under their roof: ROOT=<checkout> node hang.mjs id:lat,lon …
import { bench } from './rig.mjs';
for (const a of process.argv.slice(2)) { const [id, ll] = a.split(':'), [lat, lon] = ll.split(',').map(Number), B = await bench({ lat, lon, R: 300, pr: 260 }), { pl } = B; let n = 0, bad = [];
  for (const t of pl._shown) if (t.cut) for (const [i, C] of t.cut) if (!C.plan) { n++; let m = 0, w = 0;
    for (let k = 0; k < t.meshes.length; k++) { const X = pl._tris(t, k), P = t.meshes[k].geometry.attributes.position.array; for (let u = X.off[i]; u < X.off[i + 1]; u++) for (let e = 0; e < 3; e++) { const v = X.I ? X.I[X.list[u] * 3 + e] : X.list[u] * 3 + e, y = P[v * 3 + 1], g = pl._ground(P[v * 3] + t.ox, P[v * 3 + 2] + t.oz); if (y - g < 1.9) { m++; w = Math.max(w, 1.9 - y + g); } } }
    if (m) bad.push(t.key + '#' + i + ':' + m + '/' + w.toFixed(1)); }
  console.log(id, 'roofs', n, 'hanging', bad.length, bad.join(' ')); }
process.exit(0);
