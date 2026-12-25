// js/water.js in Node: hydro(places…) → { H, t, world, tile(tx,ty) , geo }
import { createRequire } from 'module';
import { makeTerrain, load, geo } from '/tmp/claude-0/s/543019230490/scratchpad/terrain/tools/tnode.mjs';
const require = createRequire(import.meta.url);
export const WT = require('./watertiles.js');
const { Hydro } = await import('/tmp/claude-0/s/543019230490/scratchpad/tw/freeze/js/water.js');
const w = require('./w.js').load(), KEYM = 1048576;
export { geo, load };
const K = 8;
export async function make() {
  const t = await makeTerrain(), world = { G: { terrain: t }, _tiles: new Map() }, H = new Hydro(world);
  const tile = (tx, ty) => { const k = tx * KEYM + ty; let r = world._tiles.get(k); if (!r) { const d = w.tile(tx, ty); r = { key: k, tx, ty, state: 'ready', data: d }; world._tiles.set(k, r); } return r; };
  // load a place: its map tile (and the neighbours when nb) with the elevation data under them
  const at = async (lat, lon, nb = 0, margin = 420) => {
    const [tx, ty] = WT.tileOf(lat, lon);
    for (let dy = -nb; dy <= nb; dy++) for (let dx = -nb; dx <= nb; dx++) tile(tx + dx, ty + dy);
    const a = tile(tx - nb, ty - nb).data, b = tile(tx + nb, ty + nb).data;
    await load(t, a.xb[0] - margin, a.zb[0] - margin, b.xb[K] + margin, b.zb[K] + margin);
    return tile(tx, ty);
  };
  return { t, world, H, tile, at };
}
