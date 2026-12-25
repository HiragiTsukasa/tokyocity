// twocells.mjs lat,lon gx gy dx dy: do the two cells at a border see the same height along the ways they share?
import { makeWorld, geo, ROOT } from './wn.mjs';
const { Streets } = await import(ROOT + '/js/streets.js?' + (globalThis.VQ || 'v=4'));
const [lat, lon] = process.argv[2].split(',').map(Number), gx = +process.argv[3], gy = +process.argv[4], dx = +process.argv[5], dy = +process.argv[6], M = await makeWorld(); await M.at(lat, lon, 1);
let S = null; const d0 = Streets.prototype.divide; Streets.prototype.divide = function (m) { S = this; return d0.call(this, m); };
const get = (a, b) => { const c = M.cell(a, b), s = S, m = new Map(); for (const w of s.list) m.set([w.p[0], w.p[1], w.p[w.n * 2 - 2], w.p[w.n * 2 - 1], w.hw].map((v) => v.toFixed(3)).join(','), w); return { c, s, m }; };
const A = get(gx, gy), ya = new Map(); for (const [k, w] of A.m) { ya.set(k, { y: [...w.y], under: w.u ? [...w.u] : [], d0: w.d0, d1: w.d1, f: [...w.f] }); }
const B = get(gx + dx, gy + dy); let n = 0;
for (const [k, w] of B.m) { const a = ya.get(k); if (!a) continue; for (let i = 0; i < w.y.length; i++) if (a.y[i] === a.y[i] && w.y[i] === w.y[i] && Math.abs(a.y[i] - w.y[i]) > 1e-9) { console.log(w.rd.cls, 'L' + w.rd.layer, 'w', w.rd.width.toFixed(1), 'len', w.len.toFixed(0), 'station', i, 'of', w.y.length, a.y[i].toFixed(3), w.y[i].toFixed(3), 'under', a.under.map((v) => v.toFixed(1)).join(' '), '|', (w.u || []).map((v) => v.toFixed(1)).join(' '), 'd0', a.d0, w.d0, 'd1', a.d1, w.d1, 'at', w.p[0].toFixed(0), w.p[1].toFixed(0), 'cap', w.cap); if (++n > 12) process.exit(0); break; } }
console.log('ways shared', [...B.m.keys()].filter((k) => ya.has(k)).length, 'different', n); process.exit(0);
