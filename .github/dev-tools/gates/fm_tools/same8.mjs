// the outlines of the old and the new js/cutout.js must be the same to the last bit
import * as A from '../cutout.before8.mjs'; const W = process.env.WT || '/tmp/claude-0/s/543019230490/scratchpad/wt/fix-models'; const B = await import(W + '/js/cutout.js?' + (globalThis.VQ || 'v=4'));
let seed = 11; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647; let n = 0, bad = 0, ways = 0, ta = 0, tb = 0;
for (let k = 0; k < 400; k++) {
  const res = [0.35, 0.5, 0.7, 1.1][k & 3], pad = A.planMargin(res), nx = 30 + Math.floor(rnd() * 200), nz = 30 + Math.floor(rnd() * 200), w = { x0: rnd() * 1000, z0: rnd() * 1000, res, nx, nz }, own = new Uint8Array(nx * nz), hit = new Uint8Array(nx * nz);
  for (let j = 0; j < 5; j++) { const cx = pad + rnd() * (nx - 2 * pad), cz = pad + rnd() * (nz - 2 * pad), rx = 5 + rnd() * nx / 3, rz = 5 + rnd() * nz / 3; for (let r = pad; r < nz - pad; r++) for (let c = pad; c < nx - pad; c++) if (Math.abs(c - cx) < rx && Math.abs(r - cz) < rz) own[r * nx + c] = 1; }
  for (let j = 0; j < 4; j++) { const ax = w.x0 + rnd() * nx * res, az = w.z0 + rnd() * nz * res, bx = w.x0 + rnd() * nx * res, bz = w.z0 + rnd() * nz * res, T = new Uint8Array(nx * nz); A.stamp(T, w, ax, az, bx, bz, 4 + rnd() * 4, 1); A.stamp(T, w, ax, az, bx, bz, 2 + rnd() * 2, 2); for (let q = 0; q < T.length; q++) if (T[q]) hit[q] = Math.max(hit[q], T[q] & 2 ? 2 : 1); }
  for (let q = 0; q < own.length; q++) if (!own[q]) hit[q] = 0;
  let t = performance.now(); const a = A.planOpening(w, own.slice(), hit.slice(), 3); ta += performance.now() - t; t = performance.now(); const b = B.planOpening(w, own.slice(), hit.slice(), 3); tb += performance.now() - t; n++; if (a) ways += a.ways.length; if (JSON.stringify(a) !== JSON.stringify(b)) bad++;
}
console.log(`windows ${n}, ways ${ways}, different ${bad}, time ${ta.toFixed(0)} -> ${tb.toFixed(0)} ms`);
