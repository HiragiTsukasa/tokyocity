// does the triangulation of the green areas cover them? node sand.mjs <names>
import { make, WT } from './hy.mjs';
const A = process.argv.slice(2), K = 8; const { at } = await make();
const src = (await import('node:fs')).readFileSync('/home/user/tokyocity/js/meshers.js', 'utf8');
const i0 = src.indexOf('function ENode'), i1 = src.indexOf('export function triangulate'), i2 = src.indexOf('\n}\n', i1) + 3;
const { writeFileSync } = await import('node:fs'); writeFileSync('/tmp/claude-0/s/543019230490/scratchpad/tw/ear.mjs', src.slice(i0, i2)); const { triangulate } = await import('/tmp/claude-0/s/543019230490/scratchpad/tw/ear.mjs');
const area = (r) => { let a = 0; for (let i = 0, n = r.length >> 1, j = n - 1; i < n; j = i++) a += r[j * 2] * r[i * 2 + 1] - r[i * 2] * r[j * 2 + 1]; return a / 2; };
for (const nm of A) { const p = WT.list.find((q) => q.name === nm), tile = await at(p.lat, p.lon, 0), d = tile.data; let n = 0, bad = 0; const list = [];
  for (let c = 0; c < K * K; c++) for (const kind of [5, 6]) { const ib = (c * d.kinds + kind) * 2; for (let i = d.idx[ib], e = i + d.idx[ib + 1]; i < e; i += 3) {
    const r = Array.from(d.coords.subarray(d.nums[i], d.nums[i] + d.nums[i + 1] * 2)), t = triangulate(r, null) || []; let s = 0; for (let q = 0; q < t.length; q += 3) s += Math.abs(area([r[t[q] * 2], r[t[q] * 2 + 1], r[t[q + 1] * 2], r[t[q + 1] * 2 + 1], r[t[q + 2] * 2], r[t[q + 2] * 2 + 1]])); n++; const a = Math.abs(area(r)); if (Math.abs(s - a) > 0.02 * a + 1) { bad++; list.push([c % K, Math.floor(c / K), kind === 5 ? 'green ' + d.nums[i + 2] : 'landuse ' + d.nums[i + 2], r.length / 2, a.toFixed(0), s.toFixed(0)].join(' ')); } } }
  console.log(nm, 'areas', n, 'not covered', bad, list.slice(0, 12)); }
process.exit(0);
