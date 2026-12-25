// raw map features (work/osm/*.ndjson of osmw) -> one file per z14 tile in world metres: work/map/<x>_<y>.nd   (margin M metres around the tile)
import fs from 'fs'; import readline from 'readline'; import * as G from './geo.mjs';
const M = 90, IN = G.ME + '/work/osm/', OUT = G.ME + '/work/map/', want = new Map(G.TILES.map((t) => [t[0] * 100000 + t[1], []]));
fs.rmSync(OUT, { recursive: true, force: true }); fs.mkdirSync(OUT, { recursive: true });
let held = 0;
const flush = () => { for (const [k, l] of want) if (l.length) { fs.appendFileSync(`${OUT}${Math.floor(k / 100000)}_${k % 100000}.nd`, l.join('')); l.length = 0; } held = 0; };
function put(rec, rings) {
  let x0 = 1e9, z0 = 1e9, x1 = -1e9, z1 = -1e9; for (const r of rings) for (let i = 0; i < r.length; i += 2) { x0 = Math.min(x0, r[i]); x1 = Math.max(x1, r[i]); z0 = Math.min(z0, r[i + 1]); z1 = Math.max(z1, r[i + 1]); }
  const a = G.tileAt(x0 - M, z0 - M), b = G.tileAt(x1 + M, z1 + M); let s = null;
  for (let ty = a[1]; ty <= b[1]; ty++) for (let tx = a[0]; tx <= b[0]; tx++) { const l = want.get(tx * 100000 + ty); if (!l) continue; if (!s) s = JSON.stringify(rec) + '\n'; l.push(s); held += s.length; }
  if (held > 3e8) flush();
}
const W = (p) => { const o = new Array(p.length); for (let i = 0; i < p.length; i += 2) { o[i] = +G.wx(p[i]).toFixed(2); o[i + 1] = +G.wz(p[i + 1]).toFixed(2); } return o; };
const geom = (o) => (o.p ? [W(o.p)] : o.r.map((q) => W(q.p)));
const roles = (o) => (o.r ? o.r.map((q) => (q.o === 'inner' ? 1 : 0)) : undefined);
const areaClass = (k) => {
  const h = k.historic, a = k.amenity, l = k.leisure, u = k.landuse, n = k.natural;
  if (h === 'castle' || h === 'castle_wall' || h === 'citywalls' || h === 'moat' || k.castle_type) return 'castle';
  if (a === 'place_of_worship' || u === 'religious') return k.religion === 'christian' || k.religion === 'muslim' ? 'church' : 'temple';
  if (u === 'cemetery' || a === 'grave_yard') return 'cemetery';
  if (l === 'park' || l === 'garden' || l === 'nature_reserve' || l === 'playground' || l === 'dog_park' || l === 'common' || u === 'village_green' || u === 'recreation_ground') return 'park';
  if (l === 'pitch' || l === 'sports_centre' || l === 'stadium' || l === 'track' || l === 'golf_course' || l === 'swimming_area' || l === 'ice_rink') return l === 'golf_course' ? 'golf' : 'sport';
  if (a === 'school' || a === 'university' || a === 'college' || a === 'kindergarten' || u === 'education') return 'school'; if (a === 'hospital') return 'hospital'; if (a === 'parking') return 'parking';
  if (k.place === 'square' || k.highway === 'pedestrian') return 'square'; if (u === 'forest' || n === 'wood') return 'wood'; if (n === 'scrub' || n === 'grassland' || u === 'grass' || u === 'meadow') return 'green'; if (n === 'bare_rock' || n === 'cliff') return 'rock';
  if (u === 'residential') return 'residential'; if (u === 'commercial' || u === 'retail') return 'commercial'; if (u === 'industrial') return 'industrial'; if (u === 'railway') return 'railway'; if (u === 'farmland' || u === 'farmyard' || u === 'orchard' || u === 'allotments' || u === 'plant_nursery') return 'farm';
  if (u === 'construction' || u === 'brownfield') return 'construction'; if (u === 'military') return 'military'; if (h) return 'historic'; if (k.tourism) return 'tourism'; if (k.man_made === 'bridge') return 'bridge'; return null;
};
const conv = {
  way: (o) => { const k = o.k; return { t: 'w', id: o.id, h: k.highway, b: k.bridge && k.bridge !== 'no' ? 1 : undefined, u: k.tunnel && k.tunnel !== 'no' ? k.tunnel : undefined, l: +k.layer || undefined, a: k.area === 'yes' ? 1 : undefined, w: parseFloat(k.width) || undefined, s: k.service, f: k.footway, c: k.covered && k.covered !== 'no' ? 1 : undefined, i: k.indoor && k.indoor !== 'no' ? 1 : undefined, n: k.name, x: k.access, ft: k.foot }; },
  rail: (o) => { const k = o.k; return { t: 'r', id: o.id, h: k.railway, b: k.bridge && k.bridge !== 'no' ? 1 : undefined, u: k.tunnel && k.tunnel !== 'no' ? k.tunnel : undefined, l: +k.layer || undefined, s: k.service, n: k.name }; },
  bldg: (o) => { const k = o.k; if (k.location === 'underground') return null; return { t: 'b', id: o.id, h: k.building, v: parseFloat(k['building:levels']) || undefined, l: +k.layer || undefined, m: parseFloat(k.min_height) || undefined, y: k.start_date, a: k.amenity === 'place_of_worship' ? 1 : undefined }; },
  area: (o) => { const k = o.k, c = areaClass(k); return c && { t: 'a', id: o.id, h: c, n: k.name, y: k.start_date }; },
  bar: (o) => { const k = o.k; return { t: 'f', id: o.id, h: k.barrier || k.man_made || k.natural || k.historic, m: k.material || k['fence:material'], w: k.wall || k.fence_type, e: parseFloat(k.height) || undefined }; },
  water: (o) => { const k = o.k; return { t: 'q', id: o.id, h: k.natural === 'water' || k.waterway === 'riverbank' || k.landuse || k.leisure ? 'poly' : 'line', c: k.water || k.waterway || k.landuse || k.leisure, u: k.tunnel && k.tunnel !== 'no' ? 1 : undefined, l: +k.layer || undefined, n: k.name }; },
  coast: (o) => ({ t: 'c', id: o.id })
};
for (const kind of ['way', 'rail', 'area', 'bar', 'water', 'coast', 'bldg']) {
  let n = 0; for await (const line of readline.createInterface({ input: fs.createReadStream(IN + kind + '.ndjson'), crlfDelay: Infinity })) { if (!line) continue; const o = JSON.parse(line), r = conv[kind](o); if (!r) continue; const g = geom(o); r.g = g; const ro = roles(o); if (ro && ro.some((v) => v)) r.o = ro; if (o.t) r.R = 1; put(r, g); n++; }
  flush(); console.log(kind, n, new Date().toISOString().slice(11, 19));
}
