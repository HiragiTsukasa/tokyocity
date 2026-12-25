// the elevation raster the game itself loads (js/terrain.js: GSI tiles of zoom 15, layers merged, voids filled) under every wall tile
//   -> work/z15/<x>_<y>.z : 'TWZ1', int32 i0, j0 (global pixel of the first value), int32 w, h, float32 w*h (m T.P.), uint8 w*h voids (1 = water / no data)
import fs from 'fs'; import * as G from './geo.mjs';
const { makeTerrain, load } = await import(G.ROOT + '/../terrain/tools/tnode.mjs');      // js/terrain.js in Node, tiles from a folder
const OUT = G.ME + '/work/z15/'; fs.mkdirSync(OUT, { recursive: true });
const t = await makeTerrain(), M = 16, list = process.argv[2] ? process.argv.slice(2).map((s) => s.split('_').map(Number)) : G.TILES; let n = 0, t0 = Date.now(), low = 0;
for (const [tx, ty] of list) {
  const f = `${OUT}${tx}_${ty}.z`; if (fs.existsSync(f)) continue;
  const b = G.bounds(tx, ty), q = await load(t, b.x0 - 80, b.z0 - 80, b.x1 + 80, b.z1 + 80); if (q !== undefined && q < 3) low++;
  const i0 = tx * 512 - M, j0 = ty * 512 - M, w = 512 + 2 * M, win = t.windowPx(i0, j0, w, w), o = Buffer.alloc(20 + w * w * 5);
  o.write('TWZ1', 0, 'latin1'); o.writeInt32LE(i0, 4); o.writeInt32LE(j0, 8); o.writeInt32LE(w, 12); o.writeInt32LE(w, 16);
  Buffer.from(win.data.buffer, win.data.byteOffset, w * w * 4).copy(o, 20); Buffer.from(win.voids.buffer, win.voids.byteOffset, w * w).copy(o, 20 + w * w * 4);
  fs.writeFileSync(f, o); if (++n % 40 === 0) console.log(n, tx, ty, ((Date.now() - t0) / 1000).toFixed(0) + ' s', q);
}
console.log('done', n, 'low quality', low); process.exit(0);
