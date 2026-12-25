// The shipped js/terrain.js in Node, fed from the disk cache through the worker's own merge / fill code (mosaic.cjs).
import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const M = require('./mosaic.cjs');
const { Terrain, QUALITY, TIDAL } = await import((process.env.ROOT || '/home/user/tokyocity') + '/js/terrain.js?' + (globalThis.VQ || 'v=4'));
const geo = await import((process.env.ROOT || '/home/user/tokyocity') + '/js/geo.js?' + (globalThis.VQ || 'v=4'));
export { QUALITY, TIDAL, geo, M };
export async function makeTerrain() { const t = new Terrain({ memoryMB: 4096 }); await t.init({ index: M.D, worker: false }); return t; }
// load every tile the world rectangle needs
export async function load(t, x0, z0, x1, z1) {
  const r = t._tileRange(x0, z0, x1, z1);
  for (let ty = r.ty0; ty <= r.ty1; ty++) for (let tx = r.tx0; tx <= r.tx1; tx++) { if (t.tiles.has(t._key(tx, ty))) continue; const d = await M.tile(tx, ty); t._setTile(tx, ty, d.h, d.flags); }
}
export async function loadAround(t, lon, lat, half) { const c = geo.lonLatToWorld(lon, lat); await load(t, c.x - half, c.z - half, c.x + half, c.z + half); return c; }
