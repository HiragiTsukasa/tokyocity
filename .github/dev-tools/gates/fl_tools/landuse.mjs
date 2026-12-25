// land use classes of map tiles: node landuse.mjs <class|all> tx/ty …
import { createRequire } from 'module'; import { rig } from './nodeworld.mjs';
const require = createRequire(import.meta.url), R = await rig(), want = process.argv[2];
const T = require('./rig/tw.js').load({ root: process.env.ROOT, patch: (s) => { const k = "var uf = feats('landuse');"; if (!s.includes(k)) throw new Error('patch'); return s.replace(k, k + " self.__lu = uf.map(function (f) { return { c: f.props['class'], t: f.type, g: f.type === 3 ? f.geom.map(function (g) { return g.length < 6 ? [] : Array.from(toWorld(g, true)); }) : [] }; });"); } });
const all = {};
for (const a of process.argv.slice(3)) {
  const [tx, ty] = a.split('/').map(Number); T.tile(tx, ty);
  for (const f of T.self.__lu) { all[f.c] = (all[f.c] || 0) + 1; if (f.c !== want) continue; for (const g of f.g) { let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9; for (let i = 0; i < g.length; i += 2) { x0 = Math.min(x0, g[i]); x1 = Math.max(x1, g[i]); z0 = Math.min(z0, g[i + 1]); z1 = Math.max(z1, g[i + 1]); } const l = R.geo.worldToLonLat((x0 + x1) / 2, (z0 + z1) / 2); console.log(a, f.c, 'pts', g.length / 2, 'size', Math.round(x1 - x0), Math.round(z1 - z0), 'at', l.lat.toFixed(5) + ',' + l.lon.toFixed(5), 'x', x0.toFixed(0), x1.toFixed(0), 'z', z0.toFixed(0), z1.toFixed(0)); } }
}
console.log(JSON.stringify(all)); process.exit(0);
