// Known points: ground of the game (real World in Node) against the 1 m laser model (z17) and the 5 m model
import fs from 'fs'; import { createRequire } from 'module';
import { makeWorld, geo } from '/tmp/claude-0/s/543019230490/scratchpad/tw/tools/wn.mjs';
const require = createRequire(import.meta.url), L = require('/tmp/claude-0/s/543019230490/scratchpad/terrain/tools/lib.cjs');
const P = JSON.parse(fs.readFileSync(new URL('./points.json', import.meta.url)));
const f = (v) => Number.isFinite(v) ? v.toFixed(2).padStart(8) : '      --';
let M = null, last = '', built = new Map(); const D = [];
for (const [name, lat, lon, exp] of P) {
  const tx = Math.floor(geo.lonToTileX(lon)), ty = Math.floor(geo.latToTileY(lat)), key = tx + '/' + ty;
  if (key !== last) { M = await makeWorld(); try { await M.at(lat, lon, 1); } catch (e) { console.log(name, 'ERR', e.message); continue; } last = key; built = new Map(); }
  const c = geo.lonLatToWorld(lon, lat), cc = { ...M.W._cellCoord(c.x, c.z) };
  let cell; try { const k = cc.gx + ',' + cc.gy; cell = built.get(k); if (!cell) { cell = M.cell(cc.gx, cc.gy); built.set(k, cell); M.W.cells.set(cc.gx * 1048576 + cc.gy, cell); let nd = 0; for (const x of M.W.cells.values()) nd += x.decks.length; M.W._nDecks = nd; } } catch (e) { console.log(name, 'cell ERR', e.message); continue; }
  const y = M.W.terrainY(c.x, c.z), fl = M.W.floorY(c.x, c.z);
  const a1 = await L.sampleLayer('dem1a_png', 17, lon, lat), a5 = await L.sampleLayer('dem5a_png', 15, lon, lat);
  // spread of the 1 m model within 3 m, and the median (single pixels can be a planter or a wall)
  const m = L.metresPerDeg(lat), S = []; for (let i = -3; i <= 3; i++) for (let j = -3; j <= 3; j++) { const v = await L.sampleLayer('dem1a_png', 17, lon + i / m.mLon, lat + j / m.mLat, true); if (Number.isFinite(v)) S.push(v); }
  S.sort((p, q) => p - q); const med = S.length ? S[S.length >> 1] : a5, d = y - med; D.push(d);
  console.log(name.padEnd(18, '　'), 'game', f(y), fl !== y ? 'deck ' + f(fl) : '', '1m', f(a1), 'med7x7', f(med), 'range', S.length ? (S[S.length - 1] - S[0]).toFixed(2) : '--', '5m', f(a5), 'expected', String(exp).padStart(6), '| game-med', f(d), Math.abs(d) > 0.5 ? '  <<<' : '', Math.abs(y - exp) > 3 ? '  (exp?)' : '');
}
D.sort((a, b) => a - b); console.log('n', D.length, 'median', f(D[D.length >> 1]), 'p10', f(D[Math.floor(D.length * 0.1)]), 'p90', f(D[Math.floor(D.length * 0.9)]), 'max |d|', f(Math.max(...D.map(Math.abs))));
process.exit(0);
