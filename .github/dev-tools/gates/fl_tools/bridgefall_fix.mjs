// Player on a bridge while the ground is a stand-in (coarse 10 m raster, or level), then the cell is rebuilt on the final data: does the
// rule of player.reseat() (floorY with the OLD height of the feet) keep him on the deck?   usage: node bridgefall.mjs tx/ty ...
import { createRequire } from 'module';
import { rig } from './nodeworld.mjs';
const require = createRequire(import.meta.url), S = '/tmp/claude-0/s/543019230490/scratchpad/', L = require('./rig/lib.cjs');
const R = await rig(), { makeTerrain, load } = await import('./rig/tnode.mjs');
const RULE = process.env.RULE === '1', NEW = process.env.RULE === '2'; const { K, KEYM } = R, BZ = 12, tot = { coarse: [0, 0, 0], level: [0, 0, 0] }, bad = [];
async function build(tx, ty, mode) {
  const terrain = await makeTerrain(), G = { terrain, config: { q: { viewRadius: 280 }, quality: 'mid', WALK: 1.4, RUN: 4.2 }, renderer: { capabilities: { isWebGL2: true, getMaxAnisotropy: () => 4, maxTextureSize: 4096 }, getContext: () => ({ getContextAttributes: () => ({ antialias: true }) }), initTexture() {}, extensions: { has: () => true, get: () => null } }, scene: { add() {} } }, W = new R.World(G);
  R.M.initMeshers(G.renderer);
  for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const x = tx + dx, y = ty + dy, k = x * KEYM + y; let d = null; try { d = R.tw.tile(x, y); } catch (e) { /* not cached */ } W._tiles.set(k, { key: k, tx: x, ty: y, state: d ? 'ready' : 'failed', data: d, used: 0 }); }
  const own = W._tiles.get(tx * KEYM + ty);
  if (mode === 'final') await load(terrain, own.data.xb[0] - 700, own.data.zb[0] - 700, own.data.xb[K] + 700, own.data.zb[K] + 700);
  if (mode === 'coarse') for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const bx = (tx + dx) >> 2, by = (ty + dy) >> 2, key = by * Math.pow(2, BZ) + bx; if (terrain.baseTiles.has(key)) continue; const h = await L.demTile('dem_png', BZ, bx, by); if (!h) { console.log('no base tile', bx, by); continue; } const hh = Float32Array.from(h); for (let i = 0; i < hh.length; i++) if (hh[i] !== hh[i]) hh[i] = 0; terrain.baseTiles.set(key, { key, x: bx, y: by, base: true, state: 1, h: hh, flags: new Uint8Array(65536), quality: 3, used: 1, tries: 0, retryAt: 0, id: 0, layers: [], bytes: 0, min: 0, max: 0, mem: 1 }); }
  for (let cy = 0; cy < K; cy++) for (let cx = 0; cx < K; cx++) { const cell = W._makeCell(own, tx * K + cx, ty * K + cy), g = W._buildGen(cell, own); let r; do r = g.next(); while (!r.done); W._buildCollision(cell); W.cells.set(cell.key, cell); W._nDecks += cell.decks.length; }
  return { W, own };
}
for (const a of process.argv.slice(2)) {
  const [tx, ty] = a.split('/').map(Number), F = await build(tx, ty, 'final');
  for (const mode of ['coarse', 'level']) {
    const B = await build(tx, ty, mode), T = [0, 0, 0], q = {}; for (const c of B.W.cells.values()) q[c.terrainQuality] = (q[c.terrainQuality] || 0) + 1;
    for (const c of F.W.cells.values()) for (const d of c.decks) {
      if (d.ring || !d.pts || d.rail) continue;
      for (let i = 0; i + 3 < d.pts.length; i += 2) { const ex = d.pts[i + 2] - d.pts[i], ez = d.pts[i + 3] - d.pts[i + 1], l = Math.hypot(ex, ez); if (l < 1) continue; const m = Math.max(1, Math.round(l / 4));
        for (let t = 0; t < m; t++) { const x = d.pts[i] + ex * (t + 0.5) / m, z = d.pts[i + 1] + ez * (t + 0.5) / m; if (F.W._cellAt(x, z) !== c) continue; if (F.W.isBlocked(x, z, 0.3, true)) continue;
          const y0 = B.W.floorY(x, z), D0 = B.W._decksAt(x, z, y0, 0).top; if (!(D0 > -Infinity)) continue;                // (stands on a deck in the stand-in world)
          const top = F.W._decksAt(x, z, undefined, 0).top; if (!(top > -Infinity)) continue;                                // (a deck in the final world too)
          const D = B.W._decksAt(x, z, y0, 0), over = D.roof < Infinity, y1 = NEW ? F.W.floorOf(x, z, B.W.standing(x, z, y0)) : RULE ? F.W.floorY(x, z, over ? y0 : undefined) : F.W.floorY(x, z, y0); T[0]++; tot[mode][0]++; if (over) T[3] = (T[3] || 0) + 1;
          if (y1 < top - 0.7) { T[1]++; tot[mode][1]++; if (F.W._wetAt(x, z)) { T[2]++; tot[mode][2]++; } const ll = R.geo.worldToLonLat(x, z); bad.push([mode, +(top - y1).toFixed(1), +(top - y0).toFixed(2), ll.lat.toFixed(5) + ',' + ll.lon.toFixed(5), F.W._wetAt(x, z) ? 'water' : 'land']); } } }
    }
    let U = [0, 0, 0]; for (const c of F.W.cells.values()) for (const dk of c.decks) { if (dk.ring || !dk.pts || dk.rail) continue; for (let i = 0; i + 3 < dk.pts.length; i += 2) { const ex = dk.pts[i + 2] - dk.pts[i], ez = dk.pts[i + 3] - dk.pts[i + 1], l = Math.hypot(ex, ez); if (l < 1) continue; const m = Math.max(1, Math.round(l / 4)); for (let t = 0; t < m; t++) { const x = dk.pts[i] + ex * (t + 0.5) / m, z = dk.pts[i + 1] + ez * (t + 0.5) / m; if (F.W._cellAt(x, z) !== c || B.W._wetAt(x, z) || F.W._wetAt(x, z)) continue; const y0 = B.W.terrainY(x, z), h0 = B.W._decksAt(x, z, y0, 0); if (h0.top > y0 + 0.05 || !(h0.roof > y0 + 1.9) || h0.roof === Infinity) continue; const g1 = F.W.terrainY(x, z), y1 = NEW ? F.W.floorOf(x, z, B.W.standing(x, z, y0)) : RULE ? g1 : F.W.floorY(x, z, y0); U[0]++; if (y1 < g1 - 0.01) console.log('BELOW GROUND', x, z, y0, y1, g1); if (y1 > g1 + 0.7) { U[1]++; U[2] = Math.max(U[2], y1 - g1); } } } }
    console.log(a, mode, 'RULE', RULE, 'on the ground under a bridge', U[0], 'lifted onto the deck', U[1], 'by up to', U[2].toFixed(1), '| places with another deck above', T[3] || 0);
    console.log(a, mode, 'cell quality', JSON.stringify(q), 'places on bridges', T[0], 'player ends below the deck', T[1], 'of these in the water', T[2]);
  }
}
console.log('TOTAL', JSON.stringify(tot)); const seen = new Set(); let n = 0; for (const b of bad.sort((p, q) => q[1] - p[1])) { const k = b[0] + b[3].slice(0, 7) + b[3].slice(9, 16); if (seen.has(k)) continue; seen.add(k); console.log('  ', JSON.stringify(b)); if (++n > 40) break; }
