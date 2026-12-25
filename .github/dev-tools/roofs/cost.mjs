// What the roofs cost at a place, without a browser:  ROOT=<checkout> node cost.mjs <lat,lon> [name]
// Time on the main thread of the steps that open models below (per call: number, sum, longest; the timer is the one of this
// thread, the machine is shared: read the longest of several runs with care), triangles and meshes of the real models,
// the liners (ceilings, walls, posts) among them, and the bytes of what js/roofs.js keeps.
import { bench, ROOT } from './rig.mjs';
const [lat, lon] = process.argv[2].split(',').map(Number), T = {};
// (times are CPU time of this process, ms: the machine is shared, wall time would count the others)
const wrap = (o, k) => { const f = o[k]; if (!f) return; const t = T[k] = { n: 0, sum: 0, max: 0 }; o[k] = function (...a) { const c0 = process.cpuUsage(), r = f.apply(this, a), c1 = process.cpuUsage(c0), d = (c1.user + c1.system) / 1000; t.n++; t.sum += d; if (d > t.max) t.max = d; return r; }; };
const B = await bench({ lat, lon, R: 300, pr: 260, before: ({ pl }) => { for (const k of ['_survey', '_decide', '_raise', '_cut', '_frame', '_line', '_compile', '_refreshWalls', '_levels']) wrap(pl, k); } });
const { pl } = B;
let tris = 0, meshes = 0, liner = 0, liners = 0, frame = 0, bytes = 0, posts = 0, kinds = {};
for (const t of pl._shown) {
  for (const m of t.meshes) { const g = m.geometry, n = g.index ? g.index.count : g.attributes.position.count, d = g.drawRange; tris += Math.min(n, d.count === Infinity ? n : d.count) / 3; meshes++; }
  if (t.liner) { liners++; liner += t.liner.geometry.attributes.position.count / 3; }
  if (t.cut) for (const C of t.cut.values()) { kinds[C.kind + (C.roof ? ':' + C.roof.mode : '')] = (kinds[C.kind + (C.roof ? ':' + C.roof.mode : '')] || 0) + 1;
    if (C.roof) { const R = C.roof; posts += R.posts.length / 2; bytes += R.posts.byteLength + R.beams.byteLength + R.lines.byteLength; if (R.geo) { frame += R.geo.pos.length / 9; bytes += R.geo.pos.byteLength + R.geo.nrm.byteLength + R.geo.rgb.byteLength + R.geo.fuv.byteLength; } } }
}
const r3 = (v) => +v.toFixed(2);
console.log(JSON.stringify({ name: process.argv[3] || '', root: ROOT.split('/').slice(-2).join('/'), tiles: pl._shown.length, meshes, tris: Math.round(tris), liners, liner, frame, posts, bytes, kinds,
  ms: Object.fromEntries(Object.entries(T).map(([k, t]) => [k, [t.n, r3(t.sum), r3(t.max)]])) }));
process.exit(0);
