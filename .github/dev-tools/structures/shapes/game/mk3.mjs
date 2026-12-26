// node mk3.mjs : a job for look.js: the plates the J07 detector still finds, each seen from two sides, from below and from above
import fs from 'fs';
const ROOT = '/tmp/claude-0/s/543019230490/scratchpad/wt/struct-shapes/';
const { worldToLonLat } = await import(ROOT + 'js/geo.js?v=7');
const C = [['takaido', -11459, 1527, 9], ['kosuge', 4151, -8464, 14.7], ['futako', -13023, 7594, 11.3], ['daiba_a', 359, 6110, 6.2], ['daiba_b', 311, 6194, 11.3], ['rokugo', -5234, 15551, 3.8], ['minuma', 311, -14645, 14],
  ['haneda', 1796, 14518, 2.9], ['shinjuku_a', -6116, -1081, 1.9], ['shinjuku_b', -5880, -923, 5.2], ['ueno', 824, -3556, 2.7], ['shibuya', -5862, 2591, 9.3], ['izumi', -31503, -4264, 11.1], ['tachihi', -31586, -3809, 11.8], ['seibijo', -1249, 13960, 7.8], ['eitai', 1892, 540, 5.8]];
const places = C.map(([name, x, z, h]) => { const ll = worldToLonLat(x, z); return { name, lat: +ll.lat.toFixed(6), lon: +ll.lon.toFixed(6), eval: `window.__tw.player.teleport(${x}, ${z}, 0); 1`, wait: 2500,
  views: [{ at: [x, z, 34, 7, 30, h * 0.7] }, { at: [x, z, -30, 4, -32, h * 0.7] }, { at: [x, z, 7, 1.6, 5, h] }, { at: [x, z, 18, h + 50, 26, h] }] }; });
fs.writeFileSync('/tmp/claude-0/s/543019230490/scratchpad/ss/tools/j07see.json', JSON.stringify({ tag: 'j07see', q: 'mid', out: '/tmp/claude-0/s/543019230490/scratchpad/ss/out2', places }));
console.log(places.length, JSON.stringify(places[0]).slice(0, 300));
