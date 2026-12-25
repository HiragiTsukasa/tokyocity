// The game's view of the DEM in Node: z15 tiles merged per data/dem.json and void-filled by the worker's own code.
const fs = require('fs'), L = require('./lib.cjs'), W = require('./wk.cjs');
const D = JSON.parse(fs.readFileSync((process.env.ROOT || '/home/user/tokyocity') + '/data/dem.json', 'utf8'));
const mem = new Map();
async function tile(x, y) {
  const k = x + '/' + y; if (mem.has(k)) return mem.get(k);
  const p = (async () => {
    const i = x - D.x0, j = y - D.y0, c = (i >= 0 && j >= 0 && i < D.w && j < D.h) ? D.tiles[j][i] : '-';
    const use = c === '-' ? D.outside[0] : D.codes[c][0]; let h = null;
    for (const layer of use) {
      const z = D.layers[layer].z; let hh = await L.demTile(layer, z, x >> (15 - z), y >> (15 - z)); if (!hh) continue;
      if (z !== 15) hh = W.upsample(hh, 15 - z, x & ((1 << (15 - z)) - 1), y & ((1 << (15 - z)) - 1)); else hh = Float32Array.from(hh);
      if (!h) h = hh; else for (let q = 0; q < 65536; q++) if (h[q] !== h[q]) h[q] = hh[q];
    }
    const flags = new Uint8Array(65536); if (!h) { h = new Float32Array(65536); flags.fill(128); } else W.fillVoids(h, flags);
    return { h, flags };
  })();
  mem.set(k, p); return p;
}
// pixel value / void flag at global z15 pixel (i, j)
async function px(i, j) { const t = await tile(i >> 8, j >> 8); const q = (j & 255) * 256 + (i & 255); return [t.h[q], t.flags[q] & 128]; }
// bilinear between pixel centres (what Terrain.heightAt returns when the data is loaded)
async function heightLL(lon, lat) {
  const u = L.lonToX(lon, 15) * 256 - 0.5, v = L.latToY(lat, 15) * 256 - 0.5, i0 = Math.floor(u), j0 = Math.floor(v), fu = u - i0, fv = v - j0;
  const [a, b, c, d] = await Promise.all([px(i0, j0), px(i0 + 1, j0), px(i0, j0 + 1), px(i0 + 1, j0 + 1)]);
  return a[0] * (1 - fu) * (1 - fv) + b[0] * fu * (1 - fv) + c[0] * (1 - fu) * fv + d[0] * fu * fv;
}
module.exports = { D, tile, px, heightLL };
