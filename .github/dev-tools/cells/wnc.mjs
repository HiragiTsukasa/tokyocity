// makeWorld() for the crossing test (xpass) on both sides of the change: SIDE=old: the published World builds its own cells; SIDE=new:
// js/cellbuilder.js builds them and they reach js/world.js the way they do in the game (keep, pack, structured clone, unpack).
// Fences, columns and decks as in the game, houses left out (as in the crossing test of the gate).
import { createRequire } from 'module';
const require = createRequire(import.meta.url), S = '/tmp/claude-0/s/543019230490/scratchpad/', NEWSIDE = process.env.SIDE === 'new', ROOT = process.env.CR, V = '?v=' + (process.env.CV || 5);
const M0 = require(S + 'fl/tools/rig/mosaic.cjs'), imp = (f) => import(ROOT + '/js/' + f + '.js' + V);
export const WT = require(S + 'tw/tools/watertiles.js');
const { World } = await imp('world'), { Terrain } = await imp('terrain');
const N = NEWSIDE ? { B: (await imp('cellbuilder')).CellBuilder, P: await imp('cellpack'), E: (await imp('elevation')).Elevation } : null;
const tw = require(S + 'fl/tools/rig/tw.js').load({ root: ROOT }), KEYM = 1048576, K = 8, run = (g) => { let r; do r = g.next(); while (!r.done); return r.value; };
export async function makeWorld() {
  const t = new Terrain({ memoryMB: 4096 }); await t.init({ index: M0.D, worker: false });
  const G = { config: { q: { viewRadius: 280 } } }, W = new World(G), B = NEWSIDE ? new N.B({ send() {}, wake: null, terrain: t, tiles: null }) : W;
  if (NEWSIDE) { G.world = W; G.terrain = new N.E(G); } else G.terrain = t;
  const tile = (tx, ty) => { const k = tx * KEYM + ty; let r = B._tiles.get(k); if (!r) { r = { key: k, tx, ty, state: 'ready', data: tw.tile(tx, ty), used: 0 }; B._tiles.set(k, r); } return r; };
  const at = async (lat, lon, nb = 0, margin = 420) => {
    const [tx, ty] = WT.tileOf(lat, lon);
    for (let dy = -nb; dy <= nb; dy++) for (let dx = -nb; dx <= nb; dx++) { try { tile(tx + dx, ty + dy); } catch (e) { if (!dx && !dy) throw e; const k = (tx + dx) * KEYM + ty + dy; B._tiles.set(k, { key: k, tx: tx + dx, ty: ty + dy, state: 'failed', data: null, used: 0 }); } }
    const b = tile(tx, ty).data, r = t._tileRange(b.xb[0] - margin, b.zb[0] - margin, b.xb[K] + margin, b.zb[K] + margin);
    for (let y = r.ty0; y <= r.ty1; y++) for (let x = r.tx0; x <= r.tx1; x++) if (!t.tiles.has(t._key(x, y))) { const d = await M0.tile(x, y); t._setTile(x, y, d.h, d.flags); }
    return tile(tx, ty);
  };
  const cell = (gx, gy) => {
    const tl = B._tiles.get(Math.floor(gx / K) * KEYM + Math.floor(gy / K)), c = B._makeCell(tl, gx, gy);
    c.tw = B.hydro.of(tl); c.settled = true;
    run(B._heights(c)); run(B._surface(c)); run(B._openWater(c, tl)); run(B._decks(c, tl)); B._levels(c, tl); run(B._tracks(c, tl)); c.over = B._overhang(c);
    if (!NEWSIDE) { W._buildCollision(c); c._col = null; return c; }
    B._collision(c); c.tw.keep(c); c._col = null; c.over = null; c.meshes = []; c.mask = null;
    c.demY = c.deckY = c.beyond = c.waysBy = c.tw = null; B.cells.set(c.key, B._stand(c));
    const p = N.P.packCell(c); return N.P.unpack(structuredClone({ data: p.data, lats: p.lats }, { transfer: p.transfer }));
  };
  return { W, t, at, tile, cell };
}
