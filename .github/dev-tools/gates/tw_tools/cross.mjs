// cross-sections of the elevation data across waterways mapped as lines: node cross.mjs name [radius] [every m]
import { createRequire } from 'module';
import { makeTerrain, load, geo } from '/tmp/claude-0/s/543019230490/scratchpad/terrain/tools/tnode.mjs';
const require = createRequire(import.meta.url), { P, tileOf } = require('./watertiles.js'), w = require('./w.js').load();
const a = process.argv[2], at = P[a] || a.split(',').map(Number), R = +(process.argv[3] || 300), EV = +(process.argv[4] || 40);
const t = await makeTerrain(), c = geo.lonLatToWorld(at[1], at[0]), tl = tileOf(at[0], at[1]), g = w.tile(tl[0], tl[1]).dbg;
await load(t, c.x - R - 120, c.z - R - 120, c.x + R + 120, c.z + R + 120);
const f0 = (v) => v.toFixed(1).padStart(5);
console.log(a, 'line bodies', g.bodies.filter(b => b.cls === 4).length, ' columns: -20 -16 -12 -10 -8 -6 -4 -2 0 2 4 6 8 10 12 16 20');
g.bodies.forEach((b, bi) => {
  if (b.cls !== 4) return;
  const n = b.o.length >> 2; let acc = EV;
  for (let i = 0; i < n - 1; i++) {
    const j = 2 * n - 1 - i, px = (b.o[i * 2] + b.o[j * 2]) / 2, pz = (b.o[i * 2 + 1] + b.o[j * 2 + 1]) / 2, qx = (b.o[i * 2 + 2] + b.o[j * 2 - 2]) / 2, qz = (b.o[i * 2 + 3] + b.o[j * 2 - 1]) / 2;
    const L = Math.hypot(qx - px, qz - pz);
    for (let s = 0; s < L; s += 5) {
      acc += 5; if (acc < EV) continue; 
      const x = px + (qx - px) * s / L, z = pz + (qz - pz) * s / L; if (Math.hypot(x - c.x, z - c.z) > R) continue; acc = 0;
      const nx = (qz - pz) / L, nz = -(qx - px) / L, hw = Math.hypot(b.o[i * 2] - px, b.o[i * 2 + 1] - pz), W = t.waterAt(x, z);
      console.log(String(bi).padStart(3), 'w' + (hw * 2).toFixed(1), 'W' + W.level.toFixed(1) + W.method[0], [-20, -16, -12, -10, -8, -6, -4, -2, 0, 2, 4, 6, 8, 10, 12, 16, 20].map(d => f0(t.heightAt(x + nx * d, z + nz * d)) + (t.isVoid(x + nx * d, z + nz * d) ? 'v' : ' ')).join(''));
    }
  }
});
