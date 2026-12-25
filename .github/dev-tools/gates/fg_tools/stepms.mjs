// stepms.mjs name:lat,lon …: how long _surface runs before it hands back (CPU time of the process, not the clock), total per cell and longest step
import { makeWorld, geo, ROOT } from './wn.mjs';
const { begin } = await import(ROOT + '/js/step.js?' + (globalThis.VQ || 'v=4'));
const cpu = () => { const u = process.cpuUsage(); return (u.user + u.system) / 1000; };
for (const a of process.argv.slice(2)) {
  const [nm, ll] = a.split(':'), [lat, lon] = ll.split(',').map(Number), M = await makeWorld(), W = M.W, tl = await M.at(lat, lon, 1), S0 = W._surface, L = [], P = []; let on = false;
  W._surface = function* (c) { const g = S0.call(this, c); let r, s = 0; do { begin(); const q = cpu(); r = g.next(); const d = cpu() - q; if (on) L.push(d); s += d; } while (!r.done); if (on) P.push(s); return r.value; };
  for (let cy = 0; cy < 2; cy++) for (let cx = 0; cx < 8; cx++) M.cell(tl.tx * 8 + cx, tl.ty * 8 + cy);
  on = true; W._nCache.clear(); for (let cy = 0; cy < 8; cy++) for (let cx = 0; cx < 8; cx++) M.cell(tl.tx * 8 + cx, tl.ty * 8 + cy);
  L.sort((p, q) => p - q); P.sort((p, q) => p - q); const f = (A, k) => A[Math.min(A.length - 1, Math.floor(k * A.length))].toFixed(1);
  console.log(`${nm}: ms per cell mean ${(P.reduce((p, q) => p + q, 0) / P.length).toFixed(1)} p90 ${f(P, 0.9)} max ${f(P, 1)} | ${L.length} steps: p50 ${f(L, 0.5)} p90 ${f(L, 0.9)} p99 ${f(L, 0.99)} max ${f(L, 1)}`);
}
process.exit(0);
