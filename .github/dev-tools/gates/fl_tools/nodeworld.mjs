// shared rig: the complete world of one or more z14 tiles in Node. const { build, geo, World, Player, M } = await rig(); const W = await build(['tx/ty', …], { mesh: true })
import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const S = '/tmp/claude-0/s/543019230490/scratchpad/';
const ctx2d = () => new Proxy({}, { get(t, k) {
  if (k === 'getImageData' || k === 'createImageData') return (a, b, c, d) => { const w = k === 'getImageData' ? c : (a.width || a), h = k === 'getImageData' ? d : (a.height || b); return { width: w, height: h, data: new Uint8ClampedArray(w * h * 4).fill(128) }; };
  if (k === 'measureText') return () => ({ width: 10 });
  if (/Gradient$|createPattern/.test(String(k))) return () => ({ addColorStop() {} });
  if (k in t) return t[k]; return () => undefined; }, set(t, k, v) { t[k] = v; return true; } });
export async function rig() {
  globalThis.document = { createElement: () => { const c = { width: 1, height: 1, getContext: () => (c._c || (c._c = ctx2d())), style: {} }; return c; }, createElementNS: () => ({ style: {} }) };
  if (!globalThis.navigator) globalThis.navigator = { userAgent: 'node', maxTouchPoints: 0 };
  const { makeTerrain, load, geo } = await import('./rig/tnode.mjs');
  const ROOT = process.env.ROOT || '/home/user/tokyocity';
  const { World } = await import(ROOT + '/js/world.js?' + (globalThis.VQ || 'v=4'));
  const M = await import(ROOT + '/js/meshers.js?' + (globalThis.VQ || 'v=4'));
  const { Player } = await import(ROOT + '/js/player.js?' + (globalThis.VQ || 'v=4'));
  const tw = require('./rig/tw.js').load({ root: ROOT });
  const KEYM = 1048576, K = 8;
  const renderer = { capabilities: { isWebGL2: true, getMaxAnisotropy: () => 4, maxTextureSize: 4096 }, getContext: () => ({ getContextAttributes: () => ({ antialias: true }) }), initTexture() {}, extensions: { has: () => true, get: () => null } };
  // cells: optional filter (cx, cy) → build it?
  const build = async (tx, ty, opt = {}) => {
    const terrain = await makeTerrain(), G = { terrain, config: { q: { viewRadius: opt.R || 280 }, quality: 'mid', WALK: 1.4, RUN: 4.2 }, renderer, scene: { add() {} } }, W = new World(G);
    G.world = W; M.initMeshers(renderer);
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const x = tx + dx, y = ty + dy, k = x * KEYM + y; let d = null; try { d = tw.tile(x, y); } catch (e) { /* not cached */ } W._tiles.set(k, { key: k, tx: x, ty: y, state: d ? 'ready' : 'failed', data: d, used: 0 }); }
    const own = W._tiles.get(tx * KEYM + ty);
    await load(terrain, own.data.xb[0] - 700, own.data.zb[0] - 700, own.data.xb[K] + 700, own.data.zb[K] + 700);
    for (let cy = 0; cy < K; cy++) for (let cx = 0; cx < K; cx++) {
      if (opt.cells && !opt.cells(cx, cy)) continue;
      const cell = W._makeCell(own, tx * K + cx, ty * K + cy), g = W._buildGen(cell, own); let r; do r = g.next(); while (!r.done);
      W._buildCollision(cell); W.cells.set(cell.key, cell); W._nDecks += cell.decks.length;
    }
    return { W, G, own, cell: (x, z) => W._cellAt(x, z) };
  };
  return { build, geo, World, Player, M, tw, K, KEYM };
}
export const tileOf = (lat, lon) => { const n = 16384, r = lat * Math.PI / 180, fx = (lon + 180) / 360 * n, fy = (1 - Math.log(Math.tan(r) + 1 / Math.cos(r)) / Math.PI) / 2 * n; return { tx: Math.floor(fx), ty: Math.floor(fy), cx: Math.floor((fx % 1) * 8), cy: Math.floor((fy % 1) * 8) }; };
