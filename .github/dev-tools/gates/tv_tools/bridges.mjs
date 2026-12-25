// clear height of bridges above the water: every deck of a road within R of the point: node bridges.mjs name=lat,lon …
import { makeWorld, geo } from '/tmp/claude-0/s/543019230490/scratchpad/tw/tools/wn.mjs';
for (const a of process.argv.slice(2)) {
  const [name, ll] = a.split('='), [lat, lon] = ll.split(',').map(Number);
  const M = await makeWorld(); await M.at(lat, lon, 1); const W = M.W, c = geo.lonLatToWorld(lon, lat), cc = W._cellCoord(c.x, c.z), g0 = { gx: cc.gx, gy: cc.gy };
  for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) { try { W.cells.set((g0.gx + i) * 1048576 + g0.gy + j, M.cell(g0.gx + i, g0.gy + j)); } catch (e) { console.log('cell', e.message); } }
  let nd = 0; for (const x of W.cells.values()) nd += x.decks.length; W._nDecks = nd;
  let best = null; for (let i = -60; i <= 60; i += 2) for (let j = -60; j <= 60; j += 2) { const x = c.x + i, z = c.z + j; if (!W._wetAt(x, z)) continue; const top = W._decksAt(x, z, undefined, 0).top; if (!(top > -Infinity)) continue; const g = W.terrainY(x, z), h = top - g; (best = best || []).push([h, top, g, x, z]); }
  if (!best) { console.log(name, 'no deck over water'); continue; } best.sort((p, q) => p[0] - q[0]);
  const m = best[best.length >> 1]; best.sort((p, q) => p[1] - q[1]); console.log(name, 'deck top over water: min', best[0][1].toFixed(2), 'median', best[best.length >> 1][1].toFixed(2), 'max', best[best.length - 1][1].toFixed(2), 'at', best[best.length >> 1].slice(3).map((v) => v.toFixed(0)).join(',')); if (0) console.log(name, 'deck points over water', best.length, 'height above the ground under the water: median', m[0].toFixed(2), 'min', best[0][0].toFixed(2), 'max', best[best.length - 1][0].toFixed(2), '| deck', m[1].toFixed(2), 'bed', m[2].toFixed(2));
}
process.exit(0);
