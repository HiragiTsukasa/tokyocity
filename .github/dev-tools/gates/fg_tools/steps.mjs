// steps.mjs lat,lon|x,z: the ground at a place after each build step of its cell
import { makeWorld, geo, ROOT } from './wn.mjs';
const pt = (s) => { const [u, v] = s.split(',').map(Number); return Math.abs(u) < 90 && v > 100 && v < 180 ? geo.lonLatToWorld(v, u) : { x: u, z: v }; };
const p = pt(process.argv[2]), M = await makeWorld(), ll = geo.worldToLonLat(p.x, p.z), tl = await M.at(ll.lat, ll.lon, 1); const W = M.W;
const c0 = { ...W._cellCoord(p.x, p.z) }, c = W._makeCell(W._tiles.get(Math.floor(c0.gx / 8) * 1048576 + Math.floor(c0.gy / 8)), c0.gx, c0.gy); const tile = W._tiles.get(Math.floor(c0.gx / 8) * 1048576 + Math.floor(c0.gy / 8));
c.tw = W.hydro.of(tile); c.settled = true; const say = (n) => console.log(n.padEnd(12), c.lat ? c.lat.heightAt(p.x, p.z).toFixed(2) : '-');
const tb = W._trackBeds; W._trackBeds = function* (lat, r, cell) { console.log('before track beds', lat.heightAt(p.x, p.z).toFixed(2), 'rails', r.map((q) => q.rd.cls + ' L' + q.rd.layer + ' y ' + [...q.P.y].map((v) => v.toFixed(1)).slice(0, 6)).join(' | ')); yield* tb.call(this, lat, r, cell); console.log('after track beds', lat.heightAt(p.x, p.z).toFixed(2)); };
M.run(W._heights(c)); M.run(W._surface(c)); say('surface'); M.run(W._openWater(c, tile)); say('openWater'); M.run(W._decks(c, tile)); say('decks'); W._levels(c, tile); say('levels'); M.run(W._tracks(c, tile)); say('tracks');
process.exit(0);
