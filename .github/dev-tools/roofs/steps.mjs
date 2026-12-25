// How long the main-thread steps take per model, warm:  ROOT=<checkout> node steps.mjs <lat,lon> <name>
// After the place has settled, every opened model is surveyed again 30 times (the code is compiled by then, as in a running
// game) and the fastest time counts (wall time: the fastest of thirty is hardly disturbed by other programs). The same
// for opening it (_levels + _cut or _raise + _frame) on a model that is closed first. One JSON line.
import { bench, ROOT } from './rig.mjs';
const [lat, lon] = process.argv[2].split(',').map(Number);
const B = await bench({ lat, lon, R: 300, pr: 260 }), { pl } = B;
const best = (f) => { let m = Infinity; for (let k = 0; k < 30; k++) { const t0 = performance.now(); f(); const d = performance.now() - t0; if (d < m) m = d; } return m; };
const rows = [];
const waysOf = (t) => t.wW || (t.wW = pl._ways(t));   // (the ways of the map around the tile, as _refreshWalls has them)
for (const t of pl._shown) { if (!t.cut) continue;
  for (const [i, C] of [...t.cut]) {
    if (C.slid) continue;   // (moved: its survey needs it closed first)
    const survey = best(() => pl._survey(t, i, waysOf(t), true));
    const open = best(() => { pl._levels(t, i, C); if (C.plan) pl._cut(t, i, C); else pl._raise(t, i, C); if (pl._frame) pl._frame(t, i, C); });
    const C2 = pl._survey(t, i, waysOf(t), true), plan = C2 && C2.late ? best(C2.late) : 0;   // (what stands under it: a step of its own)
    rows.push({ model: t.key + '#' + i, cv: t.cv[i], mode: C.roof ? C.roof.mode : 0, survey: +survey.toFixed(2), open: +open.toFixed(2), plan: +plan.toFixed(2) }); } }
rows.sort((a, b) => b.survey - a.survey);
// (the models that are not opened: a sample of them, for what a survey costs that ends early)
let closed = 0, nClosed = 0;
for (const t of pl._shown) { const n = t.bld.length / 12; for (let i = 0; i < n; i += 7) { if (t.cut && t.cut.has(i)) continue; const d = best(() => pl._survey(t, i, waysOf(t), true)); if (d > closed) closed = d; nClosed++; } }
console.log(JSON.stringify({ name: process.argv[3], root: ROOT.split('/').slice(-2).join('/'), opened: rows.length, surveyMax: rows.length ? rows[0].survey : 0, surveySum: +rows.reduce((s, r) => s + r.survey, 0).toFixed(1), planMax: Math.max(0, ...rows.map((r) => r.plan)), stepMax: +Math.max(0, ...rows.map((r) => Math.max(r.survey + r.open, r.plan))).toFixed(2), openMax: +Math.max(0, ...rows.map((r) => r.open)).toFixed(2), closedMax: +closed.toFixed(2), nClosed, top: rows.slice(0, 5) }));
process.exit(0);
