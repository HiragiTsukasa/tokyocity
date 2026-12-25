// who decides the ground at places along a line: TWROOT=<copy with exports> node who.mjs <x:z> <dx:dz per step> <steps>
import { makeWorld, geo } from '/tmp/claude-0/s/543019230490/scratchpad/tw/tools/wn.mjs';
const X = await import(process.env.TWROOT + '/js/streets.js?' + (globalThis.VQ || 'v=5')); const { Streets } = X;
const made = []; const old = Streets.prototype._dives; Streets.prototype._dives = function () { made.push(this); return old.call(this); };
const [x0, z0] = process.argv[2].split(':').map(Number), [dx, dz] = process.argv[3].split(':').map(Number), N = +process.argv[4];
const ll = geo.worldToLonLat(x0, z0), M = await makeWorld(); await M.at(ll.lat, ll.lon, 1); const W = M.W, cc = W._cellCoord(x0, z0); made.length = 0; const c = M.cell(cc.gx, cc.gy), st = made[made.length - 1];
W.cells.set(cc.gx * 1048576 + cc.gy, c);
console.log('F', st.F, 'A', X.A, 'free nodes n', c.lattice ? c.lattice.n : c.lat ? c.lat.n : '?');
for (let i = 0; i <= N; i++) { const x = x0 + dx * i, z = z0 + dz * i, a = Math.round((x - st.box.x0) / (st.box.x1 - st.box.x0) * st.F) + X.RING, b = Math.round((z - st.box.z0) / (st.box.z1 - st.box.z0) * st.F) + X.RING, k = b * X.A + a, w = X.WI[k], V = w >= 0 ? st.list[w] : null;
  console.log(x.toFixed(1), z.toFixed(1), 'terrain', W.terrainY(x, z).toFixed(2), 'raster', st._ground(k).toFixed(2), 'data', st.demY(x, z).toFixed(2), V ? `${V.rd.cls} ${V.rd.name || ''} layer ${V.rd.layer} w ${V.rd.width.toFixed(1)} rank ${X.RK[k]} s ${X.SS[k].toFixed(1)} from edge ${X.DF[k].toFixed(1)} level ${st.level(V, X.SS[k]).toFixed(2)}` : 'nobody'); }
process.exit(0);
