// window(): a worker that samples the window with the pure helpers gets exactly heightAt() / waterAt().
import { makeTerrain, load, geo } from './tnode.mjs';
const { windowHeight, windowWater } = await import('/home/user/tokyocity/js/terrain.js');
const t = await makeTerrain(); const c = geo.lonLatToWorld(139.7515, 35.6938); await load(t, c.x - 1500, c.z - 1500, c.x + 1500, c.z + 1500);
const t0 = performance.now(), win = t.window(c.x - 1000, c.z - 1000, c.x + 1000, c.z + 1000, 300), ms = performance.now() - t0; let maxd = 0, n = 0, wd = 0, wn = 0, tw = 0;
// the worker's own world → lattice mapping (formulas from the doc comment; lon/lat from the worker's projection constants)
const U = (lon) => (lon + 180) / 360 * 2 ** win.z * 256 - 0.5, V = (lat) => { const r = lat * Math.PI / 180; return (1 - Math.log(Math.tan(r) + 1 / Math.cos(r)) / Math.PI) / 2 * 2 ** win.z * 256 - 0.5; };
for (let k = 0; k < 20000; k++) { const x = c.x + (Math.random() * 2 - 1) * 1000, z = c.z + (Math.random() * 2 - 1) * 1000, ll = geo.worldToLonLat(x, z), d = Math.abs(windowHeight(win, U(ll.lon), V(ll.lat)) - t.heightAt(x, z)); if (d > maxd) maxd = d; n++; }
const px = t.pixelSize(c.x, c.z);
for (let k = 0; k < 3000; k++) { const x = c.x + (Math.random() * 2 - 1) * 1000, z = c.z + (Math.random() * 2 - 1) * 1000; if (!t.isVoid(x, z)) continue; const ll = geo.worldToLonLat(x, z), a = t.waterAt(x, z, { radius: 300 }); const s = performance.now(); const b = windowWater(win, U(ll.lon), V(ll.lat), { radiusPx: 300 / px, snapPx: 12 / px }); tw += performance.now() - s; wn++; if (!(a.level === b.level || (a.level !== a.level && b.level !== b.level)) || a.method !== b.method || a.n !== b.n) wd++; }
console.log(`window ${win.w}x${win.h} px (${((win.data.byteLength + win.voids.byteLength) / 1048576).toFixed(2)} MB) built in ${ms.toFixed(1)} ms; windowHeight vs heightAt: ${n} points, max diff ${maxd.toExponential(2)}; windowWater vs waterAt (r=300): ${wn} points, ${wd} differ; windowWater ${(tw / wn).toFixed(3)} ms per query`);
