// shortlead.mjs name=lat,lon …: ends of street bridges whose street back to the next junction is shorter than 12 m: how far the data falls over it
import { rig, tileOf, PLACES } from './rig.mjs';
const R = await rig(), done = new Set(); let all = 0, short = 0, fall = 0;
for (const a of process.argv.length > 2 ? process.argv.slice(2) : Object.entries(PLACES).map(([n, p]) => n + '=' + p[0] + ',' + p[1])) {
  const [nm, q] = a.split('='), [lat, lon] = q.split(',').map(Number), t = tileOf(lat, lon), key = t.tx + '/' + t.ty; if (done.has(key)) continue; done.add(key);
  let W; try { ({ W } = await R.build(t.tx, t.ty, { cells: () => false })); } catch (e) { console.log(nm, 'ERR', String(e).slice(0, 80)); continue; }
  const tw = W.hydro.at(t.tx, t.ty), N = tw.w.node, L = tw.w.lead, P = tw.w.way, g = (x, z) => W.hydro.groundAt(x, z);
  for (let i = 0; i < tw.nn; i++) { const o = i * 5; if (N[o + 2] !== 0) continue; all++; const n = L[i * 2 + 1], b = L[i * 2]; if (!n || n >= 3) continue; short++;
    const h = []; for (let j = 0; j < n; j++) h.push(g(P[b + j * 2], P[b + j * 2 + 1])); const e = g(N[o], N[o + 1]), f = h[n - 1] - e; if (f > 0.8) { fall++; console.log(nm, N[o].toFixed(1), N[o + 1].toFixed(1), 'n', n, 'end', e.toFixed(2), 'street', h.map((v) => v.toFixed(2)).join(' '), 'fall', f.toFixed(2)); } }
}
console.log('ends', all, 'short', short, 'falling', fall); process.exit(0);
