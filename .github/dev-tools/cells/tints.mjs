import fs from 'fs';
const A = JSON.parse(fs.readFileSync('/tmp/claude-0/s/543019230490/scratchpad/cw/out/texavg.json', 'utf8'));
const src = fs.readFileSync('/tmp/claude-0/s/543019230490/scratchpad/wt/cell-worker/js/surfaces.js', 'utf8');
const mod = (t) => import('data:text/javascript,' + encodeURIComponent(t));
const a = await mod(src), b = await mod(src.replace(/export const GROUND_AVG = .*;/, 'export const GROUND_AVG = ' + JSON.stringify(A.avg) + ';').replace(/export const BAND_AVG = .*;/, 'export const BAND_AVG = ' + JSON.stringify(A.band) + ';'));
let n = 0, bad = 0;
for (const t of [true, false]) { a.setupSurfaces(t); b.setupSurfaces(t); for (const k of Object.keys(a.C)) { n++; if (JSON.stringify([...a.C[k]]) !== JSON.stringify([...b.C[k]]) || a.C[k].mt !== b.C[k].mt) { bad++; console.log(k, a.C[k], b.C[k]); } } }
console.log('tints', n, 'different', bad);
