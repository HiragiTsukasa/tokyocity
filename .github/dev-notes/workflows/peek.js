// usage: node peek.js <agent.jsonl> [regex] [max chars per item] [last N]
const fs = require('fs'), [f, re, mx, last] = process.argv.slice(2);
const R = re ? new RegExp(re, 'i') : null, M = +mx || 600; const out = [];
for (const l of fs.readFileSync(f, 'utf8').trim().split('\n')) {
  let j; try { j = JSON.parse(l); } catch (e) { continue; }
  const m = j.message; if (!m) continue;
  const c = typeof m.content === 'string' ? [{ type: 'text', text: m.content }] : m.content || [];
  for (const b of c) {
    let t = b.type === 'text' ? b.text : b.type === 'thinking' ? '[thinking] ' + (b.thinking || '') : b.type === 'tool_use' ? '[tool] ' + b.name + ' ' + JSON.stringify(b.input) : '';
    if (!t || (R && !R.test(t))) continue;
    out.push((j.timestamp || '').slice(11, 19) + ' ' + m.role + ' ' + t.slice(0, M).replace(/\n+/g, ' ⏎ '));
  }
}
console.log((last ? out.slice(-last) : out).join('\n'));
