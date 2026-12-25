const fs = require('fs'), L = require('./lib.cjs');
const S = JSON.parse(fs.readFileSync(L.ROOT + '/out/survey.json', 'utf8')), T = JSON.parse(fs.readFileSync(L.ROOT + '/out/tokyo_z15.json', 'utf8'));
const n = T.tiles.length; const LAY = ['dem1a_png', 'dem5a_png', 'dem5b_png', 'dem5c_png'];
const cnt = {}, full = {}, bytes = {}, nod = {};
for (const l of LAY) { cnt[l] = 0; full[l] = 0; bytes[l] = 0; nod[l] = 0; }
const combos = {};
for (const [x, y] of T.tiles) {
  const r = S.z15[x + '/' + y]; let c = '';
  for (const l of LAY) { const v = r[l]; if (v) { cnt[l]++; bytes[l] += v.bytes; nod[l] += v.nodata; if (v.nodata === 0) full[l]++; c += l[3] + l[4]; c += v.nodata === 0 ? '* ' : (v.nodata === 65536 ? '(empty) ' : ' '); } }
  combos[c || 'NONE'] = (combos[c || 'NONE'] || 0) + 1;
}
console.log('z15 tiles', n);
for (const l of LAY) console.log(l.padEnd(10), 'exists', cnt[l], (100 * cnt[l] / n).toFixed(1) + '%', '| complete (no nodata)', full[l], (100 * full[l] / n).toFixed(1) + '%', '| nodata px share of existing', cnt[l] ? (100 * nod[l] / cnt[l] / 65536).toFixed(2) + '%' : '-', '| mean bytes', cnt[l] ? Math.round(bytes[l] / cnt[l]) : '-', 'total MB', (bytes[l] / 1048576).toFixed(1));
console.log('combinations (xx* = complete tile):'); for (const [k, v] of Object.entries(combos).sort((a, b) => b[1] - a[1])) console.log('  ', String(v).padStart(5), k);
let z14n = 0, z14b = 0, z14nod = 0, z14missing = [];
for (const [k, v] of Object.entries(S.z14)) { if (v) { z14n++; z14b += v.bytes; z14nod += v.nodata; } else z14missing.push(k); }
console.log('z14 dem_png: exists', z14n, '/', Object.keys(S.z14).length, 'mean bytes', Math.round(z14b / z14n), 'nodata share', (100 * z14nod / z14n / 65536).toFixed(2) + '%', 'missing', z14missing.join(' '));
// byte distribution
for (const l of ['dem1a_png', 'dem5a_png']) { const a = []; for (const [x, y] of T.tiles) { const v = S.z15[x + '/' + y][l]; if (v) a.push(v.bytes); } const s = L.stats(a); console.log(l, 'bytes p10/med/p90/max', s.p10, s.med, s.p90, s.max); }
{ const a = Object.values(S.z14).filter(Boolean).map(v => v.bytes); const s = L.stats(a); console.log('dem_png z14 bytes p10/med/p90/max', s.p10, s.med, s.p90, s.max); }
// colour types
const cts = {}; for (const r of Object.values(S.z15)) for (const l of LAY) if (r[l]) cts[l + ':ct' + r[l].ct] = (cts[l + ':ct' + r[l].ct] || 0) + 1; for (const v of Object.values(S.z14)) if (v) cts['dem_png:ct' + v.ct] = (cts['dem_png:ct' + v.ct] || 0) + 1;
console.log('PNG colour types', cts);
