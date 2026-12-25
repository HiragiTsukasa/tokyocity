// Boxes around the bridges of lib/landnew.mjs (N_<key>) and lib/trusses.mjs (T_<key>) in ctx_places.json: ctx.mjs collects the level lines and the ground there for landmarks.mjs.
//   node places.mjs              renews all of them
//   node places.mjs key,key      the same, and work/places_new.json with these keys only (for `ctx.mjs [lines] work/places_new.json`)
import fs from 'fs'; import { ME } from './lib/geo.mjs'; import { NEW } from './lib/landnew.mjs'; import { groups } from './lib/trusses.mjs';
const f = new URL('./ctx_places.json', import.meta.url), N = [], T = [], only = process.argv[2] ? new Set(process.argv[2].split(',')) : null, r1 = v => +v.toFixed(1);
for (const n of NEW) { const a = n.deg * Math.PI / 180, c = Math.cos(a), s = Math.sin(a), X = [], Z = [], S = n.spans ? [Math.min(...n.spans.map(v => v[0])), Math.max(...n.spans.map(v => v[1]))] : [40 - n.half, n.half - 40]; for (const t of S) for (const o of [-15, 15]) { X.push(n.x + c * t - s * o); Z.push(n.z + s * t + c * o); } N.push({ name: 'N_' + n.key, box: [Math.min(...X), Math.min(...Z), Math.max(...X), Math.max(...Z)].map(r1) }); }
for (const g of groups().values()) T.push({ name: 'T_' + g.key, box: g.box.map(r1) });
const own = new Set([...T, ...N].map(p => p.name)), P = JSON.parse(fs.readFileSync(f)).filter(p => !own.has(p.name)).concat(T, N); fs.writeFileSync(f, JSON.stringify(P)); if (only) fs.writeFileSync(ME + 'work/places_new.json', JSON.stringify(P.filter(p => only.has(p.name.slice(2))))); console.log('places', P.length, 'trusses', T.length, 'others made here', N.length);
