// the streets over the box of one model and what _passages sees: node small.mjs place tile#i
import { bench, ROOT } from './pbench.mjs';
import { PL } from './places.mjs';
const [lat, lon] = PL[process.argv[2]], B = await bench({ lat, lon }), { pl, W } = B;
for (const id of process.argv.slice(3)) { const [key, n] = id.split('#'), t = pl.tiles.get(key), i = +n, o = i * 12, b = t.bld; console.log(id, 'cv', t.cv[i], 'box', b.slice(o, o + 4).map((v) => +v.toFixed(1)).join(' '), 'top', b[o + 4], 'dip', t.dip[i], 'area', b[o + 7], 'seen', t.seen[i]);
  const ways = pl._ways(t);
  for (const L of ways.lines) { const p = L[0], tg = L[1]; let hit = false; for (let k = 0; k + 3 < p.length && !hit; k += 2) hit = Math.max(p[k], p[k + 2]) >= b[o] - tg && Math.min(p[k], p[k + 2]) <= b[o + 2] + tg && Math.max(p[k + 1], p[k + 3]) >= b[o + 1] - tg && Math.min(p[k + 1], p[k + 3]) <= b[o + 3] + tg; if (hit) console.log('  street', L[4], 'tg', tg.toFixed(2), 'hw', L[2].toFixed(2), 'n', p.length / 2, Array.from(p).map((v) => v.toFixed(1)).join(' ').slice(0, 300)); }
  for (const f of ways.houses) if (f.cx + f.rad > b[o] && f.cx - f.rad < b[o + 2] && f.cz + f.rad > b[o + 1] && f.cz - f.rad < b[o + 3]) console.log('  house h', f.h, 'c', f.cx.toFixed(1), f.cz.toFixed(1), 'rad', f.rad.toFixed(1), 'hidden', f.hidden, 'pass', f.pass);
  const T = pl._standsOn(t, i); console.log('  stands on', T.length / 6, Array.from(T).map((v, j) => (v + (j & 1 ? t.oz : t.ox)).toFixed(1)).join(' ').slice(0, 500));
  const P0 = pl._passages; pl._passages = function (...a) { const r = P0.apply(this, a); console.log('  passages →', r && r.length); return r; }; const C = pl._survey(t, i, ways, true); console.log('  survey →', C && C.kind); pl._passages = P0; }
process.exit(0);
