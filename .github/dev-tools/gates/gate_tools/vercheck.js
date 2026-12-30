// Static proof that every local resource is referenced under exactly one cache-busting query.
// usage: node vercheck.js [repoRoot] [--include-unwired]
// Scans index.html, css/*.css and js/*.js for every string that names a local .js/.css/.json/.wasm resource,
// resolves it to a repo path, and groups the references by target. FAIL when one target is referenced with two
// different queries, or when a versioned reference does not carry the expected version.
const fs = require('fs'), path = require('path');
const ROOT = process.argv[2] && !process.argv[2].startsWith('--') ? process.argv[2] : '/home/user/tokyocity';
const EXPECT = process.env.EXPECT || 'v=11';
const UNWIRED = new Set(['js/terrain.js', 'js/terrainworker.js']);       // research files, not loaded by the game
const inclUnwired = process.argv.includes('--include-unwired');
const files = ['index.html', ...fs.readdirSync(path.join(ROOT, 'css')).filter((f) => f.endsWith('.css')).map((f) => 'css/' + f),
  ...fs.readdirSync(path.join(ROOT, 'js')).filter((f) => f.endsWith('.js')).map((f) => 'js/' + f)];
const refs = new Map();      // target -> Map(query -> [where])
const add = (target, query, where) => {
  if (query === '?v=N') return;      // (the pattern in a comment on how a file is loaded)
  if (!refs.has(target)) refs.set(target, new Map());
  const m = refs.get(target);
  if (!m.has(query)) m.set(query, []);
  m.get(query).push(where);
};
// a string literal that looks like a local resource path (optionally with a query)
const RE = /(['"`])((?:\.{0,2}\/)?[A-Za-z0-9_\-./]*?[A-Za-z0-9_\-]+\.(?:js|mjs|css|json|wasm))(\?[A-Za-z0-9_=&.\-]*)?\1/g;
let scanned = 0;
for (const f of files) {
  if (UNWIRED.has(f) && !inclUnwired) continue;
  const src = fs.readFileSync(path.join(ROOT, f), 'utf8');
  scanned++;
  const lines = src.split('\n');
  lines.forEach((ln, i) => {
    let m; RE.lastIndex = 0;
    while ((m = RE.exec(ln))) {
      const spec = m[2], q = m[3] || '';
      if (/^https?:/.test(spec)) continue;
      // resolve: html and fetch('data/..') are relative to the document (repo root); ./ and ../ in js are relative to the module
      let target;
      if (f === 'index.html') target = path.posix.normalize(spec);
      else if (spec.startsWith('./') || spec.startsWith('../')) target = path.posix.normalize(path.posix.join(path.posix.dirname(f), spec));
      else target = path.posix.normalize(spec);
      // names assembled at run time ("lib/draco/" + 'draco_decoder.wasm' + VER) are handled below
      if (!fs.existsSync(path.join(ROOT, target))) {
        const alt = ['lib/draco/' + spec, 'js/' + spec, 'data/' + spec].find((t) => fs.existsSync(path.join(ROOT, t)));
        if (!alt) continue;
        target = alt;
      }
      add(target, q || '(by variable / none)', `${f}:${i + 1}`);
    }
  });
}
// run-time assembled versions: const VER = '?v=N' in plateau.js is appended to plateau.json, plateauworker.js and the draco files
const verConst = [];
for (const f of files) {
  if (UNWIRED.has(f) && !inclUnwired) continue;
  const src = fs.readFileSync(path.join(ROOT, f), 'utf8');
  const m = /const VER = '(\?v=\d+)'/.exec(src);
  if (m) verConst.push([f, m[1]]);
}
let fail = 0;
const rows = [...refs.entries()].sort((a, b) => a[0].localeCompare(b[0]));
console.log(`scanned ${scanned} files (expect ?${EXPECT})`);
for (const [target, m] of rows) {
  const qs = [...m.keys()];
  const versioned = qs.filter((q) => q.startsWith('?'));
  const bad = versioned.length > 1 || versioned.some((q) => q !== '?' + EXPECT) || (versioned.length && qs.length > 1 && !/draco|plateau\.json|plateauworker|wards|landmarks|rail\.json/.test(target));
  if (bad) fail++;
  console.log(`${bad ? 'FAIL' : ' ok '} ${target.padEnd(34)} ${qs.map((q) => `${q} ×${m.get(q).length}`).join('  |  ')}${bad ? '   <- ' + qs.map((q) => m.get(q).join(',')).join(' / ') : ''}`);
}
for (const [f, v] of verConst) { const ok = v === '?' + EXPECT; if (!ok) fail++; console.log(`${ok ? ' ok ' : 'FAIL'} ${f}: const VER = '${v}' (appended to data/plateau.json, js/plateauworker.js, lib/draco/*)`); }
// any stale version string anywhere in the scanned files
let stale = 0;
for (const f of files) {
  if (UNWIRED.has(f) && !inclUnwired) continue;
  const src = fs.readFileSync(path.join(ROOT, f), 'utf8');
  const all = src.match(/[?&]v=\d+/g) || [];
  for (const a of all) if (a.slice(1) !== EXPECT) { stale++; console.log(`FAIL stale ${a} in ${f}`); }
}
if (!inclUnwired) for (const f of UNWIRED) if (fs.existsSync(path.join(ROOT, f))) {
  const all = (fs.readFileSync(path.join(ROOT, f), 'utf8').match(/[?&]v=\d+/g) || []);
  const cnt = {}; for (const a of all) cnt[a] = (cnt[a] || 0) + 1;
  console.log(`note unwired ${f}: ${JSON.stringify(cnt)} (not loaded by the game, not scanned)`);
}
console.log(fail || stale ? `RESULT: FAIL (${fail} targets, ${stale} stale)` : 'RESULT: PASS — one version per target, no stale version strings');
process.exit(fail || stale ? 1 : 0);
