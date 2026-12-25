// Run js/tileworker.js outside the browser. usage: const tw = require('./tw.cjs').load({root, WORLD_SCALE, CELLS, patch:(src)=>src, flags:{}})
//   tw.self.__processTile(Uint8Array of the map tile, tx, ty) -> what the worker sends to the game;  tw.cells(data) -> [{buildings:[{ring,holes,h,minH,cx,cz,rad,area,est}], roads:[...] , ...}]
const fs = require('fs'), path = require('path');
exports.load = function (o) {
  o = o || {};
  const root = o.root || process.env.TW_REPO || (() => { let d = __dirname; while (d !== '/' && !fs.existsSync(d + '/js/tileworker.js')) d = path.dirname(d); return d === '/' ? (() => { throw new Error('set TW_REPO (the repository)'); })() : d; })();
  let src = fs.readFileSync(path.join(root, 'js/tileworker.js'), 'utf8');
  if (o.patch) src = o.patch(src);
  const self = { postMessage() {}, onmessage: null };
  Object.assign(self, o.flags || {});
  new Function('self', 'fetch', 'AbortController', 'TextDecoder', 'performance', src)(self, () => Promise.reject(new Error('no net')), AbortController, TextDecoder, performance);
  const init = { type: 'init', CELLS: o.CELLS || 8, LON0: 139.7671, LAT0: 35.6812, WORLD_SCALE: o.WORLD_SCALE == null ? 1 : o.WORLD_SCALE };
  Object.assign(init, o.init || {});
  self.onmessage({ data: init });
  const WS = init.WORLD_SCALE, D2R = Math.PI / 180, MX = 111319.49 * Math.cos(35.6812 * D2R) * WS, MZ = 110946 * WS;
  const api = {
    self, WS, MX, MZ, K: init.CELLS,
    toWorld(lon, lat) { return { x: (lon - 139.7671) * MX, z: -(lat - 35.6812) * MZ }; },
    toLonLat(x, z) { return [139.7671 + x / MX, 35.6812 - z / MZ]; },
    // unpack like world.js _makeCell (buildings, roads, walks only)
    unpack(d) {
      const K = d.K, out = [], C = d.coords, S = d.strs, NUMS = d.nums, IDX = d.idx;
      for (let cy = 0; cy < K; cy++) for (let cx = 0; cx < K; cx++) {
        const ib = (cy * K + cx) * d.kinds * 2, list = (kind) => NUMS.subarray(IDX[ib + kind * 2], IDX[ib + kind * 2] + IDX[ib + kind * 2 + 1]);
        const sub = (o2, n) => C.subarray(o2, o2 + n * 2);
        const cell = { cx, cy, x0: d.xb[cx], x1: d.xb[cx + 1], z0: d.zb[cy], z1: d.zb[cy + 1], buildings: [], roads: [], walks: [], nodes: [] };
        let a = list(0), i = 0;
        while (i < a.length) {
          const nh = a[i + 9], holes = [];
          for (let h = 0; h < nh; h++) holes.push(sub(a[i + 10 + h * 2], a[i + 11 + h * 2]));
          cell.buildings.push({ ring: sub(a[i], a[i + 1]), holes, h: a[i + 2], minH: a[i + 3], cx: a[i + 4], cz: a[i + 5], rad: a[i + 6], area: a[i + 7], estimated: (a[i + 8] & 1) === 1 });
          i += 10 + nh * 2;
        }
        a = list(1);
        for (i = 0; i < a.length; i += 12) {
          const n = a[i + 1], fl = a[i + 6];
          cell.roads.push({ cls: S[a[i + 2]], sub: S[a[i + 3]], width: a[i + 4], sidewalk: a[i + 5], pts: sub(a[i], n), bridge: (fl & 1) !== 0, tunnel: (fl & 2) !== 0, oneway: (fl & 4) !== 0, elev: (fl & 8) !== 0, layer: a[i + 7], name: a[i + 8] ? S[a[i + 8]] : null, len: a[i + 9], swSide: a[i + 10] });
        }
        a = list(2); i = 0;
        while (i < a.length) { const na = a[i + 3], arms = []; for (let k = 0; k < na; k++) { const o2 = i + 4 + k * 5; arms.push({ dx: a[o2], dz: a[o2 + 1], width: a[o2 + 2], sidewalk: a[o2 + 3], cls: S[a[o2 + 4] + 1] }); } cell.nodes.push({ x: a[i], z: a[i + 1], major: a[i + 2] === 1, arms }); i += 4 + na * 5; }
        a = list(8); for (i = 0; i < a.length; i += 5) cell.walks.push({ pts: sub(a[i], a[i + 1]), hw: a[i + 2], sw: a[i + 3], side: a[i + 4] });
        out.push(cell);
      }
      return out;
    },
  };
  return api;
};
