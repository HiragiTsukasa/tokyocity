// calls.mjs <name|lat,lon> …: the longest single calls of the parts of the first build phase (self-contained calls, nested time included)
import { makeWorld, WT } from './wn.mjs';
const PL = { tokyo: [35.6812, 139.7671], shinagawa: [35.6285, 139.7387], ueno: [35.7138, 139.7773] }, K = 8;
for (const nm of process.argv.slice(2)) {
  const lp = WT.list.find((q) => q.name === nm), p = PL[nm] || (lp ? [lp.lat, lp.lon] : nm.split(',').map(Number)), M = await makeWorld(), W = M.W, tl = await M.at(p[0], p[1], 1), S = {};
  const wrap = (o, k, tag) => { const f = o[k]; o[k] = function (...a) { const t0 = performance.now(), r = f.apply(this, a), ms = performance.now() - t0, q = S[tag] || (S[tag] = { n: 0, sum: 0, max: 0 }); q.n++; q.sum += ms; if (ms > q.max) q.max = ms; return r; }; };
  const T = Object.getPrototypeOf(W.tracks), H = Object.getPrototypeOf(W.hydro), tw = Object.getPrototypeOf(W.hydro.of(tl));
  for (const k of ['_around', '_far', '_samples', '_links', '_walk', '_y1', '_y2', '_robust', 'level', '_on', 'at']) wrap(T, k, 'T.' + k);
  for (const k of ['deck', 'cook', '_under', '_solve', '_graph', '_wet', '_shore', 'channels', '_beside', '_cut', 'clearance', '_along', '_chain', 'abut', '_bank', '_profile', 'still', 'step', '_flow', '_key', '_read', '_ends', '_even', 'evenLine', '_line', '_arm']) if (tw[k]) wrap(tw, k, 'w.' + k);
  wrap(Object.getPrototypeOf(W), '_records', 'W._records'); wrap(Object.getPrototypeOf(W), '_split', 'W._split');
  for (let cy = 0; cy < K; cy++) for (let cx = 0; cx < K; cx++) { const c = W._makeCell(tl, tl.tx * K + cx, tl.ty * K + cy); c.tw = W.hydro.of(tl); c.settled = true; for (const _ of W._heights(c)); for (const _ of W._surface(c)); }
  console.log(nm, Object.entries(S).sort((a, b) => b[1].max - a[1].max).map(([k, v]) => `${k} n ${v.n} sum ${v.sum.toFixed(0)} max ${v.max.toFixed(1)}`).join('\n   '));
}
process.exit(0);
