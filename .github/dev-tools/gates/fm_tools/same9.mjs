// fill() of the old and the new js/cutout.js: the same cells?
import * as A from '../cutout.before9.mjs'; const B = await import((process.env.WT || '/tmp/claude-0/s/543019230490/scratchpad/wt/fix-models') + '/js/cutout.js?' + (globalThis.VQ || 'v=4'));
let seed = 3; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647; let bad = 0, n = 0, ta = 0, tb = 0, on = 0;
for (let k = 0; k < 6000; k++) { const res = [0.6, 0.75, 1.1][k % 3], w = { x0: Math.round(rnd() * 100) * res, z0: Math.round(rnd() * 100) * res, res, nx: 40 + (k % 300), nz: 40 + (k * 7 % 300) }, rings = [];
  const cx = w.x0 + rnd() * w.nx * res, cz = w.z0 + rnd() * w.nz * res, m = 3 + Math.floor(rnd() * 40), R = []; for (let i = 0; i < m; i++) { const a = i / m * 6.283, l = 4 + rnd() * (k & 4 ? 120 : 14); R.push(cx + Math.cos(a) * l, cz + Math.sin(a) * l); }
  if (k % 5 === 0) for (let i = 0; i < R.length; i++) R[i] = Math.round(R[i] / res * 2) * res / 2;   // corners exactly on rows and centres
  rings.push(R); if (k & 1) rings.push([cx - 2, cz - 2, cx + 2, cz - 2, cx + 2, cz + 2, cx - 2, cz + 2]);
  const dx = k % 7 ? rnd() * 20 - 10 : 0, dz = k % 7 ? rnd() * 20 - 10 : 0, F = new Uint8Array(w.nx * w.nz), G = new Uint8Array(w.nx * w.nz); let t = performance.now(); A.fill(F, w, rings, dx, dz, 4); ta += performance.now() - t; t = performance.now(); B.fill(G, w, rings, dx, dz, 4); tb += performance.now() - t; n++; for (let q = 0; q < F.length; q++) { if (F[q]) on++; if (F[q] !== G[q]) { bad++; break; } } }
console.log(`polygons ${n}, cells ${on}, different ${bad}, time ${ta.toFixed(0)} -> ${tb.toFixed(0)} ms`);
