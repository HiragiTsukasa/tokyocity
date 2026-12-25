// the real World (js/world.js) in Node, without meshes: await makeWorld() → { W, t, at(lat, lon, nb), cell(gx, gy) }
// cell(gx, gy) runs the build steps up to the decks: _heights, _surface, _openWater, _decks, _levels
import { createRequire } from 'module';
import { makeTerrain, load, geo } from '/tmp/claude-0/s/543019230490/scratchpad/terrain/tools/tnode.mjs';
const require = createRequire(import.meta.url);
const ROOT = process.env.TWROOT || '/home/user/tokyocity';
export const WT = require('./watertiles.js');
const w = require('./w.js').load(), KEYM = 1048576, K = 8;
const { World } = await import(ROOT + '/js/world.js?' + (globalThis.VQ || 'v=4'));
export { geo, KEYM, K };
export async function makeWorld() {
  const t = await makeTerrain();
  const G = { terrain: t, config: { q: { viewRadius: 280 } } };
  const W = new World(G);
  const tile = (tx, ty) => { const k = tx * KEYM + ty; let r = W._tiles.get(k); if (!r) { const d = w.tile(tx, ty); r = { key: k, tx, ty, state: 'ready', data: d, used: 0 }; W._tiles.set(k, r); } return r; };
  const at = async (lat, lon, nb = 0, margin = 420) => {
    const [tx, ty] = WT.tileOf(lat, lon);
    for (let dy = -nb; dy <= nb; dy++) for (let dx = -nb; dx <= nb; dx++) tile(tx + dx, ty + dy);
    const a = tile(tx - nb, ty - nb).data, b = tile(tx + nb, ty + nb).data;
    await load(t, a.xb[0] - margin, a.zb[0] - margin, b.xb[K] + margin, b.zb[K] + margin);
    return tile(tx, ty);
  };
  const run = (g) => { let r; do r = g.next(); while (!r.done); return r.value; };
  const cell = (gx, gy) => {
    const tl = W._tiles.get(Math.floor(gx / K) * KEYM + Math.floor(gy / K));
    if (!tl) throw new Error('tile not loaded');
    const c = W._makeCell(tl, gx, gy);
    c.tw = W.hydro.of(tl); c.settled = true;
    run(W._heights(c)); run(W._surface(c)); run(W._openWater(c, tl)); run(W._decks(c, tl)); W._levels(c, tl);
    return c;
  };
  return { W, t, at, tile, cell };
}
