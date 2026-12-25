// Who calls a function: stacks above it with their share. usage: node callers.mjs <file.cpuprofile> <function name> [depth] [n]
import fs from 'fs';
const [, , file, fn, depth = 7, top = 12] = process.argv, P = JSON.parse(fs.readFileSync(file)), N = new Map(), up = new Map(), T = new Map();
for (const n of P.nodes) N.set(n.id, n); for (const n of P.nodes) for (const c of n.children || []) up.set(c, n.id);
P.samples.forEach((s, i) => T.set(s, (T.get(s) || 0) + (P.timeDeltas[i] || 0) / 1000));
const out = new Map(); let sum = 0;
for (const n of P.nodes) { if (n.callFrame.functionName !== fn || !T.get(n.id)) continue; const path = []; let k = up.get(n.id); for (let d = 0; k && d < depth; d++, k = up.get(k)) { const f = N.get(k).callFrame; path.push((f.functionName || '(anon)') + '@' + f.url.replace(/^.*\//, '').replace(/\?.*/, '').replace('three.module.min.js', '3') + ':' + (f.url.includes('three') ? f.columnNumber : f.lineNumber + 1)); } const key = path.join(' < '); out.set(key, (out.get(key) || 0) + T.get(n.id)); sum += T.get(n.id); }
console.log(fn, 'self', sum.toFixed(0), 'ms');
for (const [k, v] of [...out].sort((a, b) => b[1] - a[1]).slice(0, +top)) console.log(v.toFixed(0).padStart(6), k);
