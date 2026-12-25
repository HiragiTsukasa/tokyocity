// cost of examining the real buildings while map cells and building tiles come in together: ROOT=… node mixed.mjs place[,place] [cells every n frames]
import { bench } from './pbench.mjs';
import { PL } from './places.mjs';
import { ROOT } from './pbench.mjs';
const { Plateau } = await import(ROOT + '/js/plateau.js?' + (globalThis.VQ || 'v=4')), P = Plateau.prototype, S = {};
import fs from 'fs';
// CPU time of the main thread (ms): other programs on the machine do not count
const fd = fs.openSync('/proc/self/task/' + process.pid + '/schedstat', 'r'), buf = Buffer.alloc(64), cpu = () => { const n = fs.readSync(fd, buf, 0, 64, 0); return parseInt(buf.toString('latin1', 0, n)) / 1e6; };
for (const f of ['update', '_refreshWalls', '_survey', '_decide', '_ways', '_standing', '_passages', '_levels', '_cut', '_raise', '_compile', '_line', '_skirt', '_markCells', '_refreshCell', '_seat', '_reseat', '_applyStep', '_build', '_openAgain', '_refreshOpen']) { const g = P[f]; if (!g) continue; P[f] = function (...a) { const s = S[f] || (S[f] = { n: 0, ms: 0, max: 0, und: 0, undMs: 0 }), t = cpu(), r = g.apply(this, a), d = cpu() - t; s.n++; s.ms += d; if (d > s.max) s.max = d; if (f === '_survey' && (r === 0 || (r == null && g.length > 3 && !a[3]))) { s.und++; s.undMs += d; } return r; }; }
for (const name of process.argv[2].split(',')) { for (const k in S) delete S[k]; const [lat, lon] = PL[name], B = await bench({ lat, lon, mixed: true, every: +(process.argv[3] || 6), R: 420 });
  let nb = 0; for (const t of B.pl._shown) nb += t.bld.length / 12;
  console.log(name, 'tiles', B.pl._shown.length, 'buildings', nb, 'cells', B.cells, 'frames', B.frames, '|', Object.entries(S).sort((a, b) => b[1].ms - a[1].ms).map(([k, s]) => `${k} ${s.n}/${s.ms.toFixed(0)}/${s.max.toFixed(0)}${k === '_survey' ? ` (undecided ${s.und}/${s.undMs.toFixed(0)})` : ''}`).join('  ')); }
process.exit(0);
