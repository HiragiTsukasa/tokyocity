import { make, geo } from './hy.mjs';
const { t, H, at } = await make();
const seen = new Set();
for (const [lat, lon] of [[35.6908,139.7473],[35.6790,139.7515],[35.6915,139.7355],[35.6794,139.7341],[35.7003,139.7636],[35.7650,139.4430],[35.7760,139.4150],[35.7120,139.7710]]) {
  const tl = await at(lat, lon), tw = H.of(tl), B = tl.data.water.body; if (seen.has(tl.key)) continue; seen.add(tl.key);
  console.log('tile', tl.tx, tl.ty);
  for (let b = 0; b < tw.nb; b++) { if (B[b * 12] !== 1 || B[b * 12 + 10] < 1500) continue; const x = (B[b * 12 + 5] + B[b * 12 + 7]) / 2, z = (B[b * 12 + 6] + B[b * 12 + 8]) / 2; let v = []; for (let k = 0; k < B[b * 12 + 4]; k++) v.push(tw._key(B[b * 12 + 3] + k, b)); v.sort((a, c) => a - c); const ll = geo.worldToLonLat ? geo.worldToLonLat(x, z) : { lon: 139.7671 + x / 90425, lat: 35.6812 - z / 110946 }; console.log('  body', b, 'moat', B[b * 12 + 1], 'area', B[b * 12 + 10].toFixed(0), 'at', ll.lat.toFixed(4), ll.lon.toFixed(4), 'level', tw.still(b).toFixed(2), 'keys', v.length, 'min', v[0].toFixed(2), 'med', v[v.length >> 1].toFixed(2), 'max', v[v.length - 1].toFixed(2)); }
}
