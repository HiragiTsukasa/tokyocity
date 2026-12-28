// hints.mjs: do the loading hints of index.html, the import graph and the version query agree?
//   node .github/dev-tools/perf/hints.mjs           check (exit code 1 and a list of what is wrong)
//   node .github/dev-tools/perf/hints.mjs --write   put the block of <link rel="modulepreload"> between the two comment lines of index.html anew
//   node .github/dev-tools/perf/hints.mjs --graph   what each entry loads, layer by layer (KB)
// Without the hints the browser learns of a file only when the one that imports it has come: a round trip per layer. What only a later import() needs is
// not hinted: it is loaded when it is needed.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..'), read = (f) => fs.readFileSync(path.join(ROOT, f), 'utf8');
const BEGIN = '<!-- modules: written by .github/dev-tools/perf/hints.mjs -->', END = '<!-- /modules -->';
const bad = [];
/** what a file imports statically → [[file, query], …] */
const imports = (f) => {
  const out = [], s = read(f);
  for (const m of s.matchAll(/^[ \t]*(?:import|export)\b\s*(?:[^'"();]*?\bfrom\s*)?['"]([^'"]+)['"]/gm)) { const [p, q] = m[1].split('?'); out.push([path.posix.join(path.posix.dirname(f), p), q || '']); }
  return out;
};
/** everything an entry loads before it runs → Map(file → { layer, query }) */
const graph = (...entries) => {
  const d = new Map(entries.map((e) => [e, { layer: 0, query: null }])), q = [...entries];
  while (q.length) {
    const f = q.shift();
    if (f.startsWith('lib/')) { if (imports(f).length) bad.push(f + ' imports something'); continue; }
    for (const [g, v] of imports(f)) {
      const o = d.get(g);
      if (!fs.existsSync(path.join(ROOT, g))) { bad.push(f + ': ' + g + ' does not exist'); continue; }
      if (!o) { d.set(g, { layer: d.get(f).layer + 1, query: v }); q.push(g); } else if (o.query === null) o.query = v; else if (o.query !== v) bad.push(f + ' asks for ' + g + '?' + v + ', another file for ?' + o.query + ': loaded twice');
    }
  }
  return d;
};
const html = read('index.html'), kb = (f) => Math.round(fs.statSync(path.join(ROOT, f)).size / 1024);
const entries = [...html.matchAll(/<script\b[^>]*\bsrc="([^"]+)"/g)].map((m) => m[1].split('?'));
const page = graph(...entries.map((e) => e[0]));
const version = (html.match(/js\/main\.js\?(v=\d+)/) || [])[1];
if (process.argv.includes('--graph')) for (const e of [...entries.map((e) => e[0]), 'js/cellworker.js', 'js/helperworker.js']) {
  const g = graph(e), by = [];
  for (const [f, o] of g) (by[o.layer] = by[o.layer] || []).push(path.posix.basename(f, '.js') + ' ' + kb(f));
  console.log(e, g.size + ' files,', [...g.keys()].reduce((a, f) => a + kb(f), 0) + ' KB'); by.forEach((l, i) => console.log('  ' + i + ': ' + l.join(', ')));
}
// (the file with the most to load behind it does not matter: all are asked for at once, in the order of the graph)
const want = [...page].filter(([f]) => !entries.some((e) => e[0] === f)).map(([f, o]) => `<link rel="modulepreload" href="${f}${o.query ? '?' + o.query : ''}">`);
if (process.argv.includes('--write')) {
  const a = html.indexOf(BEGIN), b = html.indexOf(END);
  if (a < 0 || b < a) { console.error('index.html: the two comment lines are missing'); process.exit(1); }
  fs.writeFileSync(path.join(ROOT, 'index.html'), html.slice(0, a) + [BEGIN, ...want].join('\n') + '\n' + html.slice(b));
  console.log(want.length + ' hints written'); process.exit(bad.length ? 1 : 0);
}
const have = [...html.matchAll(/<link rel="modulepreload" href="([^"]+)">/g)].map((m) => m[0]);
for (const h of want) if (!have.includes(h)) bad.push('missing in index.html: ' + h);
for (const h of have) if (!want.includes(h)) bad.push('not (or not so) imported by the page: ' + h);
if (new Set(have).size !== have.length) bad.push('a hint stands there twice');
// one version everywhere
for (const f of ['index.html', ...fs.readdirSync(path.join(ROOT, 'js')).map((n) => 'js/' + n), ...fs.readdirSync(path.join(ROOT, 'css')).map((n) => 'css/' + n)]) {
  if (!/\.(js|css|html)$/.test(f)) continue;
  for (const m of new Set(read(f).match(/\?v=\d+/g) || [])) if (m !== '?' + version) bad.push(f + ': ' + m + ' instead of ?' + version);
  if (f.startsWith('js/')) for (const [g, v] of imports(f)) if (!g.startsWith('lib/') && v !== version) bad.push(f + ' imports ' + g + ' without ?' + version);
}
// what the tile worker loads one after the other is asked for beforehand by js/celllink.js
{ const a = [...(read('js/tileworker.js').match(/importScripts\(([^)]*)\)/) || ['', ''])[1].matchAll(/'([^'?]+)\.js/g)].map((m) => m[1]), b = [...(read('js/celllink.js').match(/PARTS = \[([^\]]*)\]/) || ['', ''])[1].matchAll(/'([^']+)'/g)].map((m) => m[1]);
  if (!a.length || a.join() !== b.join()) bad.push('js/celllink.js PARTS (' + b + ') is not what js/tileworker.js loads (' + a + ')'); }
if (bad.length) { console.error(bad.join('\n')); process.exit(1); }
console.log('ok: ' + have.length + ' hints, ' + version);
