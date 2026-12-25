// Which carriageways does a change of the width pass touch? Same tile with two versions of js/tileworker.js: A=<dir> B=<dir> node fit.mjs name:lat,lon …
import { createRequire } from 'module';
import { spawnSync } from 'child_process';
if (process.argv[2] === '-one') {
  const { makeWorld } = await import('./wn.mjs'); const out = [], K = 8;
  for (const a of process.argv.slice(3)) { const [nm, ll] = a.split(':'), [lat, lon] = ll.split(',').map(Number), M = await makeWorld(), tl = await M.at(lat, lon, 0);
    for (let cy = 0; cy < K; cy++) for (let cx = 0; cx < K; cx++) { let c; try { c = M.cell(tl.tx * K + cx, tl.ty * K + cy); } catch (e) { continue; } for (const r of c.roads) if (!['path', 'rail', 'transit'].includes(r.cls)) { let l = 0; for (let i = 0; i + 3 < r.pts.length; i += 2) l += Math.hypot(r.pts[i + 2] - r.pts[i], r.pts[i + 3] - r.pts[i + 1]); out.push([nm, r.cls, +r.width.toFixed(2), +r.sidewalk.toFixed(2), +l.toFixed(1), +r.pts[0].toFixed(1), +r.pts[1].toFixed(1), +r.pts[r.pts.length - 2].toFixed(1), +r.pts[r.pts.length - 1].toFixed(1), r.name || '', r.oneway ? 1 : 0]); } } }
  (await import('fs')).writeFileSync(process.env.TMPF, JSON.stringify(out)); process.exit(0);
}
const fs = await import('fs'), run = (root) => { const f = '/tmp/claude-0/s/543019230490/scratchpad/fg/out/fit_tmp.json'; spawnSync('node', [process.argv[1], '-one', ...process.argv.slice(2)], { env: { ...process.env, ROOT: root, TMPF: f }, maxBuffer: 1 << 28 }); return JSON.parse(fs.readFileSync(f)); };
const A = run(process.env.A), B = run(process.env.B), key = (r) => r[0] + r.slice(5, 9).join(',') + r[1], m = new Map(B.map((r) => [key(r), r])); let all = 0, n = 0, len = 0, less = 0, more = 0; const L = [], hist = {};
for (const r of A) { all += r[4]; const b = m.get(key(r)); if (!b) { less++; continue; } if (Math.abs(b[2] - r[2]) > 0.05 || Math.abs(b[3] - r[3]) > 0.05) { n++; len += r[4]; L.push([r, b]); const k = Math.round(b[2] - r[2]); hist[k] = (hist[k] || 0) + r[4]; } }
console.log(`records ${A.length} → ${B.length}; ${(all / 1000).toFixed(0)} km; changed ${n} pieces, ${(len / 1000).toFixed(1)} km; without a partner ${less}`); console.log('change of width (m) → metres of street', Object.entries(hist).sort((a, b) => a[0] - b[0]).map(([k, v]) => k + ': ' + v.toFixed(0)).join('  '));
L.sort((a, b) => (a[1][2] - a[0][2]) - (b[1][2] - b[0][2]) || b[0][4] - a[0][4]); for (const [a, b] of L.slice(0, +(process.env.N || 30))) console.log(a[0].padEnd(11), a[1].padEnd(9), a[9].padEnd(14), 'w', a[2], '→', b[2], 'sw', a[3], '→', b[3], 'len', a[4], `(${a[5]}, ${a[6]}) → (${a[7]}, ${a[8]})`);
