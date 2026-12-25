// summary of a .cpuprofile: self and inclusive time by function. usage: node profsum.mjs file.cpuprofile [n] [root function to restrict to]
import { readFileSync } from 'fs';
const files = process.argv[2].split(','), n = +(process.argv[3] || 30), only = process.argv[4];
const self = new Map(), inc = new Map(), file = new Map(); let sum = 0, idle = 0;
const nm = (nd) => { const f = nd.callFrame; return (f.functionName || '(anon)') + '@' + f.url.replace(/^.*\//, '').replace(/\?.*/, '') + ':' + (f.lineNumber + 1); };
for (const fl of files) { const P = JSON.parse(readFileSync(fl)), by = new Map(), par = new Map();
for (const nd of P.nodes) { by.set(nd.id, nd); for (const c of nd.children || []) par.set(c, nd.id); }
for (let i = 0; i < P.samples.length; i++) {
  const nd = by.get(P.samples[i]), dt = Math.min(5000, P.timeDeltas[i + 1] || 0) / 1000, f0 = nd.callFrame.functionName;
  if (f0 === '(idle)' || f0 === '(program)' || f0 === '(root)') { idle += dt; continue; }
  if (only) { let a = nd, ok = false; while (a) { if (a.callFrame.functionName === only) { ok = true; break; } a = by.get(par.get(a.id)); } if (!ok) continue; }
  sum += dt; const k = nm(nd); self.set(k, (self.get(k) || 0) + dt); const ff = k.replace(/^.*@/, '').replace(/:.*/, ''); file.set(ff, (file.get(ff) || 0) + dt);
  const seen = new Set(); let a = nd; while (a) { const q = nm(a); if (!seen.has(q)) { seen.add(q); inc.set(q, (inc.get(q) || 0) + dt); } a = by.get(par.get(a.id)); }
}
}
for (const m of [self, inc, file]) for (const [k, v] of m) m.set(k, v / files.length);
sum /= files.length; idle /= files.length;
const top = (m) => [...m].sort((x, y) => y[1] - x[1]).slice(0, n).map(([k, v]) => '  ' + v.toFixed(0).padStart(6) + ' ' + (100 * v / sum).toFixed(1).padStart(5) + '%  ' + k).join('\n');
console.log('sum ms', sum.toFixed(0), 'idle', idle.toFixed(0)); console.log('FILES\n' + top(file)); console.log('SELF\n' + top(self)); console.log('INCLUSIVE\n' + top(inc));
