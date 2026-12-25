// unit tests of js/lattice.js (quadtree surface) through the shipped Terrain class.
import { randomDivide } from './divide.mjs';
// usage: node t_lat2.mjs [place,place…] [half]
import { makeTerrain, load, geo } from '/tmp/claude-0/s/543019230490/scratchpad/terrain/tools/tnode.mjs';
import fs from 'node:fs';
let LATSRC = (process.env.ROOT || '/tmp/claude-0/s/543019230490/scratchpad/wt/fix-ground') + '/js/lattice.js';
if (process.env.TUNE) {            // TUNE="coarse,fine,o64,o32,o16,o8,o4"
  const v = process.env.TUNE.split(',').map(Number);
  let src = fs.readFileSync(LATSRC, 'utf8');
  src = src.replace(/export const TOL_COARSE = [^;]+;/, `export const TOL_COARSE = ${v[0]}, TOL_FINE = ${v[1]};`)
    .replace(/export function OUT\(S\) \{[^}]+\}/, `export function OUT(S) { return S >= 64 ? ${v[2]} : S >= 32 ? ${v[3]} : S >= 16 ? ${v[4]} : S >= 8 ? ${v[5]} : ${v[6]}; }`);
  LATSRC = '/tmp/claude-0/s/543019230490/scratchpad/tg/out/lattice_tune_' + process.pid + '.mjs';
  fs.writeFileSync(LATSRC, src);
}
const LAT = await import(LATSRC);
const QUIET = !!process.env.QUIET;
const PLACES = { tokyo: [35.68140, 139.76555], ginza: [35.6717, 139.7650], setagaya: [35.6465, 139.6530], shibuya: [35.6595, 139.7005], ochanomizu: [35.70030, 139.76530],
  tama: [35.62470, 139.42350], takao: [35.63230, 139.26990], okutama: [35.8093, 139.0967], kagurazaka: [35.7010, 139.7400], kudan: [35.6955, 139.7480], mejiro: [35.7135, 139.7250], koto: [35.6727, 139.8170] };
