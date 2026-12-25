// grid of lattice heights / raster levels / ranks around a place: TWROOT=<copy with exports> node grid.mjs <x:z> [n]
import { makeWorld, geo } from '/tmp/claude-0/s/543019230490/scratchpad/tw/tools/wn.mjs';
const X = await import(process.env.TWROOT + '/js/streets.js?' + (globalThis.VQ || 'v=5')); const { Streets } = X;
const made = []; const old = Streets.prototype._dives; Streets.prototype._dives = function () { made.push(this); return old.call(this); };
const [x0, z0] = process.argv[2].split(':').map(Number), n = +(process.argv[3] || 7);
const ll = geo.worldToLonLat(x0, z0), M = await makeWorld(); await M.at(ll.lat, ll.lon, 1); const W = M.W, cc = W._cellCoord(x0, z0); made.length = 0; const c = M.cell(cc.gx, cc.gy), st = made[made.length - 1];
const sx = (st.box.x1 - st.box.x0) / st.F, sz = (st.box.z1 - st.box.z0) / st.F, a0 = Math.round((x0 - st.box.x0) / sx), b0 = Math.round((z0 - st.box.z0) / sz);
const row = (f) => { for (let b = b0 - n; b <= b0 + n; b++) { let s = (st.box.z0 + b * sz).toFixed(0).padStart(7) + ' '; for (let a = a0 - n; a <= a0 + n; a++) s += f(a, b).padStart(7); console.log(s); } };
console.log('x from', (st.box.x0 + (a0 - n) * sx).toFixed(1), 'step', sx.toFixed(2)); console.log('lattice'); row((a, b) => c.lat.heightAt(st.box.x0 + a * sx + 1e-4, st.box.z0 + b * sz + 1e-4).toFixed(1));
console.log('raster'); row((a, b) => st._ground((b + X.RING) * X.A + a + X.RING).toFixed(1)); console.log('way:rank'); row((a, b) => { const k = (b + X.RING) * X.A + a + X.RING, w = X.WI[k]; return w < 0 ? '-' : w + ':' + X.RK[k]; });
const seen = new Set(); for (let b = b0 - n; b <= b0 + n; b++) for (let a = a0 - n; a <= a0 + n; a++) { const w = X.WI[(b + X.RING) * X.A + a + X.RING]; if (w >= 0 && !seen.has(w)) { seen.add(w); const V = st.list[w]; console.log(w, V.rd.cls, V.rd.name || '', 'layer', V.rd.layer, 'l', V.l.toFixed(1), 'r', V.r.toFixed(1), 'cap', V.cap, 'pts', Array.from(V.p).slice(0, 8).map((v) => v.toFixed(0)).join(',')); } }
process.exit(0);
