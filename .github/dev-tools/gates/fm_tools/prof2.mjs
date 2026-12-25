import { bench } from './pbench.mjs';
import { PL } from './places.mjs';
const at = PL[process.argv[2]] || process.argv[2].split(":").map(Number), B = await bench({ lat: at[0], lon: at[1], R: 300 }), W = B.W, [x0, z0, x1, z1] = process.argv[3].split(',').map(Number);
for (let k = 0; k <= 20; k++) { const x = x0 + (x1 - x0) * k / 20, z = z0 + (z1 - z0) * k / 20; console.log(x.toFixed(2), z.toFixed(2), 'ground', W.terrainY(x, z).toFixed(2), 'ready', W.isReadyAt(x, z), 'blocked', W.isBlocked(x, z, 0.35, true, W.terrainY(x, z)), 'solid', !!B.pl.solidAt(x, z), 'h', B.pl.heightAt(x, z).toFixed(1)); }
process.exit(0);
