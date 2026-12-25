// the real World (js/world.js) of a checkout in Node, without meshes: ROOT=<checkout> (default: the work tree of fix-ground)
// await makeWorld() → { W, t, at(lat, lon, nb), cell(gx, gy) }; cell() runs the build steps up to the tracks
import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const SP = '/tmp/claude-0/s/543019230490/scratchpad';
export const ROOT = process.env.ROOT || SP + '/wt/fix-ground';
const M = require(SP + '/terrain/tools/mosaic.cjs');
const { Terrain } = await import(ROOT + '/js/terrain.js?' + (globalThis.VQ || 'v=4'));
export const geo = await import(ROOT + '/js/geo.js?' + (globalThis.VQ || 'v=4'));
export const WT = require(SP + '/tw/tools/watertiles.js');
const TW = require(SP + '/ts/tools/tw.js');
const w = TW.load({ root: ROOT });
export const KEYM = 1048576, K = 8;
const { World } = await import(ROOT + '/js/world.js?' + (globalThis.VQ || 'v=4'));
async function load(t, x0, z0, x1, z1) { const r = t._tileRange(x0, z0, x1, z1); for (let ty = r.ty0; ty <= r.ty1; ty++) for (let tx = r.tx0; tx <= r.tx1; tx++) { if (t.tiles.has(t._key(tx, ty))) continue; const d = await M.tile(tx, ty); t._setTile(tx, ty, d.h, d.flags); } }
export async function makeWorld(o = {}) {
  const t = new Terrain({ memoryMB: 4096 }); await t.init({ index: M.D, worker: false });
  const G = { terrain: t, config: { q: { viewRadius: 280 } } }, W = new World(G);
  const tile = (tx, ty) => { const k = tx * KEYM + ty; let r = W._tiles.get(k); if (!r) { const d = w.tile(tx, ty); r = { key: k, tx, ty, state: 'ready', data: d, used: 0 }; W._tiles.set(k, r); } return r; };
  const at = async (lat, lon, nb = 0, margin = 420) => {
    const [tx, ty] = WT.tileOf(lat, lon);
    for (let dy = -nb; dy <= nb; dy++) for (let dx = -nb; dx <= nb; dx++) tile(tx + dx, ty + dy);
    const a = tile(tx - nb, ty - nb).data, b = tile(tx + nb, ty + nb).data;
    await load(t, a.xb[0] - margin, a.zb[0] - margin, b.xb[K] + margin, b.zb[K] + margin);
    return tile(tx, ty);
  };
  const run = (g) => { if (!g || !g.next) return g; let r; do r = g.next(); while (!r.done); return r.value; };
  const cell = (gx, gy, tracks) => {
    const tl = W._tiles.get(Math.floor(gx / K) * KEYM + Math.floor(gy / K));
    if (!tl) throw new Error('tile not loaded');
    const c = W._makeCell(tl, gx, gy);
    c.tw = W.hydro.of(tl); c.settled = true;
    run(W._heights(c)); run(W._surface(c)); run(W._openWater(c, tl)); run(W._decks(c, tl)); W._levels(c, tl);
    if (tracks || o.tracks) run(W._tracks(c, tl));
    return c;
  };
  return { W, t, at, tile, cell, run };
}
