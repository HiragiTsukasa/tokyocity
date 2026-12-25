// bridge / tunnel / layer attributes of the transportation layer in the cached z14 tiles (km of line by class and layer)
const fs = require('fs'), path = require('path'), L = require('./lib.cjs'), O = require('./ofm.cjs');
(async () => {
  const root = path.join(L.CACHE, 'ofm', '14'); const tiles = []; for (const x of fs.readdirSync(root)) for (const f of fs.readdirSync(path.join(root, x))) if (f.endsWith('.pbf')) tiles.push([+x, +f.replace('.pbf', '')]);
  const km = {}, keys = {}, lens = { bridge: [], tunnel: [] }; let total = 0;
  for (const [x, y] of tiles) { const t = await O.ofmTile(x, y, { transportation: 1 }); const ly = t.transportation; if (!ly) continue; const mpu = 40075016.686 * Math.cos(35.68 * Math.PI / 180) / 16384 / ly.extent;
    for (const f of ly.features) { if (f.type !== 2) continue; for (const k of Object.keys(f.props)) keys[k] = (keys[k] || 0) + 1; let len = 0; for (const g of f.geom) for (let i = 2; i + 1 < g.length; i += 2) len += Math.hypot(g[i] - g[i - 2], g[i + 1] - g[i - 1]) * mpu;
      total += len; const b = f.props.brunnel; if (!b) continue; const grp = ['rail', 'transit'].includes(f.props.class) ? 'rail' : ['path', 'track'].includes(f.props.class) ? 'path' : ['motorway', 'trunk'].includes(f.props.class) ? 'motorway/trunk' : 'road';
      const k = `${b} ${grp} layer=${f.props.layer === undefined ? '-' : f.props.layer}`; km[k] = (km[k] || 0) + len / 1000; if (lens[b]) lens[b].push(len); } }
  console.log('tiles', tiles.length, 'total line km', (total / 1000).toFixed(0), 'attribute keys', JSON.stringify(keys));
  for (const k of Object.keys(km).sort()) console.log(' ', k.padEnd(34), km[k].toFixed(1), 'km');
  for (const b of ['bridge', 'tunnel']) { const s = lens[b].sort((p, q) => p - q), n = s.length; console.log(b, 'features', n, 'length m p10/p50/p90/max', [0.1, 0.5, 0.9, 0.999].map(p => s[Math.floor(n * p)].toFixed(0)).join('/')); }
})();
