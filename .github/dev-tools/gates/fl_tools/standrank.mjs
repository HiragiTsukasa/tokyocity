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
    const B = await build(tx, ty, mode), T = { places: 0, stacked: 0, same: 0, wrong: 0, fewer: 0, ground: 0, groundLifted: 0, groundWrong: 0 }, bad = [];
    for (const c of F.W.cells.values()) for (const d of c.decks) {
      if (d.rail) continue;
      const P = d.ring || d.pts;
      for (let i = 0; i + 3 < P.length; i += 2) { const ex = P[i + 2] - P[i], ez = P[i + 3] - P[i + 1], l = Math.hypot(ex, ez); if (l < 1) continue; const m = Math.max(1, Math.round(l / 3));
        for (let t = 0; t < m; t++) { const x = P[i] + ex * (t + 0.5) / m, z = P[i + 1] + ez * (t + 0.5) / m; if (F.W._cellAt(x, z) !== c) continue;
          const f = F.W._deckLevels(x, z).slice(), b = B.W._deckLevels(x, z).slice(), gb = B.W.terrainY(x, z), gf = F.W.terrainY(x, z); T.places++;
          if (f.length > 1) T.stacked++;
          for (let k = 0; k < b.length; k++) { const y1 = F.W.floorOf(x, z, B.W.standing(x, z, b[k])), want = f[Math.min(k, f.length - 1)];
            if (b[k] < gb && !B.W._wetAt(x, z)) continue;
            if (Math.abs(y1 - want) < 0.05 || (y1 === gf && want < gf)) T.same++; else { T.wrong++; if (bad.length < 12) bad.push([x.toFixed(1), z.toFixed(1), k, 'from', b.map((v) => +v.toFixed(2)), 'ground', +gb.toFixed(2), 'to', f.map((v) => +v.toFixed(2)), 'ground', +gf.toFixed(2), 'got', +y1.toFixed(2)].join(' ')); }
            if (b.length !== f.length) T.fewer++; }
          if (!B.W._wetAt(x, z) && b.length && b[b.length - 1] > gb + 1.9) { T.ground++; const y1 = F.W.floorOf(x, z, B.W.standing(x, z, gb)); if (y1 > gf + 0.7) T.groundLifted++; else if (Math.abs(y1 - gf) > 0.01) T.groundWrong++; } } }
    }
    console.log(a, mode, JSON.stringify(T)); for (const l of bad) console.log('   ', l);
  }
}
