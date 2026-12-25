// which buildings are examined how often and for how long while the map comes in: ROOT=… node often.mjs place [cells every n frames]
import { bench } from './pbench.mjs';
import { PL } from './places.mjs';
import { ROOT } from './pbench.mjs';
import fs from 'fs';
const { Plateau } = await import(ROOT + '/js/plateau.js?' + (globalThis.VQ || 'v=4')), P = Plateau.prototype, M = new Map(), fd = fs.openSync('/proc/self/task/' + process.pid + '/schedstat', 'r'), buf = Buffer.alloc(64), cpu = () => { const n = fs.readSync(fd, buf, 0, 64, 0); return parseInt(buf.toString('latin1', 0, n)) / 1e6; };
const g = P._survey; P._survey = function (t, i, ways, mapped) { const a = cpu(), r = g.call(this, t, i, ways, mapped), d = cpu() - a, k = t.key + '#' + i, e = M.get(k) || M.set(k, { n: 0, ms: 0, list: [], b: t.bld.subarray(i * 12, i * 12 + 5) }).get(k); e.n++; e.ms += d; e.list.push(d.toFixed(0) + (mapped ? 'M' : '') + (r ? '+' : '-')); return r; };
const [lat, lon] = PL[process.argv[2]]; await bench({ lat, lon, mixed: true, every: +(process.argv[3] || 6), R: 420 });
const H = {}; for (const e of M.values()) H[e.n] = (H[e.n] || 0) + 1; console.log(process.argv[2], 'buildings by number of examinations', JSON.stringify(H), 'sum', [...M.values()].reduce((s, e) => s + e.ms, 0).toFixed(0), 'ms');
for (const [k, e] of [...M].sort((a, b) => b[1].ms - a[1].ms).slice(0, 14)) console.log('  ', k, (e.b[2] - e.b[0]).toFixed(0) + 'x' + (e.b[3] - e.b[1]).toFixed(0) + ' m h ' + e.b[4].toFixed(0), e.n + '×', e.ms.toFixed(0) + ' ms:', e.list.join(' '));
process.exit(0);
