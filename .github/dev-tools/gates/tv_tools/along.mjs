// ground and floor along a street near a point, and what crosses it: TWROOT=<checkout> node along.mjs <x:z> <name part> [half length]
import { makeWorld, geo } from '/tmp/claude-0/s/543019230490/scratchpad/tw/tools/wn.mjs';
import { createRequire } from 'module'; const require = createRequire(import.meta.url), L = require('/tmp/claude-0/s/543019230490/scratchpad/terrain/tools/lib.cjs');
const [x0, z0] = process.argv[2].split(':').map(Number), NAME = process.argv[3], HL = +(process.argv[4] || 60);
const ll = geo.worldToLonLat(x0, z0), M = await makeWorld(); await M.at(ll.lat, ll.lon, 1); const W = M.W, cc = W._cellCoord(x0, z0), g0 = { gx: cc.gx, gy: cc.gy };
for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) { try { W.cells.set((g0.gx + i) * 1048576 + g0.gy + j, M.cell(g0.gx + i, g0.gy + j)); } catch (e) { console.log('cell', e.message); } }
let nd = 0; for (const x of W.cells.values()) nd += x.decks.length; W._nDecks = nd;
const segd = (px, pz, a, b, c, d) => { const ex = c - a, ez = d - b, l = ex * ex + ez * ez, t = l ? Math.max(0, Math.min(1, ((px - a) * ex + (pz - b) * ez) / l)) : 0; return Math.hypot(px - a - ex * t, pz - b - ez * t); };
const seen = new Set(), R = []; for (const cell of W.cells.values()) for (const r of cell.roads) { const p = r.pts; let d = 1e9; for (let i = 0; i + 3 < p.length; i += 2) d = Math.min(d, segd(x0, z0, p[i], p[i + 1], p[i + 2], p[i + 3])); if (d < 30) { const k = [r.cls, r.name, r.bridge, r.tunnel, r.layer, p[0].toFixed(0), p[1].toFixed(0), p[p.length - 2].toFixed(0), p[p.length - 1].toFixed(0)].join('|'); if (!seen.has(k)) { seen.add(k); R.push([d, r, k]); } } }
R.sort((a, b) => a[0] - b[0]); console.log('ways within 30 m (class|name|bridge|tunnel|layer|ends)'); for (const [d, r, k] of R) console.log('  ', d.toFixed(1), k, 'w', r.width);
for (const cell of W.cells.values()) for (const d of cell.decks) { if (x0 < d.x0 - 12 || x0 > d.x1 + 12 || z0 < d.z0 - 12 || z0 > d.z1 + 12) continue; console.log('deck', d.ring ? 'area ' + (d.y || '') : 'way', d.rail ? 'rail' : '', 'box', [d.x0, d.z0, d.x1, d.z1].map((v) => v.toFixed(0)).join(','), d.ey ? 'heights ' + Array.from(d.ey).map((v) => v.toFixed(2)).slice(0, 8).join(' ') : ''); }
const best = R.find((q) => q[1].name && q[1].name.includes(NAME)); if (!best) { console.log('no such street'); process.exit(0); }
// stations along the direction of the street through the nearest point
const p = best[1].pts; let bi = 0, bd = 1e9; for (let i = 0; i + 3 < p.length; i += 2) { const d = segd(x0, z0, p[i], p[i + 1], p[i + 2], p[i + 3]); if (d < bd) { bd = d; bi = i; } } let ux = p[bi + 2] - p[bi], uz = p[bi + 3] - p[bi + 1]; const l = Math.hypot(ux, uz); ux /= l; uz /= l;
for (let s = -HL; s <= HL; s += 5) { const x = x0 + ux * s, z = z0 + uz * s, q = geo.worldToLonLat(x, z), h = await L.sampleLayer('dem1a_png', 17, q.lon, q.lat); console.log(String(s).padStart(4), x.toFixed(0) + ',' + z.toFixed(0), 'ground', W.terrainY(x, z).toFixed(2), 'floor', W.floorY(x, z).toFixed(2), '1m', Number.isFinite(h) ? h.toFixed(2) : '--'); }
process.exit(0);
