// self and inclusive time per function, mean of several profiles: node sum.mjs a b (prefixes) [n]
import fs from 'fs';
const [a, b, n = 45] = process.argv.slice(2), D = '/tmp/claude-0/s/543019230490/scratchpad/sm/out/';
const load = (pre) => { const M = new Map(), I = new Map(), F = fs.readdirSync(D).filter((f) => f.startsWith(pre) && f.endsWith('.cpuprofile'));
  for (const f of F) { const p = JSON.parse(fs.readFileSync(D + f)), by = new Map(p.nodes.map((q) => [q.id, q])), par = new Map(), self = new Map(); for (const q of p.nodes) for (const c of q.children || []) par.set(c, q.id);
    p.samples.forEach((s, i) => self.set(s, (self.get(s) || 0) + p.timeDeltas[i] / 1000));
    const nm = (q) => q.callFrame.functionName + ' ' + q.callFrame.url.split('/').pop().split('?')[0] + ':' + q.callFrame.lineNumber;
    const key = (q) => q.callFrame.functionName + ' ' + q.callFrame.url.split('/').pop().split('?')[0];
    for (const [id, t] of self) { const k = key(by.get(id)); M.set(k, (M.get(k) || 0) + t / F.length); const seen = new Set(); for (let x = id; x !== undefined; x = par.get(x)) { const q = key(by.get(x)); if (seen.has(q)) continue; seen.add(q); I.set(q, (I.get(q) || 0) + t / F.length); } } }
  return [M, I]; };
const [A, Ai] = load(a), [B, Bi] = load(b);
for (const [t, X, Y] of [['SELF', A, B], ['INCL', Ai, Bi]]) { console.log(t); const K = [...new Set([...X.keys(), ...Y.keys()])].filter((k) => !/^\((idle|program)|^\(root/.test(k)).map((k) => [k, X.get(k) || 0, Y.get(k) || 0]).sort((p, q) => (q[2] - q[1]) - (p[2] - p[1])); for (const r of K.slice(0, +n)) console.log(r[0].padEnd(48), r[1].toFixed(1).padStart(7), r[2].toFixed(1).padStart(7), (r[2] - r[1]).toFixed(1).padStart(7)); }
