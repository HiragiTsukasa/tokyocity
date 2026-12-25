// the two halves of a wall that crosses the border of a map tile share one fate: a remainder that is too short on its own stays when the wall goes on in the next
// tile, and an end on the border whose other half is not kept is a free end. chosen(tx, ty) -> { D, chains } or null
import fs from 'fs'; import * as G from './geo.mjs'; import { select } from './pick.mjs';
const IN = G.ME + '/work/' + (process.env.IN || 'w2') + '/', cache = new Map(), MIN = 0.25;
const key = (q, end, B) => { const j = end ? q.f.length - 1 : 0, x = q.p[j * 2], z = q.p[j * 2 + 1]; if ((end ? q.te : q.ts) !== 4) return null; return x === B.x0 || x === B.x1 ? ['v' + z.toFixed(3), x === B.x0 ? -1 : 1, 0] : z === B.z0 || z === B.z1 ? ['h' + x.toFixed(3), 0, z === B.z0 ? -1 : 1] : null; };
function first(tx, ty) { const k = tx + '_' + ty; let v = cache.get(k); if (v !== undefined) { cache.delete(k); cache.set(k, v); return v; } const f = IN + k + '.json'; if (!fs.existsSync(f)) v = null; else {
    const D = JSON.parse(fs.readFileSync(f, 'utf8')), B = G.bounds(tx, ty), stat = { drop: 0, short: 0 }, short = [], keep = select(D, stat, short), ends = new Map(); for (const [l, kept] of [[keep, true], [short, false]]) for (const c of l) { c.kept = kept; for (const e of [0, 1]) { const q = e ? c[c.length - 1] : c[0], w = key(q, e, B); if (w) ends.set(w[0] + (w[1] + w[2] > 0 ? '+' : '-'), c); } } v = { D, B, stat, keep, short, ends }; }
  cache.set(k, v); while (cache.size > 45) cache.delete(cache.keys().next().value); return v; }
export function chosen(tx, ty, stat) {
  const T = first(tx, ty); if (!T) return null; stat.drop += T.stat.drop; stat.short += T.stat.short; const out = [];
  for (const c of [...T.keep, ...T.short]) { const E = [null, null]; let tied = false;
    for (const e of [0, 1]) { const w = key(e ? c[c.length - 1] : c[0], e, T.B); if (!w) continue; E[e] = false; const U = first(tx + w[1], ty + w[2]), o = U && U.ends.get(w[0] + (w[1] + w[2] > 0 ? '-' : '+')); if (o && c.L >= MIN && o.L >= MIN && (c.kept || o.kept || c.L + o.L >= 4)) E[e] = tied = true; }
    if (!c.kept && !tied) continue; if (!c.kept) { stat.short -= c.L; stat.saved = (stat.saved || 0) + 1; } const d = c.map((q) => ({ ...q })); if (E[0] === false) { d[0].ts = 0; stat.freed = (stat.freed || 0) + 1; } if (E[1] === false) { d[d.length - 1].te = 0; stat.freed = (stat.freed || 0) + 1; } out.push(d); }
  return { D: { ...T.D, open: T.D.open.slice() }, chains: out };
}
