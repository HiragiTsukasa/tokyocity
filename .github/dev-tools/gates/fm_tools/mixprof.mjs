// self and inclusive time per function of js/plateau.js + js/cutout.js while cells and tiles come in: ROOT=… node mixprof.mjs place [cells every n frames]
import { bench } from './pbench.mjs';
import { PL } from './places.mjs';
import { Session } from 'inspector';
const S = new Session(); S.connect(); const post = (m, p) => new Promise((r, j) => S.post(m, p, (e, v) => e ? j(e) : r(v)));
await post('Profiler.enable'); await post('Profiler.setSamplingInterval', { interval: 250 }); await post('Profiler.start');
const [lat, lon] = PL[process.argv[2]]; await bench({ lat, lon, mixed: true, every: +(process.argv[3] || 6), R: 420 });
const { profile: pr } = await post('Profiler.stop'), by = new Map(pr.nodes.map((n) => [n.id, n])), par = new Map(); for (const n of pr.nodes) for (const c of n.children || []) par.set(c, n.id);
const nm = (n) => n.callFrame.functionName + '@' + n.callFrame.url.replace(/^.*\//, '').replace(/\?.*/, '').replace('.js', '') + ':' + (n.callFrame.lineNumber + 1), mine = (n) => /\/(plateau|cutout)\.js/.test(n.callFrame.url);
const se = new Map(), to = new Map(), ln = new Map(); let sum = 0;
pr.samples.forEach((id, k) => { const d = Math.min(4, pr.timeDeltas[k] / 1000); let n = by.get(id); const seen = new Set(); if (mine(n)) { se.set(nm(n), (se.get(nm(n)) || 0) + d); sum += d; } for (let i = id; i != null; i = par.get(i)) { n = by.get(i); if (!mine(n)) continue; const s = nm(n); if (seen.has(s)) continue; seen.add(s); to.set(s, (to.get(s) || 0) + d); } });
for (const n of pr.nodes) if (mine(n)) for (const p of n.positionTicks || []) { const k = (/cutout/.test(n.callFrame.url) ? 'c' : 'p') + p.line; ln.set(k, (ln.get(k) || 0) + p.ticks); }
const top = (m, n) => [...m].sort((a, b) => b[1] - a[1]).slice(0, n).map(([k, v]) => k + ' ' + v.toFixed(0)).join(' | ');
console.log(process.argv[2], 'self in these files', sum.toFixed(0), 'ms'); console.log('self:', top(se, 30)); console.log('inclusive:', top(to, 34)); console.log('lines:', top(ln, 30));
process.exit(0);
