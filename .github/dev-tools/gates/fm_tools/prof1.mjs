// where the time of one examination goes: ROOT=… node prof1.mjs place tile#i [repeats]
import { bench } from './pbench.mjs';
import { PL } from './places.mjs';
import { Session } from 'inspector';
const [lat, lon] = PL[process.argv[2]], [key, i] = process.argv[3].split('#'), N = +(process.argv[4] || 40), B = await bench({ lat, lon, R: 420 }), pl = B.pl, t = pl._shown.find((t) => t.key === key);
const C0 = t.cut && t.cut.get(+i); if (C0) pl._close(t, +i, C0); const ways = pl._ways(t), b = t.bld, o = i * 12;
let near = 0; for (let k = 0; k < ways.length; k += 7) { const h = ways[k + 4]; if (!(Math.max(ways[k], ways[k + 2]) < b[o] - h || Math.min(ways[k], ways[k + 2]) > b[o + 2] + h || Math.max(ways[k + 1], ways[k + 3]) < b[o + 1] - h || Math.min(ways[k + 1], ways[k + 3]) > b[o + 3] + h)) near++; }
console.log('box', (b[o + 2] - b[o]).toFixed(0), 'x', (b[o + 3] - b[o + 1]).toFixed(0), 'm, res', t.hm.res.toFixed(2), 'cells', Math.round((b[o + 2] - b[o]) * (b[o + 3] - b[o + 1]) / t.hm.res ** 2), 'ways near', near, 'kind', C0 && C0.kind);
for (let k = 0; k < 10; k++) pl._survey(t, +i, ways, true);
const S = new Session(); S.connect(); const post = (m, p) => new Promise((r, j) => S.post(m, p, (e, v) => e ? j(e) : r(v)));
await post('Profiler.enable'); await post('Profiler.setSamplingInterval', { interval: 200 }); await post('Profiler.start'); const t0 = performance.now(); for (let k = 0; k < N; k++) pl._survey(t, +i, ways, true); const ms = performance.now() - t0;
const { profile } = await post('Profiler.stop'); const self = new Map(), ln = new Map(); const by = new Map(profile.nodes.map((n) => [n.id, n])); profile.samples.forEach((id, k) => { const n = by.get(id), d = profile.timeDeltas[k] / 1000, f = n.callFrame.functionName + ':' + (n.callFrame.lineNumber + 1); self.set(f, (self.get(f) || 0) + d); });
for (const n of profile.nodes) for (const p of n.positionTicks || []) { const k = n.callFrame.url.split('/').pop().split('?')[0] + ':' + p.line; ln.set(k, (ln.get(k) || 0) + p.ticks); }
console.log((ms / N).toFixed(1), 'ms each'); console.log([...self].sort((a, b) => b[1] - a[1]).slice(0, 14).map(([k, v]) => `${k} ${(v / N).toFixed(2)}`).join('  ')); const T = [...ln.values()].reduce((a, b) => a + b, 0); console.log([...ln].sort((a, b) => b[1] - a[1]).slice(0, 24).map(([k, v]) => `${k} ${(100 * v / T).toFixed(0)}%`).join('  '));
process.exit(0);
