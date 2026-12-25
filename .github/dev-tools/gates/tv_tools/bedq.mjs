import { makeWorld, geo } from '/tmp/claude-0/s/543019230490/scratchpad/tw/tools/wn.mjs';
const [x0, z0] = process.argv[2].split(':').map(Number), [dx, dz] = process.argv[3].split(':').map(Number), N = +process.argv[4];
const ll = geo.worldToLonLat(x0, z0), M = await makeWorld(); await M.at(ll.lat, ll.lon, 1); const W = M.W, cc = W._cellCoord(x0, z0), c = M.cell(cc.gx, cc.gy); W.cells.set(cc.gx * 1048576 + cc.gy, c);
console.log('beds', c.beds ? Object.keys(c.beds).join(',') + ' cut ' + (c.beds.cut ? c.beds.cut.length || Object.keys(c.beds.cut) : c.beds.cut) : 'none', 'cell box', c.x0.toFixed(1), c.z0.toFixed(1), c.x1.toFixed(1), c.z1.toFixed(1), 'lat n', c.lat.n);
for (let i = 0; i <= N; i++) { const x = x0 + dx * i, z = z0 + dz * i; console.log(x.toFixed(1), z.toFixed(1), 'lattice', c.lat.heightAt(x, z).toFixed(2), 'terrainY', W.terrainY(x, z).toFixed(2)); }
const t = c.roads.filter((r) => (r.cls === 'rail' || r.cls === 'transit') && !r.tunnel); console.log('tracks in the cell', t.length, t.slice(0, 6).map((r) => [r.cls, r.sub, r.name, r.layer, r.bridge].join('|')).join(' ; '));
process.exit(0);
