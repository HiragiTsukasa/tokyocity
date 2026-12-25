// dgrid.mjs x0,z0,x1,z1,step: drawn ground minus elevation data on a grid (dm), and the distance to the nearest track
import { rig, tileOf } from './rig.mjs';
const [x0, z0, x1, z1, st] = process.argv[2].split(',').map(Number), R = await rig(), x = (x0 + x1) / 2, z = (z0 + z1) / 2, lat = 35.6812 - z / 110953.1, lon = 139.7671 + x / 90525.2, t = tileOf(lat, lon), { W } = await R.build(t.tx, t.ty), T = W.tracks;
let lo = 0, n = 0, nb = 0; console.log('        ' + Array.from({ length: Math.floor((x1 - x0) / st) + 1 }, (_, i) => (x0 + i * st).toFixed(0).padStart(4)).join(''));
for (let Z = z0; Z <= z1; Z += st) { let s = ''; for (let X = x0; X <= x1; X += st) { const y = W.terrainY(X, Z), r = W.hydro.groundAt(X, Z), c = W._cellAt(X, Z), tr = T.at(X, Z, 2.4), d = y - r; const onb = c && c.beds && c.beds.bedAt && c.beds.bedAt(X, Z); n++; if (d < -0.7 && !(tr === tr)) nb++; if (!(tr === tr) && d < lo) lo = d; s += (tr === tr ? '  ==' : (d * 10).toFixed(0).padStart(4)); } console.log(Z.toFixed(0).padStart(7), s); }
console.log('lowest off the tracks', lo.toFixed(2), 'points more than 0.7 m too low', nb, 'of', n);
process.exit(0);
