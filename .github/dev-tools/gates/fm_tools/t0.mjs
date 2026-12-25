import { bench, triIndex } from './pbench.mjs';
const [lat, lon] = (process.argv[2] || '35.65850,139.70150').split(',').map(Number);
const t0 = Date.now(), B = await bench({ lat, lon });
const cv = {}; for (const t of B.pl._shown) if (t.cv) for (const v of t.cv) cv[v] = (cv[v] || 0) + 1;
console.log('ms', Date.now() - t0, 'settle', B.ms, 'cells', B.cells, 'frames', B.frames, 'shown', B.pl._shown.length, 'cv', JSON.stringify(cv), 'net', JSON.stringify(B.net), 'tris', B.pl.stats.tris, JSON.stringify(B.pl.status));
process.exit(0);
