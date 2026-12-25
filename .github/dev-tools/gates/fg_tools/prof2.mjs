// prof2.mjs x0,z0 x1,z1 [step]: drawn ground along a line, with the 1 m and the 5 m data
import { createRequire } from 'module';
import { makeWorld, geo } from './wn.mjs';
const require = createRequire(import.meta.url), L = require('/tmp/claude-0/s/543019230490/scratchpad/terrain/tools/lib.cjs');
const [A, B, st0] = process.argv.slice(2), a = A.split(',').map(Number), b = B.split(',').map(Number), st = +(st0 || 4), l = Math.hypot(b[0] - a[0], b[1] - a[1]), M = await makeWorld(), ll = geo.worldToLonLat((a[0] + b[0]) / 2, (a[1] + b[1]) / 2); await M.at(ll.lat, ll.lon, 1); const W = M.W;
const c0 = { ...W._cellCoord(Math.min(a[0], b[0]) - 5, Math.min(a[1], b[1]) - 5) }, c1 = { ...W._cellCoord(Math.max(a[0], b[0]) + 5, Math.max(a[1], b[1]) + 5) };
for (let gy = Math.min(c0.gy, c1.gy); gy <= Math.max(c0.gy, c1.gy); gy++) for (let gx = Math.min(c0.gx, c1.gx); gx <= Math.max(c0.gx, c1.gx); gx++) W.cells.set(gx * 1048576 + gy, M.cell(gx, gy));
const G = [], D = [], E = [], X = [];
for (let s = 0; s <= l; s += st) { const x = a[0] + (b[0] - a[0]) * s / l, z = a[1] + (b[1] - a[1]) * s / l, g = geo.worldToLonLat(x, z); X.push(x.toFixed(0)); G.push(W.terrainY(x, z).toFixed(1)); E.push(M.t.heightAt(x, z).toFixed(1)); D.push((await L.sampleLayer('dem1a_png', 17, g.lon, g.lat)).toFixed(1)); }
console.log('x   ', X.map((v) => v.padStart(6)).join('')); console.log('game', G.map((v) => v.padStart(6)).join('')); console.log('1 m ', D.map((v) => v.padStart(6)).join('')); console.log('5 m ', E.map((v) => v.padStart(6)).join('')); process.exit(0);
