// functions by self time below a given function (inclusive root) in a CPU profile. usage: node under.mjs <cpuprofile> <function> [n]
import fs from 'fs'; const [f, fn, n = 30] = process.argv.slice(2), p = JSON.parse(fs.readFileSync(f)), N = new Map(p.nodes.map((q) => [q.id, q]));
const self = new Map(); p.samples.forEach((s, i) => self.set(s, (self.get(s) || 0) + (p.timeDeltas[i + 1] || 0) / 1000));
const out = {}, tot = [0]; const walk = (q, on) => { on = on || q.callFrame.functionName === fn; if (on) { const c = q.callFrame, k = c.functionName + '@' + c.url.replace(/.*\//, '').replace(/\?.*/, '') + ':' + c.lineNumber; out[k] = (out[k] || 0) + (self.get(q.id) || 0); tot[0] += self.get(q.id) || 0; } for (const c of q.children || []) walk(N.get(c), on); };
walk(p.nodes[0], false); console.log(fn, 'total', tot[0].toFixed(0), 'ms'); for (const [k, v] of Object.entries(out).sort((a, b) => b[1] - a[1]).slice(0, +n)) console.log(v.toFixed(1).padStart(8), k);
