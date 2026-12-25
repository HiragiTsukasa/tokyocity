// ground of the game against the elevation data beside tracks: node neartrack.mjs <lat,lon> [radius]
import { createRequire } from 'module';
import { makeWorld, geo } from '/tmp/claude-0/s/543019230490/scratchpad/tw/tools/wn.mjs';
const require = createRequire(import.meta.url), L = require('/tmp/claude-0/s/543019230490/scratchpad/terrain/tools/lib.cjs');
const [lat, lon] = process.argv[2].split(',').map(Number), R = +(process.argv[3] || 200);
const M = await makeWorld(); await M.at(lat, lon, 1); const W = M.W, c = geo.lonLatToWorld(lon, lat), cc = W._cellCoord(c.x, c.z), g0 = { gx: cc.gx, gy: cc.gy };
for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) { try { const cell = M.cell(g0.gx + a, g0.gy + b); W.cells.set((g0.gx + a) * 1048576 + g0.gy + b, cell); } catch (e) { console.log('cell', a, b, e.message); } }
let nd = 0; for (const x of W.cells.values()) nd += x.decks.length; W._nDecks = nd;
const T = []; for (const cell of W.cells.values()) for (const r of cell.roads) if ((r.cls === 'rail' || r.cls === 'transit') && !r.tunnel) { const p = r.pts; for (let i = 0; i + 3 < p.length; i += 2) T.push([p[i], p[i + 1], p[i + 2], p[i + 3]]); }
const near = (x, z) => { let b = 1e9; for (const s of T) { const dx = s[2] - s[0], dz = s[3] - s[1], q = dx * dx + dz * dz, t = q ? Math.max(0, Math.min(1, ((x - s[0]) * dx + (z - s[1]) * dz) / q)) : 0; b = Math.min(b, Math.hypot(x - s[0] - t * dx, z - s[1] - t * dz)); } return b; };
const D = []; for (let a = -R; a <= R; a += 4) for (let b = -R; b <= R; b += 4) { const x = c.x + a, z = c.z + b; if (Math.hypot(a, b) > R) continue; const d = near(x, z); if (d > 8) continue; const ll = geo.worldToLonLat(x, z), h = await L.sampleLayer('dem1a_png', 17, ll.lon, ll.lat), h5 = Number.isFinite(h) ? h : await L.sampleLayer('dem5a_png', 15, ll.lon, ll.lat); if (!Number.isFinite(h5)) continue; D.push([W.terrainY(x, z) - h5, x, z, d]); }
const abs = D.map((v) => Math.abs(v[0])).sort((p, q) => p - q), n = abs.length; D.sort((p, q) => Math.abs(q[0]) - Math.abs(p[0]));
console.log('tracks', T.length, 'points within 8 m of a track', n, '|d| median', abs[n >> 1].toFixed(2), 'p90', abs[Math.floor(n * 0.9)].toFixed(2), 'max', abs[n - 1].toFixed(2), 'largest', D.slice(0, 5).map((v) => v[0].toFixed(1) + ' at ' + v[1].toFixed(0) + ',' + v[2].toFixed(0) + ' (' + v[3].toFixed(1) + ' m)').join('; '));
console.log('at the station point', W.terrainY(c.x, c.z).toFixed(2), 'track distance', near(c.x, c.z).toFixed(1)); process.exit(0);
