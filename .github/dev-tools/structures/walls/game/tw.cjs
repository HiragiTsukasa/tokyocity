// the tile worker of a checkout in Node, with the structure data; ROOT chooses the checkout, NODATA=1 leaves the data out
const fs = require('fs'), path = require('path'), tiles = require('/tmp/claude-0/s/543019230490/scratchpad/ts/tools/tiles.js');
exports.tiles = tiles;
exports.load = (root = process.env.ROOT || '/home/user/tokyocity') => {
  const src = fs.readFileSync(path.join(root, 'js/tileworker.js'), 'utf8'), has = fs.existsSync(root + '/js/waysplit.js') && !process.env.NODATA;
  let S = null;
  if (has) { for (const f of ['structdata', 'structlevels', 'structshapes', 'walldata', 'stationdata', 'waysplit', 'wallfit'].filter((f) => fs.existsSync(root + '/js/' + f + '.js'))) (0, eval)(fs.readFileSync(root + '/js/' + f + '.js', 'utf8')); S = new TWStruct.Store({ base: root + '/data/struct/', keep: 400, fetch: (u) => Promise.resolve(fs.existsSync(u) ? new Uint8Array(fs.readFileSync(u)) : null) }); }
  const self = { postMessage() {}, onmessage: null, TWWays: globalThis.TWWays, TWWallFit: globalThis.TWWallFit };
  new Function('self', 'fetch', 'AbortController', 'TextDecoder', 'performance', process.env.DBG ? src.replace('kinds: KINDS.length, nums: packed.nums', 'dbg: { decks: decks, dnodes: dnodes, roads: roads }, kinds: KINDS.length, nums: packed.nums') : src)(self, () => Promise.reject(new Error('no net')), AbortController, TextDecoder, performance);
  self.onmessage({ data: { type: 'init', CELLS: 8, LON0: 139.7671, LAT0: 35.6812, WORLD_SCALE: 1 } });
  return { store: S, self, async tile(tx, ty) { const b = tiles.get(tx, ty), k = S ? await S.load(tx, ty) : null, t0 = performance.now(), d = self.__processTile(b ? new Uint8Array(b) : null, tx, ty, k || null); d.ms = performance.now() - t0; d.struct = k; return d; } };
};