const names = (process.argv[2] || Object.keys(PLACES).join(',')).split(','), HALF = +(process.argv[3] || 3), K = 8;
const t = await makeTerrain(), P = t.pixelsPerCell(K), MG = P + 6, f32 = new Float32Array(1), u32 = new Uint32Array(f32.buffer);
const bits = (v) => { f32[0] = v; return u32[0]; };
let bad = 0;
const fail = (...a) => { bad++; if (bad < 30) console.log('  FAIL', ...a); };
for (const name of names) {
  const [la, lo] = PLACES[name], c = geo.lonLatToWorld(lo, la);
  const gx0 = Math.floor(geo.lonToTileX(lo) * K) - HALF, gy0 = Math.floor(geo.latToTileY(la) * K) - HALF, NC = HALF * 2 + 1;
  await load(t, c.x - 1700, c.z - 1700, c.x + 1700, c.z + 1700);
  const lats = new Map(); let ms = 0, msq = 0;
  for (let gy = gy0; gy < gy0 + NC; gy++) for (let gx = gx0; gx < gx0 + NC; gx++) {
    const win = t.windowPx(gx * P - MG, gy * P - MG, P + 2 * MG, P + 2 * MG);   // a fresh window per cell, as the game does
    const t0 = performance.now(); const maps = new Map();
    const mapOf = (ax, ay) => { const k = ax + ',' + ay; let m = maps.get(k); if (!m) { const q0 = performance.now(); m = LAT.quadtree(win, ax * P, ay * P, P); msq += performance.now() - q0; maps.set(k, m); } return m; };
    const lat = LAT.buildLattice(win, gx, gy, P, mapOf, t.pixelRectToWorld(gx * P, gy * P, P, P), undefined, process.env.DIV ? randomDivide(gx, gy, P) : undefined);
    ms += performance.now() - t0;
    lats.set(gx + ',' + gy, lat);
  }
  // mesh: every edge must be shared by exactly two triangles (one on the outer boundary of the block of cells)
  const edges = new Map(); let tris = 0, blocks = 0, cut = 0; const hist = {}, bh = {};
  const X0 = lats.get(gx0 + ',' + gy0).x0, Z0 = lats.get(gx0 + ',' + gy0).z0, X1 = lats.get((gx0 + NC - 1) + ',' + (gy0 + NC - 1)).x1, Z1 = lats.get((gx0 + NC - 1) + ',' + (gy0 + NC - 1)).z1;
  for (const lat of lats.values()) {
    for (let k = 0; k < lat.h.length; k++) if (!(lat.h[k] === lat.h[k])) { fail(name, 'NaN node'); break; }
    hist[lat.n] = (hist[lat.n] || 0) + 1; blocks += lat.blocks;
    for (let j = 0; j < lat.n; j++) for (let i = 0; i < lat.n; i++) { const z = lat.lv[j * lat.n + i]; if (!(i & (z - 1)) && !(j & (z - 1))) { bh[z * lat.q * 2] = (bh[z * lat.q * 2] || 0) + 1; cut += 3.414 * z * lat.sx; } }
    let area = 0;
    LAT.forEachTriangle(lat, (V) => {
      tris++;
      const ax = V[0], az = V[1], bx = V[6], bz = V[7], cx = V[12], cz = V[13];
      const a2 = (bx - ax) * (cz - az) - (cx - ax) * (bz - az);          // > 0 … counter-clockwise seen from above in (x east, z south)? (x, z) with z south: CCW from above ⇒ negative
      if (!(a2 < 0)) fail(name, 'winding/degenerate', a2);
      area += -a2 / 2;
      for (let q = 0; q < 3; q++) {
        const x = V[q * 6], z = V[q * 6 + 1], y = V[q * 6 + 2];
        if (Math.abs(lat.heightAt(x, z) - y) > 2e-4) fail(name, 'vertex off surface', lat.heightAt(x, z) - y);
        const q2 = (q + 1) % 3, ka = x + '|' + z + '|' + bits(y), kb = V[q2 * 6] + '|' + V[q2 * 6 + 1] + '|' + bits(V[q2 * 6 + 2]);
        const key = ka < kb ? ka + '#' + kb : kb + '#' + ka;
        edges.set(key, (edges.get(key) || 0) + 1);
      }
      const mx = (ax + bx + cx) / 3, mz = (az + bz + cz) / 3, my = (V[2] + V[8] + V[14]) / 3;
      if (Math.abs(lat.heightAt(mx, mz) - my) > 2e-4) fail(name, 'triangle not coplanar with heightAt', lat.heightAt(mx, mz) - my);
    });
    const A = (lat.x1 - lat.x0) * (lat.z1 - lat.z0);
    if (Math.abs(area - A) > 1e-6 * A) fail(name, 'area', area, A);
  }
  let once = 0, wrong = 0;
  for (const [key, cnt] of edges) {
    if (cnt === 2) continue;
    const [a, b] = key.split('#').map((s) => s.split('|').map(Number));
    const outer = (a[0] === X0 && b[0] === X0) || (a[0] === X1 && b[0] === X1) || (a[1] === Z0 && b[1] === Z0) || (a[1] === Z1 && b[1] === Z1);
    if (cnt === 1 && outer) once++; else { wrong++; if (wrong < 4) fail(name, 'edge used', cnt, key); }
  }
  // error against the elevation data
  const errs = []; let seed = 7; const rnd = () => (seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff;
  for (const lat of lats.values()) for (let s = 0; s < 150; s++) { const x = lat.x0 + (lat.x1 - lat.x0) * rnd(), z = lat.z0 + (lat.z1 - lat.z0) * rnd(); if (t.isVoid && t.isVoid(x, z)) continue; errs.push(Math.abs(lat.heightAt(x, z) - t.heightAt(x, z))); }
  errs.sort((a, b) => a - b);
  const pc = (p) => errs[Math.floor(errs.length * p)].toFixed(2);
  const nc = NC * NC;
  if (QUIET) { console.log(name.padEnd(11), 'tris/cell', (tris / nc).toFixed(0).padStart(5), 'cut m/cell', (cut / nc).toFixed(0).padStart(6), 'err med/p90/p99', pc(0.5), pc(0.9), pc(0.99), 'blk', JSON.stringify(Object.fromEntries(Object.entries(bh).map(([k, v]) => [Math.round(k * 3.88), +(v / nc).toFixed(1)]))), bad ? 'BAD' : ''); continue; }
  console.log(name.padEnd(11), 'n', JSON.stringify(hist), 'blocks/cell', (blocks / nc).toFixed(0), 'tris/cell', (tris / nc).toFixed(0), 'blk(m)', JSON.stringify(Object.fromEntries(Object.entries(bh).map(([k, v]) => [Math.round(k * 3.88), v]))),
    'cut m/cell', (cut / nc).toFixed(0), '| err med/p90/p99/max', pc(0.5), pc(0.9), pc(0.99), errs[errs.length - 1].toFixed(2), '| edges', edges.size, 'outer', once, 'bad', wrong, '| ms/cell', (ms / nc).toFixed(2), '(quadtree', (msq / nc).toFixed(2) + ')');
}
console.log(bad ? 'FAILED ' + bad : 'ALL OK');
