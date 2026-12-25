// abut.mjs lat,lon|x,z [reach]: bridge ends near a place, with the approach line of js/water.js
import { makeWorld, geo } from './wn.mjs';
const pt = (s) => { const [u, v] = s.split(',').map(Number); return Math.abs(u) < 90 && v > 100 && v < 180 ? geo.lonLatToWorld(v, u) : { x: u, z: v }; };
const p = pt(process.argv[2]), R = +(process.argv[3] || 30), M = await makeWorld(), ll = geo.worldToLonLat(p.x, p.z), tl = await M.at(ll.lat, ll.lon, 1), W = M.W, tw = W.hydro.of(tl);
const N = tw.w.node, NODE = Math.round(N.length / tw.nn); console.log('nodes', tw.nn, 'fields', NODE);
for (let i = 0; i < tw.nn; i++) { const o = i * NODE, d = Math.hypot(N[o] - p.x, N[o + 1] - p.z); if (d > R) continue; const n = tw.w.lead[i * 2 + 1], q = tw.abut(i); console.log(d.toFixed(1), 'at', N[o].toFixed(1), N[o + 1].toFixed(1), 'kind', N[o + 2], 'flags', N[o + 3], 'lead', n, 'abut y', q.y.toFixed(2), 'm', q.m.toFixed(3), 'ground', W.hydro.groundAt(N[o], N[o + 1]).toFixed(2), 'ends', tw.ends ? tw.ends[i].map((e) => 'deck ' + e.d + ' e' + e.e + ' cls ' + tw.w.deck[e.d * 13 + 8]).join(' | ') : '', 'lead heights', n ? Array.from({ length: n }, (_, k) => W.hydro.groundAt(tw.w.way[tw.w.lead[i * 2] + k * 2], tw.w.way[tw.w.lead[i * 2] + k * 2 + 1]).toFixed(1)).join(' ') : ''); }
process.exit(0);
