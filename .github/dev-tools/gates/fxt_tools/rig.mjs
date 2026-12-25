// The complete world of a z14 map tile in Node, real code of the checkout $ROOT (default: my checkout), real map tiles and elevation from the disk caches.
//   const { build, geo, tw, M } = await rig();  const { W, G, own } = await build(tx, ty, { mesh: true|false, cells: (cx, cy) => bool })
// mesh: also the meshes (js/meshers.js) — else the steps up to _tracks and the collision grid.
import { createRequire } from 'module';
const require = createRequire(import.meta.url);
export const ROOT = process.env.ROOT || '/tmp/claude-0/s/543019230490/scratchpad/wt/fix-tracks';
const ctx2d = () => new Proxy({}, { get(t, k) {
  if (k === 'getImageData' || k === 'createImageData') return (a, b, c, d) => { const w = k === 'getImageData' ? c : (a.width || a), h = k === 'getImageData' ? d : (a.height || b); return { width: w, height: h, data: new Uint8ClampedArray(w * h * 4).fill(128) }; };
  if (k === 'measureText') return () => ({ width: 10 });
  if (/Gradient$|createPattern/.test(String(k))) return () => ({ addColorStop() {} });
  if (k in t) return t[k]; return () => undefined; }, set(t, k, v) { t[k] = v; return true; } });
export const K = 8, KEYM = 1048576;
export const tileOf = (lat, lon) => { const n = 16384, r = lat * Math.PI / 180, fx = (lon + 180) / 360 * n, fy = (1 - Math.log(Math.tan(r) + 1 / Math.cos(r)) / Math.PI) / 2 * n; return { tx: Math.floor(fx), ty: Math.floor(fy), cx: Math.floor((fx % 1) * 8), cy: Math.floor((fy % 1) * 8) }; };
export async function rig(o = {}) {
  globalThis.document = { createElement: () => { const c = { width: 1, height: 1, getContext: () => (c._c || (c._c = ctx2d())), style: {} }; return c; }, createElementNS: () => ({ style: {} }) };
  if (!globalThis.navigator) globalThis.navigator = { userAgent: 'node', maxTouchPoints: 0 };
  const { makeTerrain, load, geo } = await import('./tnode.mjs');
  const { World } = await import(ROOT + '/js/world.js?' + (globalThis.VQ || 'v=4'));
  const M = await import(ROOT + '/js/meshers.js?' + (globalThis.VQ || 'v=4'));
  const { Player } = await import(ROOT + '/js/player.js?' + (globalThis.VQ || 'v=4'));
  const tw = require('./tw.cjs').load({ root: ROOT, patch: o.patch });
  const renderer = { capabilities: { isWebGL2: true, getMaxAnisotropy: () => 4, maxTextureSize: 4096 }, getContext: () => ({ getContextAttributes: () => ({ antialias: true }) }), initTexture() {}, extensions: { has: () => true, get: () => null } };
  const run = (g) => { let r; do r = g.next(); while (!r.done); return r.value; };
  let terrain = null; const datas = new Map();
  const build = async (tx, ty, opt = {}) => {
    if (!terrain) terrain = await makeTerrain();
    const G = { terrain, config: { q: { viewRadius: opt.R || 280 }, quality: 'mid', WALK: 1.4, RUN: 4.2 }, renderer, scene: { add() {} } }, W = new World(G);
    G.world = W; if (opt.mesh) M.initMeshers(renderer);
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const x = tx + dx, y = ty + dy, k = x * KEYM + y; let d = datas.get(k); if (d === undefined) { d = null; try { d = tw.tile(x, y); } catch (e) { console.log('no tile', x, y, e.message); } if (datas.size > 14) datas.delete(datas.keys().next().value); datas.set(k, d); } W._tiles.set(k, { key: k, tx: x, ty: y, state: d ? 'ready' : 'failed', data: d, used: 0 }); }
    const own = W._tiles.get(tx * KEYM + ty);
    await load(terrain, own.data.xb[0] - 700, own.data.zb[0] - 700, own.data.xb[K] + 700, own.data.zb[K] + 700);
    const one = (gx, gy) => {
      const tl = W._tiles.get(Math.floor(gx / K) * KEYM + Math.floor(gy / K)), cell = W._makeCell(tl, gx, gy);
      if (opt.mesh) run(W._buildGen(cell, tl));
      else { cell.tw = W.hydro.of(tl); cell.settled = true; run(W._heights(cell)); run(W._surface(cell)); run(W._openWater(cell, tl)); run(W._decks(cell, tl)); const q = W._levels(cell, tl); if (q && q.next) run(q); run(W._tracks(cell, tl)); }
      const twc = cell.tw; W._buildCollision(cell); W.cells.set(cell.key, cell); W._nDecks += cell.decks.length; cell.tw = cell.tw || twc || W.hydro.of(tl);
      return cell;
    };
    for (let cy = 0; cy < K; cy++) for (let cx = 0; cx < K; cx++) { if (opt.cells && !opt.cells(cx, cy)) continue; one(tx * K + cx, ty * K + cy); }
    return { W, G, own, one, cell: (x, z) => W._cellAt(x, z) };
  };
  return { build, geo, World, Player, M, tw, K, KEYM, run };
}
// the 48 places of the reviewer (rw/tools/survey.js) and more
export const PLACES = { 東京北: [35.6885, 139.7705], 神田: [35.6917, 139.7709], 秋葉原: [35.6984, 139.7731], 御徒町: [35.7075, 139.7747], 上野: [35.7138, 139.7773], 鶯谷: [35.7217, 139.7779], 有楽町: [35.6750, 139.7628], 新橋: [35.6663, 139.7583], 浜松町: [35.6554, 139.7571], 品川: [35.6285, 139.7387], 大崎: [35.6197, 139.7284], 五反田: [35.6262, 139.7236], 目黒: [35.6339, 139.7157], 恵比寿: [35.6467, 139.7101], 渋谷南: [35.6540, 139.7050], 原宿: [35.6702, 139.7027], 代々木: [35.6830, 139.7020], 新大久保: [35.7013, 139.7000], 高田馬場: [35.7127, 139.7038], 目白: [35.7212, 139.7066], 池袋: [35.7295, 139.7109], 大塚: [35.7314, 139.7287], 駒込: [35.7366, 139.7470], 王子: [35.7527, 139.7380], 赤羽: [35.7776, 139.7209], 両国: [35.6958, 139.7930], 錦糸町: [35.6967, 139.8144], 亀戸: [35.6973, 139.8263], 飯田橋: [35.7021, 139.7450], 水道橋: [35.7020, 139.7533], 千駄ヶ谷: [35.6813, 139.7112], 中野: [35.7058, 139.6658], 高円寺: [35.7053, 139.6496], 吉祥寺: [35.7031, 139.5798], 国分寺: [35.7002, 139.4805], 立川: [35.6980, 139.4137], 八王子: [35.6556, 139.3389], 蒲田: [35.5625, 139.7160], 大森: [35.5884, 139.7279], 大井町: [35.6060, 139.7349], 北千住: [35.7497, 139.8049], 中目黒: [35.6443, 139.6990], 自由が丘: [35.6072, 139.6691], 二子玉川: [35.6116, 139.6268], 練馬: [35.7378, 139.6546], 調布: [35.6522, 139.5440], 町田: [35.5421, 139.4455], 青砥: [35.7457, 139.8562] };
