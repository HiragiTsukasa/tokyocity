// OpenFreeMap z14 vector tiles (the tiles the game uses), cached on disk; decoded with the game's own js/mvt.js.
'use strict';
const fs = require('fs'), path = require('path'), L = require('./lib.cjs');
let tplP = null, mvtP = null;
function template() {
  if (!tplP) tplP = (async () => {
    const f = path.join(L.CACHE, 'ofm', 'tpl.txt');
    if (fs.existsSync(f)) return fs.readFileSync(f, 'utf8').trim();
    const r = await L.fetchRaw('https://tiles.openfreemap.org/planet'); const j = JSON.parse(r.buf.toString('utf8'));
    fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, j.tiles[0]); return j.tiles[0];
  })();
  return tplP;
}
async function ofmRaw(x, y) {
  const tpl = await template();
  return L.fetchCached(tpl.replace('{z}', 14).replace('{x}', x).replace('{y}', y), path.join(L.CACHE, 'ofm', '14', String(x), y + '.pbf'));
}
const mem = new Map();
async function ofmTile(x, y, wanted) { // decoded layers {name:{extent,features:[{type,props,geom}]}}
  const k = x + '/' + y + '/' + (wanted ? Object.keys(wanted).join(',') : '*');
  if (mem.has(k)) return mem.get(k);
  const p = (async () => {
    if (!mvtP) mvtP = import('/home/user/tokyocity/js/mvt.js');
    const { decodeMVT } = await mvtP; const buf = await ofmRaw(x, y);
    if (!buf) return {};
    return decodeMVT(new Uint8Array(buf.buffer, buf.byteOffset, buf.length), wanted);
  })();
  mem.set(k, p); return p;
}
function ringArea(r) { let s = 0; for (let i = 0, j = r.length - 1; i < r.length; j = i++) s += r[j][0] * r[i][1] - r[i][0] * r[j][1]; return s / 2; }
// MVT ring [x0,y0,x1,y1,...] (tile units) -> [[lon,lat]...]
function ringLL(g, tx, ty, ext) { const o = []; for (let i = 0; i + 1 < g.length; i += 2) o.push([L.xToLon(tx + g[i] / ext, 14), L.yToLat(ty + g[i + 1] / ext, 14)]); return o; }
// All features of a layer whose tiles touch the lon/lat box. Geometry stays in tile units; helpers convert.
async function layerFeatures(layer, lon0, lat0, lon1, lat1) {
  const x0 = Math.floor(L.lonToX(lon0, 14)), x1 = Math.floor(L.lonToX(lon1, 14)), y0 = Math.floor(L.latToY(lat1, 14)), y1 = Math.floor(L.latToY(lat0, 14)), out = [];
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
    const t = await ofmTile(x, y, { [layer]: 1 }); const ly = t[layer]; if (!ly) continue;
    for (const f of ly.features) out.push({ tx: x, ty: y, ext: ly.extent, type: f.type, props: f.props, geom: f.geom });
  }
  return out;
}
module.exports = { template, ofmRaw, ofmTile, ringArea, ringLL, layerFeatures };
