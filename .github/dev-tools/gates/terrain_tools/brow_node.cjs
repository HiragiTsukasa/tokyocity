// Reference data computed in Node for the browser tests.
const L = require('./lib.cjs'), M = require('./mosaic.cjs');
module.exports = {
  // RGB bytes of a tile decoded by Node's zlib (lib.cjs pngDecode) as base64, or null when the tile does not exist
  async refRgb({ layer, z, x, y }) { const b = await L.gsiTile(layer, z, x, y); if (!b) return null; const d = L.pngDecode(b); return { w: d.w, h: d.h, ct: d.ct, bytes: b.length, b64: Buffer.from(d.rgb.buffer, d.rgb.byteOffset, d.rgb.length).toString('base64') }; },
  // merged + void-filled tile exactly as the worker should produce it (h as base64 Float32, flags void bits)
  async refTile({ x, y }) { const t = await M.tile(x, y); return { h: Buffer.from(t.h.buffer, t.h.byteOffset, t.h.byteLength).toString('base64'), voids: Buffer.from(t.flags.map(f => f & 128 ? 1 : 0)).toString('base64') }; },
};
