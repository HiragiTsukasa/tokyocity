// test 3: known places against the shipped files:  node places.mjs [places.json of st-levels]
//   prints name, known height, height found, difference; the list below comes from the tables of the three measuring stages
import fs from 'fs';
const ROOT = ['../', '../../../', '../../../../'].map(p => new URL(p, import.meta.url)).find(u => fs.existsSync(new URL('js/levels.js', u))); await import(new URL('js/levels.js', ROOT).href);   // beside this folder (out/) or the root of the repository
const L = globalThis.TWLevels, D = [new URL('data/levels/', ROOT).pathname, (() => { let u = new URL('../', import.meta.url); while (u.pathname !== '/' && !fs.existsSync(new URL('sd-levels/out', u))) u = new URL('../', u); return process.env.STRUCT_SCRATCH || u.pathname; })() + '/sd-levels/out/data/levels/'].find(p => fs.existsSync(p)), S = new L.Store({ base: D, keep: 600, fetch: u => fs.existsSync(u) ? fs.readFileSync(u) : null });
const LON0 = 139.7671, LAT0 = 35.6812, R = Math.PI / 180, E2 = 0.00669438002290, si = Math.sin(LAT0 * R), W = Math.sqrt(1 - E2 * si * si), MX = 6378137 / W * Math.cos(LAT0 * R) * R, MZ = 6378137 * (1 - E2) / W ** 3 * R;
const toW = (lon, lat) => [(lon - LON0) * MX, -(lat - LAT0) * MZ], tileOf = (x, z) => { const lon = LON0 + x / MX, lat = (LAT0 - z / MZ) * R; return [Math.floor((lon + 180) / 360 * 16384), Math.floor((1 - Math.log(Math.tan(lat) + 1 / Math.cos(lat)) / Math.PI) / 2 * 16384)]; };
const G = { rail: [0, 9], express: [10, 19], road: [20, 39], foot: [40, 47], steps: [48, 48], way: [20, 48] };
async function find(x, z, r, group) { const out = [], [tx, ty] = tileOf(x, z), [a, b] = G[group]; for (const [dx, dy] of [[0, 0]]) { const t = await S.load(tx + dx, ty + dy); if (t) for (const h of t.at(x, z, r)) if (h.code >= a && h.code <= b && h.y === h.y) out.push(h); } return out; }
const T = []; // name, x, z, radius, group, known height(s)
const P = process.argv[2] ? JSON.parse(fs.readFileSync(process.argv[2], 'utf8')).places : [];
for (const p of P) {
  const [x, z] = toW(p.lon, p.lat), h = p.heights;
  if (p.kind === 'footbridge') T.push([p.name, x, z, 30, 'foot', [h.deck]]);
  else if (p.kind === 'deck') T.push([p.name, x, z, 60, 'foot', h.levels || [h.deck_p10_p50_p90[1]], h.deck_p10_p50_p90]);
  else if (p.kind === 'underpass' || p.kind === 'subway') (p.mouths_laser && p.mouths_laser.length === h.mouths ? p.mouths_laser : h.mouths || []).forEach((m, i) => { const [a, b] = toW(m.lon, m.lat); T.push([p.name + ' mouth ' + (i + 1), a, b, 8, /首都高|高速/.test(p.name) ? 'express' : 'way', [m.floor]]); });
  else if (p.kind === 'rail_portal') T.push([p.name + ' portal', x, z, 12, 'rail', [h.floor]]);
  else if (p.kind === 'stairs') T.push([p.name, x, z, 40, 'steps', [h.low, h.high]]);
}
// railways and expressways (st-viaducts, table 5), roads and decks looked at one by one in pictures of the scan
const K = [['Tokyo, Yamanote', 'rail', 139.76655, 35.68075, 8.0], ['Tokyo, Chuo upper viaduct', 'rail', 139.76565, 35.68105, 17.05], ['Kanda, Ueno-Tokyo Line', 'rail', 139.7710, 35.6917, 23.5], ['Akihabara, Yamanote', 'rail', 139.77325, 35.69850, 10.8], ['Akihabara, Sobu', 'rail', 139.77375, 35.69795, 17.55], ['Okachimachi', 'rail', 139.77465, 35.70745, 10.1], ['Nippori, Toneri Liner', 'rail', 139.77125, 35.72830, 18.7], ['Naka-Meguro', 'rail', 139.69905, 35.64410, 14.5], ['Koenji', 'rail', 139.64975, 35.70530, 49.5], ['Keikyu Kamata, upper', 'rail', 139.72385, 35.56095, 20.3], ['Shinagawa, Keikyu', 'rail', 139.73840, 35.62870, 9.6], ['Shinjuku', 'rail', 139.70055, 35.68990, 37.5], ['Shibuya, JR', 'rail', 139.70165, 35.65880, 20.1], ['Ogi-ohashi, Toneri Liner', 'rail', 139.77050, 35.76430, 15.6], ['Shimbashi, Yurikamome', 'rail', 139.75915, 35.66545, 20.3], ['Ariake, Yurikamome', 'rail', 139.79340, 35.63445, 24.8], ['Tachikawa-Kita, monorail', 'rail', 139.41260, 35.69955, 103.6], ['Tennozu Isle, monorail', 'rail', 139.75085, 35.62265, 12.0]];
for (const [n, g, lon, lat, y] of K) { const [x, z] = toW(lon, lat); T.push([n, x, z, 60, g, [y]]); }
for (const [n, g, x, z, r, ...y] of [['Minami-Aoyama overbridge', 'road', -3810, 1720, 40, 29.4, 28], ['Ring road 8, covered bridges', 'road', -8138, -10571, 40, 14.8, 13.4], ['Kanjo 2 at Tsukiji', 'road', 582, 2721, 30, 11.9], ['Gate Bridge walkway, top', 'foot', 5382.4, 7839, 30, 61.1], ['Toyosu-ohashi sidewalk, top', 'foot', 1647, 3316.8, 30, 21.3], ['Tamagawa Sky Bridge, top', 'foot', -430.6, 15380.7, 30, 20], ['Shinagawa skyway', 'foot', -2351, 5897, 30, 9.6], ['Takeshiba deck', 'foot', -621.7, 2819.5, 30, 18.3], ['Tachikawa north-south passage', 'foot', -31983, -1859, 30, 89.9]]) T.push([n, x, z, r, g, y]);
let n = 0, ok3 = 0, ok1 = 0, none = 0; const bad = [];
for (const [name, x, z, r, g, ys, sp] of T) {
  const c = await find(x, z, r, g); let best = null; for (const h of c) for (const y of ys) { const d = h.y - y; if (!best || Math.abs(d) < Math.abs(best.d)) best = { d, y: h.y, known: y, kind: L.KIND[h.kind], src: L.SRC[h.src], at: h.d }; }
  n++; if (!best) { none++; bad.push(name + ' nothing known here (' + g + ' ' + ys + ') at ' + x.toFixed(0) + ' ' + z.toFixed(0)); continue; } const d = Math.abs(best.d); if (d <= .3) ok3++; if (d <= 1) ok1++;
  console.log(name.slice(0, 40).padEnd(40), 'known', ys.join(' / ').padEnd(14), 'found', best.y.toFixed(2).padStart(7), 'difference', best.d.toFixed(2).padStart(6), best.kind, best.src, d > .5 ? '  <<<' : ''); if (d > .5) bad.push(name + ' ' + best.d.toFixed(2));
}
console.log('places', n, 'within 0.3 m', ok3, 'within 1 m', ok1, 'nothing found', none); console.log(bad.join('\n'));
